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
            // Muse login rides Meta/Facebook/Apple auth: their
            // cookies must survive import + session sync, or the
            // imported session dies at the next auth bounce.
            case "muse":
                out.add(".meta.com"); out.add(".meta.ai");
                out.add(".facebook.com"); out.add(".apple.com");
                break;
            case "metaai":
                out.add(".meta.com"); out.add(".meta.ai");
                out.add(".facebook.com"); out.add(".apple.com");
                break;
            case "gemini": out.add(".google.com"); break;
            case "copilot": out.add(".microsoft.com"); out.add(".live.com"); break;
            case "wenxin": out.add(".baidu.com"); break;
            case "yuanbao": out.add(".tencent.com"); out.add(".qq.com"); break;
            case "doubao": out.add(".bytedance.com"); break;
            // Social login flows cross these domains (FB<->Messenger/
            // Meta, IG<->Meta, X legacy twitter.com, Telegram t.me);
            // WhatsApp/Telegram home hosts are web.* subdomains, so
            // the parent domain must be allowed explicitly or cookie
            // import/sync drops the session cookies.
            case "whatsapp": out.add(".whatsapp.com"); break;
            case "telegram":
                out.add(".telegram.org"); out.add(".t.me"); break;
            case "instagram": out.add(".meta.com"); break;
            case "facebook":
                out.add(".messenger.com"); out.add(".meta.com"); break;
            case "x": out.add(".twitter.com"); break;
            default: break;
        }
        return out;
    }

    /**
     * Cookie domain shape (mirror desktop isValidCookieDomain):
     * optional leading dot, DNS labels of [a-z0-9-], at least one dot
     * unless localhost. Rejects single-label suffixes (".com").
     */
    static boolean validDomain(String domain) {
        if (domain == null) return false;
        String host = domain.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith(".")) host = host.substring(1);
        if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
        if (host.isEmpty() || host.length() > 253) return false;
        if (host.equals("localhost")) return true;
        String[] labels = host.split("\\.", -1);
        if (labels.length < 2) return false;
        for (String label : labels) {
            if (label.isEmpty() || label.length() > 63) return false;
            if (label.startsWith("-") || label.endsWith("-")) return false;
            for (int i = 0; i < label.length(); i++) {
                char c = label.charAt(i);
                boolean ok = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
                        || c == '-';
                if (!ok) return false;
            }
        }
        return true;
    }

    /** True when domain is an allowed platform domain or subdomain. */
    static boolean domainAllowed(String domain, List<String> allowed) {
        if (!validDomain(domain)) return false;
        String host = domain.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith(".")) host = host.substring(1);
        if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
        if (allowed == null) return false;
        for (String a : allowed) {
            if (a == null) continue;
            String base = a.trim().toLowerCase(Locale.ROOT);
            if (base.startsWith(".")) base = base.substring(1);
            if (base.endsWith(".")) base = base.substring(0, base.length() - 1);
            if (!base.isEmpty()
                    && (host.equals(base) || host.endsWith("." + base))) {
                return true;
            }
        }
        return false;
    }

    /** Expired cookies are never imported (expires<=0 = session cookie). */
    static boolean isExpired(long expiresSec, long nowSec) {
        return expiresSec > 0 && expiresSec <= nowSec;
    }

    /**
     * Expiry to write on import: keep a sane remote expiry, replace
     * missing/absurd (over ~10 years) values with the +180d default so
     * a hostile payload cannot pin cookies forever.
     */
    static long clampExpires(long expiresSec, long nowSec) {
        long fallback = nowSec + 180L * 24 * 3600;
        if (expiresSec <= 0) return fallback;
        if (expiresSec > nowSec + 10L * 365 * 24 * 3600) return fallback;
        return expiresSec;
    }

    // --- retry / auto-sync plan (mirror desktop syncPayload.ts) ---

    static final int PLAN_NONE = 0;
    static final int PLAN_DOWNLOAD = 1;
    static final int PLAN_UPLOAD = 2;
    static final int PLAN_MERGE_UPLOAD = 3;

    /** Retry transient failures only; never auth/conflict/other 4xx. */
    static boolean isRetryableStatus(int status) {
        return status == 0 || status == 408 || status == 429 || status >= 500;
    }

    /** Exponential backoff for attempt 0,1,2… (1s,2s,4s… capped 15s). */
    static long retryDelayMs(int attempt) {
        int shift = Math.max(0, Math.min(attempt, 4));
        return Math.min(1000L << shift, 15_000L);
    }

    /**
     * One auto-sync round: remote newer + local changed merges then
     * uploads the union; first sync with an existing remote downloads
     * instead of pushing starter accounts over it.
     */
    static int planAutoSync(boolean remoteExists, long remoteUpdatedAt,
                            long lastSyncAt, boolean localChanged) {
        return planAutoSync(remoteExists, remoteUpdatedAt, lastSyncAt,
                localChanged, false);
    }

    /**
     * sessionNewerThanRemote: a login collected after the remote
     * file was written. Even on first sync that login must merge,
     * not be overwritten by the download (upstream v0.9.11
     * login-then-sync overwrite lesson; mirror desktop).
     */
    static int planAutoSync(boolean remoteExists, long remoteUpdatedAt,
                            long lastSyncAt, boolean localChanged,
                            boolean sessionNewerThanRemote) {
        boolean remoteNewer = remoteExists && remoteUpdatedAt > lastSyncAt;
        if (remoteNewer && lastSyncAt <= 0) {
            return sessionNewerThanRemote
                    ? PLAN_MERGE_UPLOAD : PLAN_DOWNLOAD;
        }
        if (remoteNewer && localChanged) return PLAN_MERGE_UPLOAD;
        if (remoteNewer) return PLAN_DOWNLOAD;
        if (localChanged) return PLAN_UPLOAD;
        return PLAN_NONE;
    }

    /**
     * Ancestor collection URLs of a WebDAV file URL, shallowest
     * first, for level-by-level MKCOL before a PUT retry （叠号
     * v0.9.14/15: PUT 404/405/409 usually means a parent chain
     * does not exist yet; creating only the direct parent fails
     * when grandparents are missing too). A leading dav/webdav
     * segment is the server's WebDAV root mount, not a creatable
     * collection, so that level is skipped (deeper levels keep
     * it in their URL). Encoded segments pass through verbatim.
     * Root-level file / unparseable URL = empty list.
     */
    static List<String> webdavAncestorDirs(String fileUrl) {
        List<String> out = new ArrayList<>();
        if (fileUrl == null) return out;
        String url = fileUrl.trim();
        int schemeEnd = url.indexOf("://");
        if (schemeEnd < 0) return out;
        int pathStart = url.indexOf('/', schemeEnd + 3);
        if (pathStart < 0) return out;
        String origin = url.substring(0, pathStart);
        String path = url.substring(pathStart);
        int query = path.indexOf('?');
        if (query >= 0) path = path.substring(0, query);
        int hash = path.indexOf('#');
        if (hash >= 0) path = path.substring(0, hash);
        String[] segments = path.split("/");
        // segments[0] is "" (leading slash); last segment is the
        // file name, never a collection to create.
        StringBuilder cur = new StringBuilder(origin);
        for (int i = 1; i < segments.length - 1; i++) {
            if (segments[i].isEmpty()) continue;
            cur.append('/').append(segments[i]);
            if (i == 1 && (segments[i].equalsIgnoreCase("dav")
                    || segments[i].equalsIgnoreCase("webdav"))) {
                continue;
            }
            out.add(cur.toString() + "/");
        }
        return out;
    }

    /** Parse a CookieManager.getCookie() header into name -> value. */
    static Map<String, String> parseCookiePairs(String header) {
        Map<String, String> out = new LinkedHashMap<>();
        if (header == null) return out;
        for (String part : header.split(";")) {
            if (out.size() >= MAX_COOKIES) break;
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

    /**
     * Domain to export for a cookie seen at queryHost under the
     * assumed platform domain: __Host- cookies are host-only, so
     * they export as the exact query host (no leading dot);
     * everything else keeps the assumed domain.
     */
    static String exportDomain(String name, String assumedDomain,
                               String queryHost) {
        if (name != null && name.startsWith("__Host-")
                && queryHost != null && validDomain(queryHost)) {
            return queryHost.trim().toLowerCase(Locale.ROOT);
        }
        return assumedDomain;
    }

    /**
     * True when name=value was already exported under a parent of
     * domain (parentExported keys "name=value@.parent"): the same
     * cookie reappearing at a subdomain query is the parent-domain
     * cookie, not a second one (upstream v0.9.8 dedup lesson).
     */
    static boolean isParentDomainDuplicate(
            java.util.Set<String> parentExported, String name,
            String value, String domain) {
        if (parentExported == null || domain == null) return false;
        String host = domain.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith(".")) host = host.substring(1);
        int dot = host.indexOf('.');
        while (dot > 0) {
            String parent = host.substring(dot + 1);
            if (parentExported.contains(name + "=" + value + "@." + parent)
                    || parentExported.contains(
                            name + "=" + value + "@" + parent)) {
                return true;
            }
            dot = host.indexOf('.', dot + 1);
        }
        return false;
    }

    /** Canonical sorted name=value@domain/path lines for hashing. */
    static String canonical(List<String[]> cookies) {
        List<String> lines = new ArrayList<>();
        if (cookies != null) for (String[] c : cookies) {
            if (c == null || c.length < 4) continue;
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
        if (text == null) text = "";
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
        // Synced payloads are untrusted input: a ';' or CRLF in any
        // field would inject extra cookie attributes (Domain/Expires).
        name = sanitizeCookieField(name);
        value = sanitizeCookieField(value);
        domain = validDomain(domain) ? domain.trim() : "";
        // __Host- must be host-only + Secure + Path=/; a Domain
        // attribute makes Chromium reject the cookie outright
        // (upstream v0.9.8 cookie-domain lesson). __Secure- needs
        // Secure. The setCookie URL host provides host-only scope.
        boolean hostPrefix = name.startsWith("__Host-");
        if (hostPrefix) {
            domain = "";
            path = "/";
            secure = true;
        } else if (name.startsWith("__Secure-")) {
            secure = true;
        }
        if (path == null || !path.startsWith("/")
                || path.contains(";") || path.contains("\r")
                || path.contains("\n") || path.contains(" ")) {
            path = "/";
        }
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

    /** Strip attribute separators / control chars from a cookie field. */
    static String sanitizeCookieField(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == ';' || c == '\r' || c == '\n' || c < 0x20 || c == 0x7f) {
                continue;
            }
            sb.append(c);
        }
        return sb.toString().trim();
    }
}
