"use strict";

// electron/passkeyGuardPreload.ts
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

// electron/passkeyGuardPreload.ts
try {
  void import_electron.webFrame.executeJavaScript(PASSKEY_GUARD_SCRIPT);
} catch {
}
//# sourceMappingURL=passkeyGuardPreload.js.map
