"use strict";

// electron/profileHookPreload.ts
var import_electron = require("electron");
var HOOK_SCRIPT = `(function(){try{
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
  void import_electron.webFrame.executeJavaScript(HOOK_SCRIPT);
} catch {
}
//# sourceMappingURL=profileHookPreload.js.map
