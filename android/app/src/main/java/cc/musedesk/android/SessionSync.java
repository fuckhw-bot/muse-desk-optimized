package cc.musedesk.android;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Pure helpers for encrypted login-state (cookie) sync, shared format
 * with desktop src/lib/syncPayload.ts:
 * sessions:[{accountId,platform,updatedAt,
 *   cookies:[{name,value,domain,path,expires?,secure,httpOnly,sameSite?}],
 *   localStorage?:[{origin,items}]}]
 * No Android imports so PureLogicTest can run it on the JVM.
 *
 * Android CookieManager.getCookie(url) returns name=value pairs only
 * (values include HttpOnly cookies, but no attributes: exact domain /
 * path / expiry / Secure / HttpOnly / SameSite are unknowable), so
 * exported cookies carry the assumed platform domain, path=/ and
 * secure=true. Import writes full attributes via setCookie.
 */
final class SessionSync {
    private SessionSync() { }

    static final int MAX_COOKIES = 400;
    static final int MAX_NAME = 256;
    static final int MAX_VALUE = 8192;

    /** Extra cookie domains per platform (mirror desktop parsers.ts). */
    static List<String> extraDomains(String platform) {
        List<String> out = new ArrayList<>();
        if (platform == null) return out;
        switch (platform) {
            case "muse": out.add(".meta.com"); break;
            case "metaai": out.add(".meta.com"); out.add(".facebook.com"); break;
            case "gemini": out.add(".google.com"); break;
            case "copilot": out.add(".microsoft.com"); out.add(".live.com"); break;
            case "wenxin": out.add(".baidu.com"); break;
            case "yuanbao": out.add(".tencent.com"); out.add(".qq.com"); break;
            case "doubao": out.add(".bytedance.com"); break;
            default: break;
        }
        return out;
    }

    /** True when domain is an allowed platform domain or subdomain. */
    static boolean domainAllowed(String domain, List<String> allowed) {
        if (domain == null || domain.isEmpty()) return false;
        String host = domain.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith(".")) host = host.substring(1);
        if (host.isEmpty() || host.contains("/") || host.contains(" ")) {
            return false;
        }
        for (String a : allowed) {
            String base = a.startsWith(".") ? a.substring(1) : a;
            if (host.equals(base) || host.endsWith("." + base)) return true;
        }
        return false;
    }

    /** Parse a CookieManager.getCookie() header into name -> value. */
    static Map<String, String> parseCookiePairs(String header) {
        Map<String, String> out = new LinkedHashMap<>();
        if (header == null) return out;
        for (String part : header.split(";")) {
            String pair = part.trim();
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            String name = pair.substring(0, eq).trim();
            String value = pair.substring(eq + 1).trim();
            if (name.isEmpty() || name.length() > MAX_NAME) continue;
            if (value.isEmpty() || value.length() > MAX_VALUE) continue;
            if (!out.containsKey(name)) out.put(name, value);
        }
        return out;
    }

    /**
     * Session merge rule (mirror desktop shouldApplySession): newer
     * remote wins; older/equal never overwrites a fresher local login;
     * localUpdatedAt=0 (no tracked session yet) applies + caller notifies.
     */
    static boolean shouldApply(long localUpdatedAt, long remoteUpdatedAt) {
        if (remoteUpdatedAt <= 0) return false;
        return localUpdatedAt <= 0 || remoteUpdatedAt > localUpdatedAt;
    }

    /** Canonical sorted name=value@domain/path lines for hashing. */
    static String canonical(List<String[]> cookies) {
        List<String> lines = new ArrayList<>();
        for (String[] c : cookies) {
            // c = {name, value, domain, path}
            lines.add(c[0] + "=" + c[1] + "@" + c[2] + c[3]);
        }
        Collections.sort(lines);
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            if (sb.length() > 0) sb.append('\n');
            sb.append(line);
        }
        return sb.toString();
    }

    static String sha256Hex(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format(Locale.ROOT, "%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    /** RFC 1123 date for the Expires attribute (epoch seconds). */
    static String expiresHeader(long epochSeconds) {
        SimpleDateFormat fmt = new SimpleDateFormat(
                "EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("GMT"));
        return fmt.format(new Date(epochSeconds * 1000L));
    }

    /**
     * Build a CookieManager.setCookie() value with full attributes.
     * sameSite: lax|strict|no_restriction (desktop spelling) or "".
     * expiresSec<=0 means caller default (+180d) is applied by caller.
     */
    static String cookieSetString(String name, String value, String domain,
                                  String path, long expiresSec,
                                  boolean secure, boolean httpOnly,
                                  String sameSite) {
        StringBuilder sb = new StringBuilder();
        sb.append(name).append('=').append(value);
        if (domain != null && !domain.isEmpty()) {
            sb.append("; Domain=").append(domain);
        }
        sb.append("; Path=").append(
                path == null || path.isEmpty() ? "/" : path);
        if (expiresSec > 0) {
            sb.append("; Expires=").append(expiresHeader(expiresSec));
        }
        if (secure) sb.append("; Secure");
        if (httpOnly) sb.append("; HttpOnly");
        if (sameSite != null) {
            switch (sameSite) {
                case "lax": sb.append("; SameSite=Lax"); break;
                case "strict": sb.append("; SameSite=Strict"); break;
                case "no_restriction":
                    // SameSite=None requires Secure in Chromium.
                    if (secure) sb.append("; SameSite=None");
                    break;
                default: break;
            }
        }
        return sb.toString();
    }
}
