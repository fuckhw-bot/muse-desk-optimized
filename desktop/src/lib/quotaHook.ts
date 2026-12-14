/**
 * In-page quota network hook (2.0.6, muse-switcher model, MIT —
 * clean-room reimplementation, see NOTICE): wraps fetch/XHR at
 * preload (document-start) on muse.ai / hark.com, clones
 * quota-ish responses, recursively finds subscription.usage
 * (percentUsed/quotaStatus/state/resetsAt/topup) or Hark billing
 * daily/pool windows, and caches the reading in localStorage
 * __muse_cached_quota__ + window.__aiproCachedQuota, which the
 * quota probe reads. Also exposes __aiproTriggerQuota() which
 * replays the page's own subscription action / billing fetch.
 * Android twin: QuotaHook.java — keep the two scripts in sync.
 *
 * Muse trigger order: the page's own Turbopack runtime first
 * (turbopackQuota.ts — a raw Next-Action POST now answers 409
 * "action not found" without Next router state), raw POST only as
 * the last fallback.
 */
import { TURBOPACK_QUOTA_SCRIPT } from './turbopackQuota.ts';
export const QUOTA_HOOK_SCRIPT = `(function(){try{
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
var wd=['周日','周一','周二','周三','周四','周五','周六'][d.getDay()];
function p(v){return String(v).padStart(2,'0');}
return (d.getMonth()+1)+'月'+d.getDate()+'日 '+wd+' '+p(d.getHours())+':'+p(d.getMinutes())+' 重置';}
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
if(state==='UNLIMITED')return{label:(row||'无限额度')+(top?' · 附加 '+top:''),extra:extra};
if(used!=null){used=Math.max(0,Math.min(100,used));
extra.subscription.usage.percentUsed=used;
var label='剩余 '+Math.round(100-used)+'%（已用 '+Math.round(used)+'%）';
if(rs)label+=' · '+rs;if(top)label+=' · 附加 '+top;
return{label:label,extra:extra};}
if(row)return{label:row+(rs?' · '+rs:'')+(top?' · 附加 '+top:''),extra:extra};
if(qs==='DEPLETED')return{label:'已用尽',extra:extra};
if(qs==='LOW')return{label:'额度偏低',extra:extra};
if(state==='ACTIVE'||qs==='NORMAL')return{label:'额度充足',extra:extra};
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
var daily=win('daily','今日'),pool=win('pool','额度池');
if(daily)wins.push(daily);if(pool)wins.push(pool);
if(wins.length){
wins.sort(function(a,b){return b.used/b.limit-a.used/a.limit;});
var parts=wins.map(function(w){
var left=Math.max(0,Math.min(100,Math.round((1-w.used/w.limit)*100)));
return w.label+'剩余 '+left+'%（已用 '+fmtNum(w.used)+'/'+fmtNum(w.limit)+'）';});
var rs=fmtReset(wins[0].resetsAt);
var pct=Math.max(0,Math.min(100,wins[0].used/wins[0].limit*100));
return{label:parts.join(' · ')+(rs?' · '+rs:''),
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
if(credits!=null)return{label:'剩余额度 '+fmtNum(credits),extra:{remainingCredits:credits}};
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
// trigger if the cache is stale — the page may never call the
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

/**
 * Desktop-only bridge (NOT part of the Android twin script): the hook
 * publishes via window.AiProBridge.quotaResult, which only exists on
 * Android — on desktop every hook capture was silently dropped and
 * only a later page probe reading localStorage could surface it.
 * This installs AiProBridge in the page main world and forwards each
 * reading to the preload's isolated world via postMessage (the
 * preload relays it to the main process over IPC; the main process
 * re-validates the label). cachedAt carries when the hook captured
 * the reading so a cached label republished at page load does not
 * masquerade as a fresh one. Must run BEFORE QUOTA_HOOK_SCRIPT in
 * the same injection so the document-start cached publish is heard.
 */
export const DESKTOP_QUOTA_BRIDGE_SCRIPT = `(function(){try{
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

/**
 * Main-process trigger for the hook's own quota fetch. The hook only
 * self-triggers once, 3.5s after document-start — if the user was
 * still on the login page then (or logs in via SPA/popup without a
 * document reload), nothing ever replays the subscription/billing
 * fetch. The main process calls this after load and after a
 * logged-in verdict; `force` bypasses the hook's 60s throttle for
 * manual 重新检测.
 */
export function quotaTriggerScript(force: boolean, wait = false): string {
  return `(function(){try{`
    + `if(typeof window.__aiproTriggerQuota!=='function')return false;`
    + `var fired=window.__aiproTriggerQuota(${force ? 'true' : 'false'})===true;`
    + (wait
      ? `var p=window.__aiproQuotaTriggerPromise;`
        + `return fired&&p&&typeof p.then==='function'`
        + `?Promise.race([p,new Promise(function(r){`
        + `setTimeout(function(){r(false);},10000);})])`
        + `.then(function(){return true;},function(){return true;})`
        + `:fired;`
      : `return fired;`)
    + `}catch(e){return false;}})()`;
}
