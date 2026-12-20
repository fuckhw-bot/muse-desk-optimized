package cc.musedesk.android;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Import from 叠号 (ldjx7/multi-agent-account-manager, Apache-2.0).
 *
 * `.maam` encrypted backup format (upstream src-tauri/src/sync_bundle.rs,
 * researched 2026-12; format reimplemented here, no upstream code copied):
 * JSON envelope {magic:"MAAM_SYNC", version:1|2, kdf:"pbkdf2-sha256",
 * iterations:120000, cipher:"aes-256-gcm", saltB64(16B), nonceB64(12B),
 * ciphertextB64(AES-256-GCM ciphertext‖16B tag), ...}; key =
 * PBKDF2-HMAC-SHA256(trimmed passphrase, salt, iterations, 32B); plaintext
 * is the SyncBundlePayload JSON (accounts / accountCookies keyed
 * "<providerId>:<uuid>" / groupChats / proxyPools / customProviders /
 * promptTemplates / notes). Plain payload / accounts.json exports are
 * accepted too. Mirrors desktop electron/maamImport.ts.
 *
 * No Android imports so PureLogicTest can run it on the JVM; JSON parsing
 * stays in MainActivity (org.json).
 */
final class MaamImport {
    private MaamImport() { }

    static final String MAGIC = "MAAM_SYNC";
    // Upstream v0.9.5: 128MB sync body cap, large payloads gzipped
    // inside the envelope (version 2). Mirror both caps.
    static final int MAX_TEXT_CHARS = 128 * 1024 * 1024;
    static final int MAX_DECOMPRESSED_BYTES = 256 * 1024 * 1024;

    /** Upstream passphrase rule: trimmed, at least 4 chars, <= 256 bytes. */
    static String validatePassphrase(String raw) {
        String pass = raw == null ? "" : raw.trim();
        if (pass.codePointCount(0, pass.length()) < 4) {
            throw new IllegalArgumentException("叠号同步口令至少需要 4 个字符");
        }
        if (pass.getBytes(StandardCharsets.UTF_8).length > 256) {
            throw new IllegalArgumentException("叠号同步口令长度不能超过 256 字节");
        }
        return pass;
    }

    private static byte[] deriveKey(String pass, byte[] salt, int iterations)
            throws Exception {
        SecretKeyFactory f =
                SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        return f.generateSecret(new PBEKeySpec(
                pass.toCharArray(), salt, iterations, 256)).getEncoded();
    }

    /**
     * Decrypt a .maam envelope's fields to the payload JSON text.
     * Throws IllegalArgumentException with a user-facing message on
     * bad parameters / wrong passphrase / corrupt data.
     */
    static String decrypt(String saltB64, String nonceB64,
                          String ciphertextB64, int iterations,
                          String passphrase) {
        String pass = validatePassphrase(passphrase);
        if (iterations < 10_000 || iterations > 1_000_000) {
            throw new IllegalArgumentException("叠号备份加密参数无效");
        }
        try {
            byte[] salt = decodeBase64Loose(saltB64);
            byte[] nonce = decodeBase64Loose(nonceB64);
            byte[] data = decodeBase64Loose(ciphertextB64);
            if (salt.length < 8 || nonce.length != 12 || data.length <= 16) {
                throw new IllegalArgumentException("叠号备份数据损坏");
            }
            byte[] key = deriveKey(pass, salt, iterations);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"),
                    new GCMParameterSpec(128, nonce));
            byte[] plain = c.doFinal(data);
            // v0.9.5 gzip payload (envelope version 2): detect by
            // magic, inflate with a hard cap (zip-bomb guard).
            if (plain.length >= 2
                    && (plain[0] & 0xff) == 0x1f
                    && (plain[1] & 0xff) == 0x8b) {
                plain = gunzipCapped(plain);
            }
            return new String(plain, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("叠号同步口令错误或备份文件已损坏");
        }
    }

    /** Inflate gzip with a hard output cap; throws on overflow. */
    static byte[] gunzipCapped(byte[] gz) {
        try (java.util.zip.GZIPInputStream in =
                     new java.util.zip.GZIPInputStream(
                             new java.io.ByteArrayInputStream(gz));
             java.io.ByteArrayOutputStream out =
                     new java.io.ByteArrayOutputStream()) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                if (out.size() + n > MAX_DECOMPRESSED_BYTES) {
                    throw new IllegalArgumentException(
                            "叠号备份解压后体积过大");
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("叠号备份解压失败");
        }
    }

    /** Gzip bytes (test fixtures / future export parity). */
    static byte[] gzip(byte[] raw) throws Exception {
        java.io.ByteArrayOutputStream out =
                new java.io.ByteArrayOutputStream();
        try (java.util.zip.GZIPOutputStream gz =
                     new java.util.zip.GZIPOutputStream(out)) {
            gz.write(raw);
        }
        return out.toByteArray();
    }

    /**
     * Encrypt payload JSON into .maam envelope fields
     * {saltB64, nonceB64, ciphertextB64}. AI Pro only imports .maam;
     * this exists so tests can build synthetic fixtures in the exact
     * upstream format and round-trip against decrypt().
     */
    static String[] encryptForFixture(String payloadJson, String passphrase)
            throws Exception {
        return encryptForFixture(payloadJson, passphrase, false);
    }

    static String[] encryptForFixture(String payloadJson, String passphrase,
                                      boolean gzip)
            throws Exception {
        String pass = validatePassphrase(passphrase);
        byte[] salt = new byte[16];
        byte[] nonce = new byte[12];
        SecureRandom rnd = new SecureRandom();
        rnd.nextBytes(salt);
        rnd.nextBytes(nonce);
        byte[] key = deriveKey(pass, salt, 120_000);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"),
                new GCMParameterSpec(128, nonce));
        byte[] plain = payloadJson.getBytes(StandardCharsets.UTF_8);
        if (gzip) plain = gzip(plain);
        byte[] data = c.doFinal(plain);
        return new String[]{
                Base64.getEncoder().encodeToString(salt),
                Base64.getEncoder().encodeToString(nonce),
                Base64.getEncoder().encodeToString(data)};
    }

    // ------------------------------------------------------------ mapping

    private static String safeIdPart(String raw) {
        String clean = raw == null ? "" : raw.trim();
        if (clean.matches("[A-Za-z0-9._-]{1,128}")) return clean;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(clean.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 16; i++) {
                sb.append(String.format(Locale.ROOT, "%02x", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "unknown";
        }
    }

    /** Deterministic id: re-import updates instead of duplicating. */
    static String accountId(String providerId, String uuid) {
        String id = "maam-" + safeIdPart(
                providerId == null ? "" : providerId.toLowerCase(Locale.ROOT))
                + "-" + safeIdPart(uuid);
        return id.length() > 160 ? id.substring(0, 160) : id;
    }

    /**
     * Map a 叠号 providerId to {AI Pro platform, home URL or "" for the
     * platform default}. customEntryUrl is the customProviders entryUrl
     * for custom-* providers. Returns null for api/cli/unknown providers
     * (no web account to migrate; their keys/commands never import).
     */
    static String[] platformFor(String providerId, String customEntryUrl) {
        String p = providerId == null ? ""
                : providerId.trim().toLowerCase(Locale.ROOT);
        switch (p) {
            case "muse": return new String[]{"muse", ""};
            case "hark": return new String[]{"hark", ""};
            case "grok": return new String[]{"grok", ""};
            case "xiaodou": return new String[]{"doubao", ""};
            case "dot": return new String[]{"chatgpt", "https://chatgpt.com/dots"};
            // No native AI Pro platform: keep usable as custom sites so
            // the account + cookies still migrate.
            case "cue": return new String[]{"custom", "https://cue.im"};
            case "instinct":
                return new String[]{"custom", "https://app.instinct.com"};
            default:
                if (p.startsWith("custom-")) {
                    String entry = sanitizeHttpUrl(customEntryUrl);
                    if (!entry.isEmpty()) return new String[]{"custom", entry};
                }
                return null;
        }
    }

    /** http(s) URL with a host and no embedded credentials, or "". */
    static String sanitizeHttpUrl(String raw) {
        if (raw == null) return "";
        String clean = raw.trim();
        if (clean.isEmpty() || clean.length() > 2048) return "";
        String lower = clean.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
            return "";
        }
        try {
            java.net.URI uri = new java.net.URI(clean);
            if (uri.getHost() == null || uri.getHost().isEmpty()
                    || uri.getUserInfo() != null) {
                return "";
            }
            return clean;
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * True when a proxy string is a plain http/https/socks node.
     * Stored on the account and used by the native quota protocol
     * client (fail-closed tunnel transport); the WebView itself
     * cannot use per-account proxies on Android.
     */
    static boolean isUsableProxy(String raw) {
        if (raw == null) return false;
        String clean = raw.trim().toLowerCase(Locale.ROOT);
        return clean.startsWith("http://") || clean.startsWith("https://")
                || clean.startsWith("socks5://") || clean.startsWith("socks5h://")
                || clean.startsWith("socks://")
                || clean.startsWith("socks4://");
    }

    /** Base64 or base64url (padding optional); empty on junk. */
    static byte[] decodeBase64Loose(String raw) {
        if (raw == null) return new byte[0];
        String clean = raw.replaceAll("\\s+", "")
                .replace('-', '+').replace('_', '/');
        if (clean.isEmpty() || !clean.matches("[A-Za-z0-9+/]+={0,2}")) {
            return new byte[0];
        }
        while (clean.length() % 4 != 0) clean += "=";
        try {
            return Base64.getDecoder().decode(clean);
        } catch (IllegalArgumentException e) {
            return new byte[0];
        }
    }

    // ------------------------------------------- tolerant unwrapping
    //
    // Mirror of desktop maamImport.ts unwrap/normalize: wrappers
    // ({data|payload|bundle|content|result|value:{...}}), stringified
    // JSON values, bare accounts arrays, snake_case keys, accounts as
    // an object map, nested envelopes, alternate envelope field names
    // ({salt, iv, data}) and base64url. Pure Java (own tiny JSON
    // parser/serializer) so PureLogicTest covers it on the JVM and
    // MainActivity only sees canonical camelCase payload JSON.

    private static final String[] WRAPPER_KEYS = {
            "data", "payload", "bundle", "content", "result", "value"};

    private static boolean isStructuralKey(String key) {
        switch (key) {
            case "accounts": case "accountCookies": case "account_cookies":
            case "groupChats": case "group_chats": case "proxyPools":
            case "proxy_pools": case "customProviders":
            case "custom_providers": case "promptTemplates":
            case "prompt_templates": case "notes":
            case "data": case "payload": case "bundle": case "content":
            case "result": case "value":
                return true;
            default:
                return false;
        }
    }

    private static String snakeToCamel(String key) {
        if (!key.matches("[a-z][a-z0-9]*(_[a-z0-9]+)+")) return key;
        StringBuilder sb = new StringBuilder();
        boolean upper = false;
        for (int i = 0; i < key.length(); i++) {
            char c = key.charAt(i);
            if (c == '_') { upper = true; continue; }
            sb.append(upper ? Character.toUpperCase(c) : c);
            upper = false;
        }
        return sb.toString();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map ? (Map<String, Object>) v : null;
    }

    private static String strField(Map<String, Object> m, String... keys) {
        for (String k : keys) {
            Object v = m.get(k);
            if (v instanceof String && !((String) v).trim().isEmpty()) {
                return (String) v;
            }
        }
        return "";
    }

    /**
     * Envelope check incl. alternate field names. AI Pro's own
     * encrypted backups also use {salt, iv, data} but carry a
     * `format` marker — never claim those.
     */
    static boolean isEnvelopeMap(Map<String, Object> m) {
        if (MAGIC.equals(m.get("magic"))) return true;
        Object format = m.get("format");
        if (format instanceof String && !((String) format).isEmpty()
                && !MAGIC.equals(format)) {
            return false;
        }
        String salt = strField(m, "saltB64", "salt_b64", "salt");
        String nonce = strField(m, "nonceB64", "nonce_b64", "nonce",
                "ivB64", "iv");
        String cipherText = strField(m, "ciphertextB64",
                "ciphertext_b64", "ciphertext", "encryptedData",
                "encrypted", "data");
        if (salt.isEmpty() || nonce.isEmpty() || cipherText.isEmpty()) {
            return false;
        }
        String kdf = String.valueOf(m.getOrDefault("kdf", ""))
                .toLowerCase(Locale.ROOT);
        String cipher = String.valueOf(m.getOrDefault("cipher", ""))
                .toLowerCase(Locale.ROOT).replace("-", "");
        return m.containsKey("saltB64") || m.containsKey("ciphertextB64")
                || m.containsKey("accountCount")
                || m.containsKey("account_count")
                || kdf.contains("pbkdf2") || cipher.contains("aes256gcm");
    }

    private static boolean looksLikePayload(Map<String, Object> m) {
        return m.containsKey("accounts") || m.containsKey("accountCookies")
                || m.containsKey("account_cookies")
                || m.containsKey("groupChats") || m.containsKey("group_chats")
                || m.containsKey("schemaVersion")
                || m.containsKey("schema_version");
    }

    /** Peel wrappers/stringified JSON/bare arrays to envelope/payload. */
    static Map<String, Object> unwrapValue(Object value, int depth) {
        if (depth > 6 || value == null) return null;
        if (value instanceof String) {
            Object parsed = tryParseJson((String) value);
            return parsed == null ? null : unwrapValue(parsed, depth + 1);
        }
        if (value instanceof List) {
            List<?> list = (List<?>) value;
            if (list.isEmpty()) return null;
            for (Object item : list) {
                if (!(item instanceof Map)) return null;
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("accounts", value);
            return out;
        }
        Map<String, Object> m = asMap(value);
        if (m == null || m.isEmpty()) return null;
        if (isEnvelopeMap(m) || looksLikePayload(m)) return m;
        for (String key : WRAPPER_KEYS) {
            if (m.containsKey(key)) {
                Map<String, Object> inner =
                        unwrapValue(m.get(key), depth + 1);
                if (inner != null) return inner;
            }
        }
        return null;
    }

    private static Object normalizeValue(Object value, boolean structural) {
        if (value instanceof String && structural) {
            Object parsed = tryParseJson((String) value);
            if (parsed != null) return normalizeValue(parsed, true);
            return value;
        }
        if (value instanceof List) {
            List<Object> out = new ArrayList<>();
            for (Object item : (List<?>) value) {
                out.add(normalizeValue(item, false));
            }
            return out;
        }
        Map<String, Object> m = asMap(value);
        if (m != null) {
            Map<String, Object> out = new LinkedHashMap<>();
            for (Map.Entry<String, Object> e : m.entrySet()) {
                String canon = snakeToCamel(e.getKey());
                out.put(canon, normalizeValue(e.getValue(),
                        isStructuralKey(e.getKey())
                                || isStructuralKey(canon)));
            }
            return out;
        }
        return value;
    }

    private static Map<String, Object> normalizeAccount(
            Object raw, String mapKey) {
        Object a = raw;
        if (a instanceof String) a = tryParseJson((String) a);
        Map<String, Object> m = asMap(normalizeValue(a, false));
        if (m == null) return null;
        if (strField(m, "uuid").isEmpty() && !strField(m, "id").isEmpty()) {
            m.put("uuid", m.get("id"));
        }
        if (strField(m, "alias").isEmpty()
                && !strField(m, "name").isEmpty()) {
            m.put("alias", m.get("name"));
        }
        if (strField(m, "providerId").isEmpty()
                && !strField(m, "provider").isEmpty()) {
            m.put("providerId", m.get("provider"));
        }
        if (mapKey != null && !mapKey.isEmpty()) {
            int sep = mapKey.indexOf(':');
            if (sep > 0) {
                if (strField(m, "providerId").isEmpty()) {
                    m.put("providerId", mapKey.substring(0, sep));
                }
                if (strField(m, "uuid").isEmpty()) {
                    m.put("uuid", mapKey.substring(sep + 1));
                }
            } else if (strField(m, "uuid").isEmpty()) {
                m.put("uuid", mapKey);
            }
        }
        return m;
    }

    /** Canonical camelCase payload map (accounts always a list). */
    static Map<String, Object> normalizePayload(Map<String, Object> raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : raw.entrySet()) {
            String canon = snakeToCamel(e.getKey());
            Object value = e.getValue();
            if ("accountCookies".equals(canon)) {
                Object map = value;
                if (map instanceof String) map = tryParseJson((String) map);
                Map<String, Object> cookies = new LinkedHashMap<>();
                Map<String, Object> cm = asMap(map);
                if (cm != null) {
                    for (Map.Entry<String, Object> ce : cm.entrySet()) {
                        // Keys are "<providerId>:<uuid>" — verbatim.
                        Object list = ce.getValue();
                        if (list instanceof String) {
                            list = tryParseJson((String) list);
                        }
                        cookies.put(ce.getKey(),
                                normalizeValue(list, false));
                    }
                }
                out.put(canon, cookies);
            } else if ("accounts".equals(canon)) {
                Object v = value;
                if (v instanceof String) v = tryParseJson((String) v);
                List<Object> accounts = new ArrayList<>();
                if (v instanceof List) {
                    for (Object item : (List<?>) v) {
                        Map<String, Object> a = normalizeAccount(item, "");
                        accounts.add(a == null ? item : a);
                    }
                } else {
                    Map<String, Object> am = asMap(v);
                    if (am != null) {
                        for (Map.Entry<String, Object> ae
                                : am.entrySet()) {
                            Map<String, Object> a = normalizeAccount(
                                    ae.getValue(), ae.getKey());
                            accounts.add(a == null ? ae.getValue() : a);
                        }
                    }
                }
                out.put(canon, accounts);
            } else {
                out.put(canon, normalizeValue(value,
                        isStructuralKey(e.getKey())
                                || isStructuralKey(canon)));
            }
        }
        return out;
    }

    /** True when text is a 叠号 envelope or plain payload (any shape). */
    static boolean looksLikeMaam(String text) {
        if (text == null) return false;
        Map<String, Object> unwrapped =
                unwrapValue(tryParseJson(text.trim()), 0);
        if (unwrapped == null) return false;
        if (isEnvelopeMap(unwrapped)) return true;
        Map<String, Object> payload = normalizePayload(unwrapped);
        Object accounts = payload.get("accounts");
        if (accounts instanceof List) {
            for (Object item : (List<?>) accounts) {
                Map<String, Object> a = asMap(item);
                if (a != null
                        && !strField(a, "providerId").trim().isEmpty()) {
                    return true;
                }
            }
        }
        return payload.containsKey("schemaVersion")
                && payload.containsKey("groupChats");
    }

    /**
     * Resolve any accepted 叠号 file text to canonical payload JSON:
     * decrypts envelopes (nested/alternate/base64url) with the sync
     * passphrase, unwraps+normalizes plain exports. Throws
     * IllegalArgumentException with a user-facing guiding message.
     */
    static String resolvePayloadJson(String text, String passphrase) {
        String trimmed = text == null ? "" : text.trim();
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("叠号备份内容不能为空");
        }
        if (trimmed.length() > MAX_TEXT_CHARS) {
            throw new IllegalArgumentException("叠号备份文件过大（超过 128MB）");
        }
        Map<String, Object> unwrapped =
                unwrapValue(tryParseJson(trimmed), 0);
        if (unwrapped == null) {
            throw new IllegalArgumentException(
                    "未识别为叠号导出：请确认文件是叠号导出的 .maam 加密备份"
                    + "（需填同步口令）或明文 JSON，并用「从叠号导入」");
        }
        Map<String, Object> payload;
        if (isEnvelopeMap(unwrapped)) {
            Object version = unwrapped.get("version");
            if (version != null && !"1".equals(String.valueOf(version))
                    && !"1.0".equals(String.valueOf(version))
                    && !"2".equals(String.valueOf(version))
                    && !"2.0".equals(String.valueOf(version))) {
                throw new IllegalArgumentException("不支持的叠号备份版本");
            }
            String cipher = String.valueOf(
                    unwrapped.getOrDefault("cipher", ""))
                    .toLowerCase(Locale.ROOT).replaceAll("[-_\\s]", "");
            String kdf = String.valueOf(
                    unwrapped.getOrDefault("kdf", ""))
                    .toLowerCase(Locale.ROOT).replaceAll("[-_\\s]", "");
            if ((!cipher.isEmpty() && !"aes256gcm".equals(cipher))
                    || (!kdf.isEmpty() && !kdf.startsWith("pbkdf2sha256"))) {
                throw new IllegalArgumentException("不支持的叠号加密算法");
            }
            int iterations = intField(unwrapped, "iterations",
                    "iterationCount", "kdfIterations", "rounds");
            if (iterations == 0) iterations = 120_000;
            String plain = decrypt(
                    strField(unwrapped, "saltB64", "salt_b64", "salt"),
                    strField(unwrapped, "nonceB64", "nonce_b64", "nonce",
                            "ivB64", "iv"),
                    strField(unwrapped, "ciphertextB64", "ciphertext_b64",
                            "ciphertext", "encryptedData", "encrypted",
                            "data"),
                    iterations, passphrase == null ? "" : passphrase);
            Map<String, Object> inner =
                    unwrapValue(tryParseJson(plain.trim()), 0);
            if (inner == null || isEnvelopeMap(inner)) {
                throw new IllegalArgumentException("叠号备份内容解析失败");
            }
            payload = normalizePayload(inner);
        } else {
            payload = normalizePayload(unwrapped);
        }
        if (!(payload.get("accounts") instanceof List)) {
            throw new IllegalArgumentException(
                    "未识别为叠号导出（缺少 accounts 账号列表）：请确认文件是"
                    + "叠号导出的 .maam 加密备份（需填同步口令）或明文 JSON，"
                    + "并用「从叠号导入」");
        }
        return toJson(payload);
    }

    private static int intField(Map<String, Object> m, String... keys) {
        for (String k : keys) {
            Object v = m.get(k);
            if (v instanceof Number) return ((Number) v).intValue();
            if (v instanceof String) {
                try {
                    return Integer.parseInt(((String) v).trim());
                } catch (NumberFormatException ignored) { }
            }
        }
        return 0;
    }

    // ------------------------------------------ tiny JSON parse/write

    /** Parse JSON to Map/List/String/Double/Boolean/null; null on junk. */
    static Object tryParseJson(String text) {
        if (text == null) return null;
        String t = text.trim();
        if (!t.startsWith("{") && !t.startsWith("[")) return null;
        try {
            int[] pos = {0};
            Object v = parseValue(t, pos, 0);
            skipWs(t, pos);
            return pos[0] == t.length() ? v : null;
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static void skipWs(String s, int[] pos) {
        while (pos[0] < s.length()
                && Character.isWhitespace(s.charAt(pos[0]))) {
            pos[0]++;
        }
    }

    private static Object parseValue(String s, int[] pos, int depth) {
        if (depth > 64) throw new IllegalArgumentException("too deep");
        skipWs(s, pos);
        if (pos[0] >= s.length()) throw new IllegalArgumentException("eof");
        char c = s.charAt(pos[0]);
        if (c == '{') {
            pos[0]++;
            Map<String, Object> m = new LinkedHashMap<>();
            skipWs(s, pos);
            if (pos[0] < s.length() && s.charAt(pos[0]) == '}') {
                pos[0]++;
                return m;
            }
            while (true) {
                skipWs(s, pos);
                String key = parseString(s, pos);
                skipWs(s, pos);
                expect(s, pos, ':');
                m.put(key, parseValue(s, pos, depth + 1));
                skipWs(s, pos);
                if (pos[0] < s.length() && s.charAt(pos[0]) == ',') {
                    pos[0]++;
                    continue;
                }
                expect(s, pos, '}');
                return m;
            }
        }
        if (c == '[') {
            pos[0]++;
            List<Object> list = new ArrayList<>();
            skipWs(s, pos);
            if (pos[0] < s.length() && s.charAt(pos[0]) == ']') {
                pos[0]++;
                return list;
            }
            while (true) {
                list.add(parseValue(s, pos, depth + 1));
                skipWs(s, pos);
                if (pos[0] < s.length() && s.charAt(pos[0]) == ',') {
                    pos[0]++;
                    continue;
                }
                expect(s, pos, ']');
                return list;
            }
        }
        if (c == '"') return parseString(s, pos);
        if (s.startsWith("true", pos[0])) { pos[0] += 4; return Boolean.TRUE; }
        if (s.startsWith("false", pos[0])) {
            pos[0] += 5;
            return Boolean.FALSE;
        }
        if (s.startsWith("null", pos[0])) { pos[0] += 4; return null; }
        int start = pos[0];
        while (pos[0] < s.length()
                && "-+0123456789.eE".indexOf(s.charAt(pos[0])) >= 0) {
            pos[0]++;
        }
        if (start == pos[0]) throw new IllegalArgumentException("bad value");
        return Double.parseDouble(s.substring(start, pos[0]));
    }

    private static void expect(String s, int[] pos, char want) {
        if (pos[0] >= s.length() || s.charAt(pos[0]) != want) {
            throw new IllegalArgumentException("expected " + want);
        }
        pos[0]++;
    }

    private static String parseString(String s, int[] pos) {
        expect(s, pos, '"');
        StringBuilder sb = new StringBuilder();
        while (pos[0] < s.length()) {
            char c = s.charAt(pos[0]++);
            if (c == '"') return sb.toString();
            if (c == '\\') {
                if (pos[0] >= s.length()) break;
                char esc = s.charAt(pos[0]++);
                switch (esc) {
                    case '"': sb.append('"'); break;
                    case '\\': sb.append('\\'); break;
                    case '/': sb.append('/'); break;
                    case 'b': sb.append('\b'); break;
                    case 'f': sb.append('\f'); break;
                    case 'n': sb.append('\n'); break;
                    case 'r': sb.append('\r'); break;
                    case 't': sb.append('\t'); break;
                    case 'u':
                        if (pos[0] + 4 > s.length()) {
                            throw new IllegalArgumentException("bad \\u");
                        }
                        sb.append((char) Integer.parseInt(
                                s.substring(pos[0], pos[0] + 4), 16));
                        pos[0] += 4;
                        break;
                    default:
                        throw new IllegalArgumentException("bad escape");
                }
            } else {
                sb.append(c);
            }
        }
        throw new IllegalArgumentException("unterminated string");
    }

    static String toJson(Object value) {
        StringBuilder sb = new StringBuilder();
        writeJson(value, sb);
        return sb.toString();
    }

    private static void writeJson(Object value, StringBuilder sb) {
        if (value == null) {
            sb.append("null");
        } else if (value instanceof String) {
            writeJsonString((String) value, sb);
        } else if (value instanceof Boolean) {
            sb.append(value);
        } else if (value instanceof Number) {
            double d = ((Number) value).doubleValue();
            if (d == Math.rint(d) && Math.abs(d) < 9.0e15) {
                sb.append(Long.toString((long) d));
            } else {
                sb.append(Double.toString(d));
            }
        } else if (value instanceof List) {
            sb.append('[');
            boolean first = true;
            for (Object item : (List<?>) value) {
                if (!first) sb.append(',');
                first = false;
                writeJson(item, sb);
            }
            sb.append(']');
        } else if (value instanceof Map) {
            sb.append('{');
            boolean first = true;
            for (Map.Entry<?, ?> e : ((Map<?, ?>) value).entrySet()) {
                if (!first) sb.append(',');
                first = false;
                writeJsonString(String.valueOf(e.getKey()), sb);
                sb.append(':');
                writeJson(e.getValue(), sb);
            }
            sb.append('}');
        } else {
            writeJsonString(String.valueOf(value), sb);
        }
    }

    private static void writeJsonString(String s, StringBuilder sb) {
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format(Locale.ROOT,
                                "\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        sb.append('"');
    }
}
