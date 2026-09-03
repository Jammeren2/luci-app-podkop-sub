# luci-app-podkop-sub

**English** · [Русский](README.ru.md) · [中文](README.zh.md) · [فارسی](README.fa.md) · [Español](README.es.md)

A small **OpenWrt / LuCI** app that adds a **Services → Podkop Subscription** page with a button that pulls proxy links from a subscription and writes them into [**podkop**](https://github.com/itdoginfo/podkop) (MAIN section, `urltest` mode).

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Platform: OpenWrt](https://img.shields.io/badge/platform-OpenWrt-blue.svg)

## What it is / what it's for

podkop stores its proxy nodes as a static list of proxy links. If your VPN
provider gives you a **subscription** (a URL that returns the current set of
nodes), keeping podkop in sync by hand is tedious. This app does it in one click:

- fetches the subscription — both formats are auto-detected:
  - **Happ-style JSON** (an array of xray/sing-box profiles), each `vless`
    outbound expanded into a `vless://` link, **or**
  - a **base64-encoded / plain links list** (e.g. `https://happ.wschat.ru/s/Name`)
    — a newline-separated list of proxy links;
- keeps every link podkop can parse: `vless`, `ss`, `trojan`, `hysteria2`/`hy2`,
  `socks4`/`4a`/`5`,
- skips profiles you don't want (by name substring),
- always keeps your own **mandatory manual links**,
- writes the result into podkop and reloads it.

The UI is **English by default** with a **Russian** switch (the choice is saved
in your browser).

## Features

- 📡 One-click update of podkop nodes from a subscription URL.
- 🧹 **Exclude list** — skip profiles whose name contains a substring (e.g. a
  country you don't want). Saved in the config.
- ✅ **Profile checklist** — load the subscription and tick/untick profiles;
  unticking adds the profile to the exclude list.
- 📌 **Manual links** — always added first, even if the subscription is down.
- 🛟 **Safe by design** — a full backup is taken before each change; if
  `sing-box check` fails after applying, it **rolls back automatically**. On a
  fetch error or empty response the existing config is left untouched.
- 🌐 In-page **English / Russian** toggle (persisted in `localStorage`).

## Requirements

- [podkop](https://github.com/itdoginfo/podkop) (tested with **v0.7.19**), in
  `urltest` mode on the section you target (default: `main`).
- `jq`, `wget` (with TLS), `awk`, `base64` — present on most modern OpenWrt
  builds; install jq with `opkg update && opkg install jq` if missing.
- A subscription that returns either **Happ-style JSON** (an array of profiles,
  each with an `outbounds` array containing `vless` entries) **or** a
  **base64-encoded / plain newline-separated list** of proxy links.

## Quick install

On the router (as root):

```sh
opkg update && opkg install jq          # if jq is missing
git clone https://github.com/Jammeren2/luci-app-podkop-sub
cd luci-app-podkop-sub
sh install.sh
```

No `git` on the router? Clone on your PC and copy the folder over with `scp`,
then run `sh install.sh` there. After installing, open **LuCI → Services →
Podkop Subscription**, paste your subscription URL and click **Update links in
podkop**.

## Configuration

Everything is editable on the page, or in `/etc/config/podkop_sub`:

| Option        | Meaning                                                                 |
|---------------|-------------------------------------------------------------------------|
| `sub_url`     | Subscription URL.                                                       |
| `target`      | podkop section to write into (default `main`).                          |
| `link_option` | podkop option that holds the links (default `urltest_proxy_links`).     |
| `user_agent`  | Optional User-Agent for the request (some panels want a Happ-style UA). |
| `exclude`     | List: skip a profile if its name contains this substring (case-insensitive). |
| `manual_link` | List: links always added first.                                        |

## How it works

```
Browser ──► podkop-sub update ──► fetch subscription ──► detect format ──► build links
                                              (JSON → jq │ base64/plain → awk)
                                              │  (drop excluded, prepend manual)
                                  uci set <target>.<link_option> ──► uci commit ──► podkop reload
```

> **Note:** podkop **0.7.x reads `urltest_proxy_links`**, not `urltest_links`.
> This app writes to `urltest_proxy_links` by default (configurable via
> `link_option`).

Because fetching, saving many links and `podkop reload` can exceed the LuCI XHR
timeout, **the entire update runs in a detached worker**. `update` immediately
returns a job ID, before fetching or writing anything. The UI shows the current
phase (fetching, writing, reloading, checking or rolling back), retries temporary
RPC/network failures and resumes a remembered job after reopening the page.

A lock prevents simultaneous updates/restores; a repeated request with the same
job ID does not start another update. Polling only accepts the matching job's
result. A lost acknowledgement, idle state or old result is never reported as
success. After 20 minutes of monitoring, use **Check update status** to keep
waiting; the worker is not cancelled and no update is automatically resubmitted.

Once reload returns, the worker waits up to two minutes for sing-box readiness
before rolling back. Subscription errors leave the active config untouched;
links are prepared in an isolated UCI directory before replacing the live file.

## Troubleshooting: profiles fail with `uci/apply` code 5

Older versions used `uci.apply()` before fetching profiles. With unchanged
settings, rpcd returns `UBUS_STATUS_NO_DATA` (code 5), so the fetch never starts.
The page now commits **only `podkop_sub`**, without a global UCI apply or a
network reload. Loading profiles does not replace the active proxy links.

After upgrading, hard-refresh the page (Ctrl+F5) to replace cached JavaScript.
To run the dependency-free UI regression tests on a development computer:

```sh
node --test tests/ui.test.cjs
```

On an OpenWrt development router, the backend tests use isolated temporary
configs and fake download/reload commands (no real services or subscription):

```sh
sh tests/backend.test.sh ./podkop-sub
```

## CLI commands

The same backend the button uses:

```sh
podkop-sub gen      # print generated links (changes nothing)
podkop-sub list     # JSON: subscription profiles + excluded flag
podkop-sub update   # enqueue fetch + write + reload; returns job_id immediately
podkop-sub result   # JSON result of the latest background job
podkop-sub result JOB_ID # check one job; unrelated results return unknown
podkop-sub status   # current number of links in the section
podkop-sub restore  # restore podkop config from the last backup
```

## Files

| File on the router | Purpose |
|--------------------|---------|
| `/usr/bin/podkop-sub` | backend script |
| `/etc/config/podkop_sub` | configuration |
| `/usr/share/luci/menu.d/luci-app-podkop-sub.json` | menu entry |
| `/usr/share/rpcd/acl.d/luci-app-podkop-sub.json` | ACL (uci + exec) |
| `/www/luci-static/resources/view/podkop-sub/main.js` | the page |

## Tested on

OpenWrt **24.10** (Cudy WR3000S, `mediatek/filogic`, ARMv8), podkop **v0.7.19**,
LuCI client-side (JS) app model. The on-device `jq` is built **without** the
Oniguruma regex library, so the code avoids `gsub`/`match` and uses `contains`.

## License

[MIT](LICENSE). This is an independent project and is not affiliated with the
podkop or Happ projects.
