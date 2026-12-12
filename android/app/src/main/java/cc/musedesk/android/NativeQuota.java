package cc.musedesk.android;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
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
 *  - Muse: GET https://muse.ai/ HTML, first 12
 *    /_next/static/*.js chunks, extract the fetchSubscriptionAction
 *    createServerReference id, POST https://muse.ai/ with
 *    next-action + accept: text/x-component +
 *    [{"includeAgreement":true}], parse RSC subscription.usage.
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
        final List<String> endpoints = new ArrayList<>();
        boolean actionFound;
        boolean unauthenticated;
        String detail = "";
        int okCount;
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
    private static volatile String discoveredActionId;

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
     * Merge CookieManager headers (e.g. app.hark.com + hark.com) into
     * one Cookie header; first value per name wins. Returns "" when
     * nothing usable. Values are never logged.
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

    static int cookieCount(String header) {
        if (header == null || header.trim().isEmpty()) return 0;
        int n = 0;
        for (String pair : header.split(";")) {
            if (pair.contains("=")) n++;
        }
        return n;
    }

    // ------------------------------------------------------------ Muse RSC

    private static final Pattern CHUNK_RE = Pattern.compile(
            "/_next/static/[^\\s\"'<>\\\\]+\\.js(?:\\?[^\\s\"'<>\\\\]*)?");
    private static final Pattern ACTION_ID_RE =
            Pattern.compile("^[a-f0-9]{40,64}$", Pattern.CASE_INSENSITIVE);
    private static final Pattern CREATE_REF_RE = Pattern.compile(
            "createServerReference\\(\\s*[\"']([a-f0-9]{40,64})[\"']",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern HEX_RE =
            Pattern.compile("\\b([a-f0-9]{40,64})\\b", Pattern.CASE_INSENSITIVE);

    /** First {@code limit} /_next/static/*.js chunk URLs from HTML. */
    static List<String> extractNextStaticChunks(
            String html, String baseUrl, int limit) {
        List<String> out = new ArrayList<>();
        if (html == null) return out;
        Matcher m = CHUNK_RE.matcher(html);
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
            int guard = 0;
            while (idx >= 0 && guard < 16) {
                guard++;
                int start = Math.max(0, idx - 1200);
                int end = Math.min(text.length(), idx + 1200);
                String win = text.substring(start, end);
                int nameAt = idx - start;
                Matcher m = CREATE_REF_RE.matcher(win);
                while (m.find()) {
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
            "\"topupLabel\"\\s*[:=]\\s*\"([^\"]{2,60})\"",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TOPUP_OBJ_RE = Pattern.compile(
            "\"topup\"\\s*:\\s*(?:\"([^\"]{2,60})\""
                    + "|\\{[^}]{0,200}?\"(?:label|balance|amount|remaining)\""
                    + "\\s*:\\s*\"?([^\"},]+))",
            Pattern.CASE_INSENSITIVE);

    /** Parse Muse RSC / payload text into a quota label, or "". */
    static String parseMuseSubscriptionRsc(String text) {
        if (text == null || text.isEmpty()) return "";
        // Prefer the subscription usage object when present so an
        // unrelated percentUsed elsewhere cannot win.
        int sub = text.indexOf("\"subscription\"");
        String scope = sub >= 0
                ? text.substring(sub, Math.min(text.length(), sub + 4000))
                : text;
        String label = parsePercentScope(scope);
        if (!label.isEmpty()) return label;
        return scope == text ? "" : parsePercentScope(text);
    }

    private static final Pattern USAGE_VALUE_LABEL_RE = Pattern.compile(
            "\"(?:usageRowValueLabel|usage_row_value_label)\""
                    + "\\s*:\\s*\"([^\"]{1,60})\"", Pattern.CASE_INSENSITIVE);
    private static final Pattern USAGE_STATE_RE = Pattern.compile(
            "\"state\"\\s*:\\s*\"(UNLIMITED|ACTIVE)\"",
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

    private static String parsePercentScope(String text) {
        // 叠号 map_muse_subscription_value: a usage object can carry
        // no percentUsed at all (UNLIMITED / DEPLETED / label-only);
        // our parser returned "" for those, i.e. “额度未知” forever.
        Matcher valueLabel = USAGE_VALUE_LABEL_RE.matcher(text);
        String rowValue = valueLabel.find() ? valueLabel.group(1).trim() : "";
        Matcher state = USAGE_STATE_RE.matcher(text);
        boolean unlimited = state.find()
                && "UNLIMITED".equalsIgnoreCase(state.group(1));
        Matcher status = QUOTA_STATUS_RE.matcher(text);
        String quotaStatus = status.find()
                ? status.group(1).toUpperCase(Locale.ROOT) : "";
        Matcher m = PERCENT_USED_RE.matcher(text);
        String topup = "";
        Matcher t = TOPUP_LABEL_RE.matcher(text);
        if (t.find()) {
            topup = t.group(1);
        } else {
            Matcher o = TOPUP_OBJ_RE.matcher(text);
            if (o.find()) topup = o.group(1) != null ? o.group(1) : o.group(2);
        }
        if (topup == null || topup.trim().isEmpty()) {
            // Numeric topupBalance/topupTotal (叠号 shape): no label.
            Matcher bal = TOPUP_BALANCE_RE.matcher(text);
            Matcher tot = TOPUP_TOTAL_RE.matcher(text);
            if (bal.find() && tot.find()) {
                try {
                    double b = Double.parseDouble(bal.group(1));
                    double total = Double.parseDouble(tot.group(1));
                    if (total > 0) {
                        topup = "剩余 " + fmtNum(b) + "/" + fmtNum(total);
                    }
                } catch (Exception ignored) { }
            }
        }
        if (unlimited) {
            StringBuilder sb = new StringBuilder(
                    rowValue.isEmpty() ? "无限额度" : rowValue);
            if (topup != null && !topup.trim().isEmpty()) {
                sb.append(" · 附加 ").append(topup.trim());
            }
            return trimLabel(sb.toString(), 72);
        }
        if (m.find()) {
            double used;
            try {
                used = Double.parseDouble(m.group(1));
            } catch (Exception e) {
                return "";
            }
            if (used < 0 || used > 100) return "";
            long left = Math.max(0, Math.min(100, Math.round(100 - used)));
            StringBuilder sb = new StringBuilder("剩余 ").append(left)
                    .append("%（已用 ").append(Math.round(used)).append("%）");
            Matcher r = RESET_RE.matcher(text);
            if (r.find()) {
                String reset = fmtReset(r.group(1).trim());
                if (!reset.isEmpty()) sb.append(" · ").append(reset);
            }
            if (topup != null && !topup.trim().isEmpty()) {
                sb.append(" · 附加 ").append(topup.trim());
            }
            return trimLabel(sb.toString(), 72);
        }
        if (!rowValue.isEmpty()) {
            StringBuilder sb = new StringBuilder(rowValue);
            Matcher r = RESET_RE.matcher(text);
            if (r.find()) {
                String reset = fmtReset(r.group(1).trim());
                if (!reset.isEmpty()) sb.append(" · ").append(reset);
            }
            if (topup != null && !topup.trim().isEmpty()) {
                sb.append(" · 附加 ").append(topup.trim());
            }
            return trimLabel(sb.toString(), 72);
        }
        if ("DEPLETED".equals(quotaStatus)) return "已用尽";
        if ("LOW".equals(quotaStatus)) return "额度偏低";
        // 叠号 map_muse_subscription_value: a usage object with a
        // state but no percent/label still means quota is fine;
        // returning "" here showed 额度未知 for healthy accounts.
        if (state.reset().find()) return "额度充足";
        return topup != null && !topup.trim().isEmpty()
                ? trimLabel("附加额度 " + topup.trim(), 64) : "";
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
            // Envelope {data:{…}} etc.: the regex/object scan above
            // already sees through one envelope level for nested
            // daily/pool objects; flat fields inside an envelope are
            // found by jsonNumber too. Nothing explicit -> no label.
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

    // ------------------------------------------------------------ HTTP

    private static final class Response {
        int status;
        String text = "";
    }

    private static Response request(Result out, String url, String method,
                                    String cookieHeader, String userAgent,
                                    Map<String, String> headers,
                                    String body, String diagLabel) {
        Response r = new Response();
        String path = diagLabel;
        if (path == null) {
            try {
                path = new URL(url).getPath();
            } catch (Exception e) {
                path = url.split("\\?")[0];
            }
        }
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(8_000);
            conn.setReadTimeout(10_000);
            conn.setInstanceFollowRedirects(true);
            if (userAgent != null && !userAgent.isEmpty()) {
                conn.setRequestProperty("User-Agent", userAgent);
            }
            if (cookieHeader != null && !cookieHeader.isEmpty()) {
                conn.setRequestProperty("Cookie", cookieHeader);
            }
            if (headers != null) {
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    conn.setRequestProperty(e.getKey(), e.getValue());
                }
            }
            if (body != null) {
                conn.setDoOutput(true);
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                conn.setRequestProperty("Content-Length",
                        String.valueOf(bytes.length));
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
            }
            r.status = conn.getResponseCode();
            out.endpoints.add(path + ":" + r.status);
            if (r.status >= 200 && r.status < 300) {
                out.okCount++;
                InputStream in = conn.getInputStream();
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(
                        new InputStreamReader(in, StandardCharsets.UTF_8))) {
                    char[] buf = new char[8192];
                    int n;
                    while ((n = br.read(buf)) > 0 && sb.length() < 2_000_000) {
                        sb.append(buf, 0, Math.min(n,
                                2_000_000 - sb.length()));
                    }
                }
                r.text = sb.toString();
            }
        } catch (Exception e) {
            out.endpoints.add(path + ":err");
            r.status = 0;
        } finally {
            if (conn != null) conn.disconnect();
        }
        return r;
    }

    private static boolean isUnauth(int status) {
        return status == 401 || status == 403;
    }

    /**
     * Blocking native quota fetch for muse/hark. Never throws; an
     * empty label means the caller falls back to the in-page probe.
     */
    static Result fetch(String platform, String cookieHeader,
                        String userAgent) {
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
        // Ignore the caller's WebView UA (see CHROME_UA).
        try {
            if ("hark".equals(platform)) {
                fetchHark(out, cookieHeader, CHROME_UA);
            } else {
                fetchMuse(out, cookieHeader, CHROME_UA);
            }
        } catch (Exception e) {
            if (out.label.isEmpty()) out.detail = "原生接口请求失败";
        }
        out.detail = out.detail + " · Cookie "
                + cookieCount(cookieHeader) + " 个";
        return out;
    }

    private static void fetchHark(Result out, String cookie, String ua) {
        String origin = originFor("hark");
        Map<String, String> json = harkHeaders();
        Response session = request(out, origin + "/api/auth/get-session",
                "GET", cookie, ua, json, null, null);
        String body = session.text.trim();
        // 叠号 check_session: 200 is not enough — body must carry a
        // user or session object; "null"/empty/other JSON = no login.
        boolean loggedIn = body.contains("\"user\"")
                || body.contains("\"session\"");
        if (isUnauth(session.status)
                || (session.status == 200 && !loggedIn)) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        Response billing = request(out, origin + "/api/billing/summary",
                "GET", cookie, ua, json, null, null);
        if (isUnauth(billing.status)) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        out.label = parseHarkBillingSummary(billing.text);
        out.detail = out.label.isEmpty()
                ? "原生接口无额度信号" : "原生接口（Cookie 直连）";
    }

    /** POST the subscription server action (叠号 post_muse_sub_action). */
    private static String postMuseSubAction(Result out, String cookie,
                                            String ua, String actionId) {
        Map<String, String> headers = museHeaders();
        headers.put("Accept", "text/x-component");
        headers.put("Content-Type", "text/plain;charset=UTF-8");
        headers.put("next-action", actionId);
        Response res = request(out, originFor("muse") + "/", "POST",
                cookie, ua, headers, "[{\"includeAgreement\":true}]",
                "next-action");
        if (isUnauth(res.status)) {
            out.unauthenticated = true;
            return "";
        }
        if (res.status < 200 || res.status >= 300) return "";
        return parseMuseSubscriptionRsc(res.text);
    }

    private static void fetchMuse(Result out, String cookie, String ua) {
        String origin = originFor("muse");
        // 叠号 auth_check first: POST /api/auth/check {} -> {ok:true}.
        Map<String, String> jsonHeaders = museHeaders();
        jsonHeaders.put("Content-Type", "application/json");
        Response auth = request(out, origin + "/api/auth/check", "POST",
                cookie, ua, jsonHeaders, "{}", null);
        if (isUnauth(auth.status)
                || (auth.status >= 200 && auth.status < 300
                        && !auth.text.contains("\"ok\":true")
                        && !auth.text.contains("\"ok\": true"))) {
            out.unauthenticated = true;
            out.detail = "原生接口未登录";
            return;
        }
        // Known action id first (cached discovery wins over default);
        // homepage chunk discovery only when that stops working.
        String actionId = discoveredActionId != null
                ? discoveredActionId : DEFAULT_MUSE_SUB_ACTION_ID;
        out.actionFound = true;
        out.label = postMuseSubAction(out, cookie, ua, actionId);
        if (!out.label.isEmpty() || out.unauthenticated) {
            out.detail = out.label.isEmpty()
                    ? "原生接口未登录" : "原生接口（Cookie 直连）";
            return;
        }
        Map<String, String> html = museHeaders();
        Response home = request(out, origin + "/", "GET", cookie, ua,
                html, null, null);
        if (home.text.isEmpty()) {
            out.detail = "原生接口未取到首页";
            return;
        }
        List<String> chunks =
                extractNextStaticChunks(home.text, origin, 12);
        List<String> texts = new ArrayList<>();
        String freshId = null;
        for (String chunk : chunks) {
            Response r = request(out, chunk, "GET", cookie, ua,
                    museHeaders(), null, "/_next/static/*.js");
            if (!r.text.isEmpty()) texts.add(r.text);
            freshId = extractFetchSubscriptionActionId(texts);
            if (freshId != null) break;
        }
        out.actionFound = freshId != null;
        if (freshId == null) {
            out.detail = "原生接口未找到订阅 action";
            return;
        }
        if (!freshId.equals(actionId)) {
            discoveredActionId = freshId;
            out.label = postMuseSubAction(out, cookie, ua, freshId);
        }
        out.detail = out.label.isEmpty()
                ? "原生接口无额度信号" : "原生接口（Cookie 直连）";
    }
}
