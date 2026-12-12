package cc.musedesk.android;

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
 */
final class WebCompat {
    private WebCompat() { }

    private static final Pattern CHROME_TOKEN =
            Pattern.compile("Chrome/(\\d+(?:\\.\\d+){0,3})");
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

    /**
     * Mobile Chrome UA: the device's own default UA (real Android
     * version, model, Chrome version) minus the WebView markers.
     */
    static String mobileUa(String defaultUa, String androidRelease) {
        String ua = defaultUa == null ? "" : defaultUa;
        ua = ua.replace("; wv", "").replace("Version/4.0 ", "").trim();
        if (!ua.contains("Chrome/")) {
            ua = "Mozilla/5.0 (Linux; Android "
                    + (androidRelease == null || androidRelease.isEmpty()
                            ? "13" : androidRelease)
                    + ") AppleWebKit/537.36 (KHTML, like Gecko) Chrome/"
                    + chromeVersion(defaultUa) + " Mobile Safari/537.36";
        }
        return ua;
    }

    /**
     * Desktop-mode UA: desktop platform segment, but the Chrome version
     * of the WebView that is actually running (paired with
     * platform=Linux, mobile=false client-hint metadata).
     */
    static String desktopUa(String defaultUa) {
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                + "(KHTML, like Gecko) Chrome/" + chromeVersion(defaultUa)
                + " Safari/537.36";
    }

    /**
     * Hosts running human-verification widgets. Injected scripts
     * (identity hook, dark CSS) must never run inside these pages:
     * wrapping fetch/XHR or restyling a challenge page can break the
     * check and looks like tampering.
     */
    static boolean isVerificationHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(java.util.Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.equals("challenges.cloudflare.com")
                || h.endsWith(".challenges.cloudflare.com")
                || h.equals("hcaptcha.com") || h.endsWith(".hcaptcha.com")
                || h.equals("recaptcha.net") || h.endsWith(".recaptcha.net");
    }
}
