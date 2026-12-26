package cc.musedesk.android;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.GZIPInputStream;
import java.util.zip.InflaterInputStream;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Native quota fetch (Android): protocol HTTP with the account
 * profile's own cookies (CookieManager.getCookie) via
 * HttpURLConnection, instead of probing inside the WebView page.
 * Desktop parity: desktop/src/lib/nativeQuota.ts.
 *
 * Clean-room reimplementation informed by the public behaviour of
 * ldjx7/multi-agent-account-manager （叠号， Apache-2.0; see NOTICE):
 * cookies captured from the user's real browser, protocol clients
 * use the Cookie header directly, no WebView Google login.
 *
 *  - Muse: GET https://muse.ai/ HTML, up to 48
 *    /_next/static/*.js chunks, extract the fetchSubscriptionAction
 *    createServerReference id (Turbopack ")(" form included), POST
 *    https://muse.ai/ with next-action + accept:
 *    text/x-component + [{"includeAgreement":true}] — retrying a
 *    409 once with Next-Router-State-Tree/RSC headers — parse RSC
 *    subscription.usage.
 *  - Hark: GET https://app.hark.com/api/auth/get-session, then
 *    GET /api/billing/summary (daily/pool used+limit, resets).
 *
 * Pure java.* only (no org.json / android.*) so PureLogicTest can
 * drive the parsers on the JVM. Cookie values are used only for the
 * request header; diagnostics carry paths+statuses only.
 * fetch() blocks: call it off the UI thread.
 */
final class NativeQuota {
    private NativeQuota() { }

    static final class Result {
        String label = "";
        final List<String> endpoints =
                Collections.synchronizedList(new ArrayList<>());
        boolean actionFound;
        boolean unauthenticated;
        /** Configured proxy unusable: caller must NOT fall back to a
         *  direct page probe (fail-closed, 叠号 proxy_bridge). */
        boolean proxyFailed;
        String detail = "";
        int okCount;
        int actionStatus;
        String finalUrl = "";
    }

    /**
     * Known fetchSubscriptionAction id (叠号 protocol_muse.rs
     * DEFAULT_MUSE_SUB_ACTION_ID, read 2026-12-13). Tried FIRST;
     * chunk discovery is only the fallback when it stops working.
     * Our previous flow discovered from the first 12 chunks on every
     * check, so a chunk-order change silently broke quota.
     */
    static final String DEFAULT_MUSE_SUB_ACTION_ID =
            "40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63";

    /**
     * Homepage chunks scanned for the subscription action id. Was
     * 12; the settings chunk can sit beyond the first 12 (desktop
     * diagnostic: 12 chunks 200, action not found), so scan all
     * homepage chunks up to 48, batched, stopping at the first
     * batch that yields an id. Desktop parity.
     */
    static final int MAX_HOME_CHUNKS = 48;

    /**
     * App Router state tree for the root page (URL-encoded flight
     * router state), as the Next client sends it on server-action
     * POSTs. A raw next-action POST without it answers 409
     * "action not found"; the 409 retry carries this plus RSC: 1.
     */
    static final String NEXT_ROUTER_STATE_TREE =
            "%5B%22%22%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C"
            + "%7B%7D%5D%7D%2Cnull%2Cnull%2Ctrue%5D";

    private static volatile String discoveredActionId;

    static String cachedActionId() { return discoveredActionId; }

    /**
     * Cache a discovered action id ONLY after it produced a verified
     * quota label; a failed id (403 / no signal) invalidates any
     * cached copy so the next check rediscovers instead of replaying
     * a dead id forever. The built-in default is never cached.
     */
    static void noteActionResult(String actionId, String label) {
        if (actionId == null || actionId.isEmpty()) return;
        if (label != null && !label.isEmpty()) {
            if (!DEFAULT_MUSE_SUB_ACTION_ID.equals(actionId)) {
                discoveredActionId = actionId;
            }
        } else if (actionId.equals(discoveredActionId)) {
            discoveredActionId = null;
        }
    }

    static void clearCachedActionId() { discoveredActionId = null; }

    /**
     * Protocol UA, identical to 叠号 CHROME_UA. The WebView's mobile
     * UA must NOT be used here: museHeaders() claim macOS Chrome 136
     * in sec-ch-ua, and a mobile-Android UA contradicting the client
     * hints is exactly what WAF bot checks reject (403 on
     * /api/auth/check, then "页面未提供额度数据" forever).
     */
    static final String CHROME_UA =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            + "AppleWebKit/537.36 (KHTML, like Gecko) "
            + "Chrome/136.0.0.0 Safari/537.36";

    static boolean supports(String platform) {
        return "muse".equals(platform) || "hark".equals(platform);
    }

    /** Headers 叠号 sends on every Muse protocol request
     *  (muse_headers): Origin/Referer/sec-* included. Ours sent only
     *  UA+Cookie, which the action endpoint can reject as cross-site. */
    static Map<String, String> museHeaders() {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Origin", "https://muse.ai");
        h.put("Referer", "https://muse.ai/");
        h.put("Accept", "application/json");
        h.put("sec-ch-ua", "\"Chromium\";v=\"136\", "
                + "\"Google Chrome\";v=\"136\", \"Not.A/Brand\";v=\"99\"");
        h.put("sec-ch-ua-mobile", "?0");
        h.put("sec-ch-ua-platform", "\"macOS\"");
        h.put("sec-fetch-site", "same-origin");
        h.put("sec-fetch-mode", "cors");
        h.put("sec-fetch-dest", "empty");
        return h;
    }

    /** Headers for the Muse subscription server-action POST;
     *  routerState adds the Next-Router-State-Tree/RSC variant
     *  used by the 409 retry. Desktop parity. */
    static Map<String, String> museActionHeaders(
            String actionId, boolean routerState) {
        Map<String, String> h = museHeaders();
        h.put("Accept", "text/x-component");
        h.put("Content-Type", "text/plain;charset=UTF-8");
        h.put("next-action", actionId);
        if (routerState) {
            h.put("Next-Router-State-Tree", NEXT_ROUTER_STATE_TREE);
            h.put("RSC", "1");
        }
        return h;
    }

    /** Headers 叠号 sends on every Hark protocol request. */
    static Map<String, String> harkHeaders() {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Origin", "https://app.hark.com");
        h.put("Referer", "https://app.hark.com/");
        h.put("Accept", "application/json");
        return h;
    }

    /** Origin whose cookies the caller must supply. */
    static String originFor(String platform) {
        return "hark".equals(platform)
                ? "https://app.hark.com" : "https://muse.ai";
    }

    // ------------------------------------------------------------ cookies

    /**
     * Merge CookieManager headers into one Cookie header; first
     * value per name wins, so callers MUST pass the entry domain
     * first (muse.ai before meta.com/meta.ai, app.hark.com
     * before hark.com): the entry domain's cookie wins a same-name
     * clash against an auth-domain cookie. Returns "" when nothing
     * usable. Values are never logged.
     */
    static String mergeCookieHeaders(String... headers) {
        LinkedHashMap<String, String> byName = new LinkedHashMap<>();
        if (headers != null) {
            for (String header : headers) {
                if (header == null) continue;
                for (String pair : header.split(";")) {
                    int eq = pair.indexOf('=');
                    if (eq <= 0) continue;
                    String name = pair.substring(0, eq).trim();
                    String value = pair.substring(eq + 1).trim();
                    if (name.isEmpty() || value.isEmpty()
                            || name.matches(".*[\\s;=].*")
                            || value.indexOf('\n') >= 0
                            || value.indexOf('\r') >= 0) continue;
                    if (!byName.containsKey(name)) byName.put(name, value);
                }
            }
        }
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> e : byName.entrySet()) {
            if (sb.length() > 0) sb.append("; ");
            sb.append(e.getKey()).append('=').append(e.getValue());
        }
        return sb.toString();
    }

    /**
     * 叠号 providers.rs allowed_hosts (cookie_hosts): the mobile
     * protocol cookie header exports cookies for ALL of these hosts
     * (session_manager read_protocol_cookie_header_for_key, mobile:
     * export_profile_cookies(cookie_hosts, collect_provider_cookie_urls)
     * then name=value join, no domain filter, no name dedupe).
     */
    static String[] cookieHosts(String platform) {
        if ("hark".equals(platform)) {
            return new String[]{"app.hark.com", "hark.com",
                    "appleid.apple.com", "idmsa.apple.com"};
        }
        return new String[]{"muse.ai", "metaaivm.com", "meta.com",
                "meta.ai", "metaaiusercontent.com",
                "ecto1usercontent.com", "meta-agents-apps.workers.dev",
                "facebook.com", "fbsbx.com", "fbcdn.net",
                "instagram.com", "cdninstagram.com", "fb.com",
                "appleid.apple.com", "idmsa.apple.com"};
    }

    /**
     * 叠号-mobile cookie join: duplicate names KEPT (export order),
     * empty values kept, only empty/invalid names dropped. Exact
     * duplicate name=value pairs are dropped once: CookieManager
     * returns a domain cookie for every queried subdomain, while
     * 叠号's export returns each stored cookie once — identical
     * pairs carry no extra signal. Same name, different value
     * (deep-path vs root session) both go out, entry host first.
     */
    static String mergeCookieHeadersAll(String... headers) {
        StringBuilder sb = new StringBuilder();
        Set<String> seen = new HashSet<>();
        if (headers != null) {
            for (String header : headers) {
                if (header == null) continue;
                for (String pair : header.split(";")) {
                    int eq = pair.indexOf('=');
                    if (eq <= 0) continue;
                    String name = pair.substring(0, eq).trim();
                    String value = pair.substring(eq + 1).trim();
                    if (name.isEmpty()
                            || name.matches(".*[\\s;=].*")
                            || value.indexOf('\n') >= 0
                            || value.indexOf('\r') >= 0) continue;
                    String kv = name + "=" + value;
                    if (!seen.add(kv)) continue;
                    if (sb.length() > 0) sb.append("; ");
                    sb.append(kv);
                }
            }
        }
        return sb.toString();
    }

    /** Cookie NAMES only (diagnostics copy must never carry values). */
    static List<String> cookieNames(String header) {
        List<String> out = new ArrayList<>();
        if (header == null) return out;
        for (String pair : header.split(";")) {
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            String name = pair.substring(0, eq).trim();
            if (!name.isEmpty() && !out.contains(name)) out.add(name);
        }
        return out;
    }

    static int cookieCount(String header) {
        if (header == null || header.trim().isEmpty()) return 0;
        int n = 0;
        for (String pair : header.split(";")) {
            if (pair.contains("=")) n++;
        }
        return n;
    }

    // -------------------------------------- 409 deployment-affinity repair
    //
    // A Muse subscription-action 409 with no quota label can mean the
    // profile is pinned to a stale Vercel deployment (skew protection):
    // the page/action id the profile cached no longer exists on the
    // deployment its __vdpl affinity cookie routes to. Clearing ONLY
    // deployment-affinity cookies (never auth/session) lets the next
    // request land on the current deployment without logging out.

    /**
     * True only for stale deployment-affinity cookie names
     * (__vdpl / __vercel* / *deployment* / *skew*). Auth/session
     * shaped names are NEVER matched, even when they also carry a
     * deployment/vercel marker (e.g. __vercel_auth, deployment_session,
     * _vercel_jwt): clearing those would log the account out, which
     * this automatic repair must not do.
     */
    static boolean isDeploymentAffinityCookie(String name) {
        if (name == null) return false;
        String n = name.trim().toLowerCase(Locale.ROOT);
        if (n.isEmpty() || n.matches(".*[\\s;=].*")) return false;
        if (n.contains("auth") || n.contains("session")
                || n.contains("token") || n.contains("jwt")
                || n.contains("login") || n.contains("password")
                || n.contains("credential") || n.contains("sso")) {
            return false;
        }
        return n.startsWith("__vdpl")
                || n.startsWith("__vercel")
                || n.startsWith("_vercel")
                || n.contains("deployment")
                || n.contains("skew");
    }

    /** Deployment-affinity cookie NAMES in a Cookie header (deduped,
     *  header order). Names only — values never leave the header. */
    static List<String> deploymentAffinityCookieNames(String header) {
        List<String> out = new ArrayList<>();
        for (String name : cookieNames(header)) {
            if (isDeploymentAffinityCookie(name) && !out.contains(name)) {
                out.add(name);
            }
        }
        return out;
    }

    /**
     * Set-Cookie value that expires one cookie immediately.
     * {@code domain} null/empty = host-only variant for the URL the
     * caller sets it on; a leading-dot domain expires the domain
     * cookie. Returns "" for an unusable name/domain so callers can
     * skip instead of writing a malformed header.
     */
    static String expiredCookieValue(String name, String domain) {
        if (!isDeploymentAffinityCookie(name)) return "";
        String d = domain == null ? "" : domain.trim()
                .toLowerCase(Locale.ROOT);
        if (!d.isEmpty() && !d.matches("\\.?[a-z0-9.-]+")) return "";
        StringBuilder sb = new StringBuilder(name.trim())
                .append("=; Path=/; Max-Age=0; ")
                .append("Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure");
        if (!d.isEmpty()) sb.append("; Domain=").append(d);
        return sb.toString();
    }

    /**
     * Muse native quota ended in a subscription-action 409 with no
     * label: the only verdict eligible for the automatic
     * deployment-affinity repair + one native retry. Proxy failures
     * stay fail-closed and unauthenticated stays a login verdict —
     * neither is a stale-deployment signal.
     */
    static boolean isMuseAction409NoLabel(String platform, Result res) {
        return "muse".equals(platform) && res != null
                && res.label.isEmpty()
                && res.actionStatus == 409
                && !res.unauthenticated
                && !res.proxyFailed;
    }

    // ------------------------------------------------------------ Muse RSC

    private static final Pattern CHUNK_RE = Pattern.compile(
            "/_next/static/[^\\s\"'<>\\\\]+?\\.js(?![\\w.-])"
                    + "(?:\\?[^\\s\"'<>\\\\]*)?");
    private static final Pattern ACTION_ID_RE =
            Pattern.compile("^[a-f0-9]{32,64}$", Pattern.CASE_INSENSITIVE);
    private static final Pattern CREATE_REF_RE = Pattern.compile(
            "createServerReference\\)?\\(\\s*[\"']([a-f0-9]{32,64})[\"']",
            Pattern.CASE_INSENSITIVE);
    // Exact Turbopack binding (叠号 latest): (0, x.createServerReference)
    // ("id", callServer, ..., "fetchSubscriptionAction") — note ")(".
    private static final Pattern EXACT_ACTION_RE = Pattern.compile(
            "createServerReference\\)\\(\"([0-9a-f]{32,64})\"[^)]*"
                    + "\"fetchSubscriptionAction\"\\)",
            Pattern.CASE_INSENSITIVE);
    // Name argument closing a createServerReference call:
    // ...,"someAction") — used to reject other actions' ids.
    private static final Pattern ACTION_NAME_ARG_RE = Pattern.compile(
            "[\"']([A-Za-z_$][A-Za-z0-9_$]*)[\"']\\s*\\)");
    private static final Pattern LOOSE_ACTION_RE = Pattern.compile(
            "createServerReference\\s*\\)\\s*\\(\\s*[\"']"
                    + "([0-9a-f]{32,64})[\"'][^;]{0,300}?"
                    + "[\"']fetchSubscriptionAction[\"']\\s*\\)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern HEX_RE =
            Pattern.compile("\\b([a-f0-9]{40,64})\\b", Pattern.CASE_INSENSITIVE);

    /** First {@code limit} /_next/static/*.js chunk URLs from HTML. */
    static List<String> extractNextStaticChunks(
            String html, String baseUrl, int limit) {
        List<String> out = new ArrayList<>();
        if (html == null) return out;
        // RSC-escaped chunk paths (\/_next\/static\/ or
        // \u002f_next\u002fstatic\u002f) unescaped first, chunk
        // extraction only — same as desktop.
        String unescaped = html.replace("\\/", "/")
                .replaceAll("(?i)\\\\u002f", "/");
        Matcher m = CHUNK_RE.matcher(unescaped);
        while (m.find() && out.size() < limit) {
            String abs;
            try {
                abs = new URL(new URL(baseUrl), m.group()).toString();
            } catch (Exception e) {
                continue;
            }
            if (!out.contains(abs)) out.add(abs);
        }
        return out;
    }

    /**
     * fetchSubscriptionAction server-action id: the
     * createServerReference("&lt;id&gt;") closest to a
     * fetchSubscriptionAction mention; bare-hex fallback in the same
     * window; never another action's id from elsewhere in the chunk.
     */
    static String extractFetchSubscriptionActionId(List<String> chunkTexts) {
        // Pass 0 — exact Turbopack ")(" binding with the action name
        // as the call's own argument (certain binding). The 220-char
        // window below only looks before the FIRST name occurrence,
        // often an import/usage site rather than the definition.
        if (chunkTexts != null) {
            for (String text : chunkTexts) {
                if (text == null
                        || !text.contains("fetchSubscriptionAction")) {
                    continue;
                }
                Matcher m = EXACT_ACTION_RE.matcher(text);
                if (!m.find()) {
                    m = LOOSE_ACTION_RE.matcher(text);
                    if (!m.find()) continue;
                }
                String id = m.group(1);
                if (!id.matches("(.)\\1+")) return id;
            }
        }
        // 叠号 extract_muse_sub_action_id_from_script: the id sits in
        // createServerReference("<id>") within 220 chars BEFORE the
        // fetchSubscriptionAction name. Try that exact shape first.
        if (chunkTexts != null) {
            for (String text : chunkTexts) {
                if (text == null) continue;
                int pos = text.indexOf("fetchSubscriptionAction");
                if (pos < 0) continue;
                String slice = text.substring(
                        Math.max(0, pos - 220), pos);
                int ref = slice.lastIndexOf("createServerReference");
                if (ref < 0) continue;
                String[] parts = slice.substring(ref).split("\"");
                // Guard: a reference bound to a DIFFERENT action
                // name (...,"otherAction");fetchSubscriptionAction)
                // is not ours. Quoted strings sit at odd indices;
                // the last one is the name argument when present.
                if (parts.length >= 5) {
                    String lastQuoted = parts[parts.length - 2];
                    if (!"fetchSubscriptionAction".equals(lastQuoted)
                            && lastQuoted.matches(
                                    "[A-Za-z_$][A-Za-z0-9_$]*")) {
                        continue;
                    }
                }
                for (int i = parts.length - 1; i >= 0; i--) {
                    String p = parts[i];
                    if (p.length() >= 32 && p.length() <= 64
                            && p.matches("[a-fA-F0-9]+")) {
                        return p;
                    }
                }
            }
        }
        String best = null;
        long bestScore = Long.MAX_VALUE;
        if (chunkTexts == null) return null;
        for (String text : chunkTexts) {
            if (text == null || !text.contains("fetchSubscriptionAction")) {
                continue;
            }
            int idx = text.indexOf("fetchSubscriptionAction");
            Set<String> otherActionIds = new HashSet<>();
            int guard = 0;
            while (idx >= 0 && guard < 16) {
                guard++;
                int start = Math.max(0, idx - 1200);
                int end = Math.min(text.length(), idx + 1200);
                String win = text.substring(start, end);
                int nameAt = idx - start;
                Matcher m = CREATE_REF_RE.matcher(win);
                while (m.find()) {
                    // A reference bound to a different action name
                    // is never ours, however close it sits.
                    String tail = win.substring(m.end(),
                            Math.min(win.length(), m.end() + 240));
                    Matcher nameArg = ACTION_NAME_ARG_RE.matcher(tail);
                    if (nameArg.find() && !"fetchSubscriptionAction"
                            .equals(nameArg.group(1))) {
                        otherActionIds.add(m.group(1));
                        continue;
                    }
                    long score = Math.abs(m.start() - nameAt);
                    if (ACTION_ID_RE.matcher(m.group(1)).matches()
                            && score < bestScore) {
                        best = m.group(1);
                        bestScore = score;
                    }
                }
                if (best == null) {
                    Matcher h = HEX_RE.matcher(win);
                    while (h.find()) {
                        if (otherActionIds.contains(h.group(1))) continue;
                        long score = 100_000L + Math.abs(h.start() - nameAt);
                        if (score < bestScore) {
                            best = h.group(1);
                            bestScore = score;
                        }
                    }
                }
                idx = text.indexOf("fetchSubscriptionAction", idx + 1);
            }
            if (best != null && bestScore < 100_000L) break;
        }
        return best;
    }

    private static final Pattern PERCENT_USED_RE = Pattern.compile(
            "\"(?:percentUsed|usedPercent|usagePercent|percent_used)\""
                    + "\\s*[:=]\\s*\"?([\\d.]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern RESET_RE = Pattern.compile(
            "\"(?:resetsAt|resetAt|resets_at|reset_at|dailyResetsAt"
                    + "|poolResetsAt)\"\\s*[:=]\\s*\"?([^\"},\\]]+)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TOPUP_LABEL_RE = Pattern.compile(
            "\"(?:topupLabel|topupRowValueLabel|topup_row_value_label)\""
                    + "\\s*[:=]\\s*\"([^\"]{1,60})\"",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TOPUP_OBJ_RE = Pattern.compile(
            "\"topup\"\\s*:\\s*(?:\"([^\"]{2,60})\""
                    + "|\\{[^}]{0,200}?\"(?:label|balance|amount|remaining)\""
                    + "\\s*:\\s*\"?([^\"},]+))",
            Pattern.CASE_INSENSITIVE);

    /**
     * Balanced {...} body for "key":{...} (string/escape aware), or
     * null. RSC flight text may escape quotes (\\"usage\\":{...});
     * callers retry on an unescaped copy when the raw scan misses.
     */
    static String jsonObjectBody(String text, String key) {
        if (text == null) return null;
        Matcher m = Pattern.compile(
                "\"" + Pattern.quote(key) + "\"\\s*:\\s*\\{",
                Pattern.CASE_INSENSITIVE).matcher(text);
        while (m.find()) {
            int start = m.end();
            int depth = 1;
            boolean inStr = false;
            boolean esc = false;
            for (int i = start; i < text.length(); i++) {
                char c = text.charAt(i);
                if (esc) { esc = false; continue; }
                if (c == '\\' && inStr) { esc = true; continue; }
                if (c == '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (c == '{') depth++;
                else if (c == '}') {
                    depth--;
                    if (depth == 0) return text.substring(start, i);
                }
            }
            return text.substring(start);
        }
        return null;
    }

    /**
     * Parse Muse RSC / payload text into a quota label, or "".
     * Scope is the subscription.usage object ONLY for percent /
     * state / status / row label / reset: a percentUsed or state
     * elsewhere in the flight payload (other rows, agreement,
     * topup) must never be read as the usage quota. Topup fields
     * live on the subscription object beside usage, so topup is
     * scoped to subscription (never the whole payload either).
     * No usage object = no label (no whole-text fallback).
     */
    static String parseMuseSubscriptionRsc(String text) {
        if (text == null || text.isEmpty()) return "";
        String label = parseMuseScoped(text);
        if (!label.isEmpty()) return label;
        if (text.contains("\\\"")) {
            return parseMuseScoped(text.replace("\\\"", "\""));
        }
        return "";
    }

    private static String parseMuseScoped(String text) {
        String subscription = jsonObjectBody(text, "subscription");
        String usage = subscription != null
                ? jsonObjectBody(subscription, "usage")
                : jsonObjectBody(text, "usage");
        if (usage == null) return "";
        String topupScope = subscription != null ? subscription : usage;
        return parsePercentScope(usage, topupScope, subscription);
    }

    private static final Pattern USAGE_VALUE_LABEL_RE = Pattern.compile(
            "\"(?:usageRowValueLabel|usage_row_value_label)\""
                    + "\\s*:\\s*\"([^\"]{1,60})\"", Pattern.CASE_INSENSITIVE);
    private static final Pattern USAGE_STATE_RE = Pattern.compile(
            "\"state\"\\s*:\\s*\"(UNLIMITED|ACTIVE|DEPLETED|LOW)\"",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern STATUS_SUBTITLE_RE = Pattern.compile(
            "\"(?:statusSubtitle|status_subtitle|usageRowFooter"
                    + "|usage_row_footer)\"\\s*:\\s*\"([^\"]{1,60})\"",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern QUOTA_STATUS_RE = Pattern.compile(
            "\"(?:quotaStatus|quota_status)\"\\s*:\\s*\"(DEPLETED|LOW|NORMAL)\"",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TOPUP_BALANCE_RE = Pattern.compile(
            "\"(?:topupBalance|topup_balance)\"\\s*:\\s*([\\d.]+)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TOPUP_TOTAL_RE = Pattern.compile(
            "\"(?:topupTotal|topup_total)\"\\s*:\\s*([\\d.]+)",
            Pattern.CASE_INSENSITIVE);

    private static String parsePercentScope(String text,
                                            String topupScope,
                                            String subscription) {
        // 叠号 map_muse_subscription_value reads usageRowValueLabel /
        // statusSubtitle / usageRowFooter on the SUBSCRIPTION layer;
        // searching only the usage scope missed label-only payloads.
        String labelScope = subscription != null ? subscription : text;
        // 叠号 map_muse_subscription_value: a usage object can carry
        // no percentUsed at all (UNLIMITED / DEPLETED / label-only);
        // our parser returned "" for those, i.e. “额度未知” forever.
        Matcher valueLabel = USAGE_VALUE_LABEL_RE.matcher(text);
        String rowValue = valueLabel.find() ? valueLabel.group(1).trim() : "";
        if (rowValue.isEmpty() && subscription != null) {
            Matcher subLabel = USAGE_VALUE_LABEL_RE.matcher(labelScope);
            // First subscription-scope match may be the usage one
            // already checked; any non-empty value is the row label.
            if (subLabel.find()) rowValue = subLabel.group(1).trim();
        }
        // Row label is free text: whitelist or it does not surface
        // (a stray string must not pose as quota).
        if (!QuotaProbe.isQuotaLabel(rowValue)) rowValue = "";
        Matcher subtitleM = STATUS_SUBTITLE_RE.matcher(labelScope);
        String subtitle = subtitleM.find()
                ? subtitleM.group(1).trim() : "";
        Matcher state = USAGE_STATE_RE.matcher(text);
        String stateValue = state.find()
                ? state.group(1).toUpperCase(Locale.ROOT) : "";
        boolean unlimited = "UNLIMITED".equals(stateValue);
        Matcher status = QUOTA_STATUS_RE.matcher(text);
        String quotaStatus = status.find()
                ? status.group(1).toUpperCase(Locale.ROOT) : "";
        Matcher m = PERCENT_USED_RE.matcher(text);
        String topup = "";
        Matcher t = TOPUP_LABEL_RE.matcher(topupScope);
        if (t.find()) {
            topup = t.group(1);
        } else {
            Matcher o = TOPUP_OBJ_RE.matcher(topupScope);
            if (o.find()) topup = o.group(1) != null ? o.group(1) : o.group(2);
        }
        if (topup == null || topup.trim().isEmpty()) {
            // Numeric topupBalance/topupTotal (叠号 shape): no label.
            Matcher bal = TOPUP_BALANCE_RE.matcher(topupScope);
            Matcher tot = TOPUP_TOTAL_RE.matcher(topupScope);
            boolean hasBal = bal.find();
            boolean hasTot = tot.find();
            if (hasBal) {
                try {
                    double b = Double.parseDouble(bal.group(1));
                    double total = hasTot
                            ? Double.parseDouble(tot.group(1)) : 0;
                    // Balance without total is still a reading
                    // (desktop parity).
                    topup = total > 0
                            ? "剩余 " + fmtNum(Math.max(0, b)) + "/"
                                    + fmtNum(total)
                            : "剩余 " + fmtNum(Math.max(0, b));
                } catch (Exception ignored) { }
            }
        }
        // topupLabel is free text: append only when the segment
        // passes the strict whitelist, so it can neither pose as
        // quota nor poison a real percent reading into rejection.
        String topupSuffix = topup != null && !topup.trim().isEmpty()
                && QuotaProbe.isQuotaLabel("附加 " + topup.trim())
                ? " · 附加 " + topup.trim() : "";
        if (unlimited) {
            String base = rowValue.isEmpty() ? "无限额度" : rowValue;
            return base.length() + topupSuffix.length() <= 80
                    ? base + topupSuffix : base;
        }
        if (m.find()) {
            double used;
            try {
                used = Double.parseDouble(m.group(1));
            } catch (Exception e) {
                return "";
            }
            // percentUsed can exceed 100 (overage / topup burn):
            // clamp to exhausted instead of discarding the signal.
            used = Math.max(0, Math.min(100, used));
            long left = Math.max(0, Math.min(100, Math.round(100 - used)));
            StringBuilder sb = new StringBuilder("剩余 ").append(left)
                    .append("%（已用 ").append(Math.round(used)).append("%）");
            Matcher r = RESET_RE.matcher(text);
            String reset = r.find() ? fmtReset(r.group(1).trim()) : "";
            if (!reset.isEmpty()) sb.append(" · ").append(reset);
            else if (!subtitle.isEmpty() && subtitle.length() <= 40
                    && QuotaProbe.isQuotaLabel(
                            sb + " · " + subtitle)) {
                // statusSubtitle is free text: append only when the
                // combined label still passes the whitelist.
                sb.append(" · ").append(subtitle);
            }
            if (sb.length() + topupSuffix.length() <= 80) {
                sb.append(topupSuffix);
            }
            return sb.toString();
        }
        if (!rowValue.isEmpty()) {
            StringBuilder sb = new StringBuilder(rowValue);
            Matcher r = RESET_RE.matcher(text);
            if (r.find()) {
                String reset = fmtReset(r.group(1).trim());
                if (!reset.isEmpty()) sb.append(" · ").append(reset);
            }
            if (sb.length() + topupSuffix.length() <= 80) {
                sb.append(topupSuffix);
            }
            return sb.toString();
        }
        if ("DEPLETED".equals(quotaStatus)
                || "DEPLETED".equals(stateValue)) return "已用尽";
        if ("LOW".equals(quotaStatus)
                || "LOW".equals(stateValue)) return "额度偏低";
        // 叠号 map_muse_subscription_value: a usage object with a
        // state but no percent/label still means quota is fine;
        // returning "" here showed 额度未知 for healthy accounts.
        if (!stateValue.isEmpty()) return "额度充足";
        String topupOnly = topup != null && !topup.trim().isEmpty()
                ? "附加额度 " + topup.trim() : "";
        return QuotaProbe.isQuotaLabel(topupOnly) ? topupOnly : "";
    }

    // ------------------------------------------------------------ Hark

    private static Double jsonNumber(String text, String... keys) {
        for (String key : keys) {
            Matcher m = Pattern.compile(
                    "\"" + Pattern.quote(key) + "\"\\s*:\\s*\"?(-?[\\d.]+)",
                    Pattern.CASE_INSENSITIVE).matcher(text);
            if (m.find()) {
                try {
                    return Double.parseDouble(m.group(1));
                } catch (Exception ignored) { }
            }
        }
        return null;
    }

    private static String jsonString(String text, String... keys) {
        for (String key : keys) {
            Matcher m = Pattern.compile(
                    "\"" + Pattern.quote(key) + "\"\\s*:\\s*\"([^\"]+)\"",
                    Pattern.CASE_INSENSITIVE).matcher(text);
            if (m.find()) return m.group(1);
            Double n = jsonNumber(text, key);
            if (n != null) return String.valueOf(n.longValue());
        }
        return "";
    }

    /** Object body for "key":{...} (one nesting level), or "". */
    private static String jsonObject(String text, String key) {
        Matcher m = Pattern.compile(
                "\"" + Pattern.quote(key) + "\"\\s*:\\s*\\{",
                Pattern.CASE_INSENSITIVE).matcher(text);
        if (!m.find()) return "";
        int start = m.end();
        int depth = 1;
        for (int i = start; i < text.length() && depth > 0; i++) {
            char c = text.charAt(i);
            if (c == '{') depth++;
            else if (c == '}') {
                depth--;
                if (depth == 0) return text.substring(start, i);
            }
        }
        return text.substring(start);
    }

    private static final class Window {
        String label;
        double used;
        double limit;
        String resetsAt = "";
        double ratio() { return limit > 0 ? used / limit : 0; }
    }

    private static Window harkWindow(String text, String key, String label) {
        String obj = jsonObject(text, key);
        Double used;
        Double limit;
        String resetsAt;
        if (!obj.isEmpty()) {
            used = jsonNumber(obj, "used", "usage", "consumed", "spent");
            limit = jsonNumber(obj, "limit", "total", "quota", "cap",
                    "allowance");
            resetsAt = jsonString(obj, "resetsAt", "resetAt");
            if (resetsAt.isEmpty()) {
                resetsAt = jsonString(text, key + "ResetsAt", key + "ResetAt");
            }
        } else {
            used = jsonNumber(text, key + "Used", key + "_used");
            limit = jsonNumber(text, key + "Limit", key + "_limit",
                    key + "Total");
            resetsAt = jsonString(text, key + "ResetsAt", key + "ResetAt");
        }
        if (used == null || limit == null || limit <= 0 || used < 0) {
            return null;
        }
        Window w = new Window();
        w.label = label;
        w.used = used;
        w.limit = limit;
        w.resetsAt = resetsAt;
        return w;
    }

    private static String fmtNum(double v) {
        return v == Math.floor(v)
                ? String.valueOf((long) v)
                : String.valueOf(Math.round(v * 10) / 10.0);
    }

    /** Parse Hark /api/billing/summary into a quota label, or "". */
    static String parseHarkBillingSummary(String text) {
        if (text == null || text.isEmpty()) return "";
        Window daily = harkWindow(text, "daily", "今日");
        Window pool = harkWindow(text, "pool", "额度池");
        if (daily == null && pool == null) {
            // 叠号 fallback shape: usage/billing/credits/subscription
            // node (or root) with remaining/total/used counters.
            String node = "";
            for (String k : new String[]{"usage", "billing",
                    "credits", "subscription"}) {
                node = jsonObject(text, k);
                if (!node.isEmpty()) break;
            }
            if (node.isEmpty()) node = text;
            Double rem = jsonNumber(node, "remaining",
                    "remaining_credits", "remainingCredits",
                    "credits_remaining", "creditsRemaining", "balance",
                    "creditBalance", "left");
            Double tot = jsonNumber(node, "total", "limit",
                    "total_credits", "totalCredits", "max", "allowance");
            Double usedN = jsonNumber(node, "used", "used_credits",
                    "usedCredits", "consumed");
            if (tot != null && tot > 0 && (usedN != null || rem != null)) {
                double used = Math.max(0, usedN != null ? usedN
                        : Math.max(0, tot - (rem == null ? 0 : rem)));
                long leftPct = Math.max(0, Math.min(100,
                        Math.round((1 - used / tot) * 100)));
                StringBuilder sb = new StringBuilder("剩余 ")
                        .append(leftPct).append("%（已用 ")
                        .append(fmtNum(used)).append('/')
                        .append(fmtNum(tot)).append('）');
                String reset = fmtReset(jsonString(node,
                        "resets_at", "resetsAt"));
                if (!reset.isEmpty()) sb.append(" · ").append(reset);
                return trimLabel(sb.toString(), 80);
            }
            if (rem != null) return "剩余 " + Math.round(rem);
            return "";
        }
        List<Window> windows = new ArrayList<>();
        if (daily != null) windows.add(daily);
        if (pool != null) windows.add(pool);
        windows.sort((a, b) -> Double.compare(b.ratio(), a.ratio()));
        StringBuilder sb = new StringBuilder();
        for (Window w : windows) {
            if (sb.length() > 0) sb.append(" · ");
            long leftPct = Math.max(0, Math.min(100,
                    Math.round((1 - w.ratio()) * 100)));
            sb.append(w.label).append("剩余 ").append(leftPct)
                    .append("%（已用 ").append(fmtNum(w.used))
                    .append('/').append(fmtNum(w.limit)).append('）');
        }
        String reset = fmtReset(windows.get(0).resetsAt);
        if (!reset.isEmpty()) sb.append(" · ").append(reset);
        return trimLabel(sb.toString(), 80);
    }

    // ------------------------------------------------------------ shared

    private static String trimLabel(String s, int max) {
        return s.length() > max ? s.substring(0, max) : s;
    }

    /** "M月D日 周X HH:mm 重置" from ISO / epoch s / epoch ms, or "". */
    static String fmtReset(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "";
        String v = raw.trim();
        long ms = -1;
        try {
            double n = Double.parseDouble(v);
            if (n > 1e11) ms = (long) n;
            else if (n > 1e9) ms = (long) (n * 1000);
        } catch (Exception ignored) { }
        if (ms < 0) {
            String[] patterns = {
                    "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
                    "yyyy-MM-dd'T'HH:mm:ssXXX",
                    "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                    "yyyy-MM-dd'T'HH:mm:ss'Z'",
                    "yyyy-MM-dd HH:mm:ss"};
            for (String pattern : patterns) {
                try {
                    SimpleDateFormat f =
                            new SimpleDateFormat(pattern, Locale.ROOT);
                    if (pattern.endsWith("'Z'")) {
                        f.setTimeZone(TimeZone.getTimeZone("UTC"));
                    }
                    ms = f.parse(v).getTime();
                    break;
                } catch (Exception ignored) { }
            }
        }
        if (ms <= 0) return "";
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        String[] wd = {"周日", "周一", "周二", "周三", "周四", "周五", "周六"};
        return String.format(Locale.ROOT, "%d月%d日 %s %02d:%02d 重置",
                c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH),
                wd[c.get(Calendar.DAY_OF_WEEK) - 1],
                c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
    }

    // ------------------------------------------------- strict auth JSON

    /**
     * Raw value of a TOP-LEVEL key in a JSON object body, or null.
     * Strict: the body must be one JSON object; nested keys and
     * string contents never match (the old contains("\"ok\":true")
     * accepted {"ok":false,"x":{"ok":true}} and quoted text).
     */
    static String topLevelJsonValue(String body, String key) {
        if (body == null) return null;
        String t = body.trim();
        if (!t.startsWith("{") || !t.endsWith("}")) return null;
        int i = 1;
        int n = t.length();
        while (i < n) {
            while (i < n && (Character.isWhitespace(t.charAt(i))
                    || t.charAt(i) == ',')) i++;
            if (i >= n || t.charAt(i) == '}') break;
            if (t.charAt(i) != '"') return null;
            int keyStart = ++i;
            StringBuilder k = new StringBuilder();
            boolean closed = false;
            while (i < n) {
                char c = t.charAt(i);
                if (c == '\\' && i + 1 < n) {
                    k.append(t.charAt(i + 1));
                    i += 2;
                    continue;
                }
                if (c == '"') { closed = true; i++; break; }
                k.append(c);
                i++;
            }
            if (!closed) return null;
            while (i < n && Character.isWhitespace(t.charAt(i))) i++;
            if (i >= n || t.charAt(i) != ':') return null;
            i++;
            while (i < n && Character.isWhitespace(t.charAt(i))) i++;
            int valueStart = i;
            int depth = 0;
            boolean inStr = false;
            boolean esc = false;
            while (i < n) {
                char c = t.charAt(i);
                if (esc) { esc = false; i++; continue; }
                if (c == '\\' && inStr) { esc = true; i++; continue; }
                if (c == '"') { inStr = !inStr; i++; continue; }
                if (!inStr) {
                    if (c == '{' || c == '[') depth++;
                    else if (c == '}' || c == ']') {
                        if (depth == 0) break;
                        depth--;
                    } else if (c == ',' && depth == 0) break;
                }
                i++;
            }
            if (k.toString().equals(key)) {
                return t.substring(valueStart, i).trim();
            }
        }
        return null;
    }

    /** Muse /api/auth/check: top-level {"ok":true} only. */
    static boolean museAuthOk(String body) {
        return "true".equals(topLevelJsonValue(body, "ok"));
    }

    /** Hark get-session: top-level user/session object, non-null. */
    static boolean harkSessionLoggedIn(String body) {
        String user = topLevelJsonValue(body, "user");
        if (user != null && user.startsWith("{")
                && user.length() > 2) return true;
        String session = topLevelJsonValue(body, "session");
        return session != null && session.startsWith("{")
                && session.length() > 2;
    }

    // ------------------------------------------------------------ HTTP

    private static final class Response {
        int status;
        String text = "";
        /** Non-2xx body snippet (capped), for WAF/proxy error
         *  classification only; {@code text} stays 2xx-only so
         *  existing parsers never see an error page. */
        String errorText = "";
        String finalUrl = "";
        String location = "";
    }

    /**
     * Proxy/WAF HTML error （叠号 v0.9.15 protocol_client, narrowed
     * to HTML/challenge markers only — upstream also counted every
     * 5xx and any 403 mentioning "proxy", too broad here): a 403
     * whose body is an HTML challenge page is a proxy/risk-control
     * block, not proof the session logged out. JSON 403s stay auth
     * rejections. 407 is a proxy-auth error. Error classification
     * only; no quota change. Desktop parity:
     * nativeQuota.ts isProxyOrWafHtmlError.
     */
    static boolean isProxyOrWafHtmlError(int status, String body) {
        if (status == 407) return true;
        if (status != 403 || body == null) return false;
        String trimmed = body.trim();
        if (trimmed.isEmpty()
                || trimmed.startsWith("{")
                || trimmed.startsWith("[")) return false;
        String low = trimmed.toLowerCase(Locale.ROOT);
        return trimmed.startsWith("<")
                || low.contains("<!doctype html")
                || low.contains("<html")
                || low.contains("just a moment")
                || low.contains("cloudflare")
                || low.contains("attention required");
    }

    private static String errorSnippet(String body) {
        if (body == null) return "";
        return body.length() > 4096 ? body.substring(0, 4096) : body;
    }

    // ------------------------------------------ per-account proxy
    //
    // 叠号 model: the protocol client ALWAYS goes through the
    // account's effective proxy (proxy_bridge.rs bridges
    // http+auth/https/socks5(h) to a local HTTP proxy; failure is
    // fail-closed, never direct). Android HttpURLConnection cannot
    // do SOCKS5 auth / https proxies / per-request proxy auth
    // (Authenticator is process-wide and would cross accounts), so
    // proxied requests use a hand-rolled tunnel transport:
    // CONNECT (http/https proxy, Basic auth) or SOCKS5/SOCKS4(a)
    // handshake with domain target (remote DNS), then TLS to the
    // origin with SNI + hostname verification, then HTTP/1.1.
    // {rand}/{RAND} expands per connection (rotating proxies).

    static final class ProxyConfig {
        String scheme;
        String host;
        int port;
        String username;
        String password;
        String raw;
        /** Account front relay (叠号 v0.9.13): chain relay ->
         *  this landing proxy -> target. Null = no relay. */
        ProxyConfig relay;
    }

    /** Parse a proxy URL; null when unsupported/unparseable. */
    static ProxyConfig parseProxy(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return null;
        String withScheme = trimmed.matches(
                "(?i)^[a-z][a-z0-9+.-]*://.*")
                ? trimmed : "http://" + trimmed;
        try {
            // URI, not URL: java.net.URL rejects socks* schemes.
            java.net.URI u = new java.net.URI(
                    withScheme.replace("{rand}", "rand")
                            .replace("{RAND}", "rand"));
            String scheme = u.getScheme() == null ? ""
                    : u.getScheme().toLowerCase(Locale.ROOT);
            if ("socks".equals(scheme)) scheme = "socks5";
            if (!scheme.equals("http") && !scheme.equals("https")
                    && !scheme.equals("socks5")
                    && !scheme.equals("socks5h")
                    && !scheme.equals("socks4")) return null;
            if (u.getHost() == null || u.getHost().isEmpty()) return null;
            ProxyConfig c = new ProxyConfig();
            c.scheme = scheme;
            c.host = u.getHost();
            c.port = u.getPort() > 0 ? u.getPort()
                    : "https".equals(scheme) ? 443
                    : scheme.startsWith("socks") ? 1080 : 8080;
            String ui = u.getRawUserInfo();
            if (ui != null && !ui.isEmpty()) {
                int colon = ui.indexOf(':');
                c.username = URLDecoder.decode(
                        colon >= 0 ? ui.substring(0, colon) : ui,
                        "UTF-8");
                c.password = colon >= 0 ? URLDecoder.decode(
                        ui.substring(colon + 1), "UTF-8") : null;
            }
            c.raw = trimmed;
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    private static ProxyConfig expandRandProxy(ProxyConfig base) {
        if (base == null || base.raw == null
                || !(base.raw.contains("{rand}")
                        || base.raw.contains("{RAND}"))) {
            return base;
        }
        String rand = java.util.UUID.randomUUID().toString()
                .replace("-", "").substring(0, 8);
        ProxyConfig c = parseProxy(base.raw
                .replace("{rand}", rand).replace("{RAND}", rand));
        return c != null ? c : base;
    }

    private static String basicAuth(ProxyConfig p) {
        if (p.username == null && p.password == null) return null;
        String token = (p.username == null ? "" : p.username) + ":"
                + (p.password == null ? "" : p.password);
        return "Basic " + java.util.Base64.getEncoder().encodeToString(
                token.getBytes(StandardCharsets.UTF_8));
    }

    private static Socket connectTcp(String host, int port)
            throws Exception {
        Socket sock = new Socket();
        sock.connect(new InetSocketAddress(host, port), 10_000);
        sock.setSoTimeout(15_000);
        sock.setTcpNoDelay(true);
        return sock;
    }

    private static Socket wrapTls(Socket sock, String host)
            throws Exception {
        SSLSocketFactory factory =
                (SSLSocketFactory) SSLSocketFactory.getDefault();
        SSLSocket secure = (SSLSocket) factory.createSocket(
                sock, host, sock.getPort(), true);
        SSLParameters params = secure.getSSLParameters();
        params.setEndpointIdentificationAlgorithm("HTTPS");
        try {
            params.setServerNames(java.util.Collections.singletonList(
                    new SNIHostName(host)));
        } catch (Exception ignored) { }
        secure.setSSLParameters(params);
        secure.setSoTimeout(15_000);
        secure.startHandshake();
        return secure;
    }

    /** Total budget for one proxy handshake step / HTTP head.
     *  叠号 v0.8.0 proxy_bridge wraps read_http_head in
     *  CONNECT_TIMEOUT; a per-read SoTimeout alone lets a
     *  slow-drip peer (1 byte per interval) hang a quota
     *  request forever, so every read gets only the time
     *  remaining until the deadline. */
    static final long PROXY_HEAD_TIMEOUT_MS = 15_000;

    private static void armDeadline(Socket sock, long deadlineMs)
            throws Exception {
        long remain = deadlineMs - System.currentTimeMillis();
        if (remain <= 0) throw new Exception("代理响应头超时");
        sock.setSoTimeout((int) Math.min(remain, Integer.MAX_VALUE));
    }

    private static byte[] readExact(Socket sock, int n)
            throws Exception {
        return readExact(sock, n,
                System.currentTimeMillis() + PROXY_HEAD_TIMEOUT_MS);
    }

    static byte[] readExact(Socket sock, int n, long deadlineMs)
            throws Exception {
        byte[] buf = new byte[n];
        int off = 0;
        InputStream in = sock.getInputStream();
        while (off < n) {
            armDeadline(sock, deadlineMs);
            int r;
            try {
                r = in.read(buf, off, n - off);
            } catch (java.net.SocketTimeoutException e) {
                throw new Exception("代理响应头超时");
            }
            if (r < 0) throw new Exception("代理连接提前关闭");
            off += r;
        }
        sock.setSoTimeout(15_000);
        return buf;
    }

    private static void socks5Connect(Socket sock, ProxyConfig p,
                                      String host, int port)
            throws Exception {
        OutputStream out = sock.getOutputStream();
        boolean hasAuth = p.username != null || p.password != null;
        out.write(hasAuth ? new byte[]{5, 2, 0, 2}
                : new byte[]{5, 1, 0});
        out.flush();
        byte[] method = readExact(sock, 2);
        if (method[0] != 5) throw new Exception("SOCKS5 协议版本不匹配");
        if (method[1] == 2) {
            if (!hasAuth) {
                throw new Exception("SOCKS5 代理需要认证");
            }
            byte[] user = (p.username == null ? "" : p.username)
                    .getBytes(StandardCharsets.UTF_8);
            byte[] pass = (p.password == null ? "" : p.password)
                    .getBytes(StandardCharsets.UTF_8);
            if (user.length > 255 || pass.length > 255) {
                throw new Exception("SOCKS5 用户名或密码过长");
            }
            ByteArrayOutputStream auth = new ByteArrayOutputStream();
            auth.write(1); auth.write(user.length); auth.write(user);
            auth.write(pass.length); auth.write(pass);
            out.write(auth.toByteArray());
            out.flush();
            byte[] resp = readExact(sock, 2);
            if (resp[1] != 0) throw new Exception("SOCKS5 用户名或密码错误");
        } else if (method[1] == (byte) 0xff) {
            throw new Exception("SOCKS5 服务端拒绝了所有认证方式");
        } else if (method[1] != 0) {
            throw new Exception("不支持的 SOCKS5 认证方式");
        }
        ByteArrayOutputStream req = new ByteArrayOutputStream();
        req.write(5); req.write(1); req.write(0);
        InetAddress ip = parseIpLiteral(host);
        if (ip != null) {
            byte[] addr = ip.getAddress();
            req.write(addr.length == 4 ? 1 : 4);
            req.write(addr);
        } else {
            byte[] h = host.getBytes(StandardCharsets.UTF_8);
            if (h.length == 0 || h.length > 255) {
                throw new Exception("目标域名长度无效");
            }
            req.write(3); req.write(h.length); req.write(h);
        }
        req.write((port >> 8) & 0xff); req.write(port & 0xff);
        out.write(req.toByteArray());
        out.flush();
        byte[] head = readExact(sock, 4);
        if (head[0] != 5 || head[1] != 0) {
            throw new Exception("SOCKS5 CONNECT 失败，状态码: "
                    + (head[1] & 0xff));
        }
        if (head[3] == 1) readExact(sock, 6);
        else if (head[3] == 3) {
            int len = readExact(sock, 1)[0] & 0xff;
            readExact(sock, len + 2);
        } else if (head[3] == 4) readExact(sock, 18);
        else throw new Exception("SOCKS5 返回未知地址类型");
    }

    private static InetAddress parseIpLiteral(String host) {
        if (host.matches("\\d+\\.\\d+\\.\\d+\\.\\d+")
                || host.contains(":")) {
            try {
                return InetAddress.getByName(host);
            } catch (Exception e) {
                return null;
            }
        }
        return null;
    }

    private static void socks4Connect(Socket sock, ProxyConfig p,
                                      String host, int port)
            throws Exception {
        OutputStream out = sock.getOutputStream();
        InetAddress ip = parseIpLiteral(host);
        ByteArrayOutputStream req = new ByteArrayOutputStream();
        req.write(4); req.write(1);
        req.write((port >> 8) & 0xff); req.write(port & 0xff);
        if (ip != null && ip.getAddress().length == 4) {
            req.write(ip.getAddress());
        } else {
            req.write(new byte[]{0, 0, 0, 1}); // SOCKS4a marker
        }
        req.write((p.username == null ? "" : p.username)
                .getBytes(StandardCharsets.UTF_8));
        req.write(0);
        if (ip == null) {
            req.write(host.getBytes(StandardCharsets.UTF_8));
            req.write(0);
        }
        out.write(req.toByteArray());
        out.flush();
        byte[] resp = readExact(sock, 8);
        if (resp[1] != 90) {
            throw new Exception("SOCKS4 CONNECT 失败，状态码: "
                    + (resp[1] & 0xff));
        }
    }

    /** Read an HTTP head (status/headers) from a tunnel socket. */
    private static String readHttpHead(Socket sock) throws Exception {
        return readHttpHead(sock,
                System.currentTimeMillis() + PROXY_HEAD_TIMEOUT_MS);
    }

    static String readHttpHead(Socket sock, long deadlineMs)
            throws Exception {
        InputStream in = sock.getInputStream();
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int matched = 0;
        byte[] end = {'\r', '\n', '\r', '\n'};
        while (buf.size() < 32 * 1024) {
            armDeadline(sock, deadlineMs);
            int b;
            try {
                b = in.read();
            } catch (java.net.SocketTimeoutException e) {
                throw new Exception("代理响应头超时");
            }
            if (b < 0) throw new Exception("代理连接提前关闭");
            buf.write(b);
            matched = b == end[matched] ? matched + 1
                    : b == '\r' ? 1 : 0;
            if (matched == 4) {
                // Restore the per-read budget for the body phase;
                // the head deadline must not starve it.
                sock.setSoTimeout(15_000);
                return buf.toString("ISO-8859-1");
            }
        }
        throw new Exception("HTTP 响应头过大");
    }

    /** Handshake through an already-connected proxy to host:port. */
    private static void handshakeVia(Socket sock, ProxyConfig via,
                                     String host, int port)
            throws Exception {
        if ("http".equals(via.scheme) || "https".equals(via.scheme)) {
            String authority = host.contains(":")
                    ? "[" + host + "]:" + port : host + ":" + port;
            StringBuilder req = new StringBuilder()
                    .append("CONNECT ").append(authority)
                    .append(" HTTP/1.1\r\nHost: ").append(authority)
                    .append("\r\n");
            String auth = basicAuth(via);
            if (auth != null) {
                req.append("Proxy-Authorization: ").append(auth)
                        .append("\r\n");
            }
            req.append("\r\n");
            sock.getOutputStream().write(
                    req.toString().getBytes(StandardCharsets.UTF_8));
            sock.getOutputStream().flush();
            String head = readHttpHead(sock);
            int code = parseStatusLine(head);
            if (code < 200 || code >= 300) {
                throw new Exception("前置代理拒绝 CONNECT: "
                        + head.split("\r\n")[0]);
            }
        } else if ("socks4".equals(via.scheme)) {
            socks4Connect(sock, via, host, port);
        } else {
            socks5Connect(sock, via, host, port);
        }
    }

    /**
     * One proxied HTTP request (no redirect following; the caller
     * loop handles redirects so Cookie stripping still applies).
     * Throws on any proxy failure — never falls back to direct.
     */
    private static Response proxiedOnce(ProxyConfig base, String url,
                                        String method, String cookie,
                                        String ua,
                                        Map<String, String> headers,
                                        String body) throws Exception {
        ProxyConfig p = expandRandProxy(base);
        URL u = new URL(url);
        boolean targetTls = "https".equalsIgnoreCase(u.getProtocol());
        String host = u.getHost();
        int port = u.getPort() > 0 ? u.getPort() : targetTls ? 443 : 80;
        ProxyConfig relay = expandRandProxy(p.relay);
        Socket sock = relay != null
                ? connectTcp(relay.host, relay.port)
                : connectTcp(p.host, p.port);
        try {
            if (relay != null) {
                // Fail-closed: relay failure throws, never dials
                // the landing proxy directly (叠号 v0.9.13, but
                // without upstream's silent-drop of bad relays).
                if ("https".equals(relay.scheme)) {
                    sock = wrapTls(sock, relay.host);
                }
                handshakeVia(sock, relay, p.host, p.port);
            }
            boolean httpProxy = "http".equals(p.scheme)
                    || "https".equals(p.scheme);
            if ("https".equals(p.scheme)) sock = wrapTls(sock, p.host);
            String path = u.getPath() == null || u.getPath().isEmpty()
                    ? "/" : u.getPath();
            if (u.getQuery() != null) path += "?" + u.getQuery();
            String requestTarget = path;
            if (httpProxy && !targetTls) {
                // Absolute-form to the proxy (叠号 bridge plain HTTP).
                requestTarget = url;
            } else if (httpProxy) {
                String authority = host.contains(":")
                        ? "[" + host + "]:" + port : host + ":" + port;
                StringBuilder req = new StringBuilder()
                        .append("CONNECT ").append(authority)
                        .append(" HTTP/1.1\r\nHost: ").append(authority)
                        .append("\r\n");
                String auth = basicAuth(p);
                if (auth != null) {
                    req.append("Proxy-Authorization: ").append(auth)
                            .append("\r\n");
                }
                req.append("\r\n");
                sock.getOutputStream().write(
                        req.toString().getBytes(StandardCharsets.UTF_8));
                sock.getOutputStream().flush();
                String head = readHttpHead(sock);
                int code = parseStatusLine(head);
                if (code < 200 || code >= 300) {
                    throw new Exception("上游 HTTP 代理拒绝 CONNECT: "
                            + head.split("\r\n")[0]);
                }
                sock = wrapTls(sock, host);
            } else if ("socks4".equals(p.scheme)) {
                socks4Connect(sock, p, host, port);
                if (targetTls) sock = wrapTls(sock, host);
            } else {
                socks5Connect(sock, p, host, port);
                if (targetTls) sock = wrapTls(sock, host);
            }
            // Origin request over the tunnel / to the proxy.
            StringBuilder req = new StringBuilder();
            req.append(method).append(' ').append(requestTarget)
                    .append(" HTTP/1.1\r\n");
            req.append("Host: ").append(host.contains(":")
                    ? "[" + host + "]" : host);
            if ((targetTls && port != 443) || (!targetTls && port != 80)) {
                req.append(':').append(port);
            }
            req.append("\r\n");
            if (ua != null && !ua.isEmpty()) {
                req.append("User-Agent: ").append(ua).append("\r\n");
            }
            if (cookie != null && !cookie.isEmpty()) {
                req.append("Cookie: ").append(cookie).append("\r\n");
            }
            if (headers != null) {
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    req.append(e.getKey()).append(": ")
                            .append(e.getValue()).append("\r\n");
                }
            }
            if (httpProxy && !targetTls) {
                String auth = basicAuth(p);
                if (auth != null) {
                    req.append("Proxy-Authorization: ").append(auth)
                            .append("\r\n");
                }
            }
            req.append("Accept-Encoding: gzip, deflate\r\n");
            byte[] bodyBytes = body == null ? null
                    : body.getBytes(StandardCharsets.UTF_8);
            if (bodyBytes != null) {
                req.append("Content-Length: ").append(bodyBytes.length)
                        .append("\r\n");
            }
            req.append("Connection: close\r\n\r\n");
            OutputStream out = sock.getOutputStream();
            out.write(req.toString().getBytes(StandardCharsets.UTF_8));
            if (bodyBytes != null) out.write(bodyBytes);
            out.flush();
            return readHttpResponse(sock);
        } finally {
            try { sock.close(); } catch (Exception ignored) { }
        }
    }

    private static int parseStatusLine(String head) {
        String[] parts = head.split("\r\n")[0].split(" ");
        if (parts.length < 2) return 0;
        try {
            return Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    private static Response readHttpResponse(Socket sock)
            throws Exception {
        String head = readHttpHead(sock);
        Response r = new Response();
        r.status = parseStatusLine(head);
        Map<String, String> headers = new LinkedHashMap<>();
        for (String line : head.split("\r\n")) {
            int colon = line.indexOf(':');
            if (colon > 0) {
                headers.put(line.substring(0, colon).trim()
                                .toLowerCase(Locale.ROOT),
                        line.substring(colon + 1).trim());
            }
        }
        r.location = headers.getOrDefault("location", "");
        InputStream in = new BufferedInputStream(sock.getInputStream());
        String encoding = headers.getOrDefault("content-encoding", "");
        if (encoding.contains("gzip")) in = new GZIPInputStream(in);
        else if (encoding.contains("deflate")) {
            in = new InflaterInputStream(in);
        }
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        if ("chunked".equalsIgnoreCase(
                headers.getOrDefault("transfer-encoding", ""))) {
            while (body.size() < 2_000_000) {
                String sizeLine = readLine(in);
                if (sizeLine == null) break;
                int size;
                try {
                    size = Integer.parseInt(
                            sizeLine.split(";")[0].trim(), 16);
                } catch (Exception e) {
                    break;
                }
                if (size <= 0) break;
                int remaining = size;
                byte[] buf = new byte[8192];
                while (remaining > 0) {
                    int n = in.read(buf, 0,
                            Math.min(buf.length, remaining));
                    if (n < 0) break;
                    body.write(buf, 0, n);
                    remaining -= n;
                }
                readLine(in); // trailing CRLF
            }
        } else {
            long length = -1;
            try {
                length = Long.parseLong(
                        headers.getOrDefault("content-length", "-1"));
            } catch (Exception ignored) { }
            byte[] buf = new byte[8192];
            long read = 0;
            int n;
            while ((n = in.read(buf)) > 0 && body.size() < 2_000_000) {
                body.write(buf, 0,
                        Math.min(n, 2_000_000 - body.size()));
                read += n;
                if (length >= 0 && read >= length) break;
            }
        }
        r.text = body.toString("UTF-8");
        return r;
    }

    private static String readLine(InputStream in) throws Exception {
        StringBuilder sb = new StringBuilder();
        int b;
        boolean any = false;
        while ((b = in.read()) >= 0) {
            any = true;
            if (b == '\n') break;
            if (b != '\r') sb.append((char) b);
            if (sb.length() > 8192) break;
        }
        return any ? sb.toString() : null;
    }


    /** Cookie must not cross hosts (or https->http) on redirect. */
    static boolean stripCookieOnRedirect(String fromUrl, String toUrl) {
        try {
            URL from = new URL(fromUrl);
            URL to = new URL(toUrl);
            if (!from.getHost().equalsIgnoreCase(to.getHost())) {
                return true;
            }
            return "https".equalsIgnoreCase(from.getProtocol())
                    && !"https".equalsIgnoreCase(to.getProtocol());
        } catch (Exception e) {
            return true;
        }
    }

    static boolean isRedirectStatus(int status) {
        return status == 301 || status == 302 || status == 303
                || status == 307 || status == 308;
    }

    /**
     * Protocol request with MANUAL redirect handling (max 3):
     * HttpURLConnection auto-follow would replay the Cookie header
     * to whatever host the redirect names. Cross-host (or
     * https->http) hops strip Cookie + next-action; the final
     * host/path is recorded in endpoints diagnostics.
     */
    private static Response request(Result out, String url, String method,
                                    String cookieHeader, String userAgent,
                                    Map<String, String> headers,
                                    String body, String diagLabel) {
        return request(out, url, method, cookieHeader, userAgent,
                headers, body, diagLabel, null);
    }

    private static Response request(Result out, String url, String method,
                                    String cookieHeader, String userAgent,
                                    Map<String, String> headers,
                                    String body, String diagLabel,
                                    ProxyConfig proxy) {
        Response r = new Response();
        String path = diagLabel;
        if (path == null) {
            try {
                path = new URL(url).getPath();
            } catch (Exception e) {
                path = url.split("\\?")[0];
            }
        }
        String currentUrl = url;
        String currentMethod = method;
        String currentBody = body;
        String currentCookie = cookieHeader;
        Map<String, String> currentHeaders = headers == null
                ? new LinkedHashMap<>() : new LinkedHashMap<>(headers);
        StringBuilder chain = new StringBuilder(path);
        for (int hop = 0; hop <= 3; hop++) {
            HttpURLConnection conn = null;
            try {
                if (proxy != null) {
                    // Fail-closed tunnel transport (see proxy section):
                    // any proxy failure throws, never direct.
                    Response pr = proxiedOnce(proxy, currentUrl,
                            currentMethod, currentCookie, userAgent,
                            currentHeaders, currentBody);
                    r.status = pr.status;
                    r.text = pr.text;
                    r.finalUrl = currentUrl;
                    String location = pr.location;
                    if (isRedirectStatus(r.status) && location != null
                            && !location.isEmpty() && hop < 3) {
                        String next = new URL(
                                new URL(currentUrl), location).toString();
                        if (stripCookieOnRedirect(currentUrl, next)) {
                            currentCookie = "";
                            currentHeaders.remove("next-action");
                            currentHeaders.remove("Next-Action");
                        }
                        if ((r.status == 301 || r.status == 302
                                || r.status == 303)
                                && !"GET".equals(currentMethod)
                                && !"HEAD".equals(currentMethod)) {
                            currentMethod = "GET";
                            currentBody = null;
                            currentHeaders.remove("Content-Type");
                        }
                        try {
                            URL u = new URL(next);
                            chain.append(":").append(r.status)
                                    .append("->").append(u.getHost())
                                    .append(u.getPath());
                        } catch (Exception ignored) {
                            chain.append(":").append(r.status)
                                    .append("->?");
                        }
                        currentUrl = next;
                        continue;
                    }
                    out.endpoints.add(chain + ":" + r.status);
                    out.finalUrl = r.finalUrl;
                    if (r.status >= 200 && r.status < 300) out.okCount++;
                    else {
                        r.errorText = errorSnippet(r.text);
                        r.text = "";
                    }
                    return r;
                }
                conn = (HttpURLConnection)
                        new URL(currentUrl).openConnection();
                conn.setRequestMethod(currentMethod);
                // 叠号 protocol client: connect 10s, total 15s.
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(15_000);
                conn.setInstanceFollowRedirects(false);
                if (userAgent != null && !userAgent.isEmpty()) {
                    conn.setRequestProperty("User-Agent", userAgent);
                }
                if (currentCookie != null && !currentCookie.isEmpty()) {
                    conn.setRequestProperty("Cookie", currentCookie);
                }
                for (Map.Entry<String, String> e
                        : currentHeaders.entrySet()) {
                    conn.setRequestProperty(e.getKey(), e.getValue());
                }
                if (currentBody != null) {
                    conn.setDoOutput(true);
                    byte[] bytes =
                            currentBody.getBytes(StandardCharsets.UTF_8);
                    conn.setRequestProperty("Content-Length",
                            String.valueOf(bytes.length));
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bytes);
                    }
                }
                r.status = conn.getResponseCode();
                r.finalUrl = currentUrl;
                String location = conn.getHeaderField("Location");
                if (isRedirectStatus(r.status) && location != null
                        && !location.isEmpty() && hop < 3) {
                    String next = new URL(new URL(currentUrl), location)
                            .toString();
                    boolean strip = stripCookieOnRedirect(
                            currentUrl, next);
                    if (strip) {
                        currentCookie = "";
                        currentHeaders.remove("next-action");
                        currentHeaders.remove("Next-Action");
                    }
                    if (r.status == 301 || r.status == 302
                            || r.status == 303) {
                        if (!"GET".equals(currentMethod)
                                && !"HEAD".equals(currentMethod)) {
                            currentMethod = "GET";
                            currentBody = null;
                            currentHeaders.remove("Content-Type");
                        }
                    }
                    try {
                        URL u = new URL(next);
                        chain.append(":").append(r.status)
                                .append("->").append(u.getHost())
                                .append(u.getPath());
                    } catch (Exception ignored) {
                        chain.append(":").append(r.status).append("->?");
                    }
                    currentUrl = next;
                    continue;
                }
                out.endpoints.add(chain + ":" + r.status);
                out.finalUrl = r.finalUrl;
                if (r.status >= 200 && r.status < 300) {
                    out.okCount++;
                    InputStream in = conn.getInputStream();
                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader br = new BufferedReader(
                            new InputStreamReader(in,
                                    StandardCharsets.UTF_8))) {
                        char[] buf = new char[8192];
                        int n;
                        while ((n = br.read(buf)) > 0
                                && sb.length() < 2_000_000) {
                            sb.append(buf, 0, Math.min(n,
                                    2_000_000 - sb.length()));
                        }
                    }
                    r.text = sb.toString();
                } else {
                    // Capped error-body snippet for WAF/proxy
                    // classification (isProxyOrWafHtmlError);
                    // text stays empty on non-2xx as before.
                    try {
                        InputStream err = conn.getErrorStream();
                        if (err != null) {
                            StringBuilder sb = new StringBuilder();
                            try (BufferedReader br = new BufferedReader(
                                    new InputStreamReader(err,
                                            StandardCharsets.UTF_8))) {
                                char[] buf = new char[1024];
                                int n;
                                while (sb.length() < 4096
                                        && (n = br.read(buf)) > 0) {
                                    sb.append(buf, 0, Math.min(n,
                                            4096 - sb.length()));
                                }
                            }
                            r.errorText = sb.toString();
                        }
                    } catch (Exception ignored) { }
                }
                return r;
            } catch (Exception e) {
                out.endpoints.add(chain + ":err");
                r.status = 0;
                r.finalUrl = currentUrl;
                out.finalUrl = currentUrl;
                return r;
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        out.endpoints.add(chain + ":redirect-loop");
        return r;
    }

    /** 401 = not logged in. 403 is WAF / stale action id: callers
     *  fall through to discovery / page probe, never "未登录". */
    private static boolean isUnauth(int status) {
        return status == 401;
    }

    /**
     * Blocking native quota fetch for muse/hark. Never throws; an
     * empty label means the caller falls back to the in-page probe.
     */
    static Result fetch(String platform, String cookieHeader,
                        String userAgent) {
        return fetch(platform, cookieHeader, userAgent, "");
    }

    /**
     * Native quota through the account's per-account proxy
     * (proxyUrl from 叠号 import / sync). Configured-but-unusable
     * proxy = explicit failure, NO direct request (fail-closed).
     */
    static Result fetch(String platform, String cookieHeader,
                        String userAgent, String proxyUrl) {
        return fetch(platform, cookieHeader, userAgent, proxyUrl, "");
    }

    static Result fetch(String platform, String cookieHeader,
                        String userAgent, String proxyUrl,
                        String relayUrl) {
        Result out = new Result();
        if (!supports(platform)) {
            out.detail = "原生接口不支持该平台";
            return out;
        }
        if (cookieHeader == null || cookieHeader.trim().isEmpty()) {
            out.unauthenticated = true;
            out.detail = "原生接口无 Cookie（未登录）";
            return out;
        }
        ProxyConfig proxy = null;
        if (proxyUrl != null && !proxyUrl.trim().isEmpty()) {
            proxy = parseProxy(proxyUrl);
            if (proxy == null) {
                out.proxyFailed = true;
                out.detail = "代理不可用，已阻止直连：代理地址格式不支持";
                return out;
            }
            if (relayUrl != null && !relayUrl.trim().isEmpty()) {
                ProxyConfig relay = parseProxy(relayUrl);
                if (relay == null) {
                    out.proxyFailed = true;
                    out.detail = "前置代理不可用，已阻止直连："
                            + "前置代理地址格式不支持";
                    return out;
                }
                proxy.relay = relay;
            }
        } else if (relayUrl != null && !relayUrl.trim().isEmpty()) {
            out.proxyFailed = true;
            out.detail = "前置代理需配合独立代理使用，已阻止直连";
            return out;
        }
        // Ignore the caller's WebView UA (see CHROME_UA).
        try {
            if ("hark".equals(platform)) {
                fetchHark(out, cookieHeader, CHROME_UA, proxy);
            } else {
                fetchMuse(out, cookieHeader, CHROME_UA, proxy);
            }
            if (proxy != null && out.label.isEmpty()
                    && out.endpoints.stream()
                            .allMatch(e -> e.endsWith(":err"))) {
                out.proxyFailed = true;
                out.detail = "代理不可用，已阻止直连（" + out.detail + "）";
            }
        } catch (Exception e) {
            if (out.label.isEmpty()) out.detail = "原生接口请求失败";
        }
        out.detail = out.detail + " · Cookie "
                + cookieCount(cookieHeader) + " 个";
        compressEndpoints(out.endpoints);
        return out;
    }

    /** Collapse consecutive duplicate diag entries (48 chunk
     *  fetches) into {@code path:200x48} so the auth/action
     *  verdicts stay visible. Desktop parity. */
    static void compressEndpoints(List<String> endpoints) {
        if (endpoints == null) return;
        synchronized (endpoints) {
            List<String> out = new ArrayList<>();
            for (String entry : endpoints) {
                int last = out.size() - 1;
                String prev = last >= 0 ? out.get(last) : null;
                if (entry.equals(prev)) {
                    out.set(last, entry + "x2");
                } else if (prev != null && prev.startsWith(entry + "x")
                        && prev.substring(entry.length() + 1)
                                .matches("\\d+")) {
                    int count = Integer.parseInt(
                            prev.substring(entry.length() + 1));
                    out.set(last, entry + "x" + (count + 1));
                } else {
                    out.add(entry);
                }
            }
            endpoints.clear();
            endpoints.addAll(out);
        }
    }

    private static void fetchHark(Result out, String cookie, String ua,
                                  ProxyConfig proxy) {
        String origin = originFor("hark");
        Map<String, String> json = harkHeaders();
        Response session = request(out, origin + "/api/auth/get-session",
                "GET", cookie, ua, json, null, null, proxy);
        // 407 = proxy-auth failure (fail-closed, never "未登录").
        // A WAF/proxy HTML 403 is a network/risk-control block, not
        // a logout: fall through to billing, which gets its own
        // verdict (JSON 403 there still means NeedsAuth).
        if (session.status == 407) {
            out.proxyFailed = true;
            out.detail = "代理认证失败（HTTP 407），已阻止直连";
            return;
        }
        // Strict top-level user/session object (叠号 check_session):
        // "null" / {"user":null} / quoted "user" text = no login.
        // 叠号 protocol_hark: 401/403 on get-session or billing =
        // NeedsAuth (Muse keeps the 403 fall-through, see fetchMuse),
        // except a WAF/proxy HTML 403 (see above).
        if (isUnauth(session.status)
                || (session.status == 403
                        && !isProxyOrWafHtmlError(
                                session.status, session.errorText))
                || (session.status >= 200 && session.status < 300
                        && !harkSessionLoggedIn(session.text))) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        Response billing = request(out, origin + "/api/billing/summary",
                "GET", cookie, ua, json, null, null, proxy);
        if (billing.status == 407) {
            out.proxyFailed = true;
            out.detail = "代理认证失败（HTTP 407），已阻止直连";
            return;
        }
        if (isProxyOrWafHtmlError(billing.status, billing.errorText)) {
            // Network/proxy failure shape: empty label, NOT
            // unauthenticated — caller may still probe the page.
            out.detail = "原生接口被代理/风控拦截（HTTP "
                    + billing.status + "），非未登录";
            return;
        }
        if (isUnauth(billing.status) || billing.status == 403) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        out.label = parseHarkBillingSummary(billing.text);
        out.detail = out.label.isEmpty()
                ? "原生接口无额度信号" : "原生接口（Cookie 直连）";
    }

    /** POST the subscription server action (叠号 post_muse_sub_action).
     *  Records out.actionStatus; 403/404/405 mean stale action id or
     *  WAF and fall through to chunk discovery in fetchMuse. A 409
     *  ("action not found": raw POST missing Next router state) is
     *  retried once with Next-Router-State-Tree/RSC headers before
     *  the id is treated as stale. Desktop parity. */
    private static String postMuseSubAction(Result out, String cookie,
                                            String ua, String actionId,
                                            ProxyConfig proxy) {
        Response res = request(out, originFor("muse") + "/", "POST",
                cookie, ua, museActionHeaders(actionId, false),
                "[{\"includeAgreement\":true}]",
                "next-action", proxy);
        if (res.status == 409) {
            res = request(out, originFor("muse") + "/", "POST",
                    cookie, ua, museActionHeaders(actionId, true),
                    "[{\"includeAgreement\":true}]",
                    "next-action-router", proxy);
        }
        out.actionStatus = res.status;
        if (isUnauth(res.status)) {
            out.unauthenticated = true;
            noteActionResult(actionId, "");
            return "";
        }
        if (res.status == 407) {
            // Proxy-auth failure: fail-closed, not a stale id and
            // not a logout; the cached id stays valid.
            out.proxyFailed = true;
            out.detail = "代理认证失败（HTTP 407），已阻止直连";
            return "";
        }
        String label = res.status >= 200 && res.status < 300
                ? parseMuseSubscriptionRsc(res.text) : "";
        // Cache only on verified success; failure invalidates
        // cache — except a WAF/proxy HTML 403, which says nothing
        // about the id (network/risk-control block, not 未登录）.
        if (!isProxyOrWafHtmlError(res.status, res.errorText)) {
            noteActionResult(actionId, label);
        }
        return label;
    }

    private static void fetchMuse(Result out, String cookie, String ua,
                                  ProxyConfig proxy) {
        String origin = originFor("muse");
        // 叠号 auth_check first: POST /api/auth/check {} -> {ok:true}
        // (strict top-level parse). 401 or a 2xx non-ok body = not
        // logged in; 403/other = WAF/transient, keep going: the
        // action POST + discovery below get their own verdict.
        Map<String, String> jsonHeaders = museHeaders();
        jsonHeaders.put("Content-Type", "application/json");
        Response auth = request(out, origin + "/api/auth/check", "POST",
                cookie, ua, jsonHeaders, "{}", null, proxy);
        if (auth.status == 407) {
            out.proxyFailed = true;
            out.detail = "代理认证失败（HTTP 407），已阻止直连";
            return;
        }
        // A WAF/proxy HTML 403 here is not 未登录 either: it falls
        // through with other 403s to the action POST verdict.
        if (isUnauth(auth.status)
                || (auth.status >= 200 && auth.status < 300
                        && !museAuthOk(auth.text))) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        // Known action id first (verified cached discovery wins over
        // default); homepage chunk discovery when that stops working
        // — including a 403 action response (stale id / WAF), which
        // previously short-circuited as "未登录" with no discovery.
        String actionId = discoveredActionId != null
                ? discoveredActionId : DEFAULT_MUSE_SUB_ACTION_ID;
        out.actionFound = true;
        out.label = postMuseSubAction(out, cookie, ua, actionId, proxy);
        if (!out.label.isEmpty() || out.unauthenticated
                || out.proxyFailed) {
            if (!out.proxyFailed) {
                out.detail = out.label.isEmpty()
                        ? "原生接口未登录" : "原生接口（Cookie 直连）";
            }
            return;
        }
        Map<String, String> html = museHeaders();
        Response home = request(out, origin + "/", "GET", cookie, ua,
                html, null, null, proxy);
        if (home.status == 407) {
            out.proxyFailed = true;
            out.detail = "代理认证失败（HTTP 407），已阻止直连";
            return;
        }
        if (home.text.isEmpty()) {
            out.detail = isProxyOrWafHtmlError(
                    home.status, home.errorText)
                    ? "原生接口被代理/风控拦截（HTTP " + home.status
                            + "），非未登录"
                    : "原生接口未取到首页（action "
                            + out.actionStatus + "）";
            return;
        }
        List<String> chunks =
                extractNextStaticChunks(home.text, origin,
                        MAX_HOME_CHUNKS);
        List<String> texts = new ArrayList<>();
        String freshId = null;
        // Parallel batches of 6 (desktop parity): serial discovery
        // was chunks x (connect+read timeout) worst case. Order of
        // texts preserved; stop after the batch that yields an id.
        for (int i = 0; i < chunks.size() && freshId == null; i += 6) {
            List<String> batch = chunks.subList(
                    i, Math.min(chunks.size(), i + 6));
            String[] batchTexts = new String[batch.size()];
            Thread[] threads = new Thread[batch.size()];
            for (int j = 0; j < batch.size(); j++) {
                final int idx = j;
                threads[j] = new Thread(() -> {
                    Result tmp = new Result();
                    Response r = request(tmp, batch.get(idx), "GET",
                            cookie, ua, museHeaders(), null,
                            "/_next/static/*.js", proxy);
                    out.endpoints.addAll(tmp.endpoints);
                    batchTexts[idx] = r.text;
                }, "aipro-quota-chunk");
                threads[j].start();
            }
            for (Thread t : threads) {
                try { t.join(20_000); } catch (Exception ignored) { }
            }
            for (String text : batchTexts) {
                if (text != null && !text.isEmpty()) texts.add(text);
            }
            freshId = extractFetchSubscriptionActionId(texts);
        }
        out.actionFound = freshId != null;
        // Candidates: freshly discovered, then the known default
        // (when the failed first id was a cached discovery, the
        // default was never tried — desktop parity; previously
        // Android gave up when discovery returned the same id).
        List<String> candidates = new ArrayList<>();
        if (freshId != null && !freshId.equals(actionId)) {
            candidates.add(freshId);
        }
        if (!DEFAULT_MUSE_SUB_ACTION_ID.equals(actionId)
                && !candidates.contains(DEFAULT_MUSE_SUB_ACTION_ID)) {
            candidates.add(DEFAULT_MUSE_SUB_ACTION_ID);
        }
        if (candidates.isEmpty()) {
            out.detail = freshId == null
                    ? "原生接口未找到订阅 action（action "
                            + out.actionStatus + "）"
                    : "原生接口无额度信号（action "
                            + out.actionStatus + "）";
            return;
        }
        for (String candidate : candidates) {
            // Not cached yet: postMuseSubAction caches it only if
            // this POST returns a verified quota label.
            out.label = postMuseSubAction(
                    out, cookie, ua, candidate, proxy);
            if (!out.label.isEmpty() || out.unauthenticated
                    || out.proxyFailed) break;
        }
        if (!out.proxyFailed) {
            out.detail = out.label.isEmpty()
                    ? (out.unauthenticated ? "原生接口未登录"
                            : "原生接口无额度信号（action "
                                    + out.actionStatus + "）")
                    : "原生接口（Cookie 直连）";
        }
    }
}
