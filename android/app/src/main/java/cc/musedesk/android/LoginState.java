package cc.musedesk.android;

import java.util.Locale;

/**
 * Login-state detection + profile (avatar/name) sync state machine.
 * Mirror of desktop/src/lib/loginState.ts — keep the two in sync
 * (see docs/AVATAR-SYNC.md).
 *
 * Core rule: avatar/name fetching happens only AFTER login completes.
 * A non-login URL is not proof of login (guest chat / marketing pages
 * share the app URL), so every fetch is gated on URL + DOM signals.
 * unknown / not_logged_in never mark sync failed and never overwrite
 * a cached avatar/name.
 */
public final class LoginState {
    private LoginState() { }

    public enum Verdict { LOGGED_IN, NOT_LOGGED_IN, UNKNOWN }

    public enum State {
        UNKNOWN, CHECKING, NOT_LOGGED_IN, LOGGED_IN_SYNCING, SYNCED, SYNC_FAILED
    }

    public enum Event {
        CHECK_STARTED, LOGIN_DETECTED, NOT_LOGGED_IN, VERDICT_UNKNOWN,
        SYNC_SUCCEEDED, SYNC_FAILED, RESET
    }

    /** DOM signals collected by the in-page probe (visibility-checked). */
    public static final class Signals {
        public boolean hasPasswordField;
        public boolean hasLoginForm;
        public boolean hasLoginCta;
        public boolean hasComposer;
        public boolean hasUserMenu;
        public boolean hasAccountAvatar;
        public boolean hasPlatformSignal;
        public boolean hasConnectedStatus;
    }

    public static final long[] RETRY_DELAYS_MS = {1500, 4000, 9000, 20000, 45000};
    public static final int MAX_ATTEMPTS = RETRY_DELAYS_MS.length;

    public static long retryDelayMs(int attempt) {
        int idx = Math.min(Math.max(attempt, 0), RETRY_DELAYS_MS.length - 1);
        return RETRY_DELAYS_MS[idx];
    }

    /** The one gate every avatar/name fetch must pass. */
    public static boolean canFetch(State state) {
        return state == State.LOGGED_IN_SYNCING;
    }

    public static State next(State state, Event event) {
        if (state == null) state = State.UNKNOWN;
        if (event == null) return state;
        if (event == Event.RESET) return State.UNKNOWN;
        if (event == Event.NOT_LOGGED_IN) return State.NOT_LOGGED_IN;
        switch (state) {
            case UNKNOWN:
            case NOT_LOGGED_IN:
            case SYNCED:
            case SYNC_FAILED:
                return event == Event.CHECK_STARTED ? State.CHECKING : state;
            case CHECKING:
                if (event == Event.LOGIN_DETECTED) return State.LOGGED_IN_SYNCING;
                if (event == Event.VERDICT_UNKNOWN) return State.UNKNOWN;
                return state;
            case LOGGED_IN_SYNCING:
                if (event == Event.SYNC_SUCCEEDED) return State.SYNCED;
                if (event == Event.SYNC_FAILED) return State.SYNC_FAILED;
                if (event == Event.CHECK_STARTED) return State.CHECKING;
                return state;
            default:
                return state;
        }
    }

    public static String label(State state) {
        if (state == null) return "登录后自动同步形象";
        switch (state) {
            case NOT_LOGGED_IN: return "未登录";
            case CHECKING: return "正在确认登录状态…";
            case LOGGED_IN_SYNCING: return "正在同步形象…";
            case SYNCED: return "形象已同步";
            case SYNC_FAILED: return "形象同步失败（已保留原形象）";
            default: return "登录后自动同步形象";
        }
    }

    /**
     * API-JSON hook values are collected from document-start, possibly
     * before login; only apply one collected after the last
     * not-logged-in verdict.
     */
    public static boolean isHookValueFresh(long collectedAt, long lastNotLoggedInAt) {
        if (collectedAt <= 0) return lastNotLoggedInAt == 0;
        return collectedAt >= lastNotLoggedInAt;
    }

    // ------------------------------------------------------ platform specs

    private static String[] authHosts(String platform) {
        switch (platform == null ? "" : platform) {
            case "chatgpt": return new String[]{"auth.openai.com", "auth0.openai.com"};
            case "gemini": return new String[]{"accounts.google.com"};
            case "grok": return new String[]{"accounts.x.ai", "accounts.x.com"};
            case "copilot":
                return new String[]{"login.microsoftonline.com", "login.live.com",
                        "login.microsoft.com"};
            case "metaai":
                return new String[]{"www.facebook.com", "facebook.com",
                        "www.instagram.com"};
            case "qianwen": return new String[]{"passport.aliyun.com", "login.taobao.com"};
            case "wenxin": return new String[]{"passport.baidu.com"};
            case "yuanbao":
                return new String[]{"ssl.ptlogin2.qq.com", "open.weixin.qq.com"};
            case "xinghuo": return new String[]{"passport.xfyun.cn"};
            default: return new String[0];
        }
    }

    private static final String[] LOGIN_PATHS = {
            "/login", "/signin", "/sign-in", "/sign_in", "/sign_up",
            "/auth/login", "/auth/signin", "/passport", "/accounts/login",
            "/oauth", "/sso"};

    /** App-surface path prefixes; "/" means root is the app. */
    private static String[] appPaths(String platform) {
        switch (platform == null ? "" : platform) {
            case "claude": return new String[]{"/new", "/chat/", "/recents", "/projects"};
            case "gemini": return new String[]{"/app"};
            case "chatgpt": return new String[]{"/", "/c/", "/g/", "/gpts"};
            case "doubao": case "yuanbao": return new String[]{"/chat", "/"};
            case "stepfun": return new String[]{"/chats", "/chat", "/"};
            case "xinghuo": return new String[]{"/desk", "/chat", "/"};
            default: return new String[]{"/"};
        }
    }

    /** CSS selectors only present when logged in (best-effort). */
    public static String[] loggedInSelectors(String platform) {
        switch (platform == null ? "" : platform) {
            case "chatgpt":
                return new String[]{"[data-testid=\"accounts-profile-button\"]",
                        "[data-testid*=\"profile-button\" i]"};
            case "claude":
                return new String[]{"[data-testid=\"user-menu-button\"]",
                        "[data-testid*=\"user-menu\" i]"};
            case "gemini":
                return new String[]{"a[href*=\"accounts.google.com/SignOutOptions\"]",
                        "img[alt*=\"Google Account\" i]",
                        "[aria-label*=\"Google Account\" i]",
                        "[aria-label*=\"Google 账号\"]"};
            case "copilot":
                return new String[]{"[aria-label*=\"account manager\" i]",
                        "#mectrl_main_trigger"};
            case "poe":
                return new String[]{"[class*=\"UserMenu\" i]",
                        "[aria-label*=\"profile\" i]"};
            case "deepseek": case "doubao": case "kimi": case "qianwen":
            case "wenxin": case "chatglm": case "yuanbao": case "xinghuo":
            case "hailuo": case "stepfun":
                return new String[]{"[class*=\"avatar\" i] img",
                        "[aria-label*=\"个人中心\"]", "[aria-label*=\"个人\"]"};
            default:
                return new String[]{"[data-testid*=\"profile\" i]",
                        "[aria-label*=\"account\" i]", "[aria-label*=\"个人中心\"]"};
        }
    }

    public static String[] composerSelectors(String platform) {
        switch (platform == null ? "" : platform) {
            case "chatgpt": return new String[]{"#prompt-textarea"};
            case "gemini":
                return new String[]{"rich-textarea .ql-editor",
                        ".ql-editor[contenteditable=\"true\"]"};
            case "copilot": return new String[]{"#userInput"};
            case "deepseek": return new String[]{"#chat-input"};
            default: return new String[0];
        }
    }

    private static String hostOf(String url) {
        try {
            String host = new java.net.URI(url).getHost();
            return host == null ? "" : host.toLowerCase(Locale.ROOT);
        } catch (Exception e) {
            return "";
        }
    }

    private static String pathOf(String url) {
        try {
            String path = new java.net.URI(url).getPath();
            return (path == null || path.isEmpty() ? "/" : path)
                    .toLowerCase(Locale.ROOT);
        } catch (Exception e) {
            return "/";
        }
    }

    private static boolean pathMatches(String path, String[] prefixes) {
        for (String p : prefixes) {
            if ("/".equals(p)) {
                if ("/".equals(path)) return true;
            } else if (path.equals(p)
                    || path.startsWith(p.endsWith("/") ? p : p + "/")) {
                return true;
            }
        }
        return false;
    }

    /** URL alone proves a login page (auth host or login path). */
    public static boolean isLoginUrl(String platform, String url) {
        if (url == null || !(url.regionMatches(true, 0, "http://", 0, 7)
                || url.regionMatches(true, 0, "https://", 0, 8))) {
            return false;
        }
        String host = hostOf(url);
        for (String h : authHosts(platform)) {
            if (host.equals(h) || host.endsWith("." + h)) return true;
        }
        if (host.startsWith("accounts.google.") || host.startsWith("appleid.apple.")
                || host.startsWith("login.microsoft") || host.startsWith("passport.")) {
            return true;
        }
        return pathMatches(pathOf(url), LOGIN_PATHS);
    }

    public static boolean isAppUrl(String platform, String url) {
        if (url == null || isLoginUrl(platform, url)) return false;
        String[] paths = appPaths(platform);
        for (String p : paths) if ("/".equals(p)) return true;
        return pathMatches(pathOf(url), paths);
    }

    /** Decide login state from URL + DOM signals. Pure; unit-tested. */
    public static Verdict classify(String platform, String url, Signals s) {
        if (url == null || !(url.regionMatches(true, 0, "http://", 0, 7)
                || url.regionMatches(true, 0, "https://", 0, 8))) {
            return Verdict.UNKNOWN;
        }
        if (s == null) s = new Signals();
        if (isLoginUrl(platform, url)) return Verdict.NOT_LOGGED_IN;
        boolean strongUser = s.hasUserMenu || s.hasPlatformSignal;
        if (s.hasPasswordField && (s.hasLoginForm || s.hasLoginCta)) {
            return Verdict.NOT_LOGGED_IN;
        }
        if (s.hasLoginCta && !strongUser) {
            // Guest chat / marketing page: composer may exist, still out.
            return Verdict.NOT_LOGGED_IN;
        }
        if (strongUser || s.hasConnectedStatus) return Verdict.LOGGED_IN;
        if (s.hasAccountAvatar && s.hasComposer) return Verdict.LOGGED_IN;
        if (s.hasComposer && isAppUrl(platform, url)
                && !s.hasLoginCta && !s.hasPasswordField) {
            return Verdict.LOGGED_IN;
        }
        return Verdict.UNKNOWN;
    }

    // ------------------------------------------------------------ probe JS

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
     * In-page probe: visibility-checked DOM signals as JSON. Collects
     * no identity; classification happens in {@link #classify}.
     * Keep in sync with desktop buildLoginProbeScript.
     */
    public static String probeScript(String platform) {
        return "(function(){var out={hasPasswordField:false,hasLoginForm:false,"
                + "hasLoginCta:false,hasComposer:false,hasUserMenu:false,"
                + "hasAccountAvatar:false,hasPlatformSignal:false,"
                + "hasConnectedStatus:false};"
                + "function vis(e){if(!e)return false;var st=getComputedStyle(e);"
                + "if(st.display==='none'||st.visibility==='hidden'"
                + "||parseFloat(st.opacity)===0)return false;"
                + "var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}"
                + "function anyVis(sel){try{return [].some.call("
                + "document.querySelectorAll(sel),vis);}catch(e){return false;}}"
                + "try{"
                + "out.hasPasswordField=anyVis('input[type=\"password\"]');"
                + "out.hasLoginForm=[].some.call(document.querySelectorAll('form'),"
                + "function(f){return vis(f)&&(f.querySelector('input[type=\"password\"]')"
                + "||/login|signin|sign-in|passport/i.test(f.getAttribute('action')||''));});"
                + "var ctaRe=/^(登录|立即登录|登录\\/注册|注册\\/登录|免费登录|log\\s*in|sign\\s*in|sign\\s*up|使用.*登录)$/i;"
                + "out.hasLoginCta=[].some.call(document.querySelectorAll("
                + "'button,a,[role=\"button\"]'),function(e){if(!vis(e))return false;"
                + "var t=(e.textContent||'').replace(/\\s+/g,' ').trim();"
                + "if(t.length>24)return false;if(ctaRe.test(t))return true;"
                + "var href=e.getAttribute('href')||'';"
                + "return t.length<=12&&/\\/(login|signin|sign-in|sign_in)\\b/i.test(href);});"
                + "var composerSels=" + jsArray(composerSelectors(platform)) + ";"
                + "out.hasComposer=composerSels.some(anyVis)||[].some.call("
                + "document.querySelectorAll('textarea,[contenteditable=\"true\"],"
                + "[role=\"textbox\"]'),function(e){if(!vis(e))return false;"
                + "var r=e.getBoundingClientRect();"
                + "if(r.width<120||r.height<20)return false;"
                + "var ph=((e.getAttribute('placeholder')||'')+' '"
                + "+(e.getAttribute('aria-label')||'')).toLowerCase();"
                + "return !/search|搜索|password|密码|email|邮箱|phone|手机|验证码/.test(ph);});"
                + "out.hasUserMenu=anyVis('button[aria-label*=\"account\" i],"
                + "button[aria-label*=\"profile\" i],[aria-label*=\"user menu\" i],"
                + "[aria-label*=\"个人中心\"],[aria-label*=\"我的账号\"],"
                + "[aria-label*=\"账号设置\"],[data-testid*=\"user-menu\" i],"
                + "[data-testid*=\"profile-button\" i],"
                + "[data-testid*=\"accounts-profile\" i]');"
                + "out.hasAccountAvatar=[].some.call(document.querySelectorAll("
                + "'img[alt*=\"avatar\" i],img[alt*=\"profile\" i],"
                + "img[class*=\"avatar\" i],img[src*=\"avatar\" i]'),function(e){"
                + "if(!vis(e))return false;var r=e.getBoundingClientRect();"
                + "if(r.width<20||r.width>96||r.height<20||r.height>96)return false;"
                + "return !!e.closest('header,nav,aside,button,a')||r.top<100;});"
                + "var platformSels=" + jsArray(loggedInSelectors(platform)) + ";"
                + "out.hasPlatformSignal=platformSels.some(anyVis);"
                + "var bodyText=document.body?document.body.innerText||'':'';"
                + "out.hasConnectedStatus=/(^|\\n)\\s*(已连接|Connected)\\s*(\\n|$)/.test(bodyText);"
                + "}catch(e){}"
                + "return JSON.stringify(out);})()";
    }
}
