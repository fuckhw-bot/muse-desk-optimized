"use strict";

// electron/profileHookPreload.ts
var import_electron = require("electron");

// src/lib/passkeyGuard.ts
var PASSKEY_GUARD_SCRIPT = `(function(){try{
  if(window.__aiproPasskeyGuarded)return;window.__aiproPasskeyGuarded=true;
  var creds=navigator&&navigator.credentials;
  if(!creds||typeof creds.get!=='function')return;
  function isConditional(o){return !!(o&&o.mediation==='conditional'&&o.publicKey);}
  function blocked(){return Promise.reject(new DOMException(
    'Passkey autofill (conditional mediation) is disabled in AI Pro; use password login or the explicit passkey button.',
    'NotAllowedError'));}
  var origGet=creds.get.bind(creds);
  creds.get=function(options){
    if(isConditional(options))return blocked();
    return origGet.apply(null,arguments);
  };
  if(typeof creds.create==='function'){
    var origCreate=creds.create.bind(creds);
    creds.create=function(options){
      if(isConditional(options))return blocked();
      return origCreate.apply(null,arguments);
    };
  }
  var PKC=window.PublicKeyCredential;
  if(PKC){
    if(typeof PKC.isConditionalMediationAvailable==='function'){
      PKC.isConditionalMediationAvailable=function(){return Promise.resolve(false);};
    }
    if(typeof PKC.getClientCapabilities==='function'){
      var origCaps=PKC.getClientCapabilities.bind(PKC);
      PKC.getClientCapabilities=function(){
        return origCaps.apply(null,arguments).then(function(caps){
          try{
            if(caps&&typeof caps==='object'){
              if('conditionalGet' in caps)caps.conditionalGet=false;
              if('conditionalCreate' in caps)caps.conditionalCreate=false;
            }
          }catch(e){}
          return caps;
        });
      };
    }
  }
}catch(e){}})()`;

// src/lib/identityHook.ts
var IDENTITY_HOOK_SCRIPT = `(function(){try{
  if(/(^|.)(challenges.cloudflare.com|hcaptcha.com|recaptcha.net)$/i.test(globalThis.location?.hostname || ''))return;
  if(window.__aiproHooked)return;window.__aiproHooked=true;
  var IDENTITY_URL=/(^|[\\/._-])(me|profile|account|accounts|user|users|session|auth|whoami|current[-_]?user|userinfo)([\\/._?#-]|$)/i;
  var BAD_AVATAR=/\\.(md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|csv|json|svg)([?#]|$)|attachment|placeholder|default[-_/]?(avatar|profile|user)|(^|[/_-])file[-_]?icon/i;
  function isIdentityUrl(u){try{return IDENTITY_URL.test(String(u||''));}catch(e){return false;}}
  function scan(url,t){try{
    if(!t||t.length>600000||!isIdentityUrl(url))return;
    var m=t.match(/"(?:avatar_url|avatarUrl|profile_pic_url|profilePictureUrl|picture|avatar)"\\s*:\\s*"(https?:[^"\\\\]+)"/);
    if(m){var src=m[1].replace(/\\\\\\//g,'/');if(!BAD_AVATAR.test(src)){window.__aiproAvatar=src;window.__aiproIdentityAt=Date.now();}}
    var n=t.match(/"(?:display_name|displayName|full_name|fullName)"\\s*:\\s*"([^"\\\\]{1,40})"/);
    if(n){window.__aiproName=n[1];window.__aiproIdentityAt=Date.now();}
    var em=t.match(/"email"\\s*:\\s*"([^"\\\\\\s@]{1,64}@[^"\\\\\\s@]{1,64}\\.[^"\\\\\\s@]{2,24})"/i);
    if(em){window.__aiproEmail=em[1];window.__aiproIdentityAt=Date.now();}
  }catch(e){}}
  var of=window.fetch;
  if(of){window.fetch=function(){var reqUrl='';try{reqUrl=typeof arguments[0]==='string'?arguments[0]:(arguments[0]&&arguments[0].url)||'';}catch(e){}
    var p=of.apply(this,arguments);
    if(isIdentityUrl(reqUrl)){p.then(function(r){try{r.clone().text().then(function(t){scan(reqUrl,t);}).catch(function(){});}catch(e){}}).catch(function(){});}
    return p;};}
  var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(){this.__aiproUrl=arguments[1];return ox.apply(this,arguments);};
  XMLHttpRequest.prototype.send=function(){var x=this;
    if(isIdentityUrl(x.__aiproUrl)){x.addEventListener('load',function(){try{scan(x.__aiproUrl,x.responseText);}catch(e){}});}
    return os.apply(this,arguments);};
}catch(e){}})()`;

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
function timezoneOverrideScript(timezone) {
  const tz = parseAccountTimezone(timezone);
  if (!tz) return "";
  return `(function(){try{
var TZ=${JSON.stringify(tz)};
if(window.__aiproTimezone===TZ)return;
var NativeDate=window.Date,NativeIntl=window.Intl;
if(!NativeDate||!NativeIntl||!NativeIntl.DateTimeFormat)return;
var NativeDTF=NativeIntl.DateTimeFormat;
try{new NativeDTF('en-US',{timeZone:TZ});}catch(e){return;}
window.__aiproTimezone=TZ;
var partsFmt=new NativeDTF('en-US',{timeZone:TZ,year:'numeric',month:'2-digit',
day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
var nativeFormatToParts=NativeDTF.prototype.formatToParts;
var nativeValueOf=NativeDate.prototype.valueOf;
function wallParts(ms){
var parts=nativeFormatToParts.call(partsFmt,new NativeDate(ms));
var o={year:1970,month:1,day:1,hour:0,minute:0,second:0};
for(var i=0;i<parts.length;i++){var p=parts[i];
if(p.type==='year')o.year=+p.value;else if(p.type==='month')o.month=+p.value;
else if(p.type==='day')o.day=+p.value;else if(p.type==='hour')o.hour=(+p.value)%24;
else if(p.type==='minute')o.minute=+p.value;else if(p.type==='second')o.second=+p.value;}
return o;}
function offsetMinutes(ms){
if(!isFinite(ms))return 0;
var w=wallParts(ms);
var wallUtc=NativeDate.UTC(w.year,w.month-1,w.day,w.hour,w.minute,w.second);
return Math.round((Math.floor(ms/1000)*1000-wallUtc)/60000);}
function shifted(d){
var ms=nativeValueOf.call(d);
if(!isFinite(ms))return null;
return new NativeDate(ms-offsetMinutes(ms)*60000);}
var WrappedDTF=function(locales,options){
var opts=(!options||typeof options!=='object')?{timeZone:TZ}
:(options.timeZone===undefined?Object.assign({},options,{timeZone:TZ}):options);
return new.target?new NativeDTF(locales,opts):NativeDTF(locales,opts);};
WrappedDTF.prototype=NativeDTF.prototype;
WrappedDTF.supportedLocalesOf=NativeDTF.supportedLocalesOf.bind(NativeDTF);
try{Object.defineProperty(NativeIntl,'DateTimeFormat',
{configurable:true,writable:true,value:WrappedDTF});}catch(e){}
var dp=NativeDate.prototype;
dp.getTimezoneOffset=function(){var ms=nativeValueOf.call(this);
return isFinite(ms)?offsetMinutes(ms):NaN;};
var getters={getFullYear:'getUTCFullYear',getMonth:'getUTCMonth',
getDate:'getUTCDate',getDay:'getUTCDay',getHours:'getUTCHours',
getMinutes:'getUTCMinutes',getSeconds:'getUTCSeconds',
getMilliseconds:'getUTCMilliseconds'};
for(var local in getters){(function(local,utc){
var nativeUtc=NativeDate.prototype[utc];
dp[local]=function(){var s=shifted(this);
return s?nativeUtc.call(s):NaN;};})(local,getters[local]);}
}catch(e){}})()`;
}

// src/lib/autoApprove.ts
var AUTO_APPROVE_WATCHER_SCRIPT = `(function(){try{
if(window.__aiproAutoApproveWatcher)return;window.__aiproAutoApproveWatcher=true;
if(location.protocol!=='https:'||window!==window.top)return;
var HOSTS=['muse.ai','museai.cc','musedam.cc','hark.com','chatgpt.com','claude.ai','gemini.google.com','grok.com','perplexity.ai','copilot.microsoft.com','poe.com','meta.ai','chat.deepseek.com','doubao.com','kimi.moonshot.cn','qianwen.com','yiyan.baidu.com','chatglm.cn','yuanbao.tencent.com','xinghuo.xfyun.cn','hailuoai.com','chat.stepfun.com'];
var host=(location.hostname||'').toLowerCase();
var hostOk=false;
for(var hi=0;hi<HOSTS.length;hi++){if(host===HOSTS[hi]||host.slice(-(HOSTS[hi].length+1))==='.'+HOSTS[hi]){hostOk=true;break;}}
if(!hostOk)return;
var DANGER=/\u5220\u9664|\u79FB\u9664|\u6CE8\u9500|\u6E05\u7A7A|\u9000\u51FA\u767B\u5F55|\u9000\u51FA\u8D26\u6237|\u786E\u8BA4\u9000\u51FA|\u652F\u4ED8|\u4ED8\u6B3E|\u8D2D\u4E70|\u8BA2\u9605|\u5145\u503C|\u8F6C\u8D26|\u5BC6\u7801|\u9A8C\u8BC1\u7801|\u66F4\u6539\u90AE\u7BB1|\u505C\u7528|\u5C01\u7981|\u94F6\u884C\u5361|\u4FE1\u7528\u5361|\u5BC6\u94A5|\u4EE4\u724C|secret|credential|password|passcode|otp|delete|remove|logout|log out|sign out|payment|purchase|billing|checkout|subscribe|charge|transfer|deactivate|reset account|credit card|card fill|api key|access token/i;
var PROMPT=/\u6388\u6743|\u5BA1\u6279|\u6743\u9650|\u6279\u51C6|\u8BF7\u6C42\u5141\u8BB8|\u8BF7\u6C42\u6267\u884C|\u9700\u8981\u4F60\u7684\u5141\u8BB8|\u9700\u8981\u60A8\u7684\u5141\u8BB8|\u9700\u8981\u786E\u8BA4|\u662F\u5426(?:\u5141\u8BB8|\u6279\u51C6|\u6388\u6743|\u540C\u610F)|\u8981\u5141\u8BB8|\u4F60\u7684\u52A9\u624B\u60F3\u8981|\u52A9\u624B\u60F3\u8981|\u60F3(?:\u8981|\u4F7F\u7528|\u8BBF\u95EE|\u8FD0\u884C|\u6267\u884C|\u6253\u5F00|\u4E0A\u4F20|\u4E0B\u8F7D|\u8BFB\u53D6|\u5199\u5165|\u67E5\u770B|\u83B7\u53D6|\u8C03\u7528|\u8FDE\u63A5|\u53D1\u9001|\u5206\u4EAB)|\u5141\u8BB8.{0,24}(?:\u6B64\u64CD\u4F5C|\u6B64\u6B21|\u4F7F\u7528|\u8FD0\u884C|\u6267\u884C|\u8BBF\u95EE|\u64CD\u4F5C|\u5DE5\u5177|\u547D\u4EE4|\u6D4F\u89C8|\u4E0A\u4F20|\u4E0B\u8F7D|\u8BFB\u53D6|\u5199\u5165|\u4FEE\u6539|\u6253\u5F00|\u8FDE\u63A5|\u53D1\u9001|\u8C03\u7528|\u67E5\u770B|\u83B7\u53D6|\u5206\u4EAB)|approve|approval|authorize|permission|wants to|would like to|asks? to|needs approval|allow\\s+.{0,32}\\bto\\b|allow\\s+.{0,24}(?:this|use|run|execute|access|tool|command|browser|upload|download|read|write|open|connect|send|share)/i;
var APPROVE=/^(?:\u672C\u6B21\u5141\u8BB8|\u4EC5\u5141\u8BB8\u4E00\u6B21|\u53EA\u5141\u8BB8\u4E00\u6B21|\u5141\u8BB8\u4E00\u6B21|\u5141\u8BB8|\u6279\u51C6|\u540C\u610F(?:\u5E76\u7EE7\u7EED)?|\u786E\u8BA4\u6388\u6743|\u786E\u8BA4\u5141\u8BB8|\u7EE7\u7EED\u6267\u884C|allow once|allow this time|allow|approve once|approve|authorize|grant)(?:[\\s:\uFF1A,\uFF0C].{0,24})?$/i;
var ALWAYS=/\u59CB\u7EC8|\u603B\u662F|\u6C38\u4E45|\u4E0D\u518D\u8BE2\u95EE|\u8BB0\u4F4F\u6B64|always|permanent|remember/i;
var REJECT=/^(?:\u62D2\u7EDD|\u4E0D\u5141\u8BB8|\u4E0D\u6279\u51C6|\u53D6\u6D88|\u6682\u4E0D|\u4EE5\u540E\u518D\u8BF4|deny|decline|reject|don't allow|do not allow|cancel|block|never|not now)(?:[\\s:\uFF1A,\uFF0C].{0,20})?$/i;
var MODAL='[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog,[class*="permission" i],[class*="approval" i],[class*="approve" i],[class*="authorize" i],[class*="consent" i],[data-testid*="approv" i],[data-testid*="permiss" i]';
var attempts=new WeakMap();var totalClicks=0;var MAX_CLICKS=20;
function label(b){return ((b.innerText||b.textContent||b.getAttribute('aria-label')||'')+'').replace(/\\s+/g,' ').trim();}
function visible(el){
  if(!el||!el.isConnected)return false;
  var r=el.getBoundingClientRect();if(r.width<16||r.height<14)return false;
  var cur=el;
  for(var d=0;cur&&cur.nodeType===1&&d<8;d++){
    try{var st=getComputedStyle(cur);
      if(st.display==='none'||st.visibility==='hidden')return false;
      var op=parseFloat(st.opacity);if(!isNaN(op)&&op<0.05)return false;
    }catch(e){}
    cur=cur.parentElement;
  }
  return true;
}
function actionable(b){
  if(!visible(b)||b.disabled||b.getAttribute('aria-disabled')==='true')return false;
  if(b.closest&&b.closest('nav,aside,header'))return false;
  return true;
}
function isApproveBtn(b){var l=label(b);return APPROVE.test(l)&&!ALWAYS.test(l)&&!REJECT.test(l)&&!DANGER.test(l);}
function findTarget(){
  try{
    var all=document.querySelectorAll('button,[role="button"]');
    for(var i=0;i<all.length;i++){
      var b=all[i];
      if(!actionable(b)||!isApproveBtn(b))continue;
      var cur=b.parentElement;
      for(var step=0;step<7&&cur&&cur!==document.body&&cur!==document.documentElement;step++){
        if(cur.tagName==='NAV'||cur.tagName==='ASIDE'||cur.tagName==='HEADER')break;
        var isModal=false;
        try{isModal=!!(cur.matches&&cur.matches(MODAL));}catch(e){}
        if(!isModal&&cur.querySelector&&cur.querySelector('textarea,[contenteditable="true"]'))break;
        if(cur.querySelector&&cur.querySelector('input[type="password"],input[autocomplete*="cc-"],input[autocomplete="one-time-code"]'))break;
        var txt=(cur.innerText||cur.textContent||'').trim();
        if(txt.length>2200)break;
        if(txt.length>=6){
          if(DANGER.test(txt))break;
          if(PROMPT.test(txt)){
            var boxBtns=Array.prototype.filter.call(
              cur.querySelectorAll('button,[role="button"]'),actionable);
            var hasReject=boxBtns.some(function(x){return REJECT.test(label(x));});
            if(hasReject||isModal){
              var cands=boxBtns.filter(isApproveBtn);
              if(cands.length){
                var once=cands.filter(function(x){return /\u672C\u6B21|\u4E00\u6B21|once|this time/i.test(label(x));});
                return once[0]||cands[0];
              }
            }
          }
        }
        cur=cur.parentElement;
      }
    }
  }catch(e){}
  return null;
}
window.__aiproScanAutoApprove=function(){
  if(window.__aiproAutoApprove!==true||totalClicks>=MAX_CLICKS)return false;
  var btn=findTarget();if(!btn)return false;
  var rec=attempts.get(btn)||{n:0,at:0};var now=Date.now();
  if(rec.n>=2||now-rec.at<4000)return false;
  attempts.set(btn,{n:rec.n+1,at:now});totalClicks++;
  btn.click();return true;
};
var timer=null;
function schedule(){
  if(window.__aiproAutoApprove!==true||timer)return;
  timer=setTimeout(function(){timer=null;window.__aiproScanAutoApprove();},250);
}
function startObserver(){
  try{
    if(!document.documentElement)return;
    new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});
  }catch(e){}
}
if(document.documentElement)startObserver();
else document.addEventListener('DOMContentLoaded',startObserver,{once:true});
setInterval(function(){if(window.__aiproAutoApprove===true)window.__aiproScanAutoApprove();},1200);
if(window.__aiproAutoApprove===true)schedule();
}catch(e){}})()`;
function autoApproveScript(enabled) {
  return `window.__aiproAutoApprove=${enabled ? "true" : "false"};` + AUTO_APPROVE_WATCHER_SCRIPT + ";if(window.__aiproScanAutoApprove)window.__aiproScanAutoApprove();";
}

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

// electron/profileHookPreload.ts
try {
  void import_electron.webFrame.executeJavaScript(PASSKEY_GUARD_SCRIPT);
} catch {
}
try {
  const arg = (process.argv || []).find((a) => a.startsWith("--aipro-timezone="));
  const tz = arg ? arg.slice("--aipro-timezone=".length) : "";
  const script = tz ? timezoneOverrideScript(tz) : "";
  if (script) void import_electron.webFrame.executeJavaScript(script);
} catch {
}
try {
  let enabled = (process.argv || []).includes("--aipro-auto-approve=1");
  try {
    const current = import_electron.ipcRenderer.sendSync("settings:auto-approve");
    if (typeof current === "boolean") enabled = current;
  } catch {
  }
  void import_electron.webFrame.executeJavaScript(autoApproveScript(enabled));
} catch {
}
try {
  void import_electron.webFrame.executeJavaScript(IDENTITY_HOOK_SCRIPT);
} catch {
}
try {
  const host = (globalThis.location?.hostname || "").toLowerCase();
  if (/(^|\.)(muse\.ai|hark\.com)$/.test(host)) {
    globalThis.addEventListener?.("message", (event) => {
      try {
        if (event.origin !== globalThis.location?.origin) return;
        const payload = event.data?.__aiproQuotaResult;
        if (typeof payload !== "string" || payload.length > 2e3) return;
        import_electron.ipcRenderer.send("account:quota-hook", payload);
      } catch {
      }
    });
  }
  void import_electron.webFrame.executeJavaScript(
    `${DESKTOP_QUOTA_BRIDGE_SCRIPT};${QUOTA_HOOK_SCRIPT}`
  );
} catch {
}
try {
  if (!/(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net)$/i.test(globalThis.location?.hostname || "")) {
    const startedAt = Date.now();
    let lastSent = 0;
    let pending = false;
    const MESSAGE_HINT = /message|assistant|response|reply|bubble|markdown|prose|chat-turn|model-response/i;
    const send = () => {
      const now = Date.now();
      if (now - lastSent < 15e3) {
        if (!pending) {
          pending = true;
          setTimeout(() => {
            pending = false;
            send();
          }, 15e3 - (now - lastSent));
        }
        return;
      }
      lastSent = now;
      try {
        import_electron.ipcRenderer.send("account:page-activity");
      } catch {
      }
    };
    const looksLikeReply = (node) => {
      const el = node;
      if (!el || typeof el !== "object" || !el.getBoundingClientRect) return false;
      if (el.closest('textarea, input, [contenteditable="true"], nav, header, [role="menu"], [role="dialog"]')) {
        return false;
      }
      const text = (el.textContent || "").trim();
      if (text.length < 24) return false;
      const hint = `${el.className || ""} ${el.getAttribute("data-testid") || ""} ${el.getAttribute("role") || ""}`;
      if (MESSAGE_HINT.test(hint)) return true;
      const r = el.getBoundingClientRect();
      return r.width > 200 && r.height > 24 && text.length > 60;
    };
    const start = () => {
      const doc = globalThis.document;
      if (!doc?.documentElement) return;
      const observer = new globalThis.MutationObserver((mutations) => {
        if (Date.now() - startedAt < 8e3) return;
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (looksLikeReply(node)) {
              send();
              return;
            }
          }
        }
      });
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    };
    const doc0 = globalThis.document;
    if (doc0?.readyState === "loading") {
      doc0.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
  }
} catch {
}
//# sourceMappingURL=profileHookPreload.js.map
