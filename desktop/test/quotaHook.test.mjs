import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { QUOTA_HOOK_SCRIPT } from '../src/lib/quotaHook.ts';
import { isQuotaLabel } from '../src/lib/quota.ts';

test('quota hook parses as plain JS', () => {
  new vm.Script(QUOTA_HOOK_SCRIPT);
});

function page(hostname, fetchImpl) {
  const store = {};
  const sandbox = {
    console, setTimeout,
    location: { hostname, pathname: '/' },
    localStorage: {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = v; },
    },
    fetch: fetchImpl || (() => Promise.resolve({
      ok: true, headers: { get: () => 'application/json' },
      clone() { return this; }, text: () => Promise.resolve('{}'),
    })),
    XMLHttpRequest: function XMLHttpRequest() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  sandbox.XMLHttpRequest.prototype.addEventListener = function () {};
  vm.createContext(sandbox);
  vm.runInContext(QUOTA_HOOK_SCRIPT, sandbox);
  return { sandbox, store };
}

test('muse flight subscription response captured + cached', () => {
  const { sandbox, store } = page('muse.ai');
  assert.equal(sandbox.__aiproQuotaHooked, true);
  const flight = '1:{"subscription":{"usage":{"percentUsed":63,'
    + '"quotaStatus":"NORMAL","resetsAt":"2026-12-20T00:00:00Z"},'
    + '"topupLabel":"剩余 5%"}}';
  assert.equal(sandbox.__aiproScanQuota(flight), true);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 37%（已用 63%）/);
  const cached = JSON.parse(store.__muse_cached_quota__);
  assert.equal(cached.subscription.usage.percentUsed, 63);
  assert.equal(isQuotaLabel(cached.label), true);
});

test('hark billing windows captured', () => {
  const { sandbox } = page('app.hark.com');
  const body = JSON.stringify({
    daily: { used: 3, limit: 10, resetsAt: '2026-12-14T00:00:00Z' },
    pool: { used: 80, limit: 100 },
  });
  assert.equal(sandbox.__aiproScanQuota(body), true);
  assert.match(sandbox.__aiproCachedQuota.label, /额度池剩余 20%/);
  assert.equal(isQuotaLabel(sandbox.__aiproCachedQuota.label), true);
});

test('hook inert on other hosts, no false positive', () => {
  const { sandbox } = page('gemini.google.com');
  assert.equal(sandbox.__aiproQuotaHooked, undefined);
  const { sandbox: muse } = page('muse.ai');
  assert.equal(muse.__aiproScanQuota('{"message":"percentUsed word"}'), false);
});

test('wrapped fetch captures Next-Action POST response', async () => {
  const flight = '{"subscription":{"usage":{"percentUsed":10}}}';
  const { sandbox } = page('muse.ai', () => Promise.resolve({
    ok: true, headers: { get: () => 'text/x-component' },
    clone() { return this; }, text: () => Promise.resolve(flight),
  }));
  await sandbox.fetch('/', { method: 'POST', headers: { 'Next-Action': 'x' } });
  await new Promise((r) => setTimeout(r, 20));
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 90%/);
});
