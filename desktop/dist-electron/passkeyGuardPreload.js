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

// electron/passkeyGuardPreload.ts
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
//# sourceMappingURL=passkeyGuardPreload.js.map
