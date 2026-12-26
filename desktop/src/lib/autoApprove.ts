/**
 * Auto-approve tool/permission prompts in account pages (叠号
 * autoApprove equivalent): when enabled, a watcher injected at
 * document-start scans for in-page consent cards (Muse/Hark tool
 * consent — upload/share/run/access requests with Allow/Deny) and
 * clicks the one-time allow button, so background accounts do not
 * stall waiting for a manual approval.
 *
 * Safety, deliberately stricter than 叠号's watcher:
 * - default OFF (AppSettings.autoApprove); device-local, never
 *   synced and stripped from imported configs, so a shared file or
 *   another device cannot turn it on here;
 * - https + top frame + known AI-platform hosts only (custom sites
 *   and external links a page navigates to are never auto-approved);
 * - danger text anywhere in the prompt (delete/logout/payment/
 *   password/credential/secret/card/…) blocks the click entirely —
 *   the prompt stays for the user, it is never auto-denied either;
 * - only one-time allow labels are clicked (本次允许/allow once/…);
 *   始终允许 / always-allow is never clicked, even if it is the
 *   only approve button;
 * - a prompt must look like an approval request AND have a reject
 *   button or be a modal; composer/nav/header areas are excluded;
 *   password/card/OTP inputs in the prompt block it;
 * - never on auth paths (login/oauth/signin/2fa/verify/…), never
 *   when the prompt carries no concrete request description beyond
 *   its buttons, and ambiguous short labels （允许/批准/allow/…)
 *   additionally need explicit permission-request context nearby
 *   （请求/权限/allow/permission/…); explicit one-time labels
 *   （本次允许/allow once) keep the behaviour above;
 * - per-button max 2 attempts (4s apart), max 20 clicks per page.
 *
 * Android twin: android/.../AutoApprove.java — keep scripts in sync.
 * test/autoApprove.test.mjs runs this script against a fake DOM.
 */
export const AUTO_APPROVE_WATCHER_SCRIPT = `(function(){try{
if(window.__aiproAutoApproveWatcher)return;window.__aiproAutoApproveWatcher=true;
if(location.protocol!=='https:'||window!==window.top)return;
var HOSTS=['muse.ai','museai.cc','musedam.cc','hark.com','chatgpt.com','claude.ai','gemini.google.com','grok.com','perplexity.ai','copilot.microsoft.com','poe.com','meta.ai','chat.deepseek.com','doubao.com','kimi.moonshot.cn','qianwen.com','yiyan.baidu.com','chatglm.cn','yuanbao.tencent.com','xinghuo.xfyun.cn','hailuoai.com','chat.stepfun.com'];
var host=(location.hostname||'').toLowerCase();
var hostOk=false;
for(var hi=0;hi<HOSTS.length;hi++){if(host===HOSTS[hi]||host.slice(-(HOSTS[hi].length+1))==='.'+HOSTS[hi]){hostOk=true;break;}}
if(!hostOk)return;
var DANGER=/删除|移除|注销|清空|退出登录|退出账户|确认退出|支付|付款|购买|订阅|充值|转账|密码|验证码|更改邮箱|停用|封禁|银行卡|信用卡|密钥|令牌|保险库|金库|钱包|vault|stripe|link checkout|secret|credential|password|passcode|otp|delete|remove|logout|log out|sign out|payment|purchase|billing|checkout|subscribe|charge|transfer|deactivate|reset account|credit card|card fill|api key|access token/i;
var PROMPT=/需要审核|授权|审批|权限|批准|请求允许|请求执行|需要你的允许|需要您的允许|需要确认|是否(?:允许|批准|授权|同意)|要允许|你的助手想要|助手想要|想(?:要|使用|访问|运行|执行|打开|上传|下载|读取|写入|查看|获取|调用|连接|发送|分享)|允许.{0,24}(?:此操作|此次|使用|运行|执行|访问|操作|工具|命令|浏览|上传|下载|读取|写入|修改|打开|连接|发送|调用|查看|获取|分享)|approve|approval|authorize|permission|wants to|would like to|asks? to|needs approval|needs\\s+review|allow\\s+.{0,32}\\bto\\b|allow\\s+.{0,24}(?:this|use|run|execute|access|tool|command|browser|upload|download|read|write|open|connect|send|share)/i;
var APPROVE=/^(?:本次允许|仅允许一次|只允许一次|允许一次|允许|批准|同意(?:并继续)?|确认授权|确认允许|继续执行|allow once|allow this time|allow|approve once|approve|authorize|grant)(?:[\\s:：,，].{0,24})?$/i;
var ALWAYS=/始终|总是|永久|不再询问|记住此|always|permanent|remember/i;
var REJECT=/^(?:拒绝|不允许|不批准|取消|暂不|以后再说|deny|decline|reject|don't allow|do not allow|cancel|block|never|not now)(?:[\\s:：,，].{0,20})?$/i;
var AUTHPATH=/(?:^|[/_#.-])(?:login|oauth|signin|sign-in|2fa|mfa|totp|verify|verification|authenticate|authentication)(?:[/_#.-]|$)/i;
var AMBIG=/^(?:允许|批准|同意|确认|allow|approve|grant|authorize)$/i;
var CONTEXT=/请求|权限|授权|审批|需要你的允许|需要您的允许|permission|approval|authorize|authorization|request|allow/i;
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
function describe(txt,btns){
  var desc=txt;
  for(var pass=0;pass<btns.length+2;pass++){
    var before=desc;
    for(var i=0;i<btns.length;i++){
      var l=label(btns[i]);if(!l)continue;
      var esc=l.replace(/[.*+?^$\\{}()|[\\]\\\\]/g,'\\\\$&');
      desc=desc.replace(new RegExp('(^|\\\\s)'+esc+'\\\\s*$','i'),'$1');
    }
    if(desc===before)break;
  }
  return desc.replace(/\\s+/g,' ').trim();
}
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
              var desc=describe(txt,boxBtns);
              var cands=desc.replace(/\\s/g,'').length>=6
                ?boxBtns.filter(isApproveBtn).filter(function(x){
                   return !AMBIG.test(label(x))||CONTEXT.test(desc);})
                :[];
              if(cands.length){
                var once=cands.filter(function(x){return /本次|一次|once|this time/i.test(label(x));});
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
  if(AUTHPATH.test(location.pathname||'')||AUTHPATH.test(location.hash||''))return false;
  var btn=findTarget();if(!btn)return false;
  var rec=attempts.get(btn)||{n:0,at:0};var now=Date.now();
  if(rec.n>=2||now-rec.at<4000)return false;
  attempts.set(btn,{n:rec.n+1,at:now});totalClicks++;
  try{if(btn.focus)btn.focus({preventScroll:true});}catch(e){}
  btn.click();return true;
};
var timer=null;
var emptyScans=0;
var skipTicks=0;
function schedule(){
  // DOM changed: a prompt may have appeared — reset idle backoff.
  emptyScans=0;skipTicks=0;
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
setInterval(function(){
  if(window.__aiproAutoApprove!==true)return;
  // Idle backoff (叠号 v0.9.11 idle-polling lesson): the
  // MutationObserver above already reacts to DOM changes within
  // 250ms, so this interval is only a fallback. Empty scans back
  // off 1.2s -> 2.4s -> 6s -> 12s instead of scanning every
  // button in every open account page forever.
  if(skipTicks>0){skipTicks--;return;}
  if(window.__aiproScanAutoApprove()){emptyScans=0;skipTicks=0;return;}
  emptyScans++;
  skipTicks=emptyScans<=1?0:emptyScans===2?1:emptyScans===3?4:9;
  window.__aiproAutoApproveEmptyScans=emptyScans;
},1200);
if(window.__aiproAutoApprove===true)schedule();
}catch(e){}})()`;

/** Install the watcher with the current toggle state. The flag is
 *  set first so a page that already has the watcher (toggle flipped
 *  live) just re-scans; the watcher itself is install-once. */
export function autoApproveScript(enabled: boolean): string {
  return `window.__aiproAutoApprove=${enabled ? 'true' : 'false'};`
    + AUTO_APPROVE_WATCHER_SCRIPT
    + ';if(window.__aiproScanAutoApprove)window.__aiproScanAutoApprove();';
}

/** Live toggle for already-open pages: flip the flag, scan once. */
export function autoApproveSetScript(enabled: boolean): string {
  return `(function(){try{window.__aiproAutoApprove=${enabled ? 'true' : 'false'};`
    + `if(window.__aiproAutoApprove&&window.__aiproScanAutoApprove)`
    + `window.__aiproScanAutoApprove();}catch(e){}})()`;
}
