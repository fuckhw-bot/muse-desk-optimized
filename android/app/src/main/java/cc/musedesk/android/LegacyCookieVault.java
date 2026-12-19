package cc.musedesk.android;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.webkit.CookieManager;

import org.json.JSONObject;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Cookie isolation fallback for WebViews without MULTI_PROFILE,
 * adapted from ldjx7/multi-agent-account-manager v0.9.4
 * LegacyCookieVault.kt (Apache License 2.0; see NOTICE), rewritten
 * in Java and modified for AI Pro:
 *
 * - Upstream stores the vault as plaintext SharedPreferences and
 *   removeAllCookies()+WebStorage.deleteAllData() on every switch.
 *   Here the vault JSON is AES-GCM encrypted with an AndroidKeyStore
 *   key (fail-closed: no plaintext fallback, in-memory only if the
 *   keystore is unavailable), and switching expires/restores only
 *   the two accounts' cookie domains, so other platforms' cookies
 *   and every account's localStorage survive a switch. The honest
 *   limit: localStorage/IndexedDB stay shared on such devices;
 *   only cookies (the login state) are isolated per account.
 * - Snapshot preserves a previously stored full Set-Cookie string
 *   (Domain/Expires/SameSite from import/sync) when name=value is
 *   unchanged, because CookieManager.getCookie() exposes pairs only.
 *
 * Cookie values are credentials: they are never logged, and the
 * only persisted form is the encrypted vault blob.
 */
final class LegacyCookieVault {
    private LegacyCookieVault() { }

    private static final String PREFS = "legacy_cookie_vault";
    private static final String KEY_BLOB = "vault_enc_v1";
    private static final String KEY_ACTIVE = "active_id";
    private static final String KEY_ALIAS = "aipro_legacy_vault";
    private static final Object LOCK = new Object();

    // accountId -> hostUrl -> cookieName -> Set-Cookie string
    private static Map<String, Map<String, Map<String, String>>> cache;

    // ------------------------------------------------------ pure logic

    /** "https://Host/path?q" -> "https://host/" (null when invalid). */
    static String normalizeHostUrl(String raw) {
        if (raw == null) return null;
        try {
            URI uri = new URI(raw.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) return null;
            scheme = scheme.toLowerCase(Locale.ROOT);
            if (!scheme.equals("https") && !scheme.equals("http")) {
                return null;
            }
            host = host.toLowerCase(Locale.ROOT);
            while (host.startsWith(".")) host = host.substring(1);
            if (host.isEmpty()) return null;
            return scheme + "://" + host + "/";
        } catch (Exception e) {
            return null;
        }
    }

    static String hostOf(String url) {
        String norm = normalizeHostUrl(url);
        if (norm == null) return "";
        int start = norm.indexOf("://") + 3;
        return norm.substring(start, norm.length() - 1);
    }

    /** True when two allowed-domain lists share a registrable domain. */
    static boolean domainsOverlap(Collection<String> a,
                                  Collection<String> b) {
        if (a == null || b == null) return false;
        for (String x : a) {
            String hx = bareDomain(x);
            if (hx.isEmpty()) continue;
            for (String y : b) {
                String hy = bareDomain(y);
                if (hy.isEmpty()) continue;
                if (hx.equals(hy) || hx.endsWith("." + hy)
                        || hy.endsWith("." + hx)) {
                    return true;
                }
            }
        }
        return false;
    }

    static String bareDomain(String domain) {
        if (domain == null) return "";
        String d = domain.trim().toLowerCase(Locale.ROOT);
        while (d.startsWith(".")) d = d.substring(1);
        while (d.endsWith(".")) d = d.substring(0, d.length() - 1);
        return d;
    }

    /**
     * Merge one host's live Cookie header into the account map.
     * The host entry is replaced wholesale (a cookie the page
     * deleted must not resurrect on the next switch); an empty
     * header removes the entry (logout captured). A stored full
     * Set-Cookie string survives when name=value is unchanged.
     */
    static void mergeSnapshot(
            Map<String, Map<String, String>> accountMap,
            String hostUrl, String header) {
        String norm = normalizeHostUrl(hostUrl);
        if (accountMap == null || norm == null) return;
        Map<String, String> pairs = SessionSync.parseCookiePairs(header);
        if (pairs.isEmpty()) {
            accountMap.remove(norm);
            return;
        }
        Map<String, String> existing = accountMap.get(norm);
        Map<String, String> next = new LinkedHashMap<>();
        boolean secure = norm.startsWith("https://");
        for (Map.Entry<String, String> e : pairs.entrySet()) {
            String name = e.getKey();
            String value = e.getValue();
            String prev = existing == null ? null : existing.get(name);
            String setString;
            if (prev != null && (prev.equals(name + "=" + value)
                    || prev.startsWith(name + "=" + value + ";"))) {
                setString = prev;
            } else {
                setString = name + "=" + value + "; Path=/"
                        + (secure ? "; Secure" : "");
            }
            next.put(name, setString);
            if (next.size() >= SessionSync.MAX_COOKIES) break;
        }
        if (next.isEmpty()) accountMap.remove(norm);
        else accountMap.put(norm, next);
    }

    /** Domain attribute of a Set-Cookie string, "" when host-only. */
    static String domainAttr(String setString) {
        if (setString == null) return "";
        for (String part : setString.split(";")) {
            String p = part.trim();
            if (p.toLowerCase(Locale.ROOT).startsWith("domain=")) {
                return bareDomain(p.substring(7));
            }
        }
        return "";
    }

    /**
     * Cookie header for a URL from stored Set-Cookie strings.
     * A cookie matches when its Domain attribute (or, host-only,
     * its stored host) equals or is a parent of the URL host.
     * First value per name wins (exact-host entries first).
     */
    static String headerFor(
            Map<String, Map<String, String>> accountMap, String url) {
        if (accountMap == null) return "";
        String host = hostOf(url);
        if (host.isEmpty()) return "";
        // Exact host first, then parent-domain entries.
        List<String> hostUrls = new ArrayList<>(accountMap.keySet());
        hostUrls.sort((x, y) -> {
            boolean xe = hostOf(x).equals(host);
            boolean ye = hostOf(y).equals(host);
            return xe == ye ? 0 : xe ? -1 : 1;
        });
        Map<String, String> out = new LinkedHashMap<>();
        for (String hostUrl : hostUrls) {
            String storedHost = hostOf(hostUrl);
            Map<String, String> cookies = accountMap.get(hostUrl);
            if (cookies == null) continue;
            for (Map.Entry<String, String> e : cookies.entrySet()) {
                String domain = domainAttr(e.getValue());
                String scope = domain.isEmpty() ? storedHost : domain;
                boolean match = domain.isEmpty()
                        ? host.equals(scope) || host.endsWith("." + scope)
                        : host.equals(scope) || host.endsWith("." + scope);
                if (!match) continue;
                String setString = e.getValue();
                int semi = setString.indexOf(';');
                String pair = (semi >= 0
                        ? setString.substring(0, semi) : setString).trim();
                if (!pair.isEmpty() && !out.containsKey(e.getKey())) {
                    out.put(e.getKey(), pair);
                }
            }
        }
        StringBuilder sb = new StringBuilder();
        for (String pair : out.values()) {
            if (sb.length() > 0) sb.append("; ");
            sb.append(pair);
        }
        return sb.toString();
    }

    /** Expired Set-Cookie variants covering host-only + domain forms. */
    static List<String> expireVariants(String name, String host,
                                       boolean secure) {
        List<String> out = new ArrayList<>();
        String cleanName = SessionSync.sanitizeCookieField(name);
        String cleanHost = bareDomain(host);
        if (cleanName.isEmpty() || cleanHost.isEmpty()) return out;
        String tail = "; Path=/; Max-Age=0"
                + "; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
                + (secure ? "; Secure" : "");
        out.add(cleanName + "=" + tail); // host-only (__Host- safe)
        if (!cleanName.startsWith("__Host-")) {
            out.add(cleanName + "=; Domain=." + cleanHost + tail);
            int dot = cleanHost.indexOf('.');
            if (dot > 0) {
                String parent = cleanHost.substring(dot + 1);
                if (parent.contains(".")) {
                    out.add(cleanName + "=; Domain=." + parent + tail);
                }
            }
        }
        return out;
    }

    // ------------------------------------------------------ storage

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext()
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static Map<String, Map<String, Map<String, String>>> load(
            Context ctx) {
        synchronized (LOCK) {
            if (cache != null) return cache;
            cache = new LinkedHashMap<>();
            try {
                String blob = prefs(ctx).getString(KEY_BLOB, "");
                if (blob == null || blob.isEmpty()) return cache;
                String json = decrypt(blob);
                if (json.isEmpty()) return cache;
                JSONObject root = new JSONObject(json);
                Iterator<String> ids = root.keys();
                while (ids.hasNext()) {
                    String id = ids.next();
                    JSONObject hosts = root.optJSONObject(id);
                    if (hosts == null) continue;
                    Map<String, Map<String, String>> accountMap =
                            new LinkedHashMap<>();
                    Iterator<String> hostUrls = hosts.keys();
                    while (hostUrls.hasNext()) {
                        String hostUrl = hostUrls.next();
                        JSONObject cookies = hosts.optJSONObject(hostUrl);
                        if (cookies == null) continue;
                        Map<String, String> map = new LinkedHashMap<>();
                        Iterator<String> names = cookies.keys();
                        while (names.hasNext()) {
                            String name = names.next();
                            String v = cookies.optString(name, "");
                            if (!v.isEmpty()) map.put(name, v);
                        }
                        if (!map.isEmpty()) accountMap.put(hostUrl, map);
                    }
                    if (!accountMap.isEmpty()) cache.put(id, accountMap);
                }
            } catch (Exception ignored) {
                // Corrupt/undecryptable vault: start empty rather
                // than crash; live CookieManager state is untouched.
                cache = new LinkedHashMap<>();
            }
            return cache;
        }
    }

    private static void save(Context ctx) {
        synchronized (LOCK) {
            if (cache == null) return;
            try {
                JSONObject root = new JSONObject();
                for (Map.Entry<String, Map<String, Map<String, String>>> a
                        : cache.entrySet()) {
                    JSONObject hosts = new JSONObject();
                    for (Map.Entry<String, Map<String, String>> h
                            : a.getValue().entrySet()) {
                        JSONObject cookies = new JSONObject();
                        for (Map.Entry<String, String> c
                                : h.getValue().entrySet()) {
                            cookies.put(c.getKey(), c.getValue());
                        }
                        hosts.put(h.getKey(), cookies);
                    }
                    root.put(a.getKey(), hosts);
                }
                String blob = encrypt(root.toString());
                if (!blob.isEmpty()) {
                    prefs(ctx).edit().putString(KEY_BLOB, blob).apply();
                }
                // Keystore unavailable: keep the in-memory vault for
                // this process only; never fall back to plaintext.
            } catch (Exception ignored) { }
        }
    }

    private static javax.crypto.SecretKey vaultKey() throws Exception {
        java.security.KeyStore ks =
                java.security.KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(KEY_ALIAS)) {
            javax.crypto.KeyGenerator gen = javax.crypto.KeyGenerator
                    .getInstance(android.security.keystore.KeyProperties
                            .KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new android.security.keystore.KeyGenParameterSpec
                    .Builder(KEY_ALIAS,
                            android.security.keystore.KeyProperties
                                    .PURPOSE_ENCRYPT
                                    | android.security.keystore.KeyProperties
                                            .PURPOSE_DECRYPT)
                    .setBlockModes(android.security.keystore.KeyProperties
                            .BLOCK_MODE_GCM)
                    .setEncryptionPaddings(android.security.keystore
                            .KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build());
            gen.generateKey();
        }
        return (javax.crypto.SecretKey) ks.getKey(KEY_ALIAS, null);
    }

    private static String encrypt(String plain) {
        try {
            javax.crypto.Cipher c =
                    javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, vaultKey());
            byte[] iv = c.getIV();
            byte[] data = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            byte[] joined = new byte[iv.length + data.length];
            System.arraycopy(iv, 0, joined, 0, iv.length);
            System.arraycopy(data, 0, joined, iv.length, data.length);
            return Base64.encodeToString(joined, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    private static String decrypt(String blob) {
        try {
            byte[] joined = Base64.decode(blob, Base64.DEFAULT);
            if (joined.length <= 12) return "";
            byte[] iv = java.util.Arrays.copyOfRange(joined, 0, 12);
            byte[] data = java.util.Arrays.copyOfRange(
                    joined, 12, joined.length);
            javax.crypto.Cipher c =
                    javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.DECRYPT_MODE, vaultKey(),
                    new javax.crypto.spec.GCMParameterSpec(128, iv));
            return new String(c.doFinal(data), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    // ------------------------------------------------------ operations

    static String activeId(Context ctx) {
        try {
            String id = prefs(ctx).getString(KEY_ACTIVE, "");
            return id == null ? "" : id;
        } catch (Exception e) {
            return "";
        }
    }

    static boolean hasCookies(Context ctx, String accountId) {
        if (accountId == null || accountId.isEmpty()) return false;
        synchronized (LOCK) {
            Map<String, Map<String, String>> m = load(ctx).get(accountId);
            if (m == null) return false;
            for (Map<String, String> cookies : m.values()) {
                if (!cookies.isEmpty()) return true;
            }
            return false;
        }
    }

    static String headerForUrl(Context ctx, String accountId, String url) {
        if (accountId == null) return "";
        synchronized (LOCK) {
            return headerFor(load(ctx).get(accountId), url);
        }
    }

    /** Snapshot the live shared CookieManager into an account's vault. */
    static void snapshot(Context ctx, String accountId,
                         Collection<String> urls) {
        snapshot(ctx, accountId, urls, true);
    }

    /**
     * @param removeEmpty true for the account whose cookies are
     *        live in the shared store (empty = logged out, capture
     *        it); false when harvesting pre-vault shared cookies
     *        for a target account, where an empty live store must
     *        not delete imported vault cookies.
     */
    static void snapshot(Context ctx, String accountId,
                         Collection<String> urls, boolean removeEmpty) {
        if (accountId == null || accountId.isEmpty() || urls == null) {
            return;
        }
        try {
            CookieManager cm = CookieManager.getInstance();
            synchronized (LOCK) {
                Map<String, Map<String, Map<String, String>>> vault =
                        load(ctx);
                Map<String, Map<String, String>> accountMap =
                        vault.computeIfAbsent(accountId,
                                k -> new LinkedHashMap<>());
                LinkedHashSet<String> seen = new LinkedHashSet<>();
                for (String url : urls) {
                    String norm = normalizeHostUrl(url);
                    if (norm == null || !seen.add(norm)) continue;
                    String header;
                    try {
                        header = cm.getCookie(norm);
                    } catch (Exception e) {
                        continue;
                    }
                    if (!removeEmpty
                            && (header == null || header.trim().isEmpty())) {
                        continue;
                    }
                    mergeSnapshot(accountMap, norm, header);
                }
                if (accountMap.isEmpty()) vault.remove(accountId);
            }
            save(ctx);
        } catch (Exception ignored) { }
    }

    /** Store one full Set-Cookie string (import/sync for a
     *  non-active account must not pollute the shared store). */
    static void putCookie(Context ctx, String accountId, String url,
                          String setString) {
        String norm = normalizeHostUrl(url);
        if (accountId == null || accountId.isEmpty() || norm == null
                || setString == null) {
            return;
        }
        int eq = setString.indexOf('=');
        if (eq <= 0) return;
        String name = setString.substring(0, eq).trim();
        if (name.isEmpty() || name.length() > SessionSync.MAX_NAME) return;
        synchronized (LOCK) {
            Map<String, Map<String, String>> accountMap = load(ctx)
                    .computeIfAbsent(accountId, k -> new LinkedHashMap<>());
            Map<String, String> hostMap = accountMap
                    .computeIfAbsent(norm, k -> new LinkedHashMap<>());
            if (hostMap.size() < SessionSync.MAX_COOKIES
                    || hostMap.containsKey(name)) {
                hostMap.put(name, setString);
            }
        }
        save(ctx);
    }

    static void deleteProfile(Context ctx, String accountId) {
        if (accountId == null) return;
        synchronized (LOCK) {
            load(ctx).remove(accountId);
            if (accountId.equals(activeId(ctx))) {
                prefs(ctx).edit().remove(KEY_ACTIVE).apply();
            }
        }
        save(ctx);
    }

    /**
     * Switch the shared CookieManager from one account to another:
     * snapshot the previous account, expire cookies on the union of
     * both accounts' domains, restore the target's vault cookies,
     * then run {@code done} exactly once (UI thread callbacks).
     * {@code snapshotTargetLive} preserves target-domain cookies
     * already in the shared store (different-platform accounts from
     * the pre-vault shared era); callers must pass false when the
     * two accounts share domains, where live cookies are the
     * previous account's and snapshotting them into the target
     * would poison it.
     */
    static void switchTo(Context ctx, String prevId,
                         Collection<String> prevUrls,
                         String targetId, Collection<String> targetUrls,
                         boolean snapshotTargetLive, Runnable done) {
        AtomicBoolean finished = new AtomicBoolean(false);
        Runnable finish = () -> {
            if (finished.compareAndSet(false, true) && done != null) {
                done.run();
            }
        };
        try {
            if (prevId != null && !prevId.isEmpty()
                    && !prevId.equals(targetId)) {
                snapshot(ctx, prevId, prevUrls);
            }
            if (snapshotTargetLive && targetId != null
                    && !targetId.equals(prevId)) {
                snapshot(ctx, targetId, targetUrls, false);
            }
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);

            // Expire ops: every cookie name visible on either
            // account's domains, in host-only + domain variants.
            LinkedHashSet<String> expireUrls = new LinkedHashSet<>();
            if (prevUrls != null) {
                for (String u : prevUrls) {
                    String n = normalizeHostUrl(u);
                    if (n != null) expireUrls.add(n);
                }
            }
            if (targetUrls != null) {
                for (String u : targetUrls) {
                    String n = normalizeHostUrl(u);
                    if (n != null) expireUrls.add(n);
                }
            }
            List<String[]> ops = new ArrayList<>(); // {url, setString}
            for (String url : expireUrls) {
                String header;
                try {
                    header = cm.getCookie(url);
                } catch (Exception e) {
                    continue;
                }
                String host = hostOf(url);
                boolean secure = url.startsWith("https://");
                for (String name
                        : SessionSync.parseCookiePairs(header).keySet()) {
                    for (String variant
                            : expireVariants(name, host, secure)) {
                        ops.add(new String[]{url, variant});
                    }
                }
            }
            // Restore ops run after expiry completes (separate phase
            // below), so collect them now but apply them later.
            List<String[]> restore = new ArrayList<>();
            synchronized (LOCK) {
                Map<String, Map<String, String>> accountMap =
                        load(ctx).get(targetId);
                if (accountMap != null) {
                    for (Map.Entry<String, Map<String, String>> h
                            : accountMap.entrySet()) {
                        for (String setString : h.getValue().values()) {
                            restore.add(new String[]{h.getKey(), setString});
                        }
                    }
                }
            }
            Runnable applyRestore = () -> {
                try {
                    prefs(ctx).edit()
                            .putString(KEY_ACTIVE, targetId).apply();
                } catch (Exception ignored) { }
                if (restore.isEmpty()) {
                    try { cm.flush(); } catch (Exception ignored) { }
                    finish.run();
                    return;
                }
                AtomicInteger remaining = new AtomicInteger(restore.size());
                for (String[] op : restore) {
                    try {
                        cm.setCookie(op[0], op[1], value -> {
                            if (remaining.decrementAndGet() == 0) {
                                try { cm.flush(); }
                                catch (Exception ignored) { }
                                finish.run();
                            }
                        });
                    } catch (Exception e) {
                        if (remaining.decrementAndGet() == 0) finish.run();
                    }
                }
            };
            if (ops.isEmpty()) {
                applyRestore.run();
                return;
            }
            AtomicInteger remaining = new AtomicInteger(ops.size());
            for (String[] op : ops) {
                try {
                    cm.setCookie(op[0], op[1], value -> {
                        if (remaining.decrementAndGet() == 0) {
                            applyRestore.run();
                        }
                    });
                } catch (Exception e) {
                    if (remaining.decrementAndGet() == 0) {
                        applyRestore.run();
                    }
                }
            }
            // Safety net: a WebView provider that never calls back
            // must not wedge account switching forever.
            new android.os.Handler(android.os.Looper.getMainLooper())
                    .postDelayed(finish, 4000);
        } catch (Exception e) {
            finish.run();
        }
    }
}
