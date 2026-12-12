package cc.musedesk.android;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Embedded-WebView identity consistency (pure logic, unit-tested).
 *
 * Android WebView's default UA carries a "; wv" marker and a
 * "Version/4.0" token, its Sec-CH-UA / navigator.userAgentData brands
 * include "Android WebView", and every request carries
 * "X-Requested-With: <app package>". Stripping only "; wv" (the old
 * behaviour) left the client hints and X-Requested-With advertising an
 * embedded shell whose UA claimed to be Chrome — exactly the kind of
 * inconsistency human-verification checks (Cloudflare Turnstile on
 * Hark, Google sign-in) reject.
 *
 * The fix keeps every fact true: the platform segment and the Chrome
 * version always come from the device's own WebView, never invented or
 * bumped (the old desktop-mode UA hardcoded Chrome/126 on Linux, which
 * disagreed with the real engine and its hints more every release).
 * MainActivity pairs these UA strings with matching UserAgentMetadata
 * (same version/platform/mobile) and an empty X-Requested-With origin
 * allow-list. This does not solve or bypass any captcha; the user
 * still completes verification themselves.
 *
 * 1.9.0 audit: the mobile UA is now REBUILT from the real platform
 * segment + real engine versions instead of string-stripping, so no
 * app token (anything after "Mobile Safari/<v>", a package-name
 * segment, "Version/x.y" in any position, "; wv" variants) can leak
 * through on OEM WebViews that append their own markers. Client-hint
 * brands include "Google Chrome" alongside "Chromium" like real
 * Chrome, and the platform version is normalised to the "14.0.0"
 * shape Sec-CH-UA-Platform-Version actually uses.
 */
final class WebCompat {
    private WebCompat() { }

    private static final Pattern CHROME_TOKEN =
            Pattern.compile("Chrome/(\\d+(?:\\.\\d+){0,3})");
    private static final Pattern WEBKIT_TOKEN =
            Pattern.compile("AppleWebKit/(\\d+(?:\\.\\d+){0,3})");
    private static final Pattern SAFARI_TOKEN =
            Pattern.compile("Safari/(\\d+(?:\\.\\d+){0,3})");
    private static final String FALLBACK_CHROME = "126.0.0.0";

    /** Full Chrome version of the device WebView, from its default UA. */
    static String chromeVersion(String defaultUa) {
        if (defaultUa != null) {
            Matcher m = CHROME_TOKEN.matcher(defaultUa);
            if (m.find()) return m.group(1);
        }
        return FALLBACK_CHROME;
    }

    static String chromeMajor(String defaultUa) {
        String v = chromeVersion(defaultUa);
        int dot = v.indexOf('.');
        return dot > 0 ? v.substring(0, dot) : v;
    }

    private static String tokenVersion(Pattern p, String ua, String fallback) {
        if (ua != null) {
            Matcher m = p.matcher(ua);
            if (m.find()) return m.group(1);
        }
        return fallback;
    }

    /**
     * Platform segment of a UA ("Linux; Android 14; Pixel 8 Build/…")
     * with embedded-shell markers removed: the "wv" segment and any
     * package-name-looking segment (cc.musedesk.android etc.). Real
     * device facts (Android release, model, build) are kept verbatim.
     */
    static String cleanPlatformSegment(String defaultUa, String androidRelease) {
        String inside = null;
        if (defaultUa != null) {
            int open = defaultUa.indexOf('(');
            int close = open < 0 ? -1 : defaultUa.indexOf(')', open);
            if (open >= 0 && close > open) {
                inside = defaultUa.substring(open + 1, close);
            }
        }
        List<String> parts = new ArrayList<>();
        if (inside != null) {
            for (String raw : inside.split(";")) {
                String p = raw.trim();
                if (p.isEmpty() || p.equalsIgnoreCase("wv")) continue;
                // Package-name segment = app identity, never a device fact.
                if (p.matches("[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+")) continue;
                parts.add(p);
            }
        }
        boolean hasAndroid = false;
        for (String p : parts) {
            if (p.startsWith("Android")) hasAndroid = true;
        }
        if (!hasAndroid) {
            parts.clear();
            parts.add("Linux");
            parts.add("Android " + (androidRelease == null
                    || androidRelease.trim().isEmpty()
                    ? "13" : androidRelease.trim()));
        }
        return String.join("; ", parts);
    }

    /**
     * Mobile Chrome UA rebuilt from the device's own facts: real
     * platform segment, real AppleWebKit/Chrome/Safari versions, and
     * nothing else — no "; wv", no "Version/4.0", no app token after
     * Safari, whatever the OEM WebView appended.
     */
    static String mobileUa(String defaultUa, String androidRelease) {
        return "Mozilla/5.0 (" + cleanPlatformSegment(defaultUa, androidRelease)
                + ") AppleWebKit/" + tokenVersion(WEBKIT_TOKEN, defaultUa, "537.36")
                + " (KHTML, like Gecko) Chrome/" + chromeVersion(defaultUa)
                + " Mobile Safari/" + tokenVersion(SAFARI_TOKEN, defaultUa, "537.36");
    }

    /**
     * Desktop-mode UA: desktop platform segment, but the Chrome version
     * of the WebView that is actually running (paired with
     * platform=Linux, mobile=false client-hint metadata).
     */
    static String desktopUa(String defaultUa) {
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/"
                + tokenVersion(WEBKIT_TOKEN, defaultUa, "537.36")
                + " (KHTML, like Gecko) Chrome/" + chromeVersion(defaultUa)
                + " Safari/" + tokenVersion(SAFARI_TOKEN, defaultUa, "537.36");
    }

    /**
     * Audit: does this UA still advertise an embedded shell or this
     * app? Used by tests (and as a belt-and-braces check after
     * applyUserAgent) — a clean Chrome UA must return false.
     */
    static boolean hasEmbeddedMarkers(String ua) {
        if (ua == null || ua.trim().isEmpty()) return true;
        String u = ua;
        if (u.contains("; wv") || u.contains(";wv") || u.contains("(wv")
                || u.contains(" Version/") || u.startsWith("Version/")
                || u.toLowerCase(Locale.ROOT).contains("android webview")
                || u.contains("cc.musedesk") || u.contains("AiPro/")
                || u.contains("AI-Pro") || u.contains("MuseDesk")) {
            return true;
        }
        // Anything after the final Safari/<v> token is an app token;
        // real Chrome UAs end there.
        Matcher m = SAFARI_TOKEN.matcher(u);
        int end = -1;
        while (m.find()) end = m.end();
        return end >= 0 && !u.substring(end).trim().isEmpty();
    }

    /**
     * Sec-CH-UA brand list like real Chrome: GREASE brand + Google
     * Chrome + Chromium, all at the WebView's real version. (The old
     * list omitted "Google Chrome", which no real Chrome sends.)
     * Rows are {brand, majorVersion, fullVersion}.
     */
    static String[][] brands(String defaultUa) {
        String major = chromeMajor(defaultUa);
        String full = chromeVersion(defaultUa);
        return new String[][]{
                {"Not?A_Brand", "99", "99.0.0.0"},
                {"Google Chrome", major, full},
                {"Chromium", major, full}};
    }

    /**
     * Sec-CH-UA-Platform-Version shape: Android releases report as
     * "14.0.0", not Build.VERSION.RELEASE's bare "14".
     */
    static String platformVersion(String androidRelease) {
        if (androidRelease == null) return "";
        String r = androidRelease.trim();
        if (r.isEmpty()) return "";
        String[] p = r.split("\\.");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            if (i > 0) sb.append('.');
            String part = i < p.length ? p[i].replaceAll("[^0-9]", "") : "";
            sb.append(part.isEmpty() ? "0" : part);
        }
        return sb.toString();
    }

    /**
     * Hosts running human-verification widgets. Injected scripts
     * (identity hook, dark CSS) must never run inside these pages:
     * wrapping fetch/XHR or restyling a challenge page can break the
     * check and looks like tampering.
     */
    static boolean isVerificationHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.equals("challenges.cloudflare.com")
                || h.endsWith(".challenges.cloudflare.com")
                || h.equals("hcaptcha.com") || h.endsWith(".hcaptcha.com")
                || h.equals("recaptcha.net") || h.endsWith(".recaptcha.net");
    }

    // ------------------------------------------- Google block page

    /** accounts.google.com / accounts.google.co.jp / … (auth host). */
    static boolean isGoogleAuthHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.startsWith("accounts.google.") && h.length() > 16;
    }

    static String hostOf(String url) {
        if (url == null) return "";
        try {
            String host = new java.net.URI(url.trim()).getHost();
            return host == null ? "" : host.toLowerCase(Locale.ROOT);
        } catch (Exception e) {
            return "";
        }
    }

    // Phrases on Google's "disallowed_useragent" block page. A normal
    // Google sign-in page contains none of these, so host alone never
    // triggers the alternatives dialog.
    private static final String[] GOOGLE_BLOCK_PHRASES = {
            "disallowed_useragent",
            "可能不安全", "浏览器或应用可能不安全", "此浏览器不安全",
            "this browser or app may not be secure",
            "browser or app may not be secure",
            "couldn't sign you in", "could not sign you in",
            "无法让您登录", "无法登录您的", "无法为您登录",
            "try using a different browser", "请尝试使用其他浏览器",
            "use a secure browser", "使用安全浏览器",
    };

    /**
     * Why this page is Google's embedded-WebView block page, or null.
     * Requires the Google auth host (or an explicit disallowed_useragent
     * marker in the URL) PLUS a block phrase in URL/title/body — a
     * working Google login form must never match.
     */
    static String googleBlockReason(String url, String title, String bodyText) {
        String u = url == null ? "" : url;
        String hay = (u + "\n" + (title == null ? "" : title) + "\n"
                + (bodyText == null ? "" : bodyText))
                .toLowerCase(Locale.ROOT);
        boolean markerInUrl = u.toLowerCase(Locale.ROOT)
                .contains("disallowed_useragent");
        if (!isGoogleAuthHost(hostOf(u)) && !markerInUrl) return null;
        for (String phrase : GOOGLE_BLOCK_PHRASES) {
            if (hay.contains(phrase.toLowerCase(Locale.ROOT))) {
                return markerInUrl || hay.contains("disallowed_useragent")
                        ? "disallowed_useragent" : "google_block_page";
            }
        }
        return null;
    }

    /**
     * In-page probe for the block page: transports title + visible
     * text (capped) to the bridge; the verdict stays in
     * {@link #googleBlockReason}. Runs only on the Google auth host —
     * checked again in JS so a redirect race cannot report another
     * site's text. Collects no credentials or form values.
     */
    static final String GOOGLE_BLOCK_PROBE_JS =
            "(function(){try{"
            + "if(!/^accounts\\.google\\./i.test(location.hostname))return;"
            + "var t=document.body?(document.body.innerText||''):'';"
            + "AiProBlockBridge.googleBlockResult(location.href,"
            + "document.title||'',t.slice(0,4000));"
            + "}catch(e){}})()";
}
