'use strict';

// Exercise the real LuCI view with a minimal DOM/RPC harness. No router,
// subscriptions, credentials or third-party dependencies are needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');

const source = process.env.SOURCE_REF
  ? execFileSync('git', ['show', `${process.env.SOURCE_REF}:main.js`], { encoding: 'utf8' })
  : fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

function harness(options = {}) {
  const elements = new Map();
  const calls = [];
  const notices = [];
  const values = { sub_url: 'https://example.invalid/subscription' };
  const saved = { ...values };
  const storage = new Map(options.storage || []);
  let clock = 0, resultIndex = 0;
  class TestDate extends Date { static now() { return clock; } }
  let root;

  function E(tag, attrs = {}, children = []) {
    const node = { tag, attrs, children, value: attrs.value || '', textContent: '',
      addEventListener() {} };
    if (tag === 'textarea') node.value = children;
    if (attrs.id) elements.set(attrs.id, node);
    return node;
  }

  const context = vm.createContext({
    E,
    document: { getElementById: id => elements.get(id) },
    localStorage: { getItem: key => storage.get(key) || null,
      setItem: (key, val) => storage.set(key, val), removeItem: key => storage.delete(key) },
    Date: TestDate,
    window: { setTimeout: (fn, ms) => { clock += ms; queueMicrotask(fn); } },
    view: { extend: spec => spec },
    dom: { content: (node, children) => { node.children = children; } },
    ui: {
      createHandlerFn: (self, fn) => fn.bind(self),
      addNotification: (_, node, type) => notices.push({ node, type })
    },
    rpc: { declare: spec => async config => {
      assert.equal(spec.object, 'uci');
      assert.equal(spec.method, 'commit');
      assert.equal(spec.reject, true, 'permission errors must not be swallowed');
      assert.deepEqual(Array.from(spec.params), ['config']);
      assert.equal(config, 'podkop_sub');
      calls.push('commit:podkop_sub');
      if (options.commitError) throw new Error(options.commitError);
      Object.assign(saved, values);
      return 0;
    } },
    uci: {
      load: async () => {},
      get: (config, section, option) => values[option],
      set: (config, section, option, value) => { values[option] = value; },
      unset: (config, section, option) => { delete values[option]; },
      save: async () => { calls.push('save'); },
      apply: async () => { calls.push('GLOBAL_APPLY'); throw new Error('uci/apply: No data received'); }
    },
    fs: { exec: async (bin, args) => {
      assert.equal(bin, '/usr/bin/podkop-sub');
      const command = args[0];
      calls.push('exec:' + command);
      if (command === 'status') return { stdout: '{"ok":true,"section":"main","count":2}' };
      if (command === 'list') return { stdout: JSON.stringify(options.listResult || {
        ok: true, profiles: [{ name: 'Demo profile', nodes: 2, excluded: false }]
      }) };
      if (command === 'update') {
        if (options.updateError) throw new Error(options.updateError);
        return { stdout: JSON.stringify({ ok: true, applying: true, job_id: args[1] }) };
      }
      if (command === 'result') {
        const response = options.results && options.results[resultIndex++];
        if (response instanceof Error) throw response;
        if (typeof response === 'string') return { stdout: response };
        const result = response || (options.foreverPending ? { pending: true } :
          { ok: true, applied: true, total: 2, from_sub: 2, manual: 0 });
        return { stdout: JSON.stringify({ job_id: args[1], ...result }) };
      }
      throw new Error('Unexpected command: ' + command);
    } }
  });
  vm.runInContext("String.prototype.format = function(...args) { let i=0; return this.replace(/%[sd]/g, () => String(args[i++])); };", context);
  const view = vm.runInContext('(function() {\n' + source + '\n})()', context);
  root = view.render();

  function find(node, label) {
    if (!node) return null;
    if (Array.isArray(node)) {
      for (const item of node) { const found = find(item, label); if (found) return found; }
    } else if (typeof node === 'object') {
      if (node.tag === 'button' && node.children === label) return node;
      return find(node.children, label);
    }
    return null;
  }

  return { calls, values, saved, notices, elements, storage,
    async click(label) {
      const button = find(root, label);
      assert.ok(button, 'button exists: ' + label);
      await button.attrs.click();
    },
    profiles: () => JSON.stringify(elements.get('ps-profiles').children)
  };
}

test('unchanged settings: profiles load twice without global apply or a service restart', async () => {
  const h = harness();
  await h.click('Load subscription profiles');
  await h.click('Load subscription profiles');
  assert.match(h.profiles(), /Demo profile/);
  assert.equal(h.calls.filter(c => c === 'exec:list').length, 2);
  assert.equal(h.calls.filter(c => c === 'commit:podkop_sub').length, 2);
  assert.ok(!h.calls.includes('GLOBAL_APPLY'));
  assert.ok(!h.calls.includes('exec:update'));
});

test('edited fields are saved and committed before profile fetching', async () => {
  const h = harness();
  h.elements.get('ps-url').value = 'https://example.invalid/new-subscription';
  h.elements.get('ps-excl').value = 'Example excluded profile';
  await h.click('Load subscription profiles');
  assert.equal(h.saved.sub_url, 'https://example.invalid/new-subscription');
  assert.deepEqual(Array.from(h.saved.exclude), ['Example excluded profile']);
  assert.ok(h.calls.indexOf('save') < h.calls.indexOf('commit:podkop_sub'));
  assert.ok(h.calls.indexOf('commit:podkop_sub') < h.calls.indexOf('exec:list'));
});

test('commit permission errors remain visible and stop the fetch', async () => {
  const h = harness({ commitError: 'Permission denied' });
  await h.click('Load subscription profiles');
  assert.match(h.profiles(), /Permission denied/);
  assert.ok(!h.calls.includes('exec:list'));
});

test('subscription errors are displayed without updating podkop', async () => {
  const h = harness({ listResult: { ok: false, error: 'empty subscription response' } });
  await h.click('Load subscription profiles');
  assert.match(h.profiles(), /empty subscription response/);
  assert.ok(!h.calls.includes('exec:update'));
});

test('Save commits only package settings without applying proxy links', async () => {
  const h = harness();
  await h.click('Save');
  assert.ok(h.calls.includes('commit:podkop_sub'));
  assert.ok(!h.calls.includes('GLOBAL_APPLY'));
  assert.ok(!h.calls.includes('exec:update'));
});

test('explicit Update still invokes the backend and checks its apply result', async () => {
  const h = harness();
  await h.click('Update links in podkop');
  assert.ok(h.calls.indexOf('commit:podkop_sub') < h.calls.indexOf('exec:update'));
  assert.ok(h.calls.includes('exec:result'));
  assert.ok(!h.calls.includes('GLOBAL_APPLY'));
});

test('ACL permits the scoped commit RPC but only this package is writable', () => {
  const acl = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'luci-app-podkop-sub.acl.json'), 'utf8'));
  const write = acl['luci-app-podkop-sub'].write;
  assert.deepEqual(write.uci, ['podkop_sub']);
  assert.deepEqual(write.ubus.uci, ['commit']);
});

test('lost update acknowledgement polls its job without submitting it twice', async () => {
  const h = harness({ updateError: 'XHR request timed out' });
  await h.click('Update links in podkop');
  assert.equal(h.calls.filter(c => c === 'exec:update').length, 1);
  assert.match(h.elements.get('ps-operation').textContent, /Done. Applied 2 links/);
  assert.ok(!h.notices.some(n => n.type === 'error'));
});

test('polling survives temporary network failures, partial JSON and long reloads', async () => {
  const h = harness({ results: [new Error('XHR request timed out'), '{',
    ...Array.from({ length: 40 }, () => ({ pending: true, stage: 'reloading' }))] });
  await h.click('Update links in podkop');
  assert.ok(h.calls.filter(c => c === 'exec:result').length > 40);
  assert.equal(h.calls.filter(c => c === 'exec:update').length, 1);
  assert.match(h.elements.get('ps-operation').textContent, /Done. Applied/);
});

test('an old success or idle result cannot complete a different job', async () => {
  const h = harness({ results: [{ job_id: 'old-job', ok: true, applied: true, total: 999 },
    { idle: true }, { unknown: true }, { pending: true, stage: 'writing' }] });
  await h.click('Update links in podkop');
  assert.equal(h.calls.filter(c => c === 'exec:result').length, 5);
  assert.ok(!h.notices.some(n => JSON.stringify(n).includes('999')));
});

test('double-click cannot start concurrent updates', async () => {
  const h = harness();
  const first = h.click('Update links in podkop');
  await h.click('Update links in podkop');
  await first;
  assert.equal(h.calls.filter(c => c === 'exec:update').length, 1);
});

test('real worker failure is displayed and releases UI controls', async () => {
  const h = harness({ results: [{ ok: false, error: 'subscription unavailable' }] });
  await h.click('Update links in podkop');
  assert.match(h.elements.get('ps-operation').textContent, /subscription unavailable/);
  assert.equal(h.elements.get('ps-update').disabled, false);
  assert.equal(h.storage.has('podkop_sub_job'), false);
});

test('monitor deadline preserves an uncertain job; status checks never resubmit', async () => {
  const h = harness({ foreverPending: true });
  await h.click('Update links in podkop');
  assert.match(h.elements.get('ps-operation').textContent, /not confirmed/);
  assert.equal(h.elements.get('ps-update').disabled, true);
  assert.ok(h.storage.has('podkop_sub_job'));
  await h.click('Check update status');
  assert.equal(h.calls.filter(c => c === 'exec:update').length, 1);
  assert.ok(!h.notices.some(n => /Done/.test(JSON.stringify(n))));
});

test('reopening the page resumes a stored job without another update', async () => {
  const h = harness({ storage: [['podkop_sub_job', 'ui-resumed']] });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(h.calls.includes('exec:result'));
  assert.ok(!h.calls.includes('exec:update'));
  assert.match(h.elements.get('ps-operation').textContent, /Done. Applied/);
});
