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

import {
  DESKTOP_QUOTA_BRIDGE_SCRIPT,
  quotaTriggerScript,
} from '../src/lib/quotaHook.ts';
import {
  parseHookQuotaResult,
  parseQuotaProbe,
  shouldForceQuotaAfterLogin,
} from '../src/lib/quota.ts';

test('desktop bridge forwards hook publish via postMessage with cachedAt', () => {
  const messages = [];
  const sandbox = {
    console, setTimeout,
    location: { hostname: 'muse.ai', pathname: '/', origin: 'https://muse.ai' },
    localStorage: { getItem: () => null, setItem: () => {} },
    fetch: () => Promise.resolve({
      ok: true, headers: { get: () => 'application/json' },
      clone() { return this; }, text: () => Promise.resolve('{}'),
    }),
    XMLHttpRequest: function XMLHttpRequest() {},
    postMessage: (data, origin) => messages.push({ data, origin }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  sandbox.XMLHttpRequest.prototype.addEventListener = function () {};
  vm.createContext(sandbox);
  // Same order as the desktop preload: bridge first, then hook, so the
  // hook's publish reaches AiProBridge instead of the void.
  vm.runInContext(`${DESKTOP_QUOTA_BRIDGE_SCRIPT};${QUOTA_HOOK_SCRIPT}`, sandbox);
  assert.equal(typeof sandbox.AiProBridge.quotaResult, 'function');
  sandbox.__aiproScanQuota('{"subscription":{"usage":{"percentUsed":25}}}');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].origin, 'https://muse.ai');
  const parsed = parseHookQuotaResult(messages[0].data.__aiproQuotaResult);
  assert.match(parsed.label, /^剩余 75%（已用 25%）/);
  assert.equal(typeof parsed.cachedAt, 'number');
});

test('parseHookQuotaResult is the trust boundary for bridge payloads', () => {
  assert.equal(parseHookQuotaResult('not json'), null);
  assert.equal(parseHookQuotaResult(JSON.stringify(
    { label: '剩余 50%（已用 50%）', reason: 'ok', source: 'page' })), null);
  assert.equal(parseHookQuotaResult(JSON.stringify(
    { label: '随便聊聊额度', reason: 'ok', source: 'hook' })), null);
  assert.equal(parseHookQuotaResult(JSON.stringify(
    { label: '今日剩余 70%（已用 3/10） · 额度池剩余 20%（已用 80/100）',
      reason: 'ok', source: 'hook' })).label.includes('额度池'), true);
});

test('quotaTriggerScript calls the hook trigger, force flag honoured', () => {
  const calls = [];
  const sandbox = { window: { __aiproTriggerQuota: (f) => { calls.push(f); return true; } } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  assert.equal(vm.runInContext(quotaTriggerScript(false), sandbox), true);
  assert.equal(vm.runInContext(quotaTriggerScript(true), sandbox), true);
  assert.deepEqual(calls, [false, true]);
  const bare = { window: {} };
  bare.globalThis = bare;
  vm.createContext(bare);
  assert.equal(vm.runInContext(quotaTriggerScript(true), bare), false);
});

test('probe hook cache is fallback only, never shadows fresh payloads', () => {
  const fresh = JSON.stringify({ daily: { used: 1, limit: 10 } });
  // Fresh payload wins over a stale hook label.
  const label = parseQuotaProbe({
    lines: [], payloads: ['{"percentUsed":10}'],
    hookLabel: '剩余 5%（已用 95%）',
  });
  assert.match(label, /^剩余 90%/);
  // No fresh signal: hook label surfaces (the desktop no-signal fix).
  assert.equal(parseQuotaProbe({
    lines: [], payloads: [], hookLabel: '剩余 5%（已用 95%）',
  }), '剩余 5%（已用 95%）');
  // A non-quota hook label is refused.
  assert.equal(parseQuotaProbe({
    lines: [], payloads: [], hookLabel: '聊天记录预览',
  }), null);
  void fresh;
});

test('missing label forces quota re-probe after login (no_signal included)', () => {
  assert.equal(shouldForceQuotaAfterLogin(false, 'no_signal'), true);
  assert.equal(shouldForceQuotaAfterLogin(false, undefined), true);
  assert.equal(shouldForceQuotaAfterLogin(false, 'not_logged_in'), true);
  assert.equal(shouldForceQuotaAfterLogin(true, 'no_signal'), false);
  assert.equal(shouldForceQuotaAfterLogin(true, 'ok'), false);
});

import { QUOTA_PROBE_SCRIPT } from '../src/lib/quota.ts';

function probePage(cacheRec) {
  const store = new Map();
  if (cacheRec) store.set('__muse_cached_quota__', JSON.stringify(cacheRec));
  const storage = {
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const sandbox = {
    console, setTimeout, clearTimeout, AbortController, URL,
    location: { hostname: 'muse.ai', origin: 'https://muse.ai', pathname: '/' },
    document: {
      body: { innerText: 'hello' },
      querySelectorAll: () => [],
    },
    performance: { getEntriesByType: () => [] },
    localStorage: storage,
    sessionStorage: { length: 0, key: () => null, getItem: () => null },
    fetch: () => Promise.resolve({
      ok: false, status: 404, url: 'https://muse.ai/',
      text: () => Promise.resolve(''),
    }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  return vm.runInContext(QUOTA_PROBE_SCRIPT, sandbox);
}

test('probe reads hook cache as hookLabel, excluded from payload scan', async () => {
  const out = await probePage({
    label: '剩余 42%（已用 58%）', at: Date.now(),
    subscription: { usage: { percentUsed: 58 } },
  });
  assert.equal(out.hookLabel, '剩余 42%（已用 58%）');
  assert.equal(out.payloads.some((p) => p.includes('__muse_cached_quota__')
    || p.includes('剩余 42%')), false);
  assert.equal(parseQuotaProbe(out), '剩余 42%（已用 58%）');
});

test('probe ignores stale (>24h) hook cache', async () => {
  const out = await probePage({
    label: '剩余 42%（已用 58%）', at: Date.now() - 25 * 3600_000,
  });
  assert.equal(out.hookLabel, undefined);
  assert.equal(parseQuotaProbe(out), null);
});
