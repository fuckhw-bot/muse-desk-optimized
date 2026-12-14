"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_electron9 = require("electron");
var import_node_fs6 = __toESM(require("node:fs"));
var import_node_os3 = __toESM(require("node:os"));
var import_node_path6 = __toESM(require("node:path"));

// electron/menu.ts
var import_electron = require("electron");

// src/types.ts
var PLATFORM_HOME_URL = {
  muse: "https://muse.ai",
  hark: "https://hark.com",
  chatgpt: "https://chatgpt.com",
  claude: "https://claude.ai",
  gemini: "https://gemini.google.com",
  grok: "https://grok.com",
  perplexity: "https://www.perplexity.ai",
  copilot: "https://copilot.microsoft.com",
  poe: "https://poe.com",
  metaai: "https://www.meta.ai",
  deepseek: "https://chat.deepseek.com",
  doubao: "https://www.doubao.com",
  kimi: "https://kimi.moonshot.cn",
  qianwen: "https://www.qianwen.com",
  wenxin: "https://yiyan.baidu.com",
  chatglm: "https://chatglm.cn",
  yuanbao: "https://yuanbao.tencent.com",
  xinghuo: "https://xinghuo.xfyun.cn",
  hailuo: "https://hailuoai.com",
  stepfun: "https://chat.stepfun.com",
  tiktok: "https://www.tiktok.com",
  whatsapp: "https://web.whatsapp.com",
  telegram: "https://web.telegram.org",
  instagram: "https://www.instagram.com",
  facebook: "https://www.facebook.com",
  x: "https://x.com",
  custom: "https://example.com"
};
var PLATFORM_REGISTRY = [
  { id: "muse", label: "Muse", homeUrl: "https://muse.ai", cookieDomain: ".muse.ai", museSpecificFeatures: true, region: "intl", category: "ai", color: "#B85A42" },
  { id: "hark", label: "Hark", homeUrl: "https://hark.com", cookieDomain: ".hark.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#0F766E" },
  { id: "chatgpt", label: "ChatGPT", homeUrl: "https://chatgpt.com", cookieDomain: ".chatgpt.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#10A37F" },
  { id: "claude", label: "Claude", homeUrl: "https://claude.ai", cookieDomain: ".claude.ai", museSpecificFeatures: false, region: "intl", category: "ai", color: "#D97757" },
  { id: "gemini", label: "Gemini", homeUrl: "https://gemini.google.com", cookieDomain: ".gemini.google.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#4285F4" },
  { id: "grok", label: "Grok", homeUrl: "https://grok.com", cookieDomain: ".grok.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#111111" },
  { id: "perplexity", label: "Perplexity", homeUrl: "https://www.perplexity.ai", cookieDomain: ".perplexity.ai", museSpecificFeatures: false, region: "intl", category: "ai", color: "#20808D" },
  { id: "copilot", label: "Copilot", homeUrl: "https://copilot.microsoft.com", cookieDomain: ".copilot.microsoft.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#7B5EA7" },
  { id: "poe", label: "Poe", homeUrl: "https://poe.com", cookieDomain: ".poe.com", museSpecificFeatures: false, region: "intl", category: "ai", color: "#5B5BD6" },
  { id: "metaai", label: "Meta AI", homeUrl: "https://www.meta.ai", cookieDomain: ".meta.ai", museSpecificFeatures: false, region: "intl", category: "ai", color: "#0082FB" },
  { id: "deepseek", label: "DeepSeek", homeUrl: "https://chat.deepseek.com", cookieDomain: ".chat.deepseek.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#4D6BFE" },
  { id: "doubao", label: "\u8C46\u5305", homeUrl: "https://www.doubao.com", cookieDomain: ".doubao.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#3B6FF6" },
  { id: "kimi", label: "Kimi", homeUrl: "https://kimi.moonshot.cn", cookieDomain: ".kimi.moonshot.cn", museSpecificFeatures: false, region: "cn", category: "ai", color: "#16161A" },
  { id: "qianwen", label: "\u901A\u4E49\u5343\u95EE", homeUrl: "https://www.qianwen.com", cookieDomain: ".qianwen.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#615CED" },
  { id: "wenxin", label: "\u6587\u5FC3\u4E00\u8A00", homeUrl: "https://yiyan.baidu.com", cookieDomain: ".yiyan.baidu.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#315EFB" },
  { id: "chatglm", label: "\u667A\u8C31\u6E05\u8A00", homeUrl: "https://chatglm.cn", cookieDomain: ".chatglm.cn", museSpecificFeatures: false, region: "cn", category: "ai", color: "#3859FF" },
  { id: "yuanbao", label: "\u817E\u8BAF\u5143\u5B9D", homeUrl: "https://yuanbao.tencent.com", cookieDomain: ".yuanbao.tencent.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#00B578" },
  { id: "xinghuo", label: "\u8BAF\u98DE\u661F\u706B", homeUrl: "https://xinghuo.xfyun.cn", cookieDomain: ".xinghuo.xfyun.cn", museSpecificFeatures: false, region: "cn", category: "ai", color: "#E60012" },
  { id: "hailuo", label: "\u6D77\u87BA MiniMax", homeUrl: "https://hailuoai.com", cookieDomain: ".hailuoai.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#FF5C38" },
  { id: "stepfun", label: "\u8DC3\u95EE StepFun", homeUrl: "https://chat.stepfun.com", cookieDomain: ".chat.stepfun.com", museSpecificFeatures: false, region: "cn", category: "ai", color: "#6C3CE9" },
  { id: "tiktok", label: "TikTok", homeUrl: "https://www.tiktok.com", cookieDomain: ".tiktok.com", museSpecificFeatures: false, region: "intl", category: "social", color: "#FE2C55" },
  { id: "whatsapp", label: "WhatsApp", homeUrl: "https://web.whatsapp.com", cookieDomain: ".whatsapp.com", museSpecificFeatures: false, region: "intl", category: "social", hostAliases: ["whatsapp.com"], color: "#25D366" },
  { id: "telegram", label: "Telegram", homeUrl: "https://web.telegram.org", cookieDomain: ".telegram.org", museSpecificFeatures: false, region: "intl", category: "social", hostAliases: ["telegram.org", "t.me"], color: "#229ED9" },
  { id: "instagram", label: "Instagram", homeUrl: "https://www.instagram.com", cookieDomain: ".instagram.com", museSpecificFeatures: false, region: "intl", category: "social", color: "#E1306C" },
  { id: "facebook", label: "Facebook", homeUrl: "https://www.facebook.com", cookieDomain: ".facebook.com", museSpecificFeatures: false, region: "intl", category: "social", hostAliases: ["facebook.com", "fb.com"], color: "#1877F2" },
  { id: "x", label: "X", homeUrl: "https://x.com", cookieDomain: ".x.com", museSpecificFeatures: false, region: "intl", category: "social", hostAliases: ["twitter.com"], color: "#000000" },
  { id: "custom", label: "\u81EA\u5B9A\u4E49\u7AD9\u70B9", homeUrl: "https://example.com", cookieDomain: "", museSpecificFeatures: false, region: "custom", category: "custom", color: "#1677FF" }
];
var PLATFORM_LABEL = {
  muse: "Muse",
  hark: "Hark",
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
  grok: "Grok",
  perplexity: "Perplexity",
  copilot: "Copilot",
  poe: "Poe",
  metaai: "Meta AI",
  deepseek: "DeepSeek",
  doubao: "\u8C46\u5305",
  kimi: "Kimi",
  qianwen: "\u901A\u4E49\u5343\u95EE",
  wenxin: "\u6587\u5FC3\u4E00\u8A00",
  chatglm: "\u667A\u8C31\u6E05\u8A00",
  yuanbao: "\u817E\u8BAF\u5143\u5B9D",
  xinghuo: "\u8BAF\u98DE\u661F\u706B",
  hailuo: "\u6D77\u87BA MiniMax",
  stepfun: "\u8DC3\u95EE StepFun",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  custom: "\u81EA\u5B9A\u4E49\u7AD9\u70B9"
};
function platformDefinition(id) {
  return PLATFORM_REGISTRY.find((d) => d.id === id) ?? PLATFORM_REGISTRY[0];
}
function accountPlatform(account) {
  if (account.platform && PLATFORM_REGISTRY.some((d) => d.id === account.platform)) {
    return account.platform;
  }
  try {
    const host = new URL(account.url).hostname.toLowerCase();
    for (const def of PLATFORM_REGISTRY) {
      if (def.id === "custom") continue;
      const domains = [
        new URL(def.homeUrl).hostname.toLowerCase().replace(/^www\./, ""),
        def.cookieDomain.replace(/^\./, "").toLowerCase(),
        ...def.hostAliases ?? []
      ].filter(Boolean);
      if (domains.some((d) => host === d || host.endsWith("." + d))) return def.id;
    }
  } catch {
  }
  return "muse";
}
var SOCIAL_PLATFORM_IDS = PLATFORM_REGISTRY.filter((d) => d.category === "social").map((d) => d.id);

// src/lib/turbopackQuota.ts
var TURBOPACK_QUOTA_SCRIPT = `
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
      // Turbopack ctx.M is the runtime moduleFactories Map \u2014 after
      // the queue is drained this is the ONLY place factories live.
      const factories = tp && tp.M;
      if (factories && typeof factories.forEach === 'function') {
        try {
          factories.forEach((factory, id) => add(id, factory));
        } catch (e) {}
      } else if (factories && typeof factories === 'object') {
        for (const k of Object.keys(factories)) {
          add(/^d+$/.test(k) ? Number(k) : k, factories[k]);
        }
      }
      // Webpack require.m holds every registered factory, including
      // chunks whose registration entry was already drained.
      const req = window.__aiproWebpackRequire;
      if (req && req.m && typeof req.m === 'object') {
        for (const k of Object.keys(req.m)) {
          add(/^d+$/.test(k) ? Number(k) : k, req.m[k]);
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
      // name \u2014 so the action is renamed, re-exported under another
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
          srcOf(mod).matchAll(/.A((d+))/g)).slice(0, 6);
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
        const target = els.find((el) => /settings|\u8BBE\u7F6E|usage|\u7528\u91CF|subscription|\u8BA2\u9605/i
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

// src/lib/quota.ts
var DEFAULT_MUSE_SUB_ACTION_ID = "40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63";
var KEYWORD = /(剩余|额度|用量|配额|限额|可用次数|已用|quota|usage|remaining|limit|resets?|重置|恢复|刷新|weekly|additional tokens)/i;
var NOISE = /(升级|开通|购买|会员价格|套餐价格|pricing|upgrade to|subscribe now)/i;
function compact(line) {
  return line.replace(/\s+/g, " ").trim();
}
var CHAT_LINE = /(用户消息|助手消息|系统消息|user message|assistant message)/i;
var SENTENCE_PUNCT = /[。！？；;]/;
var TIMESTAMP_PREFIX = /^\d{1,2}:\d{2}(?!\s*(重置|reset\b))/i;
function normalizeQuotaLine(raw) {
  const line = compact(raw);
  if (line.length < 4 || line.length > 56) return null;
  if (!KEYWORD.test(line) && !/%\s*(used|remaining|left)/i.test(line)) {
    return null;
  }
  if (CHAT_LINE.test(line) || SENTENCE_PUNCT.test(line)) return null;
  if (TIMESTAMP_PREFIX.test(line)) return null;
  if (NOISE.test(line)) return null;
  const joined = line.replace(
    /\s+(?=(?:额度)?(?:将在|将于)\s*\d+\s*(?:天|小时|分钟)后(?:重置|恢复|刷新)$)/,
    " \xB7 "
  ).replace(
    // Not the space inside 额度将在 3 小时后重置 itself.
    /(?<!将在|将于)\s+(?=\d+\s*(?:天|小时|分钟)后(?:重置|恢复|刷新)$)/,
    " \xB7 "
  ).replace(
    /\s+(?=resets?\s+(?:in|on|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)/i,
    " \xB7 "
  ).replace(
    /\s+(?=\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?\s*(?:重置|恢复|刷新)$)/,
    " \xB7 "
  );
  return isQuotaLabel(joined) ? joined : null;
}
function parseQuotaLabel(lines) {
  const candidates = [
    ...new Set(
      lines.map(normalizeQuotaLine).filter((l) => l !== null)
    )
  ];
  if (candidates.length === 0) return null;
  const isResetOnly = (l) => /(重置|恢复|刷新|resets?)/i.test(l) && !/%|剩余|已用|用量|次|条|credits?|tokens?/i.test(l);
  const score = (l) => (isResetOnly(l) ? 0 : 8) + (/(剩余|可用次数|remaining|tokens? left)/i.test(l) ? 4 : 0) + (/(用量|配额|额度|usage|quota|weekly|% used|已用)/i.test(l) ? 3 : 0) + (/(重置|恢复|刷新|resets?)/i.test(l) ? 2 : 0) + (/%|次|条|tokens?|credits?/i.test(l) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a) || a.length - b.length);
  const best = candidates[0];
  if (!/(重置|恢复|刷新|resets?)/i.test(best)) {
    const reset = candidates.find((l) => l !== best && isResetOnly(l));
    if (reset) {
      const combined = `${best} \xB7 ${reset}`;
      if (isQuotaLabel(combined)) return combined;
    }
  }
  return isQuotaLabel(best) ? best : null;
}
function fmtReset(raw) {
  const n = typeof raw === "number" ? raw : Number(raw);
  let d = null;
  if (Number.isFinite(n) && n > 1e11) d = new Date(n);
  else if (Number.isFinite(n) && n > 1e9) d = new Date(n * 1e3);
  else if (typeof raw === "string") {
    const t = Date.parse(raw);
    if (Number.isFinite(t)) d = new Date(t);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  const wd = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"][d.getDay()];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getMonth() + 1}\u6708${d.getDate()}\u65E5 ${wd} ${hh}:${mm} \u91CD\u7F6E`;
}
function fmtResetAfter(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} \u5206\u949F\u540E\u91CD\u7F6E`;
  if (seconds < 48 * 3600) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round(seconds % 3600 / 60);
    return m > 0 ? `${h} \u5C0F\u65F6 ${m} \u5206\u949F\u540E\u91CD\u7F6E` : `${h} \u5C0F\u65F6\u540E\u91CD\u7F6E`;
  }
  return `${Math.round(seconds / 86400)} \u5929\u540E\u91CD\u7F6E`;
}
var RESET_RAW_RE = /"(?:resetsAt|resetAt|resets_at|reset_at|resetsAtMs|resetTime|nextResetAt|reset_time|dailyResetsAt|poolResetsAt)"\s*[:=]\s*"?([^",}\]]+)/i;
function parseQuotaPayload(text) {
  if (!text) return null;
  const num2 = (re) => {
    const m = text.match(re);
    if (!m) return null;
    const v = Number(m[1]);
    return Number.isFinite(v) ? v : null;
  };
  const resetRaw = text.match(RESET_RAW_RE)?.[1] ?? null;
  const resetSuffix = () => {
    const r = resetRaw ? fmtReset(resetRaw.trim()) : null;
    if (r) return ` \xB7 ${r}`;
    const after = num2(/"(?:reset_after|resetAfter|resets_in|reset_in_seconds)"\s*[:=]\s*"?([\d.]+)/i);
    const d = after != null ? fmtResetAfter(after) : null;
    return d ? ` \xB7 ${d}` : "";
  };
  const clampPct = (v) => Math.max(0, Math.min(100, v));
  let topup = text.match(/"topupLabel"\s*[:=]\s*"([^"]{1,60})"/i)?.[1]?.trim() || null;
  if (!topup) {
    const n = num2(/"topupLabel"\s*[:=]\s*"?([\d.]+)/i);
    if (n != null) topup = `\u5269\u4F59 ${Math.max(0, n)}`;
  }
  if (!topup) {
    const bal = num2(/"(?:topupBalance|topup_balance)"\s*[:=]\s*"?(-?[\d.]+)/i);
    const tot = num2(/"(?:topupTotal|topup_total)"\s*[:=]\s*"?([\d.]+)/i);
    if (bal != null && tot != null && tot > 0) {
      topup = `\u5269\u4F59 ${Math.max(0, bal)}/${tot}`;
    } else if (bal != null) {
      topup = `\u5269\u4F59 ${Math.max(0, bal)}`;
    }
  }
  const topupSuffix = topup && isQuotaLabel(`\u9644\u52A0 ${topup}`) ? ` \xB7 \u9644\u52A0 ${topup}` : "";
  const withTopup = (base) => base.length + topupSuffix.length <= 80 ? base + topupSuffix : base;
  if (/"(?:quotaStatus|quota_status|state|status)"\s*[:=]\s*"DEPLETED"/i.test(text)) {
    return withTopup(`\u5DF2\u7528\u5C3D${resetSuffix()}`);
  }
  let used = num2(/"(?:percentUsed|usedPercent|usagePercent|percent_used|used_percent)"\s*[:=]\s*"?(-?[\d.]+)/i);
  const remainingPct = num2(/"(?:percentRemaining|remainingPercent|percent_remaining|remaining_percent)"\s*[:=]\s*"?(-?[\d.]+)/i);
  if (used == null && remainingPct != null) used = 100 - clampPct(remainingPct);
  if (used == null) {
    const frac = num2(/"(?:usedRatio|usageRatio|usedFraction)"\s*[:=]\s*"?(-?[\d.]+)/i);
    if (frac != null && frac >= -1 && frac <= 2) used = clampPct(frac * 100);
  }
  if (used != null) {
    used = clampPct(used);
    const left = Math.round(100 - used);
    const label = `\u5269\u4F59 ${left}%\uFF08\u5DF2\u7528 ${Math.round(used)}%\uFF09${resetSuffix()}`;
    return withTopup(label);
  }
  const utilPairs = [
    ...text.matchAll(
      /"utilization"\s*[:=]\s*"?(-?[\d.]+)"?(?:[^}]{0,160}?"resets_at"\s*[:=]\s*"?([^",}]+))?/gi
    )
  ];
  if (utilPairs.length > 0) {
    let best = null;
    for (const m of utilPairs) {
      let v = Number(m[1]);
      if (!Number.isFinite(v)) continue;
      if (v > 0 && v <= 1) v *= 100;
      v = Math.max(0, Math.min(100, v));
      if (!best || v > best.usedPct) best = { usedPct: v, reset: m[2] ?? null };
    }
    if (best) {
      const left = Math.max(0, Math.min(100, Math.round(100 - best.usedPct)));
      const r = best.reset ? fmtReset(best.reset.trim()) : null;
      return `\u5269\u4F59 ${left}%\uFF08\u5DF2\u7528 ${Math.round(best.usedPct)}%\uFF09${r ? ` \xB7 ${r}` : resetSuffix()}`.slice(0, 72);
    }
  }
  const limitsBlock = text.match(/"limits_progress"\s*[:=]\s*\[([^\]]{0,4000})\]/i)?.[1];
  if (limitsBlock) {
    const entries = [
      ...limitsBlock.matchAll(
        /"remaining"\s*[:=]\s*"?(-?\d+)"?(?:[^}]{0,160}?"reset_after"\s*[:=]\s*"?([\d.]+))?/gi
      )
    ];
    if (entries.length > 0) {
      let tightest = null;
      for (const m of entries) {
        const remaining = Math.max(0, Number(m[1]));
        if (!Number.isFinite(remaining)) continue;
        if (!tightest || remaining < tightest.remaining) {
          tightest = { remaining, resetAfter: m[2] ? Number(m[2]) : null };
        }
      }
      if (tightest) {
        const d = tightest.resetAfter != null ? fmtResetAfter(tightest.resetAfter) : null;
        return `\u5269\u4F59 ${tightest.remaining} \u6761${d ? ` \xB7 ${d}` : resetSuffix()}`.slice(0, 72);
      }
    }
  }
  const counter = text.match(
    /"(remainingQueries|queriesRemaining|remaining_queries|remainingCredits|creditsRemaining|remaining_credits|remainingTokens|tokensRemaining|remaining_tokens|remainingMessages|messagesRemaining)"\s*[:=]\s*"?(\d[\d,]*)/i
  );
  if (counter) {
    const n = Number(counter[2].replace(/,/g, ""));
    const unit = /credit/i.test(counter[1]) ? "credits" : /token/i.test(counter[1]) ? "tokens" : "\u6761";
    if (Number.isFinite(n)) return `\u5269\u4F59 ${n} ${unit}${resetSuffix()}`.slice(0, 72);
  }
  const pair = text.match(
    /"(?:used|usage|consumed|usedCount|used_count)"\s*[:=]\s*"?([\d.]+)"?[^}]{0,100}?"(?:limit|total|quota|cap|allowance)"\s*[:=]\s*"?([\d.]+)/i
  ) ?? (() => {
    const m = text.match(
      /"(?:limit|total|quota|cap|allowance)"\s*[:=]\s*"?([\d.]+)"?[^}]{0,100}?"(?:used|usage|consumed|usedCount|used_count)"\s*[:=]\s*"?([\d.]+)/i
    );
    return m ? [m[0], m[2], m[1]] : null;
  })();
  if (pair) {
    const usedN = Number(pair[1]);
    const limitN = Number(pair[2]);
    if (Number.isFinite(usedN) && Number.isFinite(limitN) && limitN > 0) {
      const usedClamped = Math.max(0, usedN);
      const leftPct = Math.max(0, Math.min(100, Math.round((1 - usedClamped / limitN) * 100)));
      return `\u5269\u4F59 ${leftPct}%\uFF08\u5DF2\u7528 ${usedClamped}/${limitN}\uFF09${resetSuffix()}`.slice(0, 72);
    }
  }
  const rawRowValue = text.match(/"usageRowValueLabel"\s*[:=]\s*"([^"]{1,60})"/i)?.[1]?.trim();
  const rowValue = rawRowValue && isQuotaLabel(rawRowValue) ? rawRowValue : void 0;
  if (/"state"\s*[:=]\s*"UNLIMITED"/i.test(text)) {
    return withTopup(rowValue || "\u65E0\u9650\u989D\u5EA6");
  }
  if (rowValue) return withTopup(`${rowValue}${resetSuffix()}`);
  if (/"(?:quotaStatus|quota_status)"\s*[:=]\s*"LOW"/i.test(text)) return "\u989D\u5EA6\u504F\u4F4E";
  const topupOnly = topup ? `\u9644\u52A0\u989D\u5EA6 ${topup}`.slice(0, 64) : null;
  return topupOnly && isQuotaLabel(topupOnly) ? topupOnly : null;
}
function quotaReasonLabel(reason) {
  switch (reason) {
    case "ok":
      return "\u5DF2\u83B7\u53D6";
    case "not_logged_in":
      return "\u672A\u767B\u5F55";
    case "probe_error":
      return "\u63A2\u9488\u51FA\u9519";
    case "page_not_ready":
      return "\u9875\u9762\u672A\u5C31\u7EEA";
    default:
      return "\u63A2\u9488\u65E0\u4FE1\u53F7";
  }
}
function isQuotaLabel(label) {
  if (!label) return false;
  const q = label.trim();
  if (!q || q.length > 80) return false;
  if (CHAT_LINE.test(q) || SENTENCE_PUNCT.test(q)) return false;
  if (TIMESTAMP_PREFIX.test(q)) return false;
  const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
  const UNIT = String.raw`(?:次|条|点|积分|credits?|tokens?)`;
  return q.split(/\s*·\s*/).every((seg) => {
    if (!seg || seg.length > 48) return false;
    return (
      // 剩余/已用/用量 N%（已用 N%|a/b）, 剩余 12 次, 剩余 120 credits,
      // bare 剩余 30 (Hark/topup counters), 剩余额度 30.
      new RegExp(
        `^(?:\u6BCF\u5468|\u6BCF\u65E5|\u6BCF\u6708|\u672C\u5468|\u672C\u6708|\u4ECA\u65E5|\u4ECA\u5929)?\\s*(?:\u9650\u989D|\u914D\u989D)?\\s*(?:\u5DF2\u4F7F\u7528|\u5DF2\u7528|\u5269\u4F59|\u5DF2\u7528\u989D\u5EA6|\u5269\u4F59\u989D\u5EA6|\u989D\u5EA6\u5DF2\u7528|\u989D\u5EA6\u5269\u4F59|\u7528\u91CF|\u4F7F\u7528\u91CF)\\s*${NUM}\\s*(?:%(?:\uFF08\u5DF2\u7528\\s*${NUM}\\s*(?:%|\\/\\s*${NUM})\uFF09)?|${UNIT})?$`
      ).test(seg) || new RegExp(`^\u5269\u4F59\\s*${NUM}\\s*\\/\\s*${NUM}(?:\\s*${UNIT})?$`).test(seg) || new RegExp(`^(?:\u5DF2\u7528|\u7528\u91CF)\\s*${NUM}\\s*\\/\\s*${NUM}$`).test(seg) || new RegExp(
        `^(?:\u5269\u4F59\u6B21\u6570|\u53EF\u7528\u6B21\u6570|\u5269\u4F59\u6761\u6570)\\s*[:\uFF1A]?\\s*${NUM}(?:\\s*${UNIT})?$`
      ).test(seg) || /^(额度充足|额度不足|额度偏低|已用尽|无限额度|额度无限|额度已用完|unlimited)$/i.test(seg) || /^(?:额度)?(?:将在|将于)?\s*约?\s*(?:\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?|\d+\s*(?:天|小时|分钟)后|明天|明日|今日|今天|下周[一二三四五六日天]?|下月|周[一二三四五六日天])\s*(?:重置|恢复|刷新)$/.test(seg) || /^\d{1,2}:\d{2}\s*(?:重置|恢复|刷新)$/.test(seg) || /^(?:重置|恢复|刷新)(?:时间)?\s*[:：]?\s*(?:\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?|\d{1,2}:\d{2}|\d+\s*(?:天|小时|分钟)后)$/.test(seg) || /^resets?\s+(?:in\s+\d+\s*(?:minutes?|hours?|days?)|(?:on\s+)?(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?)$/i.test(seg) || new RegExp(
        `^(?:\u57FA\u7840|\u9644\u52A0|\u52A0\u91CF\u5305|top-?up)(?:\u989D\u5EA6)?\\s+(?:\u5269\u4F59\\s*)?[$\xA5\u20AC]?${NUM}[kKmMbB]?\\s*(?:%|\\/\\s*${NUM}|${UNIT})?(?:\\s*(?:used|left|remaining))?(?:\\s*\\(${NUM}[kKmMbB]?\\s*tokens?\\s+left\\))?$`,
        "i"
      ).test(seg) || new RegExp(
        `^(?:\u4ECA\u65E5|\u989D\u5EA6\u6C60|\u6BCF\u65E5|\u6BCF\u5468|\u6BCF\u6708)\u5269\u4F59\\s*${NUM}\\s*%(?:\uFF08\u5DF2\u7528\\s*${NUM}\\s*\\/\\s*${NUM}\uFF09)?$`
      ).test(seg) || new RegExp(
        `^(?:weekly|daily|monthly)?\\s*(?:limit|usage|quota)\\s*[:\uFF1A]?\\s*${NUM}\\s*%\\s*(?:used|remaining|left)?$`,
        "i"
      ).test(seg) || new RegExp(`^${NUM}\\s*%\\s*(?:used|remaining|left)$`, "i").test(seg) || new RegExp(
        `^(?:remaining|left)\\s*[:\uFF1A]?\\s*${NUM}(?:\\s*(?:credits?|tokens?|messages?))?$`,
        "i"
      ).test(seg) || new RegExp(
        `^${NUM}[kKmMbB]?\\s*(?:credits?|tokens?|messages?)\\s+(?:left|remaining)$`,
        "i"
      ).test(seg)
    );
  });
}
function quotaUnknownText(reason) {
  return `\u989D\u5EA6\u672A\u77E5\xB7${quotaReasonLabel(reason)}`;
}
function quotaRemainingPercent(label) {
  if (!label || !isQuotaLabel(label)) return null;
  if (/已用尽|额度已用完|depleted/i.test(label)) return 0;
  const left = label.match(/剩余\s*(\d+(?:\.\d+)?)\s*%/);
  if (left) return Math.max(0, Math.min(100, Number(left[1])));
  const frac = label.match(/剩余\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (frac && Number(frac[2]) > 0) {
    return Math.max(0, Math.min(100, Number(frac[1]) / Number(frac[2]) * 100));
  }
  const used = label.match(/已用\s*(\d+(?:\.\d+)?)\s*%/);
  if (used) return Math.max(0, Math.min(100, 100 - Number(used[1])));
  return null;
}
function quotaAlertLevel(label) {
  const pct = quotaRemainingPercent(label);
  if (pct === null) return null;
  if (pct <= 0) return "exhausted";
  return pct <= 20 ? "low" : null;
}
function formatQuotaDiagnostics(input) {
  const diag = input.diag ?? null;
  const at = diag?.at || input.checkedAt || 0;
  const label = isQuotaLabel(input.label) ? input.label.trim() : null;
  const reason = diag?.reason ?? input.reason;
  const lines = [
    `\u8D26\u53F7\uFF1A${input.accountName}\uFF08${input.platformLabel}\uFF09`,
    `\u989D\u5EA6\uFF1A${label || quotaUnknownText(reason === "ok" ? void 0 : reason)}`,
    `\u4E0A\u6B21\u68C0\u6D4B\uFF1A${at ? new Date(at).toLocaleString("zh-CN") : "\u5C1A\u672A\u68C0\u6D4B"}`
  ];
  if (diag) {
    lines.push(
      `\u6765\u6E90\uFF1A${diag.source === "native" ? "\u539F\u751F\u63A5\u53E3" : diag.source === "page" ? "\u9875\u9762\u63A2\u9488" : "\u672A\u77E5"}`,
      `payload ${diag.payloadCount} / \u6587\u672C\u884C ${diag.lineCount}` + (diag.actionFound != null ? ` / \u8BA2\u9605 action ${diag.actionFound ? "\u5DF2\u627E\u5230" : "\u672A\u627E\u5230"}` : "")
    );
    if (diag.detail) lines.push(`\u8BE6\u60C5\uFF1A${diag.detail}`);
    if (diag.endpointsTried.length > 0) {
      lines.push(`\u5DF2\u8BD5\uFF1A${diag.endpointsTried.join("  ")}`);
    }
  }
  return lines.join("\n");
}
function parseQuotaProbe(r) {
  if (!r) return null;
  for (const p of r.payloads ?? []) {
    const label = parseQuotaPayload(p);
    if (label && isQuotaLabel(label)) return label.trim();
  }
  const fromLines = parseQuotaLabel(r.lines ?? []);
  if (fromLines && isQuotaLabel(fromLines)) return fromLines;
  return r.hookLabel && isQuotaLabel(r.hookLabel) ? r.hookLabel.trim() : null;
}
function parseHookQuotaResult(raw) {
  let obj = null;
  if (typeof raw === "string") {
    if (raw.length > 2e3) return null;
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object") {
    obj = raw;
  }
  if (!obj || obj.source !== "hook" || obj.reason !== "ok") return null;
  const label = typeof obj.label === "string" ? obj.label.trim() : "";
  if (!isQuotaLabel(label)) return null;
  const cachedAt = typeof obj.cachedAt === "number" && obj.cachedAt > 0 ? obj.cachedAt : void 0;
  return { label, cachedAt };
}
function shouldForceQuotaAfterLogin(hasLabel, reason) {
  if (!hasLabel) return true;
  return reason === "not_logged_in" || reason === "page_not_ready";
}
function diagnoseQuotaProbe(probe, label, ctx) {
  const endpointsTried = (probe?.diag?.endpoints ?? []).slice(0, 20);
  const base = {
    at: ctx.at,
    payloadCount: probe?.payloads?.length ?? 0,
    lineCount: probe?.lines?.length ?? 0,
    endpointsTried,
    actionFound: probe?.diag?.actionFound
  };
  if (label && isQuotaLabel(label)) return { ...base, reason: "ok" };
  if (probe?.diag?.loginRedirect) {
    return { ...base, reason: "not_logged_in", detail: "\u63A5\u53E3\u8DF3\u8F6C\u5230\u767B\u5F55\u9875" };
  }
  if (ctx.error) {
    return { ...base, reason: "probe_error", detail: ctx.error.slice(0, 120) };
  }
  if (ctx.loggedIn === false) return { ...base, reason: "not_logged_in" };
  if (!probe) return { ...base, reason: "page_not_ready" };
  return {
    ...base,
    reason: "no_signal",
    detail: probe.diag?.retried ? "\u91CD\u8BD5\u540E\u4ECD\u65E0\u989D\u5EA6\u4FE1\u53F7" : void 0
  };
}
var QUOTA_PLATFORM_ENDPOINTS = {
  "chatgpt.com": [
    "/backend-api/me",
    "/backend-api/accounts/check/v4-2023-04-27",
    "/backend-api/subscriptions",
    "/backend-api/usage",
    "/backend-api/accounts/usage"
  ],
  "grok.com": [
    "/rest/user",
    "/rest/subscriptions",
    "/rest/rate-limits",
    "/rest/usage",
    "/api/user/usage"
  ],
  "claude.ai": ["/api/organizations", "/api/account"],
  "muse.ai": [],
  // app.hark.com pages: billing summary carries daily/pool quota.
  "hark.com": ["/api/billing/summary", "/api/auth/get-session"]
};
var QUOTA_GENERIC_ENDPOINTS = [
  "/api/usage",
  "/api/account/usage",
  "/api/subscription",
  "/api/me/usage",
  "/api/user/usage",
  "/api/billing/usage",
  "/api/quota",
  "/api/entitlements"
];
var QUOTA_PROBE_SCRIPT = `(async () => {
  const PLATFORM_ENDPOINTS = ${JSON.stringify(QUOTA_PLATFORM_ENDPOINTS)};
  const GENERIC_ENDPOINTS = ${JSON.stringify(QUOTA_GENERIC_ENDPOINTS)};
  const KNOWN_ACTION_ID = '${DEFAULT_MUSE_SUB_ACTION_ID}';
  const out = { lines: [], payloads: [], diag: {
    host: location.hostname, endpoints: [], actionFound: false,
    actionCandidates: 0, retried: false, loginRedirect: false } };
  const seen = new Set();
  const payloadSeen = new Set();
  const pushLine = (t) => {
    t = String(t || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 4 || t.length > 56 || seen.has(t)) return;
    // Chat transcript lines mention \u989D\u5EA6 too ("9:37 \u7528\u6237\u6D88\u606F\uFF1A\u2026\u989D\u5EA6
    // \u8FD8\u662F\u4E0D\u884C"); drop them here so they cannot fill the candidate
    // cap, and again in parseQuotaLabel (the trust boundary).
    if (/(\u7528\u6237\u6D88\u606F|\u52A9\u624B\u6D88\u606F|\u7CFB\u7EDF\u6D88\u606F|user message|assistant message)/i.test(t)) return;
    if (/^\\d{1,2}:\\d{2}(?!\\s*(\u91CD\u7F6E|reset\\b))/i.test(t)) return;
    if (/[\u3002\uFF01\uFF1F\uFF1B;]/.test(t)) return;
    if (!/\\d/.test(t)) return;
    if (!/(\u5269\u4F59|\u989D\u5EA6|\u7528\u91CF|\u914D\u989D|\u9650\u989D|\u53EF\u7528|\u5DF2\u7528|quota|usage|remaining|limit|resets?|\u91CD\u7F6E|\u6062\u590D|weekly|additional tokens|tokens? left|utilization)/i.test(t)) return;
    seen.add(t); if (out.lines.length < 80) out.lines.push(t);
  };
  const collectLines = () => {
    try {
      const raw = (document.body ? document.body.innerText : '').split(/\\n+/)
        .map((x) => x.replace(/\\s+/g, ' ').trim()).filter(Boolean);
      raw.forEach(pushLine);
      for (let i = 0; i + 1 < raw.length; i++) pushLine(raw[i] + ' ' + raw[i + 1]);
      document.querySelectorAll('[role=progressbar],[aria-valuenow]').forEach((el) => {
        const now = el.getAttribute('aria-valuenow');
        const lab = el.getAttribute('aria-label') || '';
        if (now != null) pushLine((lab || 'usage') + ' ' + now + '%');
      });
    } catch (e) {}
  };
  collectLines();
  // No payload keyword/content-type gate: DEPLETED / row-label /
  // topup-only / state-only payloads carry none of the old keywords
  // and were silently dropped. Any non-HTML body is kept (capped,
  // deduped); the parser alone decides whether it is a reading.
  // Priority payloads (muse action, claude usage, chatgpt init) go
  // first so a generic endpoint can never shadow the real signal.
  const scanJson = (s, priority) => {
    if (!s || typeof s !== 'string') return false;
    const trimmed = s.trim();
    if (!trimmed || /^<!doctype|^<html[\\s>]/i.test(trimmed)) return false;
    if (out.payloads.length >= 12 && !priority) return false;
    const body = s.slice(0, 80000);
    const key = body.slice(0, 200);
    if (payloadSeen.has(key)) return false;
    payloadSeen.add(key);
    if (priority) out.payloads.unshift(body); else out.payloads.push(body);
    if (out.payloads.length > 12) out.payloads.length = 12;
    return true;
  };
  // Quota-hook cache (__muse_cached_quota__): read explicitly, fresh
  // only, and kept OUT of the generic storage scan below so a stale
  // cached reading can never shadow this probe's fresh fetches.
  // parseQuotaProbe uses it strictly as the last fallback.
  try {
    let rec = window.__aiproCachedQuota || null;
    if (!rec || !rec.label) {
      try { rec = JSON.parse(localStorage.getItem('__muse_cached_quota__') || 'null'); } catch (e) {}
    }
    if (rec && typeof rec.label === 'string' && rec.label &&
        Date.now() - (rec.at || 0) < 24 * 3600 * 1000) {
      out.hookLabel = rec.label.slice(0, 80);
    }
  } catch (e) {}
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length && i < 200; i++) {
        const k = store.key(i);
        if (k && k !== '__muse_cached_quota__' && /(usage|quota|subscription|billing|entitlement|plan|limit)/i.test(k)) scanJson(store.getItem(k));
      }
    }
  } catch (e) {}
  const pathOnly = (url) => {
    try { return new URL(url, location.origin).pathname; }
    catch (e) { return String(url).split('?')[0].slice(0, 80); }
  };
  const isLoginFinalUrl = (url) => {
    try {
      const u = new URL(url, location.origin);
      if (/(^|\\.)accounts\\.google\\.com$/i.test(u.hostname)) return true;
      return /\\/(login|signin|sign-in)(\\/|$)/i.test(u.pathname)
        || /\\/auth\\/(login|signin|sign-in)(\\/|$)/i.test(u.pathname);
    } catch (e) { return false; }
  };
  const fetchText = async (url, init, diagLabel) => {
    const ctl = new AbortController();
    // Timeout covers headers AND body: clearing it after fetch()
    // resolves left a hanging r.text() hanging the whole probe.
    const t = setTimeout(() => ctl.abort(), 5000);
    try {
      const opts = Object.assign({}, init || {});
      // Marker: the session UA hook strips it and must not rewrite
      // quota requests (UA/client-hints stay as sent here).
      opts.headers = Object.assign({}, opts.headers || {}, { 'x-aipro-quota': '1' });
      const r = await fetch(url, Object.assign(
        { credentials: 'include', signal: ctl.signal }, opts));
      const label = diagLabel || pathOnly(url);
      // Redirect final URL: a login page answering 200 is \u672A\u767B\u5F55\uFF0C
      // not an empty quota signal.
      if (r.url && isLoginFinalUrl(r.url) && !isLoginFinalUrl(url)) {
        out.diag.loginRedirect = true;
        out.diag.endpoints.push(label + ':login');
        return '';
      }
      out.diag.endpoints.push(label + ':' + r.status);
      if (!r.ok) return '';
      return (await r.text()).slice(0, 80000);
    } catch (e) {
      out.diag.endpoints.push((diagLabel || pathOnly(url)) + ':err');
      return '';
    } finally {
      clearTimeout(t);
    }
  };
  const fetchBatch = async (urls) => {
    for (let i = 0; i < urls.length; i += 6) {
      const texts = await Promise.all(urls.slice(i, i + 6).map((u) => fetchText(u)));
      texts.forEach((t) => scanJson(t));
      if (out.payloads.length >= 12) break;
    }
  };
  try {
    const urls = new Set();
    performance.getEntriesByType('resource').forEach((e) => {
      try {
        const u = new URL(e.name);
        if (u.origin === location.origin &&
            /(usage|subscription|quota|billing|entitlement|rate-?limit|limits|organizations|backend-api\\/(me|accounts))/i.test(u.pathname)) {
          urls.add(u.pathname + u.search);
        }
      } catch (err) {}
    });
    const hostKey = Object.keys(PLATFORM_ENDPOINTS).find(
      (h) => location.hostname === h || location.hostname.endsWith('.' + h));
    const platformPaths = hostKey ? PLATFORM_ENDPOINTS[hostKey] : [];
    // Platform candidates first, then observed resource URLs.
    // Generic REST guesses only on unknown hosts: on a known host
    // (muse.ai above all) they only fill the payload list with
    // noise and used to suppress the real subscription action.
    const ordered = [];
    const add = (u) => { if (!ordered.includes(u)) ordered.push(u); };
    platformPaths.forEach(add);
    Array.from(urls).forEach(add);
    if (!hostKey) GENERIC_ENDPOINTS.forEach(add);
    await fetchBatch(ordered.slice(0, 14));
    // Claude: derive /api/organizations/{id}/usage from the org list.
    if (/(^|\\.)claude\\.ai$/i.test(location.hostname)) {
      const orgText = await fetchText('/api/organizations');
      const uuid = orgText && orgText.match(
        /"uuid"\\s*:\\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i);
      if (uuid) {
        const usage = await fetchText('/api/organizations/' + uuid[1] + '/usage');
        if (!scanJson(usage, true)) {
          scanJson(await fetchText(
            '/api/organizations/' + uuid[1] + '/subscription_details'), true);
        }
      }
    }
    // ChatGPT: conversation init carries limits_progress/message_cap;
    // it is the same call the page itself makes on load. Not gated on
    // an empty payload list any more.
    if (/(^|\\.)chatgpt\\.com$/i.test(location.hostname)) {
      scanJson(await fetchText('/backend-api/conversation/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }), true);
    }
  } catch (e) {}
  // muse.ai: quota lives behind fetchSubscriptionAction (Settings>Usage).
  const MUSE_SIGNAL = /(percentUsed|quotaStatus|usageRowValueLabel|topup|resetsAt|"state"\\s*:\\s*"(UNLIMITED|ACTIVE|DEPLETED)")/;
  // Turbopack in-page action call (409-proof; see turbopackQuota.ts).
  ${TURBOPACK_QUOTA_SCRIPT}
  const tryMuseActions = async (ids) => {
    for (const id of ids.slice(0, 3)) {
      // Same shape as the native protocol call: POST / (not the
      // current chat path), includeAgreement body, RSC Accept.
      const body = await fetchText('/', {
        method: 'POST',
        headers: {
          'Next-Action': id,
          'Content-Type': 'text/plain;charset=UTF-8',
          Accept: 'text/x-component',
        },
        body: '[{"includeAgreement":true}]',
      }, 'next-action');
      if (body) scanJson(body, true);
      if (body && MUSE_SIGNAL.test(body)) return id;
    }
    return null;
  };
  const discoverMuseActionIds = async () => {
    const chunkUrls = new Set();
    performance.getEntriesByType('resource').forEach((e) => {
      if (/static\\/(immutable\\/)?chunks\\//.test(e.name)) chunkUrls.add(e.name);
    });
    document.querySelectorAll('script[src]').forEach((s) => {
      if (/static\\/(immutable\\/)?chunks\\//.test(s.src)) chunkUrls.add(s.src);
    });
    // Validated extraction only: a createServerReference("<hex>")
    // call bound near a subscription keyword (exact name argument
    // best). Bare hex hashes near a keyword are never guessed.
    const KEYWORDS = ['fetchSubscriptionAction', 'getSubscription',
      'subscriptionAction', 'fetchUsageAction', 'getUsage', 'usageAction',
      'fetchSubscription', 'subscription'];
    const ranked = new Map();
    const chunks = Array.from(chunkUrls).slice(0, 48);
    for (let i = 0; i < chunks.length && ranked.size < 6; i += 8) {
      const texts = await Promise.all(chunks.slice(i, i + 8).map(async (u) => {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 5000);
        try {
          const r = await fetch(u, {
            credentials: 'include', signal: ctl.signal,
            headers: { 'x-aipro-quota': '1' },
          });
          return r.ok ? (await r.text()).slice(0, 400000) : '';
        } catch (e) { return ''; } finally { clearTimeout(t); }
      }));
      for (const txt of texts) {
        if (!txt) continue;
        const refs = [];
        // Turbopack binding is (0, x.createServerReference)("id",
        // ..., "fetchSubscriptionAction") \u2014 the ")(" form; the
        // plain createServerReference("id" shape is the older one.
        const re = /createServerReference\\)?\\(\\s*["']([a-f0-9]{32,64})["']([^)]{0,200})\\)/gi;
        let m;
        while ((m = re.exec(txt)) !== null) {
          refs.push({ id: m[1], at: m.index, tail: m[2] || '' });
        }
        if (refs.length === 0) continue;
        for (let k = 0; k < KEYWORDS.length; k++) {
          let idx = txt.indexOf(KEYWORDS[k]);
          let guard = 0;
          while (idx !== -1 && guard < 8) {
            guard++;
            for (const ref of refs) {
              const exactName = ref.tail.includes(KEYWORDS[k]);
              const dist = Math.abs(ref.at - idx);
              if (!exactName && dist > 600) continue;
              const score = (exactName ? 0 : 100000) + k * 10000 + dist;
              if (!ranked.has(ref.id) || ranked.get(ref.id) > score) {
                ranked.set(ref.id, score);
              }
            }
            idx = txt.indexOf(KEYWORDS[k], idx + KEYWORDS[k].length);
          }
        }
      }
    }
    return Array.from(ranked.entries())
      .sort((a, b) => a[1] - b[1]).map((e) => e[0]).slice(0, 3);
  };
  try {
    if (/(^|\\.)muse\\.ai$/i.test(location.hostname)) {
      const validId = (id) => typeof id === 'string'
        && /^[a-f0-9]{32,64}$/i.test(id);
      let cached = (Array.isArray(window.__aiproQuotaActionIds)
        ? window.__aiproQuotaActionIds : []).filter(validId);
      if (cached.length === 0 && validId(window.__aiproQuotaActionId)) {
        cached = [window.__aiproQuotaActionId];
      }
      const tried = new Set();
      let verified = null;
      // Turbopack runtime first: the page's own action reference /
      // callServer attaches the Next router state whose absence
      // made raw Next-Action POSTs answer 409 "action not found".
      // The result object arrives serialized as a JSON payload for
      // the existing parsers.
      const tpResult = await __aiproTurbopackQuota(KNOWN_ACTION_ID)
        .catch(() => null);
      if (tpResult && tpResult.diag) {
        out.diag.endpoints.push(tpResult.diag);
      }
      if (tpResult && tpResult.text) {
        out.diag.endpoints.push('turbopack-action:200');
        out.diag.actionFound = true;
        out.diag.actionCandidates = Math.max(out.diag.actionCandidates, 1);
        scanJson(tpResult.text, true);
        if (MUSE_SIGNAL.test(tpResult.text)) {
          verified = validId(tpResult.actionId)
            ? tpResult.actionId : KNOWN_ACTION_ID;
        }
      }
      // Cached/known id first; a failure invalidates the cache and
      // falls through to chunk discovery instead of trusting it
      // forever. Only a signal-bearing response re-caches an id.
      const firstIds = cached.length > 0 ? cached : [KNOWN_ACTION_ID];
      firstIds.forEach((id) => tried.add(id));
      if (!verified) verified = await tryMuseActions(firstIds);
      if (!verified) {
        window.__aiproQuotaActionIds = [];
        window.__aiproQuotaActionId = undefined;
        const fresh = (await discoverMuseActionIds())
          .filter((id) => !tried.has(id));
        out.diag.actionCandidates = fresh.length;
        if (fresh.length > 0) verified = await tryMuseActions(fresh);
        if (!verified && !tried.has(KNOWN_ACTION_ID)) {
          verified = await tryMuseActions([KNOWN_ACTION_ID]);
        }
      }
      out.diag.actionFound = Boolean(verified)
        || Boolean(tpResult && tpResult.text)
        || out.diag.actionCandidates > 0 || cached.length > 0;
      if (verified) {
        window.__aiproQuotaActionIds = [verified];
        window.__aiproQuotaActionId = verified;
        out.diag.actionCandidates = Math.max(out.diag.actionCandidates, 1);
      }
    }
  } catch (e) {}
  // Wait/retry once: SPA usage data often lands after first paint.
  if (out.payloads.length === 0 && !out.diag.loginRedirect) {
    try {
      out.diag.retried = true;
      await new Promise((r) => setTimeout(r, 1500));
      collectLines();
      if (/(^|\\.)muse\\.ai$/i.test(location.hostname) &&
          Array.isArray(window.__aiproQuotaActionIds) &&
          window.__aiproQuotaActionIds.length > 0) {
        await tryMuseActions(window.__aiproQuotaActionIds);
      }
    } catch (e) {}
  }
  return out;
})()`;

// electron/menu.ts
function showAccountContextMenu(mainWindow2, store2, viewManager2, accountId) {
  const account = store2.getAccount(accountId);
  if (!account) return;
  const runtime = viewManager2.getSnapshot().runtime[accountId];
  const split = store2.getSplit();
  const isSleeping = !runtime || runtime.status === "sleeping";
  const isSecondary = split.enabled && split.secondaryId === accountId;
  const setCooldown = (minutes, label) => {
    void viewManager2.setAccountCooldown(accountId, minutes, label);
  };
  const template = [
    {
      label: isSecondary ? "\u5173\u95ED\u53F3\u4FA7\u5206\u5C4F" : "\u5728\u53F3\u4FA7\u5206\u5C4F\u6253\u5F00",
      enabled: store2.getAccounts().length > 1,
      click: () => {
        if (isSecondary) {
          void viewManager2.setSplitEnabled(false);
        } else {
          void viewManager2.setSplitEnabled(true, accountId);
        }
      }
    },
    {
      label: "\u5728\u72EC\u7ACB\u7A97\u53E3\u6253\u5F00\uFF08\u526F\u5C4F\uFF09",
      click: () => void viewManager2.popOutAccount(accountId)
    },
    {
      label: "\u65B0\u5EFA\u5B50\u6807\u7B7E\u9875 (Ctrl+T)",
      click: () => void viewManager2.createTab(accountId)
    },
    { type: "separator" },
    {
      label: "\u5237\u65B0\u9875\u9762",
      click: () => viewManager2.reload(accountId, false)
    },
    {
      label: "\u5F3A\u5236\u5237\u65B0\uFF08\u5FFD\u7565\u7F13\u5B58\uFF09",
      click: () => viewManager2.reload(accountId, true)
    },
    {
      label: account.muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3\u6B64\u8D26\u53F7",
      click: () => viewManager2.toggleMute(accountId)
    },
    {
      label: account.pinned ? "\u53D6\u6D88\u9632\u4F11\u7720\u7F6E\u9876" : "\u7F6E\u9876\u9632\u4F11\u7720",
      click: () => void viewManager2.updateAccount(accountId, { pinned: !account.pinned })
    },
    {
      label: "\u7ACB\u5373\u5237\u65B0\u989D\u5EA6",
      click: () => void viewManager2.refreshQuota(accountId, true)
    },
    {
      label: "\u590D\u5236\u989D\u5EA6\u8BCA\u65AD",
      click: () => {
        const rt = viewManager2.getSnapshot().runtime[accountId];
        import_electron.clipboard.writeText(formatQuotaDiagnostics({
          accountName: account.note?.trim() || account.name,
          platformLabel: PLATFORM_LABEL[accountPlatform(account)],
          label: rt?.quotaLabel ?? account.quotaLabel,
          diag: rt?.quotaDiag ?? account.quotaDiag ?? null,
          reason: account.quotaUnknownReason,
          checkedAt: rt?.quotaCheckedAt ?? account.quotaCheckedAt
        }));
      }
    },
    {
      label: "\u4FEE\u590D\u6B64\u8D26\u53F7\uFF08\u6E05\u7F13\u5B58\u5206\u533A\uFF09\u2026",
      click: async () => {
        const res = await import_electron.dialog.showMessageBox(mainWindow2, {
          type: "warning",
          buttons: ["\u53D6\u6D88", "\u786E\u8BA4\u4FEE\u590D"],
          defaultId: 0,
          cancelId: 0,
          title: "\u4FEE\u590D\u6B64\u8D26\u53F7",
          message: `\u786E\u5B9A\u8981\u4FEE\u590D\u300C${account.note?.trim() || account.name}\u300D\u5417\uFF1F`,
          detail: "\u5C06\u5173\u95ED\u6B64\u8D26\u53F7\u7684\u9875\u9762\u4E0E\u72EC\u7ACB\u7A97\u53E3\uFF0C\u6E05\u9664\u5176\u72EC\u7ACB\u5206\u533A\u7684 Cookie\u3001\u672C\u5730\u5B58\u50A8\u4E0E\u5168\u90E8\u7F13\u5B58\u3002\u53EA\u4F1A\u9000\u51FA\u8FD9\u4E00\u4E2A\u8D26\u53F7\uFF0C\u4FEE\u590D\u540E\u9700\u8981\u91CD\u65B0\u767B\u5F55\uFF1B\u5176\u4ED6\u8D26\u53F7\u4E0D\u53D7\u5F71\u54CD\u3002"
        });
        if (res.response === 1) {
          await viewManager2.clearAccountSession(accountId);
        }
      }
    },
    {
      label: "\u989D\u5EA6\u51B7\u5374\u5012\u8BA1\u65F6",
      submenu: [
        { label: "30 \u5206\u949F\u540E\u63D0\u9192", click: () => setCooldown(30, "30 \u5206\u949F\u51B7\u5374") },
        { label: "1 \u5C0F\u65F6\u540E\u63D0\u9192", click: () => setCooldown(60, "1 \u5C0F\u65F6\u51B7\u5374") },
        { label: "3 \u5C0F\u65F6\u540E\u63D0\u9192", click: () => setCooldown(180, "3 \u5C0F\u65F6\u51B7\u5374") },
        { label: "5 \u5C0F\u65F6\u540E\u63D0\u9192", click: () => setCooldown(300, "5 \u5C0F\u65F6\u51B7\u5374") },
        { type: "separator" },
        {
          label: "\u6E05\u9664\u5012\u8BA1\u65F6",
          enabled: Boolean(account.cooldownUntil),
          click: () => setCooldown(null)
        }
      ]
    },
    {
      label: isSleeping ? "\u5524\u9192\u8D26\u53F7" : "\u4F11\u7720\u91CA\u653E\u5185\u5B58",
      click: () => {
        if (isSleeping) {
          void viewManager2.activateAccount(accountId);
        } else {
          viewManager2.hibernateAccount(accountId);
        }
      }
    },
    { type: "separator" },
    {
      label: accountPlatform(account) === "custom" ? "\u81EA\u5B9A\u4E49\u7AD9\u70B9\u4E0D\u652F\u6301\u5F62\u8C61\u540C\u6B65" : isSleeping ? "\u5237\u65B0\u5934\u50CF\u4E0E\u540D\u79F0\uFF08\u5148\u5524\u9192\u8D26\u53F7\uFF09" : "\u5237\u65B0\u5934\u50CF\u4E0E\u540D\u79F0\uFF08\u81EA\u5B9A\u4E49\u4E0D\u88AB\u8986\u76D6\uFF09",
      enabled: !isSleeping && accountPlatform(account) !== "custom",
      click: () => void viewManager2.syncAccountProfile(accountId, true)
    },
    {
      label: "\u7F16\u8F91\u8D26\u53F7\u8BBE\u7F6E\u2026",
      click: () => {
        mainWindow2.webContents.send("context:action", {
          action: "edit",
          accountId
        });
      }
    },
    {
      label: account.note ? "\u590D\u5236\u5907\u6CE8" : "\u590D\u5236\u8D26\u53F7\u540D\u79F0\u4E0E\u7F51\u5740",
      click: () => {
        import_electron.clipboard.writeText(
          account.note ? account.note : `${account.name} \xB7 ${account.url}`
        );
      }
    },
    {
      label: "\u6253\u5F00\u5F00\u53D1\u8005\u5DE5\u5177",
      enabled: !isSleeping,
      click: () => viewManager2.openDevTools(accountId)
    },
    { type: "separator" },
    {
      label: "\u5220\u9664\u8D26\u53F7\u2026",
      click: async () => {
        const res = await import_electron.dialog.showMessageBox(mainWindow2, {
          type: "warning",
          buttons: ["\u53D6\u6D88", "\u5220\u9664"],
          defaultId: 0,
          cancelId: 0,
          title: "\u5220\u9664\u8D26\u53F7",
          message: `\u786E\u5B9A\u8981\u5220\u9664\u300C${account.note?.trim() || account.name}\u300D\u5417\uFF1F`,
          detail: "\u6B64\u64CD\u4F5C\u5C06\u4ECE\u5217\u8868\u79FB\u9664\u8BE5\u8D26\u53F7\u3001\u5173\u95ED\u5176\u9875\u9762\u5B9E\u4F8B\uFF0C\u5E76\u6E05\u9664\u8BE5\u8D26\u53F7\u7684\u767B\u5F55\u72B6\u6001\u3002"
        });
        if (res.response === 1) {
          viewManager2.deleteAccount(accountId);
        }
      }
    }
  ];
  const menu = import_electron.Menu.buildFromTemplate(template);
  menu.popup({ window: mainWindow2 });
}
function showWebContextMenu(ownerWindow, viewManager2, accountId, wc, params, allowSplitAndSubtab) {
  const items = [];
  if (params.isEditable) {
    items.push(
      { label: "\u64A4\u9500", role: "undo", enabled: params.editFlags.canUndo },
      { label: "\u91CD\u505A", role: "redo", enabled: params.editFlags.canRedo },
      { type: "separator" },
      { label: "\u526A\u5207", role: "cut", enabled: params.editFlags.canCut },
      { label: "\u590D\u5236", role: "copy", enabled: params.editFlags.canCopy },
      { label: "\u7C98\u8D34", role: "paste", enabled: params.editFlags.canPaste },
      { label: "\u5168\u9009", role: "selectAll" }
    );
  } else if (params.selectionText) {
    items.push(
      { label: "\u590D\u5236\u9009\u4E2D\u6587\u672C", role: "copy" },
      { type: "separator" }
    );
  }
  if (params.linkURL) {
    if (allowSplitAndSubtab) {
      items.push({
        label: "\u5728\u5F53\u524D\u8D26\u53F7\u65B0\u6807\u7B7E\u9875\u6253\u5F00\u94FE\u63A5",
        click: () => void viewManager2.createTab(accountId, params.linkURL)
      });
    }
    items.push(
      {
        label: "\u5728\u7CFB\u7EDF\u9ED8\u8BA4\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u94FE\u63A5",
        click: () => {
          if (/^(https?|mailto|tel):/i.test(params.linkURL)) {
            void import_electron.shell.openExternal(params.linkURL);
          }
        }
      },
      {
        label: "\u590D\u5236\u94FE\u63A5\u5730\u5740",
        click: () => import_electron.clipboard.writeText(params.linkURL)
      },
      { type: "separator" }
    );
  }
  if (params.mediaType === "image" && params.srcURL) {
    items.push(
      {
        label: "\u590D\u5236\u56FE\u7247",
        click: () => wc.copyImageAt(params.x, params.y)
      },
      {
        label: "\u56FE\u7247\u53E6\u5B58\u4E3A\u2026",
        click: () => wc.downloadURL(params.srcURL)
      },
      {
        label: "\u590D\u5236\u56FE\u7247\u5730\u5740",
        click: () => import_electron.clipboard.writeText(params.srcURL)
      },
      { type: "separator" }
    );
  }
  items.push(
    {
      label: "\u540E\u9000",
      enabled: wc.navigationHistory.canGoBack(),
      click: () => wc.navigationHistory.goBack()
    },
    {
      label: "\u524D\u8FDB",
      enabled: wc.navigationHistory.canGoForward(),
      click: () => wc.navigationHistory.goForward()
    },
    {
      label: "\u91CD\u65B0\u52A0\u8F7D\u9875\u9762",
      click: () => wc.reload()
    },
    { type: "separator" },
    {
      label: "\u68C0\u67E5\u5143\u7D20",
      click: () => wc.inspectElement(params.x, params.y)
    }
  );
  const menu = import_electron.Menu.buildFromTemplate(items);
  menu.popup({ window: ownerWindow });
}
function buildTrayMenu(mainWindow2, store2, viewManager2, onLockApp, onQuit, isLocked2 = false) {
  if (isLocked2) {
    return import_electron.Menu.buildFromTemplate([
      {
        label: "\u663E\u793A AI Pro \u4E3B\u7A97\u53E3\uFF08\u5DF2\u9501\u5B9A\uFF09",
        click: () => {
          if (mainWindow2.isMinimized()) mainWindow2.restore();
          mainWindow2.show();
          mainWindow2.focus();
        }
      },
      { type: "separator" },
      { label: "\u9000\u51FA AI Pro", click: onQuit }
    ]);
  }
  const accounts = store2.getAccounts();
  const activeId = store2.getAll().activeAccountId;
  const hasPin = Boolean(store2.getSettings().pinHash);
  const accountItems = accounts.map((acct) => ({
    label: acct.note?.trim() || acct.name,
    type: "radio",
    checked: acct.id === activeId,
    click: () => {
      if (mainWindow2.isMinimized()) mainWindow2.restore();
      mainWindow2.show();
      mainWindow2.focus();
      void viewManager2.activateAccount(acct.id);
    }
  }));
  return import_electron.Menu.buildFromTemplate([
    {
      label: "\u663E\u793A AI Pro \u4E3B\u7A97\u53E3",
      click: () => {
        if (mainWindow2.isMinimized()) mainWindow2.restore();
        mainWindow2.show();
        mainWindow2.focus();
      }
    },
    { type: "separator" },
    ...accountItems.length > 0 ? accountItems : [{ label: "\u6682\u65E0\u8D26\u53F7", enabled: false }],
    { type: "separator" },
    {
      label: "\u6DFB\u52A0\u670B\u53CB\u2026",
      click: () => {
        if (mainWindow2.isMinimized()) mainWindow2.restore();
        mainWindow2.show();
        mainWindow2.focus();
        mainWindow2.webContents.send("context:action", { action: "new-account" });
      }
    },
    {
      label: "\u4F11\u7720\u6240\u6709\u540E\u53F0\u8D26\u53F7",
      enabled: accounts.length > 1,
      click: () => viewManager2.hibernateInactive()
    },
    ...hasPin ? [
      {
        label: "\u7ACB\u5373\u9501\u5B9A\u5E94\u7528",
        click: onLockApp
      }
    ] : [],
    {
      label: "\u8BBE\u7F6E\u2026",
      click: () => {
        if (mainWindow2.isMinimized()) mainWindow2.restore();
        mainWindow2.show();
        mainWindow2.focus();
        mainWindow2.webContents.send("context:action", { action: "open-settings" });
      }
    },
    {
      label: "\u68C0\u67E5\u66F4\u65B0\u2026",
      click: () => {
        if (mainWindow2.isMinimized()) mainWindow2.restore();
        mainWindow2.show();
        mainWindow2.focus();
        mainWindow2.webContents.send("context:action", { action: "check-updates" });
      }
    },
    {
      label: "\u9000\u51FA AI Pro",
      click: onQuit
    }
  ]);
}

// electron/privacy.ts
var import_electron2 = require("electron");
var import_node_child_process = require("node:child_process");
var import_node_crypto2 = __toESM(require("node:crypto"));
var import_node_fs = __toESM(require("node:fs"));
var import_node_os = __toESM(require("node:os"));
var import_node_path = __toESM(require("node:path"));
var import_node_util = require("node:util");

// electron/configCrypto.ts
var import_node_crypto = __toESM(require("node:crypto"));
var ENCRYPTED_CONFIG_FORMAT = "musedesk-encrypted-config";
var SYNC_FORMAT = "mh-encrypted-backup";
function isSyncEnvelope(jsonText) {
  try {
    return JSON.parse(jsonText).format === SYNC_FORMAT;
  } catch {
    return false;
  }
}
function pbkdf2Async(password, salt) {
  return new Promise((resolve, reject2) => {
    import_node_crypto.default.pbkdf2(password, salt, 12e4, 32, "sha256", (err, key) => err ? reject2(err) : resolve(key));
  });
}
function scryptAsync(password, salt) {
  return new Promise((resolve, reject2) => {
    import_node_crypto.default.scrypt(password, salt, 32, (err, key) => err ? reject2(err) : resolve(key));
  });
}
async function encryptSyncJsonAsync(plainJson, password) {
  if (!password || password.length < 8) throw new Error("\u540C\u6B65\u5BC6\u7801\u81F3\u5C11 8 \u4F4D");
  const salt = import_node_crypto.default.randomBytes(16);
  const iv = import_node_crypto.default.randomBytes(12);
  const key = await pbkdf2Async(password, salt);
  const cipher = import_node_crypto.default.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([
    cipher.update(plainJson, "utf-8"),
    cipher.final(),
    cipher.getAuthTag()
  ]);
  return JSON.stringify({
    format: SYNC_FORMAT,
    version: 1,
    kdf: "pbkdf2-sha256-120k",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    data: data.toString("base64")
  }, null, 2);
}
async function decryptSyncJsonAsync(envelopeJson, password) {
  const parsed = JSON.parse(envelopeJson);
  if (parsed.format !== SYNC_FORMAT) throw new Error("\u4E0D\u662F AI Pro \u540C\u6B65\u6587\u4EF6");
  if (!password) throw new Error("\u8BF7\u8F93\u5165\u540C\u6B65\u5BC6\u7801");
  const key = await pbkdf2Async(password, Buffer.from(parsed.salt, "base64"));
  const raw = Buffer.from(parsed.data, "base64");
  if (raw.length <= 16) throw new Error("\u540C\u6B65\u6587\u4EF6\u5DF2\u635F\u574F");
  const decipher = import_node_crypto.default.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(parsed.iv, "base64")
  );
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([
    decipher.update(raw.subarray(0, raw.length - 16)),
    decipher.final()
  ]).toString("utf-8");
}
async function decryptConfigJsonAsync(envelopeJson, password) {
  const parsed = JSON.parse(envelopeJson);
  if (parsed.format !== ENCRYPTED_CONFIG_FORMAT) throw new Error("\u4E0D\u662F AI Pro\u52A0\u5BC6\u914D\u7F6E\u6587\u4EF6");
  if (!password) throw new Error("\u8BF7\u8F93\u5165\u52A0\u5BC6\u5907\u4EFD\u5BC6\u7801");
  const key = await scryptAsync(password, Buffer.from(parsed.salt, "base64"));
  const decipher = import_node_crypto.default.createDecipheriv("aes-256-gcm", key, Buffer.from(parsed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(parsed.data, "base64")),
    decipher.final()
  ]).toString("utf-8");
}

// electron/privacy.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var SKIPPED_PARTITION_DIRS = /* @__PURE__ */ new Set([
  "Cache",
  "Code Cache",
  "GPUCache",
  "DawnCache",
  "GrShaderCache",
  "ShaderCache",
  "blob_storage"
]);
function hashPin(pin) {
  const salt = import_node_crypto2.default.randomBytes(16).toString("hex");
  const derived = import_node_crypto2.default.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPin(pin, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = import_node_crypto2.default.scryptSync(pin, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return import_node_crypto2.default.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function copyFilteredDir(src, dest) {
  try {
    if (import_node_fs.default.lstatSync(src).isSymbolicLink()) return;
  } catch {
    return;
  }
  import_node_fs.default.mkdirSync(dest, { recursive: true });
  for (const entry of import_node_fs.default.readdirSync(src, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory() && SKIPPED_PARTITION_DIRS.has(entry.name)) {
      continue;
    }
    const srcPath = import_node_path.default.join(src, entry.name);
    const destPath = import_node_path.default.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, destPath);
    } else if (entry.isFile()) {
      try {
        import_node_fs.default.copyFileSync(srcPath, destPath);
      } catch {
      }
    }
  }
}
function escapePsLiteral(val) {
  return val.replace(/'/g, "''");
}
async function zipDirectoryContents(srcDir, zipPath) {
  if (process.platform === "win32") {
    const psCmd = `Compress-Archive -Path '${escapePsLiteral(srcDir)}\\*' -DestinationPath '${escapePsLiteral(zipPath)}' -Force`;
    await execFileAsync("powershell.exe", ["-NoProfile", "-Command", psCmd], { windowsHide: true });
  } else if (process.platform === "darwin") {
    await execFileAsync("ditto", ["-c", "-k", "--sequesterRsrc", srcDir, zipPath]);
  } else {
    await execFileAsync("zip", ["-r", "-q", zipPath, "."], { cwd: srcDir });
  }
}
async function unzipToDirectory(zipPath, destDir) {
  if (process.platform === "win32") {
    const psCmd = `Expand-Archive -Path '${escapePsLiteral(zipPath)}' -DestinationPath '${escapePsLiteral(destDir)}' -Force`;
    await execFileAsync("powershell.exe", ["-NoProfile", "-Command", psCmd], { windowsHide: true });
  } else if (process.platform === "darwin") {
    await execFileAsync("ditto", ["-x", "-k", zipPath, destDir]);
  } else {
    await execFileAsync("unzip", ["-o", "-q", zipPath, "-d", destDir]);
  }
}
async function backupEnvironment(mainWindow2) {
  const defaultName = `AI-Pro-Env-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.zip`;
  const saveRes = await import_electron2.dialog.showSaveDialog(mainWindow2, {
    title: "\u5BFC\u51FA\u5B8C\u6574\u73AF\u5883\u5907\u4EFD\uFF08\u542B\u8D26\u53F7\u914D\u7F6E\u4E0E\u767B\u5F55\u72B6\u6001\uFF09",
    defaultPath: import_node_path.default.join(import_electron2.app.getPath("documents"), defaultName),
    filters: [{ name: "ZIP \u538B\u7F29\u5305", extensions: ["zip"] }]
  });
  if (saveRes.canceled || !saveRes.filePath) {
    return { ok: false };
  }
  const userData = import_electron2.app.getPath("userData");
  const tempRoot = import_node_fs.default.mkdtempSync(import_node_path.default.join(import_node_os.default.tmpdir(), "ai-pro-backup-"));
  try {
    const cfgSrc = import_node_path.default.join(userData, "musedesk-config.json");
    if (import_node_fs.default.existsSync(cfgSrc)) {
      import_node_fs.default.copyFileSync(cfgSrc, import_node_path.default.join(tempRoot, "musedesk-config.json"));
    }
    const partSrc = import_node_path.default.join(userData, "Partitions");
    if (import_node_fs.default.existsSync(partSrc)) {
      copyFilteredDir(partSrc, import_node_path.default.join(tempRoot, "Partitions"));
    }
    if (import_node_fs.default.existsSync(saveRes.filePath)) {
      import_node_fs.default.unlinkSync(saveRes.filePath);
    }
    await zipDirectoryContents(tempRoot, saveRes.filePath);
    return { ok: true, path: saveRes.filePath };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "\u73AF\u5883\u5907\u4EFD\u5931\u8D25"
    };
  } finally {
    import_node_fs.default.rmSync(tempRoot, { recursive: true, force: true });
  }
}
async function restoreEnvironment(mainWindow2) {
  const openRes = await import_electron2.dialog.showOpenDialog(mainWindow2, {
    title: "\u9009\u62E9 AI Pro \u5B8C\u6574\u73AF\u5883\u5907\u4EFD (.zip)",
    filters: [{ name: "ZIP \u538B\u7F29\u5305", extensions: ["zip"] }],
    properties: ["openFile"]
  });
  if (openRes.canceled || !openRes.filePaths[0]) {
    return { ok: false };
  }
  const zipPath = openRes.filePaths[0];
  const tempRoot = import_node_fs.default.mkdtempSync(import_node_path.default.join(import_node_os.default.tmpdir(), "musedesk-restore-"));
  try {
    await unzipToDirectory(zipPath, tempRoot);
    const cfgExtracted = import_node_path.default.join(tempRoot, "musedesk-config.json");
    if (!import_node_fs.default.existsSync(cfgExtracted) || import_node_fs.default.lstatSync(cfgExtracted).isSymbolicLink()) {
      return { ok: false, error: "\u65E0\u6548\u7684\u5907\u4EFD\u5305\uFF1A\u7F3A\u5C11 musedesk-config.json" };
    }
    try {
      const parsed = JSON.parse(import_node_fs.default.readFileSync(cfgExtracted, "utf-8"));
      if (!Array.isArray(parsed.accounts)) throw new Error("bad schema");
    } catch {
      return { ok: false, error: "\u65E0\u6548\u7684\u5907\u4EFD\u5305\uFF1A\u914D\u7F6E\u6587\u4EF6\u635F\u574F\u6216\u683C\u5F0F\u4E0D\u5BF9" };
    }
    const confirm = await import_electron2.dialog.showMessageBox(mainWindow2, {
      type: "warning",
      buttons: ["\u53D6\u6D88", "\u786E\u8BA4\u6062\u590D\u5E76\u91CD\u542F"],
      defaultId: 0,
      cancelId: 0,
      title: "\u6062\u590D\u5B8C\u6574\u73AF\u5883",
      message: "\u786E\u8BA4\u7528\u8BE5\u5907\u4EFD\u8986\u76D6\u5F53\u524D\u7684\u8D26\u53F7\u914D\u7F6E\u4E0E\u767B\u5F55\u72B6\u6001\u5417\uFF1F",
      detail: "\u6062\u590D\u5B8C\u6210\u540E AI Pro \u5C06\u81EA\u52A8\u91CD\u542F\u4EE5\u52A0\u8F7D\u65B0\u7684\u4F1A\u8BDD\u5206\u533A\u3002"
    });
    if (confirm.response !== 1) {
      return { ok: false };
    }
    const userData = import_electron2.app.getPath("userData");
    const currentCfg = import_node_path.default.join(userData, "musedesk-config.json");
    if (import_node_fs.default.existsSync(currentCfg)) {
      import_node_fs.default.copyFileSync(currentCfg, `${currentCfg}.pre-restore-${Date.now()}`);
    }
    import_node_fs.default.copyFileSync(cfgExtracted, currentCfg);
    const partExtracted = import_node_path.default.join(tempRoot, "Partitions");
    if (import_node_fs.default.existsSync(partExtracted) && !import_node_fs.default.lstatSync(partExtracted).isSymbolicLink()) {
      const partDest = import_node_path.default.join(userData, "Partitions");
      const partBackup = import_node_path.default.join(userData, `Partitions.pre-restore-${Date.now()}`);
      const hadCurrent = import_node_fs.default.existsSync(partDest);
      if (hadCurrent) import_node_fs.default.renameSync(partDest, partBackup);
      try {
        copyFilteredDir(partExtracted, partDest);
        if (hadCurrent) import_node_fs.default.rmSync(partBackup, { recursive: true, force: true });
      } catch (err) {
        import_node_fs.default.rmSync(partDest, { recursive: true, force: true });
        if (hadCurrent) import_node_fs.default.renameSync(partBackup, partDest);
        throw err;
      }
    }
    import_electron2.app.relaunch();
    import_electron2.app.exit(0);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "\u6062\u590D\u5907\u4EFD\u5931\u8D25"
    };
  } finally {
    import_node_fs.default.rmSync(tempRoot, { recursive: true, force: true });
  }
}

// electron/proxyTest.ts
var import_electron3 = require("electron");

// src/lib/proxyRules.ts
function normalizeProxyRules(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const scheme = url.protocol.replace(/:$/, "").toLowerCase();
  if (!url.hostname) return null;
  const host = url.port ? `${url.hostname}:${url.port}` : url.hostname;
  const username = url.username ? decodeURIComponent(url.username) : void 0;
  const password = url.password ? decodeURIComponent(url.password) : void 0;
  if (scheme === "http" || scheme === "https") {
    return {
      rules: `http=${host};https=${host}`,
      username,
      password,
      scheme,
      needsBridge: scheme === "https" || Boolean(username) || password !== void 0
    };
  }
  if (scheme === "socks5" || scheme === "socks5h" || scheme === "socks") {
    return {
      rules: `socks5://${host}`,
      username,
      password,
      scheme: scheme === "socks" ? "socks5" : scheme,
      needsBridge: true
    };
  }
  if (scheme === "socks4") {
    return {
      rules: `socks4://${host}`,
      username,
      password,
      scheme,
      needsBridge: false
    };
  }
  return null;
}

// electron/proxyBridge.ts
var import_node_net = __toESM(require("node:net"));
var import_node_tls = __toESM(require("node:tls"));
var import_node_crypto3 = __toESM(require("node:crypto"));
var CONNECT_TIMEOUT_MS = 1e4;
var MAX_HEADER_BYTES = 32 * 1024;
var MAX_BRIDGE_ENTRIES = 48;
function parseUpstreamProxy(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const schemeRaw = url.protocol.replace(/:$/, "").toLowerCase();
  const scheme = schemeRaw === "socks" ? "socks5" : schemeRaw;
  if (scheme !== "http" && scheme !== "https" && scheme !== "socks5" && scheme !== "socks5h") {
    return null;
  }
  if (!url.hostname) return null;
  const defaultPort = scheme === "https" ? 443 : scheme.startsWith("socks") ? 1080 : 8080;
  const port = url.port ? Number(url.port) : defaultPort;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const dec = (v) => {
    if (!v) return void 0;
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  };
  return {
    scheme,
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port,
    username: dec(url.username),
    password: dec(url.password),
    raw: trimmed
  };
}
function expandRand(raw) {
  if (!/\{(rand|RAND)\}/.test(raw) && !/%7b(rand|RAND)%7d/i.test(raw)) return raw;
  const rand = import_node_crypto3.default.randomUUID().replace(/-/g, "").slice(0, 8);
  return raw.replace(/%7B/gi, "{").replace(/%7D/gi, "}").replace(/\{rand\}/g, rand).replace(/\{RAND\}/g, rand);
}
function basicAuth(p) {
  if (!p.username && p.password === void 0) return null;
  const token = Buffer.from(
    `${p.username ?? ""}:${p.password ?? ""}`,
    "utf8"
  ).toString("base64");
  return `Basic ${token}`;
}
function splitHostPort(authority, defaultPort) {
  const t = authority.trim();
  if (t.startsWith("[")) {
    const end = t.indexOf("]");
    if (end < 0) return null;
    const host = t.slice(1, end);
    const rest = t.slice(end + 1);
    if (!rest) return { host, port: defaultPort };
    if (!rest.startsWith(":")) return null;
    const port = Number(rest.slice(1));
    return Number.isInteger(port) && port > 0 && port <= 65535 ? { host, port } : null;
  }
  const idx = t.lastIndexOf(":");
  if (idx > 0) {
    const port = Number(t.slice(idx + 1));
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { host: t.slice(0, idx), port };
    }
    return null;
  }
  return t ? { host: t, port: defaultPort } : null;
}
var SocketReader = class {
  buf = Buffer.alloc(0);
  waiters = [];
  failed = null;
  sock;
  constructor(sock) {
    this.sock = sock;
    sock.on("data", (chunk) => {
      this.buf = Buffer.concat([this.buf, chunk]);
      this.wake();
    });
    sock.on("error", (e) => {
      this.failed = e;
      this.wake();
    });
    sock.on("end", () => {
      this.failed = this.failed ?? new Error("proxy closed connection");
      this.wake();
    });
  }
  wake() {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w();
  }
  async waitFor(cond) {
    const deadline = Date.now() + CONNECT_TIMEOUT_MS;
    while (!cond()) {
      if (this.failed) throw this.failed;
      const remain = deadline - Date.now();
      if (remain <= 0) throw new Error("proxy handshake timeout");
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, remain);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }
  async readExact(n) {
    await this.waitFor(() => this.buf.length >= n);
    const out = this.buf.subarray(0, n);
    this.buf = this.buf.subarray(n);
    return out;
  }
  async readHttpHead() {
    await this.waitFor(() => {
      if (this.buf.indexOf("\r\n\r\n") >= 0) return true;
      if (this.buf.length > MAX_HEADER_BYTES) {
        throw new Error("proxy head too large");
      }
      return false;
    });
    const pos = this.buf.indexOf("\r\n\r\n");
    const head = this.buf.subarray(0, pos + 4).toString("latin1");
    this.buf = this.buf.subarray(pos + 4);
    return head;
  }
  /** Bytes already read past the handshake; forward to the peer. */
  drain() {
    const out = this.buf;
    this.buf = Buffer.alloc(0);
    return out;
  }
  /** Stop consuming; the socket goes back to pipe() ownership. */
  detach() {
    this.sock.removeAllListeners("data");
    this.sock.pause();
  }
};
function connectTcp(host, port) {
  return new Promise((resolve, reject2) => {
    const sock = import_node_net.default.connect({ host, port });
    const timer = setTimeout(() => {
      sock.destroy();
      reject2(new Error("\u8FDE\u63A5\u4EE3\u7406\u670D\u52A1\u5668\u8D85\u65F6"));
    }, CONNECT_TIMEOUT_MS);
    sock.once("connect", () => {
      clearTimeout(timer);
      sock.setNoDelay(true);
      resolve(sock);
    });
    sock.once("error", (e) => {
      clearTimeout(timer);
      reject2(new Error(`\u8FDE\u63A5\u4EE3\u7406\u670D\u52A1\u5668\u5931\u8D25: ${e.message}`));
    });
  });
}
async function connectUpstream(p) {
  const sock = await connectTcp(p.host, p.port);
  if (p.scheme !== "https") return sock;
  return new Promise((resolve, reject2) => {
    const secure = import_node_tls.default.connect(
      { socket: sock, servername: import_node_net.default.isIP(p.host) ? void 0 : p.host },
      () => resolve(secure)
    );
    const timer = setTimeout(() => {
      secure.destroy();
      reject2(new Error("HTTPS \u4EE3\u7406\u63E1\u624B\u8D85\u65F6"));
    }, CONNECT_TIMEOUT_MS);
    secure.once("secureConnect", () => clearTimeout(timer));
    secure.once("error", (e) => {
      clearTimeout(timer);
      reject2(new Error(`HTTPS \u4EE3\u7406\u63E1\u624B\u5931\u8D25: ${e.message}`));
    });
  });
}
async function socks5Connect(sock, reader, p, host, port) {
  const hasAuth = Boolean(p.username) || p.password !== void 0;
  sock.write(hasAuth ? Buffer.from([5, 2, 0, 2]) : Buffer.from([5, 1, 0]));
  const method = await reader.readExact(2);
  if (method[0] !== 5) throw new Error("SOCKS5 \u534F\u8BAE\u7248\u672C\u4E0D\u5339\u914D");
  if (method[1] === 2) {
    if (!hasAuth) throw new Error("SOCKS5 \u4EE3\u7406\u9700\u8981\u8BA4\u8BC1\uFF0C\u8BF7\u63D0\u4F9B\u7528\u6237\u540D\u548C\u5BC6\u7801");
    const user = Buffer.from(p.username ?? "", "utf8");
    const pass = Buffer.from(p.password ?? "", "utf8");
    if (user.length > 255 || pass.length > 255) {
      throw new Error("SOCKS5 \u7528\u6237\u540D\u6216\u5BC6\u7801\u8FC7\u957F");
    }
    sock.write(Buffer.concat([
      Buffer.from([1, user.length]),
      user,
      Buffer.from([pass.length]),
      pass
    ]));
    const auth = await reader.readExact(2);
    if (auth[1] !== 0) throw new Error("SOCKS5 \u7528\u6237\u540D\u6216\u5BC6\u7801\u9519\u8BEF");
  } else if (method[1] === 255) {
    throw new Error("SOCKS5 \u670D\u52A1\u7AEF\u62D2\u7EDD\u4E86\u6240\u6709\u8BA4\u8BC1\u65B9\u5F0F");
  } else if (method[1] !== 0) {
    throw new Error(`\u4E0D\u652F\u6301\u7684 SOCKS5 \u8BA4\u8BC1\u65B9\u5F0F: ${method[1]}`);
  }
  const clean = host.replace(/^\[|\]$/g, "");
  let addr;
  if (import_node_net.default.isIPv4(clean)) {
    addr = Buffer.concat([
      Buffer.from([1]),
      Buffer.from(clean.split(".").map(Number))
    ]);
  } else if (import_node_net.default.isIPv6(clean)) {
    const groups = expandIpv6(clean);
    if (!groups) throw new Error("\u76EE\u6807 IPv6 \u5730\u5740\u65E0\u6548");
    addr = Buffer.concat([Buffer.from([4]), groups]);
  } else {
    const h = Buffer.from(clean, "utf8");
    if (h.length === 0 || h.length > 255) {
      throw new Error("\u76EE\u6807\u57DF\u540D\u957F\u5EA6\u65E0\u6548");
    }
    addr = Buffer.concat([Buffer.from([3, h.length]), h]);
  }
  const portBuf = Buffer.alloc(2);
  portBuf.writeUInt16BE(port);
  sock.write(Buffer.concat([
    Buffer.from([5, 1, 0]),
    addr,
    portBuf
  ]));
  const head = await reader.readExact(4);
  if (head[0] !== 5 || head[1] !== 0) {
    throw new Error(`SOCKS5 CONNECT \u5931\u8D25\uFF0C\u72B6\u6001\u7801: ${head[1]}`);
  }
  if (head[3] === 1) await reader.readExact(6);
  else if (head[3] === 3) {
    const len = await reader.readExact(1);
    await reader.readExact(len[0] + 2);
  } else if (head[3] === 4) await reader.readExact(18);
  else throw new Error("SOCKS5 \u8FD4\u56DE\u672A\u77E5\u5730\u5740\u7C7B\u578B");
}
function expandIpv6(ip) {
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const parse = (s) => {
    if (!s) return [];
    const out = [];
    for (const g of s.split(":")) {
      if (g.includes(".")) {
        if (!import_node_net.default.isIPv4(g)) return null;
        const o = g.split(".").map(Number);
        out.push(o[0] << 8 | o[1], o[2] << 8 | o[3]);
      } else {
        const v = parseInt(g, 16);
        if (!/^[0-9a-f]{1,4}$/i.test(g) || v > 65535) return null;
        out.push(v);
      }
    }
    return out;
  };
  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  if (!left || !right) return null;
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill(0), ...right];
  const buf = Buffer.alloc(16);
  groups.forEach((g, i) => buf.writeUInt16BE(g, i * 2));
  return buf;
}
async function tunnel(p, host, port) {
  const sock = await connectUpstream(p);
  const reader = new SocketReader(sock);
  try {
    if (p.scheme === "http" || p.scheme === "https") {
      const authority = import_node_net.default.isIPv6(host) ? `[${host}]:${port}` : `${host}:${port}`;
      let req = `CONNECT ${authority} HTTP/1.1\r
Host: ${authority}\r
`;
      const auth = basicAuth(p);
      if (auth) req += `Proxy-Authorization: ${auth}\r
`;
      req += "\r\n";
      sock.write(req);
      const head = await reader.readHttpHead();
      const code = Number(head.split(" ")[1] ?? 0);
      if (code < 200 || code >= 300) {
        throw new Error(
          `\u4E0A\u6E38 HTTP \u4EE3\u7406\u62D2\u7EDD CONNECT: ${head.split("\r\n")[0]}`
        );
      }
      const extra2 = reader.drain();
      reader.detach();
      return { sock, extra: extra2 };
    }
    await socks5Connect(sock, reader, p, host, port);
    const extra = reader.drain();
    reader.detach();
    return { sock, extra };
  } catch (e) {
    sock.destroy();
    throw e;
  }
}
async function handleClient(client, upstreamRaw) {
  client.setNoDelay(true);
  const clientReader = new SocketReader(client);
  const head = await clientReader.readHttpHead();
  const rest = clientReader.drain();
  clientReader.detach();
  const lines = head.split("\r\n");
  const [method = "", target = "", version = "HTTP/1.1"] = (lines[0] ?? "").split(" ");
  const p = parseUpstreamProxy(expandRand(upstreamRaw));
  if (!p) throw new Error("\u4EE3\u7406\u5730\u5740\u683C\u5F0F\u4E0D\u652F\u6301");
  if (method.toUpperCase() === "CONNECT") {
    const hp = splitHostPort(target, 443);
    if (!hp) throw new Error("CONNECT \u76EE\u6807\u65E0\u6548");
    const { sock: sock2, extra: extra2 } = await tunnel(p, hp.host, hp.port);
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (rest.length) sock2.write(rest);
    if (extra2.length) client.write(extra2);
    pipeBoth(client, sock2);
    return;
  }
  let url;
  try {
    url = new URL(target);
  } catch {
    throw new Error("\u4E0D\u652F\u6301\u7684\u660E\u6587\u4EE3\u7406\u8BF7\u6C42\u76EE\u6807");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const port = url.port ? Number(url.port) : 80;
  const sock = await connectUpstream(p);
  const reader = new SocketReader(sock);
  try {
    const headerLines = lines.slice(1).filter((l) => l.length > 0);
    if (p.scheme === "http" || p.scheme === "https") {
      let rebuilt = `${method} ${target} ${version}\r
`;
      for (const line of headerLines) {
        if (/^proxy-authorization:/i.test(line)) continue;
        rebuilt += `${line}\r
`;
      }
      const auth = basicAuth(p);
      if (auth) rebuilt += `Proxy-Authorization: ${auth}\r
`;
      rebuilt += "\r\n";
      sock.write(rebuilt);
    } else {
      await socks5Connect(sock, reader, p, host, port);
      let rebuilt = `${method} ${url.pathname}${url.search} ${version}\r
`;
      for (const line of headerLines) {
        if (/^proxy-connection:/i.test(line)) continue;
        rebuilt += `${line}\r
`;
      }
      rebuilt += "\r\n";
      sock.write(rebuilt);
    }
  } catch (e) {
    sock.destroy();
    throw e;
  }
  const extra = reader.drain();
  reader.detach();
  if (rest.length) sock.write(rest);
  if (extra.length) client.write(extra);
  pipeBoth(client, sock);
}
function pipeBoth(a, b) {
  a.resume();
  b.resume();
  a.pipe(b);
  b.pipe(a);
  const kill = () => {
    a.destroy();
    b.destroy();
  };
  a.on("error", kill);
  b.on("error", kill);
  a.on("close", () => b.destroy());
  b.on("close", () => a.destroy());
}
var bridges = /* @__PURE__ */ new Map();
var bridgeStarts = /* @__PURE__ */ new Map();
var TRANSIENT_ACCEPT_CODES = /* @__PURE__ */ new Set([
  "EAGAIN",
  "EWOULDBLOCK",
  "EINTR",
  "ECONNABORTED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EMFILE",
  "ENFILE",
  "ENOBUFS",
  "ENOMEM"
]);
var MAX_TRANSIENT_ACCEPT_ERRS = 32;
function isTransientAcceptError(err) {
  const code = err?.code;
  return typeof code === "string" && TRANSIENT_ACCEPT_CODES.has(code);
}
function isLocalProxyBridgeAlive(upstreamRaw) {
  const entry = bridges.get((upstreamRaw ?? "").trim());
  return Boolean(entry?.alive && entry.server.listening);
}
async function resolveLocalHttpProxy(upstreamRaw) {
  const parsed = parseUpstreamProxy(upstreamRaw);
  if (!parsed) throw new Error("\u4EE3\u7406\u5730\u5740\u683C\u5F0F\u4E0D\u652F\u6301");
  const key = upstreamRaw.trim();
  const existing = bridges.get(key);
  if (existing?.alive && existing.server.listening) {
    existing.lastUsedMs = Date.now();
    return existing.localUrl;
  }
  if (existing) bridges.delete(key);
  const starting = bridgeStarts.get(key);
  if (starting) return starting;
  const start = startBridge(key).finally(() => {
    if (bridgeStarts.get(key) === start) bridgeStarts.delete(key);
  });
  bridgeStarts.set(key, start);
  return start;
}
async function startBridge(key) {
  const entry = {
    server: null,
    localUrl: "",
    lastUsedMs: Date.now(),
    alive: true,
    acceptErrs: 0
  };
  const server = import_node_net.default.createServer((client) => {
    entry.acceptErrs = 0;
    handleClient(client, key).catch(() => client.destroy());
  });
  entry.server = server;
  const markDead = () => {
    entry.alive = false;
    if (bridges.get(key) === entry) bridges.delete(key);
  };
  await new Promise((resolve, reject2) => {
    const onError = (err) => {
      markDead();
      reject2(err);
    };
    server.once("error", onError);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", onError);
      resolve();
    });
  });
  server.on("error", (err) => {
    if (isTransientAcceptError(err) && entry.acceptErrs < MAX_TRANSIENT_ACCEPT_ERRS) {
      entry.acceptErrs += 1;
      return;
    }
    markDead();
    server.close();
  });
  server.on("close", markDead);
  server.unref?.();
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    markDead();
    server.close();
    throw new Error("\u542F\u52A8\u672C\u5730\u4EE3\u7406\u8F6C\u53D1\u5931\u8D25");
  }
  entry.localUrl = `http://127.0.0.1:${addr.port}`;
  entry.lastUsedMs = Date.now();
  while (bridges.size >= MAX_BRIDGE_ENTRIES) {
    let oldestKey = null;
    let oldest = Infinity;
    for (const [k, v] of bridges) {
      if (v.lastUsedMs < oldest) {
        oldest = v.lastUsedMs;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    const evicted = bridges.get(oldestKey);
    if (evicted) evicted.alive = false;
    evicted?.server.close();
    bridges.delete(oldestKey);
  }
  bridges.set(key, entry);
  return entry.localUrl;
}

// electron/proxyTest.ts
var proxyTestQueue = Promise.resolve();
function testProxy(proxyUrl2) {
  const run = proxyTestQueue.then(() => testProxyInner(proxyUrl2));
  proxyTestQueue = run.catch(() => void 0);
  return run;
}
async function testProxyInner(proxyUrl2) {
  const partition = "proxy-test";
  const ses = import_electron3.session.fromPartition(partition);
  try {
    const trimmed = proxyUrl2.trim();
    if (trimmed) {
      const normalized = normalizeProxyRules(trimmed);
      if (!normalized) {
        return { ok: false, error: "\u4EE3\u7406\u5730\u5740\u683C\u5F0F\u4E0D\u652F\u6301" };
      }
      let rules = normalized.rules;
      if (normalized.needsBridge) {
        const bridge = (await resolveLocalHttpProxy(trimmed)).replace(/^https?:\/\//, "");
        rules = `http=${bridge};https=${bridge}`;
      }
      await ses.setProxy({ proxyRules: rules });
    } else {
      await ses.setProxy({ mode: "system" });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7e3);
    const start = Date.now();
    try {
      const res = await ses.fetch("https://ipwho.is/", {
        signal: controller.signal,
        headers: { "User-Agent": "AIPro-ProxyCheck/1.1" }
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
      }
      const data = await res.json();
      if (data.success === false || !data.ip) {
        return { ok: false, error: "\u4EE3\u7406\u51FA\u53E3\u68C0\u6D4B\u5931\u8D25" };
      }
      const regionParts = [data.country_code || data.country, data.city].filter(Boolean);
      return {
        ok: true,
        latencyMs,
        ip: data.ip,
        region: regionParts.join(" \xB7 ") || void 0
      };
    } catch {
      const fallbackStart = Date.now();
      const res2 = await ses.fetch("https://api.ipify.org?format=json", {
        signal: AbortSignal.timeout(7e3)
      });
      const latencyMs = Date.now() - fallbackStart;
      if (!res2.ok) {
        return { ok: false, error: `HTTP ${res2.status}` };
      }
      const data2 = await res2.json();
      return {
        ok: true,
        latencyMs,
        ip: data2.ip
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "\u4EE3\u7406\u8FDE\u63A5\u5931\u8D25"
    };
  } finally {
    try {
      await ses.clearStorageData();
    } catch {
    }
  }
}

// src/lib/sanitize.ts
var ACCOUNT_COLORS = [
  "sage",
  "iris",
  "amber",
  "rose",
  "sky",
  "plum",
  "coral",
  "slate"
];
function sanitizeColor(value, fallback = "sage") {
  return typeof value === "string" && ACCOUNT_COLORS.includes(value) ? value : fallback;
}
function clampZoom(value) {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 1;
  return Math.min(3, Math.max(0.25, n));
}
function isHttpUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
function sanitizeAccountUrl(value, fallback) {
  return isHttpUrl(value) ? value : fallback;
}
function capString(value, max, fallback = "") {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}
function dedupeById(items, cap) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of items) {
    if (!item || typeof item.id !== "string" || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= cap) break;
  }
  return out;
}
var IMPORT_CAPS = {
  accounts: 200,
  prompts: 500,
  notes: 1e3,
  extensions: 500,
  name: 120,
  note: 2e3,
  memo: 2e4,
  promptBody: 5e4,
  noteBody: 262144
};
function sanitizeSyncSettings(raw) {
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    switch (key) {
      case "theme":
        if (value === "light" || value === "dark" || value === "system") out[key] = value;
        break;
      case "uiFontScale":
        if (typeof value === "number" && Number.isFinite(value)) {
          out[key] = Math.min(1.5, Math.max(0.8, value));
        }
        break;
      case "muteNotifications":
      case "minimalCache":
      case "onlyKeepCurrentAlive":
      case "preloadAccounts":
      case "dynamicAccent":
        if (typeof value === "boolean") out[key] = value;
        break;
      case "autoHibernateMinutes":
        if (typeof value === "number" && Number.isFinite(value)) {
          out[key] = Math.min(1440, Math.max(0, Math.round(value)));
        }
        break;
      case "maxActiveAccounts":
        if (typeof value === "number" && Number.isFinite(value)) {
          out[key] = Math.min(50, Math.max(1, Math.round(value)));
        }
        break;
      case "defaultUrl":
        if (isHttpUrl(value)) out[key] = value;
        break;
      default:
        break;
    }
  }
  return out;
}
var IMPORT_FORBIDDEN_SETTING_KEYS = [
  "webdavUrl",
  "webdavHost",
  "webdavPort",
  "webdavHttps",
  "webdavPath",
  "webdavUser",
  "webdavPassword",
  "webdavPasswordEnc",
  "syncPasswordEnc",
  "nasServiceUrl",
  "nasToken",
  "nasTokenEnc",
  "syncMode",
  "pinHash",
  "globalShortcut",
  // Auto-approve must be opted into on this device, never by a file.
  "autoApprove",
  "hasWebdavPassword",
  "hasSyncPassword",
  "hasNasToken"
];
function stripForbiddenImportedSettings(settings) {
  const out = { ...settings };
  for (const key of IMPORT_FORBIDDEN_SETTING_KEYS) delete out[key];
  return out;
}

// src/lib/syncPayload.ts
var PLATFORM_HOME_FALLBACK = {
  muse: "https://muse.ai",
  hark: "https://hark.com",
  chatgpt: "https://chatgpt.com",
  claude: "https://claude.ai",
  gemini: "https://gemini.google.com",
  grok: "https://grok.com",
  perplexity: "https://www.perplexity.ai",
  copilot: "https://copilot.microsoft.com",
  poe: "https://poe.com",
  metaai: "https://www.meta.ai",
  deepseek: "https://chat.deepseek.com",
  doubao: "https://www.doubao.com",
  kimi: "https://kimi.moonshot.cn",
  qianwen: "https://www.qianwen.com",
  wenxin: "https://yiyan.baidu.com",
  chatglm: "https://chatglm.cn",
  yuanbao: "https://yuanbao.tencent.com",
  xinghuo: "https://xinghuo.xfyun.cn",
  hailuo: "https://hailuoai.com",
  stepfun: "https://chat.stepfun.com",
  custom: "https://example.com"
};
var SYNC_SAFE_SETTING_KEYS = [
  "theme",
  "uiFontScale",
  "muteNotifications",
  "minimalCache",
  "autoHibernateMinutes",
  "maxActiveAccounts",
  "onlyKeepCurrentAlive",
  "preloadAccounts",
  "defaultUrl",
  "dynamicAccent"
];
function buildSyncPayload(input) {
  const settings = {};
  for (const key of SYNC_SAFE_SETTING_KEYS) {
    const v = input.settings[key];
    if (v !== void 0) settings[key] = v;
  }
  const deviceName = (input.deviceName ?? "").trim().slice(0, 64);
  return {
    syncVersion: 1,
    updatedAt: input.updatedAt ?? Date.now(),
    device: input.device,
    ...deviceName ? { deviceName } : {},
    accounts: input.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      platform: a.platform ?? "muse",
      url: a.url,
      pinned: Boolean(a.pinned),
      tags: [...a.tags ?? []],
      note: a.note ?? "",
      ...a.timezone ? { timezone: a.timezone } : {},
      syncLoginState: Boolean(a.syncLoginState),
      ...a.avatarUrl && /^https:\/\//i.test(a.avatarUrl) ? { avatarUrl: a.avatarUrl.slice(0, 2048) } : {},
      ...a.quotaLabel ? { quotaLabel: a.quotaLabel.slice(0, 120) } : {},
      ...a.quotaCheckedAt ? { quotaCheckedAt: a.quotaCheckedAt } : {},
      ...a.quotaUnknownReason ? { quotaUnknownReason: a.quotaUnknownReason } : {}
    })),
    prompts: input.prompts.map((p) => ({ ...p })),
    notebook: input.notes.map((n) => ({ ...n, tags: [...n.tags] })),
    settings,
    // Never export expired / malformed-domain cookies: the receiving
    // device would drop them anyway, and a stale cookie must not make
    // an old session look applicable. Sessions left empty are omitted.
    sessions: (input.sessions ?? []).map((s) => ({
      ...s,
      cookies: sanitizeSyncCookies(s.cookies),
      ...s.localStorage ? { localStorage: s.localStorage.map((l) => ({ origin: l.origin, items: { ...l.items } })) } : {}
    })).filter((s) => s.cookies.length > 0)
  };
}
var isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
var str = (v, fallback = "") => typeof v === "string" ? v : fallback;
var num = (v, fallback = 0) => typeof v === "number" && Number.isFinite(v) ? v : fallback;
function parseSyncPayload(jsonText) {
  const raw = JSON.parse(jsonText);
  if (!isObj(raw) || raw.syncVersion !== 1 || !Array.isArray(raw.accounts)) {
    throw new Error("\u4E0D\u662F AI Pro \u540C\u6B65\u6587\u4EF6\uFF08syncVersion \u4E0D\u5339\u914D\uFF09");
  }
  const parsedAccounts = [];
  for (const item of raw.accounts) {
    if (!isObj(item) || !str(item.id)) continue;
    const rawPlatform = str(item.platform, "muse");
    const platform = rawPlatform in PLATFORM_HOME_FALLBACK ? rawPlatform : "custom";
    parsedAccounts.push({
      id: capString(item.id, 128),
      name: capString(item.name, IMPORT_CAPS.name) || "\u672A\u547D\u540D\u8D26\u53F7",
      platform,
      // Android stores url='' for built-in platforms; fall back to home.
      // Non-http(s) schemes (file:, javascript:) never survive sync.
      url: isHttpUrl(item.url) ? item.url : PLATFORM_HOME_FALLBACK[platform] || PLATFORM_HOME_FALLBACK.muse,
      pinned: Boolean(item.pinned),
      // Desktop tags are an array; Android historically a comma string.
      tags: Array.isArray(item.tags) ? item.tags.filter((t) => typeof t === "string").slice(0, 12) : typeof item.tags === "string" ? item.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12) : [],
      note: capString(item.note, IMPORT_CAPS.note),
      ...typeof item.timezone === "string" && item.timezone.trim() ? { timezone: item.timezone.trim().slice(0, 64) } : {},
      ...typeof item.syncLoginState === "boolean" ? { syncLoginState: item.syncLoginState } : {},
      ...typeof item.avatarUrl === "string" && /^https:\/\//i.test(item.avatarUrl) ? { avatarUrl: item.avatarUrl.slice(0, 2048) } : {},
      // Other ends may call the quota line quotaText.
      ...str(item.quotaLabel) || str(item.quotaText) ? { quotaLabel: capString(str(item.quotaLabel) || str(item.quotaText), 120) } : {},
      ...num(item.quotaCheckedAt) > 0 ? { quotaCheckedAt: Math.floor(num(item.quotaCheckedAt)) } : {},
      ...str(item.quotaUnknownReason) ? { quotaUnknownReason: str(item.quotaUnknownReason).slice(0, 32) } : {}
    });
  }
  const accounts = dedupeById(parsedAccounts, IMPORT_CAPS.accounts);
  const prompts = [];
  if (Array.isArray(raw.prompts)) {
    for (const item of raw.prompts) {
      if (!isObj(item) || !str(item.title) || !str(item.body)) continue;
      prompts.push({
        // Android templates carry only {title,body}; synthesize a
        // stable id from the title (Android merges prompts by title)
        // so they survive the trip instead of being dropped.
        id: str(item.id) || `android-prompt-${stableHash(str(item.title))}`,
        title: capString(item.title, IMPORT_CAPS.name),
        body: capString(item.body, IMPORT_CAPS.promptBody),
        category: str(item.category, "\u672A\u5206\u7C7B"),
        pinned: Boolean(item.pinned),
        useCount: num(item.useCount),
        updatedAt: num(item.updatedAt) || num(raw.updatedAt)
      });
    }
  }
  const notebook = [];
  if (Array.isArray(raw.notebook)) {
    for (const item of raw.notebook) {
      if (!isObj(item) || !str(item.id)) continue;
      if (typeof item.title !== "string" || typeof item.body !== "string") continue;
      notebook.push({
        id: str(item.id),
        title: capString(item.title, IMPORT_CAPS.name),
        body: capString(item.body, IMPORT_CAPS.noteBody),
        tags: Array.isArray(item.tags) ? item.tags.filter((t) => typeof t === "string") : [],
        pinned: Boolean(item.pinned),
        createdAt: num(item.createdAt, Date.now()),
        updatedAt: num(item.updatedAt, Date.now())
      });
    }
  } else if (typeof raw.notebook === "string" && raw.notebook.trim()) {
    const body = raw.notebook.slice(0, 256 * 1024);
    const firstLine = body.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find(Boolean);
    notebook.push({
      id: "android-notebook",
      title: (firstLine || "\u624B\u673A\u7B14\u8BB0\u672C").slice(0, 80),
      body,
      tags: [],
      pinned: false,
      createdAt: num(raw.updatedAt) || Date.now(),
      updatedAt: num(raw.updatedAt) || Date.now()
    });
  }
  let settings = {};
  if (isObj(raw.settings)) {
    const picked = {};
    for (const key of SYNC_SAFE_SETTING_KEYS) {
      if (key in raw.settings) picked[key] = raw.settings[key];
    }
    settings = sanitizeSyncSettings(picked);
  }
  const device = raw.device === "android" || raw.device === "macos" ? raw.device : "windows";
  const deviceName = str(raw.deviceName).trim().slice(0, 64);
  return {
    syncVersion: 1,
    updatedAt: num(raw.updatedAt),
    device,
    ...deviceName ? { deviceName } : {},
    accounts,
    prompts: dedupeById(prompts, IMPORT_CAPS.prompts),
    notebook: dedupeById(notebook, IMPORT_CAPS.notes),
    settings,
    sessions: parseSyncSessions(raw.sessions)
  };
}
var SYNC_SESSION_LIMITS = {
  sessions: 100,
  cookiesPerSession: 400,
  cookieName: 256,
  cookieValue: 8192,
  localStorageOrigins: 4,
  localStorageBytes: 512 * 1024
};
var SAME_SITE = ["lax", "strict", "no_restriction", "unspecified"];
function stableHash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = (h << 5) + h + text.charCodeAt(i) >>> 0;
  }
  return h.toString(36);
}
function isValidCookieDomain(domain) {
  const host = domain.trim().toLowerCase().replace(/^\./, "").replace(/\.$/, "");
  if (!host || host.length > 253) return false;
  if (host === "localhost") return true;
  const labels = host.split(".");
  if (labels.length < 2) return false;
  return labels.every((l) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(l) && l.length <= 63);
}
function sanitizeSyncCookies(cookies, nowSec = Math.floor(Date.now() / 1e3)) {
  const byKey = /* @__PURE__ */ new Map();
  for (const c of cookies) {
    if (!c.name || !isValidCookieDomain(c.domain)) continue;
    if (c.expires && c.expires <= nowSec) continue;
    byKey.set(`${c.name}@${c.domain.toLowerCase()}${c.path || "/"}`, { ...c });
  }
  return [...byKey.values()].slice(0, SYNC_SESSION_LIMITS.cookiesPerSession);
}
function parseSyncSessions(raw) {
  if (!Array.isArray(raw)) return [];
  const sessions = [];
  for (const item of raw.slice(0, SYNC_SESSION_LIMITS.sessions)) {
    if (!isObj(item) || !str(item.accountId)) continue;
    const cookies = [];
    if (Array.isArray(item.cookies)) {
      for (const c of item.cookies.slice(0, SYNC_SESSION_LIMITS.cookiesPerSession)) {
        if (!isObj(c)) continue;
        const name = str(c.name).trim();
        const domain = str(c.domain).trim().toLowerCase();
        if (!name || name.length > SYNC_SESSION_LIMITS.cookieName) continue;
        if (!isValidCookieDomain(domain)) continue;
        const value = typeof c.value === "string" ? c.value : "";
        if (value.length > SYNC_SESSION_LIMITS.cookieValue) continue;
        const expires = num(c.expires) || num(c.expirationDate);
        cookies.push({
          name,
          value,
          domain,
          path: str(c.path, "/").startsWith("/") ? str(c.path, "/").slice(0, 512) : "/",
          ...expires > 0 ? { expires: Math.floor(expires) } : {},
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
          ...SAME_SITE.includes(c.sameSite) ? { sameSite: c.sameSite } : {}
        });
      }
    }
    const liveCookies = sanitizeSyncCookies(cookies);
    if (liveCookies.length === 0) continue;
    const localStorage = [];
    let lsBytes = 0;
    if (Array.isArray(item.localStorage)) {
      for (const entry of item.localStorage.slice(0, SYNC_SESSION_LIMITS.localStorageOrigins)) {
        if (!isObj(entry) || !str(entry.origin) || !isObj(entry.items)) continue;
        let origin;
        try {
          const u = new URL(str(entry.origin));
          if (u.protocol !== "https:" && u.protocol !== "http:") continue;
          origin = u.origin;
        } catch {
          continue;
        }
        const items = {};
        for (const [k, v] of Object.entries(entry.items)) {
          if (typeof v !== "string" || k.length > 512) continue;
          lsBytes += k.length + v.length;
          if (lsBytes > SYNC_SESSION_LIMITS.localStorageBytes) break;
          items[k] = v;
        }
        if (Object.keys(items).length > 0) localStorage.push({ origin, items });
      }
    }
    sessions.push({
      accountId: str(item.accountId),
      platform: str(item.platform, "muse"),
      updatedAt: num(item.updatedAt),
      cookies: liveCookies,
      ...localStorage.length > 0 ? { localStorage } : {}
    });
  }
  return sessions;
}
function canonicalSessionCookies(cookies) {
  return cookies.map((c) => `${c.name}=${c.value}@${c.domain}${c.path}`).sort().join("\n");
}
function shouldApplySession(localUpdatedAt, remoteUpdatedAt) {
  if (remoteUpdatedAt <= 0) return false;
  return localUpdatedAt <= 0 || remoteUpdatedAt > localUpdatedAt;
}
function shouldCollectSyncSession(input) {
  if (input.force) return true;
  return input.masterEnabled && input.optedIn;
}
function shouldApplySyncSession(input) {
  if (input.force) return true;
  if (!input.masterEnabled || !input.optedIn) return false;
  return shouldApplySession(input.localUpdatedAt, input.remoteUpdatedAt);
}
function tryParseSyncPayload(jsonText) {
  let raw;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.syncVersion !== 1 || !Array.isArray(raw.accounts)) {
    return null;
  }
  try {
    return parseSyncPayload(jsonText);
  } catch {
    return null;
  }
}
function mergeSyncSessions(local, remote) {
  const byId = /* @__PURE__ */ new Map();
  for (const s of remote) byId.set(s.accountId, s);
  for (const s of local) {
    const cur = byId.get(s.accountId);
    if (!cur || s.updatedAt >= cur.updatedAt) byId.set(s.accountId, s);
  }
  return [...byId.values()].map((s) => ({ ...s, cookies: sanitizeSyncCookies(s.cookies) })).filter((s) => s.cookies.length > 0).slice(0, SYNC_SESSION_LIMITS.sessions);
}
function isRetryableSyncStatus(status) {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
function syncRetryDelayMs(attempt, retryAfterSec) {
  if (retryAfterSec && retryAfterSec > 0) {
    return Math.min(retryAfterSec, 30) * 1e3;
  }
  return Math.min(1e3 * 2 ** Math.max(0, attempt), 15e3);
}
function planAutoSync(input) {
  const remoteNewer = input.remoteExists && input.remoteUpdatedAt > input.lastSyncAt;
  const localDirty = input.dataUpdatedAt > input.lastSyncAt || (input.sessionUpdatedAt ?? 0) > input.lastSyncAt;
  if (remoteNewer && input.lastSyncAt <= 0) return "download";
  if (remoteNewer && localDirty) return "merge-upload";
  if (remoteNewer) return "download";
  if (localDirty) return "upload";
  return "none";
}
var SYNC_STATUS_PREFIX = "sync-status:";
function encodeSyncStatus(info) {
  const clean = {
    ...info.device ? { device: info.device.slice(0, 32) } : {},
    ...info.deviceName ? { deviceName: info.deviceName.slice(0, 64) } : {},
    ...info.direction ? { direction: info.direction } : {},
    ...info.nextRetryAt && info.nextRetryAt > 0 ? { nextRetryAt: Math.floor(info.nextRetryAt) } : {},
    ...info.notice ? { notice: info.notice.slice(0, 300) } : {}
  };
  return SYNC_STATUS_PREFIX + JSON.stringify(clean);
}
function parseSyncStatus(text) {
  if (!text) return {};
  if (!text.startsWith(SYNC_STATUS_PREFIX)) return { notice: text };
  try {
    const raw = JSON.parse(text.slice(SYNC_STATUS_PREFIX.length));
    if (!isObj(raw)) return {};
    return {
      ...typeof raw.device === "string" ? { device: raw.device } : {},
      ...typeof raw.deviceName === "string" ? { deviceName: raw.deviceName } : {},
      ...raw.direction === "up" || raw.direction === "down" || raw.direction === "merge" ? { direction: raw.direction } : {},
      ...num(raw.nextRetryAt) > 0 ? { nextRetryAt: num(raw.nextRetryAt) } : {},
      ...typeof raw.notice === "string" && raw.notice ? { notice: raw.notice } : {}
    };
  } catch {
    return {};
  }
}
function legacyConfigToSyncPayload(jsonText) {
  const raw = JSON.parse(jsonText);
  if (!Array.isArray(raw.accounts)) throw new Error("\u65E7\u540C\u6B65\u6587\u4EF6\u7F3A\u5C11 accounts");
  const accounts = raw.accounts.filter(isObj);
  return parseSyncPayload(
    JSON.stringify({
      syncVersion: 1,
      updatedAt: 0,
      device: "windows",
      accounts: accounts.map((a) => ({
        id: a.id,
        name: a.name,
        platform: a.platform,
        url: a.url,
        pinned: a.pinned,
        tags: a.tags,
        note: a.note,
        avatarUrl: a.avatarUrl,
        quotaLabel: a.quotaLabel,
        quotaCheckedAt: a.quotaCheckedAt,
        quotaUnknownReason: a.quotaUnknownReason
      })),
      prompts: [],
      notebook: Array.isArray(raw.notes) ? raw.notes : [],
      settings: isObj(raw.settings) ? raw.settings : {}
    })
  );
}
function mergeSyncPayload(local, remote, makeAccount) {
  const byId = new Map(local.accounts.map((a) => [a.id, a]));
  let added = 0;
  let updated = 0;
  const accounts = [...local.accounts];
  for (const sync of remote.accounts) {
    const existing = byId.get(sync.id);
    if (!existing) {
      const created = makeAccount(sync);
      accounts.push(created);
      byId.set(sync.id, created);
      added += 1;
      continue;
    }
    const idx = accounts.findIndex((a) => a.id === sync.id);
    accounts[idx] = {
      ...existing,
      name: existing.customName ? existing.name : sync.name,
      platform: sync.platform,
      url: sync.url,
      pinned: sync.pinned,
      tags: [...sync.tags],
      note: sync.note,
      timezone: sync.timezone ?? existing.timezone,
      // Opt-in flag travels with the account (old payloads keep local).
      syncLoginState: sync.syncLoginState ?? existing.syncLoginState,
      avatarUrl: existing.customAvatar ? existing.avatarUrl : sync.avatarUrl ?? existing.avatarUrl,
      // Quota: whichever end checked most recently wins; an older
      // snapshot never overwrites a fresher local reading.
      ...(sync.quotaCheckedAt ?? 0) > (existing.quotaCheckedAt ?? 0) ? {
        quotaLabel: sync.quotaLabel,
        quotaCheckedAt: sync.quotaCheckedAt,
        quotaUnknownReason: sync.quotaLabel ? void 0 : sync.quotaUnknownReason
      } : {}
    };
    updated += 1;
  }
  const mergeByUpdatedAt = (localList, remoteList) => {
    const map = new Map(localList.map((x) => [x.id, x]));
    for (const item of remoteList) {
      const cur = map.get(item.id);
      if (!cur || item.updatedAt >= cur.updatedAt) map.set(item.id, item);
    }
    return [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  };
  return {
    accounts,
    prompts: mergeByUpdatedAt(local.prompts, remote.prompts),
    notes: mergeByUpdatedAt(local.notes, remote.notebook),
    settingsPatch: sanitizeSyncSettings(remote.settings),
    addedAccounts: added,
    updatedAccounts: updated
  };
}
function normalizeNasAddress(input) {
  let s = (input ?? "").replace(/\s+/g, "");
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  let url;
  try {
    url = new URL(s);
  } catch {
    return "";
  }
  if (!url.hostname || url.username || url.password) return "";
  if (!url.port) url.port = "18787";
  const path7 = url.pathname.replace(/\/+$/, "");
  if (path7 && !/^\/(sync|health|sync\/meta)$/i.test(path7)) return "";
  return `${url.protocol}//${url.host}`;
}
function friendlySyncError(input) {
  const status = input.status ?? 0;
  const raw = input.raw ?? "";
  const nas = input.mode !== "webdav";
  if (status === 401 || status === 403) {
    return nas ? "\u8BBF\u95EE\u4EE4\u724C\u4E0D\u6B63\u786E\uFF08\u6216\u8FD8\u6CA1\u586B\uFF09\u3002\u600E\u4E48\u529E\uFF1A\u6253\u5F00 NAS \u4E0A AI Pro \u540C\u6B65\u7684\u72B6\u6001\u9875\u6838\u5BF9\u4EE4\u724C\uFF0C\u628A\u540C\u4E00\u4E32\u4EE4\u724C\u7C98\u8D34\u5230\u8FD9\u91CC\uFF0C\u4E09\u7AEF\u586B\u540C\u4E00\u4E2A\uFF1B\u5FD8\u4E86\u4EE4\u724C\u5C31\u5728\u98DE\u725B\u300C\u5E94\u7528\u8BBE\u7F6E \u2192 AI Pro \u540C\u6B65\u300D\u91CD\u7F6E\u4E00\u4E2A\uFF0C\u518D\u66F4\u65B0\u4E09\u7AEF\u3002" : "WebDAV \u8D26\u53F7\u6216\u5BC6\u7801\u4E0D\u6B63\u786E\u3002\u600E\u4E48\u529E\uFF1A\u6838\u5BF9\u9AD8\u7EA7\u8BBE\u7F6E\u91CC\u7684 WebDAV \u8D26\u53F7\u5BC6\u7801\uFF08\u98DE\u725B\u8D26\u53F7\uFF09\uFF0C\u5E76\u786E\u8BA4 NAS \u5DF2\u5F00\u542F WebDAV \u670D\u52A1\u3002";
  }
  if (status === 404) {
    return nas ? "\u8FDE\u4E0A\u4E86\u8FD9\u4E2A\u5730\u5740\uFF0C\u4F46\u6CA1\u627E\u5230 AI Pro \u540C\u6B65\u670D\u52A1\u3002\u600E\u4E48\u529E\uFF1A\u786E\u8BA4\u5730\u5740\u662F NAS \u72B6\u6001\u9875\u4E0A\u590D\u5236\u7684\u90A3\u4E2A\uFF08\u5E26 :18787 \u7AEF\u53E3\uFF09\uFF0C\u4E14\u98DE\u725B\u91CC AI Pro \u540C\u6B65\u5E94\u7528\u6B63\u5728\u8FD0\u884C\u3002" : "NAS \u4E0A\u8FD8\u6CA1\u6709\u540C\u6B65\u6587\u4EF6\u6216\u76EE\u5F55\u4E0D\u5B58\u5728\u3002\u600E\u4E48\u529E\uFF1A\u6838\u5BF9\u9AD8\u7EA7\u8BBE\u7F6E\u91CC\u7684 WebDAV \u8DEF\u5F84\uFF0C\u6216\u5148\u5728\u53E6\u4E00\u53F0\u8BBE\u5907\u4FDD\u5B58\u5E76\u540C\u6B65\u4E00\u6B21\u3002";
  }
  if (status === 412 || status === 409) {
    return "\u53E6\u4E00\u53F0\u8BBE\u5907\u521A\u521A\u540C\u6B65\u8FC7\u3002\u600E\u4E48\u529E\uFF1A\u4E0D\u7528\u5904\u7406\uFF0C\u7A0D\u7B49\u51E0\u79D2\u518D\u70B9\u4E00\u6B21\u300C\u4FDD\u5B58\u5E76\u7ACB\u5373\u540C\u6B65\u300D\uFF0C\u4F1A\u81EA\u52A8\u5408\u5E76\u3002";
  }
  if (status === 413) {
    return "\u540C\u6B65\u6570\u636E\u592A\u5927\u4E86\uFF0CNAS \u62D2\u7EDD\u63A5\u6536\u3002\u600E\u4E48\u529E\uFF1A\u51CF\u5C11\u5F00\u542F\u300C\u540C\u6B65\u767B\u5F55\u72B6\u6001\u300D\u7684\u8D26\u53F7\u540E\u518D\u8BD5\u3002";
  }
  if (status === 429) {
    return "\u540C\u6B65\u592A\u9891\u7E41\uFF0C\u88AB NAS \u6682\u65F6\u9650\u6D41\u3002\u600E\u4E48\u529E\uFF1A\u7B49\u4E00\u5206\u949F\u518D\u8BD5\uFF0C\u81EA\u52A8\u540C\u6B65\u4E5F\u4F1A\u81EA\u5DF1\u91CD\u8BD5\u3002";
  }
  if (status >= 500) {
    return `NAS \u540C\u6B65\u670D\u52A1\u51FA\u9519\u4E86\uFF08HTTP ${status}\uFF09\u3002\u600E\u4E48\u529E\uFF1A\u5728\u98DE\u725B\u91CC\u91CD\u542F AI Pro \u540C\u6B65\u5E94\u7528\u540E\u518D\u8BD5\uFF1B\u81EA\u52A8\u540C\u6B65\u4F1A\u81EA\u5DF1\u91CD\u8BD5\u3002`;
  }
  if (status > 0) {
    return `NAS \u8FD4\u56DE\u4E86\u610F\u5916\u7684\u7ED3\u679C\uFF08HTTP ${status}\uFF09\u3002\u600E\u4E48\u529E\uFF1A\u6838\u5BF9\u5730\u5740\u548C\u4EE4\u724C\uFF0C\u786E\u8BA4\u98DE\u725B\u91CC AI Pro \u540C\u6B65\u5E94\u7528\u662F\u6700\u65B0\u7248\u4E14\u6B63\u5728\u8FD0\u884C\u3002`;
  }
  if (/abort|timeout|timed out/i.test(raw)) {
    return "\u8FDE\u63A5 NAS \u8D85\u65F6\u3002\u600E\u4E48\u529E\uFF1A\u786E\u8BA4 NAS \u5F00\u673A\u3001AI Pro \u540C\u6B65\u5E94\u7528\u5728\u8FD0\u884C\uFF0C\u624B\u673A/\u7535\u8111\u4E0E NAS \u5728\u540C\u4E00\u7F51\u7EDC\uFF08\u5916\u7F51\u9700\u5148\u8FDE VPN \u6216 FN Connect\uFF09\uFF0C\u518D\u8BD5\u4E00\u6B21\u3002";
  }
  if (/decrypt|解密|password/i.test(raw)) {
    return "\u540C\u6B65\u5BC6\u7801\u4E0D\u6B63\u786E\uFF0C\u89E3\u4E0D\u5F00 NAS \u4E0A\u7684\u540C\u6B65\u6587\u4EF6\u3002\u600E\u4E48\u529E\uFF1A\u4E09\u7AEF\u5FC5\u987B\u586B\u540C\u4E00\u4E2A\u540C\u6B65\u5BC6\u7801\uFF1B\u5982\u679C\u5FD8\u4E86\uFF0C\u53EA\u80FD\u4E09\u7AEF\u4E00\u8D77\u6539\u6210\u4E00\u4E2A\u65B0\u5BC6\u7801\uFF0C\u5E76\u5728\u4E00\u53F0\u8BBE\u5907\u7684\u9AD8\u7EA7\u8BBE\u7F6E\u91CC\u624B\u52A8\u4E0A\u4F20\u8986\u76D6\u3002";
  }
  if (/http\(s\)|地址/i.test(raw)) {
    return "NAS \u5730\u5740\u683C\u5F0F\u4E0D\u5BF9\u3002\u600E\u4E48\u529E\uFF1A\u586B\u72B6\u6001\u9875\u4E0A\u590D\u5236\u7684\u5730\u5740\uFF0C\u5F62\u5982 http://192.168.1.10:18787\u3002";
  }
  return "\u8FDE\u4E0D\u4E0A NAS\u3002\u600E\u4E48\u529E\uFF1A\u786E\u8BA4\u5730\u5740\u6CA1\u586B\u9519\u3001NAS \u5F00\u673A\u4E14 AI Pro \u540C\u6B65\u5E94\u7528\u5728\u8FD0\u884C\uFF0C\u672C\u673A\u4E0E NAS \u5728\u540C\u4E00\u7F51\u7EDC\uFF08\u5916\u7F51\u9700\u5148\u8FDE VPN \u6216 FN Connect\uFF09\uFF0C\u518D\u8BD5\u4E00\u6B21\u3002";
}

// src/lib/googleBlock.ts
function isGoogleAccountsHost(hostname) {
  return /^accounts\.google\.[a-z.]+$/i.test(hostname.trim());
}
function isGoogleBlockUrl(url) {
  if (!url) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!isGoogleAccountsHost(u.hostname)) return false;
  const hay = `${u.pathname}${u.search}${u.hash}`.toLowerCase();
  return hay.includes("disallowed_useragent") || hay.includes("disallowed-useragent") || /\/(signin|v3\/signin)\/rejected\b/.test(u.pathname.toLowerCase());
}
var BLOCK_TEXT_PATTERNS = [
  /此浏览器或应用可能不安全/,
  /浏览器或应用可能不安全/,
  /this browser or app may not be secure/i,
  /browser or app may not be secure/i,
  /disallowed_useragent/i,
  // Google's heading on the same page (paired with the body text above
  // in practice; kept specific so a normal sign-in page never matches).
  /无法登录[。．.]?\s*此浏览器/,
  /couldn'?t sign you in/i
];
function isGoogleBlockText(text) {
  if (!text) return false;
  const t = text.slice(0, 8e3);
  return BLOCK_TEXT_PATTERNS.some((re) => re.test(t));
}
function detectGoogleBlock(url, pageText) {
  if (isGoogleBlockUrl(url)) return true;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return isGoogleAccountsHost(host) && isGoogleBlockText(pageText ?? "");
}
var GOOGLE_BLOCK_PROBE_SCRIPT = `(() => {
  try {
    const body = document.body ? document.body.innerText : '';
    return ((document.title || '') + '\\n' + body).slice(0, 4000);
  } catch (e) { return ''; }
})()`;
var PLATFORM_LOGIN_URL = {
  hark: "https://hark.com/login",
  chatgpt: "https://chatgpt.com/auth/login",
  claude: "https://claude.ai/login",
  grok: "https://grok.com/sign-in",
  poe: "https://poe.com/login",
  perplexity: "https://www.perplexity.ai/login",
  deepseek: "https://chat.deepseek.com/sign_in",
  kimi: "https://kimi.moonshot.cn/login",
  chatglm: "https://chatglm.cn/login",
  hailuo: "https://hailuoai.com/login"
};
function platformLoginUrl(platform, accountUrl) {
  const known = PLATFORM_LOGIN_URL[platform];
  if (known) return known;
  if (platform === "custom" && accountUrl) {
    try {
      const u = new URL(accountUrl);
      if (u.protocol === "https:" && !isGoogleAccountsHost(u.hostname)) {
        return u.origin + "/";
      }
    } catch {
    }
  }
  return PLATFORM_HOME_URL[platform];
}
function preferredInitialUrl(platform, accountUrl, opts) {
  if (platform !== "hark") return accountUrl;
  const home = PLATFORM_HOME_URL.hark;
  const normalized = accountUrl.replace(/\/+$/, "");
  if (normalized === home || normalized === `${home}/login`) {
    return opts.identityComplete ? home : PLATFORM_LOGIN_URL.hark;
  }
  return accountUrl;
}
function isSafeExternalUrl(url) {
  if (typeof url !== "string" || url.length === 0 || url.length > 2048) {
    return false;
  }
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  if (!u.hostname.includes(".")) return false;
  return true;
}

// electron/store.ts
var import_electron4 = require("electron");
var import_node_crypto4 = __toESM(require("node:crypto"));
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));

// src/lib/parsers.ts
var EXTRA_COOKIE_DOMAINS = {
  // Muse login flows also set Meta-domain cookies.
  muse: [".meta.com"],
  metaai: [".meta.com", ".facebook.com"],
  gemini: [".google.com"],
  copilot: [".microsoft.com", ".live.com"],
  wenxin: [".baidu.com"],
  yuanbao: [".tencent.com", ".qq.com"],
  doubao: [".bytedance.com"]
};
function platformCookieDomains(platform, registryDomain, accountUrl) {
  const domains = /* @__PURE__ */ new Set();
  const add = (d) => {
    const clean = d.trim().toLowerCase();
    if (clean) domains.add(clean.startsWith(".") ? clean : `.${clean}`);
  };
  if (registryDomain) add(registryDomain);
  for (const d of EXTRA_COOKIE_DOMAINS[platform] ?? []) add(d);
  try {
    add(new URL(accountUrl).hostname);
  } catch {
  }
  return [...domains];
}
function cookieDomainAllowed(cookieDomain, allowed) {
  if (allowed.length === 0) return true;
  const host = cookieDomain.trim().toLowerCase().replace(/^\./, "");
  if (!host) return true;
  return allowed.some((a) => {
    const base = a.replace(/^\./, "");
    return host === base || host.endsWith(`.${base}`);
  });
}
function normalizeCookie(raw, fallbackDomain) {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return null;
  const value = typeof raw.value === "string" ? raw.value : String(raw.value ?? "");
  const domain = typeof raw.domain === "string" && raw.domain.trim() ? raw.domain.trim().toLowerCase() : fallbackDomain;
  const expNum = typeof raw.expirationDate === "number" ? raw.expirationDate : typeof raw.expirationDate === "string" ? Number(raw.expirationDate) : NaN;
  const session3 = raw.session === true;
  const exp = !session3 && Number.isFinite(expNum) && expNum > 0 ? Math.floor(expNum) : void 0;
  const sameSiteRaw = typeof raw.sameSite === "string" ? raw.sameSite.toLowerCase() : "";
  const sameSite = sameSiteRaw === "lax" || sameSiteRaw === "strict" || sameSiteRaw === "no_restriction" ? sameSiteRaw : sameSiteRaw === "none" ? "no_restriction" : void 0;
  return {
    name,
    value,
    domain,
    path: typeof raw.path === "string" && raw.path ? raw.path : "/",
    secure: Boolean(raw.secure),
    httpOnly: Boolean(raw.httpOnly),
    expirationDate: exp,
    ...sameSite ? { sameSite } : {},
    ...typeof raw.hostOnly === "boolean" ? { hostOnly: raw.hostOnly } : {},
    ...session3 ? { session: true } : {}
  };
}
function parseCookies(text, allowedDomains, fallbackHost) {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return { cookies: [], skipped: 0, format: "empty" };
  const fallbackDomain = fallbackHost?.trim().toLowerCase() || allowedDomains[0] || "";
  const finish = (list, format) => {
    const cookies = [];
    let skipped = 0;
    for (const c of list) {
      if (!c) continue;
      if (!cookieDomainAllowed(c.domain, allowedDomains)) {
        skipped += 1;
        continue;
      }
      cookies.push(c);
    }
    return { cookies, skipped, format };
  };
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const wrapped = parsed;
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(wrapped.cookies) ? wrapped.cookies : Array.isArray(wrapped.data) ? wrapped.data : null;
      if (arr) {
        return finish(
          arr.map(
            (item) => item && typeof item === "object" ? normalizeCookie(item, fallbackDomain) : null
          ),
          "json"
        );
      }
    } catch {
    }
  }
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
  const netscapeLines = lines.filter(
    (l) => l.split("	").length >= 7 && !l.startsWith("# ") && l !== "# Netscape HTTP Cookie File"
  );
  if (netscapeLines.length > 0 && netscapeLines.length >= lines.filter((l) => !l.startsWith("#")).length) {
    return finish(
      netscapeLines.map((line) => {
        let httpOnly = false;
        let body = line;
        if (body.startsWith("#HttpOnly_")) {
          httpOnly = true;
          body = body.slice("#HttpOnly_".length);
        }
        const parts = body.split("	");
        if (parts.length < 7) return null;
        const [domain, , path7, secure, expiry, name, ...rest] = parts;
        const expNum = Number(expiry);
        return normalizeCookie(
          {
            name,
            value: rest.join("	"),
            domain,
            path: path7,
            secure: /^true$/i.test(secure),
            httpOnly,
            expirationDate: expNum > 0 ? expNum : void 0
          },
          fallbackDomain
        );
      }),
      "netscape"
    );
  }
  const headerLines = lines.map((l) => l.replace(/^cookie:\s*/i, "")).filter((l) => l.includes("="));
  const headerText = headerLines.join("; ");
  const pairs = headerText.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
    const eq = part.indexOf("=");
    if (eq <= 0) return null;
    return normalizeCookie(
      { name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() },
      fallbackDomain
    );
  });
  return finish(pairs, "header");
}
var SUPPORTED_PROXY_SCHEMES = /* @__PURE__ */ new Set(["http", "https", "socks5", "socks", "socks4"]);
var UNSUPPORTED_PROXY_SCHEMES = /* @__PURE__ */ new Set([
  "vmess",
  "vless",
  "trojan",
  "ss",
  "ssr",
  "hysteria",
  "hysteria2",
  "hy2",
  "tuic",
  "wireguard",
  "wg",
  "snell",
  "anytls"
]);
function proxyUrl(scheme, host, port, user, pass) {
  const portNum = Number(port);
  if (!host || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  const auth = user ? `${encodeURIComponent(user)}${pass ? `:${encodeURIComponent(pass)}` : ""}@` : "";
  const normalizedScheme = scheme === "socks" ? "socks5" : scheme;
  return `${normalizedScheme}://${auth}${host}:${portNum}`;
}
function parseProxyLine(line) {
  const text = line.trim().replace(/^-\s*/, "");
  if (!text || text.startsWith("#")) return {};
  const schemeMatch = text.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (UNSUPPORTED_PROXY_SCHEMES.has(scheme)) return { unsupported: true };
    if (!SUPPORTED_PROXY_SCHEMES.has(scheme)) return {};
    try {
      const u = new URL(text.split(/\s+/)[0]);
      const url = proxyUrl(
        scheme,
        u.hostname,
        u.port || (scheme === "https" ? "443" : "80"),
        u.username ? decodeURIComponent(u.username) : void 0,
        u.password ? decodeURIComponent(u.password) : void 0
      );
      if (!url) return {};
      const label = decodeURIComponent(u.hash.replace(/^#/, "")) || `${u.hostname}:${u.port}`;
      return { proxy: { url, label } };
    } catch {
      return {};
    }
  }
  const four = text.match(/^([^\s:@]+):(\d{1,5}):([^\s:@]+):([^\s@]+)$/);
  if (four) {
    const url = proxyUrl("http", four[1], four[2], four[3], four[4]);
    return url ? { proxy: { url, label: `${four[1]}:${four[2]}` } } : {};
  }
  const at = text.match(/^([^\s:@]+):([^\s@]+)@([^\s:@]+):(\d{1,5})$/);
  if (at) {
    const url = proxyUrl("http", at[3], at[4], at[1], at[2]);
    return url ? { proxy: { url, label: `${at[3]}:${at[4]}` } } : {};
  }
  const two = text.match(/^([^\s:@]+):(\d{1,5})$/);
  if (two) {
    const url = proxyUrl("http", two[1], two[2]);
    return url ? { proxy: { url, label: text } } : {};
  }
  return {};
}
function parseClashYaml(text) {
  if (!/^\s*proxies\s*:/m.test(text)) return null;
  const result = { proxies: [], unsupported: 0, invalid: 0 };
  const items = [];
  const lines = text.split(/\r?\n/);
  let inProxies = false;
  let current = null;
  for (const line of lines) {
    if (/^\s*proxies\s*:/.test(line)) {
      inProxies = true;
      continue;
    }
    if (inProxies && /^\S/.test(line) && line.trim()) break;
    if (!inProxies) continue;
    const itemStart = line.match(/^\s*-\s+(.*)$/);
    if (itemStart) {
      if (current && (current.type || current.server)) items.push(current);
      current = {};
      const rest = itemStart[1];
      if (rest.startsWith("{")) {
        for (const pair of rest.replace(/^\{|\}\s*$/g, "").split(",")) {
          const idx = pair.indexOf(":");
          if (idx > 0) {
            current[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
          }
        }
      } else {
        const kv2 = rest.match(/^([\w-]+)\s*:\s*(.+)$/);
        if (kv2) current[kv2[1]] = kv2[2].trim().replace(/^['"]|['"]$/g, "");
      }
      continue;
    }
    const kv = line.match(/^\s+([\w-]+)\s*:\s*(.+)$/);
    if (kv && current) current[kv[1]] = kv[2].trim().replace(/^['"]|['"]$/g, "");
  }
  if (current && (current.type || current.server)) items.push(current);
  for (const item of items) {
    const type = (item.type ?? "").toLowerCase();
    if (UNSUPPORTED_PROXY_SCHEMES.has(type) || type && !SUPPORTED_PROXY_SCHEMES.has(type)) {
      result.unsupported += 1;
      continue;
    }
    const url = proxyUrl(
      type || "http",
      item.server ?? "",
      item.port ?? "",
      item.username || void 0,
      item.password || void 0
    );
    if (url) result.proxies.push({ url, label: item.name || `${item.server}:${item.port}` });
    else result.invalid += 1;
  }
  return result;
}
function parseProxyList(text) {
  const raw = (text ?? "").trim();
  if (!raw) return { proxies: [], unsupported: 0, invalid: 0 };
  const clash = parseClashYaml(raw);
  if (clash) return clash;
  const collect = (body) => {
    const result = { proxies: [], unsupported: 0, invalid: 0 };
    const seen = /* @__PURE__ */ new Set();
    for (const line of body.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const { proxy, unsupported } = parseProxyLine(line);
      if (unsupported) result.unsupported += 1;
      else if (proxy) {
        if (!seen.has(proxy.url)) {
          seen.add(proxy.url);
          result.proxies.push(proxy);
        }
      } else result.invalid += 1;
    }
    return result;
  };
  const direct = collect(raw);
  if (direct.proxies.length > 0 || direct.unsupported > 0) return direct;
  const compact2 = raw.replace(/\s+/g, "");
  if (/^[A-Za-z0-9+/=_-]+$/.test(compact2) && compact2.length >= 16) {
    try {
      const decoded = typeof Buffer !== "undefined" ? Buffer.from(compact2, "base64").toString("utf-8") : atob(compact2.replace(/-/g, "+").replace(/_/g, "/"));
      if (decoded.includes("://")) return collect(decoded);
    } catch {
    }
  }
  return direct;
}
function checkPersistedConfig(raw) {
  if (!raw.trim()) return { ok: false, reason: "empty" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "invalid-json" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "not-an-object" };
  }
  const obj = parsed;
  if (obj.accounts !== void 0 && !Array.isArray(obj.accounts)) {
    return { ok: false, reason: "accounts-not-array" };
  }
  if (obj.settings !== void 0 && (typeof obj.settings !== "object" || obj.settings === null)) {
    return { ok: false, reason: "settings-not-object" };
  }
  return { ok: true, parsed: obj };
}

// src/lib/keepAlive.ts
function normalizeKeepAliveLevel(raw) {
  return raw === "off" || raw === "strong" ? raw : "standard";
}
function shouldThrottleBackground(level, isVisible) {
  return level === "off" && !isVisible;
}
function needsPowerSaveBlocker(level) {
  return level === "strong";
}
function shouldAutoHibernate(level, autoHibernateMinutes) {
  if (level === "strong") return false;
  return Number.isFinite(autoHibernateMinutes) && autoHibernateMinutes > 0;
}
var EMPTY_SESSION = {
  openAccountIds: [],
  tabs: {},
  savedAt: 0
};
var MAX_TABS_PER_ACCOUNT = 6;
function cleanUrl(raw) {
  if (typeof raw !== "string") return null;
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url) || url.length > 2048) return null;
  return url;
}
function sanitizeSession(raw, validAccountIds) {
  if (!raw || typeof raw !== "object") return { ...EMPTY_SESSION, tabs: {} };
  const input = raw;
  const tabs = {};
  if (input.tabs && typeof input.tabs === "object") {
    for (const [id, entry] of Object.entries(input.tabs)) {
      if (!validAccountIds.has(id) || !entry || typeof entry !== "object") {
        continue;
      }
      const urls = (Array.isArray(entry.urls) ? entry.urls : []).map(cleanUrl).filter((u) => u !== null).slice(0, MAX_TABS_PER_ACCOUNT);
      if (urls.length === 0) continue;
      const activeIndex = Math.min(
        urls.length - 1,
        Math.max(0, Math.floor(Number(entry.activeIndex) || 0))
      );
      tabs[id] = { urls, activeIndex };
    }
  }
  const openAccountIds = (Array.isArray(input.openAccountIds) ? input.openAccountIds : []).filter(
    (id, idx, arr) => typeof id === "string" && validAccountIds.has(id) && arr.indexOf(id) === idx
  );
  return {
    openAccountIds,
    tabs,
    savedAt: typeof input.savedAt === "number" ? input.savedAt : 0
  };
}

// electron/store.ts
var DEFAULT_SETTINGS = {
  theme: "light",
  sidebarCollapsed: false,
  defaultUrl: "https://muse.ai",
  globalProxyUrl: "",
  autoHibernateMinutes: 30,
  minimizeToTray: true,
  keepAliveLevel: "standard",
  minimizeButtonToTray: false,
  restoreSession: true,
  globalShortcut: "Alt+Shift+M",
  muteNotifications: false,
  autoApprove: false,
  autoCheckUpdates: true,
  enableMica: true,
  pinHash: "",
  autoLockMinutes: 0,
  preloadAccounts: true,
  dynamicAccent: true,
  maxActiveAccounts: 6,
  onlyKeepCurrentAlive: false,
  uiFontScale: 1,
  minimalCache: true,
  hideDiscoverTheater: false,
  hideDiscoverSkills: false,
  webdavUrl: "",
  // No preset sync endpoint: a public build must never default to
  // anyone's personal NAS. Users fill in their own address once;
  // existing installs keep their saved value (merged over defaults).
  webdavHost: "",
  webdavPort: 5005,
  webdavHttps: false,
  webdavPath: "/",
  webdavUser: "",
  webdavPassword: "",
  webdavPasswordEnc: "",
  syncPasswordEnc: "",
  // Simple-form defaults: NAS service + auto-sync on (no-op until a
  // sync password is saved). WebDAV stays an advanced alternative.
  webdavAutoSync: true,
  syncMode: "nas-service",
  nasServiceUrl: "",
  nasTokenEnc: "",
  lastSyncAt: 0,
  lastSyncError: "",
  syncLoginStateEnabled: true,
  lastSyncNotice: ""
};
var DEFAULT_SPLIT = {
  enabled: false,
  primaryId: null,
  secondaryId: null,
  focusedPane: "primary",
  ratio: 0.5
};
function createStarterAccounts() {
  const now = Date.now();
  return [
    {
      id: import_node_crypto4.default.randomUUID(),
      platform: "muse",
      name: "Muse 1",
      url: "https://muse.ai",
      color: "sage",
      avatarText: "1",
      note: "",
      pinned: true,
      proxyUrl: "",
      zoomFactor: 1,
      muted: false,
      createdAt: now
    },
    {
      id: import_node_crypto4.default.randomUUID(),
      platform: "muse",
      name: "Muse 2",
      url: "https://muse.ai",
      color: "amber",
      avatarText: "2",
      note: "",
      pinned: false,
      proxyUrl: "",
      zoomFactor: 1,
      muted: false,
      createdAt: now + 1
    }
  ];
}
var ConfigStore = class {
  filePath;
  data;
  // Persist coalescing: mutations (window resize/move, session flush,
  // quota/session stamps, split-ratio drags) used to JSON.stringify +
  // writeFileSync the WHOLE config (avatar data URLs included) on the
  // Electron main thread per event — a visible freeze while dragging.
  // Now bursts collapse into one async write 200ms after the last
  // mutation; flushPersist() forces a sync write before quit/backup.
  persistTimer = null;
  persistDirty = false;
  persistGen = 0;
  constructor() {
    this.filePath = import_node_path2.default.join(import_electron4.app.getPath("userData"), "musedesk-config.json");
    this.data = this.load();
  }
  load() {
    try {
      if (import_node_fs2.default.existsSync(this.filePath)) {
        const raw = import_node_fs2.default.readFileSync(this.filePath, "utf-8");
        const check = checkPersistedConfig(raw);
        if (!check.ok) throw new Error(`config corrupt: ${check.reason}`);
        const parsed = check.parsed;
        const accounts = dedupeById(
          (Array.isArray(parsed.accounts) ? parsed.accounts : []).filter((a) => a && typeof a.id === "string" && a.id).map((a) => ({
            ...a,
            platform: accountPlatform(a),
            // A corrupt/hand-edited config must not crash the
            // renderer (unknown accent) or load a non-web URL.
            color: sanitizeColor(a.color),
            url: sanitizeAccountUrl(a.url, DEFAULT_SETTINGS.defaultUrl),
            zoomFactor: clampZoom(a.zoomFactor),
            name: capString(a.name, IMPORT_CAPS.name) || "\u672A\u547D\u540D\u8D26\u53F7"
          })),
          IMPORT_CAPS.accounts
        );
        const settings = {
          ...DEFAULT_SETTINGS,
          ...parsed.settings ?? {},
          theme: ["light", "dark", "system"].includes(
            parsed.settings?.theme
          ) ? parsed.settings.theme : DEFAULT_SETTINGS.theme,
          uiFontScale: Number.isFinite(parsed.settings?.uiFontScale) ? Math.min(1.5, Math.max(0.8, parsed.settings.uiFontScale)) : DEFAULT_SETTINGS.uiFontScale,
          maxActiveAccounts: Number.isFinite(parsed.settings?.maxActiveAccounts) ? Math.min(50, Math.max(1, Math.round(parsed.settings.maxActiveAccounts))) : DEFAULT_SETTINGS.maxActiveAccounts,
          defaultUrl: sanitizeAccountUrl(
            parsed.settings?.defaultUrl,
            DEFAULT_SETTINGS.defaultUrl
          ),
          keepAliveLevel: normalizeKeepAliveLevel(
            parsed.settings?.keepAliveLevel
          )
        };
        const syncNeverConfigured = !settings.syncPasswordEnc && !settings.nasTokenEnc && !settings.webdavUser && !settings.webdavPasswordEnc && !settings.webdavPassword && !(settings.lastSyncAt ?? 0);
        if (syncNeverConfigured) {
          settings.syncMode = "nas-service";
          settings.webdavAutoSync = true;
        }
        const extensions = Array.isArray(parsed.extensions) ? parsed.extensions : [];
        const notes = Array.isArray(parsed.notes) ? parsed.notes : [];
        const prompts = Array.isArray(parsed.prompts) ? parsed.prompts.filter(
          (x) => x && typeof x.id === "string" && typeof x.title === "string" && typeof x.body === "string"
        ) : [];
        const split = { ...DEFAULT_SPLIT, ...parsed.split ?? {} };
        const windowBounds = {
          width: 1320,
          height: 840,
          ...parsed.windowBounds ?? {}
        };
        const activeAccountId = parsed.activeAccountId && accounts.some((a) => a.id === parsed.activeAccountId) ? parsed.activeAccountId : accounts[0]?.id ?? null;
        return {
          version: 1,
          accounts,
          settings,
          session: sanitizeSession(
            parsed.session,
            new Set(accounts.map((a) => a.id))
          ),
          extensions,
          notes,
          prompts,
          dataUpdatedAt: typeof parsed.dataUpdatedAt === "number" ? parsed.dataUpdatedAt : 0,
          sessionMeta: parsed.sessionMeta && typeof parsed.sessionMeta === "object" ? parsed.sessionMeta : {},
          activeAccountId,
          split,
          windowBounds
        };
      }
    } catch {
      try {
        if (import_node_fs2.default.existsSync(this.filePath)) {
          import_node_fs2.default.renameSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}`);
        }
      } catch {
      }
    }
    const starter = createStarterAccounts();
    const initial = {
      version: 1,
      accounts: starter,
      settings: { ...DEFAULT_SETTINGS },
      extensions: [],
      notes: [],
      prompts: [],
      dataUpdatedAt: Date.now(),
      activeAccountId: starter[0].id,
      split: { ...DEFAULT_SPLIT, primaryId: starter[0].id, secondaryId: starter[1].id },
      windowBounds: { width: 1320, height: 840 },
      session: { openAccountIds: [], tabs: {}, savedAt: 0 }
    };
    this.persist(initial);
    return initial;
  }
  /** Mark syncable data changed (drives WebDAV conflict/auto-sync). */
  touchData() {
    this.data.dataUpdatedAt = Date.now();
  }
  writeConfigSync(target) {
    const dir = import_node_path2.default.dirname(this.filePath);
    import_node_fs2.default.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    import_node_fs2.default.writeFileSync(tmpPath, JSON.stringify(target, null, 2), "utf-8");
    import_node_fs2.default.renameSync(tmpPath, this.filePath);
  }
  persist(target = this.data) {
    if (target !== this.data) {
      try {
        this.writeConfigSync(target);
      } catch (err) {
        console.error("Failed to persist MuseDesk config:", err);
      }
      return;
    }
    this.persistDirty = true;
    this.persistGen += 1;
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.writeConfigAsync();
    }, 200);
    this.persistTimer.unref?.();
  }
  async writeConfigAsync() {
    if (!this.persistDirty) return;
    const gen = this.persistGen;
    const snapshot = JSON.stringify(this.data, null, 2);
    this.persistDirty = false;
    const tmpPath = `${this.filePath}.tmp-${gen}`;
    try {
      await import_node_fs2.default.promises.mkdir(import_node_path2.default.dirname(this.filePath), { recursive: true });
      await import_node_fs2.default.promises.writeFile(tmpPath, snapshot, "utf-8");
      if (gen !== this.persistGen) {
        await import_node_fs2.default.promises.unlink(tmpPath).catch(() => void 0);
        if (this.persistDirty && !this.persistTimer) this.persist();
        return;
      }
      import_node_fs2.default.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error("Failed to persist MuseDesk config:", err);
      this.persistDirty = true;
    }
  }
  /** Force any debounced config write to disk now (quit / backup). */
  flushPersist() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this.persistDirty) return;
    this.persistGen += 1;
    this.persistDirty = false;
    try {
      this.writeConfigSync(this.data);
    } catch (err) {
      console.error("Failed to persist MuseDesk config:", err);
    }
  }
  getAll() {
    return this.data;
  }
  getAccounts() {
    return this.data.accounts;
  }
  getAccount(id) {
    return this.data.accounts.find((a) => a.id === id);
  }
  createAccount(draft) {
    this.touchData();
    const account = {
      ...draft,
      platform: accountPlatform(draft),
      id: import_node_crypto4.default.randomUUID(),
      createdAt: Date.now()
    };
    this.data.accounts = [...this.data.accounts, account];
    this.persist();
    return account;
  }
  updateAccount(id, patch, opts) {
    if (opts?.touch !== false) this.touchData();
    let updated;
    this.data.accounts = this.data.accounts.map((a) => {
      if (a.id !== id) return a;
      updated = { ...a, ...patch, platform: accountPlatform({ ...a, ...patch }), id: a.id, createdAt: a.createdAt };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }
  deleteAccount(id) {
    this.touchData();
    const prevLen = this.data.accounts.length;
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    if (this.data.accounts.length === prevLen) return false;
    if (this.data.activeAccountId === id) {
      this.data.activeAccountId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.primaryId === id) {
      this.data.split.primaryId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.secondaryId === id) {
      this.data.split.secondaryId = this.data.accounts.find((a) => a.id !== this.data.split.primaryId)?.id ?? null;
      if (!this.data.split.secondaryId) {
        this.data.split.enabled = false;
      }
    }
    this.data.extensions = (this.data.extensions ?? []).map((ext) => ({
      ...ext,
      installedAccountIds: ext.installedAccountIds.filter((aid) => aid !== id)
    }));
    if (this.data.sessionMeta) delete this.data.sessionMeta[id];
    if (this.data.session) {
      this.data.session.openAccountIds = this.data.session.openAccountIds.filter((aid) => aid !== id);
      delete this.data.session.tabs[id];
    }
    this.persist();
    return true;
  }
  reorderAccounts(orderedIds) {
    this.touchData();
    const map = new Map(this.data.accounts.map((a) => [a.id, a]));
    const reordered = [];
    for (const id of orderedIds) {
      const item = map.get(id);
      if (item) {
        reordered.push(item);
        map.delete(id);
      }
    }
    for (const remaining of map.values()) {
      reordered.push(remaining);
    }
    this.data.accounts = reordered;
    this.persist();
  }
  setActiveAccountId(id) {
    this.data.activeAccountId = id;
    this.persist();
  }
  getSettings() {
    return this.data.settings;
  }
  updateSettings(patch) {
    const bookkeepingOnly = Object.keys(patch).every(
      (k) => [
        "lastSyncAt",
        "lastSyncError",
        "lastSyncNotice",
        "webdavPasswordEnc",
        "syncPasswordEnc",
        "nasTokenEnc",
        "webdavPassword",
        "hasWebdavPassword",
        "hasSyncPassword"
      ].includes(k)
    );
    if (!bookkeepingOnly) this.touchData();
    const { hasWebdavPassword: _h1, hasSyncPassword: _h2, hasNasToken: _h3, ...clean } = patch;
    this.data.settings = { ...this.data.settings, ...clean };
    this.persist();
    return this.data.settings;
  }
  getSplit() {
    return this.data.split;
  }
  updateSplit(patch) {
    const nextRatio = typeof patch.ratio === "number" ? Math.min(0.75, Math.max(0.25, patch.ratio)) : this.data.split.ratio;
    this.data.split = { ...this.data.split, ...patch, ratio: nextRatio };
    this.persist();
    return this.data.split;
  }
  getWindowBounds() {
    return this.data.windowBounds;
  }
  setWindowBounds(bounds) {
    this.data.windowBounds = bounds;
    this.persist();
  }
  getSession() {
    return this.data.session ?? { openAccountIds: [], tabs: {}, savedAt: 0 };
  }
  /** Session is local bookkeeping: no touchData (never triggers sync). */
  setSession(session3) {
    this.data.session = sanitizeSession(
      session3,
      new Set(this.data.accounts.map((a) => a.id))
    );
    this.persist();
  }
  exportConfig() {
    const {
      webdavPassword: _s1,
      webdavPasswordEnc: _s2,
      syncPasswordEnc: _s3,
      nasTokenEnc: _s6,
      hasWebdavPassword: _s4,
      hasSyncPassword: _s5,
      hasNasToken: _s7,
      // Never export the PIN hash: plaintext export/auto-backup would
      // let anyone brute-force a short PIN offline. Import strips it
      // too, so round-trips are unaffected.
      pinHash: _s8,
      ...safeSettings
    } = this.data.settings;
    return JSON.stringify(
      {
        version: 1,
        accounts: this.data.accounts,
        settings: safeSettings,
        extensions: this.data.extensions ?? [],
        notes: this.data.notes ?? [],
        prompts: this.data.prompts ?? []
      },
      null,
      2
    );
  }
  getNotes() {
    return this.data.notes ?? [];
  }
  addNote(draft) {
    this.touchData();
    const now = Date.now();
    const note = {
      title: draft.title ?? "",
      body: draft.body ?? "",
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      pinned: Boolean(draft.pinned),
      id: import_node_crypto4.default.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    this.data.notes = [note, ...this.data.notes ?? []];
    this.persist();
    return note;
  }
  updateNote(id, patch) {
    this.touchData();
    let updated;
    this.data.notes = (this.data.notes ?? []).map((n) => {
      if (n.id !== id) return n;
      updated = { ...n, ...patch, id: n.id, createdAt: n.createdAt, updatedAt: Date.now() };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }
  deleteNote(id) {
    this.touchData();
    const prev = this.data.notes?.length ?? 0;
    this.data.notes = (this.data.notes ?? []).filter((n) => n.id !== id);
    if (this.data.notes.length === prev) return false;
    this.persist();
    return true;
  }
  getExtensions() {
    return this.data.extensions ?? [];
  }
  getExtension(id) {
    return (this.data.extensions ?? []).find((e) => e.id === id);
  }
  addExtension(draft) {
    const now = Date.now();
    const ext = {
      ...draft,
      id: import_node_crypto4.default.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    this.data.extensions = [...this.data.extensions ?? [], ext];
    this.persist();
    return ext;
  }
  updateExtension(id, patch) {
    let updated;
    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      if (ext.id !== id) return ext;
      updated = {
        ...ext,
        ...patch,
        id: ext.id,
        createdAt: ext.createdAt,
        updatedAt: Date.now()
      };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }
  deleteExtension(id) {
    const prev = this.data.extensions?.length ?? 0;
    this.data.extensions = (this.data.extensions ?? []).filter((e) => e.id !== id);
    if (this.data.extensions.length === prev) return false;
    this.persist();
    return true;
  }
  upsertExtensionsFromAudit(accountId, items) {
    if (items.length === 0) return 0;
    const current = [...this.data.extensions ?? []];
    const now = Date.now();
    let count = 0;
    for (const draft of items) {
      const idx = current.findIndex(
        (e) => e.kind === draft.kind && e.name.trim().toLowerCase() === draft.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        const existing = current[idx];
        const mergedIds = Array.from(
          /* @__PURE__ */ new Set([...existing.installedAccountIds, accountId])
        );
        current[idx] = {
          ...existing,
          description: draft.description || existing.description,
          mcpUrl: draft.mcpUrl || existing.mcpUrl,
          mcpTransport: draft.mcpTransport || existing.mcpTransport,
          mcpAuth: draft.mcpAuth || existing.mcpAuth,
          mcpCommand: draft.mcpCommand || existing.mcpCommand,
          skillContent: draft.skillContent || existing.skillContent,
          installedAccountIds: mergedIds,
          updatedAt: now
        };
      } else {
        current.push({
          ...draft,
          id: import_node_crypto4.default.randomUUID(),
          installedAccountIds: [accountId],
          sourceAccountId: accountId,
          createdAt: now,
          updatedAt: now
        });
      }
      count += 1;
    }
    this.data.extensions = current;
    this.persist();
    return count;
  }
  getPrompts() {
    return this.data.prompts ?? [];
  }
  savePrompts(prompts) {
    this.data.prompts = prompts.filter(
      (x) => x && typeof x.id === "string" && typeof x.title === "string" && typeof x.body === "string"
    );
    this.touchData();
    this.persist();
  }
  getDataUpdatedAt() {
    return this.data.dataUpdatedAt ?? 0;
  }
  /** Merge a decrypted WebDAV sync payload by id (never deletes local). */
  applySyncPayload(payload) {
    const colors = ["sage", "sky", "iris", "amber", "rose", "plum", "coral", "slate"];
    const merged = mergeSyncPayload(
      { accounts: this.data.accounts, prompts: this.getPrompts(), notes: this.getNotes() },
      payload,
      (sync) => ({
        id: sync.id,
        platform: accountPlatform({ platform: sync.platform, url: sync.url }),
        name: sync.name,
        url: sync.url,
        color: colors[(this.data.accounts.length + Math.floor(Math.random() * colors.length)) % colors.length],
        avatarText: sync.name.slice(0, 1).toUpperCase() || "?",
        avatarUrl: sync.avatarUrl,
        quotaLabel: sync.quotaLabel,
        quotaCheckedAt: sync.quotaCheckedAt,
        quotaUnknownReason: sync.quotaUnknownReason,
        note: sync.note,
        pinned: sync.pinned,
        proxyUrl: "",
        timezone: sync.timezone,
        zoomFactor: 1,
        muted: false,
        tags: [...sync.tags],
        syncLoginState: Boolean(sync.syncLoginState),
        createdAt: Date.now()
      })
    );
    this.data.accounts = merged.accounts;
    this.data.prompts = merged.prompts;
    this.data.notes = merged.notes;
    if (Object.keys(merged.settingsPatch).length > 0) {
      this.data.settings = { ...this.data.settings, ...merged.settingsPatch };
    }
    if (!this.data.activeAccountId || !merged.accounts.some((a) => a.id === this.data.activeAccountId)) {
      this.data.activeAccountId = merged.accounts[0]?.id ?? null;
    }
    this.touchData();
    this.persist();
    return { added: merged.addedAccounts, updated: merged.updatedAccounts, count: merged.accounts.length };
  }
  getSessionMeta(id) {
    return this.data.sessionMeta?.[id];
  }
  setSessionMeta(id, meta) {
    if (!this.data.sessionMeta) this.data.sessionMeta = {};
    if (meta) this.data.sessionMeta[id] = meta;
    else delete this.data.sessionMeta[id];
    this.persist();
  }
  /**
   * Incremental merge of a mapped 叠号 (.maam) import: deterministic
   * maam-* ids update in place, local accounts/notes/prompts are never
   * deleted, and local custom name/avatar/pinned/tags survive re-import.
   */
  applyMaamImport(mapped) {
    let addedAccounts = 0;
    let updatedAccounts = 0;
    const byId = new Map(this.data.accounts.map((a) => [a.id, a]));
    for (const incoming of mapped.accounts) {
      const existing = byId.get(incoming.id);
      if (!existing) {
        this.data.accounts = [...this.data.accounts, incoming];
        byId.set(incoming.id, incoming);
        addedAccounts += 1;
        continue;
      }
      const merged = {
        ...existing,
        platform: incoming.platform,
        url: incoming.url,
        name: existing.customName ? existing.name : incoming.name,
        avatarText: existing.customName ? existing.avatarText : incoming.avatarText,
        avatarUrl: existing.customAvatar ? existing.avatarUrl : incoming.avatarUrl ?? existing.avatarUrl,
        proxyUrl: incoming.proxyUrl || existing.proxyUrl,
        quotaLabel: incoming.quotaLabel ?? existing.quotaLabel,
        profileNameConfidence: Math.max(
          existing.profileNameConfidence ?? 0,
          incoming.profileNameConfidence ?? 0
        ) || void 0,
        profileAvatarConfidence: Math.max(
          existing.profileAvatarConfidence ?? 0,
          incoming.profileAvatarConfidence ?? 0
        ) || void 0,
        // Re-import also cleans any legacy source-app tag.
        tags: [...new Set([...existing.tags ?? [], ...incoming.tags ?? []].filter((t) => t !== "\u53E0\u53F7\u5BFC\u5165"))].slice(0, 12),
        memo: existing.memo || incoming.memo
      };
      this.data.accounts = this.data.accounts.map((a) => a.id === merged.id ? merged : a);
      byId.set(merged.id, merged);
      updatedAccounts += 1;
    }
    let notesImported = 0;
    const noteIds = new Set((this.data.notes ?? []).map((n) => n.id));
    for (const note of mapped.notes) {
      if (noteIds.has(note.id)) {
        this.data.notes = (this.data.notes ?? []).map((n) => n.id === note.id ? { ...note, pinned: n.pinned } : n);
      } else {
        this.data.notes = [note, ...this.data.notes ?? []];
        noteIds.add(note.id);
      }
      notesImported += 1;
    }
    let promptsImported = 0;
    const promptIds = new Set((this.data.prompts ?? []).map((p) => p.id));
    for (const prompt of mapped.prompts) {
      if (promptIds.has(prompt.id)) {
        this.data.prompts = (this.data.prompts ?? []).map((p) => p.id === prompt.id ? { ...prompt, pinned: p.pinned, useCount: p.useCount } : p);
      } else {
        this.data.prompts = [...this.data.prompts ?? [], prompt];
        promptIds.add(prompt.id);
      }
      promptsImported += 1;
    }
    if (!this.data.activeAccountId || !this.data.accounts.some((a) => a.id === this.data.activeAccountId)) {
      this.data.activeAccountId = this.data.accounts[0]?.id ?? null;
    }
    this.touchData();
    this.persist();
    return { addedAccounts, updatedAccounts, notesImported, promptsImported };
  }
  importConfig(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed.accounts)) {
        return { ok: false, error: "\u914D\u7F6E\u6587\u4EF6\u4E2D\u7F3A\u5C11 accounts \u6570\u7EC4\uFF1A\u82E5\u8FD9\u662F .maam \u5907\u4EFD\uFF0C\u8BF7\u586B\u5165\u539F\u540C\u6B65\u53E3\u4EE4\u540E\u7528\u300C\u5BFC\u5165\u914D\u7F6E / \u5907\u4EFD\u300D\uFF08\u6216\u76F4\u63A5\u7528\u300C\u5BFC\u5165\u914D\u7F6E JSON\u300D\u9009\u8BE5\u6587\u4EF6\uFF0C\u4F1A\u81EA\u52A8\u8BC6\u522B\uFF09\uFF1B\u82E5\u662F AI Pro \u914D\u7F6E\uFF0C\u8BF7\u786E\u8BA4\u6587\u4EF6\u5B8C\u6574\u672A\u635F\u574F" };
      }
      const imported = dedupeById(parsed.accounts.slice(0, IMPORT_CAPS.accounts).map((item, idx) => ({
        id: typeof item.id === "string" && item.id ? item.id : import_node_crypto4.default.randomUUID(),
        platform: accountPlatform({
          platform: item.platform,
          url: typeof item.url === "string" ? item.url : ""
        }),
        name: capString(item.name, IMPORT_CAPS.name) || `Muse ${idx + 1}`,
        url: sanitizeAccountUrl(item.url, DEFAULT_SETTINGS.defaultUrl),
        color: sanitizeColor(item.color),
        avatarText: typeof item.avatarText === "string" && item.avatarText ? item.avatarText.slice(0, 2) : String(idx + 1),
        avatarUrl: typeof item.avatarUrl === "string" ? item.avatarUrl : void 0,
        accentHexLight: typeof item.accentHexLight === "string" ? item.accentHexLight : void 0,
        accentHexDark: typeof item.accentHexDark === "string" ? item.accentHexDark : void 0,
        scheduledTasks: Array.isArray(item.scheduledTasks) ? item.scheduledTasks : void 0,
        customName: Boolean(item.customName),
        customAvatar: Boolean(item.customAvatar),
        profileNameConfidence: typeof item.profileNameConfidence === "number" && Number.isFinite(item.profileNameConfidence) ? Math.max(0, Math.min(100, item.profileNameConfidence)) : void 0,
        profileAvatarConfidence: typeof item.profileAvatarConfidence === "number" && Number.isFinite(item.profileAvatarConfidence) ? Math.max(0, Math.min(100, item.profileAvatarConfidence)) : void 0,
        note: capString(item.note, IMPORT_CAPS.note),
        pinned: Boolean(item.pinned),
        proxyUrl: typeof item.proxyUrl === "string" ? item.proxyUrl : "",
        timezone: typeof item.timezone === "string" && item.timezone.trim() ? item.timezone.trim().slice(0, 64) : void 0,
        zoomFactor: clampZoom(item.zoomFactor),
        muted: Boolean(item.muted),
        tags: Array.isArray(item.tags) ? item.tags.filter((t) => typeof t === "string" && t !== "\u53E0\u53F7\u5BFC\u5165").slice(0, 12) : void 0,
        group: typeof item.group === "string" ? item.group : void 0,
        memo: typeof item.memo === "string" ? item.memo.slice(0, IMPORT_CAPS.memo) : void 0,
        syncLoginState: Boolean(item.syncLoginState),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now() + idx
      })), IMPORT_CAPS.accounts);
      this.data.accounts = imported;
      if (parsed.settings && typeof parsed.settings === "object") {
        const safeImported = stripForbiddenImportedSettings(
          parsed.settings
        );
        this.data.settings = {
          ...this.data.settings,
          ...safeImported,
          theme: ["light", "dark", "system"].includes(
            safeImported.theme
          ) ? safeImported.theme : this.data.settings.theme,
          defaultUrl: sanitizeAccountUrl(
            safeImported.defaultUrl,
            this.data.settings.defaultUrl
          )
        };
      }
      const importedPrompts = parsed.prompts;
      if (Array.isArray(importedPrompts)) {
        this.data.prompts = dedupeById(importedPrompts.filter(
          (x) => Boolean(x) && typeof x === "object" && typeof x.id === "string" && typeof x.title === "string" && typeof x.body === "string"
        ), IMPORT_CAPS.prompts);
      }
      this.touchData();
      if (Array.isArray(parsed.extensions)) {
        this.data.extensions = dedupeById(
          parsed.extensions.filter((e) => e && typeof e.id === "string"),
          IMPORT_CAPS.extensions
        );
      }
      if (Array.isArray(parsed.notes)) {
        this.data.notes = dedupeById(parsed.notes.filter(
          (n) => n && typeof n.title === "string" && typeof n.body === "string"
        ).map((n) => ({
          id: typeof n.id === "string" && n.id ? n.id : import_node_crypto4.default.randomUUID(),
          title: n.title,
          body: n.body,
          tags: Array.isArray(n.tags) ? n.tags.filter((t) => typeof t === "string") : [],
          pinned: Boolean(n.pinned),
          createdAt: typeof n.createdAt === "number" ? n.createdAt : Date.now(),
          updatedAt: typeof n.updatedAt === "number" ? n.updatedAt : Date.now()
        })), IMPORT_CAPS.notes);
      }
      this.data.session = { openAccountIds: [], tabs: {}, savedAt: 0 };
      this.data.activeAccountId = imported[0]?.id ?? null;
      this.data.split = {
        ...DEFAULT_SPLIT,
        primaryId: imported[0]?.id ?? null,
        secondaryId: imported[1]?.id ?? null
      };
      this.persist();
      return { ok: true, count: imported.length };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "JSON \u89E3\u6790\u5931\u8D25"
      };
    }
  }
};

// electron/maamImport.ts
var import_node_crypto5 = __toESM(require("node:crypto"));
var MAAM_MAGIC = "MAAM_SYNC";
var MAX_TEXT_BYTES = 16 * 1024 * 1024;
var MAX_ACCOUNTS = 500;
var MAX_COOKIES_PER_ACCOUNT = 400;
var MAX_NOTES = 1e3;
var MAX_PROMPTS = 500;
var MAX_GROUPS = 200;
var MAX_MESSAGES_PER_GROUP = 200;
function asObj(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function asArr(v) {
  return Array.isArray(v) ? v : [];
}
function asStr(v) {
  return typeof v === "string" ? v : "";
}
function asNum(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}
var WRAPPER_KEYS = ["data", "payload", "bundle", "content", "result", "value"];
var STRUCTURAL_KEYS = /* @__PURE__ */ new Set([
  "accounts",
  "accountCookies",
  "account_cookies",
  "groupChats",
  "group_chats",
  "proxyPools",
  "proxy_pools",
  "customProviders",
  "custom_providers",
  "promptTemplates",
  "prompt_templates",
  "notes",
  ...WRAPPER_KEYS
]);
var MAX_UNWRAP_DEPTH = 6;
function tryParseJson(text) {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return void 0;
  try {
    return JSON.parse(t);
  } catch {
    return void 0;
  }
}
function snakeToCamel(key) {
  if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(key)) return key;
  return key.replace(/_([a-z0-9])/g, (_m, c) => c.toUpperCase());
}
function firstString(obj, keys) {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  return "";
}
function isMaamEnvelopeObj(obj) {
  if (obj.magic === MAAM_MAGIC) return true;
  const format = asStr(obj.format);
  if (format && format !== MAAM_MAGIC) return false;
  const salt = firstString(obj, ["saltB64", "salt_b64", "salt"]);
  const nonce = firstString(obj, ["nonceB64", "nonce_b64", "nonce", "ivB64", "iv"]);
  const cipher = firstString(obj, [
    "ciphertextB64",
    "ciphertext_b64",
    "ciphertext",
    "encryptedData",
    "encrypted",
    "data"
  ]);
  if (!salt || !nonce || !cipher) return false;
  return "saltB64" in obj || "ciphertextB64" in obj || "accountCount" in obj || "account_count" in obj || /pbkdf2/i.test(asStr(obj.kdf)) || /aes-?256-?gcm/i.test(asStr(obj.cipher));
}
function looksLikePayload(obj) {
  return "accounts" in obj || "accountCookies" in obj || "account_cookies" in obj || "groupChats" in obj || "group_chats" in obj || "schemaVersion" in obj || "schema_version" in obj;
}
function unwrapMaamValue(value, depth = 0) {
  if (depth > MAX_UNWRAP_DEPTH) return null;
  if (typeof value === "string") {
    const parsed = tryParseJson(value);
    return parsed === void 0 ? null : unwrapMaamValue(parsed, depth + 1);
  }
  if (Array.isArray(value)) {
    return value.length && value.every((a) => a && typeof a === "object") ? { accounts: value } : null;
  }
  const obj = asObj(value);
  if (!Object.keys(obj).length) return null;
  if (isMaamEnvelopeObj(obj) || looksLikePayload(obj)) return obj;
  for (const key of WRAPPER_KEYS) {
    if (key in obj) {
      const inner = unwrapMaamValue(obj[key], depth + 1);
      if (inner) return inner;
    }
  }
  return null;
}
function parseTextToValue(text) {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return void 0;
  const parsed = tryParseJson(trimmed);
  return parsed === void 0 ? void 0 : parsed;
}
function findMaamEnvelope(text) {
  const unwrapped = unwrapMaamValue(parseTextToValue(text));
  return unwrapped && isMaamEnvelopeObj(unwrapped) ? unwrapped : null;
}
function isMaamEnvelope(text) {
  return findMaamEnvelope(text) !== null;
}
function normalizeMaamPayload(raw) {
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const canon = snakeToCamel(key);
    if (canon === "accountCookies") {
      out[canon] = normalizeCookieMap(value);
    } else if (canon === "accounts") {
      out[canon] = normalizeAccounts(value);
    } else {
      out[canon] = normalizeValue(value, STRUCTURAL_KEYS.has(key) || STRUCTURAL_KEYS.has(canon));
    }
  }
  return out;
}
function normalizeValue(value, structural) {
  if (typeof value === "string" && structural) {
    const parsed = tryParseJson(value);
    if (parsed !== void 0) return normalizeValue(parsed, true);
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => normalizeValue(v, false));
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const canon = snakeToCamel(k);
      out[canon] = normalizeValue(v, STRUCTURAL_KEYS.has(k) || STRUCTURAL_KEYS.has(canon));
    }
    return out;
  }
  return value;
}
function normalizeCookieMap(value) {
  let map = value;
  if (typeof map === "string") map = tryParseJson(map);
  const out = {};
  for (const [k, v] of Object.entries(asObj(map))) {
    let list = v;
    if (typeof list === "string") list = tryParseJson(list);
    out[k] = Array.isArray(list) ? list.map((c) => normalizeValue(c, false)) : list;
  }
  return out;
}
function normalizeAccounts(value) {
  let v = value;
  if (typeof v === "string") v = tryParseJson(v);
  if (Array.isArray(v)) {
    return v.map((a) => normalizeAccount(a, ""));
  }
  if (v && typeof v === "object") {
    return Object.entries(v).map(([key, a]) => normalizeAccount(a, key));
  }
  return [];
}
function normalizeAccount(raw, mapKey) {
  let a = raw;
  if (typeof a === "string") a = tryParseJson(a);
  const obj = asObj(normalizeValue(a, false));
  if (!Object.keys(obj).length) return raw;
  if (!asStr(obj.uuid) && asStr(obj.id)) obj.uuid = obj.id;
  if (!asStr(obj.alias)) {
    obj.alias = asStr(obj.displayName) || asStr(obj.nickname) || asStr(obj.name);
  }
  if (!asStr(obj.avatarUrl)) {
    obj.avatarUrl = asStr(obj.avatar) || asStr(obj.profileAvatarUrl) || asStr(obj.avatarImageUrl) || asStr(obj.imageUrl);
  }
  if (!asStr(obj.providerId) && asStr(obj.provider)) {
    obj.providerId = obj.provider;
  }
  if (mapKey) {
    const sep = mapKey.indexOf(":");
    if (sep > 0) {
      if (!asStr(obj.providerId)) obj.providerId = mapKey.slice(0, sep);
      if (!asStr(obj.uuid)) obj.uuid = mapKey.slice(sep + 1);
    } else if (!asStr(obj.uuid)) {
      obj.uuid = mapKey;
    }
  }
  return obj;
}
function unwrapMaamPlain(text) {
  const unwrapped = unwrapMaamValue(parseTextToValue(text));
  if (!unwrapped || isMaamEnvelopeObj(unwrapped)) return null;
  return normalizeMaamPayload(unwrapped);
}
function isMaamPlainPayload(text) {
  const payload = unwrapMaamPlain(text);
  if (!payload) return false;
  const accounts = asArr(payload.accounts);
  return accounts.some((a) => typeof asObj(a).providerId === "string" && asStr(asObj(a).providerId).trim() !== "") || Array.isArray(payload.groupChats) && accounts.length === 0 && "schemaVersion" in payload || Object.keys(asObj(payload.accountCookies)).length > 0 && accounts.length > 0;
}
function classifyMaamInput(text) {
  if (isMaamEnvelope(text)) return "envelope";
  if (isMaamPlainPayload(text)) return "plain";
  return null;
}
function validatePassphrase(raw) {
  const pass = (raw ?? "").trim();
  if ([...pass].length < 4) throw new Error("\u539F\u540C\u6B65\u53E3\u4EE4\u81F3\u5C11\u9700\u8981 4 \u4E2A\u5B57\u7B26");
  if (Buffer.byteLength(pass, "utf-8") > 256) {
    throw new Error("\u539F\u540C\u6B65\u53E3\u4EE4\u957F\u5EA6\u4E0D\u80FD\u8D85\u8FC7 256 \u5B57\u8282");
  }
  return pass;
}
function pbkdf2Async2(pass, salt, iterations) {
  return new Promise((resolve, reject2) => {
    import_node_crypto5.default.pbkdf2(pass, salt, iterations, 32, "sha256", (err, key) => err ? reject2(err) : resolve(key));
  });
}
function decodeBase64Loose(raw) {
  const clean = raw.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return Buffer.alloc(0);
  const padded = clean + "=".repeat((4 - clean.length % 4) % 4);
  return Buffer.from(padded, "base64");
}
function algoName(v) {
  return asStr(v).toLowerCase().replace(/[-_\s]/g, "");
}
async function decryptMaamBundle(text, passphrase) {
  const trimmed = (text ?? "").trim();
  if (!trimmed) throw new Error("\u5907\u4EFD\u5185\u5BB9\u4E0D\u80FD\u4E3A\u7A7A");
  if (Buffer.byteLength(trimmed, "utf-8") > MAX_TEXT_BYTES) {
    throw new Error("\u5907\u4EFD\u6587\u4EF6\u8FC7\u5927\uFF08\u8D85\u8FC7 16MB\uFF09");
  }
  const env = findMaamEnvelope(trimmed);
  if (!env) {
    throw new Error(
      "\u672A\u8BC6\u522B\u4E3A .maam \u52A0\u5BC6\u5907\u4EFD\uFF1A\u8BF7\u786E\u8BA4\u9009\u62E9\u7684\u662F\u5BFC\u51FA\u7684 .maam \u6587\u4EF6\uFF0C\u5E76\u5728\u4E0A\u65B9\u586B\u5165\u539F\u540C\u6B65\u53E3\u4EE4\u540E\u7528\u300C\u5BFC\u5165\u914D\u7F6E / \u5907\u4EFD\u300D"
    );
  }
  const pass = validatePassphrase(passphrase);
  const version = env.version;
  if (version !== void 0 && version !== 1 && version !== "1") {
    throw new Error("\u4E0D\u652F\u6301\u7684\u5907\u4EFD\u7248\u672C");
  }
  if (env.cipher !== void 0 && algoName(env.cipher) !== "aes256gcm" || env.kdf !== void 0 && !algoName(env.kdf).startsWith("pbkdf2sha256")) {
    throw new Error("\u4E0D\u652F\u6301\u7684\u5907\u4EFD\u52A0\u5BC6\u7B97\u6CD5");
  }
  const iterations = asNum(env.iterations) || asNum(env.iterationCount) || asNum(env.kdfIterations) || asNum(env.rounds) || 12e4;
  if (iterations < 1e4 || iterations > 1e6) {
    throw new Error("\u5907\u4EFD\u52A0\u5BC6\u53C2\u6570\u65E0\u6548");
  }
  const salt = decodeBase64Loose(
    firstString(env, ["saltB64", "salt_b64", "salt"])
  );
  const nonce = decodeBase64Loose(
    firstString(env, ["nonceB64", "nonce_b64", "nonce", "ivB64", "iv"])
  );
  const raw = decodeBase64Loose(firstString(env, [
    "ciphertextB64",
    "ciphertext_b64",
    "ciphertext",
    "encryptedData",
    "encrypted",
    "data"
  ]));
  if (salt.length < 8 || nonce.length !== 12 || raw.length <= 16) {
    throw new Error("\u5907\u4EFD\u6570\u636E\u635F\u574F");
  }
  const key = await pbkdf2Async2(pass, salt, iterations);
  const decipher = import_node_crypto5.default.createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  let plain;
  try {
    plain = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final()
    ]).toString("utf-8");
  } catch {
    throw new Error("\u539F\u540C\u6B65\u53E3\u4EE4\u9519\u8BEF\u6216\u5907\u4EFD\u6587\u4EF6\u5DF2\u635F\u574F");
  }
  const payload = unwrapMaamValue(parseTextToValue(plain));
  if (!payload || isMaamEnvelopeObj(payload)) {
    throw new Error("\u5907\u4EFD\u5185\u5BB9\u89E3\u6790\u5931\u8D25");
  }
  return normalizeMaamPayload(payload);
}
function parseMaamPlain(text) {
  const trimmed = (text ?? "").trim();
  if (Buffer.byteLength(trimmed, "utf-8") > MAX_TEXT_BYTES) {
    throw new Error("\u5BFC\u51FA\u6587\u4EF6\u8FC7\u5927\uFF08\u8D85\u8FC7 16MB\uFF09");
  }
  if (isMaamEnvelope(trimmed)) {
    throw new Error(
      "\u8FD9\u662F\u52A0\u5BC6\u5907\u4EFD\uFF08.maam\uFF09\uFF1A\u8BF7\u5148\u5728\u4E0A\u65B9\u586B\u5165\u539F\u540C\u6B65\u53E3\u4EE4\uFF0C\u518D\u7528\u300C\u5BFC\u5165\u914D\u7F6E / \u5907\u4EFD\u300D\u9009\u62E9\u8BE5\u6587\u4EF6"
    );
  }
  const payload = unwrapMaamPlain(trimmed);
  if (!payload || !Array.isArray(payload.accounts)) {
    throw new Error(
      "\u672A\u8BC6\u522B\u4E3A\u5916\u90E8\u5BFC\u51FA\uFF08\u7F3A\u5C11 accounts \u8D26\u53F7\u5217\u8868\uFF09\uFF1A\u8BF7\u786E\u8BA4\u6587\u4EF6\u662F\u5BFC\u51FA\u7684 .maam \u52A0\u5BC6\u5907\u4EFD\uFF08\u9700\u586B\u539F\u540C\u6B65\u53E3\u4EE4\uFF09\u6216\u660E\u6587 JSON\uFF0C\u5E76\u7528\u300C\u5BFC\u5165\u914D\u7F6E / \u5907\u4EFD\u300D\uFF1B\u82E5\u662F AI Pro \u914D\u7F6E\u6587\u4EF6\uFF0C\u8BF7\u7528\u300C\u5BFC\u5165\u914D\u7F6E JSON\u300D"
    );
  }
  return payload;
}
var PROVIDER_MAP = {
  muse: { platform: "muse" },
  hark: { platform: "hark" },
  grok: { platform: "grok" },
  xiaodou: { platform: "doubao" },
  dot: { platform: "chatgpt", url: "https://chatgpt.com/dots" },
  // No native AI Pro platform: keep them usable as custom sites so the
  // account + cookies still migrate (protocol-only features don't).
  cue: { platform: "custom", url: "https://cue.im" },
  instinct: { platform: "custom", url: "https://app.instinct.com" }
};
function safeIdPart(raw) {
  const clean = raw.trim();
  if (/^[A-Za-z0-9._-]{1,128}$/.test(clean)) return clean;
  return import_node_crypto5.default.createHash("sha256").update(clean).digest("hex").slice(0, 32);
}
function maamAccountId(providerId, uuid) {
  return `maam-${safeIdPart(providerId.toLowerCase())}-${safeIdPart(uuid)}`.slice(0, 160);
}
function sanitizeHttpsUrl(raw, maxLen = 2048) {
  const clean = raw.trim();
  if (!clean || clean.length > maxLen) return "";
  try {
    const u = new URL(clean);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    if (!u.hostname || u.username || u.password) return "";
    return clean;
  } catch {
    return "";
  }
}
function usableProxy(raw) {
  if (!raw.trim()) return "";
  const parsed = parseProxyList(raw.trim());
  return parsed.proxies[0]?.url ?? "";
}
function poolProxy(pool) {
  let unsupported = 0;
  for (const raw of asArr(pool.proxies)) {
    const text = asStr(raw);
    if (!text) continue;
    const url = usableProxy(text);
    if (url) return { url, unsupported };
    unsupported += 1;
  }
  for (const rawNode of asArr(pool.subscriptionNodes)) {
    const node = asObj(rawNode);
    if (node.enabled === false) continue;
    const protocol = asStr(node.protocol).toLowerCase();
    const outbound = asObj(node.outbound);
    const server = asStr(node.server) || asStr(outbound.server);
    const port = asNum(node.port) || asNum(outbound.serverPort) || asNum(outbound.server_port);
    if (!["http", "https", "socks5", "socks", "socks4"].includes(protocol) || !server || !port) {
      unsupported += 1;
      continue;
    }
    const user = asStr(outbound.username);
    const pass = asStr(outbound.password);
    const auth = user ? `${encodeURIComponent(user)}${pass ? `:${encodeURIComponent(pass)}` : ""}@` : "";
    const url = usableProxy(`${protocol}://${auth}${server}:${port}`);
    if (url) return { url, unsupported };
    unsupported += 1;
  }
  return { url: "", unsupported };
}
var COLORS = [
  "sage",
  "sky",
  "iris",
  "amber",
  "rose",
  "plum",
  "coral",
  "slate"
];
function mapCookies(rawList, platform, accountUrl, nowSec) {
  const allowed = platformCookieDomains(
    platform,
    platformDefinition(platform).cookieDomain,
    accountUrl
  );
  const cookies = [];
  let skipped = 0;
  for (const raw of rawList.slice(0, MAX_COOKIES_PER_ACCOUNT)) {
    const c = asObj(raw);
    const name = asStr(c.name).trim();
    const value = asStr(c.value);
    const domain = asStr(c.domain).trim().toLowerCase();
    if (!name || name.length > 256 || value.length > 8192 || /[;\r\n]/.test(name) || /[;\r\n]/.test(value) || !domain || !cookieDomainAllowed(domain, allowed)) {
      skipped += 1;
      continue;
    }
    const maxAge = typeof c.maxAgeSecs === "number" ? c.maxAgeSecs : null;
    if (maxAge !== null && maxAge <= 0) {
      skipped += 1;
      continue;
    }
    const sameSiteRaw = asStr(c.sameSite).toLowerCase();
    cookies.push({
      name,
      value,
      domain,
      path: asStr(c.path).startsWith("/") ? asStr(c.path) : "/",
      secure: c.secure !== false,
      httpOnly: Boolean(c.httpOnly),
      expirationDate: maxAge !== null ? nowSec + Math.min(maxAge, 10 * 365 * 24 * 3600) : void 0,
      sameSite: sameSiteRaw === "lax" || sameSiteRaw === "strict" ? sameSiteRaw : sameSiteRaw === "none" ? "no_restriction" : void 0
    });
  }
  if (rawList.length > MAX_COOKIES_PER_ACCOUNT) {
    skipped += rawList.length - MAX_COOKIES_PER_ACCOUNT;
  }
  return { cookies, skipped };
}
function memberLabel(key, nameBySourceKey) {
  const sourceKey = `${asStr(key.providerId)}:${asStr(key.uuid)}`;
  return nameBySourceKey.get(sourceKey) ?? sourceKey;
}
function groupToNote(group, nameBySourceKey, now) {
  const name = asStr(group.name).trim() || "\u672A\u547D\u540D\u7FA4\u804A";
  const members = asArr(group.members).map((m) => memberLabel(asObj(m), nameBySourceKey));
  const lines = [
    `> \u5BFC\u5165\u7684\u7FA4\u804A\uFF08\u6210\u5458 ${members.length} \u4E2A\uFF09\u3002AI Pro \u7FA4\u804A\u4E3A\u4E34\u65F6\u7FA4\u53D1\uFF0C\u5386\u53F2\u8BB0\u5F55\u4FDD\u5B58\u5728\u6B64\u7B14\u8BB0\u3002`,
    "",
    `\u6210\u5458\uFF1A${members.join("\u3001") || "\uFF08\u65E0\uFF09"}`
  ];
  const roles = asArr(group.memberRoles).map((r) => {
    const role = asObj(r);
    const text = asStr(role.role).trim();
    return text ? `- ${memberLabel(asObj(role.member), nameBySourceKey)}\uFF1A${text}` : "";
  }).filter(Boolean);
  if (roles.length) lines.push("", "\u6210\u5458\u89D2\u8272\uFF1A", ...roles);
  const shared = asStr(group.sharedContext).trim();
  if (shared) lines.push("", "\u5171\u4EAB\u4E0A\u4E0B\u6587\uFF1A", shared.slice(0, 8e3));
  const messages = asArr(group.messages);
  const shown = messages.slice(-MAX_MESSAGES_PER_GROUP);
  if (messages.length > shown.length) {
    lines.push("", `\uFF08\u4EC5\u4FDD\u7559\u6700\u8FD1 ${shown.length} \u6761\uFF0C\u5171 ${messages.length} \u6761\uFF09`);
  }
  for (const raw of shown) {
    const m = asObj(raw);
    const content = asStr(m.content).trim();
    if (!content) continue;
    const sender = asStr(m.senderName).trim() || (m.sender ? memberLabel(asObj(m.sender), nameBySourceKey) : "") || (asStr(m.role) === "user" ? "\u6211" : "AI");
    lines.push("", `**${sender}**`, "", content.slice(0, 8e3));
  }
  const created = asNum(group.createdAtMs) || now;
  return {
    id: `maam-group-${safeIdPart(asStr(group.id) || name)}`.slice(0, 160),
    title: `\u7FA4\u804A\u5BFC\u5165\uFF1A${name}`.slice(0, 120),
    body: lines.join("\n").slice(0, 2e5),
    tags: ["\u7FA4\u804A"],
    pinned: false,
    createdAt: created,
    updatedAt: now
  };
}
function mapMaamPayload(rawPayload, now = Date.now()) {
  const unwrapped = unwrapMaamValue(rawPayload);
  const payload = normalizeMaamPayload(
    unwrapped && !isMaamEnvelopeObj(unwrapped) ? unwrapped : rawPayload
  );
  const warnings = [];
  const accounts = [];
  const cookiesByAccountId = {};
  const nameBySourceKey = /* @__PURE__ */ new Map();
  let skippedAccounts = 0;
  let skippedCookies = 0;
  let proxiesApplied = 0;
  let unsupportedProxies = 0;
  const customProviders = /* @__PURE__ */ new Map();
  for (const raw of asArr(payload.customProviders)) {
    const cp = asObj(raw);
    if (asStr(cp.id)) customProviders.set(asStr(cp.id), cp);
  }
  const pools = /* @__PURE__ */ new Map();
  for (const raw of asArr(payload.proxyPools)) {
    const pool = asObj(raw);
    if (asStr(pool.id)) pools.set(asStr(pool.id), pool);
  }
  const accountCookies = asObj(payload.accountCookies);
  const nowSec = Math.floor(now / 1e3);
  const rawAccounts = asArr(payload.accounts);
  if (rawAccounts.length > MAX_ACCOUNTS) {
    warnings.push(`\u8D26\u53F7\u8D85\u8FC7 ${MAX_ACCOUNTS} \u4E2A\uFF0C\u4EC5\u5BFC\u5165\u524D ${MAX_ACCOUNTS} \u4E2A`);
  }
  rawAccounts.slice(0, MAX_ACCOUNTS).forEach((raw, idx) => {
    const a = asObj(raw);
    const providerId = asStr(a.providerId).trim().toLowerCase();
    const uuid = asStr(a.uuid).trim();
    if (!providerId || !uuid) {
      skippedAccounts += 1;
      return;
    }
    let platform;
    let url;
    const mapped = PROVIDER_MAP[providerId];
    if (mapped) {
      platform = mapped.platform;
      url = mapped.url ?? PLATFORM_HOME_URL[platform];
    } else if (providerId.startsWith("custom-")) {
      const cp = customProviders.get(providerId);
      const entry = sanitizeHttpsUrl(asStr(cp?.entryUrl));
      if (!entry) {
        skippedAccounts += 1;
        return;
      }
      platform = "custom";
      url = entry;
    } else {
      skippedAccounts += 1;
      return;
    }
    const alias = asStr(a.alias).trim().slice(0, 64);
    const name = alias || `${PLATFORM_LABEL[platform]} ${idx + 1}`;
    nameBySourceKey.set(`${providerId}:${uuid}`, name);
    let proxyUrl2 = usableProxy(asStr(a.proxyUrl));
    if (asStr(a.proxyUrl).trim() && !proxyUrl2) unsupportedProxies += 1;
    if (!proxyUrl2 && asStr(a.proxyPoolId)) {
      const pool = pools.get(asStr(a.proxyPoolId));
      if (pool) {
        const picked = poolProxy(pool);
        proxyUrl2 = picked.url;
        unsupportedProxies += picked.unsupported;
      }
    }
    if (proxyUrl2) proxiesApplied += 1;
    const timezone = asStr(a.timezone).trim();
    const avatarUrl = sanitizeHttpsUrl(asStr(a.avatarUrl));
    const quotaText = asStr(a.quotaText).trim().slice(0, 120);
    const account = {
      id: maamAccountId(providerId, uuid),
      platform,
      name,
      url,
      color: COLORS[idx % COLORS.length],
      avatarText: [...name][0]?.toUpperCase() ?? "?",
      avatarUrl: avatarUrl || void 0,
      // Imported identity is authoritative until a real post-login
      // fetch (equal/higher confidence) replaces it — never a weak
      // page scrape, and never tagged with its source app.
      profileNameConfidence: alias ? 90 : void 0,
      profileAvatarConfidence: avatarUrl ? 90 : void 0,
      note: "",
      pinned: false,
      proxyUrl: proxyUrl2,
      zoomFactor: 1,
      muted: false,
      tags: [...new Set(asArr(a.tags).map(asStr).filter((t) => t && t !== "\u53E0\u53F7\u5BFC\u5165"))].slice(0, 12),
      memo: timezone ? `\u65F6\u533A\uFF1A${timezone.slice(0, 64)}` : void 0,
      quotaLabel: quotaText || void 0,
      createdAt: asNum(a.createdAtMs) || now + idx
    };
    accounts.push(account);
    const rawCookies = asArr(
      accountCookies[`${providerId}:${uuid}`] ?? accountCookies[`${providerId}_${uuid}`] ?? accountCookies[uuid]
    );
    if (rawCookies.length) {
      const mappedCookies = mapCookies(rawCookies, platform, url, nowSec);
      skippedCookies += mappedCookies.skipped;
      if (mappedCookies.cookies.length) {
        cookiesByAccountId[account.id] = mappedCookies.cookies;
      }
    }
  });
  if (skippedAccounts > 0) {
    warnings.push(
      `${skippedAccounts} \u4E2A\u8D26\u53F7\u672A\u5BFC\u5165\uFF08API/CLI \u5916\u90E8\u667A\u80FD\u4F53\u6216\u672A\u77E5\u5E73\u53F0\uFF0C\u542B\u5176\u5BC6\u94A5/\u547D\u4EE4\u4E00\u5F8B\u4E0D\u8FC1\u79FB\uFF09`
    );
  }
  if (unsupportedProxies > 0) {
    warnings.push(
      `${unsupportedProxies} \u4E2A\u4EE3\u7406\u8282\u70B9\u534F\u8BAE\u4E0D\u53D7\u652F\u6301\uFF08vmess/vless/ss \u7B49\u9700\u672C\u5730\u5BA2\u6237\u7AEF\u8F6C\u6362\uFF09\uFF0C\u5DF2\u8DF3\u8FC7`
    );
  }
  const dotCreds = Object.keys(asObj(payload.dotOAuthCredentials)).length;
  if (dotCreds > 0) {
    warnings.push(`${dotCreds} \u4E2A Dot OAuth \u51ED\u8BC1\u672A\u5BFC\u5165\uFF0CDot \u8D26\u53F7\u9700\u5728 AI Pro \u91CD\u65B0\u767B\u5F55`);
  }
  const notes = [];
  for (const raw of asArr(payload.notes).slice(0, MAX_NOTES)) {
    const n = asObj(raw);
    const title = asStr(n.title).trim();
    const body = asStr(n.content);
    if (!title && !body.trim()) continue;
    notes.push({
      id: `maam-note-${safeIdPart(asStr(n.id) || title)}`.slice(0, 160),
      title: (title || "\u5BFC\u5165\u7B14\u8BB0").slice(0, 120),
      body: body.slice(0, 2e5),
      tags: [.../* @__PURE__ */ new Set([
        ...asArr(n.tags).map(asStr).filter(Boolean).slice(0, 11)
      ])],
      pinned: Boolean(n.pinned),
      createdAt: asNum(n.createdAtMs) || now,
      updatedAt: asNum(n.updatedAtMs) || now
    });
  }
  let groupsImported = 0;
  for (const raw of asArr(payload.groupChats).slice(0, MAX_GROUPS)) {
    notes.push(groupToNote(asObj(raw), nameBySourceKey, now));
    groupsImported += 1;
  }
  const prompts = [];
  for (const raw of asArr(payload.promptTemplates).slice(0, MAX_PROMPTS)) {
    const p = asObj(raw);
    const title = asStr(p.title).trim();
    const body = asStr(p.content);
    if (!title || !body.trim()) continue;
    prompts.push({
      id: `maam-prompt-${safeIdPart(asStr(p.id) || title)}`.slice(0, 160),
      title: title.slice(0, 120),
      body: body.slice(0, 5e4),
      category: "",
      pinned: false,
      useCount: 0,
      updatedAt: now
    });
  }
  return {
    accounts,
    cookiesByAccountId,
    notes,
    prompts,
    skippedAccounts,
    skippedCookies,
    proxiesApplied,
    unsupportedProxies,
    groupsImported,
    warnings
  };
}

// electron/updater.ts
var import_electron5 = require("electron");
var import_electron_updater = require("electron-updater");

// src/lib/version.ts
function parseSemver(ver) {
  const clean = String(ver ?? "").trim().replace(/^v/i, "").split("-")[0] ?? "0.0.0";
  const parts = clean.split(".").map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}
function isNewerVersion(candidate, current) {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}
function isSignatureError(msg) {
  return /code signature|did not pass validation|not signed|未签名|签名.*(失败|无效)/i.test(msg);
}
function signatureFallbackMessage(platform) {
  const pkg = platform === "darwin" ? "dmg" : platform === "win32" ? "Setup \u5B89\u88C5\u5305" : "\u5B89\u88C5\u5305";
  return `\u81EA\u52A8\u66F4\u65B0\u7B7E\u540D\u6821\u9A8C\u672A\u901A\u8FC7\uFF08\u65E7\u7248\u672C\u7B7E\u540D\u4E0D\u517C\u5BB9\uFF09\u3002\u8BF7\u70B9\u300C\u6253\u5F00 GitHub \u53D1\u5E03\u9875\u300D\u624B\u52A8\u4E0B\u8F7D\u6700\u65B0\u7248 ${pkg} \u5B89\u88C5\u4E00\u6B21\uFF0C\u4E4B\u540E\u5373\u53EF\u81EA\u52A8\u66F4\u65B0\u3002`;
}
function isReleaseIncompleteError(msg) {
  return /latest(-mac)?\.yml|Cannot find.*\.yml|404|not found/i.test(msg) && /yml|404|not found/i.test(msg);
}

// electron/updater.ts
var GITHUB_OWNER = "fuckhw-bot";
var GITHUB_REPO = "muse-desk-optimized";
var RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
var RELEASES_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
function formatReleaseNotes(raw) {
  if (!raw) return void 0;
  let text = "";
  if (typeof raw === "string") {
    text = raw;
  } else if (Array.isArray(raw)) {
    text = raw.map(
      (entry) => typeof entry === "object" && entry !== null && "note" in entry ? String(entry.note ?? "") : ""
    ).filter(Boolean).join("\n");
  }
  const formatted = text.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])>/gi, "\n").replace(/<li[^>]*>/gi, "\u2022 ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!formatted) return void 0;
  return formatted.length > 1200 ? `${formatted.slice(0, 1200)}\u2026` : formatted;
}
var UpdateService = class {
  mainWindow;
  onBeforeInstall;
  startupTimer = null;
  checkInFlight = null;
  downloadInFlight = false;
  state;
  constructor(mainWindow2, onBeforeInstall) {
    this.mainWindow = mainWindow2;
    this.onBeforeInstall = onBeforeInstall;
    const canAutoInstall = import_electron5.app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;
    this.state = {
      status: "idle",
      currentVersion: import_electron5.app.getVersion(),
      canAutoInstall
    };
    if (canAutoInstall) {
      this.wireAutoUpdater();
    }
  }
  emitState(patch) {
    this.state = { ...this.state, ...patch };
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send("update:state", this.state);
    }
    return this.state;
  }
  wireAutoUpdater() {
    import_electron_updater.autoUpdater.autoDownload = false;
    import_electron_updater.autoUpdater.autoInstallOnAppQuit = true;
    import_electron_updater.autoUpdater.allowPrerelease = false;
    import_electron_updater.autoUpdater.allowDowngrade = false;
    import_electron_updater.autoUpdater.setFeedURL({
      provider: "github",
      owner: GITHUB_OWNER,
      repo: GITHUB_REPO
    });
    import_electron_updater.autoUpdater.on("checking-for-update", () => {
      this.emitState({ status: "checking", errorMessage: void 0 });
    });
    import_electron_updater.autoUpdater.on("update-available", (info) => {
      this.emitState({
        status: "available",
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${info.version}`,
        checkedAt: Date.now(),
        errorMessage: void 0
      });
    });
    import_electron_updater.autoUpdater.on("update-not-available", (info) => {
      this.emitState({
        status: "up-to-date",
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${info.version}`,
        checkedAt: Date.now(),
        errorMessage: void 0
      });
    });
    import_electron_updater.autoUpdater.on("download-progress", (progress) => {
      this.emitState({
        status: "downloading",
        downloadPercent: Math.min(100, Math.max(0, Math.round(progress.percent))),
        bytesPerSecond: progress.bytesPerSecond
      });
    });
    import_electron_updater.autoUpdater.on("update-downloaded", (info) => {
      this.emitState({
        status: "downloaded",
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        downloadPercent: 100
      });
    });
    import_electron_updater.autoUpdater.on("error", (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (isSignatureError(msg)) {
        this.emitState({
          status: "error",
          canAutoInstall: false,
          errorMessage: signatureFallbackMessage(process.platform),
          releaseUrl: this.state.latestVersion ? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${this.state.latestVersion}` : RELEASES_PAGE,
          checkedAt: Date.now()
        });
        return;
      }
      this.emitState({ status: "error", errorMessage: msg, checkedAt: Date.now() });
    });
  }
  getState() {
    return this.state;
  }
  scheduleStartupCheck(enabled) {
    if (!enabled) return;
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.startupTimer = setTimeout(() => {
      void this.checkForUpdates(true);
    }, 6e3);
  }
  async checkForUpdates(silentOnError = false) {
    if (this.state.status === "downloading" || this.state.status === "downloaded") {
      return this.state;
    }
    if (this.checkInFlight) return this.checkInFlight;
    this.checkInFlight = this.doCheckForUpdates(silentOnError).finally(() => {
      this.checkInFlight = null;
    });
    return this.checkInFlight;
  }
  async doCheckForUpdates(silentOnError = false) {
    this.emitState({ status: "checking", errorMessage: void 0 });
    if (this.state.canAutoInstall) {
      try {
        await import_electron_updater.autoUpdater.checkForUpdates();
        return this.state;
      } catch (err) {
        if (silentOnError) {
          return this.emitState({ status: "idle", errorMessage: void 0 });
        }
        if (this.state.status === "error" && !this.state.canAutoInstall) return this.state;
        const raw = err instanceof Error ? err.message : "\u68C0\u67E5\u66F4\u65B0\u5931\u8D25";
        return this.emitState({
          status: "error",
          errorMessage: isReleaseIncompleteError(raw) ? "\u65B0\u7248\u672C\u53D1\u5E03\u5305\u5C1A\u672A\u4E0A\u4F20\u5B8C\u6574\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u68C0\u67E5\u66F4\u65B0\u3002" : raw,
          checkedAt: Date.now()
        });
      }
    }
    try {
      const res = await import_electron5.net.fetch(RELEASES_API, {
        signal: AbortSignal.timeout(15e3),
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "AIPro-Updater"
        }
      });
      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }
      const data = await res.json();
      const latest = (data.tag_name ?? "").replace(/^v/i, "");
      if (latest && isNewerVersion(latest, this.state.currentVersion)) {
        return this.emitState({
          status: "available",
          latestVersion: latest,
          releaseNotes: formatReleaseNotes(data.body),
          releaseUrl: data.html_url || RELEASES_PAGE,
          checkedAt: Date.now(),
          errorMessage: void 0
        });
      }
      return this.emitState({
        status: "up-to-date",
        latestVersion: latest || this.state.currentVersion,
        releaseNotes: formatReleaseNotes(data.body),
        releaseUrl: data.html_url || RELEASES_PAGE,
        checkedAt: Date.now(),
        errorMessage: void 0
      });
    } catch (err) {
      if (silentOnError) {
        return this.emitState({ status: "idle", errorMessage: void 0 });
      }
      return this.emitState({
        status: "error",
        errorMessage: err instanceof Error ? err.message : "\u65E0\u6CD5\u8FDE\u63A5 GitHub \u68C0\u67E5\u66F4\u65B0\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u4EE3\u7406",
        checkedAt: Date.now()
      });
    }
  }
  async downloadUpdate() {
    if (!this.state.canAutoInstall) {
      this.openReleasesPage(this.state.releaseUrl);
      return;
    }
    if (this.downloadInFlight || this.state.status === "downloading" || this.state.status === "downloaded") {
      return;
    }
    this.downloadInFlight = true;
    try {
      if (this.state.status !== "available") {
        await this.checkForUpdates(false);
        if (this.getState().status !== "available") return;
      }
      this.emitState({ status: "downloading", downloadPercent: 0, errorMessage: void 0 });
      try {
        await import_electron_updater.autoUpdater.downloadUpdate();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "\u4E0B\u8F7D\u66F4\u65B0\u5931\u8D25";
        this.emitState(isSignatureError(msg) ? {
          status: "error",
          canAutoInstall: false,
          errorMessage: signatureFallbackMessage(process.platform),
          releaseUrl: RELEASES_PAGE
        } : { status: "error", errorMessage: isReleaseIncompleteError(msg) ? "\u65B0\u7248\u672C\u53D1\u5E03\u5305\u5C1A\u672A\u4E0A\u4F20\u5B8C\u6574\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" : msg });
      }
    } finally {
      this.downloadInFlight = false;
    }
  }
  installUpdate() {
    if (!this.state.canAutoInstall || this.state.status !== "downloaded") return;
    this.onBeforeInstall();
    import_electron_updater.autoUpdater.quitAndInstall(true, true);
  }
  openReleasesPage(url) {
    const target = url || this.state.releaseUrl || RELEASES_PAGE;
    const allowedPrefix = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
    void import_electron5.shell.openExternal(target.startsWith(allowedPrefix) ? target : RELEASES_PAGE);
  }
  dispose() {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }
};

// electron/browserBridge.ts
var import_node_crypto6 = __toESM(require("node:crypto"));
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_http = __toESM(require("node:http"));
var import_node_path3 = __toESM(require("node:path"));
var identityCodec = {
  available: false,
  encrypt: (plain) => `plain:${Buffer.from(plain, "utf-8").toString("base64")}`,
  decrypt: (stored) => {
    if (!stored.startsWith("plain:")) return null;
    try {
      return Buffer.from(stored.slice(6), "base64").toString("utf-8");
    } catch {
      return null;
    }
  }
};
var DEFAULT_BRIDGE_PORT = 18791;
var MAX_CLIENTS = 8;
var MAX_FRAME_BYTES = 1024 * 1024;
var AUTH_TIMEOUT_MS = 5e3;
function validateBridgePort(raw) {
  const port = typeof raw === "string" ? Number(raw.trim()) : Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return port;
}
function generatePairingKey() {
  return import_node_crypto6.default.randomBytes(24).toString("hex");
}
function constantTimeEq(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length || ab.length === 0) return false;
  return import_node_crypto6.default.timingSafeEqual(ab, bb);
}
function validateExtensionOrigin(origin) {
  if (!origin) return false;
  const m = /^(chrome-extension|edge-extension):\/\/([a-z0-9_-]+)\/?$/i.exec(
    origin.trim()
  );
  return Boolean(m);
}
function encodeTextFrame(text) {
  const payload = Buffer.from(text, "utf-8");
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([129, len]);
  } else if (len <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 129;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 129;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}
function encodeControlFrame(opcode, payload) {
  const len = Math.min(payload.length, 125);
  return Buffer.concat([
    Buffer.from([128 | opcode, len]),
    payload.subarray(0, len)
  ]);
}
var BrowserBridge = class {
  configPath;
  userDataDir;
  codec;
  listAccounts;
  config;
  server = null;
  clients = /* @__PURE__ */ new Set();
  lastError = null;
  queue = Promise.resolve();
  constructor(userDataDir, codec, listAccounts) {
    this.userDataDir = userDataDir;
    this.configPath = import_node_path3.default.join(userDataDir, "browser-bridge.json");
    this.codec = codec;
    this.listAccounts = listAccounts;
    this.config = this.load();
  }
  load() {
    const fallback = {
      enabled: false,
      port: DEFAULT_BRIDGE_PORT,
      pairingKeyEnc: "",
      extensionDir: null
    };
    try {
      const parsed = JSON.parse(
        import_node_fs3.default.readFileSync(this.configPath, "utf-8")
      );
      return {
        enabled: parsed.enabled === true,
        port: validateBridgePort(parsed.port) ?? DEFAULT_BRIDGE_PORT,
        pairingKeyEnc: typeof parsed.pairingKeyEnc === "string" ? parsed.pairingKeyEnc : "",
        extensionDir: typeof parsed.extensionDir === "string" && parsed.extensionDir ? parsed.extensionDir : null
      };
    } catch {
      return fallback;
    }
  }
  persist() {
    import_node_fs3.default.mkdirSync(this.userDataDir, { recursive: true });
    const tmp = `${this.configPath}.tmp`;
    import_node_fs3.default.writeFileSync(tmp, JSON.stringify(this.config, null, 2), {
      encoding: "utf-8",
      mode: 384
    });
    import_node_fs3.default.renameSync(tmp, this.configPath);
    try {
      import_node_fs3.default.chmodSync(this.configPath, 384);
    } catch {
    }
  }
  pairingKey() {
    if (!this.config.pairingKeyEnc) return "";
    return this.codec.decrypt(this.config.pairingKeyEnc) ?? "";
  }
  status() {
    const key = this.pairingKey();
    return {
      enabled: this.config.enabled,
      running: this.server !== null,
      port: this.config.port,
      pairingKey: key,
      hasPairingKey: key.length > 0,
      connectedClients: [...this.clients].filter((c) => c.authed).length,
      extensionDir: this.config.extensionDir,
      lastError: this.lastError,
      keyStorage: this.codec.available ? "safeStorage" : "local-file"
    };
  }
  /** Serialize start/stop/restart so rapid toggles cannot race binds. */
  enqueue(task) {
    this.queue = this.queue.then(task, task);
    return this.queue;
  }
  async startIfEnabled() {
    if (this.config.enabled) {
      await this.enqueue(async () => {
        await this.stopServer();
        await this.startServer();
      });
    }
    return this.status();
  }
  async update(patch) {
    if (patch.port !== void 0) {
      const port = validateBridgePort(patch.port);
      if (port === null) {
        return {
          ok: false,
          error: "\u7AEF\u53E3\u9700\u4E3A 1024\u201365535 \u7684\u6574\u6570",
          status: this.status()
        };
      }
      this.config.port = port;
    }
    if (patch.enabled !== void 0) this.config.enabled = patch.enabled;
    if (this.config.enabled && !this.pairingKey()) {
      this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
    }
    this.persist();
    await this.enqueue(async () => {
      await this.stopServer();
      if (this.config.enabled) await this.startServer();
      else this.lastError = null;
    });
    const status = this.status();
    return status.enabled && !status.running ? { ok: false, error: status.lastError ?? "\u6865\u63A5\u670D\u52A1\u542F\u52A8\u5931\u8D25", status } : { ok: true, status };
  }
  /** Generate a key if none exists yet (the “生成配对密钥” button). */
  ensurePairingKey() {
    if (!this.pairingKey()) {
      this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
      this.persist();
    }
    return this.status();
  }
  /** Reset: new key, every paired client is disconnected immediately. */
  async regeneratePairingKey() {
    this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
    this.persist();
    for (const client of [...this.clients]) this.dropClient(client, true);
    return this.status();
  }
  async dispose() {
    await this.enqueue(() => this.stopServer());
  }
  startServer() {
    return new Promise((resolve) => {
      const server = import_node_http.default.createServer((req, res) => {
        const origin = req.headers.origin;
        if (validateExtensionOrigin(origin)) {
          res.setHeader("Access-Control-Allow-Origin", origin);
        }
        if ((req.method === "GET" || req.method === "HEAD") && req.url === "/health") {
          const body = JSON.stringify({
            ok: true,
            service: "ai-pro-browser-bridge",
            version: 1,
            connectedClients: [...this.clients].filter((c) => c.authed).length
          });
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(req.method === "HEAD" ? void 0 : body);
          return;
        }
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "not found" }));
      });
      server.on("upgrade", (req, socket) => this.handleUpgrade(req, socket));
      server.once("error", (err) => {
        this.lastError = err.code === "EADDRINUSE" ? `\u7AEF\u53E3 ${this.config.port} \u5DF2\u88AB\u5360\u7528\uFF0C\u8BF7\u6362\u4E00\u4E2A\u7AEF\u53E3` : `\u7ED1\u5B9A 127.0.0.1:${this.config.port} \u5931\u8D25\uFF1A${err.message}`;
        if (this.server === server) this.server = null;
        resolve();
      });
      server.listen(this.config.port, "127.0.0.1", () => {
        this.server = server;
        this.lastError = null;
        resolve();
      });
    });
  }
  stopServer() {
    for (const client of [...this.clients]) this.dropClient(client, true);
    const server = this.server;
    this.server = null;
    if (!server) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 800);
      timer.unref?.();
      server.close(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  handleUpgrade(req, socket) {
    const reject2 = (code, text) => {
      socket.write(
        `HTTP/1.1 ${code} ${text}\r
Connection: close\r
Content-Length: 0\r
\r
`
      );
      socket.destroy();
    };
    if (!validateExtensionOrigin(req.headers.origin)) {
      reject2(403, "Forbidden");
      return;
    }
    const key = req.headers["sec-websocket-key"];
    if (typeof key !== "string" || !key) {
      reject2(400, "Bad Request");
      return;
    }
    if (this.clients.size >= MAX_CLIENTS) {
      reject2(503, "Too Many Clients");
      return;
    }
    const accept = import_node_crypto6.default.createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Accept: ${accept}\r
\r
`
    );
    const client = {
      socket,
      buffer: Buffer.alloc(0),
      fragments: [],
      authed: false,
      authTimer: setTimeout(() => {
        this.sendJson(client, { type: "auth_error", error: "\u914D\u5BF9\u8D85\u65F6" });
        this.dropClient(client, true);
      }, AUTH_TIMEOUT_MS)
    };
    client.authTimer?.unref?.();
    this.clients.add(client);
    socket.on("data", (chunk) => this.onData(client, chunk));
    socket.on("close", () => this.dropClient(client, false));
    socket.on("error", () => this.dropClient(client, false));
  }
  dropClient(client, destroy) {
    if (client.authTimer) clearTimeout(client.authTimer);
    this.clients.delete(client);
    if (destroy) client.socket.destroy();
  }
  sendJson(client, value) {
    if (!client.socket.destroyed) {
      client.socket.write(encodeTextFrame(JSON.stringify(value)));
    }
  }
  onData(client, chunk) {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    for (; ; ) {
      const frame = this.parseFrame(client);
      if (!frame) return;
      if (frame === "error") {
        this.dropClient(client, true);
        return;
      }
      this.onFrame(client, frame.opcode, frame.payload);
      if (!this.clients.has(client)) return;
    }
  }
  parseFrame(client) {
    const buf = client.buffer;
    if (buf.length < 2) return null;
    const fin = (buf[0] & 128) !== 0;
    const opcode = buf[0] & 15;
    const masked = (buf[1] & 128) !== 0;
    let len = buf[1] & 127;
    let offset = 2;
    if (len === 126) {
      if (buf.length < offset + 2) return null;
      len = buf.readUInt16BE(offset);
      offset += 2;
    } else if (len === 127) {
      if (buf.length < offset + 8) return null;
      const big = buf.readBigUInt64BE(offset);
      if (big > BigInt(MAX_FRAME_BYTES)) return "error";
      len = Number(big);
      offset += 8;
    }
    if (len > MAX_FRAME_BYTES) return "error";
    if (!masked) return "error";
    if (buf.length < offset + 4 + len) return null;
    const mask = buf.subarray(offset, offset + 4);
    const payload = Buffer.from(buf.subarray(offset + 4, offset + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    client.buffer = buf.subarray(offset + 4 + len);
    if (!fin && (opcode === 1 || opcode === 2 || opcode === 0)) {
      client.fragments.push(payload);
      return { opcode: -1, payload: Buffer.alloc(0) };
    }
    if (opcode === 0) {
      const whole = Buffer.concat([...client.fragments, payload]);
      client.fragments = [];
      return { opcode: 1, payload: whole };
    }
    return { opcode, payload };
  }
  onFrame(client, opcode, payload) {
    if (opcode === -1) return;
    if (opcode === 8) {
      client.socket.write(encodeControlFrame(8, Buffer.alloc(0)));
      this.dropClient(client, true);
      return;
    }
    if (opcode === 9) {
      client.socket.write(encodeControlFrame(10, payload));
      return;
    }
    if (opcode !== 1) return;
    let msg;
    try {
      msg = JSON.parse(payload.toString("utf-8"));
    } catch {
      return;
    }
    if (!client.authed) {
      const expected = this.pairingKey();
      const token = typeof msg.token === "string" ? msg.token.trim() : "";
      if (msg.type !== "auth" || !expected || !constantTimeEq(token, expected)) {
        this.sendJson(client, {
          type: "auth_error",
          error: "\u914D\u5BF9\u5BC6\u94A5\u65E0\u6548\u6216\u5DF2\u91CD\u7F6E\uFF0C\u8BF7\u5728\u6269\u5C55\u9009\u9879\u9875\u91CD\u65B0\u586B\u5165"
        });
        this.dropClient(client, true);
        return;
      }
      client.authed = true;
      if (client.authTimer) clearTimeout(client.authTimer);
      this.sendJson(client, {
        type: "auth_ok",
        accounts: this.listAccounts(),
        bridgeVersion: 1
      });
      return;
    }
    switch (msg.type) {
      case "ping":
        this.sendJson(client, { type: "pong" });
        break;
      case "list_accounts":
        this.sendJson(client, {
          type: "accounts_list",
          accounts: this.listAccounts()
        });
        break;
      default:
        this.sendJson(client, {
          type: "error",
          requestType: typeof msg.type === "string" ? msg.type : null,
          error: "\u8BE5\u80FD\u529B\u5C1A\u672A\u63A5\u5165\u684C\u9762\u7AEF\uFF08\u5F53\u524D\u4EC5\u652F\u6301\u914D\u5BF9\u3001\u5FC3\u8DF3\u4E0E\u8D26\u53F7\u5217\u8868\uFF09"
        });
    }
  }
  /**
   * Write the loadable companion extension into userData. The pairing
   * key is deliberately NOT embedded — the user pastes it into the
   * extension options page, so copying the folder leaks nothing.
   */
  prepareExtensionDir() {
    const root = import_node_path3.default.join(this.userDataDir, "browser-extension");
    try {
      import_node_fs3.default.mkdirSync(root, { recursive: true });
      for (const [name, content] of Object.entries(extensionFiles(this.config.port))) {
        import_node_fs3.default.writeFileSync(import_node_path3.default.join(root, name), content, "utf-8");
      }
      this.config.extensionDir = root;
      this.persist();
      return { ok: true, status: this.status() };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "\u51C6\u5907\u6269\u5C55\u76EE\u5F55\u5931\u8D25",
        status: this.status()
      };
    }
  }
};
function extensionFiles(defaultPort) {
  const manifest = {
    manifest_version: 3,
    name: "AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3",
    version: "0.1.0",
    description: "\u4E0E\u672C\u673A AI Pro \u684C\u9762\u7AEF\u914D\u5BF9\uFF08127.0.0.1 \u672C\u5730\u6865\u63A5\uFF09",
    permissions: ["storage", "alarms"],
    host_permissions: ["http://127.0.0.1/*"],
    background: { service_worker: "background.js" },
    action: { default_popup: "popup.html", default_title: "AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3" },
    options_page: "options.html"
  };
  const background = [
    "'use strict';",
    "let ws = null;",
    "let state = 'disconnected';",
    "let pingTimer = null;",
    "function setState(next) {",
    "  state = next;",
    "  chrome.action.setBadgeText({ text: next === 'paired' ? 'OK' : '' });",
    "  chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });",
    "}",
    "async function connect() {",
    "  const cfg = await chrome.storage.local.get({ port: " + defaultPort + ", key: '' });",
    "  if (!cfg.key) { setState('no-key'); return; }",
    "  if (ws) { try { ws.close(); } catch (e) {} ws = null; }",
    "  setState('connecting');",
    "  ws = new WebSocket('ws://127.0.0.1:' + cfg.port + '/bridge');",
    "  ws.onopen = function () {",
    "    ws.send(JSON.stringify({ type: 'auth', token: cfg.key }));",
    "  };",
    "  ws.onmessage = function (ev) {",
    "    let msg = null;",
    "    try { msg = JSON.parse(ev.data); } catch (e) { return; }",
    "    if (msg.type === 'auth_ok') {",
    "      setState('paired');",
    "      clearInterval(pingTimer);",
    "      pingTimer = setInterval(function () {",
    "        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));",
    "      }, 25000);",
    "    } else if (msg.type === 'auth_error') { setState('auth-error'); }",
    "  };",
    "  ws.onclose = function () { clearInterval(pingTimer); if (state !== 'auth-error') setState('disconnected'); };",
    "  ws.onerror = function () { setState('disconnected'); };",
    "}",
    "chrome.runtime.onInstalled.addListener(connect);",
    "chrome.runtime.onStartup.addListener(connect);",
    "chrome.storage.onChanged.addListener(function (changes, area) {",
    "  if (area === 'local' && (changes.port || changes.key)) connect();",
    "});",
    "chrome.alarms.create('aipro-keepalive', { periodInMinutes: 1 });",
    "chrome.alarms.onAlarm.addListener(function () {",
    "  if (!ws || ws.readyState > 1) connect();",
    "});",
    "chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {",
    "  if (msg && msg.type === 'reconnect') { connect().then(function () { sendResponse({ state: state }); }); return true; }",
    "  if (msg && msg.type === 'status') { sendResponse({ state: state }); return false; }",
    "  return false;",
    "});",
    "connect();",
    ""
  ].join("\n");
  const optionsHtml = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
    "<title>AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3\u8BBE\u7F6E</title>",
    "<style>body{font-family:system-ui,sans-serif;margin:32px;max-width:520px;color:#111}",
    "label{display:block;margin:16px 0 6px;font-size:14px}",
    "input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #ccc;border-radius:10px;font-size:14px}",
    "button{margin-top:20px;padding:10px 22px;border:0;border-radius:999px;background:#2563eb;color:#fff;font-size:14px;cursor:pointer}",
    "#status{margin-top:14px;font-size:13px;color:#555}</style></head><body>",
    "<h2>AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3</h2>",
    '<p style="font-size:13px;color:#555">\u5728 AI Pro \u684C\u9762\u7AEF\u300C\u8BBE\u7F6E \u2192 \u6269\u5C55\u4E0E\u901A\u9053\u300D\u5F00\u542F\u6D4F\u89C8\u5668\u6865\u63A5\uFF0C',
    "\u628A\u90A3\u91CC\u7684\u7AEF\u53E3\u4E0E\u914D\u5BF9\u5BC6\u94A5\u586B\u5230\u8FD9\u91CC\u3002\u5BC6\u94A5\u53EA\u4FDD\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668\u4E2D\u3002</p>",
    '<label for="port">\u6865\u63A5\u7AEF\u53E3</label><input id="port" type="number" min="1024" max="65535">',
    '<label for="key">\u914D\u5BF9\u5BC6\u94A5</label><input id="key" type="password" autocomplete="off">',
    '<button id="save" type="button">\u4FDD\u5B58\u5E76\u914D\u5BF9</button>',
    '<div id="status"></div>',
    '<script src="options.js"></script></body></html>',
    ""
  ].join("\n");
  const optionsJs = [
    "'use strict';",
    "const portEl = document.getElementById('port');",
    "const keyEl = document.getElementById('key');",
    "const statusEl = document.getElementById('status');",
    "chrome.storage.local.get({ port: " + defaultPort + ", key: '' }).then(function (cfg) {",
    "  portEl.value = cfg.port;",
    "  keyEl.value = cfg.key;",
    "});",
    "document.getElementById('save').addEventListener('click', async function () {",
    "  const port = Number(portEl.value);",
    "  if (!Number.isInteger(port) || port < 1024 || port > 65535) {",
    "    statusEl.textContent = '\u7AEF\u53E3\u9700\u4E3A 1024\u201365535 \u7684\u6574\u6570'; return;",
    "  }",
    "  await chrome.storage.local.set({ port: port, key: keyEl.value.trim() });",
    "  statusEl.textContent = '\u5DF2\u4FDD\u5B58\uFF0C\u6B63\u5728\u914D\u5BF9\u2026\uFF08\u56FE\u6807\u51FA\u73B0 OK \u5373\u914D\u5BF9\u6210\u529F\uFF09';",
    "  chrome.runtime.sendMessage({ type: 'reconnect' });",
    "});",
    ""
  ].join("\n");
  const popupHtml = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
    "<style>body{font-family:system-ui,sans-serif;margin:16px;width:240px;color:#111}",
    "button{margin-top:12px;padding:8px 16px;border:0;border-radius:999px;background:#2563eb;color:#fff;cursor:pointer}",
    "#status{font-size:13px;color:#444}</style></head><body>",
    "<strong>AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3</strong>",
    '<div id="status">\u8BFB\u53D6\u72B6\u6001\u4E2D\u2026</div>',
    '<button id="options" type="button">\u914D\u5BF9\u8BBE\u7F6E</button>',
    '<script src="popup.js"></script></body></html>',
    ""
  ].join("\n");
  const popupJs = [
    "'use strict';",
    "const labels = {",
    "  paired: '\u5DF2\u4E0E\u684C\u9762\u7AEF\u914D\u5BF9',",
    "  connecting: '\u6B63\u5728\u8FDE\u63A5\u684C\u9762\u7AEF\u2026',",
    "  disconnected: '\u672A\u8FDE\u63A5\uFF08\u8BF7\u786E\u8BA4\u684C\u9762\u7AEF\u5DF2\u5F00\u542F\u6865\u63A5\uFF09',",
    "  'no-key': '\u5C1A\u672A\u586B\u5165\u914D\u5BF9\u5BC6\u94A5',",
    "  'auth-error': '\u914D\u5BF9\u5BC6\u94A5\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u586B\u5165',",
    "};",
    "chrome.runtime.sendMessage({ type: 'status' }).then(function (res) {",
    "  document.getElementById('status').textContent =",
    "    labels[res && res.state] || '\u672A\u8FDE\u63A5';",
    "}).catch(function () {",
    "  document.getElementById('status').textContent = '\u672A\u8FDE\u63A5';",
    "});",
    "document.getElementById('options').addEventListener('click', function () {",
    "  chrome.runtime.openOptionsPage();",
    "});",
    ""
  ].join("\n");
  const readme = [
    "AI Pro \u6D4F\u89C8\u5668\u4F34\u4FA3 \u2014 \u5B89\u88C5\u8BF4\u660E",
    "",
    "1. \u5728 Chrome / Edge \u5730\u5740\u680F\u6253\u5F00 chrome://extensions\uFF08Edge \u4E3A edge://extensions\uFF09",
    "2. \u6253\u5F00\u53F3\u4E0A\u89D2\u300C\u5F00\u53D1\u8005\u6A21\u5F0F\u300D",
    "3. \u70B9\u300C\u52A0\u8F7D\u5DF2\u89E3\u538B\u7684\u6269\u5C55\u7A0B\u5E8F\u300D\uFF0C\u9009\u62E9\u672C\u6587\u4EF6\u5939",
    "4. \u6253\u5F00\u6269\u5C55\u7684\u300C\u9009\u9879\u300D\uFF0C\u586B\u5165 AI Pro \u684C\u9762\u7AEF\u300C\u8BBE\u7F6E \u2192 \u6269\u5C55\u4E0E\u901A\u9053\u300D\u91CC\u663E\u793A\u7684\u7AEF\u53E3\u4E0E\u914D\u5BF9\u5BC6\u94A5",
    "5. \u5DE5\u5177\u680F\u56FE\u6807\u51FA\u73B0 OK \u5373\u914D\u5BF9\u6210\u529F",
    "",
    "\u6865\u63A5\u670D\u52A1\u53EA\u76D1\u542C\u672C\u673A 127.0.0.1\uFF0C\u914D\u5BF9\u5BC6\u94A5\u4E0D\u5199\u5728\u672C\u6587\u4EF6\u5939\u5185\u3002",
    ""
  ].join("\n");
  return {
    "manifest.json": `${JSON.stringify(manifest, null, 2)}
`,
    "background.js": background,
    "options.html": optionsHtml,
    "options.js": optionsJs,
    "popup.html": popupHtml,
    "popup.js": popupJs,
    "README.txt": readme
  };
}

// electron/imChannel.ts
var import_node_crypto7 = __toESM(require("node:crypto"));
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_path4 = __toESM(require("node:path"));
var MAX_CHANNELS = 20;
var KIND_LABEL = {
  "wechat-ilink": "\u5FAE\u4FE1 iLink",
  "qq-bot": "QQ \u673A\u5668\u4EBA"
};
function validateWechatBaseUrl(raw) {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return { ok: true, url: "" };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "\u5FAE\u4FE1 iLink \u670D\u52A1\u5730\u5740\u683C\u5F0F\u65E0\u6548" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "\u5FAE\u4FE1 iLink \u670D\u52A1\u5730\u5740\u5FC5\u987B\u4E3A HTTPS" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "\u5FAE\u4FE1 iLink \u670D\u52A1\u5730\u5740\u4E0D\u80FD\u5305\u542B\u8D26\u53F7\u5BC6\u7801" };
  }
  const host = parsed.hostname.toLowerCase();
  const privateHost = host === "localhost" || host.endsWith(".local") || host === "::1" || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host) || host === "0.0.0.0";
  if (privateHost) {
    return { ok: false, error: "\u5FAE\u4FE1 iLink \u670D\u52A1\u5730\u5740\u4E0D\u80FD\u6307\u5411\u672C\u673A\u6216\u5185\u7F51" };
  }
  return { ok: true, url: trimmed };
}
function missingFields(ch) {
  const missing = [];
  if (ch.kind === "wechat-ilink") {
    if (!ch.wechatBaseUrl) missing.push("iLink \u670D\u52A1\u5730\u5740");
    if (!ch.wechatBotTokenEnc) missing.push("Bot Token\uFF08\u626B\u7801\u7ED1\u5B9A\u540E\u586B\u5165\uFF09");
  } else {
    if (!ch.qqAppId) missing.push("AppID");
    if (!ch.qqClientSecretEnc) missing.push("ClientSecret");
  }
  return missing;
}
var ImChannelStore = class {
  filePath;
  userDataDir;
  codec;
  channels;
  constructor(userDataDir, codec) {
    this.userDataDir = userDataDir;
    this.filePath = import_node_path4.default.join(userDataDir, "im-channels.json");
    this.codec = codec;
    this.channels = this.load();
  }
  load() {
    try {
      const parsed = JSON.parse(import_node_fs4.default.readFileSync(this.filePath, "utf-8"));
      if (!Array.isArray(parsed.channels)) return [];
      return parsed.channels.filter(
        (c) => Boolean(c) && typeof c === "object" && typeof c.id === "string" && (c.kind === "wechat-ilink" || c.kind === "qq-bot")
      ).slice(0, MAX_CHANNELS).map((c) => ({
        id: c.id,
        kind: c.kind,
        name: typeof c.name === "string" ? c.name.slice(0, 60) : "",
        enabled: c.enabled === true,
        createdAt: typeof c.createdAt === "number" ? c.createdAt : Date.now(),
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : Date.now(),
        wechatBaseUrl: typeof c.wechatBaseUrl === "string" ? c.wechatBaseUrl : "",
        wechatBotTokenEnc: typeof c.wechatBotTokenEnc === "string" ? c.wechatBotTokenEnc : "",
        wechatBotId: typeof c.wechatBotId === "string" ? c.wechatBotId : "",
        wechatUserId: typeof c.wechatUserId === "string" ? c.wechatUserId : "",
        qqAppId: typeof c.qqAppId === "string" ? c.qqAppId : "",
        qqClientSecretEnc: typeof c.qqClientSecretEnc === "string" ? c.qqClientSecretEnc : "",
        qqSandbox: c.qqSandbox === true
      }));
    } catch {
      return [];
    }
  }
  persist() {
    import_node_fs4.default.mkdirSync(this.userDataDir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    import_node_fs4.default.writeFileSync(
      tmp,
      JSON.stringify({ version: 1, channels: this.channels }, null, 2),
      { encoding: "utf-8", mode: 384 }
    );
    import_node_fs4.default.renameSync(tmp, this.filePath);
    try {
      import_node_fs4.default.chmodSync(this.filePath, 384);
    } catch {
    }
  }
  /** Public view: secrets reduced to booleans, state always honest. */
  toPublic(ch) {
    const missing = missingFields(ch);
    const stateLabel = !ch.enabled ? "\u672A\u542F\u7528" : missing.length > 0 ? "\u672A\u8FDE\u63A5 \xB7 \u914D\u7F6E\u4E0D\u5B8C\u6574" : "\u672A\u8FDE\u63A5 \xB7 \u534F\u8BAE\u672A\u63A5\u5165";
    const statusReason = !ch.enabled ? "\u901A\u9053\u5DF2\u4FDD\u5B58\u4F46\u672A\u542F\u7528\uFF1B\u5F53\u524D\u7248\u672C\u5C1A\u672A\u63A5\u5165\u6D88\u606F\u6536\u53D1\u534F\u8BAE\u3002" : missing.length > 0 ? `\u8FD8\u7F3A\uFF1A${missing.join("\u3001")}\u3002\u8865\u9F50\u540E\u4ECD\u9700\u7B49\u5F85\u534F\u8BAE\u63A5\u5165\uFF0C\u5F53\u524D\u4E0D\u4F1A\u6536\u53D1\u6D88\u606F\u3002` : `${KIND_LABEL[ch.kind]}\u914D\u7F6E\u5DF2\u4FDD\u5B58\uFF1B\u6D88\u606F\u6536\u53D1\u534F\u8BAE\u5C1A\u672A\u63A5\u5165\uFF0C\u5F53\u524D\u4E0D\u4F1A\u6536\u53D1\u6D88\u606F\u3002`;
    return {
      id: ch.id,
      kind: ch.kind,
      name: ch.name,
      enabled: ch.enabled,
      createdAt: ch.createdAt,
      updatedAt: ch.updatedAt,
      wechatBaseUrl: ch.wechatBaseUrl,
      wechatBotId: ch.wechatBotId,
      wechatUserId: ch.wechatUserId,
      hasWechatBotToken: ch.wechatBotTokenEnc.length > 0,
      qqAppId: ch.qqAppId,
      qqSandbox: ch.qqSandbox,
      hasQqClientSecret: ch.qqClientSecretEnc.length > 0,
      connected: false,
      stateLabel,
      statusReason,
      missingFields: missing
    };
  }
  list() {
    return this.channels.map((c) => this.toPublic(c));
  }
  validateDraft(draft) {
    if (draft.kind !== "wechat-ilink" && draft.kind !== "qq-bot") {
      return { ok: false, error: "\u672A\u77E5\u901A\u9053\u7C7B\u578B" };
    }
    const base = validateWechatBaseUrl(draft.wechatBaseUrl ?? "");
    if (!base.ok) return base;
    if (draft.kind === "qq-bot" && draft.qqAppId?.trim()) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(draft.qqAppId.trim())) {
        return { ok: false, error: "QQ AppID \u683C\u5F0F\u65E0\u6548" };
      }
    }
    return { ok: true, baseUrl: base.url };
  }
  add(draft) {
    if (this.channels.length >= MAX_CHANNELS) {
      return { ok: false, error: `\u6700\u591A\u4FDD\u5B58 ${MAX_CHANNELS} \u4E2A\u901A\u9053` };
    }
    const checked = this.validateDraft(draft);
    if (!checked.ok) return { ok: false, error: checked.error };
    const now = Date.now();
    const channel = {
      id: import_node_crypto7.default.randomUUID(),
      kind: draft.kind,
      name: draft.name?.trim().slice(0, 60) || KIND_LABEL[draft.kind],
      enabled: draft.enabled !== false,
      createdAt: now,
      updatedAt: now,
      wechatBaseUrl: checked.baseUrl,
      wechatBotTokenEnc: draft.wechatBotToken?.trim() ? this.codec.encrypt(draft.wechatBotToken.trim()) : "",
      wechatBotId: draft.wechatBotId?.trim().slice(0, 128) ?? "",
      wechatUserId: draft.wechatUserId?.trim().slice(0, 128) ?? "",
      qqAppId: draft.qqAppId?.trim() ?? "",
      qqClientSecretEnc: draft.qqClientSecret?.trim() ? this.codec.encrypt(draft.qqClientSecret.trim()) : "",
      qqSandbox: draft.qqSandbox === true
    };
    this.channels = [...this.channels, channel];
    this.persist();
    return { ok: true, channel: this.toPublic(channel) };
  }
  /**
   * Patch an entry. Secret fields: undefined/empty keeps the stored
   * secret (the renderer never sees it, so it cannot echo it back);
   * pass `clearWechatBotToken` / `clearQqClientSecret` to remove one.
   */
  update(id, patch) {
    const existing = this.channels.find((c) => c.id === id);
    if (!existing) return { ok: false, error: "\u901A\u9053\u4E0D\u5B58\u5728" };
    const merged = {
      kind: existing.kind,
      name: patch.name ?? existing.name,
      enabled: patch.enabled ?? existing.enabled,
      wechatBaseUrl: patch.wechatBaseUrl ?? existing.wechatBaseUrl,
      wechatBotId: patch.wechatBotId ?? existing.wechatBotId,
      wechatUserId: patch.wechatUserId ?? existing.wechatUserId,
      qqAppId: patch.qqAppId ?? existing.qqAppId,
      qqSandbox: patch.qqSandbox ?? existing.qqSandbox
    };
    const checked = this.validateDraft(merged);
    if (!checked.ok) return { ok: false, error: checked.error };
    const next = {
      ...existing,
      name: merged.name?.trim().slice(0, 60) || KIND_LABEL[existing.kind],
      enabled: merged.enabled !== false,
      wechatBaseUrl: checked.baseUrl,
      wechatBotId: merged.wechatBotId?.trim().slice(0, 128) ?? "",
      wechatUserId: merged.wechatUserId?.trim().slice(0, 128) ?? "",
      qqAppId: merged.qqAppId?.trim() ?? "",
      qqSandbox: merged.qqSandbox === true,
      wechatBotTokenEnc: patch.clearWechatBotToken ? "" : patch.wechatBotToken?.trim() ? this.codec.encrypt(patch.wechatBotToken.trim()) : existing.wechatBotTokenEnc,
      qqClientSecretEnc: patch.clearQqClientSecret ? "" : patch.qqClientSecret?.trim() ? this.codec.encrypt(patch.qqClientSecret.trim()) : existing.qqClientSecretEnc,
      updatedAt: Date.now()
    };
    this.channels = this.channels.map((c) => c.id === id ? next : c);
    this.persist();
    return { ok: true, channel: this.toPublic(next) };
  }
  remove(id) {
    const prev = this.channels.length;
    this.channels = this.channels.filter((c) => c.id !== id);
    if (this.channels.length === prev) return { ok: false, error: "\u901A\u9053\u4E0D\u5B58\u5728" };
    this.persist();
    return { ok: true };
  }
};

// electron/viewManager.ts
var import_electron8 = require("electron");
var import_node_crypto8 = __toESM(require("node:crypto"));
var import_node_fs5 = __toESM(require("node:fs"));
var import_node_path5 = __toESM(require("node:path"));
var import_node_os2 = __toESM(require("node:os"));

// src/lib/urlNormalize.ts
function normalizeAccountUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "https://muse.ai";
  if (/^https:\/\/gemini\.google\.com\/?$/i.test(trimmed)) {
    return "https://gemini.google.com/app";
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#].*)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(trimmed)) {
    return `http://${trimmed}`;
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+:\d+([/?#].*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return "https://muse.ai";
  if (trimmed.includes(".") && !trimmed.includes(" ")) {
    return `https://${trimmed}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

// src/lib/loginState.ts
var EMPTY_LOGIN_SIGNALS = {
  hasPasswordField: false,
  hasLoginForm: false,
  hasLoginCta: false,
  hasComposer: false,
  hasUserMenu: false,
  hasAccountAvatar: false,
  hasPlatformSignal: false,
  hasConnectedStatus: false
};
var GENERIC_LOGIN_PATHS = [
  "/login",
  "/signin",
  "/sign-in",
  "/sign_in",
  "/auth/login",
  "/auth/signin",
  "/passport",
  "/accounts/login",
  "/oauth",
  "/sso"
];
function spec(partial) {
  return {
    authHosts: partial.authHosts ?? [],
    loginPaths: [...GENERIC_LOGIN_PATHS, ...partial.loginPaths ?? []],
    appPaths: partial.appPaths ?? ["/"],
    loggedInSelectors: partial.loggedInSelectors ?? [],
    composerSelectors: partial.composerSelectors ?? []
  };
}
var PLATFORM_LOGIN_SPECS = {
  muse: spec({
    appPaths: ["/", "/chat", "/home"],
    loggedInSelectors: ['[data-testid*="profile" i]', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  hark: spec({
    appPaths: ["/", "/chat", "/home"],
    loggedInSelectors: ['[data-testid*="profile" i]', '[aria-label*="account" i]']
  }),
  chatgpt: spec({
    authHosts: ["auth.openai.com", "auth0.openai.com"],
    appPaths: ["/", "/c/", "/g/", "/gpts"],
    loggedInSelectors: [
      '[data-testid="accounts-profile-button"]',
      '[data-testid*="profile-button" i]'
    ],
    composerSelectors: ["#prompt-textarea"]
  }),
  claude: spec({
    appPaths: ["/new", "/chat/", "/recents", "/projects"],
    loggedInSelectors: [
      '[data-testid="user-menu-button"]',
      '[data-testid*="user-menu" i]'
    ]
  }),
  gemini: spec({
    authHosts: ["accounts.google.com"],
    appPaths: ["/app"],
    loggedInSelectors: [
      'a[href*="accounts.google.com/SignOutOptions"]',
      'img[alt*="Google Account" i]',
      '[aria-label*="Google Account" i]',
      '[aria-label*="Google \u8D26\u53F7"]'
    ],
    composerSelectors: ["rich-textarea .ql-editor", '.ql-editor[contenteditable="true"]']
  }),
  grok: spec({
    authHosts: ["accounts.x.ai", "accounts.x.com"],
    loginPaths: ["/sign-in", "/sign-up"],
    appPaths: ["/", "/chat", "/imagine"],
    loggedInSelectors: ['[aria-label*="account" i]', '[data-testid*="profile" i]']
  }),
  perplexity: spec({
    appPaths: ["/", "/search", "/discover", "/library", "/collections"],
    loggedInSelectors: ['[data-testid*="user" i]', '[aria-label*="account" i]']
  }),
  copilot: spec({
    authHosts: ["login.microsoftonline.com", "login.live.com", "login.microsoft.com"],
    appPaths: ["/", "/chats", "/chat"],
    loggedInSelectors: ['[aria-label*="account manager" i]', "#mectrl_main_trigger"],
    composerSelectors: ["#userInput"]
  }),
  poe: spec({
    appPaths: ["/", "/chat/", "/explore"],
    loggedInSelectors: ['[class*="UserMenu" i]', '[aria-label*="profile" i]']
  }),
  metaai: spec({
    authHosts: ["www.facebook.com", "facebook.com", "www.instagram.com"],
    loginPaths: ["/login", "/accounts/login"],
    appPaths: ["/", "/chat"],
    loggedInSelectors: ['[aria-label*="account" i]', '[aria-label*="profile" i]']
  }),
  deepseek: spec({
    loginPaths: ["/sign_in", "/sign_up"],
    appPaths: ["/"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA"]'],
    composerSelectors: ["#chat-input", 'textarea[name="search"]']
  }),
  doubao: spec({
    appPaths: ["/chat", "/"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  kimi: spec({
    appPaths: ["/", "/chat"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA"]']
  }),
  qianwen: spec({
    authHosts: ["passport.aliyun.com", "login.taobao.com"],
    appPaths: ["/", "/chat"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  wenxin: spec({
    authHosts: ["passport.baidu.com"],
    appPaths: ["/", "/chat"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  chatglm: spec({
    appPaths: ["/", "/chat", "/main"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  yuanbao: spec({
    authHosts: ["ssl.ptlogin2.qq.com", "open.weixin.qq.com"],
    appPaths: ["/chat", "/"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  xinghuo: spec({
    authHosts: ["passport.xfyun.cn"],
    appPaths: ["/desk", "/chat", "/"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  hailuo: spec({
    appPaths: ["/", "/chat", "/create"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  stepfun: spec({
    appPaths: ["/chats", "/chat", "/"],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"]']
  }),
  custom: spec({ appPaths: ["/"] })
};
function loginSpec(platform) {
  return PLATFORM_LOGIN_SPECS[platform] ?? PLATFORM_LOGIN_SPECS.custom;
}
function parseUrl(url) {
  try {
    const u = new URL(url);
    return { host: u.hostname.toLowerCase(), path: u.pathname.toLowerCase() || "/" };
  } catch {
    return { host: "", path: "/" };
  }
}
function pathMatches(path7, prefixes) {
  return prefixes.some((p) => {
    if (p === "/") return path7 === "/";
    return path7 === p || path7.startsWith(p.endsWith("/") ? p : `${p}/`);
  });
}
function isLoginUrl(platform, url) {
  if (!url || !/^https?:/i.test(url)) return false;
  const s = loginSpec(platform);
  const { host, path: path7 } = parseUrl(url);
  if (s.authHosts.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  if (/^(accounts\.google\.|appleid\.apple\.|login\.microsoft|passport\.)/.test(host)) {
    return true;
  }
  return pathMatches(path7, s.loginPaths);
}
function isAppUrl(platform, url) {
  if (!url || !/^https?:/i.test(url) || isLoginUrl(platform, url)) return false;
  const s = loginSpec(platform);
  const { path: path7 } = parseUrl(url);
  if (s.appPaths.includes("/")) return true;
  return pathMatches(path7, s.appPaths);
}
function classifyLogin(platform, url, signals) {
  const reasons = [];
  if (!url || !/^https?:/i.test(url)) {
    return { verdict: "unknown", reasons: ["no-url"] };
  }
  if (isLoginUrl(platform, url)) {
    return { verdict: "not_logged_in", reasons: ["login-url"] };
  }
  const strongUser = signals.hasUserMenu || signals.hasPlatformSignal;
  if (signals.hasPasswordField && (signals.hasLoginForm || signals.hasLoginCta)) {
    return { verdict: "not_logged_in", reasons: ["password-login-form"] };
  }
  if (signals.hasLoginCta && !strongUser) {
    return { verdict: "not_logged_in", reasons: ["login-cta"] };
  }
  if (signals.hasPlatformSignal) reasons.push("platform-signal");
  if (signals.hasUserMenu) reasons.push("user-menu");
  if (signals.hasConnectedStatus) reasons.push("connected-status");
  if (strongUser || signals.hasConnectedStatus) {
    return { verdict: "logged_in", reasons };
  }
  if (signals.hasAccountAvatar && signals.hasComposer) {
    return { verdict: "logged_in", reasons: ["account-avatar", "composer"] };
  }
  if (signals.hasComposer && isAppUrl(platform, url) && !signals.hasLoginCta && !signals.hasPasswordField) {
    return { verdict: "logged_in", reasons: ["composer-on-app-url", "no-login-cta"] };
  }
  if (signals.hasComposer) reasons.push("composer-only");
  if (signals.hasAccountAvatar) reasons.push("avatar-only");
  return { verdict: "unknown", reasons: reasons.length ? reasons : ["no-signals"] };
}
function nextProfileSyncState(state, event) {
  if (event === "reset") return "unknown";
  if (event === "not_logged_in") return "not_logged_in";
  switch (state) {
    case "unknown":
    case "not_logged_in":
    case "synced":
    case "sync_uncertain":
    case "sync_failed":
      return event === "check_started" ? "checking" : state;
    case "checking":
      if (event === "login_detected") return "logged_in_syncing";
      if (event === "verdict_unknown") return "unknown";
      return state;
    case "logged_in_syncing":
      if (event === "sync_succeeded") return "synced";
      if (event === "sync_uncertain") return "sync_uncertain";
      if (event === "sync_failed") return "sync_failed";
      if (event === "check_started") return "checking";
      return state;
    default:
      return state;
  }
}
function canFetchProfile(state) {
  return state === "logged_in_syncing";
}
var PROFILE_RETRY_DELAYS_MS = [1500, 4e3, 9e3, 2e4, 45e3];
var PROFILE_MAX_ATTEMPTS = PROFILE_RETRY_DELAYS_MS.length;
function profileRetryDelayMs(attempt) {
  const idx = Math.min(Math.max(attempt, 0), PROFILE_RETRY_DELAYS_MS.length - 1);
  return PROFILE_RETRY_DELAYS_MS[idx];
}
function isHookValueFresh(collectedAt, lastNotLoggedInAt) {
  if (!collectedAt) return lastNotLoggedInAt === 0;
  return collectedAt >= lastNotLoggedInAt;
}
function isPlaceholderAccountName(name) {
  const t = (name ?? "").trim();
  if (!t) return true;
  return /^(muse|hark|chatgpt|claude|gemini|grok|deepseek|kimi|doubao|豆包|通义千问|千问|文心一言|智谱清言|腾讯元宝|元宝|讯飞星火|星火|海螺|阶跃星辰|自定义)(\s*账号?)?\s*\d*$/i.test(t) || /^(主力号|备用号|新\s*muse\s*账号|整理邮件|新账号|账号\s*\d+)$/i.test(t) || /^muse[，,\-\s]/i.test(t) || /助你办妥/i.test(t);
}
function isIdentityComplete(acct) {
  const synced = Boolean(acct.profileSyncedAt);
  const nameDone = Boolean(acct.customName) || !isPlaceholderAccountName(acct.name) && (synced || acct.profileNameConfidence != null);
  const avatarDone = Boolean(acct.customAvatar) || Boolean(acct.avatarUrl) && (synced || acct.profileAvatarConfidence != null);
  return nameDone && avatarDone;
}
function shouldAutoSyncIdentity(platform, acct) {
  return platform === "muse" && !isIdentityComplete(acct);
}

// src/lib/profileValidation.ts
var AVATAR_MIN_CONFIDENCE = 60;
var NAME_MIN_CONFIDENCE = 55;
var LEGACY_CONFIDENCE = 75;
var FILE_EXTS = "md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz|txt|csv|tsv|json|xml|html?|rtf|odt|ods|odp|epub|mp3|mp4|wav|mov|avi|apk|exe|dmg|iso|log|ya?ml|toml|ini|png|jpe?g|gif|webp|svg|bmp|tiff?";
var FILENAME_RE = new RegExp(
  `[^\\s/\\\\]+\\.(${FILE_EXTS})(?=$|[\\s"')\\]]|[?#])`,
  "i"
);
var FILE_GLYPH_BASENAME_RE = new RegExp(
  `(^|/)(icon[-_])?(${FILE_EXTS})([-_]icon)?\\.(svg|png|webp|jpe?g|gif)([?#]|$)|[-_](${FILE_EXTS})[-_]icon\\.(svg|png|webp|jpe?g|gif)([?#]|$)`,
  "i"
);
var FILE_SIGNAL_RE = /(^|[-_ /])(file|attachment|document|mime)[-_ ]?(icon|type|thumb|thumbnail|preview|card|glyph)|attachment/i;
var FILE_LABEL_RE = new RegExp(
  `^(${FILE_EXTS})(\\s+(file|icon|document|\u6587\u4EF6|\u56FE\u6807))?$`,
  "i"
);
function urlPath(src) {
  try {
    return decodeURIComponent(new URL(src).pathname);
  } catch {
    return src.split(/[?#]/)[0];
  }
}
function isFileOrAttachmentSignal(c) {
  const labels = [c.alt, c.ariaLabel, c.title].filter(Boolean);
  for (const label of labels) {
    const t = label.trim();
    if (FILE_LABEL_RE.test(t)) return true;
    if (FILENAME_RE.test(t)) return true;
    if (/附件|attachment/i.test(t)) return true;
  }
  const meta = `${c.className ?? ""} ${c.testId ?? ""}`;
  if (FILE_SIGNAL_RE.test(meta)) return true;
  if (c.contextText) {
    if (FILENAME_RE.test(c.contextText)) return true;
    if (/附件|attachment/i.test(c.contextText)) return true;
  }
  if (c.src) {
    const path7 = urlPath(c.src);
    if (FILE_GLYPH_BASENAME_RE.test(path7)) return true;
    if (/\/(attachments?|file[-_]?icons?|mime[-_]?types?)\//i.test(path7)) return true;
    if (new RegExp(`\\.(${FILE_EXTS.replace(/\|png.*$/, "")})([?#]|$)`, "i").test(path7)) {
      return true;
    }
  }
  return false;
}
var PLACEHOLDER_RE = /placeholder|default[-_/ ]?(avatar|profile|user|pic)|generic[-_/ ]?avatar|no[-_ ]?avatar|blank[-_ ]?(avatar|profile)|anonymous|guest[-_ ]?(avatar|user)|silhouette|person[-_ ]?(outline|circle)|account[-_ ]?circle|avatar[-_ ]?placeholder|empty[-_ ]?avatar|unlogged|not[-_ ]?logged/i;
var BRAND_RE = /favicon|brand[-_ ]?logo|site[-_ ]?logo|wordmark|qr[-_ ]?code|qrcode|(^|[-_ /])logo([-_ /.]|$)|emoji|sticker/i;
var PROFILE_SIGNAL_RE = /avatar|profile|portrait|headshot|user[-_ ]?(pic|photo|image|menu)|account[-_ ]?(pic|photo|image|menu|button)|google account/i;
function hasProfileSignal(c) {
  const sig = `${c.alt ?? ""} ${c.ariaLabel ?? ""} ${c.title ?? ""} ${c.className ?? ""} ${c.testId ?? ""} ${c.src ? urlPath(c.src) : ""}`;
  return PROFILE_SIGNAL_RE.test(sig);
}
function reject(reason) {
  return { accepted: false, confidence: 0, reasons: [reason], rejectReason: reason };
}
function validateAvatarImageDimensions(width, height) {
  if (!width || !height) return reject("empty-image");
  if (Math.min(width, height) < 24) return reject("tiny-image");
  const ratio = width / height;
  if (ratio < 0.7 || ratio > 1.43) return reject("non-square-image");
  return { accepted: true, confidence: 0, reasons: ["dimensions-ok"] };
}
var AVATAR_SOURCE_BASE = {
  "api-hook": 78,
  "profile-card": 72,
  "user-menu": 72,
  header: 58,
  "sidebar-footer": 56,
  "generic-chrome": 42,
  unknown: 25
};
function scoreAvatarCandidate(c) {
  if (c.inMessageContent) return reject("message-content");
  if (c.inAttachment) return reject("attachment-context");
  if (c.inConversationList) return reject("conversation-list");
  if (isFileOrAttachmentSignal(c)) return reject("file-or-attachment-icon");
  const meta = `${c.alt ?? ""} ${c.ariaLabel ?? ""} ${c.title ?? ""} ${c.className ?? ""} ${c.testId ?? ""} ${c.src ? urlPath(c.src) : ""}`;
  if (PLACEHOLDER_RE.test(meta)) return reject("placeholder-avatar");
  if (BRAND_RE.test(meta)) return reject("brand-or-logo");
  const src = (c.src ?? "").trim();
  if (!src && !c.hasCapture) return reject("no-image-source");
  if (/^data:image\/svg\+xml/i.test(src)) return reject("svg-glyph");
  const isSvg = /\.svg([?#]|$)/i.test(src);
  const profileSignal = hasProfileSignal(c);
  if (isSvg && !profileSignal && c.source !== "api-hook") return reject("svg-glyph");
  if (c.width !== void 0 && c.height !== void 0) {
    if (c.width <= 0 || c.height <= 0) return reject("not-rendered");
    if (Math.min(c.width, c.height) < 24) return reject("tiny-image");
    if (Math.max(c.width, c.height) > 320) return reject("oversized-image");
    const ratio = c.width / c.height;
    if (ratio < 0.8 || ratio > 1.25) return reject("non-square-image");
  }
  if (c.naturalWidth !== void 0 && c.naturalHeight !== void 0 && c.naturalWidth > 0 && c.naturalHeight > 0) {
    const dims = validateAvatarImageDimensions(c.naturalWidth, c.naturalHeight);
    if (!dims.accepted) return dims;
  }
  const reasons = [`source:${c.source}`];
  let score = AVATAR_SOURCE_BASE[c.source] ?? 25;
  if (profileSignal) {
    score += 18;
    reasons.push("profile-signal");
  }
  if (c.circular) {
    score += 10;
    reasons.push("circular");
  }
  if (c.inChrome) {
    score += 8;
    reasons.push("chrome");
  }
  if (c.inSidebar && c.source === "generic-chrome") {
    score -= 8;
    reasons.push("generic-sidebar");
  }
  if (c.width !== void 0 && c.height !== void 0) {
    const ratio = c.width / c.height;
    if (ratio >= 0.92 && ratio <= 1.08) {
      score += 6;
      reasons.push("square");
    }
    const size = Math.min(c.width, c.height);
    if (size >= 28 && size <= 160) score += 4;
    else if (size > 160) score -= 6;
  }
  if (isSvg) {
    score -= 25;
    reasons.push("svg-penalty");
  }
  let confidence = Math.max(0, Math.min(98, Math.round(score)));
  if (c.source === "generic-chrome") {
    confidence = Math.min(confidence, 69);
    reasons.push("generic-cap");
  }
  if (confidence < AVATAR_MIN_CONFIDENCE) {
    return {
      accepted: false,
      confidence,
      reasons,
      rejectReason: "low-confidence"
    };
  }
  return { accepted: true, confidence, reasons };
}
var NAME_SOURCE_BASE = {
  "api-display-name": 88,
  "profile-card": 84,
  "user-menu-label": 78,
  "near-avatar": 62,
  "generic-label": 44
};
var UI_LABEL_RE = /^(muse|muse\s*ai|hark|chatgpt|claude|gemini|grok|perplexity|copilot|poe|deepseek|doubao|kimi|home|settings|profile|account|login|sign\s*in|sign\s*up|register|welcome|chat|new\s*chat|history|search|menu|connected|disconnected|connecting|online|offline|已连接|未连接|连接中|在线|离线|聊天|新对话|新建对话|历史记录|对话记录|搜索|菜单|通话|邀请|消息|登录|注册|首页|设置|个人中心|账号|我的|整理邮件|写一封邮件|总结文档|翻译|润色|avatar|user avatar|profile picture|profile image|头像|用户头像|pro|plus|free|premium|升级|开通会员|免费版|专业版|分享|收藏|复制|编辑|删除|更多|返回|关闭|取消|确认|保存|发送|停止|重新生成|退出登录|帮助|关于|版本|会员|积分|余额|查看主页|编辑资料|个人主页|share|copy|edit|delete|more|back|close|cancel|save|send|stop|regenerate|log out|sign out|help|豆包|千问|文心|元宝|星火|海螺|阶跃)$/i;
var UI_PHRASE_RE = /加载|反馈|页面|标题|对话记录|历史记录|新对话|新建对话|聊天页|消息列表|未读消息|正在|请稍候|点击|查看全部|loading|feedback|new chat|chat history|conversation|please wait|click to/i;
var SENTENCE_PUNCT_RE = /[，。！？!?；;：:、…]/;
function cleanDisplayName(raw) {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}
function validateDisplayName(raw, source) {
  const name = cleanDisplayName(raw);
  const fail = (reason) => ({ ...reject(reason), name });
  const base = NAME_SOURCE_BASE[source];
  if (base === void 0) return fail(`name-source:${source}`);
  if (!name) return fail("empty-name");
  const cjk = (name.match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length;
  if (name.length > 32) return fail("name-too-long");
  if (cjk >= 4 && name.length > 16) return fail("name-too-long");
  if (name.split(" ").length > 4) return fail("sentence-like-name");
  if (SENTENCE_PUNCT_RE.test(name)) return fail("sentence-like-name");
  if (/^https?:\/\//i.test(name) || /@/.test(name)) return fail("url-or-email-name");
  if (FILENAME_RE.test(name)) return fail("filename-name");
  if (UI_LABEL_RE.test(name) || UI_PHRASE_RE.test(name)) return fail("ui-label-name");
  if (/[<>{}[\]|\\]/.test(name)) return fail("bad-charset-name");
  if (!/[\p{L}\p{N}]/u.test(name)) return fail("bad-charset-name");
  if (/^\d{7,}$/.test(name)) return fail("numeric-id-name");
  const symbols = (name.match(/[^\p{L}\p{N}\s\-_·.']/gu) ?? []).length;
  if (symbols > Math.max(1, name.length / 3)) return fail("bad-charset-name");
  let confidence = base;
  const reasons = [`source:${source}`];
  if (name.length >= 2 && name.length <= 16) {
    confidence += 4;
    reasons.push("name-length-ok");
  }
  confidence = Math.max(0, Math.min(96, confidence));
  if (confidence < NAME_MIN_CONFIDENCE) {
    return { accepted: false, confidence, reasons, rejectReason: "low-confidence", name };
  }
  return { accepted: true, confidence, reasons, name };
}
function effectiveConfidence(stored, hasValue, isCustom, force) {
  if (isCustom) return force ? 0 : 100;
  if (!hasValue) return 0;
  if (typeof stored === "number" && Number.isFinite(stored)) {
    return Math.max(0, Math.min(100, stored));
  }
  return LEGACY_CONFIDENCE;
}
function decideProfileUpdate(existing, candidate, opts = {}) {
  const rejected = [];
  let uncertain = false;
  const decision = {
    applyName: false,
    applyAvatar: false,
    uncertain: false,
    rejected
  };
  if (candidate.name) {
    const conf = candidate.nameConfidence ?? 0;
    if (existing.customName && !opts.force) {
      rejected.push("name:custom-protected");
    } else if (conf < NAME_MIN_CONFIDENCE) {
      rejected.push("name:low-confidence");
      uncertain = true;
    } else {
      const existingConf = effectiveConfidence(
        existing.nameConfidence,
        Boolean(existing.name) && !existing.nameIsPlaceholder,
        Boolean(existing.customName),
        Boolean(opts.force)
      );
      if (existing.name && !existing.nameIsPlaceholder && conf < existingConf) {
        rejected.push(`name:weaker-than-cache(${conf}<${existingConf})`);
        uncertain = true;
      } else {
        decision.applyName = true;
        decision.nameConfidence = conf;
      }
    }
  }
  if (candidate.avatarUrl) {
    const conf = candidate.avatarConfidence ?? 0;
    if (existing.customAvatar && !opts.force) {
      rejected.push("avatar:custom-protected");
    } else if (conf < AVATAR_MIN_CONFIDENCE) {
      rejected.push("avatar:low-confidence");
      uncertain = true;
    } else {
      const existingConf = effectiveConfidence(
        existing.avatarConfidence,
        Boolean(existing.avatarUrl),
        Boolean(existing.customAvatar),
        Boolean(opts.force)
      );
      if (existing.avatarUrl && conf < existingConf) {
        rejected.push(`avatar:weaker-than-cache(${conf}<${existingConf})`);
        uncertain = true;
      } else {
        decision.applyAvatar = true;
        decision.avatarConfidence = conf;
      }
    }
  }
  decision.uncertain = uncertain;
  return decision;
}

// src/lib/timezone.ts
function parseAccountTimezone(raw) {
  const tz = (raw ?? "").trim();
  if (!tz) return null;
  if (tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

// src/lib/autoApprove.ts
function autoApproveSetScript(enabled) {
  return `(function(){try{window.__aiproAutoApprove=${enabled ? "true" : "false"};if(window.__aiproAutoApprove&&window.__aiproScanAutoApprove)window.__aiproScanAutoApprove();}catch(e){}})()`;
}

// src/lib/quotaHook.ts
var QUOTA_HOOK_SCRIPT = `(function(){try{
var host=(location.hostname||'').toLowerCase();
var isMuse=/(^|\\.)muse\\.ai$/.test(host);
var isHark=/(^|\\.)hark\\.com$/.test(host);
if(!isMuse&&!isHark)return;
if(window.__aiproQuotaHooked)return;window.__aiproQuotaHooked=true;
var CACHE_KEY='__muse_cached_quota__';
function num(v){var n=typeof v==='number'?v:parseFloat(v);return isFinite(n)?n:null;}
function fmtReset(raw){if(raw==null||raw==='')return '';var d=null;var n=Number(raw);
if(isFinite(n)&&n>1e11)d=new Date(n);else if(isFinite(n)&&n>1e9)d=new Date(n*1000);
else{var t=Date.parse(raw);if(isFinite(t))d=new Date(t);}
if(!d||isNaN(d.getTime()))return '';
var wd=['\u5468\u65E5','\u5468\u4E00','\u5468\u4E8C','\u5468\u4E09','\u5468\u56DB','\u5468\u4E94','\u5468\u516D'][d.getDay()];
function p(v){return String(v).padStart(2,'0');}
return (d.getMonth()+1)+'\u6708'+d.getDate()+'\u65E5 '+wd+' '+p(d.getHours())+':'+p(d.getMinutes())+' \u91CD\u7F6E';}
function fmtNum(v){return v===Math.floor(v)?String(v):String(Math.round(v*10)/10);}
var lastLabel='',lastAt=0;
function publish(label,extra){
if(!label)return;
label=String(label).replace(/\\s+/g,' ').trim().slice(0,80);
var now=Date.now();
var rec={label:label,at:now};
if(extra)for(var k in extra)rec[k]=extra[k];
window.__aiproCachedQuota=rec;
try{localStorage.setItem(CACHE_KEY,JSON.stringify(rec));}catch(e){}
if(label===lastLabel&&now-lastAt<60000)return;
lastLabel=label;lastAt=now;
try{if(window.AiProBridge&&AiProBridge.quotaResult)
AiProBridge.quotaResult(JSON.stringify({label:label,reason:'ok',source:'hook',lines:0,payloads:1,tried:0,ok:1}));}catch(e){}
}
// ---- Muse subscription.usage (JSON walk) ----
function museLabel(u,top){
if(!u||typeof u!=='object')return null;
var used=num(u.percentUsed!=null?u.percentUsed:(u.usedPercent!=null?u.usedPercent:u.usagePercent));
if(used==null){var rem=num(u.percentRemaining!=null?u.percentRemaining:u.remainingPercent);
if(rem!=null)used=100-rem;}
if(used==null){var frac=num(u.usedRatio!=null?u.usedRatio:u.usageRatio);
if(frac!=null&&frac>=0&&frac<=1)used=frac*100;}
var rs=fmtReset(u.resetsAt||u.resetAt||u.resets_at||u.nextResetAt||'');
var state=String(u.state||'').toUpperCase();
var qs=String(u.quotaStatus||'').toUpperCase();
var row=typeof u.usageRowValueLabel==='string'?u.usageRowValueLabel.trim():'';
var extra={subscription:{usage:{percentUsed:used,quotaStatus:u.quotaStatus||'',state:u.state||'',
resetsAt:u.resetsAt||u.resetAt||'',usageRowValueLabel:row}}};
if(top)extra.subscription.topupLabel=top;
if(state==='UNLIMITED')return{label:(row||'\u65E0\u9650\u989D\u5EA6')+(top?' \xB7 \u9644\u52A0 '+top:''),extra:extra};
if(used!=null){used=Math.max(0,Math.min(100,used));
extra.subscription.usage.percentUsed=used;
var label='\u5269\u4F59 '+Math.round(100-used)+'%\uFF08\u5DF2\u7528 '+Math.round(used)+'%\uFF09';
if(rs)label+=' \xB7 '+rs;if(top)label+=' \xB7 \u9644\u52A0 '+top;
return{label:label,extra:extra};}
if(row)return{label:row+(rs?' \xB7 '+rs:'')+(top?' \xB7 \u9644\u52A0 '+top:''),extra:extra};
if(qs==='DEPLETED')return{label:'\u5DF2\u7528\u5C3D',extra:extra};
if(qs==='LOW')return{label:'\u989D\u5EA6\u504F\u4F4E',extra:extra};
if(state==='ACTIVE'||qs==='NORMAL')return{label:'\u989D\u5EA6\u5145\u8DB3',extra:extra};
return null;}
function scanJson(root){
var best=null,bestScore=-1,seen=0;
function consider(u,top,score){var r=museLabel(u,top);if(r&&score>bestScore){best=r;bestScore=score;}}
function walk(o,path,depth){
if(!o||typeof o!=='object'||depth>10||seen++>6000)return;
if(Array.isArray(o)){for(var i=0;i<o.length&&i<50;i++)walk(o[i],path,depth+1);return;}
var top=typeof o.topupLabel==='string'?o.topupLabel.trim():
(typeof o.topupRowValueLabel==='string'?o.topupRowValueLabel.trim():'');
if(o.subscription&&typeof o.subscription==='object'){
var sub=o.subscription;
var stop=typeof sub.topupLabel==='string'?sub.topupLabel.trim():
(typeof sub.topupRowValueLabel==='string'?sub.topupRowValueLabel.trim():top);
if(sub.usage)consider(sub.usage,stop,100);
consider(sub,stop,60);}
if(path==='usage')consider(o,top,90);
if(o.percentUsed!=null||o.quotaStatus!=null||o.usageRowValueLabel!=null)
consider(o,top,path==='subscription'?80:40);
for(var k in o){var v=o[k];if(v&&typeof v==='object')walk(v,k,depth+1);}}
walk(root,'',0);
if(best)return best;
// Hark billing windows {daily:{used,limit,resetsAt},pool:{...}}
if(isHark){
var wins=[];
function win(key,label){
var found=null,seen2=0;
(function hunt(o,depth){
if(found||!o||typeof o!=='object'||depth>8||seen2++>4000)return;
if(Array.isArray(o)){for(var i=0;i<o.length&&i<50;i++)hunt(o[i],depth+1);return;}
var w=o[key];
if(w&&typeof w==='object'){
var used=num(w.used!=null?w.used:(w.usage!=null?w.usage:(w.consumed!=null?w.consumed:w.spent)));
var limit=num(w.limit!=null?w.limit:(w.total!=null?w.total:(w.quota!=null?w.quota:(w.cap!=null?w.cap:w.allowance))));
if(used!=null&&limit!=null&&limit>0&&used>=0)
found={label:label,used:used,limit:limit,resetsAt:w.resetsAt||w.resetAt||''};}
for(var k in o){var v=o[k];if(v&&typeof v==='object')hunt(v,depth+1);}})(root,0);
return found;}
var daily=win('daily','\u4ECA\u65E5'),pool=win('pool','\u989D\u5EA6\u6C60');
if(daily)wins.push(daily);if(pool)wins.push(pool);
if(wins.length){
wins.sort(function(a,b){return b.used/b.limit-a.used/a.limit;});
var parts=wins.map(function(w){
var left=Math.max(0,Math.min(100,Math.round((1-w.used/w.limit)*100)));
return w.label+'\u5269\u4F59 '+left+'%\uFF08\u5DF2\u7528 '+fmtNum(w.used)+'/'+fmtNum(w.limit)+'\uFF09';});
var rs=fmtReset(wins[0].resetsAt);
var pct=Math.max(0,Math.min(100,wins[0].used/wins[0].limit*100));
return{label:parts.join(' \xB7 ')+(rs?' \xB7 '+rs:''),
extra:{subscription:{usage:{percentUsed:pct,resetsAt:wins[0].resetsAt||''}},
daily:daily,pool:pool}};}
// Generic explicit remaining credits/count.
var credits=null,seen3=0;
(function hunt2(o,depth){
if(credits!=null||!o||typeof o!=='object'||depth>8||seen3++>4000)return;
if(Array.isArray(o)){for(var i=0;i<o.length&&i<50;i++)hunt2(o[i],depth+1);return;}
var keys=['remainingCredits','creditsRemaining','remainingCount','availableCount','quotaRemaining','remainingQuota'];
for(var i=0;i<keys.length;i++){var v=num(o[keys[i]]);
if(v!=null&&v>=0){credits=v;return;}}
for(var k in o){var vv=o[k];if(vv&&typeof vv==='object')hunt2(vv,depth+1);}})(root,0);
if(credits!=null)return{label:'\u5269\u4F59\u989D\u5EA6 '+fmtNum(credits),extra:{remainingCredits:credits}};
}
return null;}
// ---- React Flight / non-JSON text: scope to subscription>usage ----
function extractObj(text,key){
var m=new RegExp('"'+key+'"\\\\s*:\\\\s*\\\\{','i').exec(text);if(!m)return null;
var i=m.index+m[0].length,start=i,depth=1,inStr=false,esc=false;
for(;i<text.length;i++){var c=text[i];
if(esc){esc=false;continue;}
if(c==='\\\\'&&inStr){esc=true;continue;}
if(c==='"'){inStr=!inStr;continue;}
if(inStr)continue;
if(c==='{')depth++;else if(c==='}'){depth--;if(depth===0)return text.slice(start,i);}}
return text.slice(start);}
function field(scope,name){
var m=scope.match(new RegExp('"'+name+'"\\\\s*:\\\\s*"?([^",}\\\\]]+)','i'));
return m?m[1].trim():'';}
function scanText(text){
if(!text||text.length>600000)return null;
if(!/(percentUsed|quotaStatus|usageRowValueLabel|topupLabel|topupRowValueLabel|topupBalance|"subscription"|"daily"|"pool"|remainingCredits)/.test(text))return null;
try{var root=JSON.parse(text);var r=scanJson(root);if(r)return r;}catch(e){}
var sub=extractObj(text,'subscription');
var scope=sub?extractObj(sub,'usage'):null;
if(scope==null&&sub&&/(percentUsed|quotaStatus)/.test(sub))scope=sub;
if(scope==null)return null;
var topScope=sub||text;
var top=field(topScope,'topupLabel')||field(topScope,'topupRowValueLabel');
var u={percentUsed:field(scope,'percentUsed')||field(scope,'usedPercent'),
percentRemaining:field(scope,'percentRemaining')||field(scope,'remainingPercent'),
quotaStatus:field(scope,'quotaStatus'),state:field(scope,'state'),
resetsAt:field(scope,'resetsAt')||field(scope,'resetAt'),
usageRowValueLabel:field(scope,'usageRowValueLabel')};
if(u.percentUsed==='')delete u.percentUsed;
if(u.percentRemaining==='')delete u.percentRemaining;
return museLabel(u,top);}
window.__aiproScanQuota=function(text){
try{var r=scanText(text);if(r)publish(r.label,r.extra);return !!r;}catch(e){return false;}};
// ---- network wrap (gated: quota-ish URLs / Next-Action / RSC) ----
var GATE=/(subscription|usage|billing|quota|entitlement|credits|balance|limits|account|settings|bootstrap|session|\\/me(\\/|$|\\?)|_rsc=)/i;
function gated(url,init){
try{
var u=String(url||'');
if(GATE.test(u))return true;
var path=u.split('?')[0];
if(isMuse&&(path==='/'||path===''||/\\/$/.test(path))){
var h=init&&init.headers;
if(h){if(typeof h.get==='function'&&h.get('Next-Action'))return true;
if(h['Next-Action']||h['next-action'])return true;}
if(init&&String(init.method||'').toUpperCase()==='POST')return true;}
}catch(e){}
return false;}
var of=window.fetch;
if(of){window.fetch=function(){
var args=arguments,url='',init=args[1];
try{url=typeof args[0]==='string'?args[0]:(args[0]&&args[0].url)||'';
if(!init&&args[0]&&args[0].method)init={method:args[0].method,headers:args[0].headers};}catch(e){}
var p=of.apply(this,args);
if(gated(url,init)){p.then(function(r){try{
var ct=(r.headers&&r.headers.get('content-type'))||'';
if(/event-stream/.test(ct))return;
if(ct&&!/(json|text|flight|x-component)/i.test(ct))return;
r.clone().text().then(function(t){
if(t&&t.length<=600000)window.__aiproScanQuota(t);}).catch(function(){});
}catch(e){}}).catch(function(){});}
return p;};}
var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.open=function(){this.__aiproUrl=arguments[1];
return ox.apply(this,arguments);};
XMLHttpRequest.prototype.send=function(){var x=this;
if(gated(x.__aiproUrl||'',null)){
x.addEventListener('load',function(){try{
var ct='';try{ct=x.getResponseHeader('content-type')||'';}catch(e){}
if(/event-stream/.test(ct))return;
if(x.responseText&&x.responseText.length<=600000)
window.__aiproScanQuota(x.responseText);}catch(e){}});}
return os.apply(this,arguments);};
// ---- Turbopack in-page action call (409-proof; see turbopackQuota.ts) ----
${TURBOPACK_QUOTA_SCRIPT}
// ---- trigger the page's own quota fetch ----
var lastTrigger=0;
window.__aiproTriggerQuota=function(force){
try{
var now=Date.now();
if(!force&&now-lastTrigger<60000)return false;
if(/\\/(login|signin|sign-in|auth)(\\/|$)/i.test(location.pathname||''))return false;
lastTrigger=now;
if(isHark){
fetch('/api/billing/summary',{credentials:'include',
headers:{'Accept':'application/json'}})
.then(function(r){return r.ok?r.text():'';})
.then(function(t){if(t)window.__aiproScanQuota(t);}).catch(function(){});
return true;}
var actionId=window.__aiproQuotaActionId||'40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63';
var rawPost=function(){
return fetch('/',{method:'POST',credentials:'include',
headers:{'Next-Action':actionId,'Accept':'text/x-component',
'Content-Type':'text/plain;charset=UTF-8'},
body:'[{"includeAgreement":true}]'})
.then(function(r){return r.ok?r.text():'';})
.then(function(t){if(t&&window.__aiproScanQuota(t)){
window.__aiproQuotaActionId=actionId;return true;}
return false;}).catch(function(){return false;});};
// Turbopack path first: the page's own action reference / callServer
// attaches the Next router state whose absence made the raw POST
// answer 409. The result object is serialized and handed to the
// same scan/parser as a network response.
window.__aiproQuotaTriggerPromise=__aiproTurbopackQuota(actionId).then(function(r){
window.__aiproQuotaTriggerDiag=r&&r.diag?r.diag:'turbopack-action:200';
if(r&&r.text&&window.__aiproScanQuota(r.text)){
if(r.actionId)window.__aiproQuotaActionId=r.actionId;
return true;}
return rawPost();
}).catch(function(){return rawPost();});
return true;
}catch(e){return false;}};
// Cached reading first (instant list update), then one delayed
// trigger if the cache is stale \u2014 the page may never call the
// subscription action on the chat surface by itself.
try{
var cached=null;
try{cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');}catch(e){}
if(cached&&cached.label&&Date.now()-(cached.at||0)<24*3600*1000){
window.__aiproCachedQuota=cached;
publish(cached.label,cached);
lastLabel='';}
if(!cached||Date.now()-(cached.at||0)>15*60*1000){
setTimeout(function(){window.__aiproTriggerQuota(false);},3500);}
}catch(e){}
}catch(e){}})()`;
var DESKTOP_QUOTA_BRIDGE_SCRIPT = `(function(){try{
if(window.__aiproQuotaBridge)return;window.__aiproQuotaBridge=true;
window.AiProBridge={quotaResult:function(s){try{
var payload=String(s||'');
try{var o=JSON.parse(payload);
if(window.__aiproCachedQuota&&window.__aiproCachedQuota.at)
o.cachedAt=window.__aiproCachedQuota.at;
payload=JSON.stringify(o);}catch(e){}
window.postMessage({__aiproQuotaResult:payload},window.location.origin);
}catch(e){}}};
}catch(e){}})()`;
function quotaTriggerScript(force, wait = false) {
  return `(function(){try{if(typeof window.__aiproTriggerQuota!=='function')return false;var fired=window.__aiproTriggerQuota(${force ? "true" : "false"})===true;` + (wait ? `var p=window.__aiproQuotaTriggerPromise;return fired&&p&&typeof p.then==='function'?Promise.race([p,new Promise(function(r){setTimeout(function(){r(false);},10000);})]).then(function(){return true;},function(){return true;}):fired;` : `return fired;`) + `}catch(e){return false;}})()`;
}

// src/lib/userAgent.ts
var CHROME_TOKEN = /Chrome\/(\d+(?:\.\d+){0,3})/;
var PLATFORM_SEGMENT = /^Mozilla\/5\.0 \(([^)]*)\)/;
function chromeVersionFromUa(rawUa) {
  const m = CHROME_TOKEN.exec(rawUa || "");
  return m ? m[1] : null;
}
function cleanUserAgent(rawUa) {
  const raw = (rawUa || "").trim();
  const version = chromeVersionFromUa(raw);
  const platform = PLATFORM_SEGMENT.exec(raw)?.[1]?.trim();
  if (version && platform) {
    return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`;
  }
  return raw.replace(/\sElectron\/[^\s]+/g, "").replace(/\s(?:AIPro|AI\s?Pro|MuseDesk|muse-desk)\/[^\s]+/gi, "").replace(/\s{2,}/g, " ").trim();
}
function clientHintPlatform(cleanUa) {
  const platform = PLATFORM_SEGMENT.exec(cleanUa || "")?.[1] || "";
  if (/Windows/i.test(platform)) return "Windows";
  if (/Macintosh|Mac OS X/i.test(platform)) return "macOS";
  if (/CrOS/i.test(platform)) return "Chrome OS";
  if (/Android/i.test(platform)) return "Android";
  if (/Linux|X11/i.test(platform)) return "Linux";
  return null;
}
var EMBEDDED_BRAND = /electron|aipro|ai\s?pro|musedesk|muse-desk|webview/i;
function alignBrandList(value, major, fullVersion, full) {
  const brands = [];
  const re = /"([^"]+)"\s*;\s*v="([^"]*)"/g;
  let m;
  while ((m = re.exec(value)) !== null) {
    const brand = m[1];
    if (EMBEDDED_BRAND.test(brand)) continue;
    const isEngine = /^(Chromium|Google Chrome)$/i.test(brand);
    brands.push({
      brand,
      version: isEngine ? full ? fullVersion : major : m[2]
    });
  }
  if (!brands.some((b) => /^Chromium$/i.test(b.brand))) {
    brands.push({ brand: "Chromium", version: full ? fullVersion : major });
  }
  return brands.map((b) => `"${b.brand}";v="${b.version}"`).join(", ");
}
var QUOTA_REQUEST_HEADER = "x-aipro-quota";
function alignClientHintHeaders(headers, cleanUa) {
  const out = { ...headers };
  const markerKey = Object.keys(out).find(
    (k) => k.toLowerCase() === QUOTA_REQUEST_HEADER
  );
  if (markerKey) {
    delete out[markerKey];
    for (const key of Object.keys(out)) {
      const lower = key.toLowerCase();
      if (lower === "accept-language" || lower === "priority" || lower.startsWith("sec-ch-ua-") && lower !== "sec-ch-ua-mobile" && lower !== "sec-ch-ua-platform") {
        delete out[key];
      }
    }
    out["Accept-Encoding"] = "gzip, deflate";
    return out;
  }
  const version = chromeVersionFromUa(cleanUa);
  const platform = clientHintPlatform(cleanUa);
  for (const key of Object.keys(out)) {
    const lower = key.toLowerCase();
    if (lower === "user-agent") {
      out[key] = cleanUa;
    } else if (version && lower === "sec-ch-ua") {
      out[key] = alignBrandList(out[key], version.split(".")[0], version, false);
    } else if (version && lower === "sec-ch-ua-full-version-list") {
      out[key] = alignBrandList(out[key], version.split(".")[0], version, true);
    } else if (version && lower === "sec-ch-ua-full-version") {
      out[key] = `"${version}"`;
    } else if (platform && lower === "sec-ch-ua-platform") {
      out[key] = `"${platform}"`;
    } else if (lower === "sec-ch-ua-mobile") {
      out[key] = "?0";
    }
  }
  if (!Object.keys(out).some((k) => k.toLowerCase() === "user-agent")) {
    out["User-Agent"] = cleanUa;
  }
  return out;
}
var VERIFICATION_HOST = /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|turnstile\.cloudflare\.com)$/i;
function isVerificationHost(hostname) {
  return VERIFICATION_HOST.test((hostname || "").trim());
}
function isVerificationUrl(url) {
  try {
    return isVerificationHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

// src/lib/nativeQuota.ts
function isNativeQuotaPlatform(platform) {
  return platform === "muse" || platform === "hark" || platform === "chatgpt";
}
var NATIVE_QUOTA_ORIGIN = {
  muse: "https://muse.ai",
  hark: "https://app.hark.com",
  chatgpt: "https://chatgpt.com"
};
var NATIVE_QUOTA_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
var NATIVE_QUOTA_MAX_CHUNKS = 48;
var discoveredActionId = null;
function museHeaders() {
  return {
    Origin: "https://muse.ai",
    Referer: "https://muse.ai/",
    Accept: "application/json",
    "sec-ch-ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"macOS"',
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty"
  };
}
var NEXT_ROUTER_STATE_TREE = encodeURIComponent(JSON.stringify(
  ["", { children: ["__PAGE__", {}] }, null, null, true]
));
function museActionHeaders(actionId, routerState = false) {
  return {
    ...museHeaders(),
    Accept: "text/x-component",
    "Content-Type": "text/plain;charset=UTF-8",
    "next-action": actionId,
    ...routerState ? { "Next-Router-State-Tree": NEXT_ROUTER_STATE_TREE, RSC: "1" } : {}
  };
}
function harkHeaders() {
  return {
    Origin: "https://app.hark.com",
    Referer: "https://app.hark.com/",
    Accept: "application/json"
  };
}
function isLoginRedirectUrl(finalUrl, requestUrl) {
  if (!finalUrl || finalUrl === requestUrl) return false;
  let u;
  try {
    u = new URL(finalUrl);
  } catch {
    return false;
  }
  if (/(^|\.)accounts\.google\.com$/i.test(u.hostname)) return true;
  return /\/(login|signin|sign-in)(\/|$)/i.test(u.pathname) || /\/auth\/(login|signin|sign-in)(\/|$)/i.test(u.pathname);
}
function buildEntryCookieHeader(cookies, entryUrl, nowSec = Math.floor(Date.now() / 1e3)) {
  let host = "";
  let path7 = "/";
  try {
    const u = new URL(entryUrl);
    host = u.hostname.toLowerCase();
    path7 = u.pathname || "/";
  } catch {
  }
  const pairs = [];
  for (const c of cookies ?? []) {
    const name = (c?.name ?? "").trim();
    const value = c?.value ?? "";
    if (!name || /[\s;=]/.test(name)) continue;
    if (/[\r\n]/.test(value)) continue;
    if (c.expirationDate && c.expirationDate <= nowSec) continue;
    const domainRaw = (c.domain ?? "").trim().toLowerCase();
    const isDomainCookie = domainRaw.startsWith(".") || c.hostOnly === false;
    const domain = domainRaw.replace(/^\./, "");
    const domainMatches = !domain ? false : isDomainCookie ? host === domain || host.endsWith(`.${domain}`) : host === domain;
    if (!domainMatches) continue;
    const cookiePath = c.path || "/";
    const pathMatches2 = path7 === cookiePath || path7.startsWith(cookiePath) && (cookiePath.endsWith("/") || path7[cookiePath.length] === "/");
    if (!pathMatches2) continue;
    pairs.push({ pathLen: cookiePath.length, pair: `${name}=${value}` });
  }
  pairs.sort((a, b) => b.pathLen - a.pathLen);
  return {
    header: pairs.map((p) => p.pair).join("; "),
    count: pairs.length
  };
}
var MUSE_QUOTA_409_REPAIR_MARKER = "quota-409-repair";
var MUSE_QUOTA_409_REPAIR_THROTTLE_MS = 15 * 6e4;
function isDeploymentAffinityCookieName(name) {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return false;
  if (/(auth|session|token|secret|password|passwd|credential|login|oauth|jwt|refresh|access|cookie)/.test(n)) {
    return false;
  }
  return /^__?vdpl(?:$|[_-])/.test(n) || /^__?dpl(?:$|[_-])/.test(n) || /^__?vercel(?:$|[_-])/.test(n) || /(?:^|[_-])deployment(?:$|[_-])/.test(n) || /(?:^|[_-])skew(?:$|[_-])/.test(n);
}
function selectDeploymentAffinityCookies(cookies, host = "muse.ai") {
  const target = host.trim().toLowerCase().replace(/^\./, "");
  return (cookies ?? []).filter((c) => {
    if (!isDeploymentAffinityCookieName(c?.name ?? "")) return false;
    const domain = (c.domain ?? "").trim().toLowerCase().replace(/^\./, "");
    return domain === target || domain.endsWith(`.${target}`);
  });
}
function shouldAutoRepairMuseQuota409(platform, result, lastRepairAt, now, throttleMs = MUSE_QUOTA_409_REPAIR_THROTTLE_MS) {
  if (platform !== "muse" || !result || result.label) return false;
  if (result.unauthenticated) return false;
  if (!(result.endpointsTried ?? []).some((e) => /(?:^|:)409(?:x\d+)?$/.test(e))) {
    return false;
  }
  return now - (lastRepairAt || 0) >= throttleMs;
}
function extractNextStaticChunks(html, baseUrl, limit = NATIVE_QUOTA_MAX_CHUNKS) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const unescaped = (html ?? "").replace(/\\\//g, "/").replace(/\\u002f/gi, "/");
  const re = /(?<![A-Za-z0-9.-])(\/_next\/static\/[^\s"'<>\\]+?\.js(?![\w.-])(?:\?[^\s"'<>\\]*)?)/g;
  for (const m of unescaped.matchAll(re)) {
    let abs;
    try {
      const u = new URL(m[1], baseUrl);
      if (u.origin !== new URL(baseUrl).origin) continue;
      if (!u.pathname.startsWith("/_next/static/")) continue;
      if (!u.pathname.endsWith(".js")) continue;
      abs = u.toString();
    } catch {
      continue;
    }
    if (seen.has(abs)) continue;
    seen.add(abs);
    out.push(abs);
    if (out.length >= limit) break;
  }
  return out;
}
var ACTION_ID_RE = /^[a-f0-9]{32,64}$/i;
function extractFetchSubscriptionActionId(chunkTexts) {
  const NAME = "fetchSubscriptionAction";
  const exactRe = /createServerReference\)\("([0-9a-f]{32,64})"[^)]*"fetchSubscriptionAction"\)/i;
  const looseRe = /createServerReference\s*\)\s*\(\s*["']([0-9a-f]{32,64})["'][^;]{0,300}?["']fetchSubscriptionAction["']\s*\)/i;
  for (const text of chunkTexts ?? []) {
    if (!text || !text.includes(NAME)) continue;
    const m = text.match(exactRe) ?? text.match(looseRe);
    if (m && !/^(.)\1+$/.test(m[1])) return m[1];
  }
  for (const text of chunkTexts ?? []) {
    if (!text) continue;
    const pos = text.indexOf(NAME);
    if (pos < 0) continue;
    const slice = text.slice(Math.max(0, pos - 220), pos);
    const refIdx = slice.lastIndexOf("createServerReference");
    const windowText = slice.slice(refIdx < 0 ? 0 : refIdx);
    const quoted = [...windowText.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    const lastQuoted = quoted[quoted.length - 1];
    if (quoted.length >= 2 && lastQuoted !== NAME && /^[A-Za-z_$][\w$]*$/.test(lastQuoted ?? "")) continue;
    const parts = windowText.split('"');
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i];
      if (/^[a-f0-9]{32,64}$/i.test(part) && !/^(.)\1+$/.test(part)) {
        return part;
      }
    }
  }
  let best = null;
  const consider = (id, score) => {
    if (!ACTION_ID_RE.test(id)) return;
    if (/^(.)\1+$/.test(id)) return;
    if (!best || score < best.score) best = { id, score };
  };
  for (const text of chunkTexts ?? []) {
    if (!text || !text.includes(NAME)) continue;
    const refs = [];
    const re = /createServerReference\)?\(\s*["']([a-f0-9]{32,64})["']([^)]{0,240})\)/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const tail = m[2] ?? "";
      const quoted = [...tail.matchAll(/["']([^"']*)["']/g)].map((q) => q[1]);
      const lastQuoted = quoted[quoted.length - 1];
      if (lastQuoted && lastQuoted !== NAME && /^[A-Za-z_$][\w$]*$/.test(lastQuoted)) continue;
      refs.push({ id: m[1], at: m.index, tail });
    }
    if (refs.length === 0) continue;
    let idx = text.indexOf(NAME);
    let guard = 0;
    while (idx !== -1 && guard < 16) {
      guard += 1;
      for (const ref of refs) {
        if (ref.tail.includes(NAME)) {
          consider(ref.id, Math.abs(ref.at - idx));
          continue;
        }
        const between = text.slice(idx + NAME.length, ref.at);
        if (ref.at > idx && between.length <= 8 && /^[\s=:,]*$/.test(between)) {
          consider(ref.id, 1e4 + between.length);
          continue;
        }
        const dist = Math.abs(ref.at - idx);
        if (dist <= 600) consider(ref.id, 1e5 + dist);
      }
      idx = text.indexOf(NAME, idx + NAME.length);
    }
    if (best && best.score < 1e4) break;
  }
  return best ? best.id : null;
}
function deepFindSubscriptionUsage(node, depth) {
  if (!node || typeof node !== "object" || depth > 8) return null;
  const obj = node;
  const sub = obj.subscription;
  if (sub && typeof sub === "object") {
    const usage = sub.usage;
    if (usage && typeof usage === "object") {
      const s = sub;
      const u = usage;
      return {
        ...u,
        usageRowValueLabel: u.usageRowValueLabel ?? s.usageRowValueLabel ?? s.usage_row_value_label,
        usageRowLabel: u.usageRowLabel ?? s.usageRowLabel ?? s.usage_row_label,
        statusSubtitle: u.statusSubtitle ?? s.statusSubtitle ?? s.status_subtitle ?? s.usageRowFooter ?? s.usage_row_footer,
        subscriptionType: s.subscriptionType ?? s.subscription_type,
        topupBalance: s.topupBalance ?? s.topup_balance,
        topupTotal: s.topupTotal ?? s.topup_total,
        topupLabel: s.topupLabel ?? s.topupRowValueLabel ?? s.topup_row_value_label
      };
    }
    if ("percentUsed" in sub) return sub;
  }
  if ("percentUsed" in obj && ("quotaStatus" in obj || "quota_status" in obj || "state" in obj || "resetsAt" in obj || "resets_at" in obj) || "usageRowValueLabel" in obj || obj.state === "UNLIMITED" || "quotaStatus" in obj || "quota_status" in obj) return obj;
  for (const v of Object.values(obj)) {
    const found = deepFindSubscriptionUsage(v, depth + 1);
    if (found) return found;
  }
  return null;
}
function parseMuseSubscriptionRsc(text) {
  if (!text) return null;
  for (const line of text.split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon < 0 || colon > 8) continue;
    let payload = line.slice(colon + 1).trim();
    if (/^[A-Za-z]\[/.test(payload) || /^[A-Za-z]\{/.test(payload)) {
      payload = payload.slice(1);
    }
    if (!payload.startsWith("{") && !payload.startsWith("[")) continue;
    let parsed;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    const usage = deepFindSubscriptionUsage(parsed, 0);
    if (!usage) continue;
    const norm = { ...usage };
    const topup = usage.topup;
    if (typeof topup === "string" && !norm.topupLabel) {
      norm.topupLabel = topup;
    } else if (topup && typeof topup === "object" && !norm.topupLabel) {
      const t = topup;
      const lab = t.label ?? t.balance ?? t.amount ?? t.remaining;
      if (lab != null) norm.topupLabel = String(lab);
    }
    if (!norm.topupLabel) {
      const balRaw = usage.topupBalance ?? parsed?.topupBalance;
      const totRaw = usage.topupTotal ?? parsed?.topupTotal;
      const bal = balRaw == null || balRaw === "" ? NaN : Number(balRaw);
      const tot = totRaw == null || totRaw === "" ? NaN : Number(totRaw);
      if (Number.isFinite(bal) && Number.isFinite(tot) && tot > 0) {
        norm.topupLabel = `\u5269\u4F59 ${Math.max(0, bal)}/${tot}`;
      } else if (Number.isFinite(bal)) {
        norm.topupLabel = `\u5269\u4F59 ${Math.max(0, bal)}`;
      }
    }
    const depleted = usage.quotaStatus === "DEPLETED" || usage.state === "DEPLETED";
    const label = parseQuotaPayload(JSON.stringify(norm));
    if (label) {
      const sub = typeof usage.statusSubtitle === "string" ? usage.statusSubtitle.trim() : "";
      if (sub && sub.length <= 40 && !label.includes("\u91CD\u7F6E") && !label.includes(sub) && isQuotaLabel(`${label} \xB7 ${sub}`)) {
        return `${label} \xB7 ${sub}`;
      }
      return label;
    }
    if (depleted) return "\u5DF2\u7528\u5C3D";
    const rawRowValue = typeof usage.usageRowValueLabel === "string" ? usage.usageRowValueLabel.trim() : "";
    const rowValue = isQuotaLabel(rawRowValue) ? rawRowValue : "";
    if (usage.state === "UNLIMITED") {
      return rowValue || "\u65E0\u9650\u989D\u5EA6";
    }
    if (rowValue) return rowValue;
    if (usage.quotaStatus === "LOW") return "\u989D\u5EA6\u504F\u4F4E";
    if (usage.state) return "\u989D\u5EA6\u5145\u8DB3";
  }
  const scoped = text.split(/\r?\n/).filter((l) => /subscription|usage/i.test(l)).join("\n");
  return scoped ? parseQuotaPayload(scoped) : null;
}
function fmtReset2(raw) {
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  let d = null;
  if (Number.isFinite(n) && n > 1e11) d = new Date(n);
  else if (Number.isFinite(n) && n > 1e9) d = new Date(n * 1e3);
  else if (typeof raw === "string") {
    const t = Date.parse(raw);
    if (Number.isFinite(t)) d = new Date(t);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  const wd = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"][d.getDay()];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getMonth() + 1}\u6708${d.getDate()}\u65E5 ${wd} ${hh}:${mm} \u91CD\u7F6E`;
}
function harkWindow(root, key) {
  const num2 = (v) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };
  const nested = root[key];
  if (nested && typeof nested === "object") {
    const o = nested;
    const used2 = num2(o.used ?? o.usage ?? o.consumed ?? o.spent);
    const limit2 = num2(o.limit ?? o.total ?? o.quota ?? o.cap ?? o.allowance);
    if (used2 != null && limit2 != null && limit2 > 0) {
      return {
        used: used2,
        limit: limit2,
        resetsAt: o.resetsAt ?? o.resetAt ?? root[`${key}ResetsAt`] ?? root[`${key}ResetAt`]
      };
    }
  }
  const used = num2(root[`${key}Used`] ?? root[`${key}_used`]);
  const limit = num2(root[`${key}Limit`] ?? root[`${key}_limit`] ?? root[`${key}Total`]);
  if (used != null && limit != null && limit > 0) {
    return { used, limit, resetsAt: root[`${key}ResetsAt`] ?? root[`${key}ResetAt`] };
  }
  return null;
}
function parseHarkBillingSummary(text) {
  if (!text) return null;
  let root = null;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      root = parsed;
      for (const k of ["data", "summary", "billing"]) {
        const inner = root[k];
        if (inner && typeof inner === "object" && !harkWindow(root, "daily") && !harkWindow(root, "pool") && (harkWindow(inner, "daily") || harkWindow(inner, "pool"))) {
          root = inner;
          break;
        }
      }
    }
  } catch {
    return parseQuotaPayload(text);
  }
  if (!root) return null;
  const metersRaw = root.meters;
  const meters = metersRaw && typeof metersRaw === "object" ? metersRaw.harkTokens ?? metersRaw : root.harkTokens && typeof root.harkTokens === "object" ? root.harkTokens : null;
  const winRoot = meters && (harkWindow(meters, "daily") || harkWindow(meters, "pool")) ? meters : root;
  const daily = harkWindow(winRoot, "daily");
  const pool = harkWindow(winRoot, "pool");
  if (!daily && !pool) {
    const node = ["usage", "billing", "credits", "subscription"].map((k) => root[k]).find((v) => v && typeof v === "object") ?? root;
    const numOf = (...keys) => {
      for (const k of keys) {
        const v = node[k];
        if (typeof v === "number" && Number.isFinite(v)) return v;
      }
      return null;
    };
    const rem = numOf(
      "remaining",
      "remaining_credits",
      "remainingCredits",
      "credits_remaining",
      "creditsRemaining",
      "balance",
      "creditBalance",
      "left"
    );
    const tot = numOf(
      "total",
      "limit",
      "total_credits",
      "totalCredits",
      "max",
      "allowance"
    );
    const usedN = numOf(
      "used",
      "used_credits",
      "usedCredits",
      "consumed"
    );
    if (tot != null && tot > 0 && (usedN != null || rem != null)) {
      const used = Math.max(
        0,
        usedN ?? Math.max(0, tot - (rem ?? 0))
      );
      const leftPct = Math.max(0, Math.min(
        100,
        Math.round((1 - used / tot) * 100)
      ));
      let label2 = `\u5269\u4F59 ${leftPct}%\uFF08\u5DF2\u7528 ${used}/${tot}\uFF09`;
      const reset2 = fmtReset2(node.resets_at ?? node.resetsAt);
      if (reset2) label2 += ` \xB7 ${reset2}`;
      return label2.slice(0, 80);
    }
    if (rem != null) return `\u5269\u4F59 ${Math.round(rem)}`;
    return parseQuotaPayload(text);
  }
  const part = (label2, w) => {
    const used = Math.max(0, w.used);
    const leftPct = Math.max(
      0,
      Math.min(100, Math.round((1 - used / w.limit) * 100))
    );
    return `${label2}\u5269\u4F59 ${leftPct}%\uFF08\u5DF2\u7528 ${used}/${w.limit}\uFF09`;
  };
  const windows = [
    ...daily ? [{ label: "\u4ECA\u65E5", w: daily }] : [],
    ...pool ? [{ label: "\u989D\u5EA6\u6C60", w: pool }] : []
  ].sort((a, b) => b.w.used / b.w.limit - a.w.used / a.w.limit);
  let label = windows.map((x) => part(x.label, x.w)).join(" \xB7 ");
  const reset = fmtReset2(windows[0].w.resetsAt);
  if (reset) label += ` \xB7 ${reset}`;
  return label.slice(0, 80);
}
async function request(ctx, url, init = {}, diagLabel) {
  const path7 = diagLabel ?? safePath(url);
  let timer;
  const work = (async () => {
    const res = await ctx.fetchFn(url, {
      ...init,
      headers: {
        "User-Agent": NATIVE_QUOTA_UA,
        ...ctx.cookieHeader ? { Cookie: ctx.cookieHeader } : {},
        ...init.headers ?? {},
        // Marker last so it cannot be overridden: the session UA
        // hook strips it and must not rewrite quota requests to
        // the embedded UA (UA/sec-ch-ua mismatch -> WAF reject).
        [QUOTA_REQUEST_HEADER]: "1"
      }
    });
    const loginRedirect = isLoginRedirectUrl(res.url, url);
    ctx.endpointsTried.push(
      loginRedirect ? `${path7}:login` : `${path7}:${res.status}`
    );
    if (loginRedirect) return { status: res.status, text: "", loginRedirect };
    const text = res.status >= 200 && res.status < 300 ? (await res.text()).slice(0, 2e6) : "";
    return { status: res.status, text, loginRedirect: false };
  })();
  work.catch(() => void 0);
  try {
    return await Promise.race([
      work,
      new Promise((_resolve, reject2) => {
        timer = setTimeout(
          () => reject2(new Error("quota request timeout")),
          ctx.timeoutMs
        );
      })
    ]);
  } catch {
    ctx.endpointsTried.push(`${path7}:err`);
    return { status: 0, text: "", loginRedirect: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function safePath(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return String(url).split("?")[0].slice(0, 80);
  }
}
var isUnauth = (status) => status === 401 || status === 403;
function parseJsonObject(text) {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
var isNonEmptyObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0;
function sessionVerdict(platform, text) {
  const obj = parseJsonObject(text);
  if (!obj) {
    return !text || text.trim() === "null" ? "out" : "unknown";
  }
  if (platform === "muse") {
    if (obj.ok === true) return "in";
    if (obj.ok === false) return "out";
    return "unknown";
  }
  if (platform === "chatgpt" && typeof obj.accessToken === "string" && obj.accessToken.trim()) {
    return "in";
  }
  if (isNonEmptyObject(obj.user) || isNonEmptyObject(obj.session)) {
    return "in";
  }
  if ("user" in obj || "session" in obj || "accessToken" in obj) {
    return "out";
  }
  return Object.keys(obj).length === 0 ? "out" : "unknown";
}
async function postMuseSubAction(ctx, actionId) {
  const post = (routerState) => request(
    ctx,
    `${NATIVE_QUOTA_ORIGIN.muse}/`,
    {
      method: "POST",
      headers: museActionHeaders(actionId, routerState),
      body: '[{"includeAgreement":true}]'
    },
    routerState ? "next-action-router" : "next-action"
  );
  let res = await post(false);
  if (res.status === 409 && !res.loginRedirect) {
    res = await post(true);
  }
  if (res.loginRedirect || res.status === 401) {
    return { label: null, unauthenticated: true };
  }
  if (res.status < 200 || res.status >= 300) {
    return { label: null, unauthenticated: false };
  }
  return {
    label: res.text ? parseMuseSubscriptionRsc(res.text) : null,
    unauthenticated: false
  };
}
async function fetchMuseQuota(ctx) {
  const origin = NATIVE_QUOTA_ORIGIN.muse;
  const auth = await request(ctx, `${origin}/api/auth/check`, {
    method: "POST",
    headers: { ...museHeaders(), "Content-Type": "application/json" },
    body: "{}"
  });
  if (auth.loginRedirect || auth.status === 401 || auth.status >= 200 && auth.status < 300 && sessionVerdict("muse", auth.text) === "out") {
    return done(ctx, null, { unauthenticated: true, detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55" });
  }
  const firstId = discoveredActionId ?? DEFAULT_MUSE_SUB_ACTION_ID;
  const first = await postMuseSubAction(ctx, firstId);
  if (first.label) {
    discoveredActionId = firstId;
    return done(ctx, first.label, {
      actionFound: true,
      detail: "\u539F\u751F\u63A5\u53E3\uFF08Cookie \u76F4\u8FDE\uFF09"
    });
  }
  if (first.unauthenticated) {
    return done(ctx, null, {
      actionFound: true,
      unauthenticated: true,
      detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55"
    });
  }
  if (discoveredActionId === firstId) discoveredActionId = null;
  const home = await request(ctx, `${origin}/`, { headers: museHeaders() });
  if (home.loginRedirect) {
    return done(ctx, null, {
      actionFound: true,
      unauthenticated: true,
      detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55"
    });
  }
  let freshId = null;
  if (home.text) {
    const chunks = extractNextStaticChunks(
      home.text,
      origin,
      NATIVE_QUOTA_MAX_CHUNKS
    );
    const texts = [];
    for (let i = 0; i < chunks.length; i += 6) {
      const batch = await Promise.all(
        chunks.slice(i, i + 6).map((u) => request(ctx, u, { headers: museHeaders() }, "/_next/static/*.js"))
      );
      for (const r of batch) if (r.text) texts.push(r.text);
      if (extractFetchSubscriptionActionId(texts)) break;
    }
    freshId = extractFetchSubscriptionActionId(texts);
  }
  const candidates = [];
  if (freshId && freshId !== firstId) candidates.push(freshId);
  if (firstId !== DEFAULT_MUSE_SUB_ACTION_ID && !candidates.includes(DEFAULT_MUSE_SUB_ACTION_ID)) {
    candidates.push(DEFAULT_MUSE_SUB_ACTION_ID);
  }
  for (const candidate of candidates) {
    const res = await postMuseSubAction(ctx, candidate);
    if (res.label) {
      discoveredActionId = candidate;
      return done(ctx, res.label, {
        actionFound: true,
        detail: "\u539F\u751F\u63A5\u53E3\uFF08Cookie \u76F4\u8FDE\uFF09"
      });
    }
    if (res.unauthenticated) {
      return done(ctx, null, {
        actionFound: true,
        unauthenticated: true,
        detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55"
      });
    }
  }
  return done(ctx, null, {
    actionFound: Boolean(freshId) || firstId === DEFAULT_MUSE_SUB_ACTION_ID,
    detail: !home.text ? "\u539F\u751F\u63A5\u53E3\u672A\u53D6\u5230\u9996\u9875" : freshId ? "\u539F\u751F\u63A5\u53E3\u65E0\u989D\u5EA6\u4FE1\u53F7" : "\u539F\u751F\u63A5\u53E3\u672A\u627E\u5230\u8BA2\u9605 action"
  });
}
async function fetchHarkQuota(ctx) {
  const origin = NATIVE_QUOTA_ORIGIN.hark;
  const session3 = await request(ctx, `${origin}/api/auth/get-session`, {
    headers: harkHeaders()
  });
  if (session3.loginRedirect || isUnauth(session3.status) || session3.status === 200 && sessionVerdict("hark", session3.text) === "out") {
    return done(ctx, null, { unauthenticated: true, detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55" });
  }
  const billing = await request(ctx, `${origin}/api/billing/summary`, {
    headers: harkHeaders()
  });
  if (billing.loginRedirect || isUnauth(billing.status)) {
    return done(ctx, null, { unauthenticated: true, detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55" });
  }
  const label = billing.text ? parseHarkBillingSummary(billing.text) : null;
  const empty = billing.status >= 200 && billing.status < 300 && (!billing.text.trim() || billing.text.trim() === "{}" || billing.text.trim() === "null");
  return done(ctx, label, {
    detail: label ? "\u539F\u751F\u63A5\u53E3\uFF08Cookie \u76F4\u8FDE\uFF09" : empty ? "\u539F\u751F\u63A5\u53E3\u989D\u5EA6\u4E3A\u7A7A\uFF08\u65E0\u7528\u91CF\u6570\u636E\uFF09" : "\u539F\u751F\u63A5\u53E3\u65E0\u989D\u5EA6\u4FE1\u53F7"
  });
}
var CHATGPT_CANDIDATES = [
  { path: "/backend-api/accounts/check/v4-2023-04-27", method: "GET" },
  { path: "/backend-api/subscriptions", method: "GET" },
  { path: "/backend-api/conversation/init", method: "POST", body: "{}" },
  { path: "/backend-api/me", method: "GET" }
];
async function fetchChatGptQuota(ctx) {
  const origin = NATIVE_QUOTA_ORIGIN.chatgpt;
  const session3 = await request(ctx, `${origin}/api/auth/session`, {
    headers: { Accept: "application/json" }
  });
  if (session3.loginRedirect || isUnauth(session3.status) || session3.status === 200 && sessionVerdict("chatgpt", session3.text) === "out") {
    return done(ctx, null, { unauthenticated: true, detail: "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55" });
  }
  const sessionObj = parseJsonObject(session3.text);
  const accessToken = typeof sessionObj?.accessToken === "string" ? sessionObj.accessToken.trim() : "";
  let sawUnauth = false;
  for (const cand of CHATGPT_CANDIDATES) {
    const res = await request(ctx, `${origin}${cand.path}`, {
      method: cand.method,
      headers: {
        Accept: "application/json",
        ...accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        ...cand.body ? { "Content-Type": "application/json" } : {}
      },
      ...cand.body ? { body: cand.body } : {}
    });
    if (res.loginRedirect || isUnauth(res.status)) {
      sawUnauth = true;
      continue;
    }
    const label = res.text ? parseQuotaPayload(res.text) : null;
    if (label) return done(ctx, label, { detail: "\u539F\u751F\u63A5\u53E3\uFF08Cookie \u76F4\u8FDE\uFF09" });
  }
  return done(ctx, null, {
    ...sawUnauth ? { unauthenticated: true } : {},
    detail: sawUnauth ? "\u539F\u751F\u63A5\u53E3\u672A\u767B\u5F55" : "\u539F\u751F\u63A5\u53E3\u65E0\u989D\u5EA6\u4FE1\u53F7"
  });
}
function done(ctx, label, extra = {}) {
  const endpoints = [];
  for (const entry of ctx.endpointsTried) {
    const last = endpoints[endpoints.length - 1];
    const m = last?.match(/^(.*)x(\d+)$/);
    if (last === entry) {
      endpoints[endpoints.length - 1] = `${entry}x2`;
    } else if (m && m[1] === entry) {
      endpoints[endpoints.length - 1] = `${entry}x${Number(m[2]) + 1}`;
    } else {
      endpoints.push(entry);
    }
  }
  return {
    label,
    endpointsTried: endpoints.slice(0, 24),
    cookieCount: ctx.cookieCount,
    ...extra
  };
}
async function fetchNativeQuota(opts) {
  const ctx = {
    fetchFn: opts.fetchFn,
    cookieHeader: opts.cookieHeader,
    cookieCount: opts.cookieCount,
    userAgent: opts.userAgent,
    endpointsTried: [],
    timeoutMs: opts.timeoutMs ?? 15e3
  };
  if (!opts.cookieHeader || opts.cookieCount === 0) {
    return done(ctx, null, {
      unauthenticated: true,
      detail: "\u539F\u751F\u63A5\u53E3\u65E0 Cookie\uFF08\u672A\u767B\u5F55\uFF09"
    });
  }
  try {
    switch (opts.platform) {
      case "muse":
        return await fetchMuseQuota(ctx);
      case "hark":
        return await fetchHarkQuota(ctx);
      case "chatgpt":
        return await fetchChatGptQuota(ctx);
    }
  } catch {
    return done(ctx, null, { detail: "\u539F\u751F\u63A5\u53E3\u8BF7\u6C42\u5931\u8D25" });
  }
}

// electron/colorExtract.ts
var import_electron6 = require("electron");
function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}
function hslToHex(h, s, l) {
  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r;
  let g;
  let b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v) => Math.round(Math.max(0, Math.min(255, v * 255))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function extractAccentFromDataUrl(dataUrl) {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const img = import_electron6.nativeImage.createFromDataURL(dataUrl);
    if (img.isEmpty()) return null;
    const thumb = img.resize({ width: 24, height: 24 });
    const bitmap = thumb.toBitmap();
    if (!bitmap || bitmap.length < 4) return null;
    const BINS = 24;
    const weights = new Float64Array(BINS);
    const hueSin = new Float64Array(BINS);
    const hueCos = new Float64Array(BINS);
    const satSum = new Float64Array(BINS);
    for (let i = 0; i + 3 < bitmap.length; i += 4) {
      const b = bitmap[i];
      const g = bitmap[i + 1];
      const r = bitmap[i + 2];
      const a = bitmap[i + 3];
      if (a < 180) continue;
      const [h, s, l] = rgbToHsl(r, g, b);
      if (l > 0.88 || l < 0.14 || s < 0.18) continue;
      const bin = Math.min(BINS - 1, Math.floor(h * BINS));
      const weight = s * (1 - Math.abs(l - 0.5) * 0.6);
      const rad = h * Math.PI * 2;
      weights[bin] += weight;
      hueSin[bin] += Math.sin(rad) * weight;
      hueCos[bin] += Math.cos(rad) * weight;
      satSum[bin] += s * weight;
    }
    let bestBin = -1;
    let bestWeight = 0;
    for (let i = 0; i < BINS; i++) {
      if (weights[i] > bestWeight) {
        bestWeight = weights[i];
        bestBin = i;
      }
    }
    if (bestBin === -1 || bestWeight <= 0) return null;
    let avgAngle = Math.atan2(hueSin[bestBin], hueCos[bestBin]);
    if (avgAngle < 0) avgAngle += Math.PI * 2;
    const avgHue = avgAngle / (Math.PI * 2);
    const avgSat = satSum[bestBin] / bestWeight;
    const lightHex = hslToHex(avgHue, clamp(avgSat, 0.36, 0.56), 0.37);
    const darkHex = hslToHex(avgHue, clamp(avgSat, 0.36, 0.52), 0.7);
    return { lightHex, darkHex };
  } catch {
    return null;
  }
}

// electron/extensions.ts
var AUDIT_EXTENSIONS_PROMPT = [
  "\u8BF7\u76D8\u70B9\u4F60\u5F53\u524D\u8D26\u53F7\u73AF\u5883\u4E0B\u5DF2\u7ECF\u5B89\u88C5\u6216\u914D\u7F6E\u7684\u6240\u6709\u81EA\u5B9A\u4E49\u5DE5\u5177\u3001Skill\uFF08\u6280\u80FD\u6587\u6863\uFF09\u4EE5\u53CA\u81EA\u5B9A\u4E49 Connector / MCP \u670D\u52A1\uFF08\u4E0D\u8981\u5305\u542B\u5B98\u65B9\u81EA\u5E26\u9ED8\u8BA4\u80FD\u529B\uFF0C\u4E5F\u7EDD\u4E0D\u8981\u8F93\u51FA\u4EFB\u4F55 API Key\u3001Token\u3001Cookie\u3001\u5BC6\u7801\u7B49\u654F\u611F\u51ED\u8BC1\uFF09\u3002",
  "\u8BF7\u4E25\u683C\u4EC5\u7528\u4E00\u4E2A ```json \u4EE3\u7801\u5757\u8F93\u51FA JSON \u6570\u7EC4\uFF08\u4E0D\u8981\u6709\u591A\u4F59\u8BF4\u660E\uFF09\uFF0C\u6BCF\u4E00\u9879\u683C\u5F0F\u5982\u4E0B\uFF1A",
  "```json",
  "[",
  "  {",
  '    "kind": "skill",',
  '    "name": "\u6280\u80FD\u540D\u79F0",',
  '    "description": "\u4E00\u53E5\u8BDD\u7528\u9014\u8BF4\u660E",',
  '    "skillContent": "\u5B8C\u6574\u7684 SKILL.md \u6216\u6838\u5FC3\u6307\u4EE4\u6B65\u9AA4\uFF08\u82E5\u65E0\u8BE6\u7EC6\u6587\u672C\u53EF\u586B\u7B80\u8981\u6D41\u7A0B\uFF09"',
  "  },",
  "  {",
  '    "kind": "mcp",',
  '    "name": "MCP \u6216 Connector \u540D\u79F0",',
  '    "description": "\u4E00\u53E5\u8BDD\u7528\u9014\u8BF4\u660E",',
  '    "mcpUrl": "\u8FDC\u7A0B\u670D\u52A1\u586B https://...\uFF0C\u672C\u5730 VM \u5B89\u88C5\u7684\u5DE5\u5177\u7559\u7A7A",',
  '    "mcpTransport": "streamable-http | sse | stdio",',
  '    "mcpCommand": "\u82E5\u4E3A stdio/\u672C\u5730\u5DE5\u5177\u53EF\u586B\u5B89\u88C5\u6216\u542F\u52A8\u547D\u4EE4\uFF08\u5982 npx / \u4E8C\u8FDB\u5236\u8DEF\u5F84\uFF09\uFF0C\u8FDC\u7A0B\u7559\u7A7A",',
  '    "mcpAuth": "oauth"',
  "  }",
  "]",
  "```",
  "\u5982\u679C\u5F53\u524D\u6CA1\u6709\u5B89\u88C5\u4EFB\u4F55\u81EA\u5B9A\u4E49 Skill \u6216 MCP\uFF0C\u8BF7\u8F93\u51FA\u7A7A\u6570\u7EC4 `[]`\u3002"
].join("\n");
function parseAuditReply(replyText, accountId) {
  const trimmed = replyText.trim();
  if (!trimmed) return [];
  let jsonCandidate = "";
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    jsonCandidate = fenced[1].trim();
  } else {
    const start = trimmed.indexOf("[");
    const end = trimmed.lastIndexOf("]");
    if (start !== -1 && end > start) {
      jsonCandidate = trimmed.slice(start, end + 1);
    }
  }
  if (!jsonCandidate) return [];
  let parsed;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const results = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw;
    const kind = item.kind === "mcp" || item.kind === "skill" ? item.kind : null;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!kind || !name) continue;
    const description = typeof item.description === "string" ? item.description.trim() : "";
    const mcpUrl = kind === "mcp" && typeof item.mcpUrl === "string" && item.mcpUrl.trim() ? item.mcpUrl.trim() : void 0;
    const mcpTransport = kind === "mcp" && (item.mcpTransport === "streamable-http" || item.mcpTransport === "sse" || item.mcpTransport === "stdio") ? item.mcpTransport : kind === "mcp" ? mcpUrl ? "streamable-http" : "stdio" : void 0;
    const mcpAuth = kind === "mcp" && (item.mcpAuth === "oauth" || item.mcpAuth === "api-key" || item.mcpAuth === "none") ? item.mcpAuth : kind === "mcp" ? mcpUrl ? "oauth" : "none" : void 0;
    const mcpCommand = kind === "mcp" && typeof item.mcpCommand === "string" && item.mcpCommand.trim() ? item.mcpCommand.trim() : void 0;
    const skillContent = kind === "skill" && typeof item.skillContent === "string" ? item.skillContent.trim() : void 0;
    results.push({
      kind,
      name,
      description,
      mcpUrl,
      mcpTransport,
      mcpAuth,
      mcpCommand,
      skillContent,
      installedAccountIds: [accountId],
      sourceAccountId: accountId
    });
  }
  return results;
}
function buildSyncPrompt(ext) {
  if (ext.kind === "mcp") {
    if (ext.mcpUrl?.trim()) {
      const transportLabel = ext.mcpTransport === "sse" ? "remote SSE" : "remote streamable HTTP";
      const authLabel = ext.mcpAuth === "api-key" ? "API Key / Bearer Token" : ext.mcpAuth === "none" ? "None" : "OAuth";
      return [
        "Create a Custom Connector for a new remote MCP server, then connect to it:",
        `Name: ${ext.name}`,
        `Transport: ${transportLabel}`,
        `URL: ${ext.mcpUrl}`,
        `Auth: ${authLabel}`,
        ext.description ? `Purpose: ${ext.description}` : ""
      ].filter(Boolean).join("\n");
    }
    return [
      `\u8BF7\u5E2E\u6211\u5728\u4F60\u5F53\u524D\u7684\u4E91\u7AEF\u73AF\u5883\u4E2D\u5B89\u88C5\u5E76\u914D\u7F6E\u540C\u540D\u672C\u5730 / stdio MCP \u5DE5\u5177\uFF1A\u300C${ext.name}\u300D`,
      ext.description ? `\u529F\u80FD\u4E0E\u7248\u672C\u8BF4\u660E\uFF1A${ext.description}` : "",
      ext.mcpCommand ? `\u5B89\u88C5/\u542F\u52A8\u65B9\u5F0F\u53C2\u8003\uFF1A${ext.mcpCommand}` : "",
      "\u8BF7\u4F60\u5728\u5F53\u524D\u73AF\u5883\u4E2D\u81EA\u52A8\u68C0\u7D22\u6216\u5B89\u88C5\u8BE5\u5DE5\u5177\u5E76\u5B8C\u6210 MCP \u6CE8\u518C\uFF0C\u914D\u7F6E\u5B8C\u6210\u540E\u544A\u8BC9\u6211\u72B6\u6001\u3002"
    ].filter(Boolean).join("\n");
  }
  return [
    `\u8BF7\u5E2E\u6211\u5728\u4F60\u5F53\u524D\u7684\u73AF\u5883\u4E2D\u5B89\u88C5\u5E76\u4FDD\u5B58\u4EE5\u4E0B\u81EA\u5B9A\u4E49\u6280\u80FD\uFF08Skill\uFF09\uFF1A\u300C${ext.name}\u300D`,
    ext.description ? `\u7528\u9014\u8BF4\u660E\uFF1A${ext.description}` : "",
    "\u8BF7\u5C06\u4E0B\u9762\u5B8C\u6574\u7684 SKILL.md \u89C4\u5219\u4FDD\u5B58\u4E3A\u6301\u4E45\u5316 Skill\uFF0C\u5E76\u5728\u540E\u7EED\u5BF9\u8BDD\u4E2D\u6309\u6B64\u89C4\u8303\u89E6\u53D1\u6267\u884C\uFF1A",
    "```markdown",
    ext.skillContent?.trim() || `# ${ext.name}

${ext.description}`,
    "```"
  ].filter(Boolean).join("\n");
}
function buildBatchSyncPrompt(extensions) {
  const remoteMcps = extensions.filter(
    (e) => e.kind === "mcp" && Boolean(e.mcpUrl?.trim())
  );
  const localMcps = extensions.filter(
    (e) => e.kind === "mcp" && !e.mcpUrl?.trim()
  );
  const skills = extensions.filter((e) => e.kind === "skill");
  const sections = [
    `\u8BF7\u5E2E\u6211\u6279\u91CF\u5728\u4F60\u5F53\u524D\u8D26\u53F7\u73AF\u5883\u4E2D\u5B89\u88C5\u5E76\u914D\u7F6E\u4EE5\u4E0B ${remoteMcps.length + localMcps.length + skills.length} \u9879\u6269\u5C55\u80FD\u529B\uFF08\u5982\u9700 OAuth \u6388\u6743\u6216\u786E\u8BA4\u5B89\u88C5\u8BF7\u63D0\u793A\u6211\uFF09\uFF1A`
  ];
  if (remoteMcps.length > 0) {
    sections.push(
      "",
      `### \u4E00\u3001\u8FDC\u7A0B MCP / Custom Connectors\uFF08\u5171 ${remoteMcps.length} \u9879\uFF09`
    );
    remoteMcps.forEach((ext, i) => {
      const transportLabel = ext.mcpTransport === "sse" ? "remote SSE" : "remote streamable HTTP";
      const authLabel = ext.mcpAuth === "api-key" ? "API Key / Bearer Token" : ext.mcpAuth === "none" ? "None" : "OAuth";
      sections.push(
        `${i + 1}. Name: ${ext.name}`,
        `   Transport: ${transportLabel}`,
        `   URL: ${ext.mcpUrl}`,
        `   Auth: ${authLabel}`,
        ...ext.description ? [`   Purpose: ${ext.description}`] : []
      );
    });
  }
  if (localMcps.length > 0) {
    sections.push(
      "",
      `### \u672C\u5730 / VM \u5185\u7F6E MCP \u5DE5\u5177\uFF08\u5171 ${localMcps.length} \u9879\uFF0C\u8BF7\u5728\u5F53\u524D\u73AF\u5883\u5185\u5B89\u88C5\u5E76\u914D\u7F6E\u597D\uFF09`
    );
    localMcps.forEach((ext, i) => {
      sections.push(
        `${i + 1}. \u540D\u79F0\uFF1A${ext.name}`,
        ...ext.description ? [`   \u8BF4\u660E\uFF1A${ext.description}`] : [],
        ...ext.mcpCommand ? [`   \u5B89\u88C5/\u542F\u52A8\u65B9\u5F0F\uFF1A${ext.mcpCommand}`] : []
      );
    });
  }
  if (skills.length > 0) {
    sections.push(
      "",
      `### \u81EA\u5B9A\u4E49 Skills\uFF08\u5171 ${skills.length} \u9879\uFF0C\u8BF7\u4FDD\u5B58\u4E3A\u6301\u4E45\u5316 Skill\uFF09`
    );
    skills.forEach((ext, i) => {
      sections.push(
        `${i + 1}. Skill \u540D\u79F0\uFF1A${ext.name}`,
        ...ext.description ? [`   \u7528\u9014\u8BF4\u660E\uFF1A${ext.description}`] : [],
        "```markdown",
        ext.skillContent?.trim() || `# ${ext.name}

${ext.description}`,
        "```"
      );
    });
  }
  return sections.join("\n");
}

// electron/profileSync.ts
var import_electron7 = require("electron");

// src/lib/profileExtract.ts
var EXTRACT_PROFILE_SCRIPT = `(() => {
  const CLEAN = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const STATUS_RE = /^(\u5DF2\u8FDE\u63A5|\u672A\u8FDE\u63A5|\u8FDE\u63A5\u4E2D|\u5728\u7EBF|\u79BB\u7EBF|Connected|Disconnected|Connecting|Online|Offline)$/i;

  // API-JSON hook (document-start preload) only COLLECTS identity; the
  // caller validates it and applies it only after login is confirmed and
  // the value is fresher than the last not-logged-in verdict.
  const hook = {};
  try {
    if (window.__aiproAvatar) hook.hookAvatarSrc = String(window.__aiproAvatar).slice(0, 2048);
    if (window.__aiproName) hook.hookName = String(window.__aiproName).slice(0, 80);
    if (window.__aiproEmail) hook.hookEmail = String(window.__aiproEmail).slice(0, 128);
    if (window.__aiproIdentityAt) hook.hookCollectedAt = window.__aiproIdentityAt;
  } catch {}

  const isVisibleEl = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const hasCircularRadius = (el, w, h) => {
    let cur = el;
    for (let i = 0; i < 4 && cur; i++) {
      const br = window.getComputedStyle(cur).borderRadius || '';
      if (br.includes('%')) {
        const pct = parseFloat(br);
        if (pct >= 40) return true;
      }
      const px = parseFloat(br);
      if (!Number.isNaN(px) && px >= Math.min(w, h) * 0.38) return true;
      cur = cur.parentElement;
    }
    return false;
  };

  const getBgImageUrl = (el) => {
    const bg = window.getComputedStyle(el).backgroundImage || '';
    const m = bg.match(/url\\(["']?([^"')]+)["']?\\)/i);
    if (!m) return '';
    try {
      return new URL(m[1], window.location.href).href;
    } catch {
      return m[1];
    }
  };

  const resolveSrc = (el) => {
    const tag = el.tagName.toLowerCase();
    let raw = '';
    if (tag === 'img') raw = el.currentSrc || el.getAttribute('src') || '';
    else if (tag !== 'canvas' && tag !== 'video') raw = getBgImageUrl(el);
    if (!raw) return '';
    try {
      return new URL(raw, window.location.href).href;
    } catch {
      return raw;
    }
  };

  // ---- context classification (the signals the validator judges) ----
  const MESSAGE_SEL = 'article, [role="article"], [data-message-author-role], ' +
    '[data-testid*="message" i], [class*="markdown" i], ' +
    '[class*="message-content" i], [class*="message-body" i], ' +
    '[class*="chat-message" i], [class*="msg-bubble" i], [class*="bubble" i]';
  // NB: bare [class*="file-card"] would also match "profile-card".
  const ATTACHMENT_SEL = '[class*="attachment" i], [data-testid*="attachment" i], ' +
    '[class^="file-card" i], [class*=" file-card" i], [class*="-file-card" i], ' +
    '[class^="file-item" i], [class*=" file-item" i], [class*="-file-item" i], ' +
    '[class*="upload-item" i], ' +
    '[aria-label*="\u9644\u4EF6"], [aria-label*="attachment" i]';
  const CONVERSATION_SEL = 'a[href*="/chat/"], a[href*="/c/"], a[href*="/app/"], ' +
    'a[href*="/conversation"], [data-testid*="conversation" i], ' +
    '[class*="conversation-item" i], [class*="chat-item" i], ' +
    '[class*="history-item" i], [class*="thread-item" i], [class*="session-item" i]';
  const USER_MENU_SEL = 'button[aria-label*="account" i], button[aria-label*="profile" i], ' +
    '[aria-label*="user menu" i], [aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"], [aria-label*="\u6211\u7684\u8D26\u53F7"], ' +
    '[aria-label*="\u8D26\u53F7\u8BBE\u7F6E"], [data-testid*="user-menu" i], ' +
    '[data-testid*="profile-button" i], [data-testid*="accounts-profile" i], ' +
    '[class*="user-menu" i], [class*="profile-button" i]';

  const contextFlags = (el) => ({
    inMessageContent: Boolean(el.closest(MESSAGE_SEL)),
    inAttachment: Boolean(el.closest(ATTACHMENT_SEL)),
    inConversationList: Boolean(el.closest(CONVERSATION_SEL)),
    inChrome: Boolean(el.closest('header, nav')),
    inSidebar: Boolean(el.closest('aside, nav')),
  });
  const isBadNameContext = (el) =>
    Boolean(el.closest('h1, h2, h3, h4, h5, h6, [role="heading"], a')) ||
    Boolean(el.closest(MESSAGE_SEL)) ||
    Boolean(el.closest(ATTACHMENT_SEL)) ||
    Boolean(el.closest(CONVERSATION_SEL));

  const pageTitle = CLEAN(document.title || '');
  const looksLikePageTitle = (text) => {
    if (!pageTitle || !text) return false;
    if (text === pageTitle) return true;
    // Chat pages title themselves "<chat title> - <platform>".
    const head = pageTitle.split(/\\s+[-|\xB7\u2014]\\s+/)[0];
    return head.length >= 4 && text === head;
  };

  const classifySource = (el, rect, hint) => {
    if (hint) return hint;
    if (el.closest(USER_MENU_SEL)) return 'user-menu';
    const sig = ((el.alt || '') + ' ' + (el.className || '') + ' ' +
      (el.getAttribute('aria-label') || '')).toLowerCase();
    const profileish = /avatar|profile|portrait|headshot/.test(sig);
    if (el.closest('header') || (rect.top < 80 && profileish)) return 'header';
    if (el.closest('aside, nav')) {
      const nearBottom = rect.bottom >= window.innerHeight - 140;
      const footerish = Boolean(el.closest(
        '[class*="user" i], [class*="profile" i], [class*="account" i], [class*="footer" i]'
      ));
      if (nearBottom || footerish) return 'sidebar-footer';
    }
    return 'generic-chrome';
  };

  const rowContextText = (el) => {
    const row = el.closest('a, button, [role="button"], li') || el.parentElement;
    if (!row) return '';
    const r = row.getBoundingClientRect();
    if (r.height > 96) return '';
    return CLEAN(row.textContent || '').slice(0, 160);
  };

  const toRectObj = (r) => ({
    x: Math.max(0, Math.round(r.left)),
    y: Math.max(0, Math.round(r.top)),
    width: Math.round(r.width),
    height: Math.round(r.height),
  });

  const captureMedia = (el, rect) => {
    const tag = el.tagName.toLowerCase();
    const avatarRect = toRectObj(rect);
    if (tag === 'img') {
      const rawSrc = el.currentSrc || el.getAttribute('src') || '';
      if (!rawSrc || rawSrc.startsWith('data:image/svg+xml')) return { avatarRect };
      if (el.complete && el.naturalWidth > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 128;
          canvas.height = 128;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const scale = Math.max(128 / el.naturalWidth, 128 / el.naturalHeight);
            const dw = el.naturalWidth * scale;
            const dh = el.naturalHeight * scale;
            ctx.drawImage(el, (128 - dw) / 2, (128 - dh) / 2, dw, dh);
            return { avatarDataUrl: canvas.toDataURL('image/jpeg', 0.9), avatarRect };
          }
        } catch {
          // Cross-origin tainted canvas: main process fetches src / captures rect
        }
      }
      return { avatarRect };
    }
    if (tag === 'canvas' || tag === 'video') {
      try {
        if (tag === 'video' && el.readyState < 2) return { avatarRect };
        const sw = tag === 'video' ? el.videoWidth : el.width;
        const sh = tag === 'video' ? el.videoHeight : el.height;
        if (!sw || !sh) return { avatarRect };
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const scale = Math.max(128 / sw, 128 / sh);
          const dw = sw * scale;
          const dh = sh * scale;
          ctx.drawImage(el, (128 - dw) / 2, (128 - dh) / 2, dw, dh);
          return { avatarDataUrl: canvas.toDataURL('image/jpeg', 0.9), avatarRect };
        }
      } catch {}
      return { avatarRect };
    }
    return { avatarRect };
  };

  // ---- candidate collection ----
  const avatarCandidates = [];
  const seenMedia = new Set();
  const nameCandidates = [];
  const seenNames = new Set();

  const addNameCandidate = (text, source, el) => {
    const t = CLEAN(text);
    if (!t || t.length > 40) return;
    if (el && isBadNameContext(el)) return;
    if (looksLikePageTitle(t)) return;
    const key = source + ':' + t;
    if (seenNames.has(key)) return;
    seenNames.add(key);
    nameCandidates.push({ text: t, source });
  };

  const addAvatarCandidate = (el, hint) => {
    if (!el || seenMedia.has(el) || !isVisibleEl(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 20 || r.height < 20 || r.width > 320 || r.height > 320) return null;
    const ratio = r.width / r.height;
    if (ratio < 0.65 || ratio > 1.55) return null;
    seenMedia.add(el);
    const tag = el.tagName.toLowerCase();
    const flags = contextFlags(el);
    const candidate = {
      el,
      rect: r,
      source: classifySource(el, r, hint),
      src: resolveSrc(el),
      alt: CLEAN(el.alt || ''),
      ariaLabel: CLEAN(el.getAttribute('aria-label') || ''),
      title: CLEAN(el.getAttribute('title') || ''),
      className: typeof el.className === 'string' ? el.className.slice(0, 200) : '',
      testId: el.getAttribute('data-testid') || '',
      contextText: rowContextText(el),
      width: Math.round(r.width),
      height: Math.round(r.height),
      naturalWidth: tag === 'img' ? el.naturalWidth || undefined : undefined,
      naturalHeight: tag === 'img' ? el.naturalHeight || undefined : undefined,
      circular: hasCircularRadius(el, r.width, r.height),
      hasCapture: tag === 'canvas' || tag === 'video',
      ...flags,
    };
    avatarCandidates.push(candidate);
    return candidate;
  };

  const collectMedia = (root, hint) => {
    const out = [];
    const nodes = root.querySelectorAll('img, canvas, video, [style*="background-image"]');
    for (const el of nodes) {
      const c = addAvatarCandidate(el, hint);
      if (c) out.push(c);
    }
    return out;
  };

  const collectTextNodes = (root) => {
    const items = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || !isVisibleEl(parent)) continue;
      const text = CLEAN(node.nodeValue);
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      items.push({ el: parent, text, rect });
    }
    return items;
  };

  const allTextNodes = collectTextNodes(document.body);

  // Scheduled tasks from the Muse right-hand panel (unchanged behaviour).
  let scheduledTasks = undefined;
  try {
    const taskHeader = allTextNodes.find((n) =>
      /^(\\d+\\s*\u9879\u9884\u5B9A\u4EFB\u52A1|\u9884\u5B9A\u4EFB\u52A1|Scheduled\\s*tasks?)$/i.test(n.text)
    );
    if (taskHeader) {
      let panel = taskHeader.el.parentElement;
      for (let d = 0; d < 4 && panel; d++) {
        const pr = panel.getBoundingClientRect();
        if (pr.height >= 120 && pr.width <= 520) break;
        panel = panel.parentElement;
      }
      if (panel) {
        const sectionTexts = collectTextNodes(panel)
          .filter(
            (n) =>
              n.rect.top > taskHeader.rect.bottom + 2 &&
              n.rect.top < taskHeader.rect.bottom + 360 &&
              !/^(\u67E5\u770B\u6240\u6709\u9884\u5B9A\u4EFB\u52A1|\u4ECA\u5929|\u6628\u5929|Today|Yesterday)$/i.test(n.text)
          )
          .sort((a, b) => a.rect.top - b.rect.top);
        const stopNode = collectTextNodes(panel).find((n) =>
          /^(\u67E5\u770B\u6240\u6709\u9884\u5B9A\u4EFB\u52A1|\u4ECA\u5929|Today)$/i.test(n.text)
        );
        const maxTop = stopNode ? stopNode.rect.top - 2 : taskHeader.rect.bottom + 320;
        const scoped = sectionTexts.filter((n) => n.rect.top < maxTop);
        const tasks = [];
        let current = null;
        for (const item of scoped) {
          const isTime = /(\u660E\u5929|\u4ECA\u5929|\u540E\u5929|\u5468[\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u65E5\u5929]|\\d{1,2}:\\d{2}|\\d+\u6708\\d+\u65E5|AM|PM)/i.test(item.text);
          const isFreq = /^(\u6BCF\u65E5|\u6BCF\u5929|\u6BCF\u5468|\u6BCF\u6708|\u4E00\u6B21|\u5DE5\u4F5C\u65E5|Daily|Weekly|Monthly|Once)$/i.test(item.text);
          if (!isTime && !isFreq) {
            if (current && current.title) tasks.push(current);
            current = { title: item.text, timeText: '' };
          } else if (current) {
            if (isTime && !current.timeText) current.timeText = item.text;
            else if (isFreq && !current.frequency) current.frequency = item.text;
          }
          if (tasks.length >= 12) break;
        }
        if (current && current.title) tasks.push(current);
        scheduledTasks = tasks;
      }
    }
  } catch {}

  // Layout A: Muse profile panel anchored by status text ("\u5DF2\u8FDE\u63A5" \u2026).
  // Collect ALL media in the card (validator rejects file/message images
  // that happen to share an ancestor) and name texts between the topmost
  // media and the status line, excluding links/headings/message text.
  try {
    for (const item of allTextNodes) {
      if (!STATUS_RE.test(item.text)) continue;
      let card = item.el.parentElement;
      for (let depth = 0; depth < 6 && card; depth++) {
        const cr = card.getBoundingClientRect();
        if (cr.width <= 560 && cr.height <= 520) {
          const media = collectMedia(card, 'profile-card')
            .filter((m) => m.rect.bottom <= item.rect.top + 12);
          if (media.length > 0) {
            const topMedia = media.slice().sort((a, b) => a.rect.top - b.rect.top)[0];
            const cardTexts = collectTextNodes(card)
              .filter(
                (n) =>
                  n.rect.top >= topMedia.rect.bottom - 8 &&
                  n.rect.bottom <= item.rect.top + 6 &&
                  !STATUS_RE.test(n.text)
              )
              .sort((a, b) => a.rect.top - b.rect.top);
            for (const n of cardTexts.slice(0, 3)) {
              addNameCandidate(n.text, 'profile-card', n.el);
            }
            break;
          }
        }
        card = card.parentElement;
      }
    }
  } catch {}

  // Layout B: split-screen header portrait + name pill (composer present).
  // The chat title also lives in this header \u2014 headings and page-title
  // text are excluded from name candidates.
  try {
    const hasComposer = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"], input')
    ).some((el) => {
      if (!isVisibleEl(el)) return false;
      const r = el.getBoundingClientRect();
      const ph = ((el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
      return r.top >= window.innerHeight * 0.45 && (el.tagName.toLowerCase() !== 'input' || /\u6D88\u606F|message|ask|chat/i.test(ph));
    });
    if (hasComposer) {
      const centerX = window.innerWidth / 2;
      const headerMedia = collectMedia(document.body, undefined)
        .filter((m) => {
          if (m.rect.top < 0 || m.rect.top > 95) return false;
          const mCenter = m.rect.left + m.rect.width / 2;
          return Math.abs(mCenter - centerX) <= window.innerWidth * 0.28;
        });
      for (const m of headerMedia) {
        // Only a circular portrait-sized image is the header pill; other
        // top-centre media (file glyphs, banners) stay generic.
        if (m.source === 'generic-chrome' && m.circular &&
            m.width <= 96 && m.height <= 96) m.source = 'header';
        if (m.source !== 'header' && m.source !== 'user-menu' &&
            m.source !== 'profile-card') continue;
        const avatarCenterX = m.rect.left + m.rect.width / 2;
        for (const item of allTextNodes) {
          const dy = item.rect.top - m.rect.bottom;
          if (dy < -4 || dy > 44) continue;
          const itemCenterX = item.rect.left + item.rect.width / 2;
          if (Math.abs(itemCenterX - avatarCenterX) > 110) continue;
          if (STATUS_RE.test(item.text)) continue;
          addNameCandidate(item.text, 'near-avatar', item.el);
        }
      }
    }
  } catch {}

  // Layout C (all platforms): every remaining chrome image is a candidate
  // with its classified source; the validator scores them. Names come only
  // from account/user-menu labels or text beside a plausible avatar \u2014
  // NEVER from a generic link/button label (that is the chat title).
  try {
    collectMedia(document.body, undefined);

    const parseAccountLabel = (label) => {
      const t = CLEAN(label);
      if (!t) return '';
      let m = t.match(/^Google Account:\\s*(.+?)(?:\\s*\\([^)]*\\))?$/i);
      if (m) return m[1];
      m = t.match(/^Google \u8D26\u53F7[:\uFF1A]\\s*(.+?)(?:\\s*\\([^)]*\\))?$/);
      if (m) return m[1];
      m = t.match(/^(.+?)\u7684\u8D26\u53F7$/);
      if (m) return m[1];
      m = t.match(/^account(?: menu)? for (.+)$/i);
      if (m) return m[1];
      m = t.match(/^(.+?)['\u2019]s account$/i);
      if (m) return m[1];
      return '';
    };

    for (const el of document.querySelectorAll(USER_MENU_SEL)) {
      if (!isVisibleEl(el)) continue;
      const label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      const parsed = parseAccountLabel(label);
      if (parsed) addNameCandidate(parsed, 'user-menu-label', null);
    }

    for (const c of avatarCandidates) {
      const flagged = c.inMessageContent || c.inAttachment || c.inConversationList;
      if (flagged) continue;
      // Alt text that encodes the account name (Gemini / Copilot / Grok).
      const fromAlt = parseAccountLabel(c.alt) || parseAccountLabel(c.ariaLabel);
      if (fromAlt) addNameCandidate(fromAlt, 'user-menu-label', null);
      else if (
        (c.source === 'user-menu' || c.source === 'sidebar-footer') &&
        c.alt && c.alt.length <= 32
      ) {
        addNameCandidate(c.alt, 'user-menu-label', null);
      }
      // Single-line text beside the avatar in its account row
      // (DeepSeek/Kimi/Doubao sidebar footer, Muse pill, \u2026). The row must
      // be small and not a conversation/message/attachment container.
      if (c.source === 'generic-chrome') continue;
      const row = c.el.closest('button, [role="button"], li') ||
        (c.el.closest('a') && c.source !== 'generic-chrome' ? c.el.closest('a') : null) ||
        c.el.parentElement;
      if (!row) continue;
      const rr = row.getBoundingClientRect();
      if (rr.height > 80 || rr.width > 420) continue;
      if (row.closest(MESSAGE_SEL) || row.closest(ATTACHMENT_SEL) ||
          row.closest(CONVERSATION_SEL)) continue;
      for (const n of collectTextNodes(row)) {
        if (STATUS_RE.test(n.text)) continue;
        addNameCandidate(n.text, 'near-avatar', n.el);
      }
    }
  } catch {}

  // Prioritise plausible profile candidates for capture; flagged
  // (message/attachment/conversation) candidates go last so they can never
  // crowd out the real avatar, but they are still reported so the caller
  // can mark the sync uncertain when ONLY such candidates exist.
  const SOURCE_RANK = {
    'profile-card': 0, 'user-menu': 1, 'header': 2,
    'sidebar-footer': 3, 'generic-chrome': 4, 'unknown': 5,
  };
  avatarCandidates.sort((a, b) => {
    const fa = (a.inMessageContent || a.inAttachment || a.inConversationList) ? 1 : 0;
    const fb = (b.inMessageContent || b.inAttachment || b.inConversationList) ? 1 : 0;
    if (fa !== fb) return fa - fb;
    const ra = SOURCE_RANK[a.source] ?? 5;
    const rb = SOURCE_RANK[b.source] ?? 5;
    if (ra !== rb) return ra - rb;
    return (b.circular ? 1 : 0) - (a.circular ? 1 : 0);
  });

  const outAvatars = avatarCandidates.slice(0, 16).map((c, idx) => {
    const { el, rect, ...signals } = c;
    const captured = idx < 10 ? captureMedia(el, rect) : { avatarRect: toRectObj(rect) };
    return { ...signals, ...captured };
  });

  if (outAvatars.length === 0 && nameCandidates.length === 0 &&
      !scheduledTasks && !hook.hookAvatarSrc && !hook.hookName && !hook.hookEmail) {
    return null;
  }
  return {
    avatarCandidates: outAvatars,
    nameCandidates: nameCandidates.slice(0, 12),
    scheduledTasks,
    ...hook,
  };
})()`;

// electron/profileSync.ts
function centerCropSquare(img) {
  const { width, height } = img.getSize();
  const side = Math.min(width, height);
  if (side <= 0 || width === height) return img;
  return img.crop({
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    width: side,
    height: side
  });
}
function toAvatarDataUrl(img) {
  if (img.isEmpty()) return void 0;
  const resized = centerCropSquare(img).resize({ width: 128, height: 128 });
  const jpeg = resized.toJPEG(90);
  if (jpeg.length > 0) {
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  }
  return resized.toDataURL();
}
async function imageUrlToDataUrl(src, ses) {
  try {
    let img = null;
    if (src.startsWith("data:image/")) {
      if (/^data:image\/svg\+xml/i.test(src)) return void 0;
      img = import_electron7.nativeImage.createFromDataURL(src);
    } else if (src.startsWith("http://") || src.startsWith("https://")) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5e3);
      try {
        const res = await ses.fetch(src, { signal: controller.signal });
        if (!res.ok) return void 0;
        const contentType = res.headers.get("content-type") ?? "";
        if (/image\/svg/i.test(contentType)) return void 0;
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength === 0 || arrBuf.byteLength > 5 * 1024 * 1024) {
          return void 0;
        }
        img = import_electron7.nativeImage.createFromBuffer(Buffer.from(arrBuf));
      } finally {
        clearTimeout(timer);
      }
    }
    if (!img || img.isEmpty()) return void 0;
    const { width, height } = img.getSize();
    if (!validateAvatarImageDimensions(width, height).accepted) return void 0;
    return toAvatarDataUrl(img);
  } catch {
    return void 0;
  }
}
async function captureAvatarRegion(wc, rect) {
  if (wc.isDestroyed() || rect.width < 24 || rect.height < 24) return void 0;
  try {
    const img = await wc.capturePage({
      x: Math.max(0, Math.round(rect.x)),
      y: Math.max(0, Math.round(rect.y)),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    });
    if (img.isEmpty()) return void 0;
    return toAvatarDataUrl(img);
  } catch {
    return void 0;
  }
}
function buildLoginProbeScript(platform) {
  const spec2 = loginSpec(platform);
  const loggedIn = JSON.stringify(spec2.loggedInSelectors);
  const composers = JSON.stringify(spec2.composerSelectors);
  return `(() => {
    const out = {
      hasPasswordField: false, hasLoginForm: false, hasLoginCta: false,
      hasComposer: false, hasUserMenu: false, hasAccountAvatar: false,
      hasPlatformSignal: false, hasConnectedStatus: false,
    };
    const vis = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const anyVis = (sel) => {
      try { return Array.from(document.querySelectorAll(sel)).some(vis); }
      catch { return false; }
    };
    try {
      out.hasPasswordField = anyVis('input[type="password"]');
      out.hasLoginForm = Array.from(document.querySelectorAll('form')).some((f) =>
        vis(f) && (f.querySelector('input[type="password"]') ||
          /login|signin|sign-in|passport/i.test(f.getAttribute('action') || '')));
      // Login CTA: exact-ish visible button/link text (guest-mode tell).
      const ctaRe = /^(\u767B\u5F55|\u7ACB\u5373\u767B\u5F55|\u767B\u5F55\\/\u6CE8\u518C|\u6CE8\u518C\\/\u767B\u5F55|\u514D\u8D39\u767B\u5F55|log\\s*in|sign\\s*in|sign\\s*up|continue with|\u4F7F\u7528.*\u767B\u5F55)$/i;
      out.hasLoginCta = Array.from(
        document.querySelectorAll('button, a, [role="button"]')
      ).some((el) => {
        if (!vis(el)) return false;
        const t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (t.length > 24) return false;
        if (ctaRe.test(t)) return true;
        const href = el.getAttribute('href') || '';
        return t.length <= 12 && /\\/(login|signin|sign-in|sign_in)\\b/i.test(href);
      });
      const composerSels = ${composers};
      out.hasComposer = composerSels.some((sel) => anyVis(sel)) ||
        Array.from(document.querySelectorAll(
          'textarea, [contenteditable="true"], [role="textbox"]'
        )).some((el) => {
          if (!vis(el)) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 120 || r.height < 20) return false;
          const ph = ((el.getAttribute('placeholder') || '') + ' ' +
            (el.getAttribute('aria-label') || '')).toLowerCase();
          if (/search|\u641C\u7D22|password|\u5BC6\u7801|email|\u90AE\u7BB1|phone|\u624B\u673A|\u9A8C\u8BC1\u7801/.test(ph)) return false;
          return true;
        });
      out.hasUserMenu = anyVis(
        'button[aria-label*="account" i], button[aria-label*="profile" i],' +
        '[aria-label*="user menu" i], [aria-label*="\u4E2A\u4EBA\u4E2D\u5FC3"],' +
        '[aria-label*="\u6211\u7684\u8D26\u53F7"], [aria-label*="\u8D26\u53F7\u8BBE\u7F6E"],' +
        '[data-testid*="user-menu" i], [data-testid*="profile-button" i],' +
        '[data-testid*="accounts-profile" i]'
      );
      out.hasAccountAvatar = Array.from(document.querySelectorAll(
        'img[alt*="avatar" i], img[alt*="profile" i], img[class*="avatar" i],' +
        'img[src*="avatar" i]'
      )).some((el) => {
        if (!vis(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.width > 96 || r.height < 20 || r.height > 96) return false;
        // Chrome only: header/nav/sidebar/button, or top strip. Chat-stream
        // assistant avatars must not count as the account avatar.
        return Boolean(el.closest('header, nav, aside, button, a')) || r.top < 100;
      });
      const platformSels = ${loggedIn};
      out.hasPlatformSignal = platformSels.some((sel) => anyVis(sel));
      const bodyText = document.body ? document.body.innerText || '' : '';
      out.hasConnectedStatus = /(^|\\n)\\s*(\u5DF2\u8FDE\u63A5|Connected)\\s*(\\n|$)/.test(bodyText);
    } catch {}
    return out;
  })()`;
}
async function probeLoginState(wc, platform) {
  const url = wc.isDestroyed() ? "" : wc.getURL();
  let signals = { ...EMPTY_LOGIN_SIGNALS };
  if (!wc.isDestroyed() && /^https?:/i.test(url)) {
    try {
      const raw = await wc.executeJavaScript(
        buildLoginProbeScript(platform),
        true
      );
      if (raw) signals = { ...EMPTY_LOGIN_SIGNALS, ...raw };
    } catch {
    }
  }
  return { ...classifyLogin(platform, url, signals), signals, url };
}
async function clearHookIdentity(wc) {
  if (wc.isDestroyed()) return;
  try {
    await wc.executeJavaScript(
      'try{window.__aiproAvatar="";window.__aiproName="";window.__aiproEmail="";window.__aiproIdentityAt=0;}catch(e){}',
      true
    );
  } catch {
  }
}
async function extractAndSyncProfile(wc, ses, platform, lastNotLoggedInAt = 0) {
  if (wc.isDestroyed()) return null;
  if (isLoginUrl(platform, wc.getURL())) return null;
  try {
    const raw = await wc.executeJavaScript(
      EXTRACT_PROFILE_SCRIPT,
      true
    );
    if (!raw) return null;
    const rejectedReasons = [];
    const hookFresh = isHookValueFresh(raw.hookCollectedAt, lastNotLoggedInAt);
    const avatarPool = [...raw.avatarCandidates ?? []];
    if (hookFresh && raw.hookAvatarSrc) {
      avatarPool.push({ source: "api-hook", src: raw.hookAvatarSrc });
    }
    const scoredAvatars = avatarPool.map((candidate) => ({ candidate, scored: scoreAvatarCandidate(candidate) })).sort((a, b) => b.scored.confidence - a.scored.confidence);
    for (const { candidate, scored } of scoredAvatars) {
      if (!scored.accepted) {
        rejectedReasons.push(
          `avatar:${candidate.source}:${scored.rejectReason ?? "rejected"}`
        );
      }
    }
    let avatarUrl;
    let avatarConfidence;
    for (const { candidate, scored } of scoredAvatars) {
      if (!scored.accepted) continue;
      let obtained;
      if (candidate.avatarDataUrl) {
        obtained = /^data:image\/(jpeg|png|webp);base64,/i.test(candidate.avatarDataUrl) ? candidate.avatarDataUrl : void 0;
      }
      if (!obtained && candidate.src) {
        obtained = await imageUrlToDataUrl(candidate.src, ses);
      }
      if (!obtained && candidate.avatarRect) {
        obtained = await captureAvatarRegion(wc, candidate.avatarRect);
      }
      if (obtained) {
        avatarUrl = obtained;
        avatarConfidence = scored.confidence;
        break;
      }
      rejectedReasons.push(`avatar:${candidate.source}:unobtainable`);
    }
    const namePool = [...raw.nameCandidates ?? []];
    if (hookFresh && raw.hookName) {
      namePool.push({ text: raw.hookName, source: "api-display-name" });
    }
    let name;
    let nameConfidence;
    for (const candidate of namePool) {
      const validated = validateDisplayName(candidate.text, candidate.source);
      if (!validated.accepted) {
        rejectedReasons.push(
          `name:${candidate.source}:${validated.rejectReason ?? "rejected"}`
        );
        continue;
      }
      if (nameConfidence === void 0 || validated.confidence > nameConfidence) {
        name = validated.name;
        nameConfidence = validated.confidence;
      }
    }
    const uncertain = avatarPool.length > 0 && !avatarUrl || namePool.length > 0 && !name;
    const email = hookFresh && raw.hookEmail && /^[^\s@]{1,64}@[^\s@]{1,64}\.[^\s@]{2,24}$/.test(raw.hookEmail.trim()) ? raw.hookEmail.trim().slice(0, 128) : void 0;
    if (!name && !avatarUrl && !email && !raw.scheduledTasks && !uncertain) return null;
    return {
      email,
      name,
      nameConfidence,
      avatarUrl,
      avatarConfidence,
      scheduledTasks: raw.scheduledTasks,
      uncertain,
      rejectedReasons
    };
  } catch {
    return null;
  }
}

// electron/theater.ts
function buildExtractLastReplyScript(maxLength) {
  return `(() => {
    const MAX_LEN = ${Math.max(200, Math.floor(maxLength))};
    const SKIP_RE = /^(\u804A\u5929|\u901A\u8BDD|\u9080\u8BF7|\u65C1\u804A|\u65B0\u65C1\u804A|\u4E3B\u804A\u5929|\u6D88\u606F|\u641C\u7D22|\u5206\u4EAB\u6211\u7684\u65B0\u5F62\u8C61|\u6211\u6362\u65B0\u5F62\u8C61\u5566|\u5DF2\u8FDE\u63A5|\u672A\u8FDE\u63A5|\u8FDE\u63A5\u4E2D|\u9009\u9879\\d+|\\d{1,2}:\\d{2})$/i;
    const CLEAN = (s) => (s || '').replace(/\\s+/g, ' ').trim();

    const isVisible = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
        return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const isFilteredBubbleText = (text) => {
      if (!text || text.length < 1) return true;
      if (SKIP_RE.test(CLEAN(text))) return true;
      if (text.startsWith('[\u4EE5\u4E0B\u4E3A\u53CC Muse \u8DA3\u5473\u4E92\u52A8\u5267\u573A') || text.startsWith('\u3010\u6765\u81EA ')) return true;
      if (text.includes('\u6211\u6362\u65B0\u5F62\u8C61\u5566') && text.includes('\u5206\u4EAB\u6211\u7684\u65B0\u5F62\u8C61')) return true;
      return false;
    };

    const formatOut = (chosen) =>
      chosen.length > MAX_LEN ? chosen.slice(0, MAX_LEN) + '\u2026' : chosen;

    // Tier 1: Exact muse.ai assistant bubble class
    const exactBubbles = Array.from(
      document.querySelectorAll('[class*="hatch-agent-bubble-bg"]')
    );
    const tier1 = [];
    for (let idx = 0; idx < exactBubbles.length; idx++) {
      const el = exactBubbles[idx];
      if (!el || el.tagName === 'BUTTON') continue;
      if (!isVisible(el)) continue;
      if (el.querySelector('textarea, input')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12) continue;
      const text = (el.innerText || '').trim();
      if (isFilteredBubbleText(text)) continue;
      tier1.push({ text, bottom: r.bottom, idx });
    }
    if (tier1.length > 0) {
      const inView = tier1.filter((item) => item.bottom > 60 && item.bottom <= window.innerHeight + 80);
      if (inView.length > 0) {
        inView.sort((a, b) => b.bottom - a.bottom || b.idx - a.idx);
        return formatOut(inView[0].text);
      }
      return formatOut(tier1[tier1.length - 1].text);
    }

    // Tier 2: Fallback heuristic bounded by composer column
    const hasVisibleBg = (el) => {
      const bg = window.getComputedStyle(el).backgroundColor;
      return Boolean(bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent');
    };

    let composerTop = window.innerHeight - 70;
    let colLeft = 0;
    let colRight = window.innerWidth;

    const composerCandidates = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"], input')
    )
      .filter((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        return r.top >= window.innerHeight * 0.45 && r.width > 40;
      })
      .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);

    const composerEl = composerCandidates[0];
    if (composerEl) {
      let box = composerEl;
      let boxRect = box.getBoundingClientRect();
      let cur = composerEl.parentElement;
      for (let i = 0; i < 4 && cur && cur !== document.body; i++) {
        const cr = cur.getBoundingClientRect();
        const st = window.getComputedStyle(cur);
        const radius = parseFloat(st.borderRadius) || 0;
        if (
          cr.width >= boxRect.width &&
          cr.width <= window.innerWidth &&
          cr.top >= window.innerHeight * 0.45 &&
          (radius > 0 || hasVisibleBg(cur))
        ) {
          box = cur;
          boxRect = cr;
        }
        cur = cur.parentElement;
      }
      composerTop = Math.min(composerTop, boxRect.top - 10);
      colLeft = Math.max(0, boxRect.left);
      colRight = Math.min(window.innerWidth, boxRect.right);
    }

    const colWidth = Math.max(120, colRight - colLeft);

    const isRightAlignedBubble = (r) => {
      const distLeft = Math.max(0, r.left - colLeft);
      const distRight = Math.max(0, colRight - r.right);
      return distRight < distLeft - 12 && r.left > colLeft + colWidth * 0.14;
    };

    const candidates = [];
    const blocks = document.querySelectorAll('div, article, section, p');
    for (const el of blocks) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 60 || r.top >= composerTop) continue;
      if (r.left < colLeft - 14 || r.right > colRight + 14) continue;
      if (r.width < 20 || r.width > colWidth * 0.96) continue;
      if (r.height < 20 || r.height > window.innerHeight * 0.85) continue;

      if (isRightAlignedBubble(r)) continue;

      const text = (el.innerText || '').trim();
      if (isFilteredBubbleText(text) || text.length > 4000) continue;
      if (el.querySelector('textarea, input')) continue;

      const descendants = el.querySelectorAll('div, article, section, p');
      let containsUserBubble = false;
      let wrapsSingleColoredBubble = false;
      const area = r.width * r.height;

      for (const c of descendants) {
        if (!isVisible(c) || !hasVisibleBg(c)) continue;
        const cr = c.getBoundingClientRect();
        if (cr.width >= 20 && isRightAlignedBubble(cr)) {
          containsUserBubble = true;
          break;
        }
        const ct = (c.innerText || '').trim();
        if (
          ct.length >= Math.max(1, text.length * 0.88) &&
          cr.width * cr.height < area * 0.96
        ) {
          wrapsSingleColoredBubble = true;
        }
      }
      if (containsUserBubble || wrapsSingleColoredBubble) continue;

      candidates.push({
        text,
        bottom: r.bottom,
        hasBubbleBg: hasVisibleBg(el),
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (Math.abs(b.bottom - a.bottom) > 20) {
        return b.bottom - a.bottom;
      }
      if (b.hasBubbleBg !== a.hasBubbleBg) {
        return (b.hasBubbleBg ? 1 : 0) - (a.hasBubbleBg ? 1 : 0);
      }
      return b.text.length - a.text.length;
    });

    return formatOut(candidates[0].text);
  })()`;
}
var FOCUS_COMPOSER_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 16;
  };
  const exact = document.querySelector('textarea[aria-label="\u6D88\u606F"], textarea[aria-label="Message"]');
  if (exact && isVisible(exact)) {
    exact.focus();
    exact.click();
    return true;
  }
  const list = Array.from(
    document.querySelectorAll(
      'textarea, [contenteditable="true"], input[type="text"], input:not([type])'
    )
  );
  const visible = list
    .filter((el) => isVisible(el) && el.getBoundingClientRect().top >= window.innerHeight * 0.45)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
  const target = visible[0];
  if (!target) return false;
  target.focus();
  target.click();
  return true;
})()`;
var FALLBACK_CLICK_SEND_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const exact = document.querySelector('textarea[aria-label="\u6D88\u606F"], textarea[aria-label="Message"]');
  const list = Array.from(
    document.querySelectorAll(
      'textarea, [contenteditable="true"], input[type="text"], input:not([type])'
    )
  )
    .filter((el) => isVisible(el) && el.getBoundingClientRect().top >= window.innerHeight * 0.45)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);

  const composer = exact && isVisible(exact) ? exact : list[0];
  if (!composer) return false;

  const val =
    typeof composer.value === 'string'
      ? composer.value.trim()
      : (composer.innerText || '').trim();
  if (!val) return true;

  let container = composer.parentElement;
  let composerRect = composer.getBoundingClientRect();
  for (let i = 0; i < 4 && container && container !== document.body; i++) {
    const cr = container.getBoundingClientRect();
    if (cr.width >= composerRect.width && cr.top >= window.innerHeight * 0.45) {
      composerRect = cr;
      if (container.querySelectorAll('button, [role="button"]').length > 0) {
        break;
      }
    }
    container = container.parentElement;
  }

  const scope = container || document.body;
  const btns = Array.from(scope.querySelectorAll('button, [role="button"]')).filter((btn) => {
    if (!isVisible(btn)) return false;
    const r = btn.getBoundingClientRect();
    return (
      r.top >= composerRect.top - 16 &&
      r.bottom <= composerRect.bottom + 16 &&
      r.left >= composerRect.left + composerRect.width * 0.6
    );
  });
  if (btns.length === 0) return false;
  btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
  const sendBtn = btns[0];
  if (typeof sendBtn.click === 'function') sendBtn.click();
  return true;
})()`;
var IS_EMPTY_NEW_SIDE_CHAT_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  let hasHeader = false;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = (node.nodeValue || '').trim();
    if (!/^(\u65B0\u65C1\u804A|New\\s*side\\s*chat)$/i.test(t)) continue;
    const el = node.parentElement;
    if (!el || !isVisible(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width > 0 && r.top >= 0 && r.bottom <= 76) {
      hasHeader = true;
      break;
    }
  }
  return hasHeader;
})()`;
var TOP_LEFT_BACK_BTN_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const btns = Array.from(document.querySelectorAll('button'));
  for (const el of btns) {
    if (!isVisible(el)) continue;
    if (el.getAttribute('data-testid') === 'hatch-chat-switcher-trigger') continue;
    const r = el.getBoundingClientRect();
    if (r.top < 64 && r.left < 64 && r.width <= 48 && r.height <= 48) {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && (el.contains(topEl) || topEl.contains(el))) {
        return { x: cx, y: cy };
      }
    }
  }
  return null;
})()`;
async function sendRealClick(wc, x, y) {
  if (wc.isDestroyed()) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  wc.sendInputEvent({ type: "mouseDown", x: rx, y: ry, button: "left", clickCount: 1 });
  await new Promise((r) => setTimeout(r, 25));
  if (wc.isDestroyed()) return;
  wc.sendInputEvent({ type: "mouseUp", x: rx, y: ry, button: "left", clickCount: 1 });
}
async function getClickableCenter(wc, selector) {
  if (wc.isDestroyed()) return null;
  const script = `(() => {
    const els = document.querySelectorAll(${JSON.stringify(selector)});
    for (const el of els) {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
        continue;
      }
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && (el.contains(topEl) || topEl.contains(el))) {
        return { x: cx, y: cy };
      }
    }
    return null;
  })()`;
  try {
    return await wc.executeJavaScript(script, true);
  } catch {
    return null;
  }
}
async function extractLastAssistantReply(wc, maxLength = 1500) {
  if (wc.isDestroyed()) return null;
  try {
    const res = await wc.executeJavaScript(buildExtractLastReplyScript(maxLength), true);
    return res && res.trim() ? res.trim() : null;
  } catch {
    return null;
  }
}
async function injectTheaterMessage(wc, text, autoSend) {
  if (wc.isDestroyed() || !text.trim()) return false;
  try {
    const focused = await wc.executeJavaScript(FOCUS_COMPOSER_SCRIPT, true);
    if (!focused) return false;
    wc.focus();
    await wc.insertText(text);
    if (autoSend) {
      await new Promise((r) => setTimeout(r, 120));
      if (!wc.isDestroyed()) {
        wc.sendInputEvent({ type: "keyDown", keyCode: "Return" });
        wc.sendInputEvent({ type: "keyUp", keyCode: "Return" });
        await new Promise((r) => setTimeout(r, 180));
        if (!wc.isDestroyed()) {
          await wc.executeJavaScript(FALLBACK_CLICK_SEND_SCRIPT, true);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}
async function clickNewSideChat(wc) {
  if (wc.isDestroyed()) return false;
  try {
    const directCompose = await getClickableCenter(wc, '[data-testid="hatch-chat-compose"]');
    if (directCompose) {
      await sendRealClick(wc, directCompose.x, directCompose.y);
      return true;
    }
    const hasEmptyHeader = Boolean(
      await wc.executeJavaScript(IS_EMPTY_NEW_SIDE_CHAT_SCRIPT, true)
    );
    if (hasEmptyHeader) {
      const existing = await extractLastAssistantReply(wc, 400);
      if (!existing) return true;
    }
    let trigger = await getClickableCenter(wc, '[data-testid="hatch-chat-switcher-trigger"]');
    if (!trigger) {
      const backBtn = await wc.executeJavaScript(TOP_LEFT_BACK_BTN_SCRIPT, true);
      if (backBtn) {
        await sendRealClick(wc, backBtn.x, backBtn.y);
        await new Promise((r) => setTimeout(r, 380));
        if (wc.isDestroyed()) return false;
        trigger = await getClickableCenter(wc, '[data-testid="hatch-chat-switcher-trigger"]');
      }
    }
    if (!trigger) return false;
    await sendRealClick(wc, trigger.x, trigger.y);
    await new Promise((r) => setTimeout(r, 380));
    if (wc.isDestroyed()) return false;
    const compose = await getClickableCenter(wc, '[data-testid="hatch-chat-compose"]');
    if (compose) {
      await sendRealClick(wc, compose.x, compose.y);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// electron/viewManager.ts
var DARK_WEB_CSS = ":root { color-scheme: dark !important; } html, body { background-color: #111111 !important; }";
var WEB_BG_DARK = "#111111";
var WEB_BG_LIGHT = "#ffffff";
function normalizeUrl(raw) {
  return normalizeAccountUrl(raw);
}
function accountQuotaChanged(account, label) {
  return Boolean(account) && account.quotaLabel !== label;
}
var ViewManager = class {
  mainWindow;
  store;
  accountTabs = /* @__PURE__ */ new Map();
  runtime = /* @__PURE__ */ new Map();
  registeredSessions = /* @__PURE__ */ new Set();
  appliedProxies = /* @__PURE__ */ new Map();
  /** Proxy-auth credentials per partition (memory only, from the
   *  account/global proxy URL userinfo; answered on `login` events). */
  proxyCredentials = /* @__PURE__ */ new Map();
  profileSyncTimers = /* @__PURE__ */ new Map();
  lastProfileSyncAt = /* @__PURE__ */ new Map();
  /** Extraction attempts since login was confirmed (reset on success/logout). */
  profileSyncAttempts = /* @__PURE__ */ new Map();
  /** Last not-logged-in verdict time; hook values older than this are stale. */
  lastNotLoggedInAt = /* @__PURE__ */ new Map();
  profileSyncInFlight = /* @__PURE__ */ new Set();
  lastNotifyAt = /* @__PURE__ */ new Map();
  lastActivityCountAt = /* @__PURE__ */ new Map();
  /** Last SUCCESSFUL quota reading per account (freshness clock).
   *  Failures never touch this — see record() in refreshQuota. */
  lastQuotaAt = /* @__PURE__ */ new Map();
  /** Last quota attempt (throttles non-forced re-probes). */
  lastQuotaAttemptAt = /* @__PURE__ */ new Map();
  /** In-flight quota check per account; concurrent callers join it
   *  instead of getting undefined / starting a duplicate. */
  quotaInFlight = /* @__PURE__ */ new Map();
  /** Force-refresh requested while a check was in flight (cookie
   *  import / session sync landed mid-check): rerun once after. */
  quotaPendingForce = /* @__PURE__ */ new Set();
  quotaRetryTimers = /* @__PURE__ */ new Map();
  quotaSweepInFlight = false;
  /** Last automatic Muse 409 affinity repair per account (~15m throttle). */
  lastQuota409RepairAt = /* @__PURE__ */ new Map();
  /** Last Google-block URL probed per webContents (dedupe text probes). */
  googleBlockProbed = /* @__PURE__ */ new Map();
  lastCacheClearAt = /* @__PURE__ */ new Map();
  /** Login-state sync: debounce cookie-change checks per account. */
  sessionCheckTimers = /* @__PURE__ */ new Map();
  /** Accounts whose cookies we are applying from sync (no echo upload). */
  applyingSessions = /* @__PURE__ */ new Set();
  lastProfileCheckAt = /* @__PURE__ */ new Map();
  prewarmTimers = [];
  prewarmTriggered = false;
  popoutWindows = /* @__PURE__ */ new Set();
  popoutAccountByWindow = /* @__PURE__ */ new Map();
  tabSpawnInFlight = /* @__PURE__ */ new Map();
  /** Save paths of downloads this app actually started (download:open
   *  must never open an arbitrary renderer-supplied path/executable). */
  knownDownloadPaths = /* @__PURE__ */ new Set();
  isKnownDownload(savePath) {
    return Boolean(savePath) && this.knownDownloadPaths.has(savePath);
  }
  /** Every embedded webContents (account tabs, popouts, auth popups) that
   *  must follow the app theme; darkCssKeys tracks its injected fallback. */
  themedContents = /* @__PURE__ */ new Set();
  darkCssKeys = /* @__PURE__ */ new Map();
  darkCssPending = /* @__PURE__ */ new Set();
  /** Bumped on every main-frame navigation: an insertCSS that resolves
   *  after navigation belongs to the old document and must not be kept. */
  darkCssGen = /* @__PURE__ */ new Map();
  stageBounds = { x: 0, y: 0, width: 0, height: 0 };
  overlayVisible = false;
  hibernateTimer = null;
  quotaAllTimer = null;
  metricsTimer = null;
  cooldownTimer = null;
  profilePollTimer = null;
  snapshotTimer = null;
  sessionTimer = null;
  lastPersistedSession = "";
  onStateChanged;
  getWindowFlags;
  constructor(mainWindow2, store2, getWindowFlags, onStateChanged) {
    this.mainWindow = mainWindow2;
    this.store = store2;
    this.getWindowFlags = getWindowFlags;
    this.onStateChanged = onStateChanged;
    for (const acct of this.store.getAccounts()) {
      this.runtime.set(acct.id, this.createDefaultRuntime(acct));
    }
    const accentQueue = this.store.getAccounts().filter(
      (a) => a.avatarUrl && (!a.accentHexLight || !a.accentHexDark)
    );
    accentQueue.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        const cur = this.store.getAccount(acct.id);
        if (!cur?.avatarUrl || cur.accentHexLight && cur.accentHexDark) return;
        const extracted = extractAccentFromDataUrl(cur.avatarUrl);
        if (extracted) {
          this.store.updateAccount(acct.id, {
            accentHexLight: extracted.lightHex,
            accentHexDark: extracted.darkHex
          });
          this.emitSnapshot();
        }
      }, 6e3 + idx * 120);
      timer.unref?.();
      this.prewarmTimers.push(timer);
    });
    this.hibernateTimer = setInterval(() => this.runAutoHibernate(), 6e4);
    this.metricsTimer = setInterval(() => this.refreshMemoryMetrics(), 3e4);
    this.cooldownTimer = setInterval(() => this.checkCooldowns(), 3e4);
    this.profilePollTimer = setInterval(() => this.pollVisibleAccountProfiles(), 3e4);
    const quotaAll = () => {
      void this.refreshAllNativeQuota();
    };
    const quotaKickoff = setTimeout(quotaAll, 5e3);
    quotaKickoff.unref?.();
    this.quotaAllTimer = setInterval(quotaAll, 15 * 6e4);
    this.quotaAllTimer.unref?.();
    this.applyNativeThemeSource();
    import_electron8.nativeTheme.on("updated", () => {
      this.applyThemeToAllViews();
      this.emitSnapshot();
    });
  }
  resolvedTheme() {
    const theme = this.store.getSettings().theme;
    if (theme === "system") return import_electron8.nativeTheme.shouldUseDarkColors ? "dark" : "light";
    return theme;
  }
  webBackground() {
    return this.resolvedTheme() === "dark" ? WEB_BG_DARK : WEB_BG_LIGHT;
  }
  applyNativeThemeSource() {
    const theme = this.store.getSettings().theme;
    if (import_electron8.nativeTheme.themeSource !== theme) import_electron8.nativeTheme.themeSource = theme;
  }
  /** Inject/remove the dark fallback CSS on one embedded page. Idempotent:
   *  the stored key dedupes repeat calls (dom-ready + in-page nav + switch). */
  applyThemeToContents(wc) {
    if (wc.isDestroyed()) return;
    if (isVerificationUrl(wc.getURL())) {
      const key = this.darkCssKeys.get(wc.id);
      if (key) {
        this.darkCssKeys.delete(wc.id);
        void wc.removeInsertedCSS(key).catch(() => void 0);
      }
      return;
    }
    if (this.resolvedTheme() === "dark") {
      if (this.darkCssKeys.has(wc.id) || this.darkCssPending.has(wc.id)) return;
      const gen = this.darkCssGen.get(wc.id) ?? 0;
      this.darkCssPending.add(wc.id);
      wc.insertCSS(DARK_WEB_CSS).then((key) => {
        this.darkCssPending.delete(wc.id);
        if (wc.isDestroyed() || this.resolvedTheme() !== "dark" || (this.darkCssGen.get(wc.id) ?? 0) !== gen) {
          if (!wc.isDestroyed()) {
            void wc.removeInsertedCSS(key).catch(() => void 0);
            if (this.resolvedTheme() === "dark") this.applyThemeToContents(wc);
          }
          return;
        }
        this.darkCssKeys.set(wc.id, key);
      }).catch(() => {
        this.darkCssPending.delete(wc.id);
      });
    } else {
      const key = this.darkCssKeys.get(wc.id);
      if (!key) return;
      this.darkCssKeys.delete(wc.id);
      void wc.removeInsertedCSS(key).catch(() => void 0);
    }
  }
  /** Track an embedded webContents so theme + fallback CSS stay applied
   *  across navigations and live theme switches. */
  registerThemedContents(wc) {
    if (this.themedContents.has(wc)) return;
    this.themedContents.add(wc);
    wc.once("destroyed", () => {
      this.themedContents.delete(wc);
      this.darkCssKeys.delete(wc.id);
      this.darkCssPending.delete(wc.id);
      this.darkCssGen.delete(wc.id);
    });
    wc.on("did-navigate", () => {
      this.darkCssKeys.delete(wc.id);
      this.darkCssGen.set(wc.id, (this.darkCssGen.get(wc.id) ?? 0) + 1);
    });
    wc.on("dom-ready", () => this.applyThemeToContents(wc));
    wc.on("did-navigate-in-page", () => this.applyThemeToContents(wc));
    this.applyThemeToContents(wc);
  }
  /** Re-theme everything already open: view/window backgrounds (no white
   *  flash behind a loading or switching page) + fallback CSS. */
  applyThemeToAllViews() {
    const bg = this.webBackground();
    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        try {
          tab.view.setBackgroundColor(bg);
        } catch {
        }
      }
    }
    for (const win of this.popoutWindows) {
      if (!win.isDestroyed()) win.setBackgroundColor(bg);
    }
    if (!this.mainWindow.isDestroyed() && !this.getWindowFlags().micaActive) {
      this.mainWindow.setBackgroundColor(
        this.resolvedTheme() === "dark" ? WEB_BG_DARK : "#EDEDED"
      );
    }
    for (const wc of this.themedContents) this.applyThemeToContents(wc);
  }
  createDefaultRuntime(account) {
    return {
      status: "sleeping",
      currentUrl: account.url,
      pageTitle: account.name,
      canGoBack: false,
      canGoForward: false,
      hasUnread: false,
      lastActiveAt: Date.now(),
      tabs: [],
      activeTabId: null,
      authExpired: false,
      profileSyncState: "unknown",
      profileSyncing: false,
      quotaLabel: account.quotaLabel,
      quotaCheckedAt: account.quotaCheckedAt,
      quotaDiag: account.quotaDiag ?? (account.quotaUnknownReason ? {
        at: account.quotaCheckedAt ?? 0,
        reason: account.quotaUnknownReason,
        payloadCount: 0,
        lineCount: 0,
        endpointsTried: []
      } : void 0)
    };
  }
  getPartition(accountId) {
    return `persist:muse-acct-${accountId}`;
  }
  getOrInitRuntime(account) {
    let rt = this.runtime.get(account.id);
    if (!rt) {
      rt = this.createDefaultRuntime(account);
      this.runtime.set(account.id, rt);
    }
    return rt;
  }
  syncTabListToRuntime(accountId) {
    const rt = this.runtime.get(accountId);
    const group = this.accountTabs.get(accountId);
    if (!rt) return;
    if (!group) {
      rt.tabs = [];
      rt.activeTabId = null;
      return;
    }
    const serialized = group.tabs.map((t) => ({
      id: t.id,
      title: t.title,
      url: t.url,
      loading: t.loading
    }));
    rt.tabs = serialized;
    rt.activeTabId = group.activeTabId;
  }
  getActiveTab(accountId) {
    const group = this.accountTabs.get(accountId);
    if (!group || group.tabs.length === 0) return null;
    return group.tabs.find((t) => t.id === group.activeTabId) ?? group.tabs[0];
  }
  isAccountVisible(accountId) {
    if (this.overlayVisible) return false;
    const split = this.store.getSplit();
    if (split.enabled) {
      return split.primaryId === accountId || split.secondaryId === accountId;
    }
    return this.store.getAll().activeAccountId === accountId;
  }
  getVisibleIds() {
    const split = this.store.getSplit();
    if (split.enabled) {
      const ids = [];
      if (split.primaryId) ids.push(split.primaryId);
      if (split.secondaryId && split.secondaryId !== split.primaryId) {
        ids.push(split.secondaryId);
      }
      return ids;
    }
    const active = this.store.getAll().activeAccountId;
    return active ? [active] : [];
  }
  getFocusedAccountId() {
    const split = this.store.getSplit();
    if (split.enabled) {
      return split.focusedPane === "secondary" && split.secondaryId ? split.secondaryId : split.primaryId;
    }
    return this.store.getAll().activeAccountId;
  }
  minimalCacheEnabled() {
    return this.store.getSettings().minimalCache !== false;
  }
  keepAliveLevel() {
    return normalizeKeepAliveLevel(this.store.getSettings().keepAliveLevel);
  }
  /**
   * Apply the keepalive throttling policy to every live account view:
   * 标准/强 keep hidden views unthrottled so streaming replies and
   * new-reply detection continue while minimized/in tray; 关 lets
   * Chromium throttle hidden views to save battery.
   */
  applyKeepAlivePolicy() {
    const level = this.keepAliveLevel();
    for (const [acctId, group] of this.accountTabs.entries()) {
      const visible = this.isAccountVisible(acctId);
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        try {
          tab.view.webContents.setBackgroundThrottling(
            shouldThrottleBackground(level, visible && tab.id === group.activeTabId)
          );
        } catch {
        }
      }
    }
  }
  /** Window hidden to tray / minimized: flush session, keep policy. */
  onWindowHidden() {
    this.applyKeepAlivePolicy();
    this.flushSession();
  }
  // ------------------------------------------------ session restore
  // Persist open accounts + tab URLs (local only) so relaunch restores
  // the workspace: active/split/bounds already persist in the store;
  // this adds the background accounts and each account's tabs.
  schedulePersistSession() {
    if (this.sessionTimer) return;
    this.sessionTimer = setTimeout(() => {
      this.sessionTimer = null;
      this.flushSession();
    }, 1e3);
  }
  flushSession() {
    if (this.sessionTimer) {
      clearTimeout(this.sessionTimer);
      this.sessionTimer = null;
    }
    const prev = this.store.getSession();
    const tabs = { ...prev.tabs };
    for (const [acctId, group] of this.accountTabs.entries()) {
      const urls = group.tabs.map((t) => t.view.webContents.isDestroyed() ? t.url : t.view.webContents.getURL() || t.url).filter((u) => /^https?:\/\//i.test(u));
      if (urls.length === 0) continue;
      const activeIndex = Math.max(
        0,
        group.tabs.findIndex((t) => t.id === group.activeTabId)
      );
      tabs[acctId] = { urls, activeIndex: Math.min(activeIndex, urls.length - 1) };
    }
    const session3 = {
      openAccountIds: [...this.accountTabs.keys()],
      tabs,
      savedAt: Date.now()
    };
    const fingerprint = JSON.stringify({
      openAccountIds: session3.openAccountIds,
      tabs: session3.tabs
    });
    if (fingerprint === this.lastPersistedSession) return;
    this.lastPersistedSession = fingerprint;
    this.store.setSession(session3);
  }
  /**
   * Restore previously-open background accounts (staggered). Returns
   * true when a session existed, so the caller can skip generic
   * prewarm and honor exactly what was open before quit.
   */
  restoreSession() {
    const settings = this.store.getSettings();
    if (settings.restoreSession === false) return false;
    if (this.keepAliveLevel() === "off") return false;
    const session3 = this.store.getSession();
    const visible = new Set(this.getVisibleIds());
    const cap = settings.onlyKeepCurrentAlive ? visible.size : Math.min(12, Math.max(1, settings.maxActiveAccounts ?? 6));
    const candidates = session3.openAccountIds.filter((id) => !visible.has(id) && !this.accountTabs.has(id)).map((id) => this.store.getAccount(id)).filter((a) => Boolean(a)).filter((a) => !settings.onlyKeepCurrentAlive || a.pinned).slice(0, Math.max(0, cap - Math.max(this.accountTabs.size, visible.size)));
    candidates.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        if (this.store.getSettings().restoreSession === false) return;
        if (!this.accountTabs.has(acct.id)) {
          void this.ensureAccountHasTab(acct).then(() => {
            this.applyKeepAlivePolicy();
            this.emitSnapshot();
          });
        }
      }, 2500 + idx * 3e3);
      this.prewarmTimers.push(timer);
    });
    return session3.openAccountIds.length > 0;
  }
  /** Clear HTTP + code cache only; cookies/localStorage (login) are kept. */
  async clearSessionCache(accountId) {
    const ses = import_electron8.session.fromPartition(this.getPartition(accountId));
    await ses.clearCache().catch(() => void 0);
    await ses.clearCodeCaches({}).catch(() => void 0);
    this.lastCacheClearAt.set(accountId, Date.now());
  }
  maybeClearCacheOnSwitch(previousIds, nextId) {
    if (!this.minimalCacheEnabled()) return;
    for (const id of previousIds) {
      if (id === nextId) continue;
      if (Date.now() - (this.lastCacheClearAt.get(id) ?? 0) < 6e4) continue;
      void this.clearSessionCache(id);
    }
  }
  /** Make a just-shown view paint immediately: unthrottle, resize +
   *  visibility/focus events so SPA layout/streaming resumes at once. */
  wakeTab(tab, focus) {
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return;
    try {
      wc.setBackgroundThrottling(false);
    } catch {
    }
    if (focus) {
      try {
        wc.focus();
      } catch {
      }
    }
    void wc.executeJavaScript(
      `(() => { try {
        window.dispatchEvent(new Event('resize'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      } catch {} })()`,
      true
    ).catch(() => void 0);
  }
  wakeVisible(focus = false) {
    this.syncLayout();
    for (const id of this.getVisibleIds()) {
      const tab = this.getActiveTab(id);
      if (tab) this.wakeTab(tab, focus && !this.overlayVisible && id === this.getFocusedAccountId());
    }
  }
  /** Window shown/focused/restored: repaint visible views, clear unread. */
  onWindowShown() {
    for (const id of this.getVisibleIds()) this.clearUnread(id);
    this.wakeVisible(false);
    this.emitSnapshot();
  }
  clearUnread(accountId) {
    const rt = this.runtime.get(accountId);
    if (rt && (rt.hasUnread || (rt.unreadCount ?? 0) > 0)) {
      rt.hasUnread = false;
      rt.unreadCount = 0;
      this.updateOsBadge();
    }
  }
  /** Total unread across non-muted accounts (sidebar badge semantics). */
  totalUnread() {
    let total = 0;
    for (const acct of this.store.getAccounts()) {
      if (acct.muted) continue;
      total += this.runtime.get(acct.id)?.unreadCount ?? 0;
    }
    return total;
  }
  /** macOS dock / Linux launcher badge; Windows uses tray tooltip+flash. */
  updateOsBadge() {
    try {
      import_electron8.app.setBadgeCount(this.totalUnread());
    } catch {
    }
  }
  /** Lock: hide popout windows so account pages aren't visible unlocked. */
  setPopoutsVisible(visible) {
    for (const win of this.popoutWindows) {
      if (win.isDestroyed()) continue;
      if (visible) win.show();
      else win.hide();
    }
  }
  /**
   * New-reply activity (DOM observer via preload, or title change).
   * Visible + focused window: no badge. Otherwise unread count + badge,
   * plus a system Notification when the window is unfocused/hidden or
   * the account is in the background (respecting mute settings).
   */
  notePageActivity(accountId, tab) {
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const activeTab = tab ?? this.getActiveTab(accountId);
    if (!activeTab || activeTab.loading) return;
    if (Date.now() - activeTab.spawnedAt < 8e3) return;
    const windowFocused = !this.mainWindow.isDestroyed() && this.mainWindow.isVisible() && this.mainWindow.isFocused();
    if (this.isAccountVisible(accountId) && windowFocused) {
      this.clearUnread(accountId);
      return;
    }
    const now = Date.now();
    if (now - (this.lastActivityCountAt.get(accountId) ?? 0) < 2e4) return;
    this.lastActivityCountAt.set(accountId, now);
    rt.hasUnread = true;
    rt.unreadCount = Math.min(999, (rt.unreadCount ?? 0) + 1);
    this.updateOsBadge();
    if (process.platform === "win32" && !windowFocused && !this.mainWindow.isDestroyed()) {
      this.mainWindow.flashFrame(true);
    }
    this.emitSnapshot();
    const settings = this.store.getSettings();
    if (this.getWindowFlags().isLocked) return;
    if (settings.muteNotifications || account.muted) return;
    if (now - (this.lastNotifyAt.get(accountId) ?? 0) < 6e4) return;
    this.lastNotifyAt.set(accountId, now);
    if (!import_electron8.Notification.isSupported()) return;
    const name = account.note?.trim() || account.name;
    const n = new import_electron8.Notification({
      title: `${name} \u6709\u65B0\u56DE\u590D`,
      body: "\u70B9\u51FB\u6253\u5F00\u8BE5\u8D26\u53F7\u67E5\u770B",
      silent: false
    });
    n.on("click", () => {
      if (this.mainWindow.isDestroyed()) return;
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      void this.activateAccount(accountId);
    });
    n.show();
  }
  /** Preload DOM-observer entry: identify account by sender webContents. */
  handlePageActivity(webContentsId) {
    for (const [accountId, group] of this.accountTabs.entries()) {
      const tab = group.tabs.find(
        (t) => !t.view.webContents.isDestroyed() && t.view.webContents.id === webContentsId
      );
      if (tab) {
        this.notePageActivity(accountId, tab);
        return;
      }
    }
  }
  /**
   * Quota-hook capture forwarded by the account-view preload bridge
   * (AiProBridge -> postMessage -> IPC). This is the path that was
   * missing on desktop: the hook published into the void, so a
   * subscription/billing response the page itself fetched never
   * reached the subtitle. Attributed by sender webContents (account
   * tab or popout), label re-validated, muse/hark only.
   */
  handleQuotaHookResult(webContentsId, raw) {
    const parsed = parseHookQuotaResult(raw);
    if (!parsed) return;
    let accountId;
    for (const [id, group] of this.accountTabs.entries()) {
      if (group.tabs.some(
        (t) => !t.view.webContents.isDestroyed() && t.view.webContents.id === webContentsId
      )) {
        accountId = id;
        break;
      }
    }
    if (!accountId) {
      for (const [win, id] of this.popoutAccountByWindow.entries()) {
        if (!win.isDestroyed() && win.webContents.id === webContentsId) {
          accountId = id;
          break;
        }
      }
    }
    if (!accountId) return;
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const platform = accountPlatform(account);
    if (platform !== "muse" && platform !== "hark") return;
    const existingHookLabel = rt.quotaLabel ?? account.quotaLabel;
    if (parsed.label === "\u989D\u5EA6\u5145\u8DB3" && existingHookLabel && existingHookLabel !== "\u989D\u5EA6\u5145\u8DB3") return;
    const capturedAt = parsed.cachedAt ?? Date.now();
    const ageMs = Date.now() - capturedAt;
    if (ageMs > 24 * 36e5) return;
    const labelChanged = accountQuotaChanged(account, parsed.label) || rt.quotaLabel !== parsed.label;
    if (!labelChanged && ageMs > 15 * 6e4) return;
    if (!labelChanged && rt.quotaDiag?.reason === "ok" && Date.now() - (rt.quotaCheckedAt ?? 0) < 6e4) return;
    rt.quotaLabel = parsed.label;
    rt.quotaCheckedAt = capturedAt;
    rt.quotaDiag = {
      at: capturedAt,
      reason: "ok",
      payloadCount: 1,
      lineCount: 0,
      endpointsTried: [],
      source: "page",
      detail: "\u9875\u9762\u989D\u5EA6\u63A2\u9488\uFF08hook\uFF09"
    };
    this.lastQuotaAt.set(accountId, capturedAt);
    const patch = { quotaCheckedAt: capturedAt, quotaDiag: rt.quotaDiag };
    if (accountQuotaChanged(account, parsed.label)) {
      patch.quotaLabel = parsed.label;
    }
    if (account.quotaUnknownReason) patch.quotaUnknownReason = void 0;
    this.store.updateAccount(accountId, patch, {
      touch: Boolean(patch.quotaLabel)
    });
    if (patch.quotaLabel) this.maybeQuotaAlert(account, parsed.label);
    this.emitSnapshot();
  }
  /**
   * Make sure the in-page quota hook exists in this tab and replay
   * the page's own subscription/billing fetch. The preload normally
   * installs the hook at document-start, but (a) it is silently
   * skipped when profileHookPreload.js is missing (unbuilt dev
   * tree), (b) webFrame.executeJavaScript from preload is async, so
   * the page's first quota fetch can beat the wrap, and (c) the
   * hook's one self-trigger at +3.5s is spent if the user was still
   * logging in. Nobody called __aiproTriggerQuota from the main
   * process before. Muse/hark only; never on a login page.
   */
  async ensureQuotaHookAndTrigger(accountId, force = false) {
    const account = this.store.getAccount(accountId);
    if (!account) return false;
    const platform = accountPlatform(account);
    if (platform !== "muse" && platform !== "hark") return false;
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    const wc = tab.view.webContents;
    const url = wc.getURL();
    if (!/^https?:/i.test(url) || isLoginUrl(platform, url)) return false;
    try {
      const hooked = await wc.executeJavaScript(
        'typeof window.__aiproTriggerQuota === "function"',
        true
      );
      if (!hooked) {
        await wc.executeJavaScript(
          `${DESKTOP_QUOTA_BRIDGE_SCRIPT};${QUOTA_HOOK_SCRIPT}`,
          true
        );
      }
      if (wc.isDestroyed()) return false;
      return Boolean(await wc.executeJavaScript(
        quotaTriggerScript(force, force),
        true
      ));
    } catch {
      return false;
    }
  }
  /**
   * Muse 409 auto-repair clearing: deployment-affinity cookies for
   * muse.ai only (auth/session cookies are never selected — see
   * selectDeploymentAffinityCookies) plus the partition's HTTP
   * cache, code caches, service workers and Cache Storage for the
   * Muse origin. Login cookies/localStorage are preserved.
   */
  async clearMuseDeploymentAffinity(ses) {
    const cookies = await ses.cookies.get({}).catch(() => []);
    const stale = selectDeploymentAffinityCookies(cookies, "muse.ai");
    await Promise.allSettled(stale.map((cookie) => {
      const host = (cookie.domain ?? "muse.ai").replace(/^\./, "");
      const path7 = cookie.path && cookie.path.startsWith("/") ? cookie.path : "/";
      return ses.cookies.remove(`https://${host}${path7}`, cookie.name);
    }));
    await Promise.allSettled([
      ses.clearCache(),
      ses.clearCodeCaches({}),
      ses.clearStorageData({
        origin: NATIVE_QUOTA_ORIGIN.muse,
        storages: ["serviceworkers", "cachestorage"]
      })
    ]);
  }
  /**
   * Native quota: protocol HTTP from the main process with this
   * account partition's own cookies (session.fromPartition(...)
   * cookies across every provider cookie host) via net.request on
   * the account session with credentials omitted, so the
   * per-account proxy applies but only the manual Cookie header is
   * sent （叠号 reqwest model). Muse server
   * action / Hark billing summary / ChatGPT backend-api (see
   * lib/nativeQuota.ts). Cookie values never leave the header.
   * Returns null for platforms without a native flow.
   */
  async fetchNativeQuotaForAccount(account) {
    const platform = accountPlatform(account);
    if (!isNativeQuotaPlatform(platform)) return null;
    const origin = NATIVE_QUOTA_ORIGIN[platform];
    this.ensureDownloadListener(account.id);
    const effectiveProxy = account.proxyUrl.trim() || this.store.getSettings().globalProxyUrl.trim();
    try {
      await this.applyProxyForAccount(account);
    } catch (err) {
      if (effectiveProxy) {
        return {
          label: null,
          endpointsTried: [],
          cookieCount: 0,
          detail: `\u4EE3\u7406\u4E0D\u53EF\u7528\uFF0C\u5DF2\u963B\u6B62\u76F4\u8FDE\uFF1A${err instanceof Error ? err.message : String(err)}`
        };
      }
    }
    const ses = import_electron8.session.fromPartition(this.getPartition(account.id));
    const attempt = async () => {
      const cookies = await ses.cookies.get({}).catch(() => []);
      const { header, count } = buildEntryCookieHeader(
        cookies,
        `${origin}/`,
        Math.floor(Date.now() / 1e3)
      );
      return fetchNativeQuota({
        platform,
        cookieHeader: header,
        cookieCount: count,
        userAgent: cleanUserAgent(ses.getUserAgent()),
        fetchFn: (url, init) => new Promise((resolve, reject2) => {
          let finalUrl = url;
          const req = import_electron8.net.request({
            method: init?.method ?? "GET",
            url,
            session: ses,
            credentials: "omit",
            redirect: "follow"
          });
          for (const [k, v] of Object.entries(init?.headers ?? {})) {
            try {
              req.setHeader(k, v);
            } catch {
            }
          }
          const timer = setTimeout(() => {
            req.abort();
            reject2(new Error("quota request timeout"));
          }, 15e3);
          req.on("login", (authInfo, callback) => {
            const cred = this.proxyCredentials.get(
              this.getPartition(account.id)
            );
            if (authInfo.isProxy && cred) {
              callback(cred.username, cred.password);
            } else {
              callback();
            }
          });
          req.on("redirect", (_status, _method, redirectUrl) => {
            finalUrl = redirectUrl;
          });
          req.on("response", (res) => {
            const chunks = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
              clearTimeout(timer);
              const body = Buffer.concat(chunks).toString("utf8");
              resolve({
                status: res.statusCode ?? 0,
                url: finalUrl,
                text: async () => body
              });
            });
            res.on("error", (err) => {
              clearTimeout(timer);
              reject2(err);
            });
          });
          req.on("error", (err) => {
            clearTimeout(timer);
            reject2(err);
          });
          if (init?.body) req.write(init.body);
          req.end();
        })
      });
    };
    const first = await attempt();
    if (!shouldAutoRepairMuseQuota409(
      platform,
      first,
      this.lastQuota409RepairAt.get(account.id) ?? 0,
      Date.now()
    )) {
      return first;
    }
    this.lastQuota409RepairAt.set(account.id, Date.now());
    await this.clearMuseDeploymentAffinity(ses).catch(() => void 0);
    const retry = await attempt();
    return {
      ...retry,
      actionFound: retry.actionFound ?? first.actionFound,
      endpointsTried: [
        ...first.endpointsTried,
        MUSE_QUOTA_409_REPAIR_MARKER,
        ...retry.endpointsTried
      ].slice(0, 32),
      detail: [
        "\u5DF2\u81EA\u52A8\u6E05\u7406\u90E8\u7F72\u4EB2\u548C Cookie/\u7F13\u5B58\u5E76\u91CD\u8BD5\u4E00\u6B21\uFF08409 \u4FEE\u590D\uFF09",
        retry.detail
      ].filter(Boolean).join("\uFF1B")
    };
  }
  /**
   * Quota/reset label, native protocol HTTP first (muse/hark/
   * chatgpt, cookie-direct from the main process — reliable even
   * when the page never exposes quota, and works for a sleeping
   * account on manual 重新检测）, in-page probe as fallback for
   * every platform. Absent = unknown with recorded diagnostics
   * (reason/counts/endpoints/source) so the UI can show
   * 额度未知·未登录/探针无信号/… and settings can debug it.
   * `force` = manual 重新检测 (settings) or the one scheduled retry.
   * Returns the diagnostics (also pushed to the renderer via the
   * snapshot + the account:refresh-quota IPC result).
   */
  async refreshQuota(accountId, force = false, isRetry = false) {
    const inFlight = this.quotaInFlight.get(accountId);
    if (inFlight) return inFlight;
    if (!force && !this.isAccountVisible(accountId)) return void 0;
    const now = Date.now();
    if (!force && now - (this.lastQuotaAttemptAt.get(accountId) ?? 0) < 9e5) {
      return void 0;
    }
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return void 0;
    const run = this.doRefreshQuota(accountId, account, rt, force, isRetry);
    this.quotaInFlight.set(accountId, run);
    try {
      return await run;
    } finally {
      if (this.quotaInFlight.get(accountId) === run) {
        this.quotaInFlight.delete(accountId);
      }
      if (this.quotaPendingForce.delete(accountId) && this.store.getAccount(accountId)) {
        void this.refreshQuota(accountId, true);
      }
    }
  }
  /**
   * Force a quota re-check after the login state changed under us
   * (cookie import, 叠号 import, synced session applied). Clears
   * the attempt throttle; joins/queues behind an in-flight check.
   */
  triggerQuotaRefresh(accountId) {
    const timer = this.quotaRetryTimers.get(accountId);
    if (timer) {
      clearTimeout(timer);
      this.quotaRetryTimers.delete(accountId);
    }
    this.lastQuotaAttemptAt.delete(accountId);
    if (this.quotaInFlight.has(accountId)) {
      this.quotaPendingForce.add(accountId);
      return;
    }
    void this.refreshQuota(accountId, true).catch(() => void 0);
  }
  async doRefreshQuota(accountId, account, rt, force, isRetry) {
    const now = Date.now();
    const platform = accountPlatform(account);
    let tab = this.getActiveTab(accountId);
    const record = (diag, label) => {
      if (label && !isQuotaLabel(label)) {
        label = null;
        if (diag.reason === "ok") diag = { ...diag, reason: "no_signal" };
      }
      const stored = this.store.getAccount(accountId);
      const rtBadLabel = Boolean(rt.quotaLabel) && !isQuotaLabel(rt.quotaLabel);
      const storedBadLabel = Boolean(stored?.quotaLabel) && !isQuotaLabel(stored?.quotaLabel);
      const existingLabel = (!rtBadLabel ? rt.quotaLabel : void 0) ?? (!storedBadLabel ? stored?.quotaLabel : void 0);
      if (label && label === "\u989D\u5EA6\u5145\u8DB3" && existingLabel && existingLabel !== label && existingLabel !== "\u989D\u5EA6\u5145\u8DB3") {
        label = null;
        if (diag.reason === "ok") diag = { ...diag, reason: "no_signal" };
      }
      rt.quotaDiag = diag;
      const patch = { quotaDiag: diag };
      let clearedBadLabel = false;
      const labelChanged = Boolean(label) && accountQuotaChanged(stored, label);
      if (label) {
        rt.quotaCheckedAt = diag.at;
        this.lastQuotaAt.set(accountId, diag.at);
        if (rt.quotaLabel !== label) rt.quotaLabel = label;
        patch.quotaCheckedAt = diag.at;
        if (labelChanged) patch.quotaLabel = label;
        if (account.quotaUnknownReason) patch.quotaUnknownReason = void 0;
      } else if (rtBadLabel || storedBadLabel) {
        if (rtBadLabel) {
          rt.quotaLabel = void 0;
          rt.quotaCheckedAt = void 0;
        }
        if (storedBadLabel) {
          patch.quotaLabel = void 0;
          patch.quotaCheckedAt = void 0;
        }
        clearedBadLabel = storedBadLabel;
        if (!existingLabel) patch.quotaUnknownReason = diag.reason;
      } else if (!rt.quotaLabel && !account.quotaLabel && account.quotaUnknownReason !== diag.reason) {
        patch.quotaUnknownReason = diag.reason;
      }
      if (Object.keys(patch).length > 0) {
        this.store.updateAccount(accountId, patch, {
          // Clearing a bad stored label must sync too, so other
          // ends drop the mis-captured chat text as well.
          touch: labelChanged || clearedBadLabel
        });
      }
      if (labelChanged) this.maybeQuotaAlert(account, label);
      this.emitSnapshot();
      return diag;
    };
    const finish = (diag, label) => {
      const recorded = record(diag, label);
      const effectiveLabel = label && isQuotaLabel(label) ? label : null;
      if (!effectiveLabel && recorded.reason === "no_signal" && !isRetry) {
        this.scheduleQuotaRetry(accountId);
      }
      return recorded;
    };
    const currentUrl = tab && !tab.view.webContents.isDestroyed() ? tab.view.webContents.getURL() : rt.currentUrl;
    const knownLoggedOut = rt.profileSyncState === "not_logged_in" || rt.needsLogin || isLoginUrl(platform, currentUrl);
    if (knownLoggedOut && !force) {
      this.lastQuotaAttemptAt.set(accountId, now);
      return finish(
        diagnoseQuotaProbe(null, null, { at: now, loggedIn: false }),
        null
      );
    }
    this.lastQuotaAttemptAt.set(accountId, now);
    try {
      const native = await this.fetchNativeQuotaForAccount(account).catch(() => null);
      if (native?.label) {
        return finish(
          {
            at: Date.now(),
            reason: "ok",
            payloadCount: 1,
            lineCount: 0,
            endpointsTried: native.endpointsTried,
            actionFound: native.actionFound,
            source: "native",
            detail: native.detail
          },
          native.label
        );
      }
      const nativeDiag = native ? {
        endpointsTried: native.endpointsTried,
        actionFound: native.actionFound,
        detail: native.detail
      } : null;
      if (native?.unauthenticated && knownLoggedOut) {
        return finish(
          {
            at: Date.now(),
            reason: "not_logged_in",
            payloadCount: 0,
            lineCount: 0,
            endpointsTried: native.endpointsTried,
            actionFound: native.actionFound,
            source: "native",
            detail: native.detail
          },
          null
        );
      }
      if (force && (platform === "muse" || platform === "hark") && (!tab || tab.view.webContents.isDestroyed())) {
        tab = await this.ensureAccountHasTab(account).catch(() => tab);
        const deadline = Date.now() + 12e3;
        while (tab && tab.loading && Date.now() < deadline && !tab.view.webContents.isDestroyed()) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
      if (!tab || tab.loading || tab.view.webContents.isDestroyed()) {
        if (!isRetry && !native?.unauthenticated) {
          this.scheduleQuotaRetry(accountId);
        }
        return finish(
          {
            ...diagnoseQuotaProbe(null, null, {
              at: Date.now(),
              loggedIn: native?.unauthenticated ? false : null
            }),
            ...nativeDiag ? {
              endpointsTried: nativeDiag.endpointsTried,
              actionFound: nativeDiag.actionFound,
              source: "native",
              detail: nativeDiag.detail
            } : {}
          },
          null
        );
      }
      if (platform === "muse" || platform === "hark") {
        const triggered = await this.ensureQuotaHookAndTrigger(
          accountId,
          force
        );
        if (triggered && !tab.view.webContents.isDestroyed()) {
          await new Promise((r) => setTimeout(r, force ? 300 : 1200));
        }
        if (tab.view.webContents.isDestroyed()) {
          return finish(
            diagnoseQuotaProbe(null, null, { at: Date.now() }),
            null
          );
        }
      }
      const probe = await tab.view.webContents.executeJavaScript(
        QUOTA_PROBE_SCRIPT,
        true
      );
      const label = parseQuotaProbe(probe);
      const loggedIn = rt.profileSyncState === "synced" || rt.profileSyncState === "logged_in_syncing" ? true : null;
      const diag = diagnoseQuotaProbe(probe, label, {
        at: Date.now(),
        loggedIn
      });
      if (!label && native?.unauthenticated && diag.reason === "no_signal") {
        diag.reason = "not_logged_in";
      }
      return finish(
        {
          ...diag,
          source: "page",
          // Keep the native attempt visible in diagnostics.
          endpointsTried: [
            ...diag.endpointsTried.filter(
              (e) => e.startsWith("turbopack")
            ),
            ...nativeDiag?.endpointsTried ?? [],
            ...diag.endpointsTried.filter(
              (e) => !e.startsWith("turbopack")
            )
          ].slice(0, 20),
          actionFound: diag.actionFound ?? nativeDiag?.actionFound,
          detail: label ? diag.detail : [nativeDiag?.detail, diag.detail].filter(Boolean).join("\uFF1B") || void 0
        },
        label
      );
    } catch (err) {
      if (!isRetry) this.scheduleQuotaRetry(accountId);
      return finish(
        diagnoseQuotaProbe(null, null, {
          at: Date.now(),
          error: err instanceof Error ? err.message : String(err)
        }),
        null
      );
    }
  }
  /** One delayed retry after page-not-ready / probe error / no_signal. */
  scheduleQuotaRetry(accountId) {
    if (this.quotaRetryTimers.has(accountId)) return;
    const timer = setTimeout(() => {
      this.quotaRetryTimers.delete(accountId);
      if (this.mainWindow.isDestroyed()) return;
      if (this.quotaInFlight.has(accountId)) {
        this.quotaPendingForce.add(accountId);
        return;
      }
      void this.refreshQuota(accountId, true, true);
    }, 6e3);
    timer.unref?.();
    this.quotaRetryTimers.set(accountId, timer);
  }
  /**
   * After a login verdict, a pre-login diagnostic （未登录/页面未就绪）
   * must not suppress probing for 15 minutes: force one fresh probe.
   */
  /** Background native quota sweep over all native-platform accounts. */
  async refreshAllNativeQuota() {
    if (this.mainWindow.isDestroyed()) return;
    if (this.quotaSweepInFlight) return;
    this.quotaSweepInFlight = true;
    try {
      const due = this.store.getAccounts().filter((acct) => {
        if (!isNativeQuotaPlatform(accountPlatform(acct))) return false;
        if (Date.now() - (this.lastQuotaAt.get(acct.id) ?? 0) < 9e5) {
          return false;
        }
        if (Date.now() - (this.lastQuotaAttemptAt.get(acct.id) ?? 0) < 6e4) {
          return false;
        }
        return true;
      });
      let next = 0;
      const workers = Array.from(
        { length: Math.min(3, due.length) },
        async () => {
          while (next < due.length) {
            const acct = due[next];
            next += 1;
            if (this.mainWindow.isDestroyed()) return;
            await this.refreshQuota(acct.id, true).catch(() => void 0);
          }
        }
      );
      await Promise.all(workers);
    } finally {
      this.quotaSweepInFlight = false;
    }
  }
  refreshQuotaAfterLoginCheck(accountId) {
    const rt = this.runtime.get(accountId);
    const account = this.store.getAccount(accountId);
    const reason = rt?.quotaDiag?.reason;
    const hasLabel = Boolean(rt?.quotaLabel ?? account?.quotaLabel);
    const force = shouldForceQuotaAfterLogin(hasLabel, reason);
    const throttleMs = reason === "no_signal" ? 3e5 : 6e4;
    if (force && Date.now() - (this.lastQuotaAttemptAt.get(accountId) ?? 0) < throttleMs) {
      return;
    }
    if (force) void this.ensureQuotaHookAndTrigger(accountId);
    void this.refreshQuota(accountId, force);
  }
  // ------------------------------------------ Google sign-in block
  /**
   * Google refused OAuth in the embedded view
   * ("此浏览器或应用可能不安全"). Flag the account so the renderer
   * shows the alternatives banner （邮箱密码登录 / 系统浏览器登录 /
   * Cookie导入）; cleared when the view navigates off the block page.
   */
  noteGoogleLoginBlocked(accountId) {
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const loginUrl = platformLoginUrl(accountPlatform(account), account.url);
    if (rt.googleLoginBlocked?.loginUrl === loginUrl) return;
    rt.googleLoginBlocked = { at: Date.now(), loginUrl };
    rt.needsLogin = true;
    this.applyNotLoggedIn(accountId);
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send("auth:google-blocked", {
        accountId,
        platform: accountPlatform(account),
        loginUrl,
        at: rt.googleLoginBlocked.at
      });
    }
    this.emitSnapshot();
  }
  clearGoogleLoginBlocked(accountId) {
    const rt = this.runtime.get(accountId);
    if (rt?.googleLoginBlocked) {
      rt.googleLoginBlocked = void 0;
      this.emitSnapshot();
    }
  }
  /**
   * Check one webContents (account tab or auth popup) for the Google
   * block: URL marker first (no page access), then — only on
   * accounts.google.* — a visible-text probe, deduped per URL.
   * Returns true when blocked. Popups are closed by the caller so the
   * main-window banner is what the user sees.
   */
  async checkGoogleBlock(accountId, wc) {
    if (wc.isDestroyed()) return false;
    const url = wc.getURL();
    if (isGoogleBlockUrl(url)) {
      this.noteGoogleLoginBlocked(accountId);
      return true;
    }
    let host = "";
    try {
      host = new URL(url).hostname;
    } catch {
      return false;
    }
    if (!isGoogleAccountsHost(host)) return false;
    if (this.googleBlockProbed.get(wc.id) === url) {
      return Boolean(this.runtime.get(accountId)?.googleLoginBlocked);
    }
    this.googleBlockProbed.set(wc.id, url);
    try {
      const text = await wc.executeJavaScript(
        GOOGLE_BLOCK_PROBE_SCRIPT,
        true
      );
      if (!wc.isDestroyed() && detectGoogleBlock(wc.getURL(), text)) {
        this.noteGoogleLoginBlocked(accountId);
        return true;
      }
    } catch {
    }
    return false;
  }
  /**
   * Apply the account's effective proxy (account > global > system).
   * Throws on an unparseable/unsupported proxy URL or a setProxy
   * failure; the applied-cache is written only AFTER success, so a
   * failed apply is retried next time instead of being remembered
   * as applied forever (both were fail-open bugs: quota requests
   * silently went direct / via a stale proxy).
   */
  async applyProxyForAccount(account) {
    const partition = this.getPartition(account.id);
    const effectiveProxy = account.proxyUrl.trim() || this.store.getSettings().globalProxyUrl.trim();
    if (this.appliedProxies.get(partition) === effectiveProxy) {
      const needsBridge = effectiveProxy && normalizeProxyRules(effectiveProxy)?.needsBridge;
      if (!needsBridge || isLocalProxyBridgeAlive(effectiveProxy)) {
        return;
      }
    }
    const ses = import_electron8.session.fromPartition(partition);
    if (effectiveProxy) {
      const normalized = normalizeProxyRules(effectiveProxy);
      if (!normalized) {
        throw new Error(`\u4EE3\u7406\u5730\u5740\u683C\u5F0F\u4E0D\u652F\u6301\uFF1A${effectiveProxy.slice(0, 64)}`);
      }
      let rules = normalized.rules;
      if (normalized.needsBridge) {
        const bridge = (await resolveLocalHttpProxy(effectiveProxy)).replace(/^https?:\/\//, "");
        rules = `http=${bridge};https=${bridge}`;
      }
      await ses.setProxy({ proxyRules: rules });
      if (normalized.username) {
        this.proxyCredentials.set(partition, {
          username: normalized.username,
          password: normalized.password ?? ""
        });
      } else {
        this.proxyCredentials.delete(partition);
      }
    } else {
      await ses.setProxy({ mode: "system" });
      this.proxyCredentials.delete(partition);
    }
    this.appliedProxies.set(partition, effectiveProxy);
  }
  /** Answer proxy-auth challenges for an embedded page from the
   *  account proxy URL's userinfo (Electron has no other lever). */
  attachProxyAuth(wc, accountId) {
    wc.on("login", (event, _request, authInfo, callback) => {
      if (!authInfo.isProxy) return;
      const cred = this.proxyCredentials.get(this.getPartition(accountId));
      if (!cred) return;
      event.preventDefault();
      callback(cred.username, cred.password);
    });
  }
  ensureDownloadListener(accountId) {
    const partition = this.getPartition(accountId);
    if (this.registeredSessions.has(partition)) return;
    this.registeredSessions.add(partition);
    const ses = import_electron8.session.fromPartition(partition);
    const cleanUa = cleanUserAgent(ses.getUserAgent());
    try {
      ses.setUserAgent(cleanUa, "zh-CN,zh,en-US,en");
    } catch {
    }
    try {
      ses.webRequest.onBeforeSendHeaders((details, callback) => {
        callback({
          requestHeaders: alignClientHintHeaders(details.requestHeaders, cleanUa)
        });
      });
    } catch {
    }
    const notificationsAllowed = () => {
      const acct = this.store.getAccount(accountId);
      return !this.store.getSettings().muteNotifications && !acct?.muted && !this.getWindowFlags().isLocked;
    };
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === "notifications" && notificationsAllowed());
    });
    ses.setPermissionCheckHandler(
      (_wc, permission) => permission === "notifications" && notificationsAllowed()
    );
    ses.cookies.on("changed", () => {
      if (this.applyingSessions.has(accountId)) return;
      const acct = this.store.getAccount(accountId);
      if (!acct?.syncLoginState) return;
      if (this.store.getSettings().syncLoginStateEnabled === false) return;
      const prev = this.sessionCheckTimers.get(accountId);
      if (prev) clearTimeout(prev);
      this.sessionCheckTimers.set(accountId, setTimeout(() => {
        this.sessionCheckTimers.delete(accountId);
        void this.refreshSessionMeta(accountId);
      }, 5e3));
    });
    ses.on("will-download", (_event, item) => {
      const id = import_node_crypto8.default.randomUUID();
      const sendUpdate = (state) => {
        const sp = item.getSavePath();
        if (sp) this.knownDownloadPaths.add(sp);
        if (this.mainWindow.isDestroyed()) return;
        const payload = {
          id,
          accountId,
          filename: item.getFilename(),
          savePath: item.getSavePath(),
          receivedBytes: item.getReceivedBytes(),
          totalBytes: item.getTotalBytes(),
          state
        };
        this.mainWindow.webContents.send("download:updated", payload);
      };
      let lastSent = 0;
      item.on("updated", (_ev, state) => {
        const now = Date.now();
        if (state !== "interrupted" && now - lastSent < 250) return;
        lastSent = now;
        sendUpdate(state === "interrupted" ? "interrupted" : "progressing");
      });
      item.once("done", (_ev, state) => {
        sendUpdate(
          state === "completed" ? "completed" : state === "cancelled" ? "cancelled" : "interrupted"
        );
      });
    });
  }
  attachInputShortcuts(wc, accountId) {
    wc.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const isCtrl = (input.control || input.meta) && !input.alt;
      if (!isCtrl) return;
      const sendAccel = (cmd) => {
        event.preventDefault();
        if (!this.mainWindow.isDestroyed()) {
          this.mainWindow.webContents.send("app:accelerator", cmd);
        }
      };
      if (/^[1-9]$/.test(input.key) && !input.shift) {
        sendAccel({ type: "switch-index", index: Number(input.key) - 1 });
        return;
      }
      const lower = input.key.toLowerCase();
      if (input.key === "ArrowDown" && !input.shift) {
        sendAccel({ type: "cycle-account", delta: 1 });
      } else if (input.key === "ArrowUp" && !input.shift) {
        sendAccel({ type: "cycle-account", delta: -1 });
      } else if (input.key === "Tab") {
        sendAccel({ type: "cycle-account", delta: input.shift ? -1 : 1 });
      } else if (lower === "k" && !input.shift) {
        sendAccel({ type: "command-palette" });
      } else if (lower === "f" && !input.shift) {
        sendAccel({ type: "find" });
      } else if (lower === "t" && !input.shift) {
        sendAccel({ type: "new-tab" });
      } else if (lower === "w" && !input.shift) {
        sendAccel({ type: "close-tab" });
      } else if (lower === "l" && !input.shift) {
        sendAccel({ type: "lock-app" });
      } else if (lower === "m" && !input.shift) {
        sendAccel({ type: "toggle-mini" });
      } else if (input.key === "\\" && !input.shift) {
        sendAccel({ type: "toggle-split" });
      } else if (lower === "r" && !input.shift) {
        event.preventDefault();
        this.reload(accountId, false);
      } else if (input.key === "=" || input.key === "+") {
        event.preventDefault();
        this.setZoom("in", accountId);
      } else if (input.key === "-") {
        event.preventDefault();
        this.setZoom("out", accountId);
      } else if (input.key === "0" && !input.shift) {
        event.preventDefault();
        this.setZoom("reset", accountId);
      } else if (lower === "n" && !input.shift) {
        sendAccel({ type: "new-account" });
      } else if (input.key === "," && !input.shift) {
        sendAccel({ type: "open-settings" });
      }
    });
  }
  configurePopupRouting(wc, partition, ownerWindow, accountId) {
    wc.setWindowOpenHandler(({ url, features }) => {
      if (url.startsWith("mailto:") || url.startsWith("tel:")) {
        void import_electron8.shell.openExternal(url);
        return { action: "deny" };
      }
      if (!/^https?:\/\//i.test(url) && url !== "about:blank") {
        return { action: "deny" };
      }
      const isAuthLike = /oauth|login|signin|auth|accounts\.google|facebook|appleid|weixin|dingtalk|feishu|challenges\.cloudflare|hcaptcha|recaptcha/i.test(
        url
      );
      const feat = (name) => {
        const m = new RegExp(`(?:^|,)\\s*${name}=(\\d+)`).exec(features || "");
        return m ? Number(m[1]) : void 0;
      };
      const clamp2 = (v, lo, hi, dflt) => Math.min(hi, Math.max(lo, v ?? dflt));
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: clamp2(feat("width"), 360, 1400, isAuthLike ? 540 : 1120),
          height: clamp2(feat("height"), 420, 1e3, isAuthLike ? 720 : 780),
          show: true,
          autoHideMenuBar: true,
          backgroundColor: this.webBackground(),
          parent: ownerWindow,
          webPreferences: {
            // Same per-account partition: cookies/storage (incl. any
            // verification clearance cookie) stay inside this account,
            // and window.opener/postMessage keep working because this
            // is a real child window, not a re-navigation. No identity
            // hook in popups — auth/verification pages run untouched
            // except the passkey-autofill guard preload, without which
            // OAuth login popups pop the Windows passkey dialog on
            // load/focus (conditional mediation; see passkeyGuard.ts).
            partition,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: true,
            additionalArguments: this.timezoneArgs(
              this.store.getAccount(accountId) ?? {}
            ),
            ...import_node_fs5.default.existsSync(import_node_path5.default.join(__dirname, "passkeyGuardPreload.js")) ? { preload: import_node_path5.default.join(__dirname, "passkeyGuardPreload.js") } : {}
          }
        }
      };
    });
    wc.on("did-create-window", (popupWindow) => {
      popupWindow.setMenuBarVisibility(false);
      popupWindow.setBackgroundColor(this.webBackground());
      const popWc = popupWindow.webContents;
      popWc.setUserAgent(cleanUserAgent(popWc.getUserAgent()));
      this.registerThemedContents(popWc);
      this.popoutWindows.add(popupWindow);
      this.popoutAccountByWindow.set(popupWindow, accountId);
      popupWindow.on("closed", () => {
        this.popoutWindows.delete(popupWindow);
        this.popoutAccountByWindow.delete(popupWindow);
      });
      this.configurePopupRouting(popWc, partition, popupWindow, accountId);
      this.attachProxyAuth(popWc, accountId);
      const checkPopupBlock = () => {
        void this.checkGoogleBlock(accountId, popWc).then((blocked) => {
          if (blocked && !popupWindow.isDestroyed()) popupWindow.close();
        });
      };
      popWc.on("did-navigate", checkPopupBlock);
      popWc.on("did-stop-loading", checkPopupBlock);
      popupWindow.on("closed", () => {
        this.scheduleProfileCheck(accountId, 900);
      });
    });
  }
  /** Per-account timezone passed to the preload via argv so the
   *  override installs at document-start （叠号 initialization script). */
  timezoneArgs(account) {
    const tz = parseAccountTimezone(account.timezone);
    return tz ? [`--aipro-timezone=${tz}`] : [];
  }
  /** Account-view preload args: timezone + auto-approve opt-in.
   *  Auth/OAuth popups use timezoneArgs only — consent prompts in a
   *  login popup are never auto-approved. */
  accountViewArgs(account) {
    const args = this.timezoneArgs(account);
    if (this.store.getSettings().autoApprove === true) {
      args.push("--aipro-auto-approve=1");
    }
    return args;
  }
  async spawnTabView(account, targetUrl) {
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    await this.applyProxyForAccount(account).catch(() => void 0);
    const hookPreload = import_node_path5.default.join(__dirname, "profileHookPreload.js");
    const view = new import_electron8.WebContentsView({
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
        additionalArguments: this.accountViewArgs(account),
        ...import_node_fs5.default.existsSync(hookPreload) ? { preload: hookPreload } : {}
      }
    });
    const tab = {
      id: import_node_crypto8.default.randomUUID(),
      spawnedAt: Date.now(),
      view,
      title: account.name,
      url: normalizeUrl(targetUrl),
      loading: true,
      hadAuthenticatedPage: false
    };
    const wc = view.webContents;
    view.setBackgroundColor(this.webBackground());
    this.registerThemedContents(wc);
    wc.setUserAgent(cleanUserAgent(wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    wc.setZoomFactor(account.zoomFactor || 1);
    wc.setBackgroundThrottling(!this.isAccountVisible(account.id));
    this.configurePopupRouting(wc, partition, this.mainWindow, account.id);
    this.attachInputShortcuts(wc, account.id);
    this.attachProxyAuth(wc, account.id);
    let crashReloads = 0;
    wc.on("render-process-gone", (_e, details) => {
      if (details.reason === "clean-exit" || wc.isDestroyed()) return;
      const rt = this.runtime.get(account.id);
      if (rt) {
        rt.status = "error";
        rt.errorMessage = `\u9875\u9762\u8FDB\u7A0B\u9000\u51FA\uFF08${details.reason}\uFF09\uFF0C\u6B63\u5728\u6062\u590D\u2026`;
      }
      this.emitSnapshot();
      if (crashReloads < 2) {
        crashReloads += 1;
        setTimeout(() => {
          if (!wc.isDestroyed()) wc.reload();
        }, 800);
      }
    });
    wc.on("unresponsive", () => {
      const rt = this.runtime.get(account.id);
      if (rt && rt.status === "active") {
        rt.errorMessage = "\u9875\u9762\u6682\u65F6\u65E0\u54CD\u5E94\uFF0C\u53EF\u5C1D\u8BD5\u5237\u65B0";
        this.emitSnapshot();
      }
    });
    wc.on("context-menu", (_e, params) => {
      if (!this.mainWindow.isDestroyed()) {
        showWebContextMenu(this.mainWindow, this, account.id, wc, params, true);
      }
    });
    const isActiveTab = () => this.getActiveTab(account.id)?.id === tab.id;
    const syncNav = () => {
      if (wc.isDestroyed()) return;
      const currentUrl = wc.getURL() || tab.url;
      if (currentUrl === tab.url && tab.navSynced) return;
      tab.navSynced = true;
      tab.url = currentUrl;
      if (isGoogleBlockUrl(currentUrl)) {
        this.noteGoogleLoginBlocked(account.id);
      } else {
        let navHost = "";
        try {
          navHost = new URL(currentUrl).hostname;
        } catch {
        }
        if (navHost && !isGoogleAccountsHost(navHost)) {
          this.clearGoogleLoginBlocked(account.id);
        }
      }
      const rt = this.runtime.get(account.id);
      if (!rt) return;
      if (currentUrl.startsWith("http") && isActiveTab()) {
        if (isLoginUrl(accountPlatform(account), currentUrl)) {
          this.applyNotLoggedIn(account.id, tab);
        } else {
          this.scheduleProfileCheck(account.id, 700);
        }
      }
      if (isActiveTab()) {
        rt.currentUrl = currentUrl;
        rt.canGoBack = wc.navigationHistory.canGoBack();
        rt.canGoForward = wc.navigationHistory.canGoForward();
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    };
    wc.on("did-start-loading", () => {
      tab.loading = true;
      tab.navSynced = false;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.status = "loading";
        rt.errorMessage = void 0;
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    });
    wc.on("did-stop-loading", () => {
      tab.loading = false;
      wc.setBackgroundThrottling(
        shouldThrottleBackground(
          this.keepAliveLevel(),
          this.isAccountVisible(account.id)
        )
      );
      if (this.isAccountVisible(account.id)) this.wakeTab(tab, false);
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab() && rt.status !== "error") {
        rt.status = "active";
      }
      wc.setZoomFactor(this.store.getAccount(account.id)?.zoomFactor || 1);
      syncNav();
      void this.checkGoogleBlock(account.id, wc);
      const rtQuota = this.runtime.get(account.id);
      const quotaStale = !rtQuota?.quotaLabel || Date.now() - (rtQuota.quotaCheckedAt ?? 0) > 15 * 6e4;
      if (quotaStale && isActiveTab()) {
        void this.ensureQuotaHookAndTrigger(account.id);
      }
    });
    wc.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      tab.loading = false;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.status = "error";
        rt.errorMessage = `${errorDescription} (${errorCode}) \xB7 ${validatedURL}`;
      }
      this.syncTabListToRuntime(account.id);
      this.syncLayout();
      this.emitSnapshot();
    });
    wc.on("did-navigate", () => syncNav());
    wc.on("did-navigate-in-page", () => syncNav());
    wc.on("page-title-updated", (_event, title) => {
      const changed = tab.title !== title;
      tab.title = title || account.name;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.pageTitle = tab.title;
      }
      if (changed && tab.title && !/^(gemini|chatgpt|claude|muse|hark|deepseek|豆包|kimi)$/i.test(tab.title.trim())) {
        this.notePageActivity(account.id, tab);
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    });
    wc.on("focus", () => {
      const split = this.store.getSplit();
      if (split.enabled) {
        if (split.primaryId === account.id && split.focusedPane !== "primary") {
          this.store.updateSplit({ focusedPane: "primary" });
          this.emitSnapshot();
        } else if (split.secondaryId === account.id && split.focusedPane !== "secondary") {
          this.store.updateSplit({ focusedPane: "secondary" });
          this.emitSnapshot();
        }
      }
    });
    wc.on("found-in-page", (_event, result) => {
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send("find:result", {
          activeMatchOrdinal: result.activeMatchOrdinal,
          matches: result.matches
        });
      }
    });
    view.setVisible(false);
    this.mainWindow.contentView.addChildView(view);
    void wc.loadURL(tab.url).catch(() => {
    });
    return tab;
  }
  async ensureAccountHasTab(account, freshUrl) {
    const inFlight = this.tabSpawnInFlight.get(account.id);
    if (inFlight) return inFlight;
    const promise = this.spawnAccountTabs(account, freshUrl).finally(() => {
      this.tabSpawnInFlight.delete(account.id);
    });
    this.tabSpawnInFlight.set(account.id, promise);
    return promise;
  }
  async spawnAccountTabs(account, freshUrl) {
    const existingGroup = this.accountTabs.get(account.id);
    if (existingGroup && existingGroup.tabs.length > 0) {
      return existingGroup.tabs.find((t) => t.id === existingGroup.activeTabId) ?? existingGroup.tabs[0];
    }
    this.enforceLiveCap(account.id);
    const rt = this.getOrInitRuntime(account);
    rt.status = "loading";
    rt.errorMessage = void 0;
    rt.lastActiveAt = Date.now();
    const saved = freshUrl || this.store.getSettings().restoreSession === false ? void 0 : this.store.getSession().tabs[account.id];
    const savedUrls = (saved?.urls ?? []).filter(
      (u) => !isLoginUrl(accountPlatform(account), u)
    );
    const urls = freshUrl ? [freshUrl] : savedUrls.length > 0 ? savedUrls : [preferredInitialUrl(accountPlatform(account), account.url, {
      // Initial-URL choice only needs "looks logged in" (name+
      // avatar present); the stricter identityComplete would
      // send established Hark accounts back to the login page.
      identityComplete: Boolean(account.avatarUrl) && !isPlaceholderAccountName(account.name)
    })];
    const tabs = [];
    for (const url of urls) {
      tabs.push(await this.spawnTabView(account, url));
    }
    const activeIndex = Math.min(
      tabs.length - 1,
      Math.max(0, saved?.activeIndex ?? 0)
    );
    const firstTab = tabs[activeIndex];
    this.accountTabs.set(account.id, {
      tabs,
      activeTabId: firstTab.id
    });
    this.applyKeepAlivePolicy();
    this.syncTabListToRuntime(account.id);
    this.emitSnapshot();
    return firstTab;
  }
  schedulePrewarm() {
    if (this.prewarmTriggered || !this.store.getSettings().preloadAccounts) return;
    this.prewarmTriggered = true;
    const activeId = this.store.getAll().activeAccountId;
    const totalGB = Math.round(import_node_os2.default.totalmem() / 1024 ** 3);
    const prewarmCap = totalGB <= 8 ? 0 : totalGB <= 16 ? 2 : 3;
    if (prewarmCap === 0) return;
    const candidates = this.store.getAccounts().filter((a) => a.id !== activeId && !this.accountTabs.has(a.id)).sort((a, b) => Number(b.pinned) - Number(a.pinned)).slice(0, prewarmCap);
    candidates.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        if (!this.store.getSettings().preloadAccounts) return;
        if (!this.accountTabs.has(acct.id)) {
          void this.ensureAccountHasTab(acct);
        }
      }, 6e3 + idx * 4e3);
      this.prewarmTimers.push(timer);
    });
  }
  clearProfileSyncTimers(accountId) {
    const timers = this.profileSyncTimers.get(accountId);
    if (timers) {
      for (const t of timers) clearTimeout(t);
      this.profileSyncTimers.delete(accountId);
    }
  }
  setProfileSyncState(accountId, event) {
    const rt = this.runtime.get(accountId);
    if (!rt) return;
    const prev = rt.profileSyncState ?? "unknown";
    const next = nextProfileSyncState(prev, event);
    rt.profileSyncState = next;
    rt.profileSyncing = next === "logged_in_syncing";
    if (next !== prev) this.emitSnapshot();
  }
  /**
   * Verdict: not logged in. Show 未登录， cancel pending fetches, drop
   * hook-collected identity, and PRESERVE cached avatar/name (never
   * overwrite with placeholder, never mark sync failed).
   */
  applyNotLoggedIn(accountId, tab) {
    const rt = this.runtime.get(accountId);
    this.clearProfileSyncTimers(accountId);
    this.profileSyncAttempts.delete(accountId);
    this.lastNotLoggedInAt.set(accountId, Date.now());
    if (rt) {
      rt.needsLogin = true;
      if (tab?.hadAuthenticatedPage) rt.authExpired = true;
      if (!rt.quotaLabel && rt.quotaDiag?.reason !== "not_logged_in") {
        rt.quotaDiag = {
          at: Date.now(),
          reason: "not_logged_in",
          payloadCount: rt.quotaDiag?.payloadCount ?? 0,
          lineCount: rt.quotaDiag?.lineCount ?? 0,
          endpointsTried: rt.quotaDiag?.endpointsTried ?? [],
          actionFound: rt.quotaDiag?.actionFound
        };
        const acct = this.store.getAccount(accountId);
        if (acct && acct.quotaUnknownReason !== "not_logged_in") {
          this.store.updateAccount(
            accountId,
            { quotaUnknownReason: "not_logged_in" },
            { touch: false }
          );
        }
      }
    }
    this.setProfileSyncState(accountId, "not_logged_in");
    const active = tab ?? this.getActiveTab(accountId);
    if (active && !active.view.webContents.isDestroyed()) {
      void clearHookIdentity(active.view.webContents);
    }
    this.emitSnapshot();
  }
  /**
   * Identity already fetched once after login (or fully customized):
   * no auto re-fetch. Name+avatar merely being present is not enough
   * (import/sync/typed-at-creation) — see isIdentityComplete.
   */
  identityComplete(acct) {
    return isIdentityComplete(acct);
  }
  /** No auto identity work left: Muse identity fetched once, or a
   *  non-Muse platform (identity auto-refresh is Muse-only). */
  identityAutoDone(acct) {
    return !shouldAutoSyncIdentity(accountPlatform(acct), acct);
  }
  /** Debounced login check (navigation / open / SPA login transition). */
  scheduleProfileCheck(accountId, delayMs, force = false, resetCustom = false) {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) === "custom") return;
    const rt0 = this.runtime.get(accountId);
    if (!force && this.identityAutoDone(acct) && rt0?.profileSyncState === "synced") {
      rt0.needsLogin = false;
      this.refreshQuotaAfterLoginCheck(accountId);
      return;
    }
    this.clearProfileSyncTimers(accountId);
    const timer = setTimeout(
      () => void this.checkLoginAndSync(accountId, force, resetCustom),
      delayMs
    );
    this.profileSyncTimers.set(accountId, [timer]);
  }
  pollVisibleAccountProfiles() {
    if (this.mainWindow.isDestroyed() || !this.mainWindow.isVisible()) return;
    for (const id of this.getVisibleIds()) {
      const acct = this.store.getAccount(id);
      if (!acct || accountPlatform(acct) === "custom") continue;
      const rt = this.runtime.get(id);
      const state = rt?.profileSyncState ?? "unknown";
      if (this.identityAutoDone(acct) && state === "synced") {
        this.refreshQuotaAfterLoginCheck(id);
        continue;
      }
      if (state === "checking" || state === "logged_in_syncing") continue;
      const tab = this.getActiveTab(acct.id);
      if (!tab || tab.loading || tab.view.webContents.isDestroyed()) continue;
      if (state === "not_logged_in") {
        const url = tab.view.webContents.getURL();
        if (!/^https?:/i.test(url) || isLoginUrl(accountPlatform(acct), url)) continue;
        if (Date.now() - (this.lastProfileCheckAt.get(id) ?? 0) < 6e4) {
          continue;
        }
        void this.checkLoginAndSync(acct.id, false);
        continue;
      }
      const lastSync = this.lastProfileSyncAt.get(id) ?? 0;
      const lastCheck = this.lastProfileCheckAt.get(id) ?? 0;
      if (state === "synced" && Date.now() - lastSync < 10 * 6e4) continue;
      if (state === "sync_uncertain" && acct.avatarUrl && !isPlaceholderAccountName(acct.name) && Date.now() - lastSync < 10 * 6e4) continue;
      if ((state === "sync_failed" || state === "sync_uncertain") && Date.now() - lastCheck < profileRetryDelayMs(PROFILE_MAX_ATTEMPTS)) continue;
      if ((state === "sync_failed" || state === "sync_uncertain") && acct.avatarUrl && !isPlaceholderAccountName(acct.name) && Date.now() - lastCheck < 10 * 6e4) continue;
      void this.checkLoginAndSync(acct.id, false);
    }
  }
  /**
   * Login-gated sync entry point. Probes URL+DOM first; only a
   * logged_in verdict enters logged_in_syncing and fetches identity.
   * `force` (manual 同步形象） overrides custom name/avatar protection,
   * never the login gate.
   */
  async syncAccountProfile(accountId, force = false, resetCustom = false) {
    return this.checkLoginAndSync(accountId, force, resetCustom);
  }
  async checkLoginAndSync(accountId, force, resetCustom = false) {
    const account = this.store.getAccount(accountId);
    if (!account || accountPlatform(account) === "custom") return null;
    const platform = accountPlatform(account);
    const activeTab = this.getActiveTab(accountId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;
    if (this.profileSyncInFlight.has(accountId)) return null;
    this.profileSyncInFlight.add(accountId);
    this.lastProfileCheckAt.set(accountId, Date.now());
    try {
      const rt = this.runtime.get(accountId);
      const wasSynced = rt?.profileSyncState === "synced";
      this.setProfileSyncState(accountId, "check_started");
      const probe = await probeLoginState(activeTab.view.webContents, platform);
      if (activeTab.view.webContents.isDestroyed()) return null;
      if (probe.verdict === "not_logged_in") {
        this.applyNotLoggedIn(accountId, activeTab);
        return null;
      }
      if (probe.verdict === "unknown") {
        const attempts2 = (this.profileSyncAttempts.get(accountId) ?? 0) + 1;
        this.profileSyncAttempts.set(accountId, attempts2);
        if (attempts2 < PROFILE_MAX_ATTEMPTS) {
          this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts2), force, resetCustom);
        } else {
          this.profileSyncAttempts.delete(accountId);
          this.setProfileSyncState(accountId, "verdict_unknown");
        }
        return null;
      }
      activeTab.hadAuthenticatedPage = true;
      if (rt) {
        rt.needsLogin = false;
        rt.authExpired = false;
      }
      this.setProfileSyncState(accountId, "login_detected");
      if (!canFetchProfile(rt?.profileSyncState ?? "unknown")) return null;
      this.refreshQuotaAfterLoginCheck(accountId);
      if (!force && platform !== "muse") {
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, "sync_succeeded");
        this.emitSnapshot();
        return { name: account.name, avatarUrl: account.avatarUrl };
      }
      if (!force && this.identityComplete(account) && account.note?.trim()) {
        this.profileSyncAttempts.delete(accountId);
        if (!account.profileSyncedAt) {
          this.store.updateAccount(accountId, { profileSyncedAt: Date.now() });
        }
        this.setProfileSyncState(accountId, "sync_succeeded");
        return { name: account.name, avatarUrl: account.avatarUrl };
      }
      const ses = import_electron8.session.fromPartition(this.getPartition(accountId));
      const profile = await extractAndSyncProfile(
        activeTab.view.webContents,
        ses,
        platform,
        this.lastNotLoggedInAt.get(accountId) ?? 0
      );
      if (activeTab.view.webContents.isDestroyed()) return null;
      const recheck = await probeLoginState(activeTab.view.webContents, platform);
      if (recheck.verdict === "not_logged_in") {
        this.applyNotLoggedIn(accountId, activeTab);
        return null;
      }
      if (recheck.verdict !== "logged_in") {
        this.setProfileSyncState(accountId, "check_started");
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(0), force, resetCustom);
        return null;
      }
      const fresh = this.store.getAccount(accountId) ?? account;
      const decision = decideProfileUpdate(
        {
          name: fresh.name,
          nameIsPlaceholder: isPlaceholderAccountName(fresh.name),
          nameConfidence: fresh.profileNameConfidence,
          avatarUrl: fresh.avatarUrl,
          avatarConfidence: fresh.profileAvatarConfidence,
          customName: fresh.customName,
          customAvatar: fresh.customAvatar
        },
        profile ?? {},
        { force: resetCustom }
      );
      const patch = {};
      if (decision.applyName && profile?.name) {
        if (profile.name !== fresh.name) {
          patch.name = profile.name;
          patch.avatarText = profile.name.slice(0, 1).toUpperCase();
        }
        patch.profileNameConfidence = decision.nameConfidence;
        if (resetCustom) patch.customName = false;
      }
      if (decision.applyAvatar && profile?.avatarUrl) {
        if (profile.avatarUrl !== fresh.avatarUrl) {
          patch.avatarUrl = profile.avatarUrl;
          const extracted = extractAccentFromDataUrl(profile.avatarUrl);
          if (extracted) {
            patch.accentHexLight = extracted.lightHex;
            patch.accentHexDark = extracted.darkHex;
          }
        }
        patch.profileAvatarConfidence = decision.avatarConfidence;
        if (resetCustom) patch.customAvatar = false;
      }
      if (profile?.email && !fresh.note?.trim()) {
        patch.note = profile.email;
      }
      if (profile?.scheduledTasks && platform === "muse") {
        if (JSON.stringify(fresh.scheduledTasks ?? []) !== JSON.stringify(profile.scheduledTasks)) {
          patch.scheduledTasks = profile.scheduledTasks;
        }
      }
      if (Object.keys(patch).length > 0) {
        this.store.updateAccount(accountId, patch);
      }
      const result = {
        name: decision.applyName ? profile?.name : isPlaceholderAccountName(fresh.name) ? void 0 : fresh.name,
        avatarUrl: decision.applyAvatar ? profile?.avatarUrl : fresh.avatarUrl
      };
      const uncertain = Boolean(profile?.uncertain || decision.uncertain);
      if (uncertain) {
        console.warn(
          "[profile-sync] uncertain, cache kept:",
          [...profile?.rejectedReasons ?? [], ...decision.rejected].join(", ")
        );
      }
      const haveAvatar = Boolean(
        decision.applyAvatar || fresh.avatarUrl || fresh.customAvatar
      );
      const haveName = Boolean(
        decision.applyName || fresh.customName || !isPlaceholderAccountName(fresh.name)
      );
      if (haveAvatar && haveName && !uncertain) {
        this.store.updateAccount(accountId, { profileSyncedAt: Date.now() });
        this.lastProfileSyncAt.set(accountId, Date.now());
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, "sync_succeeded");
        this.emitSnapshot();
        return result;
      }
      if (haveAvatar && haveName && uncertain) {
        this.lastProfileSyncAt.set(accountId, Date.now());
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, "sync_uncertain");
        this.emitSnapshot();
        return result;
      }
      const attempts = (this.profileSyncAttempts.get(accountId) ?? 0) + 1;
      this.profileSyncAttempts.set(accountId, attempts);
      if (attempts < PROFILE_MAX_ATTEMPTS) {
        this.setProfileSyncState(accountId, "check_started");
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts), force, resetCustom);
      } else {
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(
          accountId,
          uncertain ? "sync_uncertain" : "sync_failed"
        );
      }
      this.emitSnapshot();
      return result;
    } finally {
      this.profileSyncInFlight.delete(accountId);
    }
  }
  /** Live tab for automation, spawning (hidden) + waiting for load if needed. */
  async ensureAutomationTab(accountId) {
    const acct = this.store.getAccount(accountId);
    if (!acct) return null;
    let tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      tab = await this.ensureAccountHasTab(acct);
    }
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return null;
    if (wc.isLoading()) {
      await new Promise((resolve) => {
        const done2 = () => resolve();
        wc.once("did-stop-loading", done2);
        setTimeout(done2, 15e3);
      });
    }
    return wc.isDestroyed() ? null : tab;
  }
  async theaterExtractLastReply(accountId) {
    const tab = await this.ensureAutomationTab(accountId);
    if (!tab) return null;
    return extractLastAssistantReply(tab.view.webContents);
  }
  async theaterSendText(accountId, text, autoSend) {
    const tab = await this.ensureAutomationTab(accountId);
    if (!tab) return false;
    this.wakeTab(tab, false);
    if (await injectTheaterMessage(tab.view.webContents, text, autoSend)) return true;
    await new Promise((r) => setTimeout(r, 1500));
    if (tab.view.webContents.isDestroyed()) return false;
    this.wakeTab(tab, false);
    return injectTheaterMessage(tab.view.webContents, text, autoSend);
  }
  async theaterNewSideChat(accountId) {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== "muse") return false;
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    return clickNewSideChat(tab.view.webContents);
  }
  addExtension(draft) {
    const ext = this.store.addExtension(draft);
    this.emitSnapshot();
    return ext;
  }
  updateExtension(id, patch) {
    this.store.updateExtension(id, patch);
    this.emitSnapshot();
  }
  deleteExtension(id) {
    this.store.deleteExtension(id);
    this.emitSnapshot();
  }
  async auditAccountExtensions(accountId) {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== "muse") return false;
    if (!this.getActiveTab(accountId)) {
      await this.activateAccount(accountId);
    }
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    return injectTheaterMessage(tab.view.webContents, AUDIT_EXTENSIONS_PROMPT, true);
  }
  async importExtensionsFromReply(accountId) {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== "muse") {
      return { ok: false, imported: 0, error: "\u6280\u80FD/MCP \u76D8\u70B9\u4EC5\u652F\u6301 Muse \u8D26\u53F7\uFF0CHark \u8D26\u53F7\u5DF2\u8DF3\u8FC7" };
    }
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, imported: 0, error: "\u76EE\u6807\u8D26\u53F7\u5C1A\u672A\u52A0\u8F7D\u6216\u5DF2\u4F11\u7720" };
    }
    const reply = await extractLastAssistantReply(tab.view.webContents, 12e3);
    if (!reply) {
      return { ok: false, imported: 0, error: "\u672A\u6293\u53D6\u5230\u76D8\u70B9\u56DE\u590D\uFF0C\u8BF7\u786E\u8BA4 Muse \u5DF2\u56DE\u590D\u5B8C\u6210" };
    }
    const items = parseAuditReply(reply, accountId);
    if (items.length === 0) {
      return {
        ok: false,
        imported: 0,
        error: "\u56DE\u590D\u4E2D\u672A\u89E3\u6790\u5230\u6709\u6548\u7684 Skill \u6216 MCP JSON \u6570\u636E"
      };
    }
    const count = this.store.upsertExtensionsFromAudit(accountId, items);
    this.emitSnapshot();
    return { ok: true, imported: count };
  }
  async syncExtensionToAccount(extensionId, targetAccountId) {
    const ext = this.store.getExtension(extensionId);
    if (!ext) return { ok: false, error: "\u672A\u627E\u5230\u8BE5\u6269\u5C55\u8BB0\u5F55" };
    const target = this.store.getAccount(targetAccountId);
    if (!target || accountPlatform(target) !== "muse") {
      return { ok: false, error: "\u6280\u80FD/MCP \u540C\u6B65\u4EC5\u652F\u6301 Muse \u8D26\u53F7\uFF0CHark \u8D26\u53F7\u5DF2\u8DF3\u8FC7" };
    }
    if (!this.getActiveTab(targetAccountId)) {
      await this.activateAccount(targetAccountId);
    }
    const tab = this.getActiveTab(targetAccountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, error: "\u76EE\u6807\u8D26\u53F7\u7A97\u53E3\u672A\u5C31\u7EEA" };
    }
    const ok = await injectTheaterMessage(
      tab.view.webContents,
      buildSyncPrompt(ext),
      true
    );
    if (!ok) {
      return { ok: false, error: "\u672A\u627E\u5230\u76EE\u6807\u8D26\u53F7\u8F93\u5165\u6846\uFF0C\u8BF7\u5148\u5207\u5230\u5BF9\u8BDD\u754C\u9762" };
    }
    this.store.updateExtension(ext.id, {
      installedAccountIds: Array.from(
        /* @__PURE__ */ new Set([...ext.installedAccountIds, targetAccountId])
      )
    });
    this.emitSnapshot();
    return { ok: true };
  }
  async syncAllExtensionsToAccount(targetAccountId, kind = "all") {
    const target = this.store.getAccount(targetAccountId);
    if (!target || accountPlatform(target) !== "muse") {
      return { ok: false, count: 0, error: "\u6280\u80FD/MCP \u540C\u6B65\u4EC5\u652F\u6301 Muse \u8D26\u53F7\uFF0CHark \u8D26\u53F7\u5DF2\u8DF3\u8FC7" };
    }
    const pending = this.store.getExtensions().filter((ext) => {
      if (kind !== "all" && ext.kind !== kind) return false;
      if (ext.installedAccountIds.includes(targetAccountId)) return false;
      return true;
    });
    if (pending.length === 0) {
      return {
        ok: false,
        count: 0,
        error: "\u8BE5\u8D26\u53F7\u5DF2\u5305\u542B\u5F53\u524D\u5217\u8868\u5168\u90E8\u9879\u76EE"
      };
    }
    if (!this.getActiveTab(targetAccountId)) {
      await this.activateAccount(targetAccountId);
    }
    const tab = this.getActiveTab(targetAccountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, count: 0, error: "\u76EE\u6807\u8D26\u53F7\u7A97\u53E3\u672A\u5C31\u7EEA" };
    }
    const ok = await injectTheaterMessage(
      tab.view.webContents,
      buildBatchSyncPrompt(pending),
      true
    );
    if (!ok) {
      return {
        ok: false,
        count: 0,
        error: "\u672A\u627E\u5230\u76EE\u6807\u8D26\u53F7\u8F93\u5165\u6846\uFF0C\u8BF7\u5148\u5207\u5230\u5BF9\u8BDD\u754C\u9762"
      };
    }
    for (const ext of pending) {
      this.store.updateExtension(ext.id, {
        installedAccountIds: Array.from(
          /* @__PURE__ */ new Set([...ext.installedAccountIds, targetAccountId])
        )
      });
    }
    this.emitSnapshot();
    return { ok: true, count: pending.length };
  }
  async createTab(accountId, url) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;
    const group = this.accountTabs.get(account.id);
    if (!group || group.tabs.length === 0) {
      await this.activateAccount(account.id);
      if (url) {
        const active = this.getActiveTab(account.id);
        if (active && !active.view.webContents.isDestroyed()) {
          void active.view.webContents.loadURL(normalizeUrl(url)).catch(() => {
          });
        }
      }
      return;
    }
    if (group.tabs.length >= 12) {
      group.activeTabId = group.tabs[group.tabs.length - 1].id;
      this.syncLayout();
      this.emitSnapshot();
      return;
    }
    const tab = await this.spawnTabView(account, url || account.url);
    group.tabs.push(tab);
    group.activeTabId = tab.id;
    const rt = this.getOrInitRuntime(account);
    rt.status = "loading";
    rt.currentUrl = tab.url;
    rt.pageTitle = tab.title;
    rt.canGoBack = false;
    rt.canGoForward = false;
    rt.errorMessage = void 0;
    rt.lastActiveAt = Date.now();
    this.syncTabListToRuntime(account.id);
    this.syncLayout();
    this.emitSnapshot();
  }
  async switchTab(accountId, tabId) {
    const group = this.accountTabs.get(accountId);
    if (!group) return;
    const target = group.tabs.find((t) => t.id === tabId);
    if (!target) return;
    group.activeTabId = target.id;
    const rt = this.runtime.get(accountId);
    if (rt && !target.view.webContents.isDestroyed()) {
      const wc = target.view.webContents;
      rt.status = target.loading ? "loading" : "active";
      rt.currentUrl = wc.getURL() || target.url;
      rt.pageTitle = target.title;
      rt.canGoBack = wc.navigationHistory.canGoBack();
      rt.canGoForward = wc.navigationHistory.canGoForward();
      rt.errorMessage = void 0;
      rt.lastActiveAt = Date.now();
    }
    this.syncTabListToRuntime(accountId);
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
    this.scheduleProfileCheck(accountId, 700);
  }
  async closeTab(accountId, tabId) {
    const group = this.accountTabs.get(accountId);
    if (!group || group.tabs.length <= 1) return;
    const idx = group.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const [removed] = group.tabs.splice(idx, 1);
    try {
      this.mainWindow.contentView.removeChildView(removed.view);
      if (!removed.view.webContents.isDestroyed()) {
        removed.view.webContents.close();
      }
    } catch {
    }
    if (group.activeTabId === tabId) {
      const next = group.tabs[Math.min(idx, group.tabs.length - 1)];
      await this.switchTab(accountId, next.id);
    } else {
      this.syncTabListToRuntime(accountId);
      this.emitSnapshot();
    }
  }
  syncLayout() {
    const visibleIds = new Set(this.getVisibleIds());
    const split = this.store.getSplit();
    const { x, y, width, height } = this.stageBounds;
    const canShow = !this.overlayVisible && width > 40 && height > 40;
    for (const [acctId, group] of this.accountTabs.entries()) {
      const rt = this.runtime.get(acctId);
      const acctVisible = canShow && visibleIds.has(acctId) && rt?.status !== "error";
      for (const tab of group.tabs) {
        const isActiveTab = tab.id === group.activeTabId;
        if (!acctVisible || !isActiveTab) {
          tab.view.setVisible(false);
          if (!tab.view.webContents.isDestroyed()) {
            try {
              tab.view.webContents.setBackgroundThrottling(
                shouldThrottleBackground(this.keepAliveLevel(), false)
              );
            } catch {
            }
          }
          continue;
        }
        if (!tab.view.webContents.isDestroyed()) {
          try {
            tab.view.webContents.setBackgroundThrottling(false);
          } catch {
          }
        }
        if (split.enabled && split.primaryId && split.secondaryId && split.primaryId !== split.secondaryId) {
          const dividerGap = 8;
          const ratio = Math.min(0.8, Math.max(
            0.2,
            Number.isFinite(split.ratio) ? split.ratio : 0.5
          ));
          const usable = Math.max(0, width - dividerGap);
          const leftWidth = Math.min(
            usable,
            Math.max(Math.min(160, usable), Math.floor(usable * ratio))
          );
          const rightWidth = Math.max(0, usable - leftWidth);
          if (acctId === split.primaryId) {
            tab.view.setBounds({ x, y, width: leftWidth, height });
          } else {
            tab.view.setBounds({ x: x + leftWidth + dividerGap, y, width: rightWidth, height });
          }
        } else {
          tab.view.setBounds({ x, y, width, height });
        }
        tab.view.setVisible(true);
      }
    }
  }
  setStageBounds(bounds) {
    const finite = (v, fallback) => Number.isFinite(v) ? Math.round(v) : fallback;
    this.stageBounds = {
      x: finite(bounds.x, this.stageBounds.x),
      y: finite(bounds.y, this.stageBounds.y),
      width: Math.max(0, finite(bounds.width, this.stageBounds.width)),
      height: Math.max(0, finite(bounds.height, this.stageBounds.height))
    };
    this.syncLayout();
  }
  setOverlayVisible(visible) {
    this.overlayVisible = visible;
    this.syncLayout();
    if (visible) {
      if (!this.mainWindow.isDestroyed()) {
        try {
          this.mainWindow.webContents.focus();
        } catch {
        }
      }
    } else {
      this.wakeVisible(false);
    }
  }
  async captureStageSnapshot() {
    const focusedId = this.getFocusedAccountId();
    if (!focusedId) return null;
    const activeTab = this.getActiveTab(focusedId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;
    try {
      const img = await activeTab.view.webContents.capturePage();
      if (img.isEmpty()) return null;
      const resized = img.resize({ width: 960 });
      const jpeg = resized.toJPEG(68);
      return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    } catch {
      return null;
    }
  }
  // ---------------------------------------------------------- 1.8.0 toolbox
  /** Extract visible page text + selection from an account's active tab. */
  async extractPage(accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const tab = await this.ensureAutomationTab(targetId);
    if (!tab) return null;
    try {
      const result = await tab.view.webContents.executeJavaScript(
        `(() => ({
          title: document.title || '',
          url: location.href,
          text: (document.body ? document.body.innerText : '').slice(0, 200000),
          selection: String(window.getSelection ? window.getSelection() : '').slice(0, 20000),
        }))()`,
        true
      );
      return result;
    } catch {
      return null;
    }
  }
  /** Full-resolution PNG of an account's active tab (for screenshot save). */
  async captureAccountPng(accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const tab = this.getActiveTab(targetId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    const wasHidden = this.overlayVisible;
    try {
      if (wasHidden) {
        tab.view.setVisible(true);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      const img = await tab.view.webContents.capturePage();
      if (img.isEmpty()) return null;
      return img.toPNG();
    } catch {
      return null;
    } finally {
      if (wasHidden) this.syncLayout();
    }
  }
  /** Per-account cache size + cookie count (storage analyzer). */
  async accountStorage() {
    const out = [];
    for (const acct of this.store.getAccounts()) {
      const ses = import_electron8.session.fromPartition(this.getPartition(acct.id));
      let cacheBytes = 0;
      let cookieCount = 0;
      try {
        cacheBytes = await ses.getCacheSize();
      } catch {
      }
      try {
        cookieCount = (await ses.cookies.get({})).length;
      } catch {
      }
      out.push({ accountId: acct.id, cacheBytes, cookieCount });
    }
    return out;
  }
  /** Clear one account's HTTP cache only; login cookies are kept. */
  async clearAccountCache(accountId) {
    try {
      const ses = import_electron8.session.fromPartition(this.getPartition(accountId));
      const before = await ses.getCacheSize().catch(() => 0);
      await ses.clearCache();
      const after = await ses.getCacheSize().catch(() => 0);
      return { ok: true, freedBytes: Math.max(0, before - after) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u6E05\u7406\u7F13\u5B58\u5931\u8D25" };
    }
  }
  async popOutAccount(accountId) {
    const account = this.store.getAccount(accountId);
    if (!account) return;
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    await this.applyProxyForAccount(account).catch(() => void 0);
    const activeTab = this.getActiveTab(accountId);
    const targetUrl = activeTab && !activeTab.view.webContents.isDestroyed() ? activeTab.view.webContents.getURL() || account.url : account.url;
    const win = new import_electron8.BrowserWindow({
      width: 1160,
      height: 780,
      title: `AI Pro \xB7 ${account.note?.trim() || account.name}`,
      autoHideMenuBar: true,
      backgroundColor: this.webBackground(),
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
        additionalArguments: this.accountViewArgs(account),
        ...import_node_fs5.default.existsSync(import_node_path5.default.join(__dirname, "profileHookPreload.js")) ? { preload: import_node_path5.default.join(__dirname, "profileHookPreload.js") } : {}
      }
    });
    const wc = win.webContents;
    this.registerThemedContents(wc);
    wc.setUserAgent(cleanUserAgent(wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    wc.setZoomFactor(account.zoomFactor || 1);
    this.configurePopupRouting(wc, partition, win, account.id);
    this.attachProxyAuth(wc, account.id);
    wc.on("context-menu", (_e, params) => {
      if (!win.isDestroyed()) {
        showWebContextMenu(win, this, account.id, wc, params, false);
      }
    });
    this.popoutWindows.add(win);
    this.popoutAccountByWindow.set(win, account.id);
    win.on("closed", () => {
      this.popoutWindows.delete(win);
      this.popoutAccountByWindow.delete(win);
    });
    wc.on("did-navigate", () => {
      const url = wc.isDestroyed() ? "" : wc.getURL();
      if (isGoogleBlockUrl(url)) this.noteGoogleLoginBlocked(account.id);
    });
    wc.on("did-stop-loading", () => void this.checkGoogleBlock(account.id, wc));
    void win.loadURL(normalizeUrl(targetUrl)).catch(() => {
    });
  }
  async activateAccount(id, pane) {
    const account = this.store.getAccount(id);
    if (!account) return;
    const previousVisible = this.getVisibleIds();
    const split = this.store.getSplit();
    if (pane === "secondary") {
      const primaryId = split.primaryId && split.primaryId !== id ? split.primaryId : this.store.getAll().activeAccountId;
      if (!primaryId || primaryId === id) {
        this.store.setActiveAccountId(id);
        this.store.updateSplit({ enabled: false, primaryId: id, secondaryId: null });
      } else {
        this.store.updateSplit({
          enabled: true,
          primaryId,
          secondaryId: id,
          focusedPane: "secondary"
        });
      }
    } else if (split.enabled) {
      if (split.secondaryId === id) {
        this.store.updateSplit({ focusedPane: "secondary" });
      } else {
        this.store.updateSplit({ primaryId: id, focusedPane: "primary" });
      }
      this.store.setActiveAccountId(id);
    } else {
      this.store.setActiveAccountId(id);
      this.store.updateSplit({ primaryId: id });
    }
    const rt = this.getOrInitRuntime(account);
    this.clearUnread(id);
    rt.lastActiveAt = Date.now();
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
    await this.ensureAccountHasTab(account);
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
    this.maybeClearCacheOnSwitch(previousVisible, id);
    this.scheduleProfileCheck(id, 900);
    const quotaForce = !rt.quotaLabel && Date.now() - (this.lastQuotaAttemptAt.get(id) ?? 0) > 6e4;
    void this.refreshQuota(id, quotaForce);
  }
  async setSplitEnabled(enabled, secondaryId) {
    const accounts = this.store.getAccounts();
    const currentActive = this.store.getAll().activeAccountId ?? accounts[0]?.id ?? null;
    if (!enabled) {
      this.store.updateSplit({ enabled: false, focusedPane: "primary" });
      this.syncLayout();
      this.emitSnapshot();
      return;
    }
    const primaryId = this.store.getSplit().primaryId ?? currentActive;
    const candidateSecondary = secondaryId && secondaryId !== primaryId ? secondaryId : this.store.getSplit().secondaryId && this.store.getSplit().secondaryId !== primaryId ? this.store.getSplit().secondaryId : accounts.find((a) => a.id !== primaryId)?.id ?? null;
    if (!primaryId || !candidateSecondary) {
      this.store.updateSplit({ enabled: false });
      this.emitSnapshot();
      return;
    }
    this.store.updateSplit({
      enabled: true,
      primaryId,
      secondaryId: candidateSecondary,
      focusedPane: "primary"
    });
    const primaryAcct = this.store.getAccount(primaryId);
    const secondaryAcct = this.store.getAccount(candidateSecondary);
    this.syncLayout();
    if (primaryAcct) await this.ensureAccountHasTab(primaryAcct);
    if (secondaryAcct) await this.ensureAccountHasTab(secondaryAcct);
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
  }
  async setFocusedPane(pane) {
    this.store.updateSplit({ focusedPane: pane });
    const focusedId = this.getFocusedAccountId();
    if (focusedId) {
      const rt = this.runtime.get(focusedId);
      if (rt) rt.lastActiveAt = Date.now();
      this.clearUnread(focusedId);
    }
    this.wakeVisible(true);
    this.emitSnapshot();
  }
  async setSplitRatio(ratio) {
    const clamped = Number.isFinite(ratio) ? Math.min(0.8, Math.max(0.2, ratio)) : 0.5;
    this.store.updateSplit({ ratio: clamped });
    this.syncLayout();
    this.emitSnapshot();
  }
  hibernateAccount(id) {
    const group = this.accountTabs.get(id);
    if (group) {
      for (const tab of group.tabs) {
        try {
          this.mainWindow.contentView.removeChildView(tab.view);
          if (!tab.view.webContents.isDestroyed()) {
            tab.view.webContents.close();
          }
        } catch {
        }
      }
      this.accountTabs.delete(id);
    }
    const account = this.store.getAccount(id);
    if (account) {
      const rt = this.getOrInitRuntime(account);
      rt.status = "sleeping";
      rt.canGoBack = false;
      rt.canGoForward = false;
      rt.tabs = [];
      rt.activeTabId = null;
      rt.memoryMB = void 0;
      rt.errorMessage = void 0;
      rt.profileSyncState = "unknown";
      rt.profileSyncing = false;
    }
    this.clearProfileSyncTimers(id);
    this.profileSyncAttempts.delete(id);
    if (this.minimalCacheEnabled()) void this.clearSessionCache(id);
    const split = this.store.getSplit();
    if (split.enabled && (split.primaryId === id || split.secondaryId === id)) {
      const survivor = split.primaryId === id ? split.secondaryId : split.primaryId;
      this.store.updateSplit({ enabled: false, focusedPane: "primary" });
      if (survivor) {
        this.store.setActiveAccountId(survivor);
      }
    }
    this.syncLayout();
    this.emitSnapshot();
  }
  hibernateInactive() {
    const visible = new Set(this.getVisibleIds());
    for (const acct of this.store.getAccounts()) {
      if (!visible.has(acct.id) && !acct.pinned && this.accountTabs.has(acct.id)) {
        this.hibernateAccount(acct.id);
      }
    }
  }
  runAutoHibernate() {
    const minutes = this.store.getSettings().autoHibernateMinutes;
    if (!shouldAutoHibernate(this.keepAliveLevel(), minutes)) return;
    const cutoff = Date.now() - minutes * 6e4;
    const visible = new Set(this.getVisibleIds());
    for (const acct of this.store.getAccounts()) {
      if (visible.has(acct.id) || acct.pinned || !this.accountTabs.has(acct.id)) continue;
      const rt = this.runtime.get(acct.id);
      if (rt && rt.lastActiveAt < cutoff) {
        this.hibernateAccount(acct.id);
      }
    }
  }
  refreshMemoryMetrics() {
    if (this.mainWindow.isDestroyed() || !this.mainWindow.isVisible()) return;
    if (this.accountTabs.size === 0) return;
    const metrics = import_electron8.app.getAppMetrics();
    const pidMemoryMap = /* @__PURE__ */ new Map();
    for (const proc of metrics) {
      pidMemoryMap.set(proc.pid, Math.round(proc.memory.workingSetSize / 1024));
    }
    let changed = false;
    for (const [acctId, group] of this.accountTabs.entries()) {
      const seenPids = /* @__PURE__ */ new Set();
      let totalMB = 0;
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        const pid = tab.view.webContents.getOSProcessId();
        if (pid > 0 && !seenPids.has(pid)) {
          seenPids.add(pid);
          totalMB += pidMemoryMap.get(pid) ?? 0;
        }
      }
      const rt = this.runtime.get(acctId);
      if (rt && totalMB > 0 && Math.abs((rt.memoryMB ?? 0) - totalMB) >= 5) {
        rt.memoryMB = totalMB;
        changed = true;
      }
    }
    if (changed) {
      this.emitSnapshot();
    }
  }
  checkCooldowns() {
    const now = Date.now();
    let updated = false;
    for (const acct of this.store.getAccounts()) {
      if (acct.cooldownUntil && acct.cooldownUntil <= now) {
        this.store.updateAccount(acct.id, { cooldownUntil: null, cooldownLabel: "" }, { touch: false });
        updated = true;
      }
    }
    if (updated) {
      this.emitSnapshot();
    }
  }
  async setAccountCooldown(accountId, minutes, label) {
    if (!minutes || minutes <= 0) {
      this.store.updateAccount(accountId, { cooldownUntil: null, cooldownLabel: "" });
    } else {
      this.store.updateAccount(accountId, {
        cooldownUntil: Date.now() + minutes * 6e4,
        cooldownLabel: label ?? `${minutes} \u5206\u949F`
      });
    }
    this.emitSnapshot();
  }
  /**
   * Destroy every live surface bound to one account's partition:
   * embedded tab views plus popout/auth-popup windows. Awaits the
   * actual destroyed/closed events (bounded) so no old page can
   * write cookies/storage back while the partition is cleared.
   * Split/active state is NOT touched here (unlike hibernate).
   */
  async destroyAccountViewsAndPopouts(id) {
    const spawning = this.tabSpawnInFlight.get(id);
    if (spawning) await spawning.catch(() => void 0);
    const waits = [];
    const group = this.accountTabs.get(id);
    this.accountTabs.delete(id);
    for (const tab of group?.tabs ?? []) {
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
      } catch {
      }
      const wc = tab.view.webContents;
      if (wc.isDestroyed()) continue;
      waits.push(new Promise((resolve) => {
        const timer = setTimeout(resolve, 3e3);
        timer.unref?.();
        wc.once("destroyed", () => {
          clearTimeout(timer);
          resolve();
        });
      }));
      try {
        wc.close({ waitForBeforeUnload: false });
      } catch {
      }
    }
    for (const [win, acctId] of [...this.popoutAccountByWindow.entries()]) {
      if (acctId !== id) continue;
      this.popoutAccountByWindow.delete(win);
      this.popoutWindows.delete(win);
      if (win.isDestroyed()) continue;
      waits.push(new Promise((resolve) => {
        const timer = setTimeout(resolve, 3e3);
        timer.unref?.();
        win.once("closed", () => {
          clearTimeout(timer);
          resolve();
        });
      }));
      try {
        win.destroy();
      } catch {
      }
    }
    await Promise.all(waits);
  }
  /**
   * 修复此账号（清缓存分区）: destroy the account's old views/
   * popouts first, then clear its FULL partition (all storage
   * types incl. cookies/localStorage/IndexedDB/service workers/
   * Cache Storage, HTTP cache, code caches, auth cache). Only this
   * account is logged out. Split/active are preserved exactly; a
   * visible account reopens fresh at its home URL, a background
   * account stays sleeping.
   */
  async clearAccountSession(id) {
    const account = this.store.getAccount(id);
    if (!account) return;
    const splitBefore = { ...this.store.getSplit() };
    const activeBefore = this.store.getAll().activeAccountId;
    const wasVisible = this.getVisibleIds().includes(id);
    this.quotaPendingForce.delete(id);
    const quotaTimer = this.quotaRetryTimers.get(id);
    if (quotaTimer) {
      clearTimeout(quotaTimer);
      this.quotaRetryTimers.delete(id);
    }
    this.clearProfileSyncTimers(id);
    const sessionTimer = this.sessionCheckTimers.get(id);
    if (sessionTimer) {
      clearTimeout(sessionTimer);
      this.sessionCheckTimers.delete(id);
    }
    this.applyingSessions.delete(id);
    await this.destroyAccountViewsAndPopouts(id);
    const ses = import_electron8.session.fromPartition(this.getPartition(id));
    await ses.clearStorageData().catch(() => void 0);
    await ses.clearCache().catch(() => void 0);
    await ses.clearCodeCaches({}).catch(() => void 0);
    await ses.clearAuthCache().catch(() => void 0);
    await ses.cookies.flushStore().catch(() => void 0);
    this.lastCacheClearAt.set(id, Date.now());
    this.lastQuota409RepairAt.delete(id);
    this.store.setSessionMeta(id, null);
    if (account.sessionLastSyncedAt) {
      this.store.updateAccount(id, { sessionLastSyncedAt: void 0 });
    }
    const rt = this.runtime.get(id);
    if (rt) {
      rt.status = "sleeping";
      rt.currentUrl = account.url;
      rt.pageTitle = account.name;
      rt.canGoBack = false;
      rt.canGoForward = false;
      rt.tabs = [];
      rt.activeTabId = null;
      rt.memoryMB = void 0;
      rt.errorMessage = void 0;
      rt.authExpired = false;
      rt.needsLogin = true;
      rt.profileSyncState = "not_logged_in";
      rt.profileSyncing = false;
      rt.quotaLabel = void 0;
      rt.quotaCheckedAt = void 0;
      rt.quotaDiag = {
        at: Date.now(),
        reason: "not_logged_in",
        payloadCount: 0,
        lineCount: 0,
        endpointsTried: []
      };
    }
    this.lastQuotaAt.delete(id);
    this.lastQuotaAttemptAt.delete(id);
    this.store.updateAccount(id, {
      quotaLabel: void 0,
      quotaCheckedAt: void 0,
      quotaUnknownReason: "not_logged_in"
    }, { touch: false });
    this.profileSyncAttempts.delete(id);
    this.lastNotLoggedInAt.set(id, Date.now());
    this.lastProfileSyncAt.delete(id);
    if (account.avatarUrl && !account.customAvatar) {
      this.store.updateAccount(id, {
        avatarUrl: void 0,
        accentHexLight: void 0,
        accentHexDark: void 0,
        profileAvatarConfidence: void 0
      });
    }
    if (!account.customName && account.profileNameConfidence != null) {
      this.store.updateAccount(
        id,
        { profileNameConfidence: void 0 },
        { touch: false }
      );
    }
    this.store.updateAccount(id, { profileSyncedAt: void 0 }, { touch: false });
    const savedSession = this.store.getSession();
    if (savedSession.tabs[id] || !wasVisible) {
      const tabs = { ...savedSession.tabs };
      delete tabs[id];
      this.store.setSession({
        ...savedSession,
        tabs,
        openAccountIds: wasVisible ? savedSession.openAccountIds : savedSession.openAccountIds.filter((x) => x !== id)
      });
    }
    if (JSON.stringify(this.store.getSplit()) !== JSON.stringify(splitBefore)) {
      this.store.updateSplit(splitBefore);
    }
    if (this.store.getAll().activeAccountId !== activeBefore) {
      this.store.setActiveAccountId(activeBefore);
    }
    this.syncLayout();
    this.emitSnapshot();
    if (wasVisible) {
      const fresh = this.store.getAccount(id) ?? account;
      await this.ensureAccountHasTab(
        fresh,
        normalizeUrl(fresh.url)
      ).catch(() => void 0);
      this.syncLayout();
      this.wakeVisible(true);
      this.emitSnapshot();
    }
  }
  // ------------------------------------------------ login-state sync
  // NAS sync: opt-in per account (Account.syncLoginState) + master
  // gate (settings.syncLoginStateEnabled). Explicit encrypted
  // export/import bypasses both (all accounts, force restore).
  // Sessions ride the encrypted sync envelope; cookie values are
  // never written to plain config/logs.
  sessionSyncEnabled(account) {
    return Boolean(account.syncLoginState) && this.store.getSettings().syncLoginStateEnabled !== false;
  }
  allowedCookieDomains(account) {
    const platform = accountPlatform(account);
    const def = PLATFORM_REGISTRY.find((p) => p.id === platform);
    return platformCookieDomains(platform, def?.cookieDomain ?? "", account.url);
  }
  /** Platform-domain cookies of one account partition (full attrs). */
  async readAccountCookies(account) {
    const ses = import_electron8.session.fromPartition(this.getPartition(account.id));
    const allowed = this.allowedCookieDomains(account);
    const nowSec = Math.floor(Date.now() / 1e3);
    const all = await ses.cookies.get({}).catch(() => []);
    return all.filter((c) => c.name && c.domain && cookieDomainAllowed(c.domain, allowed)).filter((c) => !c.expirationDate || c.expirationDate > nowSec).slice(0, SYNC_SESSION_LIMITS.cookiesPerSession).map((c) => ({
      name: c.name,
      value: c.value,
      domain: (c.domain ?? "").toLowerCase(),
      path: c.path || "/",
      ...c.expirationDate ? { expires: Math.floor(c.expirationDate) } : {},
      secure: Boolean(c.secure),
      httpOnly: Boolean(c.httpOnly),
      ...c.sameSite ? { sameSite: c.sameSite } : {}
    }));
  }
  sessionHash(cookies) {
    return import_node_crypto8.default.createHash("sha256").update(canonicalSessionCookies(cookies)).digest("hex");
  }
  /** Cookie change -> bump session updatedAt + dirty flag if content
   *  really changed (drives auto-sync upload of the fresh login). */
  async refreshSessionMeta(accountId) {
    const account = this.store.getAccount(accountId);
    if (!account || !this.sessionSyncEnabled(account)) return;
    const cookies = await this.readAccountCookies(account);
    if (cookies.length === 0) return;
    const hash = this.sessionHash(cookies);
    const meta = this.store.getSessionMeta(accountId);
    if (meta?.hash === hash) return;
    this.store.setSessionMeta(accountId, { updatedAt: Date.now(), hash });
    this.store.touchData();
  }
  /** localStorage dump from the live tab when it sits on a platform
   *  origin (best effort; sleeping accounts sync cookies only). */
  async readAccountLocalStorage(account) {
    const tab = this.getActiveTab(account.id);
    if (!tab || tab.view.webContents.isDestroyed()) return [];
    let origin;
    try {
      const u = new URL(tab.view.webContents.getURL());
      if (!cookieDomainAllowed(u.hostname, this.allowedCookieDomains(account))) {
        return [];
      }
      origin = u.origin;
    } catch {
      return [];
    }
    try {
      const items = await tab.view.webContents.executeJavaScript(
        `(() => { const out = {}; let total = 0;
           try { for (let i = 0; i < localStorage.length; i++) {
             const k = localStorage.key(i); if (!k) continue;
             const v = localStorage.getItem(k) || '';
             if (v.length > 65536) continue;
             total += k.length + v.length;
             if (total > 262144) break;
             out[k] = v;
           } } catch {}
           return out; })()`,
        true
      );
      return items && Object.keys(items).length > 0 ? [{ origin, items }] : [];
    } catch {
      return [];
    }
  }
  /**
   * Collect sessions. NAS sync (force=false): master gate +
   * per-account opt-in. Explicit encrypted export (force=true, via
   * collectExportSessions): EVERY account, gates bypassed — the
   * user asked for a full login-state backup. Cookie domain
   * filtering (readAccountCookies) always applies. updatedAt only
   * advances when cookie content changed, so re-uploading never
   * makes a stale session look fresh on other devices.
   */
  async collectSyncedSessions() {
    return this.collectSessions(false);
  }
  /** All accounts' sessions for explicit encrypted export. */
  async collectExportSessions() {
    return this.collectSessions(true);
  }
  async collectSessions(force) {
    const masterEnabled = this.store.getSettings().syncLoginStateEnabled !== false;
    const sessions = [];
    for (const account of this.store.getAccounts()) {
      if (!shouldCollectSyncSession({
        force,
        masterEnabled,
        optedIn: Boolean(account.syncLoginState)
      })) continue;
      const cookies = await this.readAccountCookies(account);
      if (cookies.length === 0) continue;
      const hash = this.sessionHash(cookies);
      const meta = this.store.getSessionMeta(account.id);
      const updatedAt = meta?.hash === hash && meta.updatedAt > 0 ? meta.updatedAt : Date.now();
      if (meta?.hash !== hash) {
        this.store.setSessionMeta(account.id, { updatedAt, hash });
      }
      const localStorage = await this.readAccountLocalStorage(account);
      sessions.push({
        accountId: account.id,
        platform: accountPlatform(account),
        updatedAt,
        cookies,
        ...localStorage.length > 0 ? { localStorage } : {}
      });
    }
    return sessions;
  }
  /** After a successful upload, stamp per-account last-synced time. */
  markSessionsSynced(accountIds) {
    const now = Date.now();
    for (const id of accountIds) {
      if (this.store.getAccount(id)) {
        this.store.updateAccount(id, { sessionLastSyncedAt: now });
      }
    }
  }
  /**
   * Apply remote sessions. NAS sync (force=false): opt-in + master
   * gate + newer-wins, so a fresher local login is never
   * overwritten by an older remote session. Explicit import
   * (force=true, via applyImportedSessions): gates and newer-wins
   * are bypassed so the backup restores login cross-device.
   * Platform-domain + expiry filtering always applies. Applied
   * accounts reload if live.
   */
  async applySyncedSessions(sessions) {
    return this.applySessions(sessions, false);
  }
  /** Force-apply imported sessions (explicit backup import). */
  async applyImportedSessions(sessions) {
    return this.applySessions(sessions, true);
  }
  async applySessions(sessions, force) {
    const applied = [];
    const appliedIds = [];
    let skipped = 0;
    let cookieCount = 0;
    const masterEnabled = this.store.getSettings().syncLoginStateEnabled !== false;
    for (const syncSession of sessions) {
      const account = this.store.getAccount(syncSession.accountId);
      if (!account) {
        skipped += 1;
        continue;
      }
      const meta = this.store.getSessionMeta(account.id);
      if (!shouldApplySyncSession({
        force,
        masterEnabled,
        optedIn: Boolean(account.syncLoginState),
        localUpdatedAt: meta?.updatedAt ?? 0,
        remoteUpdatedAt: syncSession.updatedAt
      })) {
        skipped += 1;
        continue;
      }
      const allowed = this.allowedCookieDomains(account);
      const ses = import_electron8.session.fromPartition(this.getPartition(account.id));
      const nowSec = Math.floor(Date.now() / 1e3);
      let count = 0;
      this.applyingSessions.add(account.id);
      try {
        for (const cookie of syncSession.cookies) {
          if (!cookieDomainAllowed(cookie.domain, allowed)) continue;
          if (cookie.expires && cookie.expires <= nowSec) continue;
          try {
            const host = cookie.domain.replace(/^\./, "");
            await ses.cookies.set({
              url: `https://${host}${cookie.path || "/"}`,
              name: cookie.name,
              value: cookie.value,
              // Leading dot = domain cookie; otherwise host-only.
              ...cookie.domain.startsWith(".") ? { domain: cookie.domain } : {},
              path: cookie.path || "/",
              secure: cookie.secure,
              httpOnly: cookie.httpOnly,
              ...cookie.sameSite ? { sameSite: cookie.sameSite } : {},
              expirationDate: cookie.expires ?? nowSec + 180 * 24 * 3600
            });
            count += 1;
          } catch {
          }
        }
        if (count > 0) {
          const written = await this.readAccountCookies(account);
          this.store.setSessionMeta(account.id, {
            updatedAt: syncSession.updatedAt,
            hash: this.sessionHash(written)
          });
          this.store.updateAccount(account.id, {
            sessionLastSyncedAt: Date.now()
          }, { touch: false });
          await this.applySyncedLocalStorage(account, syncSession);
          const tab = this.getActiveTab(account.id);
          if (tab && !tab.view.webContents.isDestroyed()) {
            tab.hadAuthenticatedPage = false;
            void tab.view.webContents.loadURL(normalizeUrl(account.url)).catch(() => {
            });
          }
          const rt = this.runtime.get(account.id);
          if (rt) {
            rt.needsLogin = false;
            rt.authExpired = false;
          }
          applied.push(account.note?.trim() || account.name);
          appliedIds.push(account.id);
          cookieCount += count;
        } else {
          skipped += 1;
        }
      } finally {
        setTimeout(() => this.applyingSessions.delete(account.id), 2e3);
      }
    }
    if (applied.length > 0) {
      this.emitSnapshot();
      for (const id of appliedIds) {
        this.triggerQuotaRefresh(id);
        this.scheduleProfileCheck(id, 1500);
      }
    }
    return { applied, skipped, cookies: cookieCount };
  }
  /** localStorage import only into a live tab on the same origin. */
  async applySyncedLocalStorage(account, syncSession) {
    if (!syncSession.localStorage?.length) return;
    const tab = this.getActiveTab(account.id);
    if (!tab || tab.view.webContents.isDestroyed()) return;
    let currentOrigin = "";
    try {
      currentOrigin = new URL(tab.view.webContents.getURL()).origin;
    } catch {
      return;
    }
    const entry = syncSession.localStorage.find((l) => l.origin === currentOrigin);
    if (!entry) return;
    try {
      await tab.view.webContents.executeJavaScript(
        `(() => { const items = ${JSON.stringify(entry.items)};
           try { for (const [k, v] of Object.entries(items)) {
             try { localStorage.setItem(k, v); } catch {}
           } } catch {} })()`,
        true
      );
    } catch {
    }
  }
  /**
   * Import pasted cookies (Cookie header / Netscape cookies.txt / JSON
   * array) into ONLY this account's isolated partition, filtered to the
   * platform's domains. Cookie values are never persisted to config,
   * logged, or exported.
   */
  async importAccountCookies(accountId, cookieText) {
    const account = this.store.getAccount(accountId);
    if (!account) return { ok: false, error: "\u8D26\u53F7\u4E0D\u5B58\u5728" };
    const platform = accountPlatform(account);
    const def = PLATFORM_REGISTRY.find((p) => p.id === platform);
    try {
      new URL(account.url);
    } catch {
      return { ok: false, error: "\u8D26\u53F7\u7F51\u5740\u65E0\u6548\uFF0C\u65E0\u6CD5\u786E\u5B9A Cookie \u57DF\u540D" };
    }
    const allowed = platformCookieDomains(platform, def?.cookieDomain ?? "", account.url);
    let fallbackHost = "";
    try {
      fallbackHost = new URL(account.url).hostname;
    } catch {
    }
    const { cookies, skipped } = parseCookies(cookieText, allowed, fallbackHost);
    if (cookies.length === 0) {
      return {
        ok: false,
        skipped,
        error: skipped > 0 ? `\u89E3\u6790\u5230\u7684 ${skipped} \u6761 Cookie \u57DF\u540D\u4E0D\u5C5E\u4E8E\u8BE5\u5E73\u53F0\uFF0C\u5DF2\u5168\u90E8\u8DF3\u8FC7` : "\u672A\u89E3\u6790\u5230 Cookie\uFF0C\u8BF7\u7C98\u8D34 Cookie \u8BF7\u6C42\u5934\u3001cookies.txt \u6216 JSON \u6570\u7EC4"
      };
    }
    const count = await this.applyImportedCookies(accountId, cookies);
    if (count === 0) return { ok: false, skipped, error: "Cookie \u5199\u5165\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u683C\u5F0F" };
    return { ok: true, count, skipped };
  }
  /**
   * Write already-parsed, domain-filtered cookies into ONLY this
   * account's isolated partition (叠号 .maam import). Values are never
   * persisted to config, logged, or exported. Reloads a live tab so
   * the imported login state takes effect immediately.
   */
  async applyImportedCookies(accountId, cookies) {
    const account = this.store.getAccount(accountId);
    if (!account || cookies.length === 0) return 0;
    const ses = import_electron8.session.fromPartition(this.getPartition(accountId));
    let count = 0;
    for (const cookie of cookies) {
      try {
        const host = cookie.domain.replace(/^\./, "");
        const isDomainCookie = cookie.hostOnly === false || cookie.domain.startsWith(".");
        await ses.cookies.set({
          url: `${cookie.secure || account.url.startsWith("https:") ? "https" : "http"}://${host}${cookie.path || "/"}`,
          name: cookie.name,
          value: cookie.value,
          ...isDomainCookie ? { domain: cookie.domain.startsWith(".") ? cookie.domain : `.${host}` } : {},
          path: cookie.path || "/",
          secure: cookie.secure || cookie.sameSite === "no_restriction",
          httpOnly: cookie.httpOnly,
          ...cookie.sameSite ? { sameSite: cookie.sameSite } : {},
          ...cookie.session ? {} : {
            expirationDate: cookie.expirationDate ?? Math.floor(Date.now() / 1e3) + 180 * 24 * 3600
          }
        });
        count += 1;
      } catch {
      }
    }
    if (count > 0) {
      const tab = this.getActiveTab(accountId);
      if (tab && !tab.view.webContents.isDestroyed()) {
        void tab.view.webContents.loadURL(normalizeUrl(account.url)).catch(() => {
        });
      }
      const rt = this.runtime.get(accountId);
      if (rt) {
        rt.needsLogin = false;
        rt.authExpired = false;
      }
      this.triggerQuotaRefresh(accountId);
      this.scheduleProfileCheck(accountId, 1500);
    }
    return count;
  }
  /**
   * Manual health check: probe each live view's login state (URL+DOM),
   * updating profile-sync state. Logged-in accounts also get a sync
   * attempt; not-logged-in accounts fetch nothing. Sleeping accounts
   * are not guessed.
   */
  async checkAllLoginStatus() {
    let checked = 0;
    let needsLogin = 0;
    let sleeping = 0;
    const jobs = [];
    for (const acct of this.store.getAccounts()) {
      const tab = this.getActiveTab(acct.id);
      if (!tab || tab.view.webContents.isDestroyed()) {
        sleeping += 1;
        continue;
      }
      checked += 1;
      jobs.push(
        (async () => {
          const probe = await probeLoginState(
            tab.view.webContents,
            accountPlatform(acct)
          );
          if (probe.verdict === "not_logged_in") {
            needsLogin += 1;
            this.applyNotLoggedIn(acct.id, tab);
          } else if (probe.verdict === "logged_in") {
            void this.checkLoginAndSync(acct.id, false);
          }
        })()
      );
    }
    await Promise.all(jobs);
    this.emitSnapshot();
    return { checked, needsLogin, sleeping };
  }
  /** Quota alert: notify once per transition into low/exhausted
   *  (label changed), respecting mute + lock like reply notices. */
  maybeQuotaAlert(account, label) {
    const level = quotaAlertLevel(label);
    if (!level) return;
    if (quotaAlertLevel(account.quotaLabel) === level) return;
    if (this.getWindowFlags().isLocked) return;
    if (this.store.getSettings().muteNotifications || account.muted) return;
    if (!import_electron8.Notification.isSupported()) return;
    const name = account.note?.trim() || account.name;
    const n = new import_electron8.Notification({
      title: level === "exhausted" ? `${name} \u989D\u5EA6\u5DF2\u7528\u5C3D` : `${name} \u989D\u5EA6\u504F\u4F4E`,
      body: label,
      silent: false
    });
    n.on("click", () => {
      if (this.mainWindow.isDestroyed()) return;
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      void this.activateAccount(account.id);
    });
    n.show();
  }
  /** Login repair: wake the account and land on its platform login
   *  page (email/phone path; Hark/Google-blocked callers route to
   *  Cookie import in the renderer instead). */
  async repairLogin(accountId) {
    const account = this.store.getAccount(accountId);
    if (!account) return { ok: false, error: "\u8D26\u53F7\u4E0D\u5B58\u5728" };
    await this.activateAccount(accountId);
    const loginUrl = platformLoginUrl(accountPlatform(account), account.url);
    this.navigate(loginUrl, accountId);
    return { ok: true };
  }
  addNote(draft) {
    const note = this.store.addNote(draft);
    this.emitSnapshot();
    return note;
  }
  updateNote(id, patch) {
    this.store.updateNote(id, patch);
    this.emitSnapshot();
  }
  deleteNote(id) {
    this.store.deleteNote(id);
    this.emitSnapshot();
  }
  /** Async recursive size: the old sync walk of the whole userData
   *  tree (every account partition's cache, thousands of files) ran
   *  on the main thread at startup and froze the window for seconds. */
  async dirSizeBytes(dir) {
    let total = 0;
    const stack = [dir];
    while (stack.length > 0) {
      const batch = stack.splice(0, 16);
      const listings = await Promise.all(batch.map(async (d) => {
        try {
          return await import_node_fs5.default.promises.readdir(d, { withFileTypes: true });
        } catch {
          return [];
        }
      }));
      const files = [];
      listings.forEach((entries, i) => {
        for (const entry of entries) {
          const full = import_node_path5.default.join(batch[i], entry.name);
          if (entry.isDirectory()) stack.push(full);
          else if (entry.isFile()) files.push(full);
        }
      });
      for (let i = 0; i < files.length; i += 64) {
        const sizes = await Promise.all(files.slice(i, i + 64).map(async (f) => {
          try {
            return (await import_node_fs5.default.promises.stat(f)).size;
          } catch {
            return 0;
          }
        }));
        total += sizes.reduce((a, b) => a + b, 0);
      }
    }
    return total;
  }
  async cacheBytesOnly() {
    let cacheBytes = 0;
    try {
      cacheBytes += await import_electron8.session.defaultSession.getCacheSize();
    } catch {
    }
    for (const acct of this.store.getAccounts()) {
      try {
        cacheBytes += await import_electron8.session.fromPartition(this.getPartition(acct.id)).getCacheSize();
      } catch {
      }
    }
    return cacheBytes;
  }
  async getStorageUsage() {
    const [totalBytes, cacheBytes] = await Promise.all([
      this.dirSizeBytes(import_electron8.app.getPath("userData")),
      this.cacheBytesOnly()
    ]);
    return { totalBytes, cacheBytes };
  }
  /** Startup hygiene: per-account partitions duplicate each AI site's
   * JS/HTTP cache; auto-clear HTTP caches (login kept) past 500MB. */
  async autoCleanCacheIfHuge() {
    try {
      const cacheBytes = await this.cacheBytesOnly();
      const cap = this.minimalCacheEnabled() ? 100 * 1024 * 1024 : 500 * 1024 * 1024;
      if (cacheBytes > cap) await this.clearAllCaches();
    } catch {
    }
  }
  /** Clear HTTP caches only; cookies / login state are kept. */
  async clearAllCaches() {
    try {
      const before = await this.cacheBytesOnly();
      await import_electron8.session.defaultSession.clearCache();
      for (const acct of this.store.getAccounts()) {
        await this.clearSessionCache(acct.id);
      }
      const after = await this.cacheBytesOnly();
      return { ok: true, freedBytes: Math.max(0, before - after) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u6E05\u7406\u7F13\u5B58\u5931\u8D25" };
    }
  }
  async createAccount(draft) {
    const extracted = draft.avatarUrl ? extractAccentFromDataUrl(draft.avatarUrl) : null;
    const account = this.store.createAccount({
      ...draft,
      url: normalizeUrl(draft.url),
      ...extracted ? { accentHexLight: extracted.lightHex, accentHexDark: extracted.darkHex } : {}
    });
    this.runtime.set(account.id, this.createDefaultRuntime(account));
    await this.activateAccount(account.id);
    return account;
  }
  async updateAccount(id, patch) {
    const prev = this.store.getAccount(id);
    const nextPatch = patch.url ? { ...patch, url: normalizeUrl(patch.url) } : { ...patch };
    delete nextPatch.profileAvatarConfidence;
    delete nextPatch.profileNameConfidence;
    if ("avatarUrl" in patch || "customAvatar" in patch) {
      const nextAvatar = "avatarUrl" in patch ? patch.avatarUrl : prev?.avatarUrl;
      const nextCustom = "customAvatar" in patch ? patch.customAvatar : prev?.customAvatar;
      nextPatch.profileAvatarConfidence = nextAvatar && nextCustom ? 100 : nextAvatar ? prev?.profileAvatarConfidence : void 0;
    }
    if ("name" in patch || "customName" in patch) {
      const nextCustom = "customName" in patch ? patch.customName : prev?.customName;
      const renamed = "name" in patch && patch.name !== prev?.name;
      nextPatch.profileNameConfidence = nextCustom && renamed ? 100 : nextCustom ? prev?.profileNameConfidence : void 0;
    }
    if (patch.avatarUrl && patch.avatarUrl !== prev?.avatarUrl) {
      const extracted = extractAccentFromDataUrl(patch.avatarUrl);
      if (extracted) {
        nextPatch.accentHexLight = extracted.lightHex;
        nextPatch.accentHexDark = extracted.darkHex;
      }
    } else if (patch.avatarUrl === void 0 && "avatarUrl" in patch) {
      nextPatch.accentHexLight = void 0;
      nextPatch.accentHexDark = void 0;
    }
    const updated = this.store.updateAccount(id, nextPatch);
    if (!updated || !prev) return;
    const group = this.accountTabs.get(id);
    if (group) {
      if (prev.proxyUrl !== updated.proxyUrl) {
        await this.applyProxyForAccount(updated).catch(() => void 0);
        this.triggerQuotaRefresh(id);
      }
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        if (prev.muted !== updated.muted) {
          tab.view.webContents.setAudioMuted(updated.muted);
        }
        if (prev.zoomFactor !== updated.zoomFactor) {
          tab.view.webContents.setZoomFactor(updated.zoomFactor || 1);
        }
      }
      if (prev.url !== updated.url) {
        const active = this.getActiveTab(id);
        if (active && !active.view.webContents.isDestroyed()) {
          void active.view.webContents.loadURL(updated.url).catch(() => {
          });
        }
      }
    }
    this.emitSnapshot();
    if (prev.url !== updated.url || prev.platform !== updated.platform) {
      this.triggerQuotaRefresh(id);
    }
    if ((prev.timezone ?? "") !== (updated.timezone ?? "") && this.accountTabs.has(id)) {
      const wasVisible = this.isAccountVisible(id);
      this.hibernateAccount(id);
      if (wasVisible) void this.activateAccount(id);
    }
  }
  async deleteAccount(id) {
    for (const [win, acctId] of [...this.popoutAccountByWindow.entries()]) {
      if (acctId === id && !win.isDestroyed()) win.close();
    }
    this.hibernateAccount(id);
    this.runtime.delete(id);
    this.lastQuotaAt.delete(id);
    this.lastQuotaAttemptAt.delete(id);
    this.quotaPendingForce.delete(id);
    const quotaTimer = this.quotaRetryTimers.get(id);
    if (quotaTimer) {
      clearTimeout(quotaTimer);
      this.quotaRetryTimers.delete(id);
    }
    this.store.deleteAccount(id);
    try {
      const ses = import_electron8.session.fromPartition(this.getPartition(id));
      await ses.clearStorageData();
      await ses.clearCache();
    } catch {
    }
    this.registeredSessions.delete(this.getPartition(id));
    const nextActive = this.store.getAll().activeAccountId;
    if (nextActive) {
      void this.activateAccount(nextActive);
    } else {
      this.syncLayout();
      this.emitSnapshot();
    }
  }
  reorderAccounts(orderedIds) {
    this.store.reorderAccounts(orderedIds);
    this.emitSnapshot();
  }
  resolveTargetView(accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const activeTab = this.getActiveTab(targetId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;
    return { id: targetId, view: activeTab.view };
  }
  goBack(accountId) {
    const target = this.resolveTargetView(accountId);
    if (target && target.view.webContents.navigationHistory.canGoBack()) {
      target.view.webContents.navigationHistory.goBack();
    }
  }
  goForward(accountId) {
    const target = this.resolveTargetView(accountId);
    if (target && target.view.webContents.navigationHistory.canGoForward()) {
      target.view.webContents.navigationHistory.goForward();
    }
  }
  reload(accountId, ignoreCache = false) {
    const target = this.resolveTargetView(accountId);
    if (!target) {
      const targetId = accountId ?? this.getFocusedAccountId();
      if (targetId) void this.activateAccount(targetId);
      return;
    }
    if (ignoreCache) {
      target.view.webContents.reloadIgnoringCache();
    } else {
      target.view.webContents.reload();
    }
  }
  navigate(url, accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const normalized = normalizeUrl(url);
    const activeTab = this.getActiveTab(targetId);
    if (activeTab && !activeTab.view.webContents.isDestroyed()) {
      void activeTab.view.webContents.loadURL(normalized).catch(() => {
      });
    } else {
      void this.activateAccount(targetId).then(() => {
        const tab = this.getActiveTab(targetId);
        if (tab && !tab.view.webContents.isDestroyed()) {
          void tab.view.webContents.loadURL(normalized).catch(() => {
          });
        }
      });
    }
  }
  setZoom(mode, accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;
    const current = account.zoomFactor || 1;
    const next = mode === "reset" ? 1 : mode === "in" ? Math.min(2, Math.round((current + 0.1) * 10) / 10) : Math.max(0.5, Math.round((current - 0.1) * 10) / 10);
    this.store.updateAccount(targetId, { zoomFactor: next }, { touch: false });
    const group = this.accountTabs.get(targetId);
    if (group) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.setZoomFactor(next);
        }
      }
    }
    this.emitSnapshot();
  }
  toggleMute(accountId) {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;
    const nextMuted = !account.muted;
    this.store.updateAccount(targetId, { muted: nextMuted }, { touch: false });
    const group = this.accountTabs.get(targetId);
    if (group) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.setAudioMuted(nextMuted);
        }
      }
    }
    this.emitSnapshot();
  }
  openDevTools(accountId) {
    const target = this.resolveTargetView(accountId);
    if (target) {
      target.view.webContents.openDevTools({ mode: "detach" });
    }
  }
  findInPage(text, options) {
    const target = this.resolveTargetView();
    if (!target) return;
    if (!text) {
      target.view.webContents.stopFindInPage("clearSelection");
      return;
    }
    target.view.webContents.findInPage(text, {
      forward: options?.forward ?? true,
      findNext: options?.findNext ?? false
    });
  }
  stopFindInPage() {
    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.stopFindInPage("clearSelection");
        }
      }
    }
  }
  async applyGlobalSettings(prevSettings, nextSettings) {
    if (prevSettings.theme !== nextSettings.theme) {
      this.applyNativeThemeSource();
      this.applyThemeToAllViews();
    }
    if (prevSettings.globalProxyUrl !== nextSettings.globalProxyUrl) {
      for (const acct of this.store.getAccounts()) {
        if (!acct.proxyUrl.trim()) {
          if (this.accountTabs.has(acct.id)) {
            await this.applyProxyForAccount(acct).catch(() => void 0);
          }
          this.lastQuotaAt.delete(acct.id);
          this.lastQuotaAttemptAt.delete(acct.id);
        }
      }
      void this.refreshAllNativeQuota();
    }
    if (prevSettings.autoApprove === true !== (nextSettings.autoApprove === true)) {
      const script = autoApproveSetScript(
        nextSettings.autoApprove === true
      );
      for (const group of this.accountTabs.values()) {
        for (const tab of group.tabs) {
          const wc = tab.view.webContents;
          if (!wc.isDestroyed()) {
            void wc.executeJavaScript(script).catch(() => void 0);
          }
        }
      }
      for (const win of this.popoutWindows) {
        if (!win.isDestroyed()) {
          void win.webContents.executeJavaScript(script).catch(() => void 0);
        }
      }
    }
    this.enforceKeepalivePolicy();
    this.applyKeepAlivePolicy();
    this.emitSnapshot();
  }
  getSnapshot() {
    const all = this.store.getAll();
    const runtimeObj = {};
    for (const acct of all.accounts) {
      runtimeObj[acct.id] = this.getOrInitRuntime(acct);
    }
    const resolvedTheme = this.resolvedTheme();
    const flags = this.getWindowFlags();
    const { webdavPasswordEnc, syncPasswordEnc, nasTokenEnc, pinHash, ...restSettings } = all.settings;
    return {
      accounts: all.accounts,
      runtime: runtimeObj,
      settings: {
        ...restSettings,
        webdavPassword: "",
        webdavPasswordEnc: "",
        syncPasswordEnc: "",
        nasTokenEnc: "",
        hasWebdavPassword: Boolean(webdavPasswordEnc || all.settings.webdavPassword),
        hasSyncPassword: Boolean(syncPasswordEnc),
        hasNasToken: Boolean(nasTokenEnc),
        // Renderer only needs to know a PIN exists, never its hash
        // (a 4-digit PIN hash is trivially brute-forced offline).
        pinHash: pinHash ? "set" : ""
      },
      extensions: all.extensions ?? [],
      notes: all.notes ?? [],
      prompts: all.prompts ?? [],
      activeAccountId: all.activeAccountId,
      split: all.split,
      resolvedTheme,
      isMaximized: !this.mainWindow.isDestroyed() && this.mainWindow.isMaximized(),
      isAlwaysOnTop: flags.isAlwaysOnTop,
      isLocked: flags.isLocked,
      micaActive: flags.micaActive,
      isMiniMode: flags.isMiniMode,
      appVersion: import_electron8.app.getVersion()
    };
  }
  emitSnapshot() {
    this.schedulePersistSession();
    if (this.snapshotTimer) return;
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = null;
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send("app:snapshot", this.getSnapshot());
      }
      this.onStateChanged?.();
    }, 40);
  }
  enforceKeepalivePolicy() {
    const settings = this.store.getSettings();
    if (settings.onlyKeepCurrentAlive) {
      const visible2 = new Set(this.getVisibleIds());
      for (const acct of this.store.getAccounts()) {
        if (!visible2.has(acct.id) && !acct.pinned && this.accountTabs.has(acct.id)) {
          this.hibernateAccount(acct.id);
        }
      }
      return;
    }
    const cap = Math.min(12, Math.max(1, settings.maxActiveAccounts ?? 6));
    if (this.accountTabs.size <= cap) return;
    const visible = new Set(this.getVisibleIds());
    const candidates = this.store.getAccounts().filter((a) => this.accountTabs.has(a.id) && !visible.has(a.id) && !a.pinned).sort((a, b) => (this.runtime.get(a.id)?.lastActiveAt ?? 0) - (this.runtime.get(b.id)?.lastActiveAt ?? 0));
    for (const acct of candidates) {
      if (this.accountTabs.size <= cap) break;
      this.hibernateAccount(acct.id);
    }
  }
  enforceLiveCap(exceptId) {
    const settings = this.store.getSettings();
    const visibleCount = Math.max(1, this.getVisibleIds().length);
    const MAX_LIVE_ACCOUNTS = settings.onlyKeepCurrentAlive ? visibleCount : Math.min(12, Math.max(1, settings.maxActiveAccounts ?? 6));
    const MAX_LIVE_TABS = Math.min(12, Math.max(6, MAX_LIVE_ACCOUNTS * 2));
    const liveTabs = () => [...this.accountTabs.values()].reduce((n, g) => n + g.tabs.length, 0);
    if (this.accountTabs.size < MAX_LIVE_ACCOUNTS && liveTabs() < MAX_LIVE_TABS) return;
    const visible = new Set(this.getVisibleIds());
    const candidates = this.store.getAccounts().filter((a) => a.id !== exceptId && !visible.has(a.id) && !a.pinned && this.accountTabs.has(a.id)).sort((a, b) => (this.runtime.get(a.id)?.lastActiveAt ?? 0) - (this.runtime.get(b.id)?.lastActiveAt ?? 0));
    for (const acct of candidates) {
      if (this.accountTabs.size < MAX_LIVE_ACCOUNTS && liveTabs() < MAX_LIVE_TABS) break;
      this.hibernateAccount(acct.id);
    }
  }
  dispose() {
    this.flushSession();
    if (this.sessionTimer) clearTimeout(this.sessionTimer);
    this.sessionTimer = null;
    if (this.hibernateTimer) clearInterval(this.hibernateTimer);
    if (this.metricsTimer) clearInterval(this.metricsTimer);
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    if (this.profilePollTimer) clearInterval(this.profilePollTimer);
    if (this.quotaAllTimer) clearInterval(this.quotaAllTimer);
    for (const t of this.quotaRetryTimers.values()) clearTimeout(t);
    this.quotaRetryTimers.clear();
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    this.hibernateTimer = null;
    this.metricsTimer = null;
    this.cooldownTimer = null;
    this.profilePollTimer = null;
    for (const t of this.prewarmTimers) clearTimeout(t);
    this.prewarmTimers = [];
    for (const id of Array.from(this.profileSyncTimers.keys())) {
      this.clearProfileSyncTimers(id);
    }
    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        try {
          if (!tab.view.webContents.isDestroyed()) {
            tab.view.webContents.close();
          }
        } catch {
        }
      }
    }
    this.accountTabs.clear();
    for (const win of this.popoutWindows) {
      try {
        if (!win.isDestroyed()) win.close();
      } catch {
      }
    }
    this.popoutWindows.clear();
  }
};

// electron/main.ts
import_electron9.app.setName("AI Pro");
process.on("unhandledRejection", (reason) => {
  console.error("[main] unhandledRejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[main] uncaughtException:", err);
});
try {
  import_electron9.app.setPath("userData", import_node_path6.default.join(import_electron9.app.getPath("appData"), "MuseDesk"));
} catch {
}
try {
  const cfgPath = import_node_path6.default.join(import_electron9.app.getPath("userData"), "musedesk-config.json");
  const cfg = JSON.parse(import_node_fs6.default.readFileSync(cfgPath, "utf-8"));
  if (cfg.settings?.minimalCache !== false) {
    import_electron9.app.commandLine.appendSwitch("disk-cache-size", String(64 * 1024 * 1024));
    import_electron9.app.commandLine.appendSwitch("media-cache-size", String(32 * 1024 * 1024));
  }
} catch {
  import_electron9.app.commandLine.appendSwitch("disk-cache-size", String(64 * 1024 * 1024));
  import_electron9.app.commandLine.appendSwitch("media-cache-size", String(32 * 1024 * 1024));
}
var mainWindow = null;
var tray = null;
var store;
var viewManager;
var updateService;
var browserBridge;
var imChannels;
var idleLockTimer = null;
var isQuitting = false;
var isLocked = false;
var unlockFailures = 0;
var unlockLockedUntil = 0;
var micaActive = false;
var isMiniMode = false;
var preMiniState = null;
var currentGlobalShortcut = "";
var powerBlockerId = null;
function applyPowerSaveBlocker() {
  const level = normalizeKeepAliveLevel(store?.getSettings().keepAliveLevel);
  const want = needsPowerSaveBlocker(level);
  try {
    if (want && (powerBlockerId === null || !import_electron9.powerSaveBlocker.isStarted(powerBlockerId))) {
      powerBlockerId = import_electron9.powerSaveBlocker.start("prevent-app-suspension");
    } else if (!want && powerBlockerId !== null) {
      if (import_electron9.powerSaveBlocker.isStarted(powerBlockerId)) {
        import_electron9.powerSaveBlocker.stop(powerBlockerId);
      }
      powerBlockerId = null;
    }
  } catch {
  }
  try {
    mainWindow?.webContents.setBackgroundThrottling(level === "off");
  } catch {
  }
}
function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
function resolveAssetPath(filename) {
  const candidates = [
    import_node_path6.default.join(import_electron9.app.getAppPath(), "assets", filename),
    import_node_path6.default.join(process.resourcesPath ?? "", "assets", filename),
    import_node_path6.default.join(__dirname, "..", "assets", filename)
  ];
  for (const candidate of candidates) {
    if (import_node_fs6.default.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}
function registerGlobalToggleShortcut(shortcut) {
  if (currentGlobalShortcut) {
    try {
      import_electron9.globalShortcut.unregister(currentGlobalShortcut);
    } catch {
    }
    currentGlobalShortcut = "";
  }
  const trimmed = shortcut.trim();
  if (!trimmed) return true;
  try {
    const ok = import_electron9.globalShortcut.register(trimmed, () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
        viewManager?.onWindowHidden();
      } else {
        showMainWindow();
      }
    });
    if (ok) {
      currentGlobalShortcut = trimmed;
    }
    return ok;
  } catch {
    return false;
  }
}
function lockMainApp() {
  if (!store?.getSettings().pinHash || isLocked) return;
  isLocked = true;
  viewManager?.setOverlayVisible(true);
  viewManager?.setPopoutsVisible(false);
  viewManager?.emitSnapshot();
  updateTray();
}
function unlockMainApp() {
  isLocked = false;
  unlockFailures = 0;
  unlockLockedUntil = 0;
  viewManager?.setOverlayVisible(false);
  viewManager?.setPopoutsVisible(true);
  viewManager?.emitSnapshot();
  updateTray();
}
function applyMicaToWindow(win, enable) {
  if (process.platform !== "win32") return false;
  try {
    if (enable) {
      win.setBackgroundColor("#00000000");
      win.setBackgroundMaterial("mica");
      return true;
    }
    win.setBackgroundMaterial("none");
    const settings = store.getSettings();
    const isDark = settings.theme === "dark" || settings.theme === "system" && import_electron9.nativeTheme.shouldUseDarkColors;
    win.setBackgroundColor(isDark ? "#111111" : "#EDEDED");
    return false;
  } catch {
    return false;
  }
}
function updateTray() {
  if (!tray || !mainWindow || mainWindow.isDestroyed()) return;
  const unread = viewManager?.totalUnread() ?? 0;
  tray.setToolTip(unread > 0 ? `AI Pro \u2014 ${unread > 99 ? "99+" : unread} \u6761\u65B0\u56DE\u590D` : "AI Pro \u2014 AI \u4E0E\u793E\u4EA4\u5E73\u53F0\u591A\u8D26\u53F7\u5DE5\u4F5C\u53F0");
  tray.setContextMenu(
    buildTrayMenu(
      mainWindow,
      store,
      viewManager,
      () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          showMainWindow();
          lockMainApp();
        }
      },
      () => {
        isQuitting = true;
        import_electron9.app.quit();
      },
      isLocked
    )
  );
}
function channelSecretCodec() {
  let available = false;
  try {
    available = import_electron9.safeStorage.isEncryptionAvailable();
  } catch {
    available = false;
  }
  if (!available) return identityCodec;
  return {
    available: true,
    encrypt: (plain) => `enc:${encryptSecret(plain) ?? ""}`,
    decrypt: (stored) => {
      if (stored.startsWith("enc:")) return decryptSecret(stored.slice(4)) || null;
      return identityCodec.decrypt(stored);
    }
  };
}
function createWindow() {
  store = new ConfigStore();
  const codec = channelSecretCodec();
  browserBridge = new BrowserBridge(
    import_electron9.app.getPath("userData"),
    codec,
    () => store.getAccounts().map((a) => ({ id: a.id, name: a.name, platform: a.platform ?? "custom" }))
  );
  imChannels = new ImChannelStore(import_electron9.app.getPath("userData"), codec);
  void browserBridge.startIfEnabled();
  migrateLegacySecret();
  const savedBounds = store.getWindowBounds();
  const settings = store.getSettings();
  import_electron9.nativeTheme.themeSource = settings.theme;
  const isDark = settings.theme === "dark" || settings.theme === "system" && import_electron9.nativeTheme.shouldUseDarkColors;
  const iconPath = resolveAssetPath("icon.png");
  const appIcon = import_node_fs6.default.existsSync(iconPath) ? import_electron9.nativeImage.createFromPath(iconPath) : void 0;
  const clampBounds = () => {
    const width = Math.max(960, Math.min(3840, savedBounds.width || 1320));
    const height = Math.max(620, Math.min(2160, savedBounds.height || 840));
    if (typeof savedBounds.x !== "number" || typeof savedBounds.y !== "number") {
      return { width, height, x: void 0, y: void 0 };
    }
    const display = import_electron9.screen.getDisplayMatching({
      x: savedBounds.x,
      y: savedBounds.y,
      width,
      height
    });
    const area = display.workArea;
    const x = Math.min(
      Math.max(savedBounds.x, area.x - width + 120),
      area.x + area.width - 120
    );
    const y = Math.min(
      Math.max(savedBounds.y, area.y),
      area.y + area.height - 80
    );
    return { width, height, x, y };
  };
  const initialBounds = clampBounds();
  mainWindow = new import_electron9.BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
    minWidth: 960,
    minHeight: 620,
    // macOS: keep native traffic lights inset into our title bar;
    // Windows/Linux keep the frameless custom chrome.
    frame: process.platform === "darwin",
    ...process.platform === "darwin" ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 16, y: 22 } } : {},
    show: false,
    icon: appIcon,
    backgroundColor: isDark ? "#111111" : "#EDEDED",
    webPreferences: {
      preload: import_node_path6.default.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  if (savedBounds.isMaximized) {
    mainWindow.maximize();
  }
  micaActive = applyMicaToWindow(mainWindow, settings.enableMica);
  isLocked = Boolean(settings.pinHash);
  viewManager = new ViewManager(
    mainWindow,
    store,
    () => ({
      isAlwaysOnTop: !mainWindow || mainWindow.isDestroyed() ? false : mainWindow.isAlwaysOnTop(),
      isLocked,
      micaActive,
      isMiniMode
    }),
    () => updateTray()
  );
  setTimeout(() => void viewManager?.autoCleanCacheIfHuge(), 25e3).unref?.();
  if (isLocked) {
    viewManager.setOverlayVisible(true);
  }
  updateService = new UpdateService(mainWindow, () => {
    isQuitting = true;
  });
  idleLockTimer = setInterval(() => {
    const cur = store.getSettings();
    if (!cur.pinHash || cur.autoLockMinutes <= 0 || isLocked) return;
    if (import_electron9.powerMonitor.getSystemIdleTime() >= cur.autoLockMinutes * 60) {
      lockMainApp();
    }
  }, 3e4);
  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || isMiniMode) return;
    const maximized = mainWindow.isMaximized();
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    store.setWindowBounds({ ...bounds, isMaximized: maximized });
  };
  mainWindow.on("resize", saveBounds);
  mainWindow.on("move", saveBounds);
  mainWindow.on("maximize", () => {
    saveBounds();
    viewManager.emitSnapshot();
  });
  mainWindow.on("unmaximize", () => {
    saveBounds();
    viewManager.emitSnapshot();
  });
  let rendererReloads = 0;
  mainWindow.webContents.on("render-process-gone", (_e, details) => {
    if (details.reason === "clean-exit" || !mainWindow || mainWindow.isDestroyed()) return;
    if (rendererReloads >= 3) return;
    rendererReloads += 1;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.reload();
    }, 500);
  });
  mainWindow.webContents.on("did-finish-load", () => {
    rendererReloads = 0;
  });
  mainWindow.on("focus", () => {
    mainWindow?.flashFrame(false);
    viewManager?.onWindowShown();
  });
  mainWindow.on("show", () => viewManager?.onWindowShown());
  mainWindow.on("restore", () => viewManager?.onWindowShown());
  mainWindow.on("close", (event) => {
    if (!isQuitting && store.getSettings().minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
      viewManager?.onWindowHidden();
    }
  });
  mainWindow.on("minimize", () => {
    if (!isQuitting && store.getSettings().minimizeButtonToTray) {
      mainWindow?.hide();
    }
    viewManager?.onWindowHidden();
  });
  mainWindow.on("hide", () => viewManager?.onWindowHidden());
  applyPowerSaveBlocker();
  let mainShown = false;
  const showMainOnce = () => {
    if (mainShown) return;
    mainShown = true;
    mainWindow?.show();
    const activeId = store.getAll().activeAccountId;
    if (activeId) {
      void viewManager.activateAccount(activeId);
    }
    const split = store.getSplit();
    if (split.enabled && split.primaryId && split.secondaryId) {
      void viewManager.setSplitEnabled(true, split.secondaryId);
    }
    if (!viewManager.restoreSession()) {
      viewManager.schedulePrewarm();
    }
    updateService.scheduleStartupCheck(settings.autoCheckUpdates);
    scheduleAutoSync();
  };
  mainWindow.once("ready-to-show", showMainOnce);
  setTimeout(showMainOnce, 5e3).unref?.();
  mainWindow.webContents.on("did-fail-load", (_e, _code, _desc, _url, isMainFrame) => {
    if (isMainFrame) showMainOnce();
  });
  if (!tray || tray.isDestroyed()) {
    const isMac = process.platform === "darwin";
    const trayFile = isMac ? "tray-icon.png" : "tray-icon-win.png";
    const trayPath = resolveAssetPath(trayFile);
    let trayImg = import_node_fs6.default.existsSync(trayPath) ? import_electron9.nativeImage.createFromPath(trayPath) : import_electron9.nativeImage.createEmpty();
    if (trayImg.isEmpty() && appIcon && !appIcon.isEmpty()) {
      const trayPt = isMac ? 22 : 16;
      trayImg = appIcon.resize({ width: trayPt, height: trayPt, quality: "best" });
    }
    if (isMac) {
      trayImg.setTemplateImage(false);
    }
    tray = new import_electron9.Tray(trayImg);
    tray.setToolTip("AI Pro \u2014 AI \u4E0E\u793E\u4EA4\u5E73\u53F0\u591A\u8D26\u53F7\u5DE5\u4F5C\u53F0");
    tray.on("click", () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible() && !mainWindow.isMinimized() && mainWindow.isFocused()) {
        mainWindow.hide();
        viewManager?.onWindowHidden();
      } else {
        showMainWindow();
      }
    });
  }
  updateTray();
  if (process.platform === "darwin") {
    const sendContext = (action) => () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send("context:action", { action });
    };
    import_electron9.Menu.setApplicationMenu(import_electron9.Menu.buildFromTemplate([
      { label: "AI Pro", submenu: [
        { role: "about", label: "\u5173\u4E8E AI Pro" },
        { label: "\u68C0\u67E5\u66F4\u65B0\u2026", click: sendContext("check-updates") },
        { type: "separator" },
        { label: "\u8BBE\u7F6E\u2026", accelerator: "Cmd+,", click: sendContext("open-settings") },
        { type: "separator" },
        { role: "hide", label: "\u9690\u85CF AI Pro" },
        { role: "hideOthers", label: "\u9690\u85CF\u5176\u4ED6" },
        { role: "unhide", label: "\u5168\u90E8\u663E\u793A" },
        { type: "separator" },
        { role: "quit", label: "\u9000\u51FA AI Pro" }
      ] },
      { label: "\u6587\u4EF6", submenu: [
        { label: "\u6DFB\u52A0\u670B\u53CB\u2026", accelerator: "Cmd+N", click: sendContext("new-account") }
      ] },
      { label: "\u7F16\u8F91", submenu: [
        { role: "undo", label: "\u64A4\u9500" },
        { role: "redo", label: "\u91CD\u505A" },
        { type: "separator" },
        { role: "cut", label: "\u526A\u5207" },
        { role: "copy", label: "\u590D\u5236" },
        { role: "paste", label: "\u7C98\u8D34" },
        { role: "selectAll", label: "\u5168\u9009" }
      ] },
      { label: "\u7A97\u53E3", submenu: [
        { role: "minimize", label: "\u6700\u5C0F\u5316" },
        { role: "zoom", label: "\u7F29\u653E" },
        { type: "separator" },
        { role: "front", label: "\u524D\u7F6E\u5168\u90E8\u7A97\u53E3" },
        // No Cmd+W accelerator: it closes the current sub-tab in-app.
        { label: "\u5173\u95ED\u7A97\u53E3", click: () => mainWindow?.close() }
      ] }
    ]));
  }
  registerGlobalToggleShortcut(settings.globalShortcut);
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173";
  const distIndex = import_node_path6.default.join(__dirname, "..", "dist", "index.html");
  if (!import_electron9.app.isPackaged && !import_node_fs6.default.existsSync(distIndex)) {
    void mainWindow.loadURL(devServerUrl).catch((err) => console.error("[main] dev load failed", err));
  } else if (!import_electron9.app.isPackaged && process.argv.includes("--dev")) {
    void mainWindow.loadURL(devServerUrl).catch((err) => console.error("[main] dev load failed", err));
  } else {
    void mainWindow.loadFile(distIndex).catch((err) => console.error("[main] shell load failed", err));
  }
}
function encryptSecret(plain) {
  try {
    if (!import_electron9.safeStorage.isEncryptionAvailable()) return null;
    return import_electron9.safeStorage.encryptString(plain).toString("base64");
  } catch {
    return null;
  }
}
function decryptSecret(enc) {
  if (!enc) return "";
  try {
    return import_electron9.safeStorage.decryptString(Buffer.from(enc, "base64"));
  } catch {
    return "";
  }
}
function storedWebdavPassword() {
  const settings = store.getSettings();
  return decryptSecret(settings.webdavPasswordEnc) || settings.webdavPassword || "";
}
function storedSyncPassword() {
  return decryptSecret(store.getSettings().syncPasswordEnc);
}
function migrateLegacySecret() {
  const settings = store.getSettings();
  if (settings.webdavPassword && !settings.webdavPasswordEnc) {
    const enc = encryptSecret(settings.webdavPassword);
    if (enc) {
      store.updateSettings({ webdavPasswordEnc: enc, webdavPassword: "" });
    }
  }
}
function effectiveWebdavBase() {
  const settings = store.getSettings();
  const override = (settings.webdavUrl ?? "").trim();
  if (override) return override;
  const host = (settings.webdavHost ?? "").trim().replace(/^https?:\/\//i, "").split("/")[0];
  if (!host || /\s/.test(host)) return "";
  const rawPort = Number(settings.webdavPort);
  const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : settings.webdavHttps ? 5006 : 5005;
  const rawPath = (settings.webdavPath ?? "/").trim() || "/";
  const p = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return `${settings.webdavHttps ? "https" : "http"}://${host}:${port}${p}`;
}
function webdavFileUrl(fileName) {
  const base = effectiveWebdavBase();
  if (/\.json$/i.test(base)) return base;
  return `${base.replace(/\/+$/, "")}/${fileName}`;
}
var sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function syncHttp(url, method, headers, body, retries = 2) {
  if (!/^https?:\/\//i.test(url)) {
    return {
      ok: false,
      status: 0,
      error: friendlySyncError({
        raw: "\u540C\u6B65\u5730\u5740\u9700\u4EE5 http(s):// \u5F00\u5934",
        mode: isNasServiceMode() ? "nas-service" : "webdav"
      })
    };
  }
  let last = {
    ok: false,
    status: 0,
    error: friendlySyncError({ mode: isNasServiceMode() ? "nas-service" : "webdav" })
  };
  let retryAfterSec;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) {
      await sleepMs(syncRetryDelayMs(attempt - 1, retryAfterSec) + Math.floor(Math.random() * 250));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2e4);
    try {
      const res = await fetch(url, {
        method,
        headers: {
          ...headers,
          ...body ? { "Content-Type": "application/json" } : {}
        },
        body,
        signal: controller.signal
      });
      let text = method === "GET" ? await res.text() : void 0;
      if (text && text.length > 32 * 1024 * 1024) {
        return { ok: false, status: res.status, error: "\u540C\u6B65\u6587\u4EF6\u8FC7\u5927\uFF0C\u5DF2\u62D2\u7EDD\u5904\u7406" };
      }
      last = {
        ok: res.ok,
        status: res.status,
        text,
        etag: res.headers.get("etag") ?? void 0,
        error: res.ok ? void 0 : friendlySyncError({
          status: res.status,
          mode: isNasServiceMode() ? "nas-service" : "webdav"
        })
      };
      const retryAfter = Number(res.headers.get("retry-after"));
      retryAfterSec = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : void 0;
    } catch (err) {
      last = {
        ok: false,
        status: 0,
        error: friendlySyncError({
          raw: err instanceof Error ? err.message : "",
          mode: isNasServiceMode() ? "nas-service" : "webdav"
        })
      };
      retryAfterSec = void 0;
    } finally {
      clearTimeout(timer);
    }
    if (last.ok || !isRetryableSyncStatus(last.status)) return last;
  }
  return last;
}
function webdavHeaders() {
  const settings = store.getSettings();
  const auth = Buffer.from(
    `${settings.webdavUser ?? ""}:${storedWebdavPassword()}`,
    "utf-8"
  ).toString("base64");
  return { Authorization: `Basic ${auth}`, Depth: "0" };
}
function nasServiceBase() {
  const raw = (store.getSettings().nasServiceUrl ?? "").trim().replace(/\/+$/, "");
  return normalizeNasAddress(raw) || raw;
}
function nasHeaders() {
  const token = decryptSecret(store.getSettings().nasTokenEnc);
  return token ? { Authorization: `Bearer ${token}` } : {};
}
function isNasServiceMode() {
  return store.getSettings().syncMode === "nas-service";
}
function syncEndpointError() {
  if (isNasServiceMode()) {
    return nasServiceBase() ? "" : "\u672A\u914D\u7F6E\u540C\u6B65\u5730\u5740\uFF1A\u8BF7\u5148\u5728\u8BBE\u7F6E\u91CC\u586B\u5199\u4F60\u7684 NAS \u5730\u5740\u3002";
  }
  return effectiveWebdavBase() ? "" : "\u672A\u914D\u7F6E\u540C\u6B65\u5730\u5740\uFF1A\u8BF7\u5148\u5728\u8BBE\u7F6E\u91CC\u586B\u5199 WebDAV \u4E3B\u673A\u6216\u5B8C\u6574 URL\u3002";
}
async function syncTestConnection() {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, error: endpointError };
  if (isNasServiceMode()) {
    const res2 = await syncHttp(`${nasServiceBase()}/sync/meta`, "GET", nasHeaders());
    if (res2.ok) return { ok: true };
    if (res2.status === 404) {
      const health = await syncHttp(`${nasServiceBase()}/health`, "GET", {});
      if (health.ok) {
        return { ok: false, error: "\u8FDE\u4E0A\u4E86\uFF0C\u4F46 NAS \u4E0A\u662F\u65E7\u7248 AI Pro \u540C\u6B65\u670D\u52A1\u3002\u600E\u4E48\u529E\uFF1A\u5728\u98DE\u725B\u5E94\u7528\u4E2D\u5FC3\u628A AI Pro \u540C\u6B65\u66F4\u65B0\u5230\u6700\u65B0\u7248\uFF0C\u518D\u70B9\u4FDD\u5B58\u3002" };
      }
    }
    return { ok: false, error: res2.error || friendlySyncError({ status: res2.status }) };
  }
  const res = await syncHttp(
    webdavFileUrl("ai-pro-sync.enc.json"),
    "PROPFIND",
    webdavHeaders()
  );
  if (res.ok || res.status === 404 || res.status === 207) return { ok: true };
  return { ok: false, error: res.error || friendlySyncError({ status: res.status, mode: "webdav" }) };
}
async function syncFetchRemote() {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, status: 0, error: endpointError };
  if (isNasServiceMode()) {
    return syncHttp(`${nasServiceBase()}/sync`, "GET", nasHeaders());
  }
  const res = await syncHttp(
    webdavFileUrl("ai-pro-sync.enc.json"),
    "GET",
    webdavHeaders()
  );
  if (res.status === 404 && !/\.json$/i.test(effectiveWebdavBase())) {
    const legacy = await syncHttp(
      webdavFileUrl("ai-pro-config.encrypted.json"),
      "GET",
      webdavHeaders()
    );
    if (legacy.ok && legacy.text) return { ...legacy, legacy: true };
  }
  return res;
}
async function syncPutRemote(blob, ifMatchEtag) {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, status: 0, error: endpointError };
  if (isNasServiceMode()) {
    return syncHttp(`${nasServiceBase()}/sync`, "PUT", {
      ...nasHeaders(),
      ...ifMatchEtag ? { "If-Match": ifMatchEtag } : {}
    }, blob);
  }
  return syncHttp(
    webdavFileUrl("ai-pro-sync.enc.json"),
    "PUT",
    webdavHeaders(),
    blob
  );
}
function thisDevice() {
  return process.platform === "darwin" ? "macos" : "windows";
}
function thisDeviceName() {
  try {
    return import_node_os3.default.hostname().slice(0, 64);
  } catch {
    return "";
  }
}
function writeSyncStatus(patch) {
  const prev = parseSyncStatus(store.getSettings().lastSyncNotice);
  const { lastSyncAt, lastSyncError, ...info } = patch;
  store.updateSettings({
    ...lastSyncAt !== void 0 ? { lastSyncAt } : {},
    ...lastSyncError !== void 0 ? { lastSyncError } : {},
    lastSyncNotice: encodeSyncStatus({ ...prev, ...info })
  });
}
function resolveSyncPassword(input) {
  const provided = (input ?? "").trim();
  if (provided) {
    if (provided.length < 8) return {
      password: "",
      error: "\u540C\u6B65\u5BC6\u7801\u81F3\u5C11 8 \u4F4D\u3002\u600E\u4E48\u529E\uFF1A\u81EA\u5DF1\u5B9A\u4E00\u4E32 8 \u4F4D\u4EE5\u4E0A\u7684\u5BC6\u7801\uFF0C\u4E09\u7AEF\u586B\u540C\u4E00\u4E2A\u3002"
    };
    const enc = encryptSecret(provided);
    if (enc) store.updateSettings({ syncPasswordEnc: enc });
    return { password: provided };
  }
  const stored = storedSyncPassword();
  if (!stored) return {
    password: "",
    error: "\u8FD8\u6CA1\u586B\u540C\u6B65\u5BC6\u7801\u3002\u600E\u4E48\u529E\uFF1A\u81EA\u5DF1\u5B9A\u4E00\u4E32 8 \u4F4D\u4EE5\u4E0A\u7684\u5BC6\u7801\uFF0C\u4E09\u7AEF\u586B\u540C\u4E00\u4E2A\uFF0C\u518D\u70B9\u4FDD\u5B58\u3002"
  };
  return { password: stored };
}
async function parseRemotePayload(text, password, legacy) {
  if (!legacy && isSyncEnvelope(text)) {
    return parseSyncPayload(await decryptSyncJsonAsync(text, password));
  }
  return legacyConfigToSyncPayload(await decryptConfigJsonAsync(text, password));
}
var syncQueue = Promise.resolve();
var syncQueueDepth = 0;
function enqueueSync(job) {
  syncQueueDepth += 1;
  const run = syncQueue.then(job, job);
  syncQueue = run.then(
    () => {
      syncQueueDepth -= 1;
    },
    () => {
      syncQueueDepth -= 1;
    }
  );
  return run;
}
async function applyRemotePayload(payload, opts) {
  let added = 0;
  let count = store.getAccounts().length;
  if (!opts.stale) {
    const merged = store.applySyncPayload(payload);
    added = merged.added;
    count = merged.count;
  }
  const sessionResult = viewManager ? await viewManager.applySyncedSessions(payload.sessions) : { applied: [], skipped: 0, cookies: 0 };
  return {
    added,
    count,
    applied: sessionResult.applied,
    skipped: sessionResult.skipped
  };
}
function sessionNotice(applied) {
  return applied.length > 0 ? `\u5DF2\u540C\u6B65\u767B\u5F55\u72B6\u6001\uFF1A${applied.join("\u3001")}\uFF08${(/* @__PURE__ */ new Date()).toLocaleString("zh-CN")}\uFF0C\u6253\u5F00\u5373\u5DF2\u767B\u5F55\uFF09` : "";
}
function notifySessionsApplied(notice) {
  if (notice && !isLocked && mainWindow && !mainWindow.isFocused() && import_electron9.Notification.isSupported()) {
    new import_electron9.Notification({ title: "AI Pro \u767B\u5F55\u72B6\u6001\u5DF2\u540C\u6B65", body: notice }).show();
  }
}
async function syncUpInner(passwordInput, force, attempt = 0) {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  try {
    const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
    const remote = await syncFetchRemote();
    let remotePayload = null;
    let mergedRemote = false;
    let mergedAdded = 0;
    if (remote.ok && remote.text) {
      try {
        remotePayload = await parseRemotePayload(remote.text, password, remote.legacy);
      } catch {
        if (!force) {
          return {
            ok: false,
            conflict: true,
            error: "\u540C\u6B65\u5BC6\u7801\u548C NAS \u4E0A\u5DF2\u6709\u6587\u4EF6\u5BF9\u4E0D\u4E0A\uFF0C\u89E3\u4E0D\u5F00\u3002\u600E\u4E48\u529E\uFF1A\u4E09\u7AEF\u586B\u540C\u4E00\u4E2A\u540C\u6B65\u5BC6\u7801\uFF1B\u5FD8\u4E86\u5C31\u4E09\u7AEF\u4E00\u8D77\u6539\u65B0\u5BC6\u7801\uFF0C\u518D\u5230\u9AD8\u7EA7\u8BBE\u7F6E\u624B\u52A8\u4E0A\u4F20\u8986\u76D6\u3002"
          };
        }
      }
    } else if (remote.status !== 404 && !force) {
      return {
        ok: false,
        retryable: isRetryableSyncStatus(remote.status),
        error: remote.error || "\u8BFB\u53D6\u8FDC\u7AEF\u540C\u6B65\u6587\u4EF6\u5931\u8D25\uFF0C\u672A\u4E0A\u4F20\u4EE5\u514D\u8986\u76D6"
      };
    }
    if (remotePayload && remotePayload.updatedAt > lastSyncAt && !force) {
      if (lastSyncAt <= 0) {
        return {
          ok: false,
          conflict: true,
          remoteUpdatedAt: remotePayload.updatedAt,
          localUpdatedAt: store.getDataUpdatedAt(),
          remoteDevice: remotePayload.deviceName || remotePayload.device,
          error: "\u8FDC\u7AEF\u5DF2\u6709\u540C\u6B65\u6570\u636E\uFF0C\u672C\u673A\u5C1A\u672A\u540C\u6B65\u8FC7\uFF0C\u5EFA\u8BAE\u5148\u4E0B\u8F7D\u5408\u5E76"
        };
      }
      const applied = await applyRemotePayload(remotePayload, { stale: false });
      mergedRemote = true;
      mergedAdded = applied.added;
      notifySessionsApplied(sessionNotice(applied.applied));
    }
    const collected = viewManager ? await viewManager.collectSyncedSessions() : [];
    const optedIn = new Set(
      store.getAccounts().filter((a) => a.syncLoginState).map((a) => a.id)
    );
    const sessions = mergeSyncSessions(
      collected,
      (remotePayload?.sessions ?? []).filter((s) => optedIn.has(s.accountId))
    );
    const payload = buildSyncPayload({
      accounts: store.getAccounts(),
      prompts: store.getPrompts(),
      notes: store.getNotes(),
      settings: store.getSettings(),
      device: thisDevice(),
      deviceName: thisDeviceName(),
      updatedAt: Math.max(Date.now(), store.getDataUpdatedAt()),
      sessions
    });
    const blob = await encryptSyncJsonAsync(JSON.stringify(payload), password);
    const res = await syncPutRemote(
      blob,
      !force && remote.ok ? remote.etag : void 0
    );
    if (res.status === 412 && attempt === 0) {
      return syncUpInner(passwordInput, false, attempt + 1);
    }
    if (!res.ok) {
      return {
        ok: false,
        retryable: isRetryableSyncStatus(res.status),
        error: res.error || "\u4E0A\u4F20\u5931\u8D25"
      };
    }
    const beforeMark = store.getDataUpdatedAt();
    viewManager?.markSessionsSynced(collected.map((x) => x.accountId));
    if (beforeMark <= payload.updatedAt && store.getDataUpdatedAt() > beforeMark) {
      store.getAll().dataUpdatedAt = beforeMark;
    }
    writeSyncStatus({
      lastSyncAt: payload.updatedAt,
      lastSyncError: "",
      device: payload.device,
      deviceName: payload.deviceName,
      direction: mergedRemote ? "merge" : "up",
      nextRetryAt: 0,
      notice: mergedRemote ? `\u5DF2\u5148\u5408\u5E76\u8FDC\u7AEF\uFF08${remotePayload?.deviceName || remotePayload?.device}\uFF09\u518D\u4E0A\u4F20` : void 0
    });
    viewManager?.emitSnapshot();
    return {
      ok: true,
      count: payload.accounts.length,
      added: mergedAdded,
      sessionsExported: sessions.length,
      sessionNames: sessions.map(
        (x) => store.getAccount(x.accountId)?.name ?? x.accountId
      )
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "\u540C\u6B65\u4E0A\u4F20\u5931\u8D25" };
  }
}
function syncUp(passwordInput, force) {
  return enqueueSync(() => syncUpInner(passwordInput, force));
}
async function syncDownInner(passwordInput) {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  const remote = await syncFetchRemote();
  if (!remote.ok || !remote.text) {
    return {
      ok: false,
      retryable: remote.status !== 404 && isRetryableSyncStatus(remote.status),
      error: remote.status === 404 ? "NAS \u4E0A\u8FD8\u6CA1\u6709\u540C\u6B65\u6587\u4EF6\u3002\u600E\u4E48\u529E\uFF1A\u5148\u5728\u4EFB\u4E00\u53F0\u8BBE\u5907\u586B\u597D\u4E09\u9879\u5E76\u4FDD\u5B58\u540C\u6B65\uFF0C\u518D\u56DE\u6765\u8FD9\u53F0\u4FDD\u5B58\u3002" : remote.error || friendlySyncError({ status: remote.status })
    };
  }
  let payload;
  try {
    payload = await parseRemotePayload(remote.text, password, remote.legacy);
  } catch {
    return { ok: false, error: friendlySyncError({ raw: "decrypt" }) };
  }
  const localUpdatedAt = store.getDataUpdatedAt();
  const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
  const wasDirty = lastSyncAt > 0 && localUpdatedAt > lastSyncAt;
  const stale = lastSyncAt > 0 && payload.updatedAt <= lastSyncAt;
  const applied = await applyRemotePayload(payload, { stale });
  const notice = sessionNotice(applied.applied);
  if (!wasDirty) {
    store.getAll().dataUpdatedAt = Math.max(payload.updatedAt, lastSyncAt);
  } else {
    store.getAll().dataUpdatedAt = Math.max(
      store.getDataUpdatedAt(),
      payload.updatedAt + 1,
      lastSyncAt + 1
    );
  }
  writeSyncStatus({
    lastSyncAt: Math.max(payload.updatedAt, lastSyncAt),
    lastSyncError: "",
    device: payload.device,
    deviceName: payload.deviceName,
    direction: wasDirty ? "merge" : "down",
    nextRetryAt: 0,
    ...notice ? { notice } : {}
  });
  notifySessionsApplied(notice);
  const nextActive = store.getAll().activeAccountId;
  if (nextActive) void viewManager.activateAccount(nextActive);
  else viewManager.emitSnapshot();
  if (wasDirty && store.getSettings().webdavAutoSync) {
    scheduleAutoSyncSoon(2e3);
  }
  return {
    ok: true,
    count: applied.count,
    added: applied.added,
    sessionsApplied: applied.applied.length,
    sessionsSkipped: applied.skipped,
    sessionNames: applied.applied
  };
}
function syncDown(passwordInput, _force) {
  return enqueueSync(() => syncDownInner(passwordInput));
}
var autoSyncTimer = null;
var autoSyncWatchTimer = null;
var autoSyncSoonTimer = null;
var autoSyncRetryTimer = null;
var autoSyncRunning = false;
var autoSyncFailures = 0;
var lastAutoSyncAttemptAt = 0;
var autoSyncListenersReady = false;
var watchLastDataUpdatedAt = 0;
var watchDirtySince = 0;
var watchWasEnabled = false;
function autoSyncEnabled() {
  const settings = store.getSettings();
  if (settings.webdavAutoSync === false || !storedSyncPassword()) return false;
  if (syncEndpointError()) return false;
  if (!isNasServiceMode() && !storedWebdavPassword() && !settings.webdavUser) {
    return false;
  }
  return true;
}
function scheduleAutoSyncSoon(delayMs = 15e3) {
  if (autoSyncSoonTimer) clearTimeout(autoSyncSoonTimer);
  autoSyncSoonTimer = setTimeout(() => {
    autoSyncSoonTimer = null;
    void runAutoSync();
  }, delayMs);
}
function scheduleAutoSyncRetry() {
  autoSyncFailures += 1;
  const delay = Math.min(6e4 * 2 ** (autoSyncFailures - 1), 15 * 6e4);
  writeSyncStatus({ nextRetryAt: Date.now() + delay });
  viewManager?.emitSnapshot();
  if (autoSyncRetryTimer) clearTimeout(autoSyncRetryTimer);
  autoSyncRetryTimer = setTimeout(() => {
    autoSyncRetryTimer = null;
    void runAutoSync();
  }, delay);
}
function clearAutoSyncRetry() {
  autoSyncFailures = 0;
  if (autoSyncRetryTimer) {
    clearTimeout(autoSyncRetryTimer);
    autoSyncRetryTimer = null;
  }
}
async function syncRoundInner() {
  const settings = store.getSettings();
  const lastSyncAt = settings.lastSyncAt ?? 0;
  const remote = await syncFetchRemote();
  if (!remote.ok && remote.status !== 404) {
    return {
      ok: false,
      retryable: isRetryableSyncStatus(remote.status),
      error: remote.error || friendlySyncError({ status: remote.status })
    };
  }
  let remoteUpdatedAt = 0;
  if (remote.ok && remote.text) {
    try {
      remoteUpdatedAt = (await parseRemotePayload(
        remote.text,
        storedSyncPassword(),
        remote.legacy
      )).updatedAt;
    } catch {
      return { ok: false, error: friendlySyncError({ raw: "decrypt" }) };
    }
  }
  let sessionUpdatedAt = 0;
  if (viewManager) {
    const sessions = await viewManager.collectSyncedSessions().catch(() => []);
    sessionUpdatedAt = sessions.reduce(
      (max, x) => Math.max(max, x.updatedAt),
      0
    );
  }
  const plan = planAutoSync({
    remoteExists: Boolean(remote.ok && remote.text),
    remoteUpdatedAt,
    lastSyncAt,
    dataUpdatedAt: store.getDataUpdatedAt(),
    sessionUpdatedAt
  });
  if (plan === "download") {
    return { ...await syncDownInner(""), direction: "down" };
  }
  if (plan === "upload" || plan === "merge-upload") {
    const res = await syncUpInner("", false);
    return { ...res, direction: plan === "merge-upload" ? "merge" : "up" };
  }
  return { ok: true, direction: "none" };
}
async function syncNow(passwordInput) {
  const { error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  const test = await syncTestConnection();
  if (!test.ok) {
    writeSyncStatus({ lastSyncError: test.error ?? "", nextRetryAt: 0 });
    viewManager?.emitSnapshot();
    return { ok: false, error: test.error };
  }
  const outcome = await enqueueSync(() => syncRoundInner());
  if (outcome.ok) {
    clearAutoSyncRetry();
    writeSyncStatus({ lastSyncError: "", nextRetryAt: 0 });
  } else {
    writeSyncStatus({
      lastSyncError: outcome.error ?? friendlySyncError({}),
      ...outcome.retryable ? {} : { nextRetryAt: 0 }
    });
    if (outcome.retryable) scheduleAutoSyncRetry();
  }
  viewManager?.emitSnapshot();
  return { ...outcome, syncedAt: Date.now() };
}
async function runAutoSync() {
  if (!autoSyncEnabled() || autoSyncRunning || syncQueueDepth > 0) return;
  autoSyncRunning = true;
  lastAutoSyncAttemptAt = Date.now();
  try {
    const outcome = await enqueueSync(() => syncRoundInner());
    if (outcome.ok) {
      clearAutoSyncRetry();
      if (store.getSettings().lastSyncError) {
        writeSyncStatus({ lastSyncError: "", nextRetryAt: 0 });
      }
    } else {
      writeSyncStatus({
        lastSyncError: outcome.error ?? friendlySyncError({}),
        ...outcome.retryable ? {} : { nextRetryAt: 0 }
      });
      if (outcome.retryable) scheduleAutoSyncRetry();
      else clearAutoSyncRetry();
    }
  } catch (err) {
    writeSyncStatus({
      lastSyncError: friendlySyncError({
        raw: err instanceof Error ? err.message : ""
      })
    });
    scheduleAutoSyncRetry();
  } finally {
    autoSyncRunning = false;
    viewManager?.emitSnapshot();
  }
}
function autoSyncWatchTick() {
  const enabled = autoSyncEnabled();
  if (enabled && !watchWasEnabled) scheduleAutoSyncSoon(1e3);
  watchWasEnabled = enabled;
  if (!enabled) {
    watchDirtySince = 0;
    return;
  }
  const dataUpdatedAt = store.getDataUpdatedAt();
  const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
  if (dataUpdatedAt <= lastSyncAt) {
    watchDirtySince = 0;
    watchLastDataUpdatedAt = dataUpdatedAt;
    return;
  }
  const now = Date.now();
  if (!watchDirtySince) watchDirtySince = now;
  const quietFor = now - Math.max(dataUpdatedAt, watchLastDataUpdatedAt);
  if (dataUpdatedAt !== watchLastDataUpdatedAt) {
    watchLastDataUpdatedAt = dataUpdatedAt;
  }
  if (quietFor >= 15e3 || now - watchDirtySince >= 9e4) {
    watchDirtySince = 0;
    void runAutoSync();
  }
}
function scheduleAutoSync() {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  if (autoSyncWatchTimer) clearInterval(autoSyncWatchTimer);
  setTimeout(() => void runAutoSync(), 15e3);
  autoSyncTimer = setInterval(() => void runAutoSync(), 5 * 6e4);
  watchLastDataUpdatedAt = store.getDataUpdatedAt();
  autoSyncWatchTimer = setInterval(autoSyncWatchTick, 1e4);
  if (!autoSyncListenersReady) {
    autoSyncListenersReady = true;
    const onWake = () => {
      if (Date.now() - lastAutoSyncAttemptAt >= 6e4) {
        scheduleAutoSyncSoon(1500);
      }
    };
    import_electron9.app.on("browser-window-focus", onWake);
    import_electron9.powerMonitor.on("resume", onWake);
    import_electron9.powerMonitor.on("unlock-screen", onWake);
  }
}
function registerIpcHandlers() {
  import_electron9.ipcMain.handle("app:get-snapshot", () => viewManager.getSnapshot());
  import_electron9.ipcMain.on("settings:auto-approve", (e) => {
    e.returnValue = store.getSettings().autoApprove === true;
  });
  import_electron9.ipcMain.handle(
    "account:create",
    (_e, draft) => viewManager.createAccount(draft)
  );
  import_electron9.ipcMain.handle(
    "account:update",
    (_e, id, patch) => viewManager.updateAccount(id, patch)
  );
  import_electron9.ipcMain.handle(
    "account:delete",
    (_e, id) => viewManager.deleteAccount(id)
  );
  import_electron9.ipcMain.handle(
    "account:reorder",
    (_e, orderedIds) => viewManager.reorderAccounts(orderedIds)
  );
  import_electron9.ipcMain.handle(
    "account:activate",
    (_e, id, pane) => viewManager.activateAccount(id, pane)
  );
  import_electron9.ipcMain.handle(
    "account:hibernate",
    (_e, id) => viewManager.hibernateAccount(id)
  );
  import_electron9.ipcMain.handle(
    "account:hibernate-inactive",
    () => viewManager.hibernateInactive()
  );
  import_electron9.ipcMain.handle(
    "account:clear-session",
    (_e, id) => viewManager.clearAccountSession(id)
  );
  import_electron9.ipcMain.handle(
    "account:sync-profile",
    (_e, accountId, resetCustom) => viewManager.syncAccountProfile(accountId, true, Boolean(resetCustom))
  );
  import_electron9.ipcMain.handle(
    "account:import-cookies",
    (_e, accountId, cookieHeader) => viewManager.importAccountCookies(accountId, cookieHeader)
  );
  import_electron9.ipcMain.handle(
    "split:set-enabled",
    (_e, enabled, secondaryId) => viewManager.setSplitEnabled(enabled, secondaryId)
  );
  import_electron9.ipcMain.handle(
    "split:set-focused-pane",
    (_e, pane) => viewManager.setFocusedPane(pane)
  );
  import_electron9.ipcMain.handle(
    "split:set-ratio",
    (_e, ratio) => viewManager.setSplitRatio(ratio)
  );
  import_electron9.ipcMain.on(
    "stage:set-bounds",
    (_e, bounds) => viewManager.setStageBounds(bounds)
  );
  import_electron9.ipcMain.on(
    "stage:set-overlay-visible",
    (_e, visible) => viewManager.setOverlayVisible(visible || isLocked)
  );
  import_electron9.ipcMain.handle("stage:capture-snapshot", () => viewManager.captureStageSnapshot());
  import_electron9.ipcMain.handle(
    "tab:create",
    (_e, accountId, url) => viewManager.createTab(accountId, url)
  );
  import_electron9.ipcMain.handle(
    "tab:switch",
    (_e, accountId, tabId) => viewManager.switchTab(accountId, tabId)
  );
  import_electron9.ipcMain.handle(
    "tab:close",
    (_e, accountId, tabId) => viewManager.closeTab(accountId, tabId)
  );
  import_electron9.ipcMain.handle("window:toggle-always-on-top", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    viewManager.emitSnapshot();
    return next;
  });
  import_electron9.ipcMain.handle("window:toggle-mini", async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (!isMiniMode) {
      const wasMaximized = mainWindow.isMaximized();
      const normalBounds = wasMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      const split = store.getSplit();
      preMiniState = {
        bounds: normalBounds,
        isMaximized: wasMaximized,
        alwaysOnTop: mainWindow.isAlwaysOnTop(),
        splitEnabled: split.enabled,
        splitSecondaryId: split.secondaryId
      };
      if (wasMaximized) mainWindow.unmaximize();
      if (split.enabled) {
        await viewManager.setSplitEnabled(false);
      }
      const display = import_electron9.screen.getDisplayMatching(normalBounds);
      const wa = display.workArea;
      const miniW = Math.min(420, wa.width - 24);
      const miniH = Math.min(680, wa.height - 24);
      const miniX = wa.x + wa.width - miniW - 18;
      const miniY = wa.y + Math.round((wa.height - miniH) / 2);
      isMiniMode = true;
      mainWindow.setMinimumSize(360, 500);
      mainWindow.setBounds({ x: miniX, y: miniY, width: miniW, height: miniH });
      mainWindow.setAlwaysOnTop(true);
      viewManager.emitSnapshot();
      return true;
    }
    isMiniMode = false;
    const saved = preMiniState;
    preMiniState = null;
    mainWindow.setMinimumSize(960, 620);
    if (saved) {
      mainWindow.setAlwaysOnTop(saved.alwaysOnTop);
      mainWindow.setBounds(saved.bounds);
      if (saved.isMaximized) mainWindow.maximize();
      if (saved.splitEnabled) {
        await viewManager.setSplitEnabled(true, saved.splitSecondaryId);
      }
    } else {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setSize(1320, 840);
    }
    viewManager.emitSnapshot();
    return false;
  });
  import_electron9.ipcMain.handle(
    "theater:extract-reply",
    (_e, accountId) => viewManager.theaterExtractLastReply(accountId)
  );
  import_electron9.ipcMain.handle(
    "theater:send-text",
    (_e, accountId, text, autoSend) => viewManager.theaterSendText(accountId, text, autoSend)
  );
  import_electron9.ipcMain.handle(
    "theater:new-side-chat",
    (_e, accountId) => viewManager.theaterNewSideChat(accountId)
  );
  import_electron9.ipcMain.handle(
    "extensions:add",
    (_e, draft) => viewManager.addExtension(draft)
  );
  import_electron9.ipcMain.handle(
    "extensions:update",
    (_e, id, patch) => viewManager.updateExtension(id, patch)
  );
  import_electron9.ipcMain.handle(
    "extensions:delete",
    (_e, id) => viewManager.deleteExtension(id)
  );
  import_electron9.ipcMain.handle(
    "extensions:audit",
    (_e, accountId) => viewManager.auditAccountExtensions(accountId)
  );
  import_electron9.ipcMain.handle(
    "extensions:import-reply",
    (_e, accountId) => viewManager.importExtensionsFromReply(accountId)
  );
  import_electron9.ipcMain.handle(
    "extensions:sync",
    (_e, extensionId, targetAccountId) => viewManager.syncExtensionToAccount(extensionId, targetAccountId)
  );
  import_electron9.ipcMain.handle(
    "extensions:sync-all",
    (_e, targetAccountId, kind) => viewManager.syncAllExtensionsToAccount(targetAccountId, kind)
  );
  import_electron9.ipcMain.handle(
    "account:popout",
    (_e, accountId) => isLocked ? void 0 : viewManager.popOutAccount(accountId)
  );
  import_electron9.ipcMain.handle(
    "account:set-cooldown",
    (_e, accountId, minutes, label) => viewManager.setAccountCooldown(accountId, minutes, label)
  );
  import_electron9.ipcMain.handle("proxy:test", (_e, proxyUrl2) => testProxy(proxyUrl2));
  import_electron9.ipcMain.handle("account:check-login-status", () => viewManager.checkAllLoginStatus());
  import_electron9.ipcMain.handle("account:refresh-quota", (_e, accountId) => viewManager.refreshQuota(accountId, true));
  import_electron9.ipcMain.handle("account:repair-login", (_e, accountId) => isLocked ? { ok: false, error: "\u5E94\u7528\u5DF2\u9501\u5B9A" } : viewManager.repairLogin(accountId));
  import_electron9.ipcMain.handle("notes:add", (_e, draft) => viewManager.addNote(draft));
  import_electron9.ipcMain.handle(
    "notes:update",
    (_e, id, patch) => viewManager.updateNote(id, patch)
  );
  import_electron9.ipcMain.handle("notes:delete", (_e, id) => viewManager.deleteNote(id));
  import_electron9.ipcMain.handle("storage:usage", () => viewManager.getStorageUsage());
  import_electron9.ipcMain.handle("storage:clear-cache", () => viewManager.clearAllCaches());
  import_electron9.ipcMain.handle("proxy:fetch-subscription", async (_e, url) => {
    const trimmed = (url ?? "").trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      return { ok: false, error: "\u8BA2\u9605\u5730\u5740\u9700\u4EE5 http(s):// \u5F00\u5934" };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2e4);
    try {
      const res = await fetch(trimmed, {
        headers: { "User-Agent": "clash.meta" },
        signal: controller.signal
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const declared = Number(res.headers.get("content-length"));
      if (Number.isFinite(declared) && declared > 2e6) {
        return { ok: false, error: "\u8BA2\u9605\u5185\u5BB9\u8FC7\u5927\uFF08>2MB\uFF09" };
      }
      const text = await res.text();
      if (text.length > 2e6) return { ok: false, error: "\u8BA2\u9605\u5185\u5BB9\u8FC7\u5927\uFF08>2MB\uFF09" };
      return { ok: true, text };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u8BA2\u9605\u62C9\u53D6\u5931\u8D25" };
    } finally {
      clearTimeout(timer);
    }
  });
  import_electron9.ipcMain.handle("webdav:test", () => syncTestConnection());
  import_electron9.ipcMain.handle(
    "sync:now",
    (_e, syncPassword) => syncNow(syncPassword ?? "")
  );
  import_electron9.ipcMain.handle(
    "webdav:sync-up",
    (_e, syncPassword, force) => syncUp(syncPassword ?? "", Boolean(force))
  );
  import_electron9.ipcMain.handle(
    "webdav:sync-down",
    (_e, syncPassword, force) => syncDown(syncPassword ?? "", Boolean(force))
  );
  import_electron9.ipcMain.handle("prompts:save", (_e, prompts) => {
    store.savePrompts(Array.isArray(prompts) ? prompts : []);
    viewManager.emitSnapshot();
  });
  import_electron9.ipcMain.on("account:page-activity", (event) => {
    viewManager?.handlePageActivity(event.sender.id);
  });
  import_electron9.ipcMain.on("account:quota-hook", (event, payload) => {
    viewManager?.handleQuotaHookResult(event.sender.id, payload);
  });
  import_electron9.ipcMain.handle("privacy:set-pin", (_e, pin, currentPin) => {
    if (isLocked) return { ok: false, error: "\u5E94\u7528\u5DF2\u9501\u5B9A\uFF0C\u8BF7\u5148\u89E3\u9501" };
    const clean = String(pin ?? "").trim();
    if (clean.length < 4) return { ok: false, error: "PIN \u81F3\u5C11 4 \u4F4D" };
    const existing = store.getSettings().pinHash;
    if (existing && !verifyPin(String(currentPin ?? "").trim(), existing)) {
      return { ok: false, error: "\u5F53\u524D PIN \u4E0D\u6B63\u786E\uFF0C\u672A\u4FEE\u6539" };
    }
    store.updateSettings({ pinHash: hashPin(clean) });
    viewManager.emitSnapshot();
    return { ok: true };
  });
  import_electron9.ipcMain.handle("privacy:clear-pin", (_e, currentPin) => {
    if (isLocked) return { ok: false, error: "\u5E94\u7528\u5DF2\u9501\u5B9A\uFF0C\u8BF7\u5148\u89E3\u9501" };
    const existing = store.getSettings().pinHash;
    if (existing && !verifyPin(String(currentPin ?? "").trim(), existing)) {
      return { ok: false, error: "\u5F53\u524D PIN \u4E0D\u6B63\u786E\uFF0C\u672A\u5173\u95ED\u9690\u79C1\u9501" };
    }
    store.updateSettings({ pinHash: "" });
    unlockMainApp();
    return { ok: true };
  });
  import_electron9.ipcMain.on("privacy:lock", () => lockMainApp());
  import_electron9.ipcMain.handle("privacy:unlock", async (_e, pin) => {
    if (Date.now() < unlockLockedUntil) return false;
    const ok = verifyPin(String(pin ?? "").trim(), store.getSettings().pinHash);
    if (ok) {
      unlockMainApp();
      return true;
    }
    unlockFailures += 1;
    if (unlockFailures >= 5) {
      const delay = Math.min(3e4, 1e3 * 2 ** (unlockFailures - 5));
      unlockLockedUntil = Date.now() + delay;
    }
    await sleepMs(350);
    return false;
  });
  import_electron9.ipcMain.handle("env:backup", () => {
    store.flushPersist();
    return mainWindow ? backupEnvironment(mainWindow) : { ok: false, error: "\u7A97\u53E3\u672A\u5C31\u7EEA" };
  });
  import_electron9.ipcMain.handle(
    "env:restore",
    () => mainWindow ? restoreEnvironment(mainWindow) : { ok: false, error: "\u7A97\u53E3\u672A\u5C31\u7EEA" }
  );
  import_electron9.ipcMain.on("nav:back", (_e, accountId) => viewManager.goBack(accountId));
  import_electron9.ipcMain.on("nav:forward", (_e, accountId) => viewManager.goForward(accountId));
  import_electron9.ipcMain.on(
    "nav:reload",
    (_e, accountId, ignoreCache) => viewManager.reload(accountId, Boolean(ignoreCache))
  );
  import_electron9.ipcMain.on(
    "nav:goto",
    (_e, url, accountId) => viewManager.navigate(url, accountId)
  );
  import_electron9.ipcMain.on(
    "view:zoom",
    (_e, mode, accountId) => viewManager.setZoom(mode, accountId)
  );
  import_electron9.ipcMain.on(
    "view:toggle-mute",
    (_e, accountId) => viewManager.toggleMute(accountId)
  );
  import_electron9.ipcMain.on(
    "view:devtools",
    (_e, accountId) => viewManager.openDevTools(accountId)
  );
  import_electron9.ipcMain.on(
    "view:find",
    (_e, text, options) => viewManager.findInPage(text, options)
  );
  import_electron9.ipcMain.on("view:stop-find", () => viewManager.stopFindInPage());
  import_electron9.ipcMain.handle("settings:update", async (_e, rawPatch) => {
    const patch = { ...rawPatch };
    delete patch.pinHash;
    if (typeof patch.webdavPassword === "string") {
      if (patch.webdavPassword) {
        const enc = encryptSecret(patch.webdavPassword);
        if (!enc) return { ok: false, error: "\u7CFB\u7EDF\u5B89\u5168\u5B58\u50A8\u4E0D\u53EF\u7528\uFF0C\u672A\u4FDD\u5B58 WebDAV \u5BC6\u7801" };
        patch.webdavPasswordEnc = enc;
      }
      patch.webdavPassword = "";
    }
    if (typeof patch.nasToken === "string") {
      patch.nasToken = patch.nasToken.replace(/\s+/g, "");
      if (patch.nasToken) {
        const enc = encryptSecret(patch.nasToken);
        if (!enc) return { ok: false, error: "\u7CFB\u7EDF\u5B89\u5168\u5B58\u50A8\u4E0D\u53EF\u7528\uFF0C\u672A\u4FDD\u5B58 NAS \u4EE4\u724C" };
        patch.nasTokenEnc = enc;
      }
      delete patch.nasToken;
    }
    if (!rawPatch.webdavPassword) delete patch.webdavPasswordEnc;
    delete patch.syncPasswordEnc;
    if (!rawPatch.nasToken?.trim()) delete patch.nasTokenEnc;
    if (typeof patch.nasServiceUrl === "string" && (patch.syncMode ?? store.getSettings().syncMode) === "nas-service") {
      const normalized = normalizeNasAddress(patch.nasServiceUrl);
      if (!normalized) {
        return { ok: false, error: "NAS \u5730\u5740\u683C\u5F0F\u4E0D\u5BF9\u3002\u600E\u4E48\u529E\uFF1A\u586B NAS \u72B6\u6001\u9875\u4E0A\u590D\u5236\u7684\u5730\u5740\uFF0C\u5F62\u5982 http://192.168.1.10:18787\u3002" };
      }
      patch.nasServiceUrl = normalized;
    }
    const prev = store.getSettings();
    const next = store.updateSettings(patch);
    if (patch.webdavAutoSync) void runAutoSync();
    if (typeof patch.globalShortcut === "string" && patch.globalShortcut !== prev.globalShortcut) {
      const ok = registerGlobalToggleShortcut(patch.globalShortcut);
      if (!ok) {
        store.updateSettings({ globalShortcut: prev.globalShortcut });
        registerGlobalToggleShortcut(prev.globalShortcut);
        viewManager.emitSnapshot();
        return { ok: false, error: "\u5168\u5C40\u5FEB\u6377\u952E\u6CE8\u518C\u5931\u8D25\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5176\u4ED6\u5E94\u7528\u5360\u7528" };
      }
    }
    if (typeof patch.enableMica === "boolean" && mainWindow && !mainWindow.isDestroyed()) {
      micaActive = applyMicaToWindow(mainWindow, patch.enableMica);
    }
    await viewManager.applyGlobalSettings(prev, next);
    applyPowerSaveBlocker();
    return { ok: true };
  });
  import_electron9.ipcMain.handle("config:export", () => store.exportConfig());
  import_electron9.ipcMain.handle(
    "config:export-encrypted",
    async (_e, password) => {
      const sessions = viewManager ? await viewManager.collectExportSessions() : [];
      const payload = buildSyncPayload({
        accounts: store.getAccounts(),
        prompts: store.getPrompts(),
        notes: store.getNotes(),
        settings: store.getSettings(),
        device: thisDevice(),
        deviceName: thisDeviceName(),
        updatedAt: Date.now(),
        sessions
      });
      return encryptSyncJsonAsync(JSON.stringify(payload), password);
    }
  );
  const applyImportedSyncPayload = async (payload) => {
    const merged = store.applySyncPayload(payload);
    const sessionResult = viewManager ? await viewManager.applyImportedSessions(payload.sessions) : { applied: [], skipped: payload.sessions.length, cookies: 0 };
    const nextActive = store.getAll().activeAccountId;
    if (nextActive) void viewManager.activateAccount(nextActive);
    else viewManager.emitSnapshot();
    return {
      ok: true,
      count: merged.count,
      added: merged.added,
      updated: merged.updated,
      sessionsApplied: sessionResult.applied.length,
      sessionsSkipped: sessionResult.skipped,
      cookies: sessionResult.cookies,
      sessionNames: sessionResult.applied
    };
  };
  const runMaamImport = async (fileText, password) => {
    const empty = {
      ok: false,
      addedAccounts: 0,
      updatedAccounts: 0,
      skippedAccounts: 0,
      cookieAccounts: 0,
      cookieCount: 0,
      skippedCookies: 0,
      proxiesApplied: 0,
      unsupportedProxies: 0,
      groupsImported: 0,
      notesImported: 0,
      promptsImported: 0,
      warnings: []
    };
    try {
      const payload = isMaamEnvelope(fileText) ? await decryptMaamBundle(fileText, password ?? "") : parseMaamPlain(fileText);
      const mapped = mapMaamPayload(payload);
      if (mapped.accounts.length === 0 && mapped.notes.length === 0 && mapped.prompts.length === 0) {
        return {
          ...empty,
          skippedAccounts: mapped.skippedAccounts,
          warnings: mapped.warnings,
          error: "\u5907\u4EFD\u4E2D\u6CA1\u6709\u53EF\u5BFC\u5165\u7684\u8D26\u53F7/\u7B14\u8BB0/\u6A21\u677F"
        };
      }
      const applied = store.applyMaamImport(mapped);
      let cookieAccounts = 0;
      let cookieCount = 0;
      for (const [accountId, cookies] of Object.entries(mapped.cookiesByAccountId)) {
        const count = await viewManager.applyImportedCookies(
          accountId,
          cookies
        );
        if (count > 0) cookieAccounts += 1;
        cookieCount += count;
      }
      viewManager.emitSnapshot();
      return {
        ok: true,
        addedAccounts: applied.addedAccounts,
        updatedAccounts: applied.updatedAccounts,
        skippedAccounts: mapped.skippedAccounts,
        cookieAccounts,
        cookieCount,
        skippedCookies: mapped.skippedCookies,
        proxiesApplied: mapped.proxiesApplied,
        unsupportedProxies: mapped.unsupportedProxies,
        groupsImported: mapped.groupsImported,
        notesImported: applied.notesImported,
        promptsImported: applied.promptsImported,
        warnings: mapped.warnings
      };
    } catch (err) {
      return {
        ...empty,
        error: err instanceof Error ? err.message : "\u5BFC\u5165\u5931\u8D25"
      };
    }
  };
  import_electron9.ipcMain.handle(
    "config:import-encrypted",
    async (_e, jsonText, password) => {
      const text = jsonText ?? "";
      if (isSyncEnvelope(text)) {
        try {
          const payload = parseSyncPayload(
            await decryptSyncJsonAsync(text, password ?? "")
          );
          return await applyImportedSyncPayload(payload);
        } catch {
          return { ok: false, error: "\u89E3\u5BC6\u5931\u8D25\uFF1A\u5BC6\u7801\u9519\u8BEF\u6216\u6587\u4EF6\u5DF2\u635F\u574F" };
        }
      }
      const plainSync = tryParseSyncPayload(text);
      if (plainSync) return applyImportedSyncPayload(plainSync);
      if (classifyMaamInput(text)) {
        const maam = await runMaamImport(text, password ?? "");
        return {
          ok: maam.ok,
          count: maam.addedAccounts + maam.updatedAccounts,
          error: maam.error,
          maam
        };
      }
      try {
        const plain = await decryptConfigJsonAsync(text, password);
        const legacySync = tryParseSyncPayload(plain);
        if (legacySync) return applyImportedSyncPayload(legacySync);
        const res = store.importConfig(plain);
        if (res.ok) {
          const nextActive = store.getAll().activeAccountId;
          if (nextActive) void viewManager.activateAccount(nextActive);
          else viewManager.emitSnapshot();
        }
        return { ...res, sessionsApplied: 0, cookies: 0 };
      } catch {
        return { ok: false, error: "\u89E3\u5BC6\u5931\u8D25\uFF1A\u5BC6\u7801\u9519\u8BEF\u6216\u6587\u4EF6\u5DF2\u635F\u574F" };
      }
    }
  );
  import_electron9.ipcMain.handle(
    "config:import-maam",
    (_e, fileText, password) => runMaamImport(fileText, password ?? "")
  );
  import_electron9.ipcMain.handle(
    "config:import",
    async (_e, jsonText, password) => {
      const text = jsonText ?? "";
      if (isSyncEnvelope(text)) {
        try {
          const payload = parseSyncPayload(
            await decryptSyncJsonAsync(text, password ?? "")
          );
          return await applyImportedSyncPayload(payload);
        } catch {
          return { ok: false, error: "\u89E3\u5BC6\u5931\u8D25\uFF1A\u5BC6\u7801\u9519\u8BEF\u6216\u6587\u4EF6\u5DF2\u635F\u574F" };
        }
      }
      const plainSync = tryParseSyncPayload(text);
      if (plainSync) return applyImportedSyncPayload(plainSync);
      if (classifyMaamInput(text)) {
        const maam = await runMaamImport(text, password ?? "");
        return {
          ok: maam.ok,
          count: maam.addedAccounts + maam.updatedAccounts,
          error: maam.error,
          maam
        };
      }
      const res = store.importConfig(text);
      if (res.ok) {
        const nextActive = store.getAll().activeAccountId;
        if (nextActive) {
          void viewManager.activateAccount(nextActive);
        } else {
          viewManager.emitSnapshot();
        }
      }
      return { ...res, sessionsApplied: 0, cookies: 0 };
    }
  );
  import_electron9.ipcMain.handle("update:get-state", () => updateService.getState());
  import_electron9.ipcMain.handle("update:check", () => updateService.checkForUpdates(false));
  import_electron9.ipcMain.handle("update:download", () => updateService.downloadUpdate());
  import_electron9.ipcMain.on("update:install", () => updateService.installUpdate());
  import_electron9.ipcMain.on(
    "update:open-releases",
    (_e, url) => updateService.openReleasesPage(url)
  );
  import_electron9.ipcMain.on("context:account", (_e, accountId) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      showAccountContextMenu(mainWindow, store, viewManager, accountId);
    }
  });
  import_electron9.ipcMain.on("download:open", (_e, savePath) => {
    if (viewManager?.isKnownDownload(savePath)) void import_electron9.shell.openPath(savePath);
  });
  import_electron9.ipcMain.on("download:show", (_e, savePath) => {
    if (viewManager?.isKnownDownload(savePath)) import_electron9.shell.showItemInFolder(savePath);
  });
  import_electron9.ipcMain.handle(
    "toolbox:extract-page",
    (_e, accountId) => isLocked ? null : viewManager.extractPage(accountId)
  );
  import_electron9.ipcMain.handle("toolbox:capture-png", async (_e, accountId) => {
    if (isLocked) return { ok: false, error: "\u5E94\u7528\u5DF2\u9501\u5B9A" };
    const png = await viewManager.captureAccountPng(accountId);
    if (!png || !mainWindow) return { ok: false, error: "\u622A\u56FE\u5931\u8D25\uFF1A\u9875\u9762\u672A\u5C31\u7EEA" };
    const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const res = await import_electron9.dialog.showSaveDialog(mainWindow, {
      defaultPath: `ai-pro-screenshot-${stamp}.png`,
      filters: [{ name: "PNG \u56FE\u7247", extensions: ["png"] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, error: "\u5DF2\u53D6\u6D88" };
    try {
      import_node_fs6.default.writeFileSync(res.filePath, png);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u622A\u56FE\u4FDD\u5B58\u5931\u8D25" };
    }
    return { ok: true, path: res.filePath };
  });
  import_electron9.ipcMain.handle("toolbox:save-text", async (_e, defaultName, content) => {
    if (!mainWindow) return { ok: false, error: "\u7A97\u53E3\u672A\u5C31\u7EEA" };
    if (typeof content !== "string" || content.length > 32 * 1024 * 1024) {
      return { ok: false, error: "\u5BFC\u51FA\u5185\u5BB9\u8FC7\u5927" };
    }
    const safeName = import_node_path6.default.basename(String(defaultName || "ai-pro-export.txt")).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").trim() || "ai-pro-export.txt";
    const rawExt = safeName.split(".").pop() || "txt";
    const ext = /^[a-z0-9]{1,10}$/i.test(rawExt) ? rawExt : "txt";
    const res = await import_electron9.dialog.showSaveDialog(mainWindow, {
      defaultPath: safeName,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, error: "\u5DF2\u53D6\u6D88" };
    try {
      import_node_fs6.default.writeFileSync(res.filePath, content, "utf-8");
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u4FDD\u5B58\u5931\u8D25" };
    }
    return { ok: true, path: res.filePath };
  });
  import_electron9.ipcMain.handle("toolbox:ping-hosts", async (_e, hosts) => {
    const unique = [...new Set((hosts ?? []).filter((h) => /^[a-z0-9.-]+$/i.test(h)))].slice(0, 24);
    return Promise.all(
      unique.map(async (host) => {
        const started = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8e3);
        try {
          const res = await fetch(`https://${host}/`, {
            method: "HEAD",
            signal: controller.signal,
            redirect: "manual"
          });
          return { host, ok: true, latencyMs: Date.now() - started, status: res.status };
        } catch (err) {
          return {
            host,
            ok: false,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : "\u8BF7\u6C42\u5931\u8D25"
          };
        } finally {
          clearTimeout(timer);
        }
      })
    );
  });
  import_electron9.ipcMain.handle("toolbox:account-storage", () => viewManager.accountStorage());
  import_electron9.ipcMain.handle(
    "toolbox:clear-account-cache",
    (_e, accountId) => viewManager.clearAccountCache(accountId)
  );
  import_electron9.ipcMain.handle("toolbox:get-auto-start", () => {
    try {
      return import_electron9.app.getLoginItemSettings().openAtLogin;
    } catch {
      return false;
    }
  });
  import_electron9.ipcMain.handle("toolbox:set-auto-start", (_e, enabled) => {
    try {
      import_electron9.app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: false });
      return import_electron9.app.getLoginItemSettings().openAtLogin;
    } catch {
      return false;
    }
  });
  import_electron9.ipcMain.on("toolbox:open-external", (_e, url) => {
    if (isSafeExternalUrl(url)) void import_electron9.shell.openExternal(url);
  });
  import_electron9.ipcMain.on("toolbox:clipboard-write", (_e, text) => import_electron9.clipboard.writeText(text ?? ""));
  import_electron9.ipcMain.handle("bridge:status", () => browserBridge.status());
  import_electron9.ipcMain.handle(
    "bridge:update",
    (_e, patch) => browserBridge.update(patch ?? {})
  );
  import_electron9.ipcMain.handle("bridge:ensure-key", () => browserBridge.ensurePairingKey());
  import_electron9.ipcMain.handle("bridge:regenerate-key", () => browserBridge.regeneratePairingKey());
  import_electron9.ipcMain.handle("bridge:prepare-extension", () => browserBridge.prepareExtensionDir());
  import_electron9.ipcMain.handle("bridge:open-extension-dir", async () => {
    const dir = browserBridge.status().extensionDir;
    if (!dir) return { ok: false, error: "\u5C1A\u672A\u51C6\u5907\u6269\u5C55\u76EE\u5F55" };
    const error = await import_electron9.shell.openPath(dir);
    return error ? { ok: false, error } : { ok: true };
  });
  import_electron9.ipcMain.handle("im:list", () => imChannels.list());
  import_electron9.ipcMain.handle("im:add", (_e, draft) => imChannels.add(draft));
  import_electron9.ipcMain.handle(
    "im:update",
    (_e, id, patch) => imChannels.update(id, patch ?? {})
  );
  import_electron9.ipcMain.handle("im:remove", (_e, id) => imChannels.remove(id));
  const autoBackupDir = () => import_node_path6.default.join(import_electron9.app.getPath("userData"), "auto-backups");
  import_electron9.ipcMain.handle("toolbox:auto-backup-now", () => {
    try {
      const dir = autoBackupDir();
      import_node_fs6.default.mkdirSync(dir, { recursive: true });
      const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const file = import_node_path6.default.join(dir, `ai-pro-config-${stamp}.json`);
      import_node_fs6.default.writeFileSync(file, store.exportConfig(), "utf-8");
      const files = import_node_fs6.default.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ f, at: import_node_fs6.default.statSync(import_node_path6.default.join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
      for (const old of files.slice(7)) import_node_fs6.default.unlinkSync(import_node_path6.default.join(dir, old.f));
      return { ok: true, path: file };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u81EA\u52A8\u5907\u4EFD\u5931\u8D25" };
    }
  });
  import_electron9.ipcMain.handle("toolbox:list-auto-backups", () => {
    try {
      const dir = autoBackupDir();
      if (!import_node_fs6.default.existsSync(dir)) return [];
      return import_node_fs6.default.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => {
        const full = import_node_path6.default.join(dir, f);
        const st = import_node_fs6.default.statSync(full);
        return { name: f, path: full, at: st.mtimeMs, size: st.size };
      }).sort((a, b) => b.at - a.at);
    } catch {
      return [];
    }
  });
  import_electron9.ipcMain.handle("toolbox:restore-auto-backup", (_e, filePath) => {
    try {
      const dir = autoBackupDir();
      const resolved = import_node_path6.default.resolve(filePath);
      if (!resolved.startsWith(import_node_path6.default.resolve(dir) + import_node_path6.default.sep)) {
        return { ok: false, error: "\u53EA\u80FD\u6062\u590D\u81EA\u52A8\u5907\u4EFD\u76EE\u5F55\u5185\u7684\u6587\u4EF6" };
      }
      const res = store.importConfig(import_node_fs6.default.readFileSync(resolved, "utf-8"));
      if (res.ok) {
        const nextActive = store.getAll().activeAccountId;
        if (nextActive) void viewManager.activateAccount(nextActive);
        else viewManager.emitSnapshot();
      }
      return res;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "\u6062\u590D\u5931\u8D25" };
    }
  });
  import_electron9.ipcMain.on("window:minimize", () => mainWindow?.minimize());
  import_electron9.ipcMain.on("window:toggle-maximize", () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  import_electron9.ipcMain.on("window:close", () => mainWindow?.close());
}
var gotSingleInstanceLock = import_electron9.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  import_electron9.app.quit();
} else {
  import_electron9.app.on("second-instance", () => showMainWindow());
  import_electron9.app.on("activate", () => {
    if (mainWindow && !mainWindow.isDestroyed()) showMainWindow();
  });
  import_electron9.app.whenReady().then(() => {
    registerIpcHandlers();
    createWindow();
  });
  let cacheClearedOnQuit = false;
  import_electron9.app.on("before-quit", (event) => {
    viewManager?.flushSession();
    store?.flushPersist();
    if (!cacheClearedOnQuit && store?.getSettings().minimalCache !== false && viewManager) {
      event.preventDefault();
      cacheClearedOnQuit = true;
      const timeout = new Promise((r) => setTimeout(r, 3e3));
      void Promise.race([viewManager.clearAllCaches(), timeout]).finally(() => import_electron9.app.quit());
      return;
    }
    isQuitting = true;
    if (powerBlockerId !== null) {
      try {
        if (import_electron9.powerSaveBlocker.isStarted(powerBlockerId)) {
          import_electron9.powerSaveBlocker.stop(powerBlockerId);
        }
      } catch {
      }
      powerBlockerId = null;
    }
    import_electron9.globalShortcut.unregisterAll();
    if (idleLockTimer) {
      clearInterval(idleLockTimer);
      idleLockTimer = null;
    }
    if (autoSyncTimer) clearInterval(autoSyncTimer);
    updateService?.dispose();
    void browserBridge?.dispose();
    viewManager?.dispose();
  });
  import_electron9.app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      import_electron9.app.quit();
    }
  });
}
//# sourceMappingURL=main.js.map
