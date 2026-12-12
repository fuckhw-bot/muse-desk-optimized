import { webFrame } from 'electron';

/**
 * Document-start identity hook for account views (mirrors Android's
 * IDENTITY_HOOK_SCRIPT). It only COLLECTS avatar URL + display name
 * from API JSON into page memory, with a timestamp. Nothing is applied
 * until the main process confirms login via the DOM/URL probe and the
 * value is fresher than the last not-logged-in verdict
 * (see lib/loginState.ts isHookValueFresh). Responses are never
 * modified; scanning is capped and fully try/caught.
 */
const HOOK_SCRIPT = `(function(){try{
  if(window.__aiproHooked)return;window.__aiproHooked=true;
  function scan(t){try{
    if(!t||t.length>600000)return;
    var m=t.match(/"(?:avatar_url|avatarUrl|profile_pic_url|profilePictureUrl|picture|avatar)"\\s*:\\s*"(https?:[^"\\\\]+)"/);
    if(m){window.__aiproAvatar=m[1].replace(/\\\\\\//g,'/');window.__aiproIdentityAt=Date.now();}
    var n=t.match(/"(?:display_name|displayName|full_name|fullName)"\\s*:\\s*"([^"\\\\]{1,40})"/);
    if(n){window.__aiproName=n[1];window.__aiproIdentityAt=Date.now();}
  }catch(e){}}
  var of=window.fetch;
  if(of){window.fetch=function(){var p=of.apply(this,arguments);
    p.then(function(r){try{r.clone().text().then(scan).catch(function(){});}catch(e){}}).catch(function(){});
    return p;};}
  var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(){this.__aiproUrl=arguments[1];return ox.apply(this,arguments);};
  XMLHttpRequest.prototype.send=function(){var x=this;
    x.addEventListener('load',function(){try{scan(x.responseText);}catch(e){}});
    return os.apply(this,arguments);};
}catch(e){}})()`;

try {
  // Main-world injection at preload time ≈ document-start, before the
  // app's own API calls resolve.
  void webFrame.executeJavaScript(HOOK_SCRIPT);
} catch {
  // Non-fatal: DOM extraction strategies still apply after login.
}
