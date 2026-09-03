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
    localStorage: { getItem: () => 'en' },
    window: { setTimeout },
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
      if (command === 'update') return { stdout: '{"ok":true,"applying":true,"total":2,"from_sub":2,"manual":0}' };
      if (command === 'result') return { stdout: '{"ok":true,"applied":true,"total":2,"from_sub":2,"manual":0}' };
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

  return { calls, values, saved, notices, elements,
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
