#!/bin/sh
# Run on OpenWrt: sh tests/backend.test.sh ./podkop-sub
# All config files and tools are isolated; no network requests or real reloads.
set -eu
SOURCE="${1:-./podkop-sub}"
FIXTURES="$(dirname "$0")/fixtures"
TEST_DIR="$(mktemp -d /tmp/podkop-sub-test.XXXXXX)"
export TEST_DIR
export REAL_UCI="$(command -v uci)"
[ -n "$REAL_UCI" ] || exit 1
mkdir "$TEST_DIR/bin" "$TEST_DIR/config" "$TEST_DIR/delta" "$TEST_DIR/run"
cp "$FIXTURES/uci" "$FIXTURES/wget" "$FIXTURES/podkop" "$FIXTURES/sing-box" "$FIXTURES/pgrep" "$TEST_DIR/bin/"
chmod 755 "$TEST_DIR/bin/"*
export PATH="$TEST_DIR/bin:$PATH"
printf "config section 'main'\n\tlist urltest_proxy_links 'trojan://fixture@example.invalid:443#Original'\n" > "$TEST_DIR/config/podkop"
printf "config podkop_sub 'config'\n\toption sub_url 'https://example.invalid/subscription'\n" > "$TEST_DIR/config/podkop_sub"
printf '{}\n' > "$TEST_DIR/sing-box.json"
sed -e "s|/tmp/podkop-sub|$TEST_DIR/run/podkop-sub|g" \
    -e "s|/etc/podkop-sub|$TEST_DIR/backups|g" \
    -e "s|/etc/config/|$TEST_DIR/config/|g" \
    -e "s|/etc/sing-box/config.json|$TEST_DIR/sing-box.json|g" \
    -e "s|/usr/bin/podkop-sub|$TEST_DIR/podkop-sub|g" \
    "$SOURCE" > "$TEST_DIR/podkop-sub"
chmod 755 "$TEST_DIR/podkop-sub"
sh -n "$TEST_DIR/podkop-sub"
BIN="$TEST_DIR/podkop-sub"

wait_job() {
  for n in $(seq 1 45); do
    "$BIN" result "$1" > "$TEST_DIR/result"
    jq -e . "$TEST_DIR/result" >/dev/null
    if ! jq -e '.pending == true' "$TEST_DIR/result" >/dev/null; then
      # Allow the EXIT trap to finish removing the job lock.
      sleep 1
      return
    fi
    sleep 1
  done
  echo 'FAIL: background test job timed out' >&2; exit 1
}

export TEST_FETCH_DELAY=2 TEST_RELOAD_DELAY=2
start="$(date +%s)"
"$BIN" update job-one > "$TEST_DIR/ack"
elapsed=$(( $(date +%s) - start ))
[ "$elapsed" -lt 2 ] || { echo 'FAIL: update blocked on fetching'; exit 1; }
jq -e '.ok and .applying and .job_id == "job-one"' "$TEST_DIR/ack" >/dev/null
"$BIN" update job-two | jq -e '.busy and .job_id == "job-one"' >/dev/null
wait_job job-one
jq -e '.ok and .applied and .total == 1' "$TEST_DIR/result" >/dev/null
[ "$(wc -c < "$TEST_DIR/reloads")" -eq 1 ]
uci -q get podkop.main.urltest_proxy_links | grep -q '#Demo'
"$BIN" update job-one | jq -e '.applied and .job_id == "job-one"' >/dev/null
[ "$(wc -c < "$TEST_DIR/reloads")" -eq 1 ]
"$BIN" result missing-job | jq -e '.unknown' >/dev/null
echo 'PASS: immediate acknowledgement, long work, duplicate suppression, matching results and real isolated UCI writes'

before="$(sha256sum "$TEST_DIR/config/podkop")"
export TEST_FETCH_FAIL=1 TEST_FETCH_DELAY=0
"$BIN" update fetch-failure >/dev/null
wait_job fetch-failure
jq -e '.ok == false and (.error|contains("download"))' "$TEST_DIR/result" >/dev/null
[ "$before" = "$(sha256sum "$TEST_DIR/config/podkop")" ]
[ "$(wc -c < "$TEST_DIR/reloads")" -eq 1 ]
echo 'PASS: fetch failure leaves live config untouched and does not reload'

unset TEST_FETCH_FAIL
export TEST_FAIL_RELOAD_AT=2 TEST_RELOAD_DELAY=0 TEST_NODE_LABEL=Changed
"$BIN" update rollback-test >/dev/null
wait_job rollback-test
jq -e '.ok == false and .rolledback' "$TEST_DIR/result" >/dev/null
[ "$before" = "$(sha256sum "$TEST_DIR/config/podkop")" ]
[ "$(wc -c < "$TEST_DIR/reloads")" -eq 3 ]
echo 'PASS: failed reload restores backup and reports rollback'

unset TEST_FAIL_RELOAD_AT
export TEST_NOT_READY_ONCE=1
"$BIN" update readiness-test >/dev/null
wait_job readiness-test
jq -e '.ok and .applied' "$TEST_DIR/result" >/dev/null
[ -f "$TEST_DIR/ready-checked" ]
[ "$(wc -c < "$TEST_DIR/reloads")" -eq 4 ]
echo 'PASS: delayed service readiness is retried without premature rollback'
echo "Sandbox retained for inspection: $TEST_DIR"
