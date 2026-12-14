/**
 * In-page Muse quota via the page's own Next.js/Turbopack runtime.
 *
 * Why: a raw same-origin POST with only `Next-Action: <id>` now
 * answers 409 "action not found" — the server action dispatch
 * expects the App Router state the page's own callServer attaches.
 * Calling the page's real `fetchSubscriptionAction` reference (or
 * its `callServer`) lets Next build that request itself.
 *
 * Clean-room reimplementation of the approach used by
 * ldjx7/multi-agent-account-manager （叠号， Apache-2.0; see NOTICE):
 * capture a Turbopack context, find module factories whose source
 * mentions fetchSubscriptionAction / preloadHatchSettingsData,
 * preload the settings chunk when the action module is not
 * registered yet, then invoke the action in-page. No code copied.
 *
 * Runtime shape (verified against public Next/Turbopack runtime
 * chunks, 2026-12-14): chunks register as
 * `(globalThis.TURBOPACK ||= []).push([script, id, factory, ...])`,
 * but once the runtime chunk executes it drains that queue and
 * REPLACES the global: `globalThis.TURBOPACK = { push: registerChunk }`.
 * On a fully loaded page TURBOPACK is therefore a plain object with
 * a push function, NOT an array, and the queue no longer holds any
 * factories — the Windows diagnostic
 * `turbopack:no-runtime-TURBOPACK+__next_f+__webpack_hash__/complete/275s`
 * was exactly this state misread as "no runtime". Factories live in
 * the runtime's moduleFactories Map, exposed on every module
 * context as `ctx.M`; registerChunk([chunkPath, id, factory]) +
 * registerChunk([chunkPath, {otherChunks, runtimeModuleIds}])
 * instantiates a throwaway module whose factory receives that ctx.
 *
 * This is a script fragment (not a module): quota.ts embeds it in
 * QUOTA_PROBE_SCRIPT and quotaHook.ts in QUOTA_HOOK_SCRIPT (whose
 * Android twin QuotaHook.java carries the same text). It defines
 * `__aiproTurbopackQuota(knownActionId)` ->
 * Promise<{text, actionId, via} | null>, where text is the action
 * result object serialized as JSON for the existing quota parsers.
 * It never throws and every await is time-bounded.
 */
export const TURBOPACK_QUOTA_SCRIPT = `
  const __aiproTurbopackQuota = async (knownActionId) => {
    const TP_TIMEOUT = 6000;
    const withTimeout = (p, ms) => Promise.race([
      Promise.resolve(p),
      new Promise((unused, reject) =>
        setTimeout(() => reject(new Error('turbopack timeout')), ms)),
    ]);
    const serialize = (result) => {
      if (result == null) return '';
      if (typeof result === 'string') return result;
      try { return JSON.stringify(result) || ''; } catch (e) {
        // Circular result: keep only the quota-shaped top-level keys.
        try {
          const picked = {};
          ['subscription', 'usage', 'percentUsed', 'quotaStatus',
            'state', 'resetsAt', 'topupLabel', 'topupBalance',
            'topupTotal', 'usageRowValueLabel'].forEach((k) => {
            if (result[k] != null) picked[k] = result[k];
          });
          return JSON.stringify(picked);
        } catch (e2) { return ''; }
      }
    };
    const hasSignal = (text) => /(percentUsed|quotaStatus|usageRowValueLabel|topup|resetsAt|"state"\\s*:\\s*"(UNLIMITED|ACTIVE|DEPLETED)")/
      .test(text || '');
    // ---- runtime discovery: Turbopack OR webpack ----
    // TURBOPACK starts as a chunk queue array; after the runtime
    // loads it is { push: registerChunk } (see header). Both count
    // as a live runtime. Webpack builds expose webpackChunk_N_E /
    // webpackChunk* arrays instead. Wait briefly for hydration.
    const turbopackPush = () => {
      const tp = globalThis.TURBOPACK;
      return tp && typeof tp.push === 'function'
        ? tp.push.bind(tp) : null;
    };
    const runtimePresent = () => Boolean(turbopackPush())
      || runtimeArrays().length > 0;
    const runtimeArrays = () => {
      const out = [];
      const seen = new Set();
      const push = (v) => {
        if (Array.isArray(v) && !seen.has(v)) { seen.add(v); out.push(v); }
      };
      push(globalThis.TURBOPACK);
      push(globalThis.webpackChunk_N_E);
      try {
        for (const k of Object.keys(globalThis)) {
          if (/^webpackChunk/.test(k)) push(globalThis[k]);
        }
      } catch (e) {}
      return out;
    };
    const runtimeFingerprint = () => {
      let names = [];
      try {
        names = Object.keys(globalThis)
          .filter((k) => /turbopack|webpack|__next/i.test(k)).slice(0, 6);
      } catch (e) {}
      const ready = typeof document !== 'undefined'
        ? document.readyState : '?';
      const scripts = typeof document !== 'undefined'
        && document.scripts ? document.scripts.length : 0;
      const tp = globalThis.TURBOPACK;
      const shape = Array.isArray(tp) ? 'array'
        : tp && typeof tp.push === 'function' ? 'obj-push'
        : tp ? typeof tp : 'none';
      return (names.join('+') || 'none') + ':' + shape
        + '/' + ready + '/' + scripts + 's';
    };
    const waitRuntime = async () => {
      const deadline = Date.now() + 5000;
      for (;;) {
        if (runtimePresent()) return true;
        if (Date.now() >= deadline) return false;
        await new Promise((r) => setTimeout(r, 100));
      }
    };
    // ---- collect [moduleId, factory] pairs from chunk registrations ----
    // Shapes: [script, id, factory, ...], several ids sharing one
    // factory, [script, {id: factory}], nested groups, and entry
    // objects {otherChunks, runtimeModuleIds} (no factories).
    const collect = (tp) => {
      const mods = new Map();
      const add = (id, factory) => {
        if ((typeof id !== 'number' && typeof id !== 'string')
            || typeof factory !== 'function') return;
        const key = String(id);
        if (!mods.has(key)) mods.set(key, { id: id, factory: factory, src: null });
      };
      const walk = (items) => {
        if (!Array.isArray(items)) return;
        let pending = [];
        for (const item of items) {
          if (Array.isArray(item)) { walk(item); pending = []; continue; }
          if (typeof item === 'function') {
            pending.forEach((id) => add(id, item));
            pending = [];
            continue;
          }
          if (item && typeof item === 'object') {
            if (!Array.isArray(item.otherChunks)
                && !Array.isArray(item.runtimeModuleIds)) {
              for (const k of Object.keys(item)) {
                if (typeof item[k] === 'function') {
                  add(/^\\d+$/.test(k) ? Number(k) : k, item[k]);
                }
              }
            }
            pending = [];
            continue;
          }
          if (typeof item === 'number' || typeof item === 'string') {
            pending.push(item);
          }
        }
      };
      for (const chunks of runtimeArrays()) {
        for (const entry of chunks) {
          if (Array.isArray(entry)) {
            // Webpack: [[chunkIds], {id: factory}, runtimeFn?]
            if (entry[1] && typeof entry[1] === 'object'
                && !Array.isArray(entry[1])) walk([entry[1]]);
            walk(entry.slice(1));
          } else if (entry && typeof entry === 'object') walk([entry]);
        }
      }
      // Turbopack ctx.M is the runtime moduleFactories Map — after
      // the queue is drained this is the ONLY place factories live.
      const factories = tp && tp.M;
      if (factories && typeof factories.forEach === 'function') {
        try {
          factories.forEach((factory, id) => add(id, factory));
        } catch (e) {}
      } else if (factories && typeof factories === 'object') {
        for (const k of Object.keys(factories)) {
          add(/^\d+$/.test(k) ? Number(k) : k, factories[k]);
        }
      }
      // Webpack require.m holds every registered factory, including
      // chunks whose registration entry was already drained.
      const req = window.__aiproWebpackRequire;
      if (req && req.m && typeof req.m === 'object') {
        for (const k of Object.keys(req.m)) {
          add(/^\d+$/.test(k) ? Number(k) : k, req.m[k]);
        }
      }
      return mods;
    };
    const srcOf = (mod) => {
      if (mod.src == null) {
        try { mod.src = Function.prototype.toString.call(mod.factory); }
        catch (e) { mod.src = ''; }
      }
      return mod.src;
    };
    // ---- find the subscription action + settings preload modules ----
    const scan = (mods) => {
      // Exact Turbopack binding shape: (0, x.createServerReference)
      // ("id", callServer, ..., "fetchSubscriptionAction").
      // Diagnostic no-subs-3241m1p (2026-12-14): runtime captured,
      // 3241 factories, 1 preload, ZERO modules matched the exact
      // name — so the action is renamed, re-exported under another
      // name, or lives in the not-yet-loaded settings chunk. Scan
      // every createServerReference binding name and keep any
      // subscription/quota/billing/settings-shaped one as candidate.
      const binding = /createServerReference\\s*\\)?\\s*\\(\\s*["']([0-9a-f]{32,64})["'][^;]{0,300}?["']([A-Za-z_$][\\w$]*)["']\\s*\\)/gi;
      const subs = [];
      const preload = [];
      const names = [];
      let aid = null;
      let csr = 0;
      for (const mod of mods.values()) {
        const src = srcOf(mod);
        if (!src) continue;
        if (/preloadHatchSettingsData|preload\\w*Settings|HatchSettings/.test(src)) {
          const score = /["']preloadHatchSettingsData["']/.test(src) ? 0
            : src.includes('.A(') ? 1 : 2;
          preload.push({ mod: mod, score: score });
        }
        let m;
        binding.lastIndex = 0;
        let best = null;
        while ((m = binding.exec(src)) !== null) {
          csr += 1;
          const name = m[2];
          if (names.length < 8 && !names.includes(name)) names.push(name);
          if (/^(.)\\1+$/.test(m[1])) continue;
          const score = name === 'fetchSubscriptionAction' ? 0
            : /subscription/i.test(name) ? 1
            : /quota|billing|usage/i.test(name) ? 2
            : /settings|hatch/i.test(name) ? 3 : -1;
          if (score >= 0 && (!best || score < best.score)) {
            best = { score: score, aid: m[1] };
          }
        }
        if (best) {
          subs.push({ mod: mod, score: best.score });
          if (!aid || best.score === 0) aid = best.aid;
        } else if (/["']fetchSubscriptionAction["']/.test(src)
            || (/percentUsed|quotaStatus/.test(src)
              && src.includes('createServerReference'))) {
          subs.push({ mod: mod, score: 4 });
        }
      }
      subs.sort((a, b) => a.score - b.score);
      preload.sort((a, b) => a.score - b.score);
      return {
        subs: subs.map((x) => x.mod),
        preload: preload.map((x) => x.mod),
        aid: aid, csr: csr, names: names,
      };
    };
    // ---- capture a Turbopack context (tp.i / tp.A / tp.c) ----
    // Register a throwaway module, then ask the runtime to
    // instantiate it via a runtimeModuleIds entry; the factory
    // receives the context object as its first argument. Cached on
    // window; a failed capture is negative-cached briefly so a
    // page without the runtime does not stall every trigger.
    const captureCtx = async (mods) => {
      const cached = window.__aiproTurbopackCtx;
      if (cached && typeof cached.i === 'function') return cached;
      if (Date.now() - (window.__aiproTurbopackCtxFailAt || 0) < 30000) {
        return null;
      }
      const push = turbopackPush();
      if (!push) {
        return captureWebpackCtx();
      }
      let fakeId = 1900000000 + Math.floor(Math.random() * 100000000);
      while (mods.has(String(fakeId))) fakeId += 1;
      let captured = null;
      const factory = (ctx) => { captured = ctx; };
      // registerChunk(registration): length 2 means the second item
      // is runtimeParams {otherChunks, runtimeModuleIds}; any other
      // length installs [id, factory, ...] from offset 1. The first
      // item is the chunk: a string path is accepted as-is, a script
      // element contributes its src. Newer shared-runtime builds
      // also accept a bare push({otherChunks, runtimeModuleIds}).
      const chunkPath = 'static/chunks/aipro-quota-probe.js';
      const script = typeof document !== 'undefined'
        && typeof document.querySelector === 'function'
        ? document.querySelector('script[src*="/_next/static/"]')
        : null;
      const attempts = [
        () => {
          push([chunkPath, fakeId, factory]);
          push([chunkPath,
            { otherChunks: [], runtimeModuleIds: [fakeId] }]);
        },
        () => {
          push({ otherChunks: [], runtimeModuleIds: [fakeId] });
        },
        () => {
          if (!script) throw new Error('no script');
          push([script, fakeId + 1, factory]);
          push([script,
            { otherChunks: [], runtimeModuleIds: [fakeId + 1] }]);
        },
      ];
      for (const attempt of attempts) {
        if (captured) break;
        try { attempt(); } catch (e) { continue; }
        const deadline = Date.now() + 800;
        while (!captured && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 25));
        }
      }
      if (captured && typeof captured.i === 'function') {
        window.__aiproTurbopackCtx = captured;
        return captured;
      }
      window.__aiproTurbopackCtxFailAt = Date.now();
      return null;
    };
    // Webpack: push a chunk whose runtime callback receives
    // __webpack_require__; adapt it to the tp.i/tp.A/tp.c shape.
    const captureWebpackCtx = async () => {
      const cachedReq = window.__aiproWebpackRequire;
      const adapt = (req) => ({
        i: (id) => req(id),
        A: async (id) => req(id),
        c: req.c || {},
      });
      if (typeof cachedReq === 'function') return adapt(cachedReq);
      const arrays = runtimeArrays()
        .filter((a) => a !== globalThis.TURBOPACK);
      for (const arr of arrays) {
        if (typeof arr.push !== 'function') continue;
        let capturedReq = null;
        try {
          arr.push([[], {}, (req) => { capturedReq = req; }]);
        } catch (e) {}
        const deadline = Date.now() + 1500;
        while (!capturedReq && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 25));
        }
        if (typeof capturedReq === 'function') {
          window.__aiproWebpackRequire = capturedReq;
          window.__aiproTurbopackCtx = adapt(capturedReq);
          return window.__aiproTurbopackCtx;
        }
      }
      window.__aiproTurbopackCtxFailAt = Date.now();
      return null;
    };
    const actionFnOf = (ns) => {
      if (!ns) return null;
      const holders = [ns, ns.default];
      for (const h of holders) {
        if (!h || typeof h !== 'object') continue;
        if (typeof h.fetchSubscriptionAction === 'function') {
          return h.fetchSubscriptionAction;
        }
        for (const k of Object.keys(h)) {
          if (/subscription|quota|billing/i.test(k)
              && typeof h[k] === 'function') return h[k];
        }
      }
      return null;
    };
    // tp.i(subModId) -> namespace -> fn({includeAgreement:true});
    // the returned object is the decoded server-action result.
    const invokeSub = async (tp, mod) => {
      const namespaces = [];
      try { namespaces.push(tp.i(mod.id)); } catch (e) {}
      if (namespaces.length === 0 && typeof tp.A === 'function') {
        try {
          namespaces.push(await withTimeout(tp.A(mod.id), TP_TIMEOUT));
        } catch (e) {}
      }
      for (const ns of namespaces) {
        const fn = actionFnOf(ns);
        if (!fn) continue;
        const result = await withTimeout(
          fn({ includeAgreement: true }), TP_TIMEOUT);
        return serialize(result);
      }
      return '';
    };
    // Load the settings chunk: tp.A(preloadId).then(ns => preload())
    // or tp.i(preloadId).preloadHatchSettingsData(), or the .A(loader)
    // ids the preload module itself references.
    const tryPreload = async (tp, mod) => {
      let called = false;
      const callPreload = async (ns) => {
        if (!ns) return;
        const holders = [ns, ns.default];
        const fns = [];
        for (const h of holders) {
          if (!h || typeof h !== 'object') continue;
          for (const k of Object.keys(h)) {
            if (typeof h[k] !== 'function') continue;
            if (k === 'preloadHatchSettingsData') fns.unshift(h[k]);
            else if (/preload|hatch|settings/i.test(k)) fns.push(h[k]);
          }
        }
        if (fns.length === 0 && typeof ns.default === 'function') {
          fns.push(ns.default);
        }
        for (const fn of fns.slice(0, 3)) {
          called = true;
          await withTimeout(fn(), TP_TIMEOUT).catch(() => {});
        }
      };
      if (typeof tp.A === 'function') {
        try {
          await callPreload(await withTimeout(tp.A(mod.id), TP_TIMEOUT));
        } catch (e) {}
      }
      if (!called) {
        try { await callPreload(tp.i(mod.id)); } catch (e) {}
      }
      if (typeof tp.A === 'function') {
        const loaders = Array.from(
          srcOf(mod).matchAll(/\.A\((\d+)\)/g)).slice(0, 6);
        for (const m of loaders) {
          try {
            const ns = await withTimeout(tp.A(Number(m[1])), TP_TIMEOUT);
            called = true;
            await callPreload(ns);
          } catch (e) {}
        }
      }
      return called;
    };

    // Subscription action in an unloaded lazy chunk (diag
    // invoke-empty-3170m1p-csr7-preY-updateUserPreferencesAction,...:
    // preload ran, only hatch actions registered). Fetch the Next
    // chunk manifests, scan unloaded chunk JS for the subscription
    // binding, inject matching chunks so their factories register
    // in ctx.M, then rescan. Also extract the action id from chunk
    // text for the callServer fallback.
    let manifestDiag = '';
    let manifestAid = '';
    const loadManifestChunks = async () => {
      manifestDiag = '-mf0';
      if (typeof fetch !== 'function' || typeof document === 'undefined'
          || !document.scripts) return 0;
      const scriptSrcs = Array.from(document.scripts)
        .map((el) => el.src || '').filter(Boolean);
      const loaded = new Set(scriptSrcs);
      let buildId = window.__NEXT_DATA__ && window.__NEXT_DATA__.buildId;
      if (!buildId) {
        for (const src of scriptSrcs) {
          const m = src.match(/\\/_next\\/static\\/([^/]+)\\/(?:_buildManifest|_ssgManifest)/);
          if (m) { buildId = m[1]; break; }
        }
      }
      if (!buildId) { manifestDiag = '-mf-nobuild'; return 0; }
      const base = '/_next/static/' + buildId + '/';
      const urls = [];
      const seen = new Set();
      const collectUrls = (v) => {
        if (typeof v === 'string') {
          if (/\\.js(\\?|$)/.test(v) && !seen.has(v)) {
            seen.add(v); urls.push(v);
          }
        } else if (Array.isArray(v)) v.forEach(collectUrls);
        else if (v && typeof v === 'object') {
          Object.values(v).forEach(collectUrls);
        }
      };
      for (const name of ['app-build-manifest.json', 'build-manifest.json']) {
        try {
          const r = await withTimeout(fetch(base + name,
            { credentials: 'include' }), TP_TIMEOUT);
          if (r && r.ok) collectUrls(await r.json().catch(() => null));
        } catch (e) {}
        if (urls.length) break;
      }
      const abs = (u) => u.startsWith('http') ? u
        : u.startsWith('/') ? u : '/_next/' + u.replace(/^\\.?\\//, '');
      const candidates = urls.map(abs)
        .filter((u) => !loaded.has(u)
          && !/polyfill|framework|main-app|webpack/.test(u))
        .sort((a, b) => {
          const score = (u) => /settings|usage|subscription|billing|hatch|account/i
            .test(u) ? 0 : 1;
          return score(a) - score(b);
        }).slice(0, 96);
      let injected = 0;
      const binding = /createServerReference\\s*\\)?\\s*\\(\\s*["']([0-9a-f]{32,64})["'][^;]{0,300}?["']fetchSubscriptionAction["']\\s*\\)/i;
      for (let i = 0; i < candidates.length && injected < 3; i += 8) {
        const batch = candidates.slice(i, i + 8);
        const texts = await Promise.all(batch.map(async (u) => {
          try {
            const r = await withTimeout(fetch(u,
              { credentials: 'include' }), TP_TIMEOUT);
            return r && r.ok ? await r.text() : '';
          } catch (e) { return ''; }
        }));
        for (let j = 0; j < batch.length; j += 1) {
          const text = texts[j] || '';
          const hit = text.includes('fetchSubscriptionAction')
            || (text.includes('percentUsed')
              && text.includes('createServerReference'));
          if (!hit) continue;
          const m = text.match(binding);
          if (m && !/^(.)\\1+$/.test(m[1])) manifestAid = m[1];
          await new Promise((resolve) => {
            try {
              const el = document.createElement('script');
              el.src = batch[j];
              el.async = true;
              el.onload = el.onerror = () => { el.remove(); resolve(); };
              setTimeout(resolve, 4000);
              (document.head || document.documentElement).appendChild(el);
            } catch (e) { resolve(); }
          });
          injected += 1;
        }
      }
      manifestDiag = '-mf' + candidates.length + '-inj' + injected
        + (manifestAid ? '-aid' : '');
      return injected;
    };
    // Last resort: nudge the settings UI so Next lazy-loads its
    // chunk. Prefer link prefetch (hover/focus, no navigation);
    // only click a settings/usage button if no link exists, then
    // Escape to close whatever opened.
    let uiDiag = '';
    const triggerSettingsUi = async () => {
      uiDiag = '-ui0';
      if (typeof document === 'undefined'
          || typeof document.querySelectorAll !== 'function') return false;
      try {
        const links = Array.from(document.querySelectorAll(
          'a[href*="settings" i],a[href*="usage" i],a[href*="billing" i]'));
        if (links.length) {
          for (const a of links.slice(0, 3)) {
            a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
            if (typeof a.focus === 'function') a.focus();
          }
          uiDiag = '-ui-prefetch';
          await new Promise((r) => setTimeout(r, 800));
          return true;
        }
        const els = Array.from(document.querySelectorAll(
          'button,[role="button"],[aria-label]'));
        const target = els.find((el) => /settings|设置|usage|用量|subscription|订阅/i
          .test((el.getAttribute && (el.getAttribute('aria-label') || ''))
            + ' ' + (el.textContent || '')));
        if (!target || typeof target.click !== 'function') return false;
        target.click();
        uiDiag = '-ui-click';
        await new Promise((r) => setTimeout(r, 1000));
        document.dispatchEvent(new KeyboardEvent('keydown',
          { key: 'Escape', bubbles: true }));
        return true;
      } catch (e) { return false; }
    };
    // Last in-page resort: Next's own callServer from the module
    // cache (tp.c), which attaches the router state a raw POST lacks.
    const tryCallServer = async (tp, aid, mods) => {
      if (!aid || !tp.c || typeof tp.c !== 'object') return '';
      const seen = new Set();
      let attempts = 0;
      for (const key of Object.keys(tp.c)) {
        const mod = tp.c[key];
        if (!mod) continue;
        const holders = [mod.exports, mod.namespaceObject,
          mod.exports && mod.exports.default,
          mod.namespaceObject && mod.namespaceObject.default];
        for (const holder of holders) {
          if (!holder || typeof holder.callServer !== 'function'
              || seen.has(holder.callServer)) continue;
          seen.add(holder.callServer);
          attempts += 1;
          if (attempts > 3) return '';
          try {
            const result = await withTimeout(
              holder.callServer(aid, [{ includeAgreement: true }]),
              TP_TIMEOUT);
            const text = serialize(result);
            if (text && hasSignal(text)) return text;
          } catch (e) {}
        }
      }
      // tp.c is often empty in prod: instantiate modules whose
      // factory mentions callServer and search their exports.
      if (mods) {
        let tried = 0;
        for (const mod of mods.values()) {
          if (tried >= 5) break;
          const src = srcOf(mod);
          if (!src || !src.includes('callServer')
              || !src.includes('createServerReference')) continue;
          tried += 1;
          let ns = null;
          try { ns = tp.i(mod.id); } catch (e) { continue; }
          const holders = [ns, ns && ns.default];
          for (const holder of holders) {
            if (!holder || typeof holder.callServer !== 'function'
                || seen.has(holder.callServer)) continue;
            seen.add(holder.callServer);
            try {
              const result = await withTimeout(
                holder.callServer(aid, [{ includeAgreement: true }]),
                TP_TIMEOUT);
              const text = serialize(result);
              if (text && hasSignal(text)) return text;
            } catch (e) {}
          }
        }
      }
      return '';
    };
    const fail = (stage) => ({ text: '',
      actionId: knownActionId || '', via: 'turbopack',
      diag: 'turbopack:' + stage });
    try {
      if (!(await waitRuntime())) {
        return fail('no-runtime-' + runtimeFingerprint());
      }
      let mods = collect();
      const tp = await captureCtx(mods);
      if (tp) mods = collect(tp);
      if (!tp) {
        return fail('no-ctx-' + mods.size + 'm-' + runtimeFingerprint());
      }
      let found = scan(mods);
      let fallbackText = '';
      const attemptSubs = async () => {
        for (const mod of found.subs.slice(0, 3)) {
          const text = await invokeSub(tp, mod).catch(() => '');
          if (text && hasSignal(text)) return text;
          if (text && !fallbackText) fallbackText = text;
        }
        return '';
      };
      let text = await attemptSubs();
      if (text) {
        return { text: text, actionId: found.aid || knownActionId || '',
          via: 'turbopack' };
      }
      // Action module not registered yet (settings chunk lazy):
      // preload, rescan the newly pushed chunks, retry.
      let preloadCalled = false;
      for (const pre of found.preload.slice(0, 3)) {
        if (await tryPreload(tp, pre).catch(() => false)) {
          preloadCalled = true;
        }
        // Chunk registration is async: poll-rescan up to ~600ms
        // until the subscription module lands in ctx.M.
        let rescanned = scan(collect(tp));
        for (let i = 0; i < 6 && rescanned.subs.length === 0; i += 1) {
          await new Promise((r) => setTimeout(r, 100));
          mods = collect(tp);
          rescanned = scan(mods);
        }
        mods = collect(tp);
        if (rescanned.aid) found.aid = rescanned.aid;
        found.subs = rescanned.subs;
        found.preload = rescanned.preload;
        found.csr = rescanned.csr;
        found.names = rescanned.names;
        text = await attemptSubs();
        if (text) {
          return { text: text, actionId: found.aid || knownActionId || '',
            via: 'turbopack-preload' };
        }
      }
      // Still nothing: subscription chunk never loaded. Pull it
      // via the build manifest, then via settings UI prefetch.
      if (!text) {
        await loadManifestChunks().catch(() => 0);
        mods = collect(tp);
        const rescanned = scan(mods);
        if (rescanned.aid) found.aid = rescanned.aid;
        found.subs = rescanned.subs;
        found.csr = rescanned.csr;
        found.names = rescanned.names;
        text = await attemptSubs();
        if (text) {
          return { text: text,
            actionId: found.aid || manifestAid || knownActionId || '',
            via: 'turbopack-manifest' };
        }
      }
      if (!text && await triggerSettingsUi().catch(() => false)) {
        mods = collect(tp);
        const rescanned = scan(mods);
        if (rescanned.aid) found.aid = rescanned.aid;
        found.subs = rescanned.subs;
        found.csr = rescanned.csr;
        found.names = rescanned.names;
        text = await attemptSubs();
        if (text) {
          return { text: text,
            actionId: found.aid || manifestAid || knownActionId || '',
            via: 'turbopack-settings-ui' };
        }
      }
      text = await tryCallServer(tp,
        found.aid || manifestAid || knownActionId, mods);
      if (text) {
        return { text: text, actionId: found.aid || knownActionId || '',
          via: 'callServer' };
      }
      if (fallbackText) {
        return { text: fallbackText,
          actionId: found.aid || knownActionId || '', via: 'turbopack' };
      }
      return fail((found.subs.length ? 'invoke-empty' : 'no-subs')
        + '-' + mods.size + 'm' + found.preload.length + 'p'
        + '-csr' + (found.csr || 0)
        + '-pre' + (preloadCalled ? 'Y' : 'N')
        + manifestDiag + uiDiag
        + (found.names && found.names.length
          ? '-' + found.names.slice(0, 4).join(',') : ''));
    } catch (e) {
      return fail('error');
    }
  };
`;
