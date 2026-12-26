package cc.musedesk.android;

/**
 * Auto-approve tool/permission prompts in account pages (叠号
 * autoApprove equivalent): when enabled, a watcher injected at
 * page-start scans for in-page consent cards
 * (Muse/Hark tool consent — upload/share/run/access requests with
 * Allow/Deny) and clicks the one-time allow button, so background
 * accounts do not stall waiting for a manual approval.
 *
 * Safety, deliberately stricter than 叠号's watcher:
 * - default OFF (prefs "autoApprove"); device-local only, never
 *   synced, so another device cannot turn it on here;
 * - https + top frame + known AI-platform hosts only (custom sites
 *   and external links a page navigates to are never auto-approved);
 * - danger text anywhere in the prompt (delete/logout/payment/
 *   password/credential/secret/card/…) blocks the click entirely —
 *   the prompt stays for the user, it is never auto-denied either;
 * - only one-time allow labels are clicked; 始终允许 /
 *   always-allow is never clicked, even as the only approve button;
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
 * Desktop twin: desktop/src/lib/autoApprove.ts — keep in sync.
 */
final class AutoApprove {
    private AutoApprove() { }

    static final String PREF_KEY = "autoApprove";

    /** Install the watcher with the current toggle state. */
    static String script(boolean enabled) {
        return "window.__aiproAutoApprove=" + enabled + ";" + WATCHER
                + ";if(window.__aiproScanAutoApprove)"
                + "window.__aiproScanAutoApprove();";
    }

    /** Live toggle for already-open pages: flip the flag, scan once. */
    static String setScript(boolean enabled) {
        return "(function(){try{window.__aiproAutoApprove=" + enabled + ";"
                + "if(window.__aiproAutoApprove&&window.__aiproScanAutoApprove)"
                + "window.__aiproScanAutoApprove();}catch(e){}})()";
    }

    private static final String WATCHER =
            "(function(){try{\n"
            + "if(window.__aiproAutoApproveWatcher)return;window.__aiproAutoApproveWatcher=true;\n"
            + "if(location.protocol!=='https:'||window!==window.top)return;\n"
            + "var HOSTS=['muse.ai','museai.cc','musedam.cc','hark.com','chatgpt.com','claude.ai','gemini.google.com','grok.com','perplexity.ai','copilot.microsoft.com','poe.com','meta.ai','chat.deepseek.com','doubao.com','kimi.moonshot.cn','qianwen.com','yiyan.baidu.com','chatglm.cn','yuanbao.tencent.com','xinghuo.xfyun.cn','hailuoai.com','chat.stepfun.com'];\n"
            + "var host=(location.hostname||'').toLowerCase();\n"
            + "var hostOk=false;\n"
            + "for(var hi=0;hi<HOSTS.length;hi++){if(host===HOSTS[hi]||host.slice(-(HOSTS[hi].length+1))==='.'+HOSTS[hi]){hostOk=true;break;}}\n"
            + "if(!hostOk)return;\n"
            + "var DANGER=/删除|移除|注销|清空|退出登录|退出账户|确认退出|支付|付款|购买|订阅|充值|转账|密码|验证码|更改邮箱|停用|封禁|银行卡|信用卡|密钥|令牌|保险库|金库|钱包|vault|stripe|link checkout|secret|credential|password|passcode|otp|delete|remove|logout|log out|sign out|payment|purchase|billing|checkout|subscribe|charge|transfer|deactivate|reset account|credit card|card fill|api key|access token/i;\n"
            + "var PROMPT=/需要审核|授权|审批|权限|批准|请求允许|请求执行|需要你的允许|需要您的允许|需要确认|是否(?:允许|批准|授权|同意)|要允许|你的助手想要|助手想要|想(?:要|使用|访问|运行|执行|打开|上传|下载|读取|写入|查看|获取|调用|连接|发送|分享)|允许.{0,24}(?:此操作|此次|使用|运行|执行|访问|操作|工具|命令|浏览|上传|下载|读取|写入|修改|打开|连接|发送|调用|查看|获取|分享)|approve|approval|authorize|permission|wants to|would like to|asks? to|needs approval|needs\\s+review|allow\\s+.{0,32}\\bto\\b|allow\\s+.{0,24}(?:this|use|run|execute|access|tool|command|browser|upload|download|read|write|open|connect|send|share)/i;\n"
            + "var APPROVE=/^(?:本次允许|仅允许一次|只允许一次|允许一次|允许|批准|同意(?:并继续)?|确认授权|确认允许|继续执行|allow once|allow this time|allow|approve once|approve|authorize|grant)(?:[\\s:：,，].{0,24})?$/i;\n"
            + "var ALWAYS=/始终|总是|永久|不再询问|记住此|always|permanent|remember/i;\n"
            + "var REJECT=/^(?:拒绝|不允许|不批准|取消|暂不|以后再说|deny|decline|reject|don't allow|do not allow|cancel|block|never|not now)(?:[\\s:：,，].{0,20})?$/i;\n"
            + "var AUTHPATH=/(?:^|[/_#.-])(?:login|oauth|signin|sign-in|2fa|mfa|totp|verify|verification|authenticate|authentication)(?:[/_#.-]|$)/i;\n"
            + "var AMBIG=/^(?:允许|批准|同意|确认|allow|approve|grant|authorize)$/i;\n"
            + "var CONTEXT=/请求|权限|授权|审批|需要你的允许|需要您的允许|permission|approval|authorize|authorization|request|allow/i;\n"
            + "var MODAL='[role=\"dialog\"],[role=\"alertdialog\"],[aria-modal=\"true\"],dialog,[class*=\"permission\" i],[class*=\"approval\" i],[class*=\"approve\" i],[class*=\"authorize\" i],[class*=\"consent\" i],[data-testid*=\"approv\" i],[data-testid*=\"permiss\" i]';\n"
            + "var attempts=new WeakMap();var totalClicks=0;var MAX_CLICKS=20;\n"
            + "function label(b){return ((b.innerText||b.textContent||b.getAttribute('aria-label')||'')+'').replace(/\\s+/g,' ').trim();}\n"
            + "function visible(el){\n"
            + "  if(!el||!el.isConnected)return false;\n"
            + "  var r=el.getBoundingClientRect();if(r.width<16||r.height<14)return false;\n"
            + "  var cur=el;\n"
            + "  for(var d=0;cur&&cur.nodeType===1&&d<8;d++){\n"
            + "    try{var st=getComputedStyle(cur);\n"
            + "      if(st.display==='none'||st.visibility==='hidden')return false;\n"
            + "      var op=parseFloat(st.opacity);if(!isNaN(op)&&op<0.05)return false;\n"
            + "    }catch(e){}\n"
            + "    cur=cur.parentElement;\n"
            + "  }\n"
            + "  return true;\n"
            + "}\n"
            + "function actionable(b){\n"
            + "  if(!visible(b)||b.disabled||b.getAttribute('aria-disabled')==='true')return false;\n"
            + "  if(b.closest&&b.closest('nav,aside,header'))return false;\n"
            + "  return true;\n"
            + "}\n"
            + "function isApproveBtn(b){var l=label(b);return APPROVE.test(l)&&!ALWAYS.test(l)&&!REJECT.test(l)&&!DANGER.test(l);}\n"
            + "function describe(txt,btns){\n"
            + "  var desc=txt;\n"
            + "  for(var pass=0;pass<btns.length+2;pass++){\n"
            + "    var before=desc;\n"
            + "    for(var i=0;i<btns.length;i++){\n"
            + "      var l=label(btns[i]);if(!l)continue;\n"
            + "      var esc=l.replace(/[.*+?^$\\{}()|[\\]\\\\]/g,'\\\\$&');\n"
            + "      desc=desc.replace(new RegExp('(^|\\\\s)'+esc+'\\\\s*$','i'),'$1');\n"
            + "    }\n"
            + "    if(desc===before)break;\n"
            + "  }\n"
            + "  return desc.replace(/\\s+/g,' ').trim();\n"
            + "}\n"
            + "function findTarget(){\n"
            + "  try{\n"
            + "    var all=document.querySelectorAll('button,[role=\"button\"]');\n"
            + "    for(var i=0;i<all.length;i++){\n"
            + "      var b=all[i];\n"
            + "      if(!actionable(b)||!isApproveBtn(b))continue;\n"
            + "      var cur=b.parentElement;\n"
            + "      for(var step=0;step<7&&cur&&cur!==document.body&&cur!==document.documentElement;step++){\n"
            + "        if(cur.tagName==='NAV'||cur.tagName==='ASIDE'||cur.tagName==='HEADER')break;\n"
            + "        var isModal=false;\n"
            + "        try{isModal=!!(cur.matches&&cur.matches(MODAL));}catch(e){}\n"
            + "        if(!isModal&&cur.querySelector&&cur.querySelector('textarea,[contenteditable=\"true\"]'))break;\n"
            + "        if(cur.querySelector&&cur.querySelector('input[type=\"password\"],input[autocomplete*=\"cc-\"],input[autocomplete=\"one-time-code\"]'))break;\n"
            + "        var txt=(cur.innerText||cur.textContent||'').trim();\n"
            + "        if(txt.length>2200)break;\n"
            + "        if(txt.length>=6){\n"
            + "          if(DANGER.test(txt))break;\n"
            + "          if(PROMPT.test(txt)){\n"
            + "            var boxBtns=Array.prototype.filter.call(\n"
            + "              cur.querySelectorAll('button,[role=\"button\"]'),actionable);\n"
            + "            var hasReject=boxBtns.some(function(x){return REJECT.test(label(x));});\n"
            + "            if(hasReject||isModal){\n"
            + "              var desc=describe(txt,boxBtns);\n"
            + "              var cands=desc.replace(/\\s/g,'').length>=6\n"
            + "                ?boxBtns.filter(isApproveBtn).filter(function(x){\n"
            + "                   return !AMBIG.test(label(x))||CONTEXT.test(desc);})\n"
            + "                :[];\n"
            + "              if(cands.length){\n"
            + "                var once=cands.filter(function(x){return /本次|一次|once|this time/i.test(label(x));});\n"
            + "                return once[0]||cands[0];\n"
            + "              }\n"
            + "            }\n"
            + "          }\n"
            + "        }\n"
            + "        cur=cur.parentElement;\n"
            + "      }\n"
            + "    }\n"
            + "  }catch(e){}\n"
            + "  return null;\n"
            + "}\n"
            + "window.__aiproScanAutoApprove=function(){\n"
            + "  if(window.__aiproAutoApprove!==true||totalClicks>=MAX_CLICKS)return false;\n"
            + "  if(AUTHPATH.test(location.pathname||'')||AUTHPATH.test(location.hash||''))return false;\n"
            + "  var btn=findTarget();if(!btn)return false;\n"
            + "  var rec=attempts.get(btn)||{n:0,at:0};var now=Date.now();\n"
            + "  if(rec.n>=2||now-rec.at<4000)return false;\n"
            + "  attempts.set(btn,{n:rec.n+1,at:now});totalClicks++;\n"
            + "  try{if(btn.focus)btn.focus({preventScroll:true});}catch(e){}\n"
            + "  btn.click();return true;\n"
            + "};\n"
            + "var timer=null;\n"
            + "var emptyScans=0;\n"
            + "var skipTicks=0;\n"
            + "function schedule(){\n"
            + "  emptyScans=0;skipTicks=0;\n"
            + "  if(window.__aiproAutoApprove!==true||timer)return;\n"
            + "  timer=setTimeout(function(){timer=null;window.__aiproScanAutoApprove();},250);\n"
            + "}\n"
            + "function startObserver(){\n"
            + "  try{\n"
            + "    if(!document.documentElement)return;\n"
            + "    new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});\n"
            + "  }catch(e){}\n"
            + "}\n"
            + "if(document.documentElement)startObserver();\n"
            + "else document.addEventListener('DOMContentLoaded',startObserver,{once:true});\n"
            + "setInterval(function(){\n"
            + "  if(window.__aiproAutoApprove!==true)return;\n"
            + "  if(skipTicks>0){skipTicks--;return;}\n"
            + "  if(window.__aiproScanAutoApprove()){emptyScans=0;skipTicks=0;return;}\n"
            + "  emptyScans++;\n"
            + "  skipTicks=emptyScans<=1?0:emptyScans===2?1:emptyScans===3?4:9;\n"
            + "  window.__aiproAutoApproveEmptyScans=emptyScans;\n"
            + "},1200);\n"
            + "if(window.__aiproAutoApprove===true)schedule();\n"
            + "}catch(e){}})()";
}
