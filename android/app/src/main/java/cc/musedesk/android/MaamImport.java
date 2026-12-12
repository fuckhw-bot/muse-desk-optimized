package cc.musedesk.android;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;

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
 * JSON envelope {magic:"MAAM_SYNC", version:1, kdf:"pbkdf2-sha256",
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
    static final int MAX_TEXT_CHARS = 16 * 1024 * 1024;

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
            byte[] salt = Base64.getDecoder().decode(saltB64.trim());
            byte[] nonce = Base64.getDecoder().decode(nonceB64.trim());
            byte[] data = Base64.getDecoder().decode(ciphertextB64.trim());
            if (salt.length < 8 || nonce.length != 12 || data.length <= 16) {
                throw new IllegalArgumentException("叠号备份数据损坏");
            }
            byte[] key = deriveKey(pass, salt, iterations);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"),
                    new GCMParameterSpec(128, nonce));
            return new String(c.doFinal(data), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("叠号同步口令错误或备份文件已损坏");
        }
    }

    /**
     * Encrypt payload JSON into .maam envelope fields
     * {saltB64, nonceB64, ciphertextB64}. AI Pro only imports .maam;
     * this exists so tests can build synthetic fixtures in the exact
     * upstream format and round-trip against decrypt().
     */
    static String[] encryptForFixture(String payloadJson, String passphrase)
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
        byte[] data = c.doFinal(payloadJson.getBytes(StandardCharsets.UTF_8));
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
     * True when a proxy string is a plain http/https/socks node. Android
     * has no per-account proxy (WebView proxy is process-wide), so these
     * are only counted for the import summary, never applied.
     */
    static boolean isUsableProxy(String raw) {
        if (raw == null) return false;
        String clean = raw.trim().toLowerCase(Locale.ROOT);
        return clean.startsWith("http://") || clean.startsWith("https://")
                || clean.startsWith("socks5://") || clean.startsWith("socks://")
                || clean.startsWith("socks4://");
    }
}
