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

// ---- Turbopack in-page quota (409 fix) ----
// Minimal fake of the Next/Turbopack runtime contract our script
// relies on: TURBOPACK chunk registrations [script, id, factory],
// push() registering factories and instantiating runtimeModuleIds,
// ctx.i/ctx.A/ctx.c/ctx.s/ctx.v per module.
function fakeTurbopack(entries) {
  const factories = new Map();
  const cache = {};
  function instantiate(id) {
    const key = String(id);
    if (cache[key]) return cache[key].namespaceObject || cache[key].exports;
    const factory = factories.get(key);
    if (!factory) throw new Error('no factory ' + id);
    const mod = { id, exports: {}, namespaceObject: undefined };
    cache[key] = mod;
    const ctx = {
      c: cache,
      M: factories,
      i: (target) => instantiate(target),
      A: async (target) => {
        const ns = instantiate(target);
        return typeof ns === 'function'
          ? ns((t) => instantiate(t)) : ns;
      },
      s(bindings) {
        for (let i = 0; i < bindings.length;) {
          const name = bindings[i];
          if (bindings[i + 1] === 0) {
            mod.exports[name] = bindings[i + 2];
            i += 3;
          } else {
            const getter = bindings[i + 1];
            Object.defineProperty(mod.exports, name,
              { get: getter, enumerable: true });
            i += typeof bindings[i + 2] === 'function' ? 3 : 2;
          }
        }
        mod.namespaceObject = mod.exports;
      },
      v(value) { mod.exports = value; mod.namespaceObject = value; },
    };
    factory(ctx, mod, mod.exports);
    return mod.namespaceObject || mod.exports;
  }
  function register(entry) {
    if (!Array.isArray(entry)) return;
    let pending = [];
    for (const item of entry.slice(1)) {
      if (Array.isArray(item)) {
        register([null, ...item]);
        pending = [];
      } else if (typeof item === 'function') {
        pending.forEach((id) => factories.set(String(id), item));
        pending = [];
      } else if (item && typeof item === 'object') {
        if (Array.isArray(item.runtimeModuleIds)) {
          item.runtimeModuleIds.forEach((id) => instantiate(id));
        } else {
          Object.keys(item).forEach((k) => {
            if (typeof item[k] === 'function') factories.set(k, item[k]);
          });
        }
        pending = [];
      } else {
        pending.push(item);
      }
    }
  }
  const chunks = [];
  entries.forEach((entry) => { chunks.push(entry); register(entry); });
  chunks.push = (entry) => {
    Array.prototype.push.call(chunks, entry);
    register(entry);
    return chunks.length;
  };
  // Drained production shape: runtime replaced the queue array
  // with { push: registerChunk }; factories only in ctx.M.
  const drained = { push: (entry) => { register(entry); } };
  return { chunks, cache, instantiate, drained };
}

const TP_ACTION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
function subModuleEntry(holder, percentUsed) {
  return [null, 4242, (ctx) => {
    var callServer = function () {};
    var findSourceMapURL = function () {};
    var createServerReference = function (id) {
      return async function (args) {
        holder.subArgs = args;
        holder.subId = id;
        return { subscription: { usage: {
          percentUsed, state: 'ACTIVE',
          resetsAt: '2026-12-20T00:00:00Z',
        } } };
      };
    };
    var fetchSubscriptionAction = (0, createServerReference)("a1b2c3d4e5f60718293a4b5c6d7e8f90", callServer, void 0, findSourceMapURL, "fetchSubscriptionAction");
    ctx.s(["fetchSubscriptionAction", 0, fetchSubscriptionAction]);
  }];
}

function turbopackHookPage(runtime, fetchImpl) {
  const store = {};
  const sandbox = {
    console, setTimeout, clearTimeout,
    location: { hostname: 'muse.ai', pathname: '/' },
    document: { currentScript: null },
    TURBOPACK: runtime.chunks,
    localStorage: {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = v; },
    },
    fetch: fetchImpl,
    XMLHttpRequest: function XMLHttpRequest() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  vm.createContext(sandbox);
  vm.runInContext(QUOTA_HOOK_SCRIPT, sandbox);
  return { sandbox, store };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('hook trigger: Turbopack tp.i action call, no raw POST', async () => {
  const holder = {};
  const runtime = fakeTurbopack([subModuleEntry(holder, 25)]);
  let fetches = 0;
  const { sandbox } = turbopackHookPage(runtime, () => {
    fetches += 1;
    return Promise.resolve({
      ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve(''),
    });
  });
  assert.equal(sandbox.__aiproTriggerQuota(true), true);
  await sleep(80);
  assert.equal(fetches, 0);
  assert.equal(JSON.stringify(holder.subArgs), '{"includeAgreement":true}');
  assert.equal(holder.subId, TP_ACTION_ID);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 75%（已用 25%）/);
  assert.equal(sandbox.__aiproQuotaActionId, TP_ACTION_ID);
  assert.equal(isQuotaLabel(sandbox.__aiproCachedQuota.label), true);
});

test('hook trigger: preloadHatchSettingsData loads settings chunk', async () => {
  const holder = {};
  const preloadEntry = [null, 777, (ctx) => {
    var preloadHatchSettingsData = async function () {
      holder.preloaded = true;
      holder.runtime.chunks.push(subModuleEntry(holder, 60));
    };
    ctx.s(["preloadHatchSettingsData", 0, preloadHatchSettingsData]);
  }];
  const runtime = fakeTurbopack([preloadEntry]);
  holder.runtime = runtime;
  let fetches = 0;
  const { sandbox } = turbopackHookPage(runtime, () => {
    fetches += 1;
    return Promise.resolve({
      ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve(''),
    });
  });
  sandbox.__aiproTriggerQuota(true);
  await sleep(80);
  assert.equal(holder.preloaded, true);
  assert.equal(fetches, 0);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 40%（已用 60%）/);
});

test('hook trigger: callServer from tp.c when no action module', async () => {
  const holder = {};
  const routerEntry = [null, 555, (ctx) => {
    var callServer = async function (aid, args) {
      holder.call = [aid, args];
      return { subscription: { usage: { percentUsed: 80 } } };
    };
    ctx.s(["callServer", 0, callServer]);
  }];
  const runtime = fakeTurbopack([routerEntry]);
  runtime.instantiate(555); // router module already live in tp.c
  let fetches = 0;
  const { sandbox } = turbopackHookPage(runtime, () => {
    fetches += 1;
    return Promise.resolve({
      ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve(''),
    });
  });
  sandbox.__aiproTriggerQuota(true);
  await sleep(80);
  assert.equal(fetches, 0);
  assert.equal(JSON.stringify(holder.call[1]), '[{"includeAgreement":true}]');
  assert.match(holder.call[0], /^[0-9a-f]{32,64}$/);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 20%（已用 80%）/);
});

test('probe: Turbopack result object serialized to payload label', async () => {
  const holder = {};
  const runtime = fakeTurbopack([subModuleEntry(holder, 10)]);
  const fetchCalls = [];
  const sandbox = {
    console, setTimeout, clearTimeout, AbortController, URL,
    location: { hostname: 'muse.ai', origin: 'https://muse.ai', pathname: '/' },
    document: {
      body: { innerText: 'hello' },
      querySelectorAll: () => [],
      currentScript: null,
    },
    performance: { getEntriesByType: () => [] },
    TURBOPACK: runtime.chunks,
    localStorage: { length: 0, key: () => null, getItem: () => null },
    sessionStorage: { length: 0, key: () => null, getItem: () => null },
    fetch: (url, init) => {
      fetchCalls.push({ url, init });
      return Promise.resolve({
        ok: false, status: 409, url: 'https://muse.ai/',
        text: () => Promise.resolve('action not found'),
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const out = await vm.runInContext(QUOTA_PROBE_SCRIPT, sandbox);
  assert.match(parseQuotaProbe(out), /^剩余 90%（已用 10%）/);
  assert.ok(out.diag.endpoints.includes('turbopack-action:200'));
  assert.equal(out.diag.actionFound, true);
  // No raw next-action POST was needed.
  assert.equal(fetchCalls.some(
    (c) => c.init?.headers?.['Next-Action']), false);
  assert.equal(JSON.stringify(holder.subArgs), '{"includeAgreement":true}');
});

test('hook trigger diag: no Turbopack runtime is recorded, wait resolves', async () => {
  let fetches = 0;
  const { sandbox } = turbopackHookPage({ chunks: undefined }, () => {
    fetches += 1;
    return Promise.resolve({
      ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve(''),
    });
  });
  const waited = vm.runInContext(quotaTriggerScript(true, true), sandbox);
  assert.equal(typeof waited.then, 'function');
  assert.equal(await waited, true);
  assert.match(sandbox.__aiproQuotaTriggerDiag, /^turbopack:no-runtime-/);
  assert.equal(fetches, 1); // raw POST fallback still tried
});

test('hook trigger: webpackChunk_N_E runtime (no TURBOPACK global)', async () => {
  const holder = {};
  const factory = (module, exports, require) => {
    var callServer = function () {};
    var findSourceMapURL = function () {};
    var createServerReference = function (id) {
      return async function (args) {
        holder.subArgs = args;
        holder.subId = id;
        return { subscription: { usage: {
          percentUsed: 30, state: 'ACTIVE',
          resetsAt: '2026-12-20T00:00:00Z',
        } } };
      };
    };
    exports.fetchSubscriptionAction = (0, createServerReference)("a1b2c3d4e5f60718293a4b5c6d7e8f90", callServer, void 0, findSourceMapURL, "fetchSubscriptionAction");
  };
  const req = (id) => {
    if (!req.c[id]) {
      const module = { exports: {} };
      req.c[id] = module;
      req.m[id](module, module.exports, req);
    }
    return req.c[id].exports;
  };
  req.m = { 4242: factory };
  req.c = {};
  const chunks = [[[123], { 4242: factory }]];
  const origPush = chunks.push.bind(chunks);
  chunks.push = (entry) => {
    const n = origPush(entry);
    if (typeof entry[2] === 'function') entry[2](req);
    return n;
  };
  let fetches = 0;
  const { sandbox } = turbopackHookPage({ chunks: undefined }, () => {
    fetches += 1;
    return Promise.resolve({
      ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve(''),
    });
  });
  sandbox.webpackChunk_N_E = chunks;
  assert.equal(sandbox.__aiproTriggerQuota(true), true);
  await sleep(80);
  assert.equal(fetches, 0);
  assert.equal(JSON.stringify(holder.subArgs), '{"includeAgreement":true}');
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 70%（已用 30%）/);
});

test('hook trigger: drained Turbopack {push} runtime, factories via ctx.M', async () => {
  const holder = {};
  const runtime = fakeTurbopack([subModuleEntry(holder, 25)]);
  let fetches = 0;
  const { sandbox } = turbopackHookPage(
    { chunks: runtime.drained }, () => {
      fetches += 1;
      return Promise.resolve({
        ok: false, status: 409,
        headers: { get: () => 'text/x-component' },
        clone() { return this; }, text: () => Promise.resolve(''),
      });
    });
  assert.equal(Array.isArray(sandbox.TURBOPACK), false);
  assert.equal(sandbox.__aiproTriggerQuota(true), true);
  await sleep(120);
  assert.equal(fetches, 0);
  assert.equal(JSON.stringify(holder.subArgs), '{"includeAgreement":true}');
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 75%（已用 25%）/);
});

test('hook trigger: renamed subscription action (no-subs-3241m1p)', async () => {
  const holder = {};
  const entry = [null, 4243, (ctx) => {
    var callServer = function () {};
    var findSourceMapURL = function () {};
    var createServerReference = function (id) {
      return async function () {
        return { subscription: { usage: { percentUsed: 42 } } };
      };
    };
    var getSubscriptionQuota = (0, createServerReference)("a1b2c3d4e5f60718293a4b5c6d7e8f90", callServer, void 0, findSourceMapURL, "getSubscriptionQuota");
    ctx.s(["getSubscriptionQuota", 0, getSubscriptionQuota]);
  }];
  const runtime = fakeTurbopack([entry]);
  const { sandbox } = turbopackHookPage(runtime, () => Promise.resolve({
    ok: false, status: 409,
    headers: { get: () => 'text/x-component' },
    clone() { return this; }, text: () => Promise.resolve(''),
  }));
  sandbox.__aiproTriggerQuota(true);
  await sleep(120);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 58%（已用 42%）/);
});

test('hook trigger: manifest chunk injection loads subscription (invoke-empty csr7)', async () => {
  const holder = {};
  const hatchEntry = [null, 888, (ctx) => {
    var callServer = function () {};
    var findSourceMapURL = function () {};
    var createServerReference = function () {
      return async function () { return {}; };
    };
    var fetchHatchNameRequirementAction = (0, createServerReference)("b1b2c3d4e5f60718293a4b5c6d7e8f90", callServer, void 0, findSourceMapURL, "fetchHatchNameRequirementAction");
    ctx.s(["fetchHatchNameRequirementAction", 0, fetchHatchNameRequirementAction]);
  }];
  const runtime = fakeTurbopack([hatchEntry]);
  const chunkText = 'x=(0,y.createServerReference)("a1b2c3d4e5f60718293a4b5c6d7e8f90",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction");percentUsed';
  const fetchImpl = (url) => {
    const u = String(url);
    if (u.includes('app-build-manifest.json')) {
      return Promise.resolve({ ok: true,
        headers: { get: () => 'application/json' },
        clone() { return this; },
        json: () => Promise.resolve({ pages: { '/settings': ['static/chunks/settings-abc.js'] } }),
        text: () => Promise.resolve('{}') });
    }
    if (u.includes('settings-abc.js')) {
      return Promise.resolve({ ok: true,
        headers: { get: () => 'text/javascript' },
        clone() { return this; },
        text: () => Promise.resolve(chunkText) });
    }
    return Promise.resolve({ ok: false, status: 409,
      headers: { get: () => 'text/x-component' },
      clone() { return this; }, text: () => Promise.resolve('') });
  };
  const { sandbox } = turbopackHookPage(runtime, fetchImpl);
  sandbox.__NEXT_DATA__ = { buildId: 'build123' };
  sandbox.document = {
    currentScript: null, readyState: 'complete',
    scripts: [{ src: 'https://muse.ai/_next/static/build123/_buildManifest.js' }],
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ remove() {} }),
    head: { appendChild(el) {
      runtime.chunks.push(subModuleEntry(holder, 15));
      if (el.onload) el.onload();
    } },
  };
  sandbox.__aiproTriggerQuota(true);
  await sleep(300);
  assert.match(sandbox.__aiproCachedQuota.label, /^剩余 85%（已用 15%）/);
  assert.equal(holder.subId, TP_ACTION_ID);
});
