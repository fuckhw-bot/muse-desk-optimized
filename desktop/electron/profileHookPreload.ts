import { webFrame } from 'electron';

/**
 * Document-start identity hook for account views (mirrors Android's
 * IDENTITY_HOOK_SCRIPT, with desktop-side hardening). It only COLLECTS
 * avatar URL + display name from API JSON into page memory, with a
 * timestamp. Nothing is applied until the main process confirms login via
 * the DOM/URL probe, the value is fresher than the last not-logged-in
 * verdict, and the candidate passes lib/profileValidation.ts.
 *
 * Hardening vs. scanning every response: identity is only collected from
 * endpoints that look like profile/me/account/user/session APIs. Scanning
 * arbitrary JSON meant the first "avatar"/"picture"/"display_name" in any
 * conversation payload (another participant, an attachment thumbnail)
 * could become the account identity. File/placeholder avatar URLs are
 * also refused here; the main-process validator re-checks everything.
 * Responses are never modified; scanning is capped and fully try/caught.
 */
const HOOK_SCRIPT = `(function(){try{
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
  // Main-world injection at preload time ≈ document-start, before the
  // app's own API calls resolve.
  void webFrame.executeJavaScript(HOOK_SCRIPT);
} catch {
  // Non-fatal: DOM extraction strategies still apply after login.
}
