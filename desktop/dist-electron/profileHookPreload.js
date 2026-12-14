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
if(!/(percentUsed|quotaStatus|usageRowValueLabel|topupLabel|topupRowValueLabel|"daily"|"pool"|remainingCredits)/.test(text))return null;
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
fetch('/',{method:'POST',credentials:'include',
headers:{'Next-Action':actionId,'Accept':'text/x-component',
'Content-Type':'text/plain;charset=UTF-8'},
body:'[{"includeAgreement":true}]'})
.then(function(r){return r.ok?r.text():'';})
.then(function(t){if(t&&window.__aiproScanQuota(t))
window.__aiproQuotaActionId=actionId;}).catch(function(){});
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
