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

// electron/profileHookPreload.ts
try {
  void import_electron.webFrame.executeJavaScript(PASSKEY_GUARD_SCRIPT);
} catch {
}
try {
  void import_electron.webFrame.executeJavaScript(IDENTITY_HOOK_SCRIPT);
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
