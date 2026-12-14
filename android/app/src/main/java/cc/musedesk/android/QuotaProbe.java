package cc.musedesk.android;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

/**
 * Quota probe: pure logic + in-page script (unit-tested parts).
 *
 * Parity target is desktop/src/lib/quota.ts: visible-text scan
 * (incl. adjacent-line joins + progress bars), storage JSON scan,
 * same-origin usage/subscription endpoint refetch, and the muse.ai
 * fetchSubscriptionAction call. A label is produced ONLY from
 * explicit numbers/times in those signals — never fabricated.
 *
 * 1.9.0 Android additions over the old inline probe:
 *  - platform-specific same-origin endpoint candidates on top of the
 *    desktop generic list, fetched in bounded parallel batches;
 *  - payload parsing for usedRatio fractions and explicit
 *    remaining-count/credit fields (desktop parity + count quotas);
 *  - a structured result {label, reason, source, counts} instead of
 *    a bare label, so "额度未知" can say WHY (未登录 / 页面未提供 /
 *    检测失败 / 不在平台页面) in the subtitle and in 设置→额度检测诊断；
 *  - bounded retry (SPA usage data often lands seconds after open).
 */
final class QuotaProbe {
    private QuotaProbe() { }

    // Reason codes persisted on the account (quotaReason).
    static final String OK = "ok";
    static final String NO_SIGNAL = "no_signal";
    static final String NOT_LOGGED_IN = "not_logged_in";
    static final String OFF_HOST = "off_host";
    static final String PROBE_ERROR = "probe_error";
    static final String NEVER = "never";

    /** Initial probe + up to 2 retries while the account stays open. */
    static final long[] RETRY_DELAYS_MS = {8_000, 20_000};
    static final int MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
    static final long STALE_MS = 24L * 3600 * 1000;

    /**
     * Social platforms (desktop category 'social') have no quota:
     * list subtitle shows the platform name, no probe runs, no
     * warning/stale accounting. Keep in sync with desktop types.ts.
     */
    static boolean isSocialPlatform(String platform) {
        if (platform == null) return false;
        switch (platform) {
            case "tiktok": case "whatsapp": case "telegram":
            case "instagram": case "facebook": case "x":
                return true;
            default:
                return false;
        }
    }

    static String sanitizeReason(String reason) {
        if (reason == null || reason.trim().isEmpty()) return NEVER;
        switch (reason.trim().toLowerCase(Locale.ROOT)) {
            case OK: case NO_SIGNAL: case NOT_LOGGED_IN:
            case OFF_HOST: case PROBE_ERROR: case NEVER:
                return reason.trim().toLowerCase(Locale.ROOT);
            default:
                return NO_SIGNAL;
        }
    }

    static String sanitizeSource(String source) {
        if (source == null) return "";
        switch (source.trim().toLowerCase(Locale.ROOT)) {
            case "native": return "原生接口（Cookie 直连）";
            case "hook": return "页面网络钩子";
            case "subscription": return "订阅用量接口";
            case "endpoint": return "用量接口";
            case "storage": return "页面存储";
            case "page_text": return "页面文本";
            case "import": return "导入快照（待实时检测）";
            default: return "";
        }
    }

    /** Retry only when a later SPA state could plausibly reveal data. */
    static boolean shouldRetry(String reason, int attempt) {
        if (attempt < 0 || attempt >= MAX_ATTEMPTS - 1) return false;
        String r = sanitizeReason(reason);
        return r.equals(NO_SIGNAL) || r.equals(PROBE_ERROR);
    }

    static long retryDelayMs(int attempt) {
        int idx = Math.min(Math.max(attempt, 0), RETRY_DELAYS_MS.length - 1);
        return RETRY_DELAYS_MS[idx];
    }

    /** Short human reason, for diagnostics lines. */
    static String reasonLabel(String reason) {
        switch (sanitizeReason(reason)) {
            case OK: return "已检出";
            case NOT_LOGGED_IN: return "未登录";
            case OFF_HOST: return "不在平台页面";
            case PROBE_ERROR: return "检测失败";
            case NEVER: return "尚未检测";
            default: return "页面未提供额度数据";
        }
    }

    /**
     * Quota warning for list colouring + the 我 overview count:
     * exhausted, or the first explicit 剩余 NN% at/below 20%.
     * Unknown/充足 labels are not warnings (never guessed).
     */
    static boolean isWarning(String quotaText) {
        if (quotaText == null) return false;
        String q = quotaText.trim();
        if (q.isEmpty() || q.contains("额度充足")) return false;
        if (q.contains("已用尽") || q.contains("额度不足")
                || q.contains("额度偏低")) return true;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("剩余\\s*(\\d+(?:\\.\\d+)?)\\s*%").matcher(q);
        if (m.find()) {
            try {
                return Double.parseDouble(m.group(1)) <= 20.0;
            } catch (NumberFormatException ignored) {
                return false;
            }
        }
        return false;
    }

    /** Placeholder verdict with no numbers （额度充足）: healthy, but
     *  it must never overwrite a real percent label. */
    static boolean isPlaceholder(String label) {
        if (label == null) return false;
        String q = label.trim();
        return q.contains("额度充足") && !q.matches(".*\\d.*");
    }

    /** Explicit percent quota （剩余 NN% / 已用 NN%). */
    static boolean hasRealPercent(String quotaText) {
        return quotaText != null
                && quotaText.matches(".*\\d+(?:\\.\\d+)?\\s*%.*");
    }

    /** True when applying {@code incoming} would downgrade a real
     *  percent label to the 额度充足 placeholder. */
    static boolean placeholderWouldOverwrite(String existing,
                                             String incoming) {
        return isPlaceholder(incoming) && hasRealPercent(existing);
    }

    /**
     * Remote snapshot apply gate: strictly newer checkedAt wins,
     * future-dated (>10min skew) drops, an EMPTY remote snapshot
     * never wipes a local label, and a placeholder never
     * overwrites a real percent.
     */
    static boolean remoteShouldApply(String existingText,
                                     long existingCheckedAt,
                                     String remoteText,
                                     long remoteCheckedAt, long now) {
        if (remoteCheckedAt <= 0 || remoteCheckedAt <= existingCheckedAt
                || remoteCheckedAt > now + 10 * 60_000L) return false;
        String remote = remoteText == null ? "" : remoteText.trim();
        String existing = existingText == null ? "" : existingText.trim();
        if (remote.isEmpty() && !existing.isEmpty()) return false;
        if (placeholderWouldOverwrite(existing, remote)) return false;
        return true;
    }

    /** Strict quota-label shape: anchored patterns only. The old
     *  contains-marker whitelist let a chat preview through because
     *  the message itself contained the word 额度 ("9:37 用户消息：
     *  第一 额度还是不行…"). Segments joined by · must each be a
     *  quota reading, a reset time, or a topup segment. Desktop
     *  twin: quota.ts isQuotaLabel — keep the two in sync. */
    static boolean isQuotaLabel(String label) {
        if (label == null) return false;
        String q = label.trim();
        if (q.isEmpty() || q.length() > 80) return false;
        if (q.matches("(?s).*(用户消息|助手消息|系统消息).*")
                || q.matches("(?s).*[。！？；;].*")) return false;
        // Leading clock time is a message timestamp; the one legit
        // clock-first shape is a reset time ("9:00 重置").
        if (q.matches("(?s)\\d{1,2}:\\d{2}(?!\\s*(重置|reset\\b)).*")) {
            return false;
        }
        String num = "\\d[\\d,]*(?:\\.\\d+)?";
        String unit = "(?:次|条|点|积分|credits?|tokens?)";
        for (String seg : q.split("\\s*·\\s*")) {
            if (seg.isEmpty() || seg.length() > 48) return false;
            if (seg.matches("(?i)(每周|每日|每月|本周|本月|今日|今天)?\\s*(限额|配额)?\\s*"
                            + "(已使用|已用|剩余|已用额度|剩余额度|额度已用|额度剩余|用量|使用量)"
                            + "\\s*" + num + "\\s*(%(（已用\\s*" + num
                            + "\\s*(%|/\\s*" + num + ")）)?|" + unit + ")?")
                    || seg.matches("剩余\\s*" + num + "\\s*/\\s*" + num
                            + "(\\s*" + unit + ")?")
                    || seg.matches("(已用|用量)\\s*" + num + "\\s*/\\s*" + num)
                    || seg.matches("(剩余次数|可用次数|剩余条数)\\s*[:：]?\\s*"
                            + num + "(\\s*" + unit + ")?")
                    || seg.matches("(?i)(额度充足|额度不足|额度偏低|已用尽|无限额度|额度无限|额度已用完|unlimited)")
                    || seg.matches("(额度)?(将在|将于)?\\s*约?\\s*"
                            + "(\\d{1,2}月\\d{1,2}日(\\s*周[一二三四五六日天])?(\\s*\\d{1,2}:\\d{2})?"
                            + "|\\d+\\s*(天|小时|分钟)后|明天|明日|今日|今天"
                            + "|下周[一二三四五六日天]?|下月|周[一二三四五六日天])"
                            + "\\s*(重置|恢复|刷新)")
                    || seg.matches("\\d{1,2}:\\d{2}\\s*(重置|恢复|刷新)")
                    || seg.matches("(重置|恢复|刷新)(时间)?\\s*[:：]?\\s*"
                            + "(\\d{1,2}月\\d{1,2}日(\\s*周[一二三四五六日天])?(\\s*\\d{1,2}:\\d{2})?"
                            + "|\\d{1,2}:\\d{2}|\\d+\\s*(天|小时|分钟)后)")
                    || seg.matches("(?i)resets?\\s+(in\\s+\\d+\\s*(minutes?|hours?|days?)"
                            + "|(on\\s+)?(mon|tue|wed|thu|fri|sat|sun)[a-z]*"
                            + "(\\s+\\d{1,2}:\\d{2}\\s*(am|pm)?)?"
                            + "|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
                            + "\\s+\\d{1,2}(\\s+at\\s+\\d{1,2}:\\d{2}\\s*(am|pm)?)?)")
                    || seg.matches("(?i)(基础|附加|加量包|top-?up)(额度)?\\s+"
                            + "(剩余\\s*)?[$¥€]?" + num + "[kKmMbB]?\\s*"
                            + "(%|/\\s*" + num + "|" + unit + ")?"
                            + "(\\s*(used|left|remaining))?"
                            + "(\\s*\\(" + num + "[kKmMbB]?\\s*tokens?\\s+left\\))?")
                    // Hark billing windows: 今日剩余 70%（已用 3/10）.
                    || seg.matches("(今日|额度池|每日|每周|每月)剩余\\s*" + num
                            + "\\s*%(（已用\\s*" + num + "\\s*/\\s*" + num + "）)?")
                    || seg.matches("(?i)(weekly|daily|monthly)?\\s*"
                            + "(limit|usage|quota)\\s*[:：]?\\s*" + num
                            + "\\s*%\\s*(used|remaining|left)?")
                    || seg.matches("(?i)" + num + "\\s*%\\s*(used|remaining|left)")
                    || seg.matches("(?i)(remaining|left)\\s*[:：]?\\s*" + num
                            + "(\\s*(credits?|tokens?|messages?))?")
                    || seg.matches("(?i)" + num + "[kKmMbB]?\\s*"
                            + "(credits?|tokens?|messages?)\\s+(left|remaining)")) {
                continue;
            }
            return false;
        }
        return true;
    }

    /**
     * Message-list subtitle. A real label wins; otherwise the unknown
     * states its precise reason instead of a generic 打开账号后检测.
     */
    static String subtitle(String quotaText, String quotaResetText,
                           String reason, long checkedAt, long now) {
        String q = quotaText == null ? "" : quotaText.trim();
        // Whitelist (2.0.3): quotaText is free text from probes /
        // import / sync; a mis-captured chat preview must never
        // reach the subtitle. Real labels always carry a quota
        // marker and are short.
        if (!isQuotaLabel(q)) q = "";
        if (!q.isEmpty()) {
            // Quota ONLY, always: no chat preview, no identity-sync
            // or login-failure text in the subtitle. A label with
            // no success timestamp (legacy/imported snapshot) is
            // expired, never shown forever.
            if (checkedAt <= 0 || now - checkedAt > STALE_MS) {
                return "额度未知 · 上次检测已过期，后台更新中";
            }
            String reset = quotaResetText == null ? "" : quotaResetText.trim();
            // Reset tail is stored free text too: append only when
            // the combined label still passes the whitelist.
            if (!reset.isEmpty() && !q.contains(reset)
                    && isQuotaLabel(q + " · " + reset)) {
                q += " · " + reset;
            }
            return q;
        }
        switch (sanitizeReason(reason)) {
            case NOT_LOGGED_IN:
                return "额度未知 · 未登录，登录后检测";
            case OFF_HOST:
                return "额度未知 · 当前不在平台页面";
            case PROBE_ERROR:
                return "额度未知 · 检测失败，后台重试中";
            case NO_SIGNAL:
                return checkedAt > 0
                        ? "额度未知 · 页面未提供额度数据"
                        : "额度未知 · 正在后台检测";
            default:
                return "额度未知 · 正在后台检测";
        }
    }

    /**
     * One diagnostics line per account (设置→额度检测诊断 / 账号详情）.
     * {@code when} is a pre-formatted check time or "".
     */
    static String diagnosticsLine(String quotaText, String quotaResetText,
                                  String reason, String source,
                                  String detail, String when) {
        StringBuilder sb = new StringBuilder();
        String q = quotaText == null ? "" : quotaText.trim();
        // Stored quotaText is free text: a mis-captured chat preview
        // must never reach diagnostics (not even as 上次检出）.
        if (!isQuotaLabel(q)) q = "";
        if (!q.isEmpty() && OK.equals(sanitizeReason(reason))) {
            sb.append(q);
            String reset = quotaResetText == null ? "" : quotaResetText.trim();
            if (!reset.isEmpty() && !q.contains(reset)
                    && isQuotaLabel(q + " · " + reset)) {
                sb.append(" · ").append(reset);
            }
            String src = sanitizeSource(source);
            if (!src.isEmpty()) sb.append("（来源：").append(src).append("）");
        } else {
            sb.append("未检出（").append(reasonLabel(reason)).append("）");
            if (!q.isEmpty()) sb.append("，上次检出：").append(q);
        }
        if (detail != null && !detail.trim().isEmpty()) {
            sb.append(" · ").append(detail.trim());
        }
        if (when != null && !when.trim().isEmpty()) {
            sb.append(" · 检测于 ").append(when.trim());
        }
        return sb.toString();
    }

    // ------------------------------------------------------- endpoints

    /** Desktop generic candidates (quota.ts), same-origin only. */
    private static final String[] GENERIC = {
            "/api/usage", "/api/account/usage", "/api/subscription",
            "/api/me/usage", "/api/user/usage", "/api/billing/usage",
            "/api/quota", "/api/entitlements"};

    /**
     * Same-origin endpoint candidates for a platform: desktop generic
     * list plus the platform's own account/usage surfaces. All are
     * GETs inside the account's logged-in page; a 404/non-JSON reply
     * is simply no signal. Gemini gets none — Google exposes no
     * same-origin usage JSON on gemini.google.com, and guessing
     * /api/* there only adds noise; its probe is page-text only.
     */
    static String[] endpointsFor(String platform) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        String p = platform == null ? "" : platform;
        if ("gemini".equals(p) || isSocialPlatform(p)) return new String[0];
        switch (p) {
            case "chatgpt":
                out.add("/backend-api/me");
                out.add("/backend-api/accounts/check/v4-2023-04-27");
                out.add("/backend-api/subscriptions");
                break;
            case "claude":
                out.add("/api/account");
                out.add("/api/organizations");
                out.add("/api/bootstrap");
                break;
            case "hark":
                // app.hark.com page fallback; native fetch is primary.
                out.add("/api/billing/summary");
                out.add("/api/auth/get-session");
                out.add("/api/me");
                break;
            case "perplexity":
                out.add("/api/user");
                out.add("/api/settings");
                break;
            case "poe":
                out.add("/api/settings");
                out.add("/api/user");
                break;
            case "grok": case "copilot": case "metaai":
            case "deepseek": case "doubao": case "kimi":
            case "qianwen": case "wenxin": case "chatglm":
            case "yuanbao": case "xinghuo": case "hailuo":
            case "stepfun":
                out.add("/api/user");
                out.add("/api/account");
                break;
            default:
                break;
        }
        for (String g : GENERIC) out.add(g);
        List<String> list = new ArrayList<>(out);
        return list.toArray(new String[0]);
    }

    private static String jsArray(String[] items) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < items.length; i++) {
            if (i > 0) sb.append(',');
            sb.append('"').append(items[i].replace("\\", "\\\\")
                    .replace("\"", "\\\"")).append('"');
        }
        return sb.append(']').toString();
    }

    /**
     * In-page probe script for a platform. Reports one JSON object via
     * AiProBridge.quotaResult: {label, reason, source, lines,
     * payloads, tried, ok}. Only the computed label + counts cross
     * the bridge; raw payloads (which may carry account fields) stay
     * in the page.
     */
    static String probeScript(String platform) {
        return QUOTA_PROBE_JS_HEAD + jsArray(endpointsFor(platform))
                + QUOTA_PROBE_JS_TAIL;
    }

    private static final String QUOTA_PROBE_JS_HEAD =
            "(async () => {\n"
            + "  const diag = {label:'', reason:'no_signal', source:'',"
            + " lines:0, payloads:0, tried:0, ok:0};\n"
            + "  const lines = [], payloads = [], seen = new Set();\n"
            + "  const pushLine = (t) => { t = String(t||'')"
            + ".replace(/\\s+/g,' ').trim();\n"
            + "    if (t.length<4||t.length>56||seen.has(t)||!/\\d/.test(t)) return;\n"
            // Chat lines mention 额度 too ("9:37 用户消息：…额度还是
            // 不行"); drop at collection and again at candidate time.
            + "    if (/(用户消息|助手消息|系统消息|user message|assistant message)/i.test(t)) return;\n"
            + "    if (/^\\d{1,2}:\\d{2}(?!\\s*(重置|reset\\b))/i.test(t)) return;\n"
            + "    if (/[。！？；;]/.test(t)) return;\n"
            + "    if (!/(剩余|额度|用量|配额|限额|可用|已用|quota|usage|remaining|limit|resets?|重置|恢复|刷新|weekly|additional tokens|tokens? left)/i.test(t)) return;\n"
            + "    seen.add(t); if (lines.length<80) lines.push(t); };\n"
            + "  try { const raw=(document.body?document.body.innerText:'')"
            + ".split(/\\n+/).map(x=>x.replace(/\\s+/g,' ').trim())"
            + ".filter(Boolean);\n"
            + "    raw.forEach(pushLine);\n"
            + "    for(let i=0;i+1<raw.length;i++) pushLine(raw[i]+' '+raw[i+1]);\n"
            + "    document.querySelectorAll('[role=progressbar],[aria-valuenow]')"
            + ".forEach(el=>{ const now=el.getAttribute('aria-valuenow');"
            + " const lab=el.getAttribute('aria-label')||'';"
            + " if(now!=null) pushLine((lab||'usage')+' '+now+'%'); });\n"
            + "  } catch(e){}\n"
            + "  const scan = (s, source) => { if (s && s.length<=200000 &&\n"
            + "    /(percentUsed|usedPercent|remainingPercent|usedRatio|resetsAt|topupLabel|topupRowValueLabel|remainingCredits|creditsRemaining|remainingCount|quota|usage)/i.test(s))\n"
            + "    payloads.push({text:s.slice(0,20000), source:source}); };\n"
            + "  try { for (const st of [localStorage,sessionStorage])\n"
            + "    for (let i=0;i<st.length&&i<200;i++){ const k=st.key(i);\n"
            + "      if(k&&/(usage|quota|subscription|billing|entitlement|plan)/i.test(k))"
            + " scan(st.getItem(k),'storage'); } } catch(e){}\n"
            + "  const fetchText = async (url,init) => { try {\n"
            + "      const ctl=new AbortController();"
            + " const t=setTimeout(()=>ctl.abort(),4000);\n"
            + "      const r=await fetch(url,Object.assign("
            + "{credentials:'include',signal:ctl.signal},init||{}));\n"
            + "      clearTimeout(t); if(!r.ok) return '';\n"
            + "      const ct=r.headers.get('content-type')||'';\n"
            + "      if(!/(json|text|flight|x-component)/i.test(ct)) return '';\n"
            + "      return (await r.text()).slice(0,60000);"
            + " } catch(e){ return ''; } };\n"
            + "  try { const urls=new Set();\n"
            + "    performance.getEntriesByType('resource').forEach(e=>{ try{"
            + " const u=new URL(e.name);\n"
            + "      if(u.origin===location.origin&&"
            + "/(usage|subscription|quota|billing|entitlement|credits|balance|limits)/i.test(u.pathname))\n"
            + "        urls.add(u.pathname+u.search); }catch(err){} });\n"
            + "    ";

    private static final String QUOTA_PROBE_JS_TAIL =
            ".forEach(p=>urls.add(p));\n"
            + "    const list=Array.from(urls).slice(0,12);\n"
            + "    for (let i=0;i<list.length&&payloads.length<4;i+=5) {\n"
            + "      const batch=list.slice(i,i+5); diag.tried+=batch.length;\n"
            + "      const texts=await Promise.all(batch.map(u=>fetchText(u)));\n"
            + "      for (const txt of texts) { if(txt){diag.ok++;"
            + " scan(txt,'endpoint');} }\n"
            + "    } } catch(e){}\n"
            // muse.ai: quota lives behind fetchSubscriptionAction
            // (Settings>Usage); action id cached on the page (desktop
            // parity) so chunk rescans happen once per page load.
            // ALWAYS try the Muse subscription action on muse.ai:
            // gating on payloads.length===0 let a stray storage /
            // endpoint payload (no real quota) suppress the one
            // authoritative source.
            + "  try { if (/(^|\\.)muse\\.ai$/i.test(location.hostname)) {\n"
            + "      const chunkUrls=new Set();\n"
            + "      performance.getEntriesByType('resource').forEach(e=>{\n"
            + "        if(/static\\/(immutable\\/)?chunks\\//.test(e.name))"
            + " chunkUrls.add(e.name); });\n"
            + "      document.querySelectorAll('script[src]').forEach(s=>{\n"
            + "        if(/static\\/(immutable\\/)?chunks\\//.test(s.src))"
            + " chunkUrls.add(s.src); });\n"
            + "      let actionId=window.__aiproQuotaActionId||'';"
            + " const chunks=actionId?[]:Array.from(chunkUrls).slice(0,48);\n"
            + "      for(let i=0;i<chunks.length&&!actionId;i+=8){\n"
            + "        const texts=await Promise.all(chunks.slice(i,i+8)"
            + ".map(async u=>{\n"
            + "          try{const r=await fetch(u);"
            + "return r.ok?(await r.text()).slice(0,262144):'';}"
            + "catch(e){return '';} }));\n"
            + "        for(const txt of texts){"
            + " const pos=txt.indexOf('fetchSubscriptionAction');"
            + " if(pos<0) continue;\n"
            // 叠号 shape: createServerReference("<id>") within 220
            // chars BEFORE the name. The old [^a-zA-Z0-9] window
            // regex could never match the standard binding
            // (createServerReference/callServer letters in between).
            + "          const slice=txt.slice(Math.max(0,pos-220),pos);"
            + " const ref=slice.lastIndexOf('createServerReference');\n"
            + "          if(ref>=0){const parts=slice.slice(ref)"
            + ".split('\"');"
            + " for(let i=parts.length-1;i>=0;i--){"
            + " if(/^[a-f0-9]{32,64}$/i.test(parts[i]))"
            + "{actionId=parts[i];break;} } }\n"
            + "          if(!actionId){const win=txt.slice("
            + "Math.max(0,pos-1200),pos+1200);"
            + " const m=win.match(/createServerReference\\(\\s*"
            + "['\"]([a-f0-9]{40,64})['\"]/);"
            + " if(m)actionId=m[1]; }\n"
            + "          if(actionId)break; } }\n"
            // Known id fallback (叠号 DEFAULT_MUSE_SUB_ACTION_ID):
            // chunk discovery failing must not end the probe.
            + "      if(!actionId)actionId="
            + "'40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63';\n"
            + "      if(actionId){diag.tried++;\n"
            // POST / (not location.pathname: SPA routes 404/405 the
            // action), same-origin fetch with the page's cookies —
            // this is also the fallback when native HTTP fails.
            + "        let body=''; let status=0;\n"
            + "        try{const ctl=new AbortController();"
            + " const t=setTimeout(()=>ctl.abort(),6000);\n"
            + "          const r=await fetch('/',{method:'POST',"
            + "credentials:'include',signal:ctl.signal,"
            + "headers:{'Next-Action':actionId,"
            + "'Accept':'text/x-component',"
            + "'Content-Type':'text/plain;charset=UTF-8'},"
            + "body:'[{\"includeAgreement\":true}]'});\n"
            + "          clearTimeout(t); status=r.status;"
            + " if(r.ok)body=(await r.text()).slice(0,60000);"
            + "}catch(e){}\n"
            // Cache the id ONLY after a verified quota signal in
            // the response; any failure invalidates the page cache
            // so the next probe rediscovers from chunks.
            + "        const verified=!!body&&/\"usage\"\\s*:/.test(body)"
            + "&&/(percentUsed|usageRowValueLabel|quotaStatus|\"state\")/.test(body);\n"
            + "        if(verified){window.__aiproQuotaActionId=actionId;"
            + " diag.ok++; scan(body,'subscription');}\n"
            + "        else {try{delete window.__aiproQuotaActionId;}"
            + "catch(e){window.__aiproQuotaActionId='';}"
            + " if(body){diag.ok++; scan(body,'subscription');}}}\n"
            + "  } } catch(e){}\n"
            + "  diag.lines=lines.length; diag.payloads=payloads.length;\n"
            // ---- compute label (mirror desktop parseQuotaPayload/Label)
            + "  const fmtReset=(raw)=>{ let d=null; const n=Number(raw);\n"
            + "    if(isFinite(n)&&n>1e11)d=new Date(n);"
            + " else if(isFinite(n)&&n>1e9)d=new Date(n*1000);\n"
            + "    else { const t=Date.parse(raw); if(isFinite(t))d=new Date(t); }\n"
            + "    if(!d||isNaN(d.getTime()))return '';\n"
            + "    const wd=['周日','周一','周二','周三','周四','周五','周六'][d.getDay()];\n"
            + "    const p=v=>String(v).padStart(2,'0');\n"
            + "    return (d.getMonth()+1)+'月'+d.getDate()+'日 '+wd+' '"
            + "+p(d.getHours())+':'+p(d.getMinutes())+' 重置'; };\n"
            // Balanced "key":{...} body extractor (string-aware).
            + "  const extractObj=(text,key)=>{"
            + "const m=new RegExp('\"'+key+'\"\\\\s*:\\\\s*\\\\{','i')"
            + ".exec(text); if(!m)return null;\n"
            + "    let i=m.index+m[0].length; const start=i; let depth=1;"
            + " let inStr=false; let esc=false;\n"
            + "    for(;i<text.length;i++){const c=text[i];"
            + " if(esc){esc=false;continue;}"
            + " if(c==='\\\\'&&inStr){esc=true;continue;}"
            + " if(c==='\"'){inStr=!inStr;continue;} if(inStr)continue;"
            + " if(c==='{')depth++; else if(c==='}'){depth--;"
            + " if(depth===0)return text.slice(start,i);} }\n"
            + "    return text.slice(start); };\n"
            // Subscription payload parses first (authoritative).
            + "  const ordered=payloads.slice().sort((a,b)=>"
            + "(a.source==='subscription'?0:1)-(b.source==='subscription'?0:1));\n"
            + "  for (const item of ordered) { const text=item.text;\n"
            // Muse subscription: percent/state/reset scope is the
            // usage object ONLY; topup scope is subscription.
            + "    const sub=extractObj(text,'subscription');"
            + " const scoped=item.source==='subscription'||sub!=null;\n"
            + "    const usage=scoped?(sub!=null?extractObj(sub,'usage')"
            + ":extractObj(text,'usage')):null;\n"
            + "    if(scoped&&usage==null)continue;\n"
            + "    const scope=scoped?usage:text;"
            + " const topScope=scoped?(sub!=null?sub:usage):text;\n"
            + "    const num=re=>{const m=scope.match(re);"
            + "return m&&isFinite(Number(m[1]))?Number(m[1]):null;};\n"
            + "    let used=num(/\"(?:percentUsed|usedPercent|usagePercent|percent_used|used_percent)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "    const rem=num(/\"(?:percentRemaining|remainingPercent|percent_remaining|remaining_percent)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "    if(used==null&&rem!=null)used=100-rem;\n"
            + "    if(used==null){ const frac=num(/\"(?:usedRatio|usageRatio|usedFraction)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "      if(frac!=null&&frac>=0&&frac<=1)used=frac*100; }\n"
            + "    const rm=scope.match(/\"(?:resetsAt|resetAt|resets_at|reset_at|resetsAtMs|resetTime|nextResetAt)\"\\s*[:=]\\s*\"?([^\"},\\]]+)/i);\n"
            + "    const top=topScope.match(/\"(?:topupLabel|topupRowValueLabel)\"\\s*[:=]\\s*\"([^\"]{1,60})\"/i);\n"
            + "    const rs=rm?fmtReset(rm[1].trim()):'';\n"
            + "    if(used!=null)used=Math.max(0,Math.min(100,used));\n"
            // Subscription state verdicts (native parity).
            + "    if(scoped){"
            + " const st=scope.match(/\"state\"\\s*:\\s*\"(UNLIMITED|ACTIVE)\"/i);"
            + " const qs=scope.match(/\"quotaStatus\"\\s*:\\s*\"(DEPLETED|LOW|NORMAL)\"/i);"
            + " const row=scope.match(/\"usageRowValueLabel\"\\s*:\\s*\"([^\"]{1,60})\"/i);\n"
            + "      const done=(label)=>{diag.label=label.slice(0,72);"
            + " diag.source=item.source; diag.reason='ok'; return diag;};\n"
            + "      if(st&&st[1].toUpperCase()==='UNLIMITED')"
            + " return done((row?row[1].trim():'无限额度')"
            + "+(top?' · 附加 '+top[1]:''));\n"
            + "      if(used==null&&row) return done(row[1].trim()"
            + "+(rs?' · '+rs:'')+(top?' · 附加 '+top[1]:''));\n"
            + "      if(used==null&&qs&&qs[1].toUpperCase()==='DEPLETED')"
            + " return done('已用尽');\n"
            + "      if(used==null&&qs&&qs[1].toUpperCase()==='LOW')"
            + " return done('额度偏低');\n"
            + "      if(used==null&&st) return done('额度充足'); }\n"
            + "    if(used!=null){\n"
            + "      let label='剩余 '+Math.max(0,Math.min(100,Math.round(100-used)))"
            + "+'%（已用 '+Math.round(used)+'%）';\n"
            + "      if(rs)label+=' · '+rs;\n"
            + "      if(top)label+=' · 附加 '+top[1];\n"
            + "      diag.label=label.slice(0,72); diag.source=item.source;"
            + " diag.reason='ok'; return diag; }\n"
            // Explicit remaining-count / credit quotas (no percent).
            + "    const left=num(/\"(?:remainingCredits|creditsRemaining|remainingCount|availableCount|quotaRemaining|remainingQuota|remainingPoints|pointsRemaining)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "    if(left!=null&&left>=0){\n"
            + "      let label='剩余额度 '+(Number.isInteger(left)?left:left.toFixed(1));\n"
            + "      if(rs)label+=' · '+rs;\n"
            + "      diag.label=label.slice(0,72); diag.source=item.source;"
            + " diag.reason='ok'; return diag; }\n"
            + "    const usedN=num(/\"(?:usedQuota|quotaUsed|usedCredits|creditsUsed|usedCount)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "    const totalN=num(/\"(?:totalQuota|quotaTotal|totalCredits|creditsTotal|totalCount|quotaLimit)\"\\s*[:=]\\s*\"?([\\d.]+)/i);\n"
            + "    if(usedN!=null&&totalN!=null&&totalN>0&&usedN>=0&&usedN<=totalN){\n"
            + "      let label='剩余 '+(totalN-usedN)+' / '+totalN;\n"
            + "      if(rs)label+=' · '+rs;\n"
            + "      diag.label=label.slice(0,72); diag.source=item.source;"
            + " diag.reason='ok'; return diag; }\n"
            + "    if(top){ diag.label=('附加额度 '+top[1]).slice(0,64);"
            + " diag.source=item.source; diag.reason='ok'; return diag; }\n"
            + "  }\n"
            // Visible-text candidates: strict anchored whitelist
            // only (mirror isQuotaLabel); keyword+number let chat
            // text mentioning 额度 pose as a reading. Java
            // applyQuotaResult re-validates as trust boundary.
            + "  const QNUM='\\\\d[\\\\d,]*(?:\\\\.\\\\d+)?';\n"
            + "  const QSEG=new RegExp('^(?:'+[\n"
            + "    '(?:每周|每日|每月|本周|本月|今日|今天)?\\\\s*(?:限额|配额)?\\\\s*(?:已使用|已用|剩余|已用额度|剩余额度|额度已用|额度剩余|用量|使用量)\\\\s*'+QNUM+'\\\\s*(?:%(?:（已用\\\\s*'+QNUM+'\\\\s*(?:%|/\\\\s*'+QNUM+')）)?|次|条|点|积分|credits?|tokens?)?',\n"
            + "    '剩余\\\\s*'+QNUM+'\\\\s*/\\\\s*'+QNUM+'(?:\\\\s*(?:次|条|credits?|tokens?))?',\n"
            + "    '(?:额度充足|额度不足|额度偏低|已用尽|无限额度|额度已用完|unlimited)',\n"
            + "    '(?:额度)?(?:将在|将于)?\\\\s*约?\\\\s*(?:\\\\d{1,2}月\\\\d{1,2}日(?:\\\\s*周[一二三四五六日天])?(?:\\\\s*\\\\d{1,2}:\\\\d{2})?|\\\\d+\\\\s*(?:天|小时|分钟)后|明天|明日|今日|今天|下周[一二三四五六日天]?|下月|周[一二三四五六日天])\\\\s*(?:重置|恢复|刷新)',\n"
            + "    '\\\\d{1,2}:\\\\d{2}\\\\s*(?:重置|恢复|刷新)',\n"
            + "    'resets?\\\\s+(?:in\\\\s+\\\\d+\\\\s*(?:minutes?|hours?|days?)|(?:on\\\\s+)?(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:\\\\s+\\\\d{1,2}:\\\\d{2}\\\\s*(?:am|pm)?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\\\s+\\\\d{1,2}(?:\\\\s+at\\\\s+\\\\d{1,2}:\\\\d{2}\\\\s*(?:am|pm)?)?)',\n"
            + "    '(?:今日|额度池|每日|每周|每月)剩余\\\\s*'+QNUM+'\\\\s*%(?:（已用\\\\s*'+QNUM+'\\\\s*/\\\\s*'+QNUM+'）)?',\n"
            + "    '(?:weekly|daily|monthly)?\\\\s*(?:limit|usage|quota)\\\\s*[:：]?\\\\s*'+QNUM+'\\\\s*%\\\\s*(?:used|remaining|left)?',\n"
            + "    QNUM+'\\\\s*%\\\\s*(?:used|remaining|left)',\n"
            + "    '(?:remaining|left)\\\\s*[:：]?\\\\s*'+QNUM+'(?:\\\\s*(?:credits?|tokens?|messages?))?',\n"
            + "    QNUM+'[kKmMbB]?\\\\s*(?:credits?|tokens?|messages?)\\\\s+(?:left|remaining)'\n"
            + "  ].join('|')+')$','i');\n"
            + "  const isQuotaLine=l=>l.length>=4&&l.length<=56&&!/(用户消息|助手消息|系统消息)/.test(l)&&!/^\\d{1,2}:\\d{2}(?!\\s*(重置|reset\\b))/i.test(l)&&!/[。！？；;]/.test(l)&&l.split(/\\s*·\\s*/).every(seg=>QSEG.test(seg));\n"
            + "  const cand=lines.filter(l=>isQuotaLine(l)&&!/(升级|开通|购买|会员价格|套餐价格|pricing|upgrade to|subscribe now)/i.test(l));\n"
            + "  if(cand.length){\n"
            + "    const score=l=>((/(重置|恢复|刷新|resets?)/i.test(l)&&!/%|剩余|已用|用量|次|条|credits?|tokens?/i.test(l))?0:8)+(/(剩余|可用次数|remaining|tokens? left)/i.test(l)?4:0)+\n"
            + "      (/(用量|配额|额度|usage|quota|weekly|% used|已用)/i.test(l)?3:0)+\n"
            + "      (/(重置|恢复|刷新|resets?)/i.test(l)?2:0)"
            + "+(/%|次|条|tokens?|credits?/i.test(l)?1:0);\n"
            + "    cand.sort((a,b)=>score(b)-score(a)||a.length-b.length);\n"
            + "    let best=cand[0];\n"
            + "    if(!/(重置|恢复|刷新|resets?)/i.test(best)){"
            + " const r=cand.find(l=>l!==best&&/(重置|恢复|刷新|resets?)/i.test(l));\n"
            + "      if(r&&(best+' · '+r).length<=80)best=best+' · '+r; }\n"
            + "    diag.label=best; diag.source='page_text'; diag.reason='ok';\n"
            + "  }\n"
            + "  return diag;\n"
            + "})().then(d=>{try{AiProBridge.quotaResult(JSON.stringify(d));}"
            + "catch(e){}})\n"
            + "  .catch(()=>{try{AiProBridge.quotaResult(JSON.stringify("
            + "{label:'',reason:'probe_error',source:'',lines:0,payloads:0,"
            + "tried:0,ok:0}));}catch(e){}});\n";
}
