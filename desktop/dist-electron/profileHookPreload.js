"use strict";

// electron/profileHookPreload.ts
var import_electron = require("electron");
var HOOK_SCRIPT = `(function(){try{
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
try {
  void import_electron.webFrame.executeJavaScript(HOOK_SCRIPT);
} catch {
}
//# sourceMappingURL=profileHookPreload.js.map
