package cc.musedesk.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsAnimation;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.ValueCallback;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.JavascriptInterface;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.DownloadManager;
import android.os.Environment;
import java.util.Collections;
import android.provider.MediaStore;
import android.os.Build;
import android.content.pm.PackageManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.PopupWindow;
import android.widget.Toast;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;

import androidx.webkit.Profile;
import androidx.webkit.UserAgentMetadata;
import androidx.webkit.ProfileStore;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;

/**
 * AI Pro for Android (MVP).
 *
 * Multi-account Muse / Hark / custom-site workspace. Each account gets its own AndroidX WebKit
 * profile (isolated cookies/storage) when the device WebView supports
 * MULTI_PROFILE; otherwise all accounts share one profile and the UI says so.
 * Login happens inside the account WebView, or via a user-pasted Cookie
 * header written only into that account's profile; cookies are never saved
 * to account config. Only accounts with syncLoginState opt-in export
 * cookies, and only inside the sync-password-encrypted NAS sync file. Hark Google/Apple login may be blocked in
 * embedded WebViews; email login or cookie import is the reliable path.
 * Per-account proxy is not offered on Android: WebView proxy APIs are
 * process-wide / unreliable per profile, so use a system VPN/proxy instead.
 */
public class MainActivity extends Activity {

    private int maxLiveWebViews = 2;
    private float fontScale = 1f;
    private android.content.SharedPreferences prefs;
    // Platform registry (extensible): muse / hark / custom.
    private static final String[] PLATFORM_IDS = {"muse", "hark", "chatgpt", "claude", "gemini", "grok", "perplexity", "copilot", "poe", "metaai", "deepseek", "doubao", "kimi", "qianwen", "wenxin", "chatglm", "yuanbao", "xinghuo", "hailuo", "stepfun", "custom"};
    private static final String[] PLATFORM_LABELS = {"Muse", "Hark", "ChatGPT", "Claude", "Gemini", "Grok", "Perplexity", "Copilot", "Poe", "Meta AI", "DeepSeek", "豆包", "Kimi", "通义千问", "文心一言", "智谱清言", "腾讯元宝", "讯飞星火", "海螺 MiniMax", "跃问 StepFun", "自定义站点"};
    private static final String[] PLATFORM_URLS = {"https://muse.ai", "https://hark.com", "https://chatgpt.com", "https://claude.ai", "https://gemini.google.com/app", "https://grok.com", "https://www.perplexity.ai", "https://copilot.microsoft.com", "https://poe.com", "https://www.meta.ai", "https://chat.deepseek.com", "https://www.doubao.com", "https://kimi.moonshot.cn", "https://www.qianwen.com", "https://yiyan.baidu.com", "https://chatglm.cn", "https://yuanbao.tencent.com", "https://xinghuo.xfyun.cn", "https://hailuoai.com", "https://chat.stepfun.com", "https://example.com"};
    private static final String[] PLATFORM_REGIONS = {"intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "custom"};
    private static final String[] PLATFORM_GLYPHS = {"M", "H", "G", "C", "✦", "X", "P", "Co", "Po", "∞", "D", "豆", "K", "千", "文", "智", "元", "星", "海", "跃", "自"};
    private static final int[] PLATFORM_COLORS = {Color.parseColor("#B85A42"), Color.parseColor("#0F766E"), Color.parseColor("#10A37F"), Color.parseColor("#D97757"), Color.parseColor("#4285F4"), Color.parseColor("#111111"), Color.parseColor("#20808D"), Color.parseColor("#7B5EA7"), Color.parseColor("#5B5BD6"), Color.parseColor("#0082FB"), Color.parseColor("#4D6BFE"), Color.parseColor("#3B6FF6"), Color.parseColor("#16161A"), Color.parseColor("#615CED"), Color.parseColor("#315EFB"), Color.parseColor("#3859FF"), Color.parseColor("#00B578"), Color.parseColor("#E60012"), Color.parseColor("#FF5C38"), Color.parseColor("#6C3CE9"), Color.parseColor("#1677FF")};
    static int platformIndex(String id) {
        for (int i = 0; i < PLATFORM_IDS.length; i++)
            if (PLATFORM_IDS[i].equals(id)) return i;
        return 0;
    }
    private static final int REQ_FILE_CHOOSER = 51;

    // Design tokens — mirror res/values/colors.xml & dimens.xml.
    // WeChat/QQ-pattern UI on a warm-neutral surface; brand deep green
    // blended with WeChat green for the selected tab.
    private static int CANVAS = Color.parseColor("#EDEDED");   // WeChat canvas gray
    private static int PAGE = Color.parseColor("#FFFFFF");     // white list surface
    private static int INK = Color.parseColor("#1A1A1A");
    private static int SECONDARY = Color.parseColor("#595959");
    private static int TERTIARY = Color.parseColor("#767676");
    private static int ACCENT = Color.parseColor("#1677FF");   // MH blue primary
    private static int TAB_ACTIVE = Color.parseColor("#1677FF"); // selected-tab blue
    private static int HAIRLINE = Color.parseColor("#E6E6E6");
    private static int CHIP = Color.parseColor("#F7F7F7");
    private static int PINNED_BG = Color.parseColor("#F7F7F7");
    // Filled-primary bg: white text on #1677FF is only 4.10:1; #0F66E0 = 5.25:1.
    private static int PRIMARY = Color.parseColor("#0F66E0");
    // Accent used as small text on canvas: #1677FF/#EDEDED is ~3.9:1.
    private static int ACCENT_TEXT = Color.parseColor("#0F66E0");
    private static boolean isDark;
    private static int CORAL = Color.parseColor("#B85A42");    // Muse badge/avatar
    private static int CORAL_SOFT = Color.parseColor("#F6E3DC");
    private static int TEAL = Color.parseColor("#0F766E");     // Hark badge/avatar
    private static int TEAL_SOFT = Color.parseColor("#D9ECE9");
    private static int CUSTOM_SOFT = Color.parseColor("#DBEAFE");
    private static int DANGER = Color.parseColor("#D92D20"); // 4.83:1 on white (was #E5484D 3.91)
    private static int TAB_BG = Color.parseColor("#F7F7F7");    // WeChat BG-1 tab/input bar
    private static int SEARCH_BG = Color.parseColor("#FFFFFF"); // search box on canvas
    private static int BADGE_RED = Color.parseColor("#FA5151"); // WeChat unread red (1.8.9 benchmark)
    private static int BADGE_MUTED = Color.parseColor("#B2B2B2"); // WeChat muted （免打扰） gray
    private static int WARN_BG = Color.parseColor("#FDF0E2");
    private static int WARN_INK = Color.parseColor("#9A5B13");
    private static final String APP_VERSION = "1.9.6";

    static final class Account {
        String id;
        String name;
        String platform; // muse | hark | custom (missing in old data => muse)
        String syncedName; // display name auto-fetched after login (local only)
        String avatarFile; // cached avatar image filename (local only)
        // Confidence/source of the cached avatar/name (ProfileIdentity).
        // 0 = legacy cache from before confidence tracking; treated as
        // LEGACY_CONFIDENCE so weak candidates cannot clobber it, while
        // a strong identity signal can still repair a corrupted cache.
        int avatarConfidence;
        int nameConfidence;
        String avatarSource = "";
        String nameSource = "";
        String url;      // custom-site home URL; empty for muse/hark
        boolean pinned;  // 置顶好友 (missing in old data => false)
        long lastUsed;   // epoch millis, 0 = never opened (old data => 0)
        // 1.8.0 fields (all optional in old data)
        String tags = "";       // comma-separated 标签/分组
        String note = "";       // 每账号备注
        boolean desktopUa;      // 桌面模式 UA
        int zoomPercent = 100;  // 页面缩放 (persisted)
        long reminderAt;        // 提醒时间 epoch millis, 0 = none
        int openCount;          // 打开次数（排序用）
        // 1.8.7: identity-once + custom override + quota + unread
        String customName = "";        // user override, never auto-overwritten
        String customAvatarFile = "";  // user override avatar file
        boolean identityFetched;       // auto name/avatar fetched once after 1st login
        String quotaText = "";         // in-page quota signal, "" = unknown (never fabricated)
        String quotaResetText = "";
        long quotaCheckedAt;
        // 1.9.0 quota diagnostics: why the last probe did/didn't find
        // a label (QuotaProbe reason/source codes) + probe counts.
        String quotaReason = "";
        String quotaSource = "";
        String quotaDetail = "";
        int unread;                    // new-reply count while not viewing this account
        // 1.8.7 login-state sync: per-account opt-in (flag syncs with the
        // account) + local last-synced time. Cookies themselves are never
        // stored in account config, only in the encrypted sync file.
        boolean syncLoginState;
        long sessionLastSyncedAt;
        Account(String id, String name) { this(id, name, "muse", ""); }
        Account(String id, String name, String platform, String url) {
            this.id = id;
            this.name = name;
            this.platform = platform == null || platform.isEmpty() ? "muse" : platform;
            this.url = url == null ? "" : url;
        }
        String platformLabel() {
            for (int i = 0; i < PLATFORM_IDS.length; i++) {
                if (PLATFORM_IDS[i].equals(platform)) return PLATFORM_LABELS[i];
            }
            return "Muse";
        }
        String homeUrl() {
            if ("custom".equals(platform) && !url.isEmpty()) return url;
            return PLATFORM_URLS[platformIndex(platform)];
        }
        String cookieDomain() {
            try {
                String host = Uri.parse(homeUrl()).getHost();
                if (host == null) return "";
                return host.startsWith("www.") ? "." + host.substring(4) : "." + host;
            } catch (Exception e) { return ""; }
        }
    }

    private final List<Account> accounts = new ArrayList<>();
    private String activeId;
    private boolean multiProfile;

    // LRU of live WebViews (access-ordered); evicted views are destroyed,
    // their profile data (cookies) persists in the WebView profile store.
    private final LinkedHashMap<String, WebView> liveViews =
            new LinkedHashMap<>(16, 0.75f, true);

    private FrameLayout stage;
    private View mainRoot;
    private View webRoot;
    // Edge-to-edge insets (setupEdgeToEdge / applyRootInsets): the tab
    // bar and the chat bottom bar absorb the navigation-bar inset into
    // their own background; the root absorbs status/cutout/IME. Latest
    // values are kept so IME animation frames can recompute the split.
    private View tabBarWrap;
    private View webBottomBar;
    private View rootView;
    private int navInsetBottom;
    private int imeInsetBottom;
    // IME deferring (1.9.3): during a keyboard animation the final
    // insets arrive BEFORE onProgress frames replay from the start
    // state; applying both made the bottom bar jump to full keyboard
    // height, snap back, then follow (tap jitter). While animating,
    // the listener only stores the final insets; onProgress applies
    // the animated IME value without touching nav (animation frames
    // report systemBars.bottom=0 while the IME covers the nav bar,
    // which permanently zeroed nav clearance after closing).
    private boolean imeAnimating;
    private WindowInsets deferredInsets;
    private final View[] tabPages = new View[4];
    private FrameLayout tabContent;       // 消息 / 通讯录 / 发现 / 我
    private final ImageView[] tabIcons = new ImageView[4];
    private final TextView[] tabLabels = new TextView[4];
    private android.widget.ProgressBar webProgress;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Map<String, Bitmap> avatarCache = new HashMap<>();
    private final Map<String, String> avatarCacheFile = new HashMap<>();
    private final Set<String> profileSyncing = new HashSet<>();
    private final Map<String, String> lastSyncResult = new HashMap<>();
    // Login-gated avatar sync (LoginState): fetch only in LOGGED_IN_SYNCING.
    private final Map<String, LoginState.State> profileSyncStates = new HashMap<>();
    private final Map<String, Integer> profileSyncAttempts = new HashMap<>();
    private final Map<String, Long> lastNotLoggedInAt = new HashMap<>();
    private final Map<String, Long> lastProfileCheckAt = new HashMap<>();
    private final Map<String, Runnable> profileCheckTasks = new HashMap<>();
    private final Set<String> profileCheckInFlight = new HashSet<>();
    private ValueCallback<Uri[]> filePathCallback;
    private Uri pendingCameraUri;
    private File pendingCameraFile;
    private String pendingAcceptOverride; // image/* | */* | camera, set by chat + panel
    private String pendingAcceptAccountId;
    private final Map<String, Long> lastProfileSyncAt = new HashMap<>();
    private final Map<String, View> contactGroupHeaders = new HashMap<>();
    private ScrollView contactsScroll;
    private ScrollView messageScroll;
    private ScrollView discoverScroll;
    private ScrollView meScroll;
    private LinearLayout contactsRail;
    private LinearLayout messageList;
    private LinearLayout contactsList;
    private TextView webTitle;
    private TextView webBadge;
    private FrameLayout webAvatarHolder;
    private UpdateManager updateManager;
    private String platformFilter = "all";
    private String searchQuery = "";
    private int currentTab = 0;
    private boolean inWebView;
    private final Set<String> collapsedGroups = new HashSet<>();
    // 1.8.0 state
    private String tagFilter = "";
    private TextView tabBadge;            // 消息 tab unread count badge
    private boolean appForeground = true;
    private final Map<String, Long> lastReplyNotifyAt = new HashMap<>();
    private final Map<String, Long> lastQuotaCheckAt = new HashMap<>();
    private final Map<String, Integer> quotaAttempts = new HashMap<>();
    private final Map<String, Runnable> quotaRetryTasks = new HashMap<>();
    // Native (Cookie-direct HTTP) quota: in-flight guard + last native
    // diagnostics detail to merge into the page-probe fallback result.
    private final java.util.Set<String> nativeQuotaInFlight =
            new java.util.HashSet<>();
    private final Map<String, String> quotaNativeDetail = new HashMap<>();
    // Google block dialog cooldown per account (page reloads / SPA
    // history updates must not stack the same dialog).
    private final Map<String, Long> lastGoogleBlockAt = new HashMap<>();
    private final Map<String, Long> lastGoogleBlockProbeAt = new HashMap<>();
    private int liveCapOverride;          // group chat temporarily keeps more views live
    private String pendingCustomAvatarId;
    private static final int REQ_CUSTOM_AVATAR = 73;
    private boolean applyingSync;
    private String shortcutSignature = "";
    // Open window.open popups (OAuth / verification), shown as overlays
    // on the stage so the user can actually interact with them.
    private final List<View> popupOverlays = new ArrayList<>();

    private boolean safeMode;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Crash guard first: log uncaught exceptions, and if the last
        // launch died during startup, run this one in safe mode
        // (no session restore / keepalive / auto-sync) instead of
        // crash-looping on open. See CrashGuard.
        CrashGuard.install(this, APP_VERSION);
        safeMode = CrashGuard.beginStartup(this);
        try {
            onCreateInternal(savedInstanceState);
        } catch (Throwable t) {
            CrashGuard.record(this, "onCreate", t);
            showSafeModeUi(t);
            return;
        }
        // Clear the startup marker only after the restore window
        // (delayed WebView restore / auto-sync first tick) has passed.
        // 1.9.6: shorter marker window (a swipe-kill inside 6s used
        // to count as a failed startup) and NO auto safe-mode dialog
        // on open — safe mode (repeated failures only, CrashGuard)
        // runs silently; the log stays copyable from settings.
        uiHandler.postDelayed(() -> CrashGuard.markStartupComplete(this),
                2_000);
    }

    /** Guard one non-essential startup step: log, never crash open. */
    private void guardStartup(String where, Runnable step) {
        try {
            step.run();
        } catch (Throwable t) {
            CrashGuard.record(this, where, t);
        }
    }

    // Type-safe pref reads for the startup path: a wrong-typed stored
    // value (old version / sync corruption) must not crash on open
    // with ClassCastException.
    private Object prefRaw(String key) {
        try {
            return prefs == null ? null : prefs.getAll().get(key);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private int prefInt(String key, int fallback) {
        Object v = prefRaw(key);
        return v instanceof Number ? ((Number) v).intValue() : fallback;
    }

    private float prefFloat(String key, float fallback) {
        Object v = prefRaw(key);
        return v instanceof Number ? ((Number) v).floatValue() : fallback;
    }

    private boolean prefBool(String key, boolean fallback) {
        Object v = prefRaw(key);
        return v instanceof Boolean ? (Boolean) v : fallback;
    }

    private String prefString(String key, String fallback) {
        Object v = prefRaw(key);
        return v instanceof String ? (String) v : fallback;
    }

    private long prefLong(String key, long fallback) {
        Object v = prefRaw(key);
        return v instanceof Number ? ((Number) v).longValue() : fallback;
    }

    /** Minimal fallback UI when onCreate itself failed. */
    private void showSafeModeUi(Throwable t) {
        try {
            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            col.setPadding(dp(24), dp(48), dp(24), dp(24));
            col.setBackgroundColor(Color.WHITE);
            TextView title = new TextView(this);
            title.setText("AI Pro 启动遇到问题（安全模式）");
            title.setTextSize(18);
            title.setTextColor(Color.BLACK);
            col.addView(title);
            TextView body = new TextView(this);
            body.setText("上次启动异常已记录。可先清除启动恢复状态重试，"
                    + "账号与登录数据不会被删除。\n\n"
                    + CrashGuard.readLogTail(this, 1500));
            body.setTextSize(12);
            body.setTextColor(Color.DKGRAY);
            body.setPadding(0, dp(12), 0, dp(12));
            ScrollView scroll = new ScrollView(this);
            scroll.addView(body);
            col.addView(scroll, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            Button retry = new Button(this);
            retry.setText("清除启动状态并重试");
            retry.setOnClickListener(v -> {
                try {
                    getSharedPreferences("mh_settings", MODE_PRIVATE)
                            .edit().remove("liveSession").commit();
                } catch (Throwable ignored) { }
                CrashGuard.clearFlags(this);
                recreate();
            });
            col.addView(retry);
            Button copy = new Button(this);
            copy.setText("复制崩溃日志");
            copy.setOnClickListener(v -> copyText("crash-log",
                    CrashGuard.readLogTail(this, 16000)));
            col.addView(copy);
            setContentView(col);
        } catch (Throwable ignored) {
            // Last resort: nothing safe left to render.
        }
    }


    private void onCreateInternal(Bundle savedInstanceState) {
        prefs = getSharedPreferences("mh_settings", MODE_PRIVATE);
        // Pruned features: drop their dead pref keys (incl. stored clipboard
        // history) so upgrades don't carry orphaned data. Old account JSON
        // fields (favorite/frameColor/incognito) are simply ignored on load.
        prefs.edit().remove("shakeSwitch").remove("keepScreenOn")
                .remove("feedbackMode").remove("clipAuto").remove("clipHistory18")
                .remove("notifCenter18").remove("recentFiles18")
                .remove("favSnippets18").remove("discoverTheater")
                .remove("discoverSkills").remove("lang").apply();
        maxLiveWebViews = Math.max(1, Math.min(3,
                prefInt("keepaliveCap", 2)));
        fontScale = prefFloat("fontScale", 1f);
        if (!Float.isFinite(fontScale) || fontScale < 0.85f
                || fontScale > 1.28f) {
            fontScale = 1f;
        }
        initColors();
        guardStartup("edge-to-edge", this::setupEdgeToEdge);
        try {
            multiProfile = WebViewFeature.isFeatureSupported(
                    WebViewFeature.MULTI_PROFILE);
        } catch (Throwable t) {
            // Missing/broken WebView provider must not crash on open.
            multiProfile = false;
            CrashGuard.record(this, "webview-feature", t);
        }
        loadAccounts();
        if (accounts.isEmpty()) {
            accounts.add(new Account(UUID.randomUUID().toString(), "Muse 1"));
            accounts.add(new Account(UUID.randomUUID().toString(), "Muse 2"));
            saveAccounts();
        }
        if (activeId == null || findAccount(activeId) == null) {
            activeId = accounts.get(0).id;
        }
        updateManager = new UpdateManager(this);
        pruneCacheAsync(); // update APKs / stale camera+screenshots / oversized web cache
        buildUi();
        // Recreate (theme/font change, system night toggle, process
        // death) must land back where the user was, not on 消息.
        int restoredTab = 0;
        boolean restoredInWeb = false;
        if (savedInstanceState != null) {
            restoredTab = Math.max(0, Math.min(3,
                    savedInstanceState.getInt("tab", 0)));
            restoredInWeb = savedInstanceState.getBoolean("inWeb", false);
            String savedActive = savedInstanceState.getString("activeId");
            if (savedActive != null && findAccount(savedActive) != null) {
                activeId = savedActive;
            }
            platformFilter = savedInstanceState.getString(
                    "platformFilter", "all");
            tagFilter = savedInstanceState.getString("tagFilter", "");
            String savedSearch = savedInstanceState.getString(
                    "searchQuery", "");
            if (searchInput != null && !savedSearch.isEmpty()) {
                searchInput.setText(savedSearch);
            }
        }
        showTab(restoredTab);
        if (!safeMode && restoredInWeb && findAccount(activeId) != null) {
            guardStartup("restore-web", () -> showAccount(activeId));
        }
        if (!safeMode) {
            guardStartup("deep-link", () -> handleDeepLink(getIntent()));
        }
        // Background keepalive: heartbeat re-asserts WebView timers;
        // restore previously-open accounts (process kill / boot tap /
        // task swipe) so detection resumes without manual reopening.
        heartbeatRunnable = this::keepAliveHeartbeat;
        KeepAliveService.heartbeatCallback = heartbeatRunnable;
        if (!safeMode) {
            guardStartup("restore-session", this::restoreLiveSession);
            guardStartup("keepalive", this::applyKeepAlive);
            guardStartup("onboarding", this::maybeShowOnboarding);
            guardStartup("backup-remind", this::maybeRemindBackup);
        }
        guardStartup("shortcuts", this::updateDynamicShortcuts);
        // NAS auto-sync (opt-in pref): first run shortly after start,
        // then every 5 min while the process lives (changes sooner).
        if (!safeMode) uiHandler.postDelayed(autoSyncTick, 5_000);
        // Identity is fetched ONCE after first login (identityFetched);
        // no periodic profile polling. Manual refresh stays available.
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        != PackageManager.PERMISSION_GRANTED
                && !safeMode && !prefBool("notifPermAsked", false)) {
            prefs.edit().putBoolean("notifPermAsked", true).apply();
            requestPermissions(
                    new String[]{"android.permission.POST_NOTIFICATIONS"}, 89);
        }
    }

    /** WeChat-pattern surfaces, MH blue scheme; theme pref overrides system. */
    private void initColors() {
        String theme = prefs == null ? "system" : prefString("theme", "system");
        int night = getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        // Legacy "timed" value falls through to system behaviour.
        boolean dark = "dark".equals(theme)
                || (!"light".equals(theme) && night == Configuration.UI_MODE_NIGHT_YES);
        isDark = dark;
        if (!dark) {
            CANVAS = Color.parseColor("#EDEDED"); PAGE = Color.parseColor("#FFFFFF");
            INK = Color.parseColor("#1A1A1A"); SECONDARY = Color.parseColor("#595959");
            TERTIARY = Color.parseColor("#767676"); ACCENT = Color.parseColor("#1677FF");
            TAB_ACTIVE = Color.parseColor("#1677FF"); HAIRLINE = Color.parseColor("#E6E6E6");
            CHIP = Color.parseColor("#F7F7F7"); PINNED_BG = Color.parseColor("#F7F7F7");
            CORAL = Color.parseColor("#B85A42"); CORAL_SOFT = Color.parseColor("#F6E3DC");
            TEAL = Color.parseColor("#0F766E"); TEAL_SOFT = Color.parseColor("#D9ECE9");
            CUSTOM_SOFT = Color.parseColor("#DBEAFE"); DANGER = Color.parseColor("#D92D20");
            TAB_BG = Color.parseColor("#F7F7F7"); SEARCH_BG = Color.parseColor("#FFFFFF");
            BADGE_RED = Color.parseColor("#FA5151"); // WeChat unread red, both themes
            WARN_BG = Color.parseColor("#FDF0E2"); WARN_INK = Color.parseColor("#9A5B13");
            PRIMARY = Color.parseColor("#0F66E0");
            ACCENT_TEXT = Color.parseColor("#0F66E0");
            return;
        }
        CANVAS = Color.parseColor("#111111");
        PAGE = Color.parseColor("#191919");
        INK = Color.parseColor("#EDEDED");
        SECONDARY = Color.parseColor("#A6A6A6");
        TERTIARY = Color.parseColor("#8A8A8A");
        ACCENT = Color.parseColor("#5EA8FF");
        TAB_ACTIVE = Color.parseColor("#5EA8FF");
        HAIRLINE = Color.parseColor("#262626"); // white 5% on #191919
        CHIP = Color.parseColor("#2C2C2C");
        PINNED_BG = Color.parseColor("#232323"); // pinned lighter than cell (dark)
        CORAL = Color.parseColor("#F0A184");
        CORAL_SOFT = Color.parseColor("#4A2C20");
        TEAL = Color.parseColor("#5EC8BC");
        TEAL_SOFT = Color.parseColor("#1E3A36");
        CUSTOM_SOFT = Color.parseColor("#17345C");
        DANGER = Color.parseColor("#FA5151");
        TAB_BG = Color.parseColor("#1E1E1E"); SEARCH_BG = Color.parseColor("#2C2C2C");
        BADGE_RED = Color.parseColor("#FA5151"); // WeChat unread red, both themes
        WARN_BG = Color.parseColor("#33270F");
        WARN_INK = Color.parseColor("#E0A526");
        PRIMARY = Color.parseColor("#0F66E0"); // white text stays AA on dark too
        ACCENT_TEXT = Color.parseColor("#5EA8FF");
    }

    private boolean isPlaceholderName(Account a) {
        for (String l : PLATFORM_LABELS) {
            if (a.name.matches("^" + java.util.regex.Pattern.quote(l) + "\\s*\\d+$")) return true;
        }
        return a.name.matches("^(自定义|自定义站点)\\s*\\d+$");
    }

    private static String emptyToNull(String s) {
        return s == null || s.trim().isEmpty() ? null : s;
    }

    private static boolean hasAvatar(Account a) {
        return a.avatarFile != null && !a.avatarFile.isEmpty();
    }

    private static boolean hasSyncedName(Account a) {
        return a.syncedName != null && !a.syncedName.isEmpty();
    }

    /** Friend display name: user remark wins, else synced Muse/Hark name. */
    private String displayName(Account a) {
        if (a.customName != null && !a.customName.trim().isEmpty())
            return a.customName.trim();
        if (!isPlaceholderName(a)) return a.name;
        return a.syncedName != null && !a.syncedName.isEmpty() ? a.syncedName : a.name;
    }

    // ------------------------------------------------------------- UI build

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable rounded(int fill, int stroke, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (stroke != 0) d.setStroke(dp(1), stroke);
        return d;
    }

    private TextView label(String text, float sizeSp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(sizeSp * fontScale);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); // WeChat 500, never 700
        t.setFontFeatureSettings("tnum"); // tabular digits: times/counts don't jitter
        t.setIncludeFontPadding(false); // same optical box in rows/badges/buttons
        t.setLetterSpacing(0f);
        return t;
    }

    /** WeChat unread badge: #FA5151 pill (gray when muted), white centred
     *  count capped at 99+, 16dp tall / 10sp. Text size ignores fontScale
     *  so a large-font setting cannot burst the fixed-height pill, and
     *  single-line + no font padding keep the digit optically centred.
     *  Callers position it straddling the avatar/tab-icon top-right
     *  corner and must disable clipping on the holder (see friendRow). */
    private TextView unreadBadge(int count, boolean muted) {
        TextView badge = label(count > 99 ? "99+" : String.valueOf(count),
                10, Color.WHITE, true);
        badge.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 10);
        badge.setGravity(Gravity.CENTER);
        badge.setSingleLine(true);
        badge.setBackground(rounded(muted ? BADGE_MUTED : BADGE_RED, 0, 999));
        badge.setPadding(dp(5), 0, dp(5), 0);
        badge.setMinWidth(dp(16));
        badge.setMinHeight(dp(16));
        return badge;
    }

    /** AlertDialog themed to the APP theme pref, not the system theme:
     *  forcing 深色 on a light system previously left dialogs light (and
     *  vice versa), breaking every form/choice surface. */
    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(new android.view.ContextThemeWrapper(
                this, isDark ? R.style.DialogDark : R.style.DialogLight));
    }

    /** Shared form field: filled 8dp-radius box, AA hint, fontScale-aware.
     *  Raw EditTexts previously used the system underline + fixed 16sp. */
    private EditText formInput(String hint, boolean multiline) {
        EditText input = new EditText(this);
        input.setHint(hint);
        input.setHintTextColor(SECONDARY); // TERTIARY on CHIP was <4.5:1
        input.setTextColor(INK);
        input.setTextSize(16 * fontScale);
        input.setIncludeFontPadding(false);
        input.setLetterSpacing(0f);
        input.setHighlightColor(CUSTOM_SOFT);
        // Focus ring in accent blue: a plain filled box gave no focus cue.
        android.graphics.drawable.StateListDrawable bg =
                new android.graphics.drawable.StateListDrawable();
        bg.addState(new int[]{android.R.attr.state_focused}, rounded(CHIP, ACCENT, 8));
        bg.addState(new int[]{}, rounded(CHIP, 0, 8));
        input.setBackground(bg);
        input.setPadding(dp(12), dp(12), dp(12), dp(12));
        // Same min height for every single-line field, growing with
        // fontScale so large-font text is never clipped by a fixed box
        // (callers must use WRAP_CONTENT, not a hard dp(52) height).
        input.setMinHeight(Math.round(dp(52) * Math.max(1f, fontScale)));
        if (multiline) {
            input.setMinLines(4);
            input.setGravity(Gravity.TOP);
            input.setLineSpacing(0, 1.3f);
        } else {
            input.setSingleLine(true);
            input.setMaxLines(1);
            // Long hints ellipsize on one line instead of wrapping /
            // scrolling, which shifted the text baseline between fields.
            input.setEllipsize(android.text.TextUtils.TruncateAt.END);
            input.setGravity(Gravity.CENTER_VERTICAL);
        }
        return input;
    }

    /** Wrap a form field with dialog content margins (24dp sides). */
    private View dialogForm(View field) {
        LinearLayout holder = new LinearLayout(this);
        holder.setOrientation(LinearLayout.VERTICAL);
        holder.setPadding(dp(24), dp(8), dp(24), dp(8));
        holder.addView(field, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return holder;
    }

    /** Form field label: one size/rhythm for NAS 设置 / 模板变量 etc.
     *  Fixed height + single line: a long label （备注名 vs 独立代理-style
     *  pairs, NAS 服务地址 / 令牌， template variable names) used to wrap
     *  to two lines while its neighbour stayed on one, so the inputs
     *  below started at different heights and their baselines drifted.
     *  Now every label occupies the same box and ellipsizes instead. */
    private TextView formLabel(String text) {
        TextView t = label(text, 13, SECONDARY, false);
        t.setSingleLine(true);
        t.setMaxLines(1);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        t.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        t.setPadding(0, 0, 0, 0);
        // 34dp box ~= old 12 top + 13sp line + 6 bottom rhythm, scaled
        // with fontScale so the text still fits at large font settings.
        t.setHeight(Math.round(dp(34) * Math.max(1f, fontScale)));
        return t;
    }

    /** Label-over-input field unit: the only way multi-field dialogs
     *  （添加/编辑朋友、NAS 设置、模板变量） stack inputs, so label height
     *  and input baseline are identical for every field in the form. */
    private LinearLayout labeledField(String labelText, View input) {
        LinearLayout field = new LinearLayout(this);
        field.setOrientation(LinearLayout.VERTICAL);
        field.addView(formLabel(labelText), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        field.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return field;
    }

    /** 0.5dp hairline at the shared weight (tab bar used a full 1dp). */
    private View hairlineView() {
        View d = new View(this);
        d.setBackgroundColor(HAIRLINE);
        d.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2)));
        return d;
    }

    /** Pressed/focused background: base surface mixed 8% toward ink (works
     *  light+dark since INK flips), accent ring for D-pad/keyboard focus.
     *  Rows previously had no pressed feedback at all (MD3 state layer). */
    private android.graphics.drawable.StateListDrawable pressedBg(int base, int radiusDp) {
        int pressed = Color.rgb(
                (int) (Color.red(base) * 0.92 + Color.red(INK) * 0.08),
                (int) (Color.green(base) * 0.92 + Color.green(INK) * 0.08),
                (int) (Color.blue(base) * 0.92 + Color.blue(INK) * 0.08));
        android.graphics.drawable.StateListDrawable s =
                new android.graphics.drawable.StateListDrawable();
        int disabled = Color.rgb(
                (int) (Color.red(base) * 0.55 + Color.red(CANVAS) * 0.45),
                (int) (Color.green(base) * 0.55 + Color.green(CANVAS) * 0.45),
                (int) (Color.blue(base) * 0.55 + Color.blue(CANVAS) * 0.45));
        s.addState(new int[]{-android.R.attr.state_enabled}, rounded(disabled, 0, radiusDp));
        s.addState(new int[]{android.R.attr.state_pressed}, rounded(pressed, 0, radiusDp));
        s.addState(new int[]{android.R.attr.state_focused}, rounded(base, ACCENT, radiusDp));
        s.addState(new int[]{}, rounded(base, 0, radiusDp));
        return s;
    }

    /** Darken toward black so white glyphs/initials on brand colors pass
     *  contrast (worst platform color was 2.66:1 undarkened). */
    private int darken(int color, float mix) {
        return Color.rgb((int) (Color.red(color) * (1 - mix)),
                (int) (Color.green(color) * (1 - mix)),
                (int) (Color.blue(color) * (1 - mix)));
    }

    /** Empty-state dialog with a real next step (was toast-only dead end). */
    private void emptyDialog(String title, String message,
                             String actionLabel, Runnable action) {
        AlertDialog.Builder b = dialog().setTitle(title).setMessage(message)
                .setNegativeButton("关闭", null);
        if (actionLabel != null && action != null) {
            b.setPositiveButton(actionLabel, (d, w) -> action.run());
        }
        b.show();
    }

    private Button chipButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(14 * fontScale);
        b.setTextColor(INK);
        b.setAllCaps(false);
        b.setSingleLine(true);
        b.setEllipsize(android.text.TextUtils.TruncateAt.END);
        b.setMinWidth(dp(48));
        b.setMinHeight(dp(48));
        b.setIncludeFontPadding(false);
        b.setLetterSpacing(0f);
        b.setElevation(0f);
        b.setStateListAnimator(null); // no Material lift over the flat chip
        b.setBackground(pressedBg(CHIP, 8));
        b.setPadding(dp(16), 0, dp(16), 0);
        b.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        return b;
    }

    /** 48dp vector icon button, 24dp glyph (glyph chars ‹/··· rendered at
     *  inconsistent optical sizes next to the vector icon set). */
    private ImageView iconButton(int resId, String desc) {
        ImageView iv = iconView(resId, 48, INK);
        iv.setPadding(dp(12), dp(12), dp(12), dp(12));
        iv.setContentDescription(desc);
        iv.setBackground(pressedBg(CANVAS, 12));
        return iv;
    }

    /** WeChat-style top bar: left title, right actions only (search / +). */
    /** Proper line-icon view (vector drawable), tinted. Replaces single-char tiles. */
    private ImageView iconView(int resId, int sizeDp, int tint) {
        ImageView iv = new ImageView(this);
        iv.setImageResource(resId);
        iv.setColorFilter(tint);
        iv.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        iv.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        return iv;
    }

    /** Colored rounded-square tile with a white line icon (WeChat entry style). */
    private FrameLayout iconTile(int resId, int color, int tileDp) {
        FrameLayout tile = new FrameLayout(this);
        tile.setBackground(rounded(color, 0, 8));
        ImageView iv = new ImageView(this);
        iv.setImageResource(resId);
        iv.setColorFilter(Color.WHITE);
        int pad = dp(Math.max(6, tileDp / 5));
        iv.setPadding(pad, pad, pad, pad);
        tile.addView(iv, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        tile.setLayoutParams(new LinearLayout.LayoutParams(dp(tileDp), dp(tileDp)));
        return tile;
    }

    private LinearLayout topBar(String title, boolean withSearch, boolean withPlus) {
        FrameLayout bar = new FrameLayout(this);
        bar.setBackgroundColor(CANVAS);
        bar.setMinimumHeight(dp(56));
        TextView t = label(title, 17, INK, true);
        t.setContentDescription(title);
        t.setPadding(dp(16), 0, dp(16), 0); // >=48dp touch target (was text-only)
        t.setMinHeight(dp(48));
        t.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.gravity = Gravity.CENTER;
        bar.addView(t, tlp);
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.HORIZONTAL);
        right.setGravity(Gravity.CENTER_VERTICAL);
        right.setPadding(0, 0, dp(4), 0);
        if (withSearch) {
            ImageView search = iconView(R.drawable.ic_search, 48, INK);
            search.setContentDescription("搜索朋友");
            search.setPadding(dp(12), dp(12), dp(12), dp(12));
            search.setBackground(pressedBg(CANVAS, 12));
            search.setOnClickListener(v -> {
                showTab(0);
                EditText input = findSearchInput();
                if (input != null) {
                    input.requestFocus();
                    // requestFocus alone never raised the keyboard: dead tap.
                    android.view.inputmethod.InputMethodManager imm =
                            (android.view.inputmethod.InputMethodManager)
                                    getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) imm.showSoftInput(input,
                            android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
                }
            });
            right.addView(search);
        }
        if (withPlus) {
            ImageView plus = iconView(R.drawable.ic_plus_circle, 48, INK);
            plus.setContentDescription("添加朋友"); // opens add menu, not generic more
            plus.setPadding(dp(12), dp(12), dp(12), dp(12));
            plus.setBackground(pressedBg(CANVAS, 12));
            plus.setOnClickListener(v -> showPlusMenu(plus));
            right.addView(plus);
        }
        FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rlp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
        bar.addView(right, rlp);
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.addView(bar);
        wrap.addView(hairlineView()); // canvas bar vs search/list below
        return wrap;
    }

    /** WeChat ⊕ dropdown: dark gray rounded menu with triangle pointer. */
    private void showPlusMenu(View anchor) {
        LinearLayout menu = new LinearLayout(this);
        menu.setOrientation(LinearLayout.VERTICAL);
        menu.setBackground(rounded(Color.parseColor("#3A3A3A"), 0, 8));
        menu.setPadding(0, dp(4), 0, dp(4));
        String[] labels = {"添加账号", "发起群聊"};
        int[] menuIcons = {R.drawable.ic_person_add, R.drawable.ic_group};
        Runnable[] actions = {
                () -> addFriendMenu(),
                () -> groupChat(),
        };
        // Triangle pointer aimed at the ⊕ (WeChat signature detail).
        View triangle = new View(this);
        triangle.setBackground(new android.graphics.drawable.Drawable() {
            private final android.graphics.Paint paint = new android.graphics.Paint(
                    android.graphics.Paint.ANTI_ALIAS_FLAG);
            @Override public void draw(android.graphics.Canvas canvas) {
                paint.setColor(Color.parseColor("#3A3A3A"));
                android.graphics.Path path = new android.graphics.Path();
                path.moveTo(0, getBounds().height());
                path.lineTo(getBounds().width() / 2f, 0);
                path.lineTo(getBounds().width(), getBounds().height());
                path.close();
                canvas.drawPath(path, paint);
            }
            @Override public void setAlpha(int a) { }
            @Override public void setColorFilter(android.graphics.ColorFilter cf) { }
            @Override public int getOpacity() {
                return android.graphics.PixelFormat.TRANSLUCENT;
            }
        });
        LinearLayout triangleRow = new LinearLayout(this);
        triangleRow.setGravity(Gravity.END);
        triangleRow.setPadding(0, 0, dp(22), 0);
        triangleRow.addView(triangle, new LinearLayout.LayoutParams(dp(14), dp(7)));
        LinearLayout popupRoot = new LinearLayout(this);
        popupRoot.setOrientation(LinearLayout.VERTICAL);
        popupRoot.addView(triangleRow);
        popupRoot.addView(menu);
        PopupWindow popup = new PopupWindow(popupRoot, dp(196),
                ViewGroup.LayoutParams.WRAP_CONTENT, true);
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setMinimumHeight(dp(56));
            row.setPadding(dp(16), 0, dp(16), 0);
            row.setBackground(pressedBg(Color.parseColor("#3A3A3A"), 0));
            row.addView(iconView(menuIcons[i], 24, Color.WHITE),
                    new LinearLayout.LayoutParams(dp(28), dp(28)));
            TextView text = label(labels[i], 16, Color.WHITE, false);
            text.setPadding(dp(12), 0, 0, 0);
            row.addView(text);
            row.setContentDescription(labels[i]);
            row.setOnClickListener(v -> { popup.dismiss(); actions[idx].run(); });
            menu.addView(row);
            if (i < labels.length - 1) {
                View d = new View(this);
                d.setBackgroundColor(Color.parseColor("#4A4A4A"));
                LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
                dlp.setMargins(dp(56), 0, 0, 0);
                d.setLayoutParams(dlp);
                menu.addView(d);
            }
        }
        popup.setElevation(dp(8));
        popup.setAnimationStyle(android.R.style.Animation_Dialog); // 150-200ms fade, no fly-in
        popup.showAsDropDown(anchor, -dp(150), -dp(4));
    }

    private EditText searchInput;

    private EditText findSearchInput() { return searchInput; }

    private View searchRow() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.HORIZONTAL);
        wrap.setGravity(Gravity.CENTER_VERTICAL);
        wrap.setBackground(rounded(SEARCH_BG, 0, 6));
        wrap.setPadding(dp(12), 0, dp(12), 0);
        wrap.addView(iconView(R.drawable.ic_search, 20, TERTIARY));
        searchInput = new EditText(this);
        searchInput.setHint("搜索朋友 / 标签 / 备注");
        searchInput.setHintTextColor(SECONDARY);
        searchInput.setTextSize(15 * fontScale);
        searchInput.setTextColor(INK);
        searchInput.setSingleLine(true);
        searchInput.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH);
        searchInput.setOnEditorActionListener((v, actionId, event) -> {
            android.view.inputmethod.InputMethodManager imm =
                    (android.view.inputmethod.InputMethodManager)
                            getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(v.getWindowToken(), 0);
            return true;
        });
        searchInput.setBackgroundColor(Color.TRANSPARENT);
        searchInput.setPadding(dp(8), 0, dp(4), 0);
        searchInput.setIncludeFontPadding(false);
        searchInput.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
            public void onTextChanged(CharSequence c, int a, int b, int d) {
                searchQuery = c.toString().trim().toLowerCase(Locale.ROOT);
                refreshMessageList();
            }
            public void afterTextChanged(Editable e) { }
        });
        wrap.addView(searchInput, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        TextView clear = label("取消", 15, ACCENT_TEXT, false);
        clear.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        clear.setContentDescription("取消搜索");
        clear.setVisibility(View.GONE);
        clear.setMinWidth(dp(52)); // touch target; text flush to 16dp page edge
        clear.setPadding(dp(8), 0, 0, 0);
        clear.setBackground(pressedBg(CANVAS, 8));
        clear.setOnClickListener(v -> {
            searchInput.setText("");
            searchInput.clearFocus();
            android.view.inputmethod.InputMethodManager imm =
                    (android.view.inputmethod.InputMethodManager)
                            getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                imm.hideSoftInputFromWindow(searchInput.getWindowToken(), 0);
            }
        });
        searchInput.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
            public void onTextChanged(CharSequence c, int a, int b, int d) {
                clear.setVisibility(c.length() > 0 ? View.VISIBLE : View.GONE);
            }
            public void afterTextChanged(Editable e) { }
        });
        LinearLayout outer = new LinearLayout(this);
        outer.setOrientation(LinearLayout.HORIZONTAL);
        outer.setGravity(Gravity.CENTER_VERTICAL);
        outer.setPadding(dp(16), dp(8), dp(16), dp(8)); // 16dp page margin
        outer.addView(wrap, new LinearLayout.LayoutParams(
                0, dp(48), 1f)); // full touch height
        outer.addView(clear, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        return outer;
    }

    /**
     * Edge-to-edge, handled explicitly instead of relying on the decor
     * to inset content. Root cause of the clipped chat bottom: there
     * was NO insets handling at all, so on devices that draw the app
     * behind the system bars (Android 15+ edge-to-edge enforcement,
     * several OEM skins / gesture-nav modes regardless of targetSdk)
     * the tab bar, the WebView composer and the chat "+" bar slid
     * under the navigation bar and were cut off. Now, on API 30+:
     * decorFitsSystemWindows=false, transparent bars (the app surfaces
     * show through: CANVAS behind the status bar, TAB_BG behind the
     * nav bar), light/dark bar icons follow the APP theme pref (the
     * theme XML only knows the system theme), and applyRootInsets()
     * pads content exactly once. Pre-30 the decor still insets content
     * and adjustResize shrinks the window for the keyboard, so only
     * the bar colours/icons are aligned to the app theme there --
     * padding again would double-inset.
     */
    private void setupEdgeToEdge() {
        // 1.9.6: cosmetic window setup must NEVER crash onCreate.
        // The reported safe-mode screen traced to line 1110
        // (window.getInsetsController()) on the user's OEM build;
        // each API block is now isolated so one bad call degrades
        // to default bars instead of the safe-mode fallback UI.
        Window window = getWindow();
        if (window == null) return;
        try {
            if (Build.VERSION.SDK_INT >= 28) {
                WindowManager.LayoutParams attrs = window.getAttributes();
                attrs.layoutInDisplayCutoutMode = WindowManager.LayoutParams
                        .LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(attrs);
            }
        } catch (Throwable t) {
            CrashGuard.record(this, "edge-cutout", t);
        }
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                window.setStatusBarContrastEnforced(false);
                window.setNavigationBarContrastEnforced(false);
            }
        } catch (Throwable t) {
            CrashGuard.record(this, "edge-contrast", t);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                window.setDecorFitsSystemWindows(false);
                window.setStatusBarColor(Color.TRANSPARENT);
                window.setNavigationBarColor(Color.TRANSPARENT);
            } catch (Throwable t) {
                CrashGuard.record(this, "edge-decor", t);
            }
            try {
                android.view.WindowInsetsController controller =
                        window.getInsetsController();
                if (controller != null) {
                    int light = android.view.WindowInsetsController
                            .APPEARANCE_LIGHT_STATUS_BARS
                            | android.view.WindowInsetsController
                                    .APPEARANCE_LIGHT_NAVIGATION_BARS;
                    controller.setSystemBarsAppearance(
                            isDark ? 0 : light, light);
                }
            } catch (Throwable t) {
                CrashGuard.record(this, "edge-insets-controller", t);
            }
        } else {
            try {
                window.setStatusBarColor(CANVAS);
                window.setNavigationBarColor(TAB_BG);
                View decor = window.getDecorView();
                int flags = decor.getSystemUiVisibility();
                int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                        | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                decor.setSystemUiVisibility(
                        isDark ? flags & ~light : flags | light);
            } catch (Throwable t) {
                CrashGuard.record(this, "edge-legacy-bars", t);
            }
        }
    }

    /**
     * Single place that turns window insets into padding (API 30+,
     * where decorFitsSystemWindows=false). Root: left/right = bars +
     * display cutout, top = status bar, bottom = IME (so the WebView
     * composer and the search field ride above the keyboard, replacing
     * what adjustResize did when the decor fitted system windows).
     * The navigation-bar inset is NOT added to the root; instead the
     * tab bar / chat bottom bar grow their own bottom padding by
     * InsetMath.bottomBarExtra(), so their TAB_BG extends behind the
     * nav bar and total clearance is max(nav, IME) -- never nav+IME.
     * Insets are consumed so children (WebView included) cannot apply
     * them a second time.
     */
    /**
     * Navigation-bar bottom clearance across every channel OEMs use
     * to report it. Gesture bars are not always in systemBars: some
     * skins report them via tappableElement / systemOverlays, and
     * while the IME covers the bar only the ignoring-visibility
     * value stays true. Taking the max is safe: on stock Android all
     * channels agree. mandatorySystemGestures is excluded (it would
     * over-pad). A 0 result on a gesture-nav device means the OEM
     * reports nothing; the bottom bars then sit flush and the
     * gesture pill overlays them, so floor at the stock gesture-bar
     * height when no channel reports anything.
     */
    private int navBottomInset(WindowInsets insets) {
        int nav = insets.getInsets(WindowInsets.Type.systemBars()).bottom;
        nav = Math.max(nav,
                insets.getInsets(WindowInsets.Type.tappableElement()).bottom);
        nav = Math.max(nav,
                insets.getInsets(WindowInsets.Type.systemOverlays()).bottom);
        nav = Math.max(nav, insets.getInsetsIgnoringVisibility(
                WindowInsets.Type.navigationBars()).bottom);
        if (nav == 0) nav = dp(24); // OEM gesture bar reports nothing
        return nav;
    }

    private void applyRootInsets(View root, WindowInsets insets) {
        android.graphics.Insets bars = insets.getInsets(
                WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout());
        android.graphics.Insets ime =
                insets.getInsets(WindowInsets.Type.ime());
        navInsetBottom = navBottomInset(insets);
        imeInsetBottom = ime.bottom;
        setPaddingIfChanged(root, bars.left, bars.top, bars.right,
                ime.bottom);
        applyBottomBarInsets();
    }

    /** IME animation frame: only the animated IME value moves; nav
     *  clearance keeps its last true value. */
    private void applyImeFrame(View root, WindowInsets insets) {
        imeInsetBottom = insets.getInsets(WindowInsets.Type.ime()).bottom;
        setPaddingIfChanged(root, root.getPaddingLeft(),
                root.getPaddingTop(), root.getPaddingRight(),
                imeInsetBottom);
        applyBottomBarInsets();
    }

    private static void setPaddingIfChanged(View v, int l, int t,
                                            int r, int b) {
        if (v.getPaddingLeft() == l && v.getPaddingTop() == t
                && v.getPaddingRight() == r && v.getPaddingBottom() == b) {
            return; // unchanged: skip relayout (per-frame IME frames)
        }
        v.setPadding(l, t, r, b);
    }

    private void applyBottomBarInsets() {
        int extra = InsetMath.bottomBarExtra(navInsetBottom, imeInsetBottom);
        if (tabBarWrap != null) {
            setPaddingIfChanged(tabBarWrap, 0, 0, 0, extra);
        }
        if (webBottomBar != null) {
            setPaddingIfChanged(webBottomBar, dp(4), dp(4), dp(4),
                    dp(4) + extra);
        }
    }

    /**
     * Bottom-anchored sheets are separate windows, so the activity
     * insets never reach them: without this their last row (取消 / the
     * chat "+" grid) sits under the navigation bar on edge-to-edge
     * devices. Make the sheet window edge-to-edge with transparent
     * bars and pad its content by max(nav, IME) over its base padding.
     * Pre-30 the dialog decor already insets the window, the reported
     * system inset is consumed before it reaches the content, and the
     * padding stays at the base value (no double inset). Centred
     * AlertDialogs keep the default decor fitting: WindowManager
     * already constrains them inside the system bars and pans them
     * above the keyboard.
     */
    private void applySheetInsets(Dialog dialog, View content,
                                  int baseLeft, int baseTop,
                                  int baseRight, int baseBottom) {
        Window window = dialog.getWindow();
        if (window == null) return;
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= 29) {
                window.setNavigationBarContrastEnforced(false);
            }
            android.view.WindowInsetsController controller =
                    window.getInsetsController();
            if (controller != null) {
                int light = android.view.WindowInsetsController
                        .APPEARANCE_LIGHT_STATUS_BARS
                        | android.view.WindowInsetsController
                                .APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(isDark ? 0 : light, light);
            }
        }
        content.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = baseLeft, right = baseRight, bottom = baseBottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime =
                        insets.getInsets(WindowInsets.Type.ime());
                left += bars.left;
                right += bars.right;
                bottom = InsetMath.sheetBottomPadding(
                        baseBottom, navBottomInset(insets), ime.bottom);
            } else {
                bottom = InsetMath.sheetBottomPadding(baseBottom,
                        insets.getSystemWindowInsetBottom(), 0);
                left += insets.getSystemWindowInsetLeft();
                right += insets.getSystemWindowInsetRight();
            }
            v.setPadding(left, baseTop, right, bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(CANVAS);

        // ---- main shell: tab pages + bottom tab bar （消息/联系人/我的）
        LinearLayout main = new LinearLayout(this);
        main.setOrientation(LinearLayout.VERTICAL);
        mainRoot = main;
        FrameLayout content = new FrameLayout(this);
        tabContent = content;
        main.addView(content, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // Lazy tab pages: building all four (contacts list + discover
        // + me, each with every account row/avatar) before first paint
        // froze cold start. Only 消息 is built now; the rest build on
        // first visit in showTab().
        tabPages[0] = buildMessagesPage();
        content.addView(tabPages[0], new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        main.addView(buildTabBar());
        root.addView(main, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        // ---- WebView ("chat") screen, full-bleed
        webRoot = buildWebScreen();
        webRoot.setVisibility(View.GONE);
        root.addView(webRoot, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        rootView = root;
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                if (imeAnimating) {
                    // Final-state insets arrive before the animation
                    // frames replay from the start state; applying
                    // them now is the tap-jitter jump. Defer to onEnd.
                    deferredInsets = insets;
                } else {
                    applyRootInsets(v, insets);
                }
                return WindowInsets.CONSUMED;
            });
            // Per-frame IME insets so the composer tracks the keyboard.
            // DISPATCH_MODE_STOP: children must not re-apply.
            root.setWindowInsetsAnimationCallback(
                    new WindowInsetsAnimation.Callback(
                            WindowInsetsAnimation.Callback
                                    .DISPATCH_MODE_STOP) {
                        @Override
                        public void onPrepare(
                                WindowInsetsAnimation animation) {
                            if ((animation.getTypeMask()
                                    & WindowInsets.Type.ime()) != 0) {
                                imeAnimating = true;
                            }
                        }

                        @Override
                        public WindowInsets onProgress(WindowInsets insets,
                                java.util.List<WindowInsetsAnimation>
                                        running) {
                            applyImeFrame(root, insets);
                            return insets;
                        }

                        @Override
                        public void onEnd(
                                WindowInsetsAnimation animation) {
                            imeAnimating = false;
                            if (deferredInsets != null) {
                                applyRootInsets(root, deferredInsets);
                                deferredInsets = null;
                            }
                            // Settle on the system's true final values
                            // (nav clearance included), whatever the
                            // animation frames reported.
                            root.requestApplyInsets();
                        }
                    });
        }
        setContentView(root);
        root.requestApplyInsets();
        refreshAll();
        // 叠号 model: quota for every account in the background
        // (cookie-direct, no WebView needed), not only the opened
        // one — the list subtitle was 额度未知 until each account
        // was opened. Delayed so startup stays light.
        uiHandler.postDelayed(this::refreshAllNativeQuota, 4000);
    }

    /**
     * Cookie header for native quota, collected on the UI thread.
     * 1.9.6 root cause of "imported accounts show %, native Muse
     * 5/6 unknown": refreshAllNativeQuota read CookieManager /
     * ProfileStore from its background thread. Profile cookie
     * managers are UI-thread objects; off-thread reads throw or
     * return empty, so native accounts silently skipped, while
     * 叠号-imported accounts displayed the quotaText snapshot that
     * came with the import file (not a live check). Imported
     * cookies and WebView-profile cookies live in the same
     * per-account profile store — reading it on the UI thread is
     * the whole difference.
     */
    private String nativeCookieHeader(Account a) {
        try {
            CookieManager cm = cookieManagerFor(a);
            cm.flush();
            return "hark".equals(a.platform)
                    ? NativeQuota.mergeCookieHeaders(
                            cm.getCookie("https://app.hark.com/"),
                            cm.getCookie("https://hark.com/"))
                    : NativeQuota.mergeCookieHeaders(
                            cm.getCookie("https://muse.ai/"),
                            cm.getCookie("https://www.muse.ai/"),
                            cm.getCookie("https://meta.com/"),
                            cm.getCookie("https://www.meta.com/"),
                            cm.getCookie("https://meta.ai/"));
        } catch (Exception e) {
            return "";
        }
    }

    private boolean nativeQuotaRetryScheduled;

    /** Background native quota for all muse/hark accounts, sequential. */
    private void refreshAllNativeQuota() {
        if (!activityAlive()) return;
        long now = System.currentTimeMillis();
        java.util.List<Account> targets = new java.util.ArrayList<>();
        for (Account a : accounts) {
            if (!NativeQuota.supports(a.platform)) continue;
            Long last = lastQuotaCheckAt.get(a.id);
            if (last != null && now - last < 900_000) continue;
            if (nativeQuotaInFlight.contains(a.id)) continue;
            lastQuotaCheckAt.put(a.id, now - 900_000 + 120_000);
            targets.add(a);
        }
        if (targets.isEmpty()) return;
        // Headers MUST be read here (UI thread) — see
        // nativeCookieHeader. Only the HTTP runs in background.
        java.util.Map<String, String> headers = new HashMap<>();
        for (Account a : targets) {
            headers.put(a.id, nativeCookieHeader(a));
        }
        new Thread(() -> {
            boolean anyFailure = false;
            for (Account a : targets) {
                if (!activityAlive()) return;
                String header = headers.getOrDefault(a.id, "");
                if (header.isEmpty()) {
                    anyFailure = true;
                    continue; // no login cookie in this profile (yet)
                }
                NativeQuota.Result res =
                        NativeQuota.fetch(a.platform, header, null);
                if (res.label.isEmpty()) anyFailure = true;
                uiHandler.post(() -> {
                    if (!activityAlive() || findAccount(a.id) == null) return;
                    String detail = res.detail
                            + (res.endpoints.isEmpty() ? ""
                                    : " · 已试 " + String.join(" ",
                                            res.endpoints));
                    if (!res.label.isEmpty()) {
                        applyQuotaResult(a, res.label, QuotaProbe.OK,
                                "native", detail);
                    } else if (res.unauthenticated) {
                        applyQuotaResult(a, "", QuotaProbe.NOT_LOGGED_IN,
                                "", detail);
                    } else {
                        applyQuotaResult(a, "", QuotaProbe.NO_SIGNAL,
                                "", detail);
                    }
                });
            }
            // List-triggered checks previously had no retry: one
            // transient failure stayed "页面未提供" until the user
            // switched tabs after the cooldown. Retry once when the
            // 2-minute attempt cooldown expires.
            if (anyFailure && !nativeQuotaRetryScheduled) {
                nativeQuotaRetryScheduled = true;
                uiHandler.postDelayed(() -> {
                    nativeQuotaRetryScheduled = false;
                    refreshAllNativeQuota();
                }, 125_000);
            }
        }, "aipro-native-quota-all").start();
    }

    private LinearLayout buildTabBar() {
        LinearLayout wrap = new LinearLayout(this);
        tabBarWrap = wrap; // bottom padding absorbs the nav-bar inset
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setBackgroundColor(TAB_BG);
        wrap.addView(hairlineView());
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setClipChildren(false); // tab badge straddles the icon corner
        bar.setClipToPadding(false);
        bar.setPadding(0, dp(4), 0, dp(4));
        String[] names = {"消息", "通讯录", "发现", "我"};
        int[] icons = {R.drawable.ic_tab_message_outline,
                R.drawable.ic_tab_contacts_outline,
                R.drawable.ic_tab_discover_outline,
                R.drawable.ic_tab_me_outline};
        for (int i = 0; i < 4; i++) {
            final int tab = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setContentDescription(names[i]);
            FrameLayout iconWrap = new FrameLayout(this);
            // Badge straddles the icon corner; default clipChildren would
            // slice off the part outside the 28dp wrap (flat-cut badge).
            iconWrap.setClipChildren(false);
            iconWrap.setClipToPadding(false);
            item.setClipChildren(false);
            item.setClipToPadding(false);
            ImageView icon = new ImageView(this);
            icon.setImageResource(icons[i]);
            iconWrap.addView(icon, new FrameLayout.LayoutParams(dp(28), dp(28)));
            if (i == 0) {
                tabBadge = unreadBadge(0, false);
                tabBadge.setVisibility(View.GONE);
                FrameLayout.LayoutParams badgeLp =
                        new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.WRAP_CONTENT, dp(16));
                badgeLp.gravity = Gravity.TOP | Gravity.END;
                // Centre of a 1-digit badge sits on the icon's top-right
                // corner; wider pills grow leftwards, right edge fixed.
                badgeLp.setMargins(0, -dp(5), -dp(9), 0);
                iconWrap.addView(tabBadge, badgeLp);
            }
            item.addView(iconWrap, new LinearLayout.LayoutParams(dp(28), dp(28)));
            TextView text = label(names[i], 10, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            text.setPadding(0, dp(2), 0, 0);
            item.addView(text);
            tabIcons[i] = icon;
            tabLabels[i] = text;
            item.setOnClickListener(v -> {
                if (tab == currentTab) {
                    ScrollView cur = tab == 0 ? messageScroll
                            : tab == 1 ? contactsScroll
                            : tab == 2 ? discoverScroll : meScroll;
                    if (cur != null) cur.smoothScrollTo(0, 0);
                }
                showTab(tab);
            });
            // No pressed-state background/animation on tab icons
            // (user request): selection shows by color only.
            bar.addView(item, new LinearLayout.LayoutParams(0, dp(52), 1f));
        }
        wrap.addView(bar);
        return wrap;
    }

    private void showTab(int tab) {
        tab = Math.max(0, Math.min(3, tab));
        // Rebuild 发现/我 each visit so profile header/storage are never
        // stale, but keep the scroll position (returning from a dialog /
        // system settings used to jump back to the top).
        if (tabContent != null && tabPages[tab] == null) {
            tabPages[tab] = tab == 1 ? buildContactsPage()
                    : tab == 2 ? buildDiscoverPage() : buildMePage();
            tabContent.addView(tabPages[tab], new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        } else if (tabContent != null && (tab == 2 || tab == 3)) {
            ScrollView oldScroll = tab == 2 ? discoverScroll : meScroll;
            int scrollY = oldScroll == null ? 0 : oldScroll.getScrollY();
            View old = tabPages[tab];
            int idx = tabContent.indexOfChild(old);
            tabContent.removeView(old);
            tabPages[tab] = tab == 2 ? buildDiscoverPage() : buildMePage();
            tabContent.addView(tabPages[tab], idx, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
            ScrollView newScroll = tab == 2 ? discoverScroll : meScroll;
            if (newScroll != null && scrollY > 0) {
                newScroll.post(() -> newScroll.scrollTo(0, scrollY));
            }
        }
        currentTab = tab;
        if (tab == 0) refreshAllNativeQuota();
        for (int i = 0; i < 4; i++) {
            if (tabPages[i] == null) continue;
            tabPages[i].setVisibility(i == tab ? View.VISIBLE : View.GONE);
            // No tab-switch animation (user request): instant switch,
            // same outline glyph, selected state by color only.
            tabPages[i].animate().cancel();
            tabPages[i].setAlpha(1f);
            int color = i == tab ? TAB_ACTIVE : SECONDARY;
            int[] outline = {R.drawable.ic_tab_message_outline,
                    R.drawable.ic_tab_contacts_outline,
                    R.drawable.ic_tab_discover_outline,
                    R.drawable.ic_tab_me_outline};
            tabIcons[i].setImageResource(outline[i]);
            tabIcons[i].setColorFilter(color);
            tabLabels[i].setTextColor(color);
            tabLabels[i].setTypeface(Typeface.DEFAULT);
            if (tabLabels[i].getParent() instanceof View) {
                ((View) tabLabels[i].getParent()).setContentDescription(
                        tabLabels[i].getText() + (i == tab ? "，已选中" : ""));
            }
        }
        refreshAll();
    }

    // --------------------------------------------------------- 消息 page

    private View buildMessagesPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("AI Pro", true, true));
        page.addView(searchRow());
        if (!multiProfile) page.addView(isolationWarning());
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        messageScroll = scroll;
        scroll.setFillViewport(true);
        messageList = new LinearLayout(this);
        messageList.setOrientation(LinearLayout.VERTICAL);
        messageList.setBackgroundColor(PAGE);
        scroll.addView(messageList);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return page;
    }

    /** Warning bar only when isolation is unsupported; quiet otherwise. */
    private View isolationWarning() {
        TextView t = label("本机 WebView 不支持多配置隔离，好友账号会共享登录状态；"
                + "升级 Android System WebView 后可隔离", 13, WARN_INK, false);
        t.setBackgroundColor(WARN_BG);
        t.setPadding(dp(16), dp(12), dp(16), dp(12));
        t.setLineSpacing(0, 1.3f);
        return t;
    }

    private boolean matchesFilter(Account a) {
        if (!"all".equals(platformFilter)
                && !platformFilter.equals(PLATFORM_REGIONS[platformIndex(a.platform)])) return false;
        if (!tagFilter.isEmpty() && !Features18.hasTag(a.tags, tagFilter)) return false;
        return searchQuery.isEmpty()
                || Features18.searchScore(searchQuery, displayName(a), a.name,
                        a.platformLabel(), hostOf(a), a.tags, a.note) > 0;
    }

    private void refreshMessageList() {
        if (messageList == null) return;
        messageList.removeAllViews();
        List<Account> shown = new ArrayList<>();
        for (Account a : accounts) if (matchesFilter(a)) shown.add(a);
        // 置顶 first; then the user's 账号排序 mode (recent/name/platform/opens).
        int sortMode = prefs == null ? 0 : prefInt("sortMode", 0);
        Collections.sort(shown, (x, y) -> Features18.compareAccounts(sortMode,
                x.pinned, x.lastUsed, displayName(x), x.platformLabel(), x.openCount,
                y.pinned, y.lastUsed, displayName(y), y.platformLabel(), y.openCount));
        if (shown.isEmpty()) {
            boolean filtering = !searchQuery.isEmpty()
                    || !"all".equals(platformFilter) || !tagFilter.isEmpty();
            messageList.addView(emptyState(
                    !filtering ? "还没有好友"
                            : !searchQuery.isEmpty() ? "没有找到「" + searchQuery + "」"
                            : "当前筛选下没有好友（" + filterLabel()
                                    + (tagFilter.isEmpty() ? "" : " · 标签「" + tagFilter + "」") + "）",
                    filtering ? "清除筛选" : "添加朋友",
                    filtering ? R.drawable.ic_search : R.drawable.ic_tab_message_outline,
                    v -> {
                        if (!filtering) addFriendMenu();
                        else {
                            platformFilter = "all";
                            tagFilter = "";
                            if (searchInput != null) searchInput.setText("");
                            refreshAll();
                        }
                    }));
            return;
        }
        for (int i = 0; i < shown.size(); i++) {
            messageList.addView(friendRow(shown.get(i), false));
            if (i < shown.size() - 1) messageList.addView(insetDivider());
        }
    }

    private View emptyState(String text, String buttonText, int iconRes,
                            View.OnClickListener action) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(32), dp(64), dp(32), dp(32));
        ImageView icon = iconView(iconRes, 48, TERTIARY);
        col.addView(icon, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView t = label(text, 15, SECONDARY, false);
        t.setGravity(Gravity.CENTER);
        t.setLineSpacing(0, 1.35f);
        t.setPadding(0, dp(16), 0, dp(16));
        col.addView(t);
        Button b = chipButton(buttonText);
        b.setBackground(pressedBg(PRIMARY, 8)); // AA white text (was ACCENT)
        b.setTextColor(Color.WHITE);
        b.setPadding(dp(24), 0, dp(24), 0);
        b.setOnClickListener(action);
        col.addView(b);
        return col;
    }

    private View insetDivider() { return insetDivider(76); }

    private View insetDivider(int insetDp) {
        View d = new View(this);
        d.setBackgroundColor(HAIRLINE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
        lp.setMargins(dp(insetDp), 0, 0, 0); // starts at text area
        d.setLayoutParams(lp);
        LinearLayout holder = new LinearLayout(this); // transparent: pinned rows stay continuous
        holder.addView(d);
        return holder;
    }

    private int platformColor(Account a) {
        return PLATFORM_COLORS[platformIndex(a.platform)];
    }

    private int platformSoft(Account a) {
        int c = platformColor(a);
        // 14% tint of the platform color over the page surface.
        return Color.rgb(
                (int) (Color.red(PAGE) * 0.86 + Color.red(c) * 0.14),
                (int) (Color.green(PAGE) * 0.86 + Color.green(c) * 0.14),
                (int) (Color.blue(PAGE) * 0.86 + Color.blue(c) * 0.14));
    }

    private String hostOf(Account a) {
        try {
            String host = Uri.parse(a.homeUrl()).getHost();
            return host == null ? a.homeUrl() : host;
        } catch (Exception e) { return a.homeUrl(); }
    }

    /** WeChat list time: HH:mm / 昨天 / 周X / M月D日 / 跨年. */
    private String timeLabel(long ts) {
        return TimeFormat.label(ts, System.currentTimeMillis());
    }

    /** Avatar 48dp radius 6 + status dot at its corner. */
    private Bitmap avatarBitmap(Account a) {
        String file = a.customAvatarFile != null && !a.customAvatarFile.isEmpty()
                ? a.customAvatarFile : a.avatarFile;
        if (file == null || file.isEmpty()) return null;
        // Basename only: a synced/imported avatarFile must never escape
        // the avatars dir (../accounts.json etc.).
        file = new File(file).getName();
        Bitmap cached = avatarCache.get(a.id);
        if (cached != null && file.equals(avatarCacheFile.get(a.id))
                && !cached.isRecycled()) return cached;
        // Decode off the UI thread: first list paint used to decode
        // every account's avatar synchronously. Show the initial
        // placeholder until the bitmap lands, then refresh once.
        final String fileName = file;
        final String accountId = a.id;
        if (avatarDecoding.add(accountId + "/" + fileName)) {
            new Thread(() -> {
                Bitmap bmp = null;
                try {
                    File f = new File(new File(getFilesDir(), "avatars"),
                            fileName);
                    if (f.exists()) {
                        BitmapFactory.Options bounds =
                                new BitmapFactory.Options();
                        bounds.inJustDecodeBounds = true;
                        BitmapFactory.decodeFile(f.getAbsolutePath(), bounds);
                        if (bounds.outWidth > 0 && bounds.outHeight > 0) {
                            int sample = 1;
                            while (bounds.outWidth / (sample * 2) >= 128
                                    && bounds.outHeight / (sample * 2) >= 128) {
                                sample *= 2;
                            }
                            BitmapFactory.Options opts =
                                    new BitmapFactory.Options();
                            opts.inSampleSize = sample;
                            bmp = BitmapFactory.decodeFile(
                                    f.getAbsolutePath(), opts);
                        }
                    }
                } catch (Exception ignored) { }
                final Bitmap decoded = bmp;
                uiHandler.post(() -> {
                    avatarDecoding.remove(accountId + "/" + fileName);
                    if (decoded != null && !decoded.isRecycled()) {
                        avatarCache.put(accountId, decoded);
                        avatarCacheFile.put(accountId, fileName);
                        refreshAll();
                    }
                });
            }).start();
        }
        return null;
    }

    private final Set<String> avatarDecoding = new HashSet<>();

    private View avatarView(Account a, int sizeDp) {
        return avatarView(a, sizeDp, a.pinned ? PINNED_BG : PAGE);
    }

    /** ringColor = surface behind the avatar, so the status-dot ring
     *  blends instead of showing a white halo on pinned/canvas rows. */
    private View avatarView(Account a, int sizeDp, int ringColor) {
        FrameLayout holder = new FrameLayout(this);
        holder.setContentDescription(displayName(a) + "的头像");
        Bitmap bmp = avatarBitmap(a);
        if (bmp != null) {
            ImageView img = new ImageView(this);
            img.setImageBitmap(bmp);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            img.setBackground(rounded(CHIP, 0, 6));
            img.setClipToOutline(true);
            holder.addView(img, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        } else {
            String name = displayName(a).trim();
            String initial = name.isEmpty() ? "?"
                    : new String(Character.toChars(name.codePointAt(0)))
                            .toUpperCase(Locale.ROOT);
            TextView avatar = label(initial, Math.round(sizeDp * 0.42f), Color.WHITE, true);
            avatar.setGravity(Gravity.CENTER);
            avatar.setBackground(rounded(darken(platformColor(a), 0.25f), 0, 6)); // white initial AA
            holder.addView(avatar, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        }
        View dot = new View(this);
        int dotColor = !multiProfile ? Color.parseColor("#E8912D")
                : liveViews.containsKey(a.id) ? TAB_ACTIVE : TERTIARY;
        GradientDrawable dotBg = new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        dotBg.setColor(dotColor);
        dotBg.setStroke(dp(2), ringColor);
        dot.setBackground(dotBg);
        FrameLayout.LayoutParams dlp = new FrameLayout.LayoutParams(dp(12), dp(12));
        dlp.gravity = Gravity.BOTTOM | Gravity.END;
        holder.addView(dot, dlp);
        holder.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        return holder;
    }

    /** Brand color adjusted toward ink until readable on its soft tint:
     *  several brand hues (#00B578, #FF5C38...) were ~3:1 at 11sp. */
    private int badgeTextColor(Account a) {
        int c = platformColor(a);
        float mix = isDark ? 0.35f : 0.30f;
        int target = isDark ? Color.WHITE : Color.BLACK;
        return Color.rgb(
                (int) (Color.red(c) * (1 - mix) + Color.red(target) * mix),
                (int) (Color.green(c) * (1 - mix) + Color.green(target) * mix),
                (int) (Color.blue(c) * (1 - mix) + Color.blue(target) * mix));
    }

    private TextView platformBadge(Account a) {
        TextView badge = label(a.platformLabel(), 11, badgeTextColor(a), true);
        badge.setBackground(rounded(platformSoft(a), 0, 999));
        badge.setPadding(dp(8), dp(2), dp(8), dp(2));
        badge.setMinHeight(dp(20));
        badge.setGravity(Gravity.CENTER);
        return badge;
    }

    /** WeChat conversation/friend row: 72dp, white, avatar+name+preview. */
    private View friendRow(Account a, boolean contactsStyle) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(pressedBg(a.pinned ? PINNED_BG : PAGE, 0));
        row.setPadding(dp(16), dp(12), dp(16), dp(12));
        row.setMinimumHeight(dp(contactsStyle ? 60 : 72));
        FrameLayout avatarHolder = (FrameLayout) avatarView(a, contactsStyle ? 40 : 48);
        if (!contactsStyle && a.unread > 0) {
            // No per-account mute （免打扰） state on Android yet, so the
            // badge is always red; unreadBadge(count, true) is the gray
            // variant if/when muting lands.
            TextView badge = unreadBadge(a.unread, false);
            FrameLayout.LayoutParams rdlp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(16));
            rdlp.gravity = Gravity.TOP | Gravity.END;
            // Straddle the avatar's top-right corner like WeChat: badge
            // centre near the corner, pill grows leftwards for 99+.
            rdlp.setMargins(0, -dp(6), -dp(6), 0);
            // Without this the holder clips the badge's outer sliver.
            avatarHolder.setClipChildren(false);
            avatarHolder.setClipToPadding(false);
            row.setClipChildren(false);
            row.setClipToPadding(false);
            avatarHolder.addView(badge, rdlp);
        }
        row.addView(avatarHolder);

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(12), 0, dp(12), 0);
        LinearLayout nameRow = new LinearLayout(this);
        nameRow.setOrientation(LinearLayout.HORIZONTAL);
        nameRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = label(displayName(a), 17, INK, a.unread > 0);
        name.setSingleLine(true);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        // Name ellipsizes first; the platform badge (anti-串号) never clips
        // off-screen on narrow widths (was fixed maxWidth 200dp).
        nameRow.addView(name, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView badge = platformBadge(a);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.setMargins(dp(8), 0, 0, 0);
        nameRow.addView(badge, blp);
        texts.addView(nameRow);
        String subtitle;
        LoginState.State syncState = profileSyncStates.get(a.id);
        if (syncState == LoginState.State.NOT_LOGGED_IN) {
            subtitle = "未登录 · 登录后自动同步形象";
        } else if (syncState == LoginState.State.SYNC_FAILED && a.avatarFile == null) {
            subtitle = "形象同步失败，登录后自动重试";
        } else if (profileSyncing.contains(a.id) && a.avatarFile == null) {
            subtitle = "正在同步形象…";
        } else if (contactsStyle) {
            // 个性签名-style status line
            subtitle = (!multiProfile ? "隔离不支持"
                    : liveViews.containsKey(a.id) ? "隔离生效 · 已打开" : "隔离生效 · 待打开")
                    + " · " + hostOf(a);
        } else {
            // Quota subtitle: only real in-page signals; honest unknown.
            subtitle = quotaSubtitle(a);
        }
        if (a.tags != null && !a.tags.isEmpty()) {
            subtitle += " · " + a.tags.replace(",", " ");
        }
        if (a.reminderAt > System.currentTimeMillis()) subtitle += " · 有提醒";
        // Contacts rows are name-only (WeChat), except sync problems, which
        // must be visible where users manage accounts.
        boolean syncProblem = syncState == LoginState.State.NOT_LOGGED_IN
                || syncState == LoginState.State.SYNC_FAILED
                || (profileSyncing.contains(a.id) && a.avatarFile == null);
        if (!contactsStyle || syncProblem) {
            TextView sub = label(subtitle, 14,
                    syncProblem ? WARN_INK : SECONDARY, false);
            sub.setSingleLine(true);
            sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
            sub.setPadding(0, dp(4), 0, 0);
            texts.addView(sub);
        }
        row.addView(texts, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (!contactsStyle) {
            LinearLayout right = new LinearLayout(this);
            right.setOrientation(LinearLayout.VERTICAL);
            // Top-align with the name line (was vertically centred in the row).
            right.setGravity(Gravity.END | Gravity.TOP);
            right.setPadding(0, dp(2), 0, 0);
            TextView time = label(timeLabel(a.lastUsed), 12, SECONDARY, false); // TERTIARY on pinned bg 4.24:1
            right.addView(time);
            LinearLayout.LayoutParams rightLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT);
            rightLp.gravity = Gravity.TOP; // override row centre gravity
            row.addView(right, rightLp);
        }

        row.setContentDescription(displayName(a) + "，" + a.platformLabel()
                + (!contactsStyle && a.unread > 0
                        ? "，" + a.unread + " 条未读" : "")
                + (a.pinned ? "，已置顶" : "")
                + (liveViews.containsKey(a.id) ? "，已打开" : "，未打开")
                + "，长按更多操作");
        row.setOnClickListener(v -> showAccount(a.id));
        row.setOnLongClickListener(v -> { accountMenu(a); return true; });
        return row;
    }

    // ------------------------------------------------------- 联系人 page

    private View buildContactsPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("通讯录", true, true));
        if (!multiProfile) page.addView(isolationWarning());
        FrameLayout body = new FrameLayout(this);
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        contactsScroll = scroll;
        scroll.setFillViewport(true);
        contactsList = new LinearLayout(this);
        contactsList.setOrientation(LinearLayout.VERTICAL);
        contactsList.setBackgroundColor(PAGE);
        scroll.addView(contactsList);
        body.addView(scroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        // WeChat alphabet index rail (platform edition). Contents are
        // rebuilt in refreshContacts(): building once here meant platforms
        // added later never appeared in the rail.
        LinearLayout rail = new LinearLayout(this);
        rail.setOrientation(LinearLayout.VERTICAL);
        rail.setGravity(Gravity.CENTER);
        contactsRail = rail;
        // Many platforms: the rail itself must scroll instead of
        // overflowing past the tab bar on short/landscape screens.
        ScrollView railScroll = new ScrollView(this);
        railScroll.setVerticalScrollBarEnabled(false);
        railScroll.addView(rail);
        FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.MATCH_PARENT);
        rlp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
        body.addView(railScroll, rlp);
        page.addView(body, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return page;
    }

    /** WeChat contacts entry row: colored rounded-square icon + label. */
    private View entryRow(int iconRes, int color, String title, Runnable action) {
        return entryRow(iconRes, color, title, null, action);
    }

    private View entryRow(int iconRes, int color, String title, String value,
                          Runnable action) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(pressedBg(PAGE, 0));
        row.setPadding(dp(16), dp(8), dp(16), dp(8));
        row.setMinimumHeight(dp(64));
        row.addView(iconTile(iconRes, color, 40));
        TextView text = label(title, 17, INK, false);
        text.setSingleLine(true);
        text.setEllipsize(android.text.TextUtils.TruncateAt.END);
        text.setPadding(dp(12), 0, dp(8), 0); // text edge 68 = divider inset
        row.setContentDescription(value == null ? title : title + "，" + value);
        row.addView(text, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (value != null) {
            TextView v = label(value, 14, SECONDARY, false);
            v.setSingleLine(true);
            v.setEllipsize(android.text.TextUtils.TruncateAt.END);
            v.setMaxWidth(dp(132)); // long tag names ellipsize, title keeps room
            row.addView(v);
        }
        ImageView chevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
        LinearLayout.LayoutParams chLp = new LinearLayout.LayoutParams(dp(20), dp(20));
        chLp.setMargins(dp(8), 0, 0, 0);
        row.addView(chevron, chLp);
        row.setOnClickListener(v -> action.run());
        return row;
    }

    private void refreshContacts() {
        if (contactsList == null) return;
        contactsList.removeAllViews();
        contactGroupHeaders.clear();
        // Tile colors darkened: white icon on #F5A623 was 2.03:1, #4C8DFF 3.2:1.
        contactsList.addView(entryRow(R.drawable.ic_person_add, Color.parseColor("#B45309"), "新的朋友",
                accounts.size() + " 位好友", () -> addFriendMenu()));
        contactsList.addView(insetDivider(68));
        contactsList.addView(entryRow(R.drawable.ic_tag, Color.parseColor("#2563EB"), "平台筛选",
                filterLabel(), () -> cyclePlatformFilter()));
        contactsList.addView(insetDivider(68));
        contactsList.addView(entryRow(R.drawable.ic_filter, Color.parseColor("#7B5EA7"),
                "标签分组筛选",
                tagFilter.isEmpty() ? "全部标签" : tagFilter,
                () -> chooseTagFilter()));
        contactsList.addView(insetDivider(68));
        contactsList.addView(entryRow(R.drawable.ic_group, Color.parseColor("#0F766E"),
                "批量管理", accounts.size() + " 个账号",
                () -> batchManage()));
        for (int g = 0; g < PLATFORM_IDS.length; g++) {
            String platform = PLATFORM_IDS[g];
            List<Account> members = new ArrayList<>();
            int online = 0;
            for (Account a : accounts) {
                if (!platform.equals(a.platform)) continue;
                if (!"all".equals(platformFilter)
                        && !platformFilter.equals(PLATFORM_REGIONS[g])) continue;
                members.add(a);
                if (liveViews.containsKey(a.id)) online++;
            }
            if (members.isEmpty() && !"muse".equals(platform)) continue;
            Collections.sort(members, (x, y) -> {
                if (x.pinned != y.pinned) return x.pinned ? -1 : 1;
                return displayName(x).compareTo(displayName(y)); // sort by shown name, not remark placeholder
            });
            boolean collapsed = collapsedGroups.contains(platform);
            LinearLayout header = new LinearLayout(this);
            header.setOrientation(LinearLayout.HORIZONTAL);
            header.setGravity(Gravity.CENTER_VERTICAL);
            header.setBackground(pressedBg(CANVAS, 0)); // WeChat group band
            header.setPadding(dp(16), 0, dp(16), 0);
            header.setMinimumHeight(dp(48)); // full touch target
            TextView title = label(PLATFORM_LABELS[g] + " 好友", 13, SECONDARY, false);
            header.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            header.addView(label(online + "/" + members.size() + " 已打开",
                    13, SECONDARY, false)); // same size as group title; TERTIARY was 3.88:1
            ImageView fold = iconView(R.drawable.ic_chevron_right, 18, SECONDARY);
            fold.setRotation(collapsed ? 0 : 90); // vector, was ›/⌄ glyph chars
            LinearLayout.LayoutParams foldLp =
                    new LinearLayout.LayoutParams(dp(18), dp(18));
            foldLp.setMargins(dp(8), 0, 0, 0);
            header.addView(fold, foldLp);
            header.setContentDescription(PLATFORM_LABELS[g] + "好友分组，"
                    + members.size() + "个账号" + (collapsed ? "，已折叠" : ""));
            header.setOnClickListener(v -> {
                if (collapsed) collapsedGroups.remove(platform);
                else collapsedGroups.add(platform);
                refreshContacts();
            });
            contactGroupHeaders.put(platform, header);
            contactsList.addView(header);
            if (!collapsed) {
                if (members.isEmpty()) {
                    TextView empty = label("暂无好友，点按添加", 14, SECONDARY, false);
                    empty.setBackground(pressedBg(PAGE, 0));
                    empty.setPadding(dp(16), dp(12), dp(16), dp(12));
                    empty.setMinimumHeight(dp(56));
                    empty.setGravity(Gravity.CENTER_VERTICAL);
                    empty.setContentDescription("暂无好友，点按添加朋友");
                    empty.setOnClickListener(v -> addFriendMenu());
                    contactsList.addView(empty);
                }
                for (int i = 0; i < members.size(); i++) {
                    contactsList.addView(friendRow(members.get(i), true));
                    if (i < members.size() - 1) contactsList.addView(insetDivider(68));
                }
            }
            View gap = new View(this);
            gap.setBackgroundColor(CANVAS);
            contactsList.addView(gap, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(8)));
        }
        rebuildContactsRail();
    }

    private void rebuildContactsRail() {
        if (contactsRail == null) return;
        contactsRail.removeAllViews();
        for (int i = 0; i < PLATFORM_IDS.length; i++) {
            boolean has = "muse".equals(PLATFORM_IDS[i])
                    && ("all".equals(platformFilter)
                            || platformFilter.equals(PLATFORM_REGIONS[i]));
            for (Account a : accounts) {
                if (PLATFORM_IDS[i].equals(a.platform)
                        && ("all".equals(platformFilter)
                                || platformFilter.equals(PLATFORM_REGIONS[i]))) has = true;
            }
            if (!has) continue;
            final String key = PLATFORM_IDS[i];
            TextView t = label(PLATFORM_GLYPHS[i], 11, SECONDARY, true);
            t.setGravity(Gravity.CENTER);
            t.setMinWidth(dp(48));
            t.setMinHeight(dp(44));
            t.setPadding(dp(6), dp(4), dp(6), dp(4));
            t.setBackground(pressedBg(PAGE, 8));
            t.setContentDescription("跳转到" + PLATFORM_LABELS[i] + "分组");
            t.setOnClickListener(v -> {
                View header = contactGroupHeaders.get(key);
                if (header != null && contactsScroll != null) {
                    contactsScroll.smoothScrollTo(0, Math.max(0, header.getTop() - dp(8)));
                }
            });
            contactsRail.addView(t);
        }
    }

    // ---------------------------------------------------------- 发现 page

    private TextView countValue(int n) {
        return n > 0 ? label(String.valueOf(n), 14, SECONDARY, false) : null; // match other cell values
    }

    /** 发现 = core tools only, one home each: 模板与短语（合并）/笔记本/
     *  群聊/全局搜索/NAS同步与备份. Health info lives in the 我 overview,
     *  settings live in 我; theater/network-diagnostics entries removed. */
    private View buildDiscoverPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("发现", false, true));
        ScrollView scroll = new ScrollView(this);
        discoverScroll = scroll;
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        int promptCount = templates().length() + phrases().length();
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_template, TAB_ACTIVE, "模板与短语",
                        countValue(promptCount), v -> openPromptLibrary()),
                meCell(R.drawable.ic_note, CORAL, "笔记本", null, v -> openNotes()),
                meCell(R.drawable.ic_group, TEAL, "群聊", null, v -> groupChat()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_search, TEAL, "全局搜索", null,
                        v -> globalSearch()),
                meCell(R.drawable.ic_lock, CORAL, "NAS 同步与备份",
                        label(nasStatusShort(),
                                14, SECONDARY, false),
                        v -> nasSyncMenu()),
                meCell(R.drawable.ic_group, TAB_ACTIVE, "从叠号导入",
                        label(".maam", 14, SECONDARY, false),
                        v -> promptMaamImport()),
        }));
        View bottomPad = new View(this); // same 24dp tail as 我 page
        col.addView(bottomPad, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(24)));
        return page;
    }

    /** Merged Prompt模板 + 快捷短语 entry (one home). */
    private void openPromptLibrary() {
        showBottomSheet("模板与短语",
                new String[]{"Prompt 模板（" + templates().length() + "）",
                        "快捷短语（" + phrases().length() + "）"}, -1,
                new Runnable[]{this::openTemplates, this::openPhrases});
    }

    // ---------------------------------------------------------- 我的 page

    /**
     * 「我」header = account OVERVIEW (not a single account): totals,
     * per-platform counts, confirmed-logged-in count, isolation state.
     * Below: settings only, one home each (backup/NAS live in 发现）.
     */
    private View buildMePage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(this);
        meScroll = scroll;
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        int loggedIn = 0, notLoggedIn = 0, unreadTotal = 0;
        java.util.LinkedHashMap<String, Integer> perPlatform =
                new java.util.LinkedHashMap<>();
        for (Account a : accounts) {
            perPlatform.merge(a.platformLabel(), 1, Integer::sum);
            unreadTotal += a.unread;
            LoginState.State st = profileState(a);
            if (liveViews.containsKey(a.id)
                    && (st == LoginState.State.SYNCED
                    || st == LoginState.State.LOGGED_IN_SYNCING)) loggedIn++;
            else if (st == LoginState.State.NOT_LOGGED_IN) notLoggedIn++;
        }
        StringBuilder plat = new StringBuilder();
        for (Map.Entry<String, Integer> e : perPlatform.entrySet()) {
            if (plat.length() > 0) plat.append(" · ");
            plat.append(e.getKey()).append(" ×").append(e.getValue());
        }

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setBackground(pressedBg(PAGE, 0));
        head.setPadding(dp(16), dp(40), dp(16), dp(24));
        TextView logo = label("AI", 20, Color.WHITE, true);
        logo.setGravity(Gravity.CENTER);
        logo.setBackground(rounded(PRIMARY, 0, 8));
        head.addView(logo, new LinearLayout.LayoutParams(dp(64), dp(64)));
        LinearLayout headTexts = new LinearLayout(this);
        headTexts.setOrientation(LinearLayout.VERTICAL);
        headTexts.setPadding(dp(16), 0, 0, 0);
        TextView headTitle = label("AI Pro · " + accounts.size() + " 个账号",
                20, INK, true);
        headTitle.setSingleLine(true);
        headTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        headTexts.addView(headTitle);
        TextView sub = label(plat.toString(), 14, SECONDARY, false);
        sub.setPadding(0, dp(4), 0, 0);
        sub.setLineSpacing(0, 1.3f);
        headTexts.addView(sub);
        TextView sub2 = label("已确认登录 " + loggedIn
                + (notLoggedIn > 0 ? " · 未登录 " + notLoggedIn : "")
                + " · 已打开 " + liveViews.size()
                + (unreadTotal > 0 ? " · 未读 " + unreadTotal : "")
                + "（未打开的账号不猜测登录态）", 13, SECONDARY, false);
        sub2.setPadding(0, dp(4), 0, 0);
        sub2.setLineSpacing(0, 1.3f);
        headTexts.addView(sub2);
        TextView pill = label(multiProfile
                        ? "账号隔离生效 · 每账号独立登录状态"
                        : "共享登录状态 · 本机 WebView 不支持隔离",
                13, multiProfile ? ACCENT_TEXT : WARN_INK, false);
        pill.setPadding(dp(12), 0, dp(12), 0);
        pill.setMinHeight(dp(48)); // tappable: full touch target
        pill.setBackground(pressedBg(multiProfile ? CUSTOM_SOFT : WARN_BG, 999));
        pill.setGravity(Gravity.CENTER);
        pill.setContentDescription("账号隔离状态，点按查看说明");
        LinearLayout.LayoutParams pillLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        pillLp.setMargins(0, dp(12), 0, 0);
        pill.setLayoutParams(pillLp);
        pill.setOnClickListener(v -> showIsolationInfo());
        headTexts.addView(pill);
        head.addView(headTexts, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView headChevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
        head.addView(headChevron, new LinearLayout.LayoutParams(dp(20), dp(20)));
        head.setContentDescription("账号总览，共 " + accounts.size()
                + " 个账号，点按去通讯录管理");
        head.setOnClickListener(v -> showTab(1));
        col.addView(head);

        TextView themeVal = label(themeLabel(), 14, SECONDARY, false);
        TextView fontVal = label(fontLabel(), 14, SECONDARY, false);
        TextView keepVal = label(maxLiveWebViews + " 个", 14, SECONDARY, false);
        TextView storageVal = label("计算中…", 14, SECONDARY, false);
        new Thread(() -> {
            String v = storageSummary();
            uiHandler.post(() -> storageVal.setText(v));
        }).start();

        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_moon, ACCENT, "深色模式", themeVal, v ->
                        choiceDialog("深色模式",
                                new String[]{"跟随系统", "浅色", "深色"},
                                themeIndex(), idx -> {
                                    String[] vals = {"system", "light", "dark"};
                                    prefs.edit().putString("theme", vals[idx]).apply();
                                    recreate();
                                })),
                meCell(R.drawable.ic_text_size, TEAL, "字体大小", fontVal, v ->
                        choiceDialog("字体大小",
                                new String[]{"特小", "小", "标准", "大", "特大"},
                                fontIndex(), idx -> {
                                    float[] vals = {0.85f, 0.92f, 1f, 1.12f, 1.28f};
                                    prefs.edit().putFloat("fontScale", vals[idx]).apply();
                                    recreate();
                                })),
                meCell(R.drawable.ic_filter, ACCENT, "账号排序",
                        label(sortModeLabel(), 14, SECONDARY, false), v ->
                        choiceDialog("账号排序",
                                new String[]{"最近使用", "名称", "平台", "打开次数"},
                                prefs.getInt("sortMode", 0), idx -> {
                                    prefs.edit().putInt("sortMode", idx).apply();
                                    refreshAll();
                                    showTab(3);
                                })),
                meCell(R.drawable.ic_list, ACCENT, "后台保活上限", keepVal, v ->
                        choiceDialog("后台保活上限",
                                new String[]{"1 个（最省内存）", "2 个（推荐）", "3 个（切换更快）"},
                                maxLiveWebViews - 1, idx -> {
                                    maxLiveWebViews = idx + 1;
                                    prefs.edit().putInt("keepaliveCap", maxLiveWebViews).apply();
                                    keepVal.setText(maxLiveWebViews + " 个");
                                    evictOverflow(activeId);
                                    toast("保活上限已设为 " + maxLiveWebViews + " 个账号");
                                })),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_broadcast, ACCENT, "后台保活等级",
                        label(keepAliveLevelLabel(), 14, SECONDARY, false),
                        v -> chooseKeepAliveLevel()),
                meCell(R.drawable.ic_refresh, TEAL, "开机自动保活",
                        label(prefs.getBoolean(KeepAliveService.KEY_BOOT, false)
                                ? "开" : "关", 14, SECONDARY, false),
                        v -> toggleKeepAliveBoot()),
                meCell(R.drawable.ic_health, CORAL, "电池优化豁免",
                        label(batteryExempt() ? "已豁免" : "未豁免",
                                14, SECONDARY, false),
                        v -> batteryGuidance()),
                meCell(R.drawable.ic_bell, TEAL, "通知权限",
                        label(notificationGranted() ? "已允许" : "未允许",
                                14, SECONDARY, false),
                        v -> notificationGuidance()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_storage, ACCENT, "不保留网页缓存",
                        label(noWebCache() ? "开" : "关", 14, SECONDARY, false), v ->
                        dialog().setTitle("不保留网页缓存")
                                .setMessage("开启后网页不写磁盘缓存，退出/切换账号时清除缓存，"
                                        + "缓存不留在手机上；登录状态（Cookie/站点存储）保留。"
                                        + "\n\n代价：每次打开页面都要重新下载，加载稍慢、更耗流量。")
                                .setPositiveButton(noWebCache() ? "关闭" : "开启",
                                        (d, w) -> {
                                            prefs.edit().putBoolean("noWebCache",
                                                    !noWebCache()).apply();
                                            for (WebView view : liveViews.values())
                                                applyCacheSettings(view);
                                            if (noWebCache()) clearWebCacheNow();
                                            showTab(3);
                                        })
                                .setNegativeButton("取消", null).show()),
                meCell(R.drawable.ic_folder, TEAL, "缓存与数据占用", storageVal, v ->
                        storageMenu(storageVal)),
                meCell(R.drawable.ic_health, ACCENT, "额度检测诊断",
                        label(quotaDiagnosticsSummary(), 14, SECONDARY, false),
                        v -> showQuotaDiagnostics()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_update, CORAL, "检查更新",
                        label("当前 " + APP_VERSION, 14, SECONDARY, false),
                        v -> updateManager.checkForUpdates()),
                meCell(R.drawable.ic_history, TEAL, "更新日志", null,
                        v -> showChangelog()),
                meCell(R.drawable.ic_info, SECONDARY, "关于 AI Pro", null,
                        v -> showAbout()),
                meCell(R.drawable.ic_file, SECONDARY, "开源许可", null, v -> dialog()
                        .setTitle("开源许可")
                        .setMessage("AI Pro基于 Uki1206/muse-desk（MIT License）优化，"
                                + "参考 ldjx7/multi-agent-account-manager（Apache-2.0）的多账号模式，"
                                + "未复制其代码。界面模式参考微信/QQ 的信息架构，不含其商标与素材。")
                        .setPositiveButton("知道了", null).show()),
        }));
        View bottomPad = new View(this);
        col.addView(bottomPad, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(24)));
        return page;
    }

    private String themeLabel() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? "深色" : "light".equals(t) ? "浅色" : "跟随系统";
    }

    private int themeIndex() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? 2 : "light".equals(t) ? 1 : 0;
    }

    private String fontLabel() {
        String[] labels = {"特小", "小", "标准", "大", "特大"};
        return labels[fontIndex()];
    }

    private int fontIndex() {
        float[] vals = {0.85f, 0.92f, 1f, 1.12f, 1.28f};
        int best = 2;
        for (int i = 0; i < vals.length; i++) {
            if (Math.abs(vals[i] - fontScale) < Math.abs(vals[best] - fontScale)) best = i;
        }
        return best;
    }

    private interface ChoiceCallback { void onChoice(int idx); }

    private void choiceDialog(String title, String[] options, int checked,
                              ChoiceCallback cb) {
        if (options == null || options.length == 0) return;
        checked = Math.max(0, Math.min(options.length - 1, checked));
        dialog()
                .setTitle(title)
                .setSingleChoiceItems(options, checked, (d, which) -> {
                    d.dismiss();
                    cb.onChoice(which);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private long dirSize(File f) {
        if (f == null || !f.exists()) return 0;
        if (f.isFile()) return f.length();
        long total = 0;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) total += dirSize(k);
        return total;
    }

    private String formatBytes(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format(Locale.ROOT, "%.1f KB", bytes / 1024f);
        return String.format(Locale.ROOT, "%.1f MB", bytes / 1024f / 1024f);
    }

    private String storageSummary() {
        long total = dirSize(getCacheDir()) + dirSize(getFilesDir())
                + dirSize(new File(getDataDir(), "app_webview"));
        return formatBytes(total);
    }


    // ------------------------------------------------------ cache hygiene
    // Why cache grew: every account has its own WebView profile, and each
    // AI site ships MBs of JS; HTTP/code/GPU caches duplicate per profile
    // (20+ platforms). Plus update APKs and full-res camera/screenshot
    // files were never deleted. Login state (cookies/storage) is NOT
    // cache and is never touched here.
    private static final long WEB_CACHE_AUTO_CLEAN_BYTES = 300L * 1024 * 1024;
    private static final long TEMP_CAP_BYTES = 50L * 1024 * 1024;
    private static final String[] WEB_CACHE_DIR_NAMES = {
            "Cache", "Code Cache", "GPUCache", "DawnCache", "GrShaderCache",
            "ShaderCache", "CacheStorage"};

    private boolean noWebCache() {
        return prefs == null || prefBool("noWebCache", true);
    }

    /** LOAD_NO_CACHE + no app cache when 不保留网页缓存 is on (default).
     *  Cookies/localStorage (login) are storage, not cache: untouched. */
    private void applyCacheSettings(WebView w) {
        try {
            WebSettings st = w.getSettings();
            st.setCacheMode(noWebCache()
                    ? WebSettings.LOAD_NO_CACHE : WebSettings.LOAD_DEFAULT);
            try { // removed in API 34; reflective for older WebViews
                st.getClass().getMethod("setAppCacheEnabled", boolean.class)
                        .invoke(st, false);
            } catch (Exception ignored2) { }
        } catch (Exception ignored) { }
    }

    /** Clear web cache now (live views + on-disk cache dirs only). */
    private void clearWebCacheNow() {
        for (WebView v : liveViews.values()) {
            try { v.clearCache(true); } catch (Exception ignored) { }
        }
        new Thread(() -> {
            deleteWebViewCacheDirs(new File(getDataDir(), "app_webview"));
            deleteChildren(new File(getCacheDir(), "updates"));
        }).start();
    }

    private void pruneCacheAsync() {
        new Thread(() -> {
            try {
                // Installed update packages are dead weight after launch.
                deleteChildren(new File(getCacheDir(), "updates"));
                pruneTempDir(new File(getCacheDir(), "camera"));
                pruneTempDir(new File(getCacheDir(), "screenshots"));
                long webCache = webViewCacheBytes();
                if (noWebCache() || webCache > WEB_CACHE_AUTO_CLEAN_BYTES) {
                    // Deleting cache dirs under a running WebView can
                    // corrupt its profile; clearCache is the safe path
                    // while views are live, disk sweep only when none are.
                    if (liveViews.isEmpty()) {
                        deleteWebViewCacheDirs(
                                new File(getDataDir(), "app_webview"));
                    }
                    uiHandler.post(() -> {
                        for (WebView v : liveViews.values()) v.clearCache(true);
                    });
                }
            } catch (Exception ignored) { }
        }).start();
    }

    private void deleteChildren(File dir) {
        File[] kids = dir == null ? null : dir.listFiles();
        if (kids != null) for (File k : kids) deleteRecursive(k);
    }

    /** Temp files: drop >24h old, then oldest-first until under cap. */
    private void pruneTempDir(File dir) {
        File[] kids = dir == null ? null : dir.listFiles();
        if (kids == null) return;
        long cutoff = System.currentTimeMillis() - 24L * 3600 * 1000;
        java.util.List<File> kept = new java.util.ArrayList<>();
        long total = 0;
        for (File k : kids) {
            if (k.isFile() && k.lastModified() < cutoff) k.delete();
            else { kept.add(k); total += dirSize(k); }
        }
        kept.sort((a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File k : kept) {
            if (total <= TEMP_CAP_BYTES) break;
            long sz = dirSize(k);
            deleteRecursive(k);
            total -= sz;
        }
    }

    private long webViewCacheBytes() {
        return webCacheBytesIn(new File(getDataDir(), "app_webview"));
    }

    private long webCacheBytesIn(File f) {
        if (f == null || !f.exists()) return 0;
        if (f.isDirectory()) {
            for (String name : WEB_CACHE_DIR_NAMES) {
                if (name.equals(f.getName())) return dirSize(f);
            }
            long total = 0;
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) total += webCacheBytesIn(k);
            return total;
        }
        return 0;
    }

    private void deleteWebViewCacheDirs(File f) {
        if (f == null || !f.isDirectory()) return;
        for (String name : WEB_CACHE_DIR_NAMES) {
            if (name.equals(f.getName())) { deleteChildren(f); return; }
        }
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteWebViewCacheDirs(k);
    }

    /** 存储分析: category breakdown computed off the main thread. */
    private void storageMenu(TextView valueView) {
        toast("正在分析存储…");
        new Thread(() -> {
            long updates = dirSize(new File(getCacheDir(), "updates"));
            long temp = dirSize(new File(getCacheDir(), "camera"))
                    + dirSize(new File(getCacheDir(), "screenshots"));
            long cache = dirSize(getCacheDir());
            long avatars = dirSize(new File(getFilesDir(), "avatars"));
            long files = dirSize(getFilesDir());
            long webview = dirSize(new File(getDataDir(), "app_webview"));
            long webCache = webViewCacheBytes();
            long total = cache + files + webview;
            StringBuilder sb = new StringBuilder();
            sb.append("总占用：").append(formatBytes(total)).append("\n\n");
            sb.append("网页缓存（每账号独立配置叠加，可清）：").append(formatBytes(webCache))
              .append("（").append(Features18.percentOf(webCache, total)).append("%）\n");
            sb.append("网页数据（登录态/站点存储，勿清）：")
              .append(formatBytes(Math.max(0, webview - webCache))).append("\n");
            sb.append("应用缓存：").append(formatBytes(cache)).append("\n");
            sb.append("· 更新包：").append(formatBytes(updates)).append("\n");
            sb.append("· 拍摄/截图临时：").append(formatBytes(temp)).append("\n");
            sb.append("· 其它缓存：")
              .append(formatBytes(Math.max(0, cache - updates - temp))).append("\n");
            sb.append("头像缓存：").append(formatBytes(avatars)).append("\n");
            sb.append("账号/笔记数据：").append(formatBytes(Math.max(0, files - avatars)))
              .append("\n\n各账号头像：\n");
            File avatarDir = new File(getFilesDir(), "avatars");
            for (Account a : accounts) {
                long sz = a.avatarFile == null ? 0
                        : dirSize(new File(avatarDir, a.avatarFile));
                sb.append("· ").append(displayName(a)).append("：")
                  .append(sz > 0 ? formatBytes(sz) : "未同步").append("\n");
            }
            sb.append("\n清除缓存不会退出登录；清除头像缓存后下次打开对话会重新同步。");
            uiHandler.post(() -> {
                if (!activityAlive()) return;
                dialog()
                    .setTitle("存储分析")
                    .setMessage(sb.toString())
                    .setPositiveButton("清除缓存", (d, w) -> {
                        for (WebView view : liveViews.values()) view.clearCache(true);
                        new Thread(() -> {
                            deleteChildren(new File(getCacheDir(), "updates"));
                            deleteChildren(new File(getCacheDir(), "camera"));
                            deleteChildren(new File(getCacheDir(), "screenshots"));
                            deleteWebViewCacheDirs(
                                    new File(getDataDir(), "app_webview"));
                            String v = storageSummary();
                            uiHandler.post(() -> {
                                valueView.setText(v);
                                toast("缓存已清除");
                            });
                        }).start();
                    })
                    .setNeutralButton("清除头像缓存", (d, w) -> {
                        for (Account a : accounts) clearAvatarCache(a);
                        saveAccounts();
                        valueView.setText(storageSummary());
                        refreshAll();
                        toast("头像缓存已清除，打开对话后重新获取一次");
                    })
                    .setNegativeButton("关闭", null)
                    .show();
            });
        }).start();
    }

    private void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) deleteRecursive(k);
        }
        f.delete();
    }

    private void showChangelog() {
        dialog()
                .setTitle("更新日志 · " + APP_VERSION)
                .setMessage("1.9.6：开屏不再自动弹安全模式（窗口设置容错、连续两次启动失败才进安全模式且静默）；额度修复——列表后台检测改在 UI 线程读账号 Cookie（此前子线程读不到原生账号登录态，导入账号显示的是叠号带过来的额度快照），失败自动重试。\n\n1.9.5：图标统一 Lucide 描边风格，修复搜索/加号/发现等图标被裁切（圆弧中心写错超视口），底栏选中只变色无点击动画；发现页新增「从叠号导入」入口；额度后台全账号自动检测（不用逐个打开），原生请求改桌面 Chrome UA 与 client hints 对齐，健康账号显示额度充足。\n\n1.9.4：修复安卓打开账号时屏幕闪烁（去掉 WebView 容器动画、打开时不再重复套用深色主题/清缓存/重算边距）；Muse 页面底部自带导航栏隐藏（应用内已有导航，不再遮挡输入区）。\n\n1.9.3：安卓底部不再被手势条遮挡（多通道导航栏 inset+兜底间隙）、点按不再抖动（键盘动画 deferring、唤醒不再合成 resize/transform、聊天中不重建隐藏列表）；额度按叠号源码对齐（已知订阅 action 优先、完整请求头、登录校验、多域名 Cookie、无限/用尽/附加额度解析），桌面同步；修复桌面设置备份密码无法输入（弹窗打开时键盘焦点交还界面、快捷键不再抢输入框）。\n\n1.9.2：修复叠号导入——「导入配置 JSON」选到 .maam 会自动识别并增量合并（不再报缺少 accounts 数组），嵌套包装/snake_case/账号对象表/字符串化 JSON/信封变体均可导入，安卓加密备份入口同样自动识别；修复启动崩溃——崩溃日志落盘、上次启动异常时进入安全模式（跳过恢复/保活/自动同步，不再反复闪退），保活服务先进入前台避免系统强杀。\n\n1.9.1：额度原生直连——用账号自己的 Cookie 直连 Muse 订阅接口/Hark 账单汇总（桌面另含 ChatGPT backend-api），不再只靠页面探针，诊断显示来源与已试接口；Hark 登录推荐从真实浏览器导入 Cookie（引导入口）或邮箱密码。\n\n1.9.0：Google 登录被拦截时给出邮箱密码/系统浏览器+Cookie导入/Cookie导入三条出路；额度探针增强+诊断，副标题显示未知原因。\n\n1.8.9：全量 QA 与稳定性——未读角标对标微信、深色模式网页区全黑、编辑朋友表单对齐、安卓底栏不再被系统导航栏遮挡、Hark Cloudflare 验证兼容、Windows 通行密钥弹窗抑制、三端同步简化（地址+令牌+同步密码，保存即同步）与登录状态自动同步、叠号 .maam 数据导入、性能防冻结、应用内更新可靠性（Release 资产齐全才发布）、新增相机/麦克风运行时权限（网页语音/视频时申请）。Mac 从旧版升级需手动下载 dmg 装一次，之后可自动更新。\n\n1.8.8：UI 细节全面打磨——三端对话框/页面间距对齐、字阶、输入框与按钮统一，编辑朋友表单重排（标签与说明分层、开关样式、粘性底栏），安卓对话框新主题（圆角/按钮/字号）、未读角标对比度达标、分割线与页边距统一；额度做实（设置→用量数据探针，显示剩余%与重置时间）；NAS 根页面免令牌友好设置页。\n\n1.8.7：核心精简与三端同步——删花里胡哨功能与通知中心、形象首次登录只取一次且静默、消息未读提醒、打开账号即显示、缓存默认不留机、我页总览、消息页＋恢复、额度副标题、手机群聊、Gemini兼容、新图标；NAS同步（飞牛WebDAV/.fpk服务）同步账号/模板/笔记本/设置与可选登录状态，三端免重复登录；后台保活加强（安卓前台服务/桌面托盘防挂起）。\n\n1.8.6：修复安卓 CI 图标检查路径错误导致 APK 未附到 Release；缓存治理——启动自动清理更新包/过期拍摄截图、网页缓存超 300MB 自动清理、存储分析分项显示。\n\n1.8.5：桌面收藏夹也删除（与安卓一致），工具箱收敛为四页签。\n\n1.8.4：功能精简——删除摇一摇切号、头像框、无痕模式、阅读模式、剪贴板历史、收藏夹、通知中心、使用统计、智能切号、技能·MCP共享中心、半成品英文界面等无用/重复功能，发现页与聊天＋面板更清爽；核心多账号、上传、头像同步、模板、备份保留。\n\n1.8.3：修复头像同步误抓附件文件图标（MD/PDF 等）与会话标题覆盖账号形象/名称；头像与名称候选可信度评分，弱候选不再覆盖已有形象。\n\n1.8.2：修复 19 个图标不显示（矢量 pathData 属性写错，设置中心/搜索/上传等图标缺失），全量图标审计+回归检查。\n\n1.8.1：UI 深度打磨——发现页 4×4 重组+实时计数、28 个新语义图标、弹窗跟随应用主题、表单统一、对比度 AA、聊天加载进度；桌面修复设置中心空白页、mac 红绿灯重叠、命令面板滚动、键盘可达。\n\n1.8.0：新增 42 项功能——Prompt 模板库/快捷短语/收藏夹/剪贴板历史/全局搜索/标签分组/账号备注/批量管理/账号排序/头像框颜色/桌面 UA/无痕账号/页面缩放/阅读模式/页内查找/对话导出/截图分享/总结本页/翻译选中/账号提醒/深链 aipro:// /桌面快捷方式/定时深色/屏幕常亮/声音触感/摇一摇切号/配置导入导出/备份提醒/诊断信息/新手引导/中英切换/账号列表导出/分享账号/双击回顶/每账号清缓存/使用统计/账号健康中心/网络诊断/存储分析/通知中心/最近文件/无障碍描述。\n\n1.7.3：头像改为登录后自动获取（未登录不误抓、不覆盖缓存）；全面对标微信 39 项偏差修复。\n\n1.7.2：UI 设计评审修复（对比度达标、按压态、48dp 触控、顶栏图标尺寸、字阶与动效收敛）。\n\n1.7.1：独立审计修复（版本号统一、平台命名、头像文档起始注入、下载与权限、渲染崩溃恢复）；补齐叠号功能（智能切号/总览/笔记本/群发提问/登录检查/Cookie多格式导入/发现页管理）；全面对标微信规格（中性灰阶+蓝色系）。\n\n1.7.0：聊天「＋」面板改为相册/拍摄/文件上传并打通 WebView 文件选择；"
                        + "头像多策略自动同步与诊断；「我」改为设置中心并全面去重；"
                        + "图标统一为线性图标。\n\n"
                        + "1.6.3：统一发布签名，修复在线升级签名冲突。\n"
                        + "1.6.2：全面微信模式 + 蓝色系 + 简约图标。\n"
                        + "1.6.1：微信/QQ 好友模式 UI。\n"
                        + "1.6.0：Hark 多账号、GitHub 更新、加密备份。")
                .setPositiveButton("知道了", null)
                .show();
    }

    // -------------------------------------- encrypted account backup

    private static final int REQ_BACKUP_EXPORT = 61;
    private static final int REQ_BACKUP_IMPORT = 62;
    private String pendingBackupPassword;

    private void promptBackupPassword(boolean export) {
        EditText input = formInput("备份密码（至少 8 位）", false);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        AlertDialog backupDialog = dialog()
                .setTitle(export ? "导出加密备份" : "导入加密备份")
                .setMessage(export
                        ? "备份只含账号列表与备注（不含登录 Cookie）。密码丢失无法恢复。"
                        : "导入会合并备份中的账号（同 id 跳过），登录状态需重新登录。")
                .setView(dialogForm(input))
                .setPositiveButton("继续", null)
                .setNegativeButton("取消", null)
                .create();
        // Override after show so a short password keeps the dialog
        // (and the typed input) instead of dismissing into a toast.
        backupDialog.setOnShowListener(d -> backupDialog
                .getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String pw = input.getText().toString();
                    if (pw.length() < 8) {
                        toast("备份密码至少 8 位");
                        return;
                    }
                    pendingBackupPassword = pw;
                    Intent i = export
                            ? new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            : new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.setType("application/json");
                    if (export) {
                        i.putExtra(Intent.EXTRA_TITLE, "mh-backup.json");
                    } else {
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                    }
                    try {
                        startActivityForResult(i,
                                export ? REQ_BACKUP_EXPORT : REQ_BACKUP_IMPORT);
                        backupDialog.dismiss();
                    } catch (Exception e) {
                        pendingBackupPassword = null;
                        toast("无法打开文件选择器");
                    }
                }));
        backupDialog.show();
    }

    private String encryptBackup(String plain, String password) throws Exception {
        byte[] salt = new byte[16];
        byte[] iv = new byte[12];
        java.security.SecureRandom rnd = new java.security.SecureRandom();
        rnd.nextBytes(salt);
        rnd.nextBytes(iv);
        javax.crypto.SecretKeyFactory f =
                javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        byte[] key = f.generateSecret(new javax.crypto.spec.PBEKeySpec(
                password.toCharArray(), salt, 120_000, 256)).getEncoded();
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.ENCRYPT_MODE,
                new javax.crypto.spec.SecretKeySpec(key, "AES"),
                new javax.crypto.spec.GCMParameterSpec(128, iv));
        byte[] data = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        JSONObject o = new JSONObject();
        o.put("format", "mh-encrypted-backup");
        o.put("version", 1);
        o.put("kdf", "pbkdf2-sha256-120k");
        o.put("salt", Base64.encodeToString(salt, Base64.NO_WRAP));
        o.put("iv", Base64.encodeToString(iv, Base64.NO_WRAP));
        o.put("data", Base64.encodeToString(data, Base64.NO_WRAP));
        return o.toString(2);
    }

    private String decryptBackup(String envelope, String password) throws Exception {
        JSONObject o = new JSONObject(envelope);
        if (!"mh-encrypted-backup".equals(o.optString("format"))) {
            throw new IllegalArgumentException("不是 AI Pro加密备份文件");
        }
        byte[] salt = Base64.decode(o.getString("salt"), Base64.DEFAULT);
        byte[] iv = Base64.decode(o.getString("iv"), Base64.DEFAULT);
        byte[] data = Base64.decode(o.getString("data"), Base64.DEFAULT);
        javax.crypto.SecretKeyFactory f =
                javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        byte[] key = f.generateSecret(new javax.crypto.spec.PBEKeySpec(
                password.toCharArray(), salt, 120_000, 256)).getEncoded();
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.DECRYPT_MODE,
                new javax.crypto.spec.SecretKeySpec(key, "AES"),
                new javax.crypto.spec.GCMParameterSpec(128, iv));
        return new String(c.doFinal(data), StandardCharsets.UTF_8);
    }

    private void handleBackupResult(int requestCode, Uri uri) {
        String password = pendingBackupPassword;
        pendingBackupPassword = null;
        if (password == null) return;
        flushSaveAccounts(); // export reads accounts.json from disk
        new Thread(() -> {
            try {
                if (requestCode == REQ_BACKUP_EXPORT) {
                    File f = new File(getFilesDir(), "accounts.json");
                    String plain = f.exists()
                            ? readAll(new FileInputStream(f)) : "{\"accounts\":[]}";
                    String env = encryptBackup(plain, password);
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new java.io.IOException("无法写入");
                        out.write(env.getBytes(StandardCharsets.UTF_8));
                    }
                    uiHandler.post(() -> {
                        prefs.edit().putLong("lastBackupAt", System.currentTimeMillis()).apply();
                        toast("加密备份已导出");
                    });
                } else {
                    String env = readAll(
                            getContentResolver().openInputStream(uri),
                            MaamImport.MAX_TEXT_CHARS);
                    // A 叠号 file picked in the generic backup picker
                    // merges as a maam import (password = 叠号 sync
                    // passphrase) instead of failing as a bad backup.
                    if (MaamImport.looksLikeMaam(env)) {
                        JSONObject payload = new JSONObject(
                                MaamImport.resolvePayloadJson(env, password));
                        uiHandler.post(() -> applyMaamPayload(payload));
                        return;
                    }
                    String plain = decryptBackup(env, password);
                    JSONObject root = new JSONObject(plain);
                    JSONArray arr = root.optJSONArray("accounts");
                    // Apply on the UI thread: accounts is UI-owned state.
                    uiHandler.post(() -> {
                        int added = 0;
                        if (arr != null) {
                            for (int i = 0; i < arr.length(); i++) {
                                JSONObject o = arr.optJSONObject(i);
                                if (o == null) continue;
                                String id = o.optString("id", "").trim();
                                if (id.isEmpty() || id.length() > 128
                                        || findAccount(id) != null) continue;
                                String platform = o.optString("platform", "muse");
                                if (!isKnownPlatform(platform)) platform = "muse";
                                String name = o.optString("name", "好友").trim();
                                if (name.isEmpty()) name = "好友";
                                if (name.length() > 64) name = name.substring(0, 64);
                                Account a = new Account(id, name, platform,
                                        "custom".equals(platform)
                                                ? sanitizeCustomUrl(
                                                        o.optString("url", ""))
                                                : "");
                                a.pinned = o.optBoolean("pinned", false);
                                readAccountExtras(a, o);
                                accounts.add(a);
                                added++;
                            }
                        }
                        saveAccounts();
                        refreshAll();
                        toast("已导入 " + added + " 个账号，需重新登录");
                    });
                }
            } catch (Exception e) {
                uiHandler.post(() -> toast(e instanceof IllegalArgumentException
                        && e.getMessage() != null
                        ? e.getMessage()
                        : "备份操作失败：密码错误或文件损坏（叠号 .maam 请用"
                        + "「从叠号导入」并填同步口令）"));
            }
        }).start();
    }

    // -------------------------------------- 叠号 (.maam) import

    private static final int REQ_MAAM_IMPORT = 63;
    private String pendingMaamPassword;

    private void promptMaamImport() {
        EditText input = formInput("叠号同步口令（明文 JSON 可留空）", false);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        dialog()
                .setTitle("从叠号导入")
                .setMessage("选择叠号导出的 .maam 加密备份（填同步口令）或明文 JSON。"
                        + "增量合并账号、Cookie 登录态、群聊记录、笔记与模板，"
                        + "不删除现有数据。安卓不支持每账号代理，代理配置不会应用"
                        + "（桌面端导入可用）。")
                .setView(dialogForm(input))
                .setPositiveButton("选择文件", (d, w) -> {
                    pendingMaamPassword = input.getText().toString();
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "application/json", "text/plain",
                            "application/octet-stream"});
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    try {
                        startActivityForResult(i, REQ_MAAM_IMPORT);
                    } catch (Exception e) {
                        pendingMaamPassword = null;
                        toast("无法打开文件选择器");
                    }
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void handleMaamResult(Uri uri) {
        String password = pendingMaamPassword;
        pendingMaamPassword = null;
        new Thread(() -> {
            try {
                String text = readAll(
                        getContentResolver().openInputStream(uri),
                        MaamImport.MAX_TEXT_CHARS);
                // Tolerant resolve: nested wrappers, stringified JSON,
                // snake_case, accounts map/array, alternate envelope
                // fields and base64url all land as canonical payload.
                JSONObject payload = new JSONObject(
                        MaamImport.resolvePayloadJson(text, password));
                uiHandler.post(() -> applyMaamPayload(payload));
            } catch (IllegalArgumentException e) {
                uiHandler.post(() -> toast(e.getMessage()));
            } catch (Exception e) {
                uiHandler.post(() -> toast(
                        "叠号导入失败：文件损坏或格式不对，请确认是叠号导出的"
                        + " .maam（填同步口令）或明文 JSON"));
            }
        }).start();
    }

    /**
     * Incremental merge of a 叠号 payload on the UI thread (accounts is
     * UI-owned state). Deterministic maam-* ids update in place; local
     * custom name/avatar survive; cookies go only into each account's
     * isolated profile, filtered to the platform's domains.
     */
    private void applyMaamPayload(JSONObject payload) {
        int added = 0, updated = 0, skipped = 0;
        int cookieAccounts = 0, cookieCount = 0, proxiesSkipped = 0;
        Map<String, String> nameBySourceKey = new HashMap<>();
        Map<String, JSONObject> customProviders = new HashMap<>();
        JSONArray cps = payload.optJSONArray("customProviders");
        if (cps != null) {
            for (int i = 0; i < cps.length(); i++) {
                JSONObject cp = cps.optJSONObject(i);
                if (cp != null && !cp.optString("id").isEmpty()) {
                    customProviders.put(cp.optString("id"), cp);
                }
            }
        }
        JSONObject accountCookies = payload.optJSONObject("accountCookies");
        JSONArray arr = payload.optJSONArray("accounts");
        long nowSec = System.currentTimeMillis() / 1000L;
        if (arr != null) {
            for (int i = 0; i < arr.length() && i < 500; i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) { skipped++; continue; }
                String providerId = o.optString("providerId", "")
                        .trim().toLowerCase(Locale.ROOT);
                String uuid = o.optString("uuid", "").trim();
                JSONObject cp = customProviders.get(providerId);
                String[] mapped = MaamImport.platformFor(providerId,
                        cp == null ? "" : cp.optString("entryUrl", ""));
                if (uuid.isEmpty() || mapped == null) { skipped++; continue; }
                String alias = o.optString("alias", "").trim();
                if (alias.length() > 64) alias = alias.substring(0, 64);
                String name = alias.isEmpty()
                        ? "叠号导入 " + (i + 1) : alias;
                nameBySourceKey.put(providerId + ":" + uuid, name);
                if (MaamImport.isUsableProxy(o.optString("proxyUrl", ""))
                        || !o.optString("proxyPoolId", "").isEmpty()) {
                    proxiesSkipped++;
                }
                String id = MaamImport.accountId(providerId, uuid);
                Account a = findAccount(id);
                if (a == null) {
                    a = new Account(id, name, mapped[0], mapped[1]);
                    a.tags = "叠号导入";
                    accounts.add(a);
                    added++;
                } else {
                    if (a.customName == null || a.customName.isEmpty()) {
                        a.name = name;
                    }
                    a.platform = mapped[0];
                    a.url = mapped[1];
                    updated++;
                }
                String quota = o.optString("quotaText", "").trim();
                if (!quota.isEmpty()) {
                    a.quotaText = quota.length() > 120
                            ? quota.substring(0, 120) : quota;
                }
                String timezone = o.optString("timezone", "").trim();
                if (!timezone.isEmpty()
                        && (a.note == null || a.note.isEmpty())) {
                    a.note = "叠号时区：" + timezone;
                }
                JSONArray cookies = accountCookies == null ? null
                        : accountCookies.optJSONArray(providerId + ":" + uuid);
                if (cookies != null && cookies.length() > 0) {
                    int count = applyMaamCookies(a, cookies, nowSec);
                    if (count > 0) cookieAccounts++;
                    cookieCount += count;
                }
            }
        }
        int prompts = mergeMaamPrompts(payload.optJSONArray("promptTemplates"));
        int notes = appendMaamNotes(payload, nameBySourceKey);
        saveAccounts();
        refreshAll();
        StringBuilder msg = new StringBuilder("叠号导入完成：新增 ")
                .append(added).append(" 个账号");
        if (updated > 0) msg.append("，更新 ").append(updated).append(" 个");
        if (cookieCount > 0) {
            msg.append("，恢复 ").append(cookieAccounts)
                    .append(" 个账号登录态（").append(cookieCount)
                    .append(" 条 Cookie）");
        }
        if (notes > 0) msg.append("，笔记/群聊记录 ").append(notes).append(" 条");
        if (prompts > 0) msg.append("，模板 ").append(prompts).append(" 条");
        if (proxiesSkipped > 0) {
            msg.append("；").append(proxiesSkipped)
                    .append(" 个代理未应用（安卓不支持每账号代理）");
        }
        if (skipped > 0) {
            msg.append("；").append(skipped)
                    .append(" 个账号未导入（API/CLI 或未知平台）");
        }
        toast(msg.toString());
    }

    private int applyMaamCookies(Account a, JSONArray cookies, long nowSec) {
        List<String> allowed = allowedCookieDomains(a);
        CookieManager cm = cookieManagerFor(a);
        cm.setAcceptCookie(true);
        int count = 0;
        for (int i = 0; i < cookies.length()
                && count < SessionSync.MAX_COOKIES; i++) {
            JSONObject c = cookies.optJSONObject(i);
            if (c == null) continue;
            String domain = c.optString("domain", "")
                    .trim().toLowerCase(Locale.ROOT);
            if (!SessionSync.domainAllowed(domain, allowed)) continue;
            String name = SessionSync.sanitizeCookieField(c.optString("name"));
            String value = SessionSync.sanitizeCookieField(c.optString("value"));
            if (name.isEmpty() || value.isEmpty()
                    || name.length() > SessionSync.MAX_NAME
                    || value.length() > SessionSync.MAX_VALUE) {
                continue;
            }
            long maxAge = c.optLong("maxAgeSecs", -1);
            if (maxAge == 0) continue;
            long expires = maxAge > 0 ? nowSec + maxAge : 0;
            String path = c.optString("path", "/");
            if (!path.startsWith("/")) path = "/";
            String host = domain.startsWith(".")
                    ? domain.substring(1) : domain;
            cm.setCookie("https://" + host + path,
                    SessionSync.cookieSetString(name, value, domain, path,
                            SessionSync.clampExpires(expires, nowSec),
                            c.optBoolean("secure", true),
                            c.optBoolean("httpOnly", false),
                            c.optString("sameSite", "")));
            count++;
        }
        if (count > 0) {
            cm.flush();
            profileSyncStates.put(a.id, LoginState.State.UNKNOWN);
            WebView view = liveViews.get(a.id);
            if (view != null) view.loadUrl(a.homeUrl());
        }
        return count;
    }

    private int mergeMaamPrompts(JSONArray incoming) {
        if (incoming == null) return 0;
        JSONArray local = templates();
        java.util.Set<String> titles = new java.util.HashSet<>();
        for (int i = 0; i < local.length(); i++) {
            JSONObject t = local.optJSONObject(i);
            if (t != null) titles.add(t.optString("title"));
        }
        int added = 0;
        for (int i = 0; i < incoming.length() && i < 500; i++) {
            JSONObject p = incoming.optJSONObject(i);
            if (p == null) continue;
            String title = p.optString("title", "").trim();
            String body = p.optString("content", "");
            if (title.isEmpty() || body.trim().isEmpty()
                    || titles.contains(title)) {
                continue;
            }
            try {
                local.put(new JSONObject().put("title", title)
                        .put("body", body));
                titles.add(title);
                added++;
            } catch (Exception ignored) { }
        }
        if (added > 0) saveJsonArrayPref("templates18", local);
        return added;
    }

    /**
     * Notes + group chats land in the global notebook (notes.md) under
     * a marker comment per source id, so re-import does not duplicate.
     * AI Pro group chat is an ephemeral broadcast; history lives here.
     */
    private int appendMaamNotes(JSONObject payload,
                                Map<String, String> nameBySourceKey) {
        StringBuilder additions = new StringBuilder();
        int count = 0;
        String existing = "";
        try {
            if (notesFile().exists()) {
                existing = readAll(new FileInputStream(notesFile()),
                        MaamImport.MAX_TEXT_CHARS);
            }
        } catch (Exception ignored) { }
        JSONArray notes = payload.optJSONArray("notes");
        if (notes != null) {
            for (int i = 0; i < notes.length() && i < 1000; i++) {
                JSONObject n = notes.optJSONObject(i);
                if (n == null) continue;
                String marker = "<!-- maam-note:"
                        + n.optString("id", "note-" + i) + " -->";
                if (existing.contains(marker)) continue;
                String title = n.optString("title", "").trim();
                String body = n.optString("content", "");
                if (title.isEmpty() && body.trim().isEmpty()) continue;
                additions.append("\n\n").append(marker).append("\n## ")
                        .append(title.isEmpty() ? "叠号笔记" : title)
                        .append("\n\n").append(body);
                count++;
            }
        }
        JSONArray groups = payload.optJSONArray("groupChats");
        if (groups != null) {
            for (int i = 0; i < groups.length() && i < 200; i++) {
                JSONObject g = groups.optJSONObject(i);
                if (g == null) continue;
                String marker = "<!-- maam-group:"
                        + g.optString("id", "group-" + i) + " -->";
                if (existing.contains(marker)) continue;
                additions.append("\n\n").append(marker)
                        .append("\n## 群聊导入：")
                        .append(g.optString("name", "未命名群聊").trim())
                        .append("\n");
                JSONArray members = g.optJSONArray("members");
                if (members != null && members.length() > 0) {
                    additions.append("\n成员：");
                    for (int j = 0; j < members.length(); j++) {
                        JSONObject m = members.optJSONObject(j);
                        if (m == null) continue;
                        if (j > 0) additions.append("、");
                        String key = m.optString("providerId") + ":"
                                + m.optString("uuid");
                        additions.append(nameBySourceKey.containsKey(key)
                                ? nameBySourceKey.get(key) : key);
                    }
                    additions.append("\n");
                }
                String shared = g.optString("sharedContext", "").trim();
                if (!shared.isEmpty()) {
                    additions.append("\n共享上下文：\n").append(shared)
                            .append("\n");
                }
                JSONArray messages = g.optJSONArray("messages");
                if (messages != null) {
                    int from = Math.max(0, messages.length() - 200);
                    for (int j = from; j < messages.length(); j++) {
                        JSONObject m = messages.optJSONObject(j);
                        if (m == null) continue;
                        String content = m.optString("content", "").trim();
                        if (content.isEmpty()) continue;
                        String sender = m.optString("senderName", "").trim();
                        if (sender.isEmpty()) {
                            sender = "user".equals(m.optString("role"))
                                    ? "我" : "AI";
                        }
                        additions.append("\n**").append(sender)
                                .append("**\n\n").append(content).append("\n");
                    }
                }
                count++;
            }
        }
        if (count == 0) return 0;
        try (FileOutputStream out = new FileOutputStream(notesFile(), true)) {
            out.write(additions.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return 0;
        }
        return count;
    }

    private static boolean isKnownPlatform(String platform) {
        for (String id : PLATFORM_IDS) if (id.equals(platform)) return true;
        return false;
    }

    /** Custom-site URL from user/sync/backup input: http(s) + host only. */
    private static String sanitizeCustomUrl(String url) {
        if (url == null) return "";
        String clean = url.trim();
        if (clean.isEmpty() || clean.length() > 2048) return "";
        if (!clean.regionMatches(true, 0, "https://", 0, 8)
                && !clean.regionMatches(true, 0, "http://", 0, 7)) {
            clean = "https://" + clean;
        }
        try {
            Uri uri = Uri.parse(clean);
            String host = uri.getHost();
            if (host == null || host.isEmpty()
                    || uri.getUserInfo() != null) return "";
            int port = uri.getPort();
            if (port == 0 || port > 65535) return "";
            return clean;
        } catch (Exception e) {
            return "";
        }
    }

    private View cellGroup(View[] cells) {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackgroundColor(PAGE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(8), 0, 0); // WeChat 8dp gray groove
        group.setLayoutParams(lp);
        for (int i = 0; i < cells.length; i++) {
            group.addView(cells[i]);
            if (i < cells.length - 1) {
                View d = hairlineView();
                LinearLayout.LayoutParams dlp = (LinearLayout.LayoutParams) d.getLayoutParams();
                dlp.setMargins(dp(64), 0, 0, 0); // starts at cell text edge
                group.addView(d);
            }
        }
        return group;
    }

    /** WeChat settings cell: 56dp, white, icon square, chevron right. */
    private View meCell(int iconRes, int iconColor, String title,
                        TextView valueView, View.OnClickListener action) {
        LinearLayout cell = new LinearLayout(this);
        cell.setOrientation(LinearLayout.HORIZONTAL);
        cell.setGravity(Gravity.CENTER_VERTICAL);
        cell.setBackground(pressedBg(PAGE, 0));
        cell.setPadding(dp(16), 0, dp(16), 0); // chevron edge = 16dp page margin
        cell.setMinimumHeight(dp(56));
        FrameLayout iconHolder = new FrameLayout(this);
        ImageView icon = iconView(iconRes, 26, iconColor);
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(26), dp(26));
        ilp.gravity = Gravity.CENTER;
        iconHolder.addView(icon, ilp);
        cell.addView(iconHolder, new LinearLayout.LayoutParams(dp(32), dp(32)));
        TextView t = label(title, 17, INK, false); // WeChat cell: 17 regular
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        t.setPadding(dp(16), 0, dp(8), 0);
        cell.addView(t, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (valueView != null) {
            valueView.setSingleLine(true);
            valueView.setEllipsize(android.text.TextUtils.TruncateAt.END);
            valueView.setMaxWidth(dp(160)); // storage summary etc. can't squeeze title
            cell.addView(valueView);
            // Keep a11y description in sync when the value changes in place.
            valueView.addTextChangedListener(new TextWatcher() {
                public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
                public void onTextChanged(CharSequence c, int a, int b, int d) {
                    cell.setContentDescription(title + "，" + c);
                }
                public void afterTextChanged(Editable e) { }
            });
        }
        ImageView chevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
        LinearLayout.LayoutParams chLp = new LinearLayout.LayoutParams(dp(20), dp(20));
        chLp.setMargins(dp(8), 0, 0, 0);
        cell.addView(chevron, chLp);
        cell.setContentDescription(valueView != null
                ? title + "，" + valueView.getText() : title);
        cell.setOnClickListener(action);
        return cell;
    }

    private void showIsolationInfo() {
        dialog()
                .setTitle("账号隔离状态")
                .setMessage(multiProfile
                        ? "本机 WebView 支持多配置隔离：每位好友账号使用独立的 WebView 配置，"
                                + "Cookie 与站点存储互不串号。"
                        : "本机 WebView 不支持多配置隔离，账号会共享登录状态。"
                                + "升级 Android System WebView 后可隔离。")
                .setPositiveButton("知道了", null)
                .show();
    }

    private void showAbout() {
        dialog()
                .setTitle("关于 AI Pro")
                .setMessage("版本 " + APP_VERSION + "\n"
                        + "20+ 主流 AI（国际+国内）多账号工作台，每位账号像好友一样独立隔离。\n"
                        + "Hark 的 Google 登录会被内嵌窗口拦截：推荐邮箱密码登录，或在真实浏览器登录后导入 Cookie。\n"
                        + "每账号代理在安卓 WebView 无可靠 per-profile API，请用系统 VPN/代理。")
                .setPositiveButton("知道了", null)
                .show();
    }

    private String filterLabel() {
        if ("intl".equals(platformFilter)) return "国际 AI";
        if ("cn".equals(platformFilter)) return "国内 AI";
        if ("custom".equals(platformFilter)) return "自定义";
        return "全部平台";
    }

    private long lastRefreshAllAt;
    private boolean refreshAllQueued;

    /** Rebuild only the visible list (badge/header are cheap).
     *  The old version rebuilt BOTH the message and contacts lists
     *  (every row + avatar view) from ~40 call sites — reply/quota/
     *  profile callbacks while chatting rebuilt hidden lists too.
     *  Bursts within 60ms collapse into one trailing refresh; the
     *  hidden list refreshes when its tab is shown (showTab). */
    private void refreshAll() {
        long now = System.currentTimeMillis();
        if (now - lastRefreshAllAt < 60) {
            if (!refreshAllQueued) {
                refreshAllQueued = true;
                uiHandler.postDelayed(() -> {
                    refreshAllQueued = false;
                    refreshAllNow();
                }, 60);
            }
            return;
        }
        refreshAllNow();
    }

    private void refreshAllNow() {
        lastRefreshAllAt = System.currentTimeMillis();
        // While chatting the tab lists are hidden; rebuilding them on
        // every quota/profile/reply callback stole main-thread frames
        // (tap jitter). They refresh when shown again (showTab /
        // exitWebView -> refreshAll with inWebView=false).
        if (!inWebView) {
            if (currentTab == 0) refreshMessageList();
            else if (currentTab == 1) refreshContacts();
        }
        updateWebHeader();
        updateTabBadge();
    }

    private void updateTabBadge() {
        if (tabBadge == null) return;
        int total = 0;
        for (Account a : accounts) total += Math.max(0, a.unread);
        tabBadge.setText(total > 99 ? "99+" : String.valueOf(total));
        tabBadge.setVisibility(total > 0 ? View.VISIBLE : View.GONE);
        if (tabLabels[0] != null) {
            tabLabels[0].setContentDescription(
                    total > 0 ? "消息，" + total + " 条未读" : "消息");
        }
    }

    // ------------------------------------------------------ WebView screen

    private View buildWebScreen() {
        LinearLayout screen = new LinearLayout(this);
        screen.setOrientation(LinearLayout.VERTICAL);
        screen.setBackgroundColor(PAGE);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(CANVAS);
        bar.setPadding(dp(4), dp(4), dp(4), dp(4));
        ImageView back = iconButton(R.drawable.ic_back, "返回消息列表");
        back.setOnClickListener(v -> exitWebView());
        bar.addView(back);
        webAvatarHolder = new FrameLayout(this);
        webAvatarHolder.setContentDescription("账号详情");
        webAvatarHolder.setBackground(pressedBg(CANVAS, 8));
        webAvatarHolder.setOnClickListener(v -> {
            Account a = findAccount(activeId);
            if (a != null) showAccountDetail(a);
        });
        bar.addView(webAvatarHolder, new LinearLayout.LayoutParams(dp(48), dp(48)));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.HORIZONTAL);
        titles.setGravity(Gravity.CENTER_VERTICAL);
        titles.setPadding(dp(4), 0, dp(8), 0); // 12dp visual gap from 32dp avatar in its 48dp holder
        webTitle = label("", 17, INK, true);
        webTitle.setContentDescription("账号名（点按查看详情）");
        webTitle.setMinHeight(dp(48));
        webTitle.setGravity(Gravity.CENTER_VERTICAL);
        webTitle.setOnClickListener(v -> {
            Account a = findAccount(activeId);
            if (a != null) showAccountDetail(a);
        });
        webTitle.setSingleLine(true);
        webTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(webTitle, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        webBadge = label("", 11, CORAL, true);
        webBadge.setMinHeight(dp(20));
        webBadge.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.setMargins(dp(8), 0, 0, 0);
        titles.addView(webBadge, blp);
        bar.addView(titles, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView overflow = iconButton(R.drawable.ic_more, "更多操作");
        overflow.setOnClickListener(v -> webOverflowMenu());
        bar.addView(overflow);
        screen.addView(bar);
        screen.addView(hairlineView());

        stage = new FrameLayout(this);
        // WebView area itself: #111 in dark so no light band/flash shows
        // around or before the page paints; PAGE in light.
        stage.setBackgroundColor(isDark ? Color.parseColor("#111111") : PAGE);
        screen.addView(stage, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // Thin loading bar: page loads previously showed a blank white stage.
        webProgress = new android.widget.ProgressBar(
                this, null, android.R.attr.progressBarStyleHorizontal);
        webProgress.setMax(100);
        webProgress.setProgressTintList(
                android.content.res.ColorStateList.valueOf(ACCENT));
        webProgress.setProgressBackgroundTintList(
                android.content.res.ColorStateList.valueOf(HAIRLINE));
        webProgress.setVisibility(View.GONE);
        webProgress.setContentDescription("页面加载中");
        FrameLayout.LayoutParams progLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(2));
        progLp.gravity = Gravity.TOP;
        stage.addView(webProgress, progLp);

        // Chat bottom bar: only the ＋ upload/tools entry (no hint bar;
        // the real composer lives inside the web page above).
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        bottom.setBackgroundColor(TAB_BG);
        webBottomBar = bottom; // bottom padding absorbs the nav-bar inset
        bottom.setPadding(dp(4), dp(4), dp(4), dp(4)); // glyph edge = 16dp, like top bar
        ImageView gridBtn = iconView(R.drawable.ic_plus_circle, 48, SECONDARY);
        gridBtn.setContentDescription("更多功能：相册、拍摄、文件");
        gridBtn.setPadding(dp(12), dp(12), dp(12), dp(12)); // 24dp glyph, same as iconButton
        gridBtn.setBackground(pressedBg(TAB_BG, 12));
        gridBtn.setOnClickListener(v -> showChatGridMenu());
        bottom.addView(gridBtn, new LinearLayout.LayoutParams(dp(48), dp(48)));
        screen.addView(hairlineView());
        screen.addView(bottom);
        return screen;
    }

    private void updateWebHeader() {
        if (webTitle == null) return;
        Account a = findAccount(activeId);
        if (a == null) return;
        webTitle.setText(displayName(a));
        webBadge.setText(a.platformLabel());
        webBadge.setTextColor(badgeTextColor(a));
        webBadge.setBackground(rounded(platformSoft(a), 0, 999));
        webBadge.setPadding(dp(8), dp(2), dp(8), dp(2));
        if (webAvatarHolder != null) {
            webAvatarHolder.removeAllViews();
            View av = avatarView(a, 32, CANVAS);
            FrameLayout.LayoutParams avLp =
                    new FrameLayout.LayoutParams(dp(32), dp(32));
            avLp.gravity = Gravity.CENTER;
            webAvatarHolder.addView(av, avLp);
        }
    }

    private void exitWebView() {
        closeAllPopups();
        inWebView = false;
        webRoot.animate().cancel();
        mainRoot.setVisibility(View.VISIBLE);
        webRoot.animate().translationX(dp(56)).alpha(0.6f).setDuration(200)
                .setInterpolator(new android.view.animation.AccelerateInterpolator())
                .withEndAction(() -> {
                    webRoot.setVisibility(View.GONE);
                    webRoot.setTranslationX(0);
                    webRoot.setAlpha(1f);
                }).start();
        WebView w = liveViews.get(activeId);
        // Do NOT onPause: keepalive views must keep receiving replies
        // for unread detection. Cache does not stay on the phone.
        if (w != null && noWebCache()) {
            try { w.clearCache(true); } catch (Exception ignored) { }
        }
        refreshAll();
    }

    private void webOverflowMenu() {
        Account a = findAccount(activeId);
        if (a != null) accountMenu(a);
    }

    /**
     * WeChat chat ＋ panel: upload first （相册/拍摄/文件）, proper line icons
     * in rounded tiles, secondary actions in the second row.
     */
    private void showChatGridMenu() {
        Account a = findAccount(activeId);
        Dialog dialog = new Dialog(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable sheetBg = new GradientDrawable();
        sheetBg.setColor(TAB_BG);
        float sr = dp(12); // top corners only, like the action sheet
        sheetBg.setCornerRadii(new float[]{sr, sr, sr, sr, 0, 0, 0, 0});
        col.setBackground(sheetBg);
        col.setPadding(dp(16), dp(12), dp(16), dp(24));
        View handle = new View(this); // sheet affordance
        handle.setBackground(rounded(TERTIARY, 0, 999));
        LinearLayout.LayoutParams handleLp = new LinearLayout.LayoutParams(dp(36), dp(4));
        handleLp.gravity = Gravity.CENTER_HORIZONTAL;
        handleLp.setMargins(0, 0, 0, dp(16));
        handle.setLayoutParams(handleLp);
        col.addView(handle);
        int zoom = a == null ? 100 : a.zoomPercent;
        // Upload first, then only page tools with a real job (pruned:
        // 阅读模式/总结本页/翻译选中/收藏本页 were fragile or duplicated
        // zoom, templates and system text selection).
        String[] labels = {"相册", "拍摄", "文件", "刷新",
                "模板短语", "页内查找", "截图", "导出对话",
                "缩小 " + zoom + "%", "放大", "群聊", "返回列表"};
        int[] icons = {R.drawable.ic_image, R.drawable.ic_camera,
                R.drawable.ic_folder, R.drawable.ic_refresh,
                R.drawable.ic_template, R.drawable.ic_search,
                R.drawable.ic_screenshot, R.drawable.ic_share,
                R.drawable.ic_minus_circle, R.drawable.ic_plus_circle,
                R.drawable.ic_group, R.drawable.ic_list};
        Runnable[] actions = {
                () -> triggerPageUpload("image/*"),
                () -> triggerPageUpload("camera"),
                () -> triggerPageUpload("*/*"),
                () -> { WebView w = liveViews.get(activeId); if (w != null) w.reload(); },
                () -> openPromptLibrary(),
                () -> findInPage(),
                () -> screenshotChat(),
                () -> exportConversation(),
                () -> adjustZoom(-1),
                () -> adjustZoom(1),
                () -> groupChat(),
                () -> { showTab(0); exitWebView(); },
        };
        for (int row = 0; row < labels.length / 4; row++) {
            LinearLayout grid = new LinearLayout(this);
            grid.setOrientation(LinearLayout.HORIZONTAL);
            if (row > 0) grid.setPadding(0, dp(16), 0, 0);
            for (int c = 0; c < 4; c++) {
                final int idx = row * 4 + c;
                LinearLayout item = new LinearLayout(this);
                item.setOrientation(LinearLayout.VERTICAL);
                item.setGravity(Gravity.CENTER);
                FrameLayout tile = new FrameLayout(this);
                tile.setBackground(rounded(SEARCH_BG, HAIRLINE, 12)); // white tile needs an edge on #F7F7F7
                ImageView icon = iconView(icons[idx], 28, SECONDARY);
                FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(28), dp(28));
                ilp.gravity = Gravity.CENTER;
                tile.addView(icon, ilp);
                item.addView(tile, new LinearLayout.LayoutParams(dp(56), dp(56)));
                TextView text = label(labels[idx], 12, SECONDARY, false);
                text.setGravity(Gravity.CENTER);
                text.setSingleLine(true);
                text.setPadding(0, dp(8), 0, 0);
                item.addView(text);
                item.setContentDescription(labels[idx]);
                item.setBackground(pressedBg(TAB_BG, 12));
                item.setOnClickListener(v -> { dialog.dismiss(); actions[idx].run(); });
                grid.addView(item, new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            }
            col.addView(grid);
        }
        dialog.setContentView(col);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setGravity(Gravity.BOTTOM);
            window.setWindowAnimations(R.style.BottomSheetAnim);
            window.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(
                    Color.TRANSPARENT)); // rounded sheet corners show through
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT);
        }
        // Base padding matches col.setPadding above; nav/IME inset is
        // added on top so the grid clears the navigation bar.
        applySheetInsets(dialog, col, dp(16), dp(12), dp(16), dp(24));
        dialog.show();
    }

    /**
     * Chat ＋ upload entries: click the page's own file input so the chosen
     * file flows into the Muse/Hark composer. Falls back to clicking an
     * attach/upload button, then to guidance if the page has neither.
     */
    private void triggerPageUpload(String mode) {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        pendingAcceptOverride = mode;
        pendingAcceptAccountId = activeId;
        uiHandler.postDelayed(() -> {
            if (mode.equals(pendingAcceptOverride)) {
                pendingAcceptOverride = null;
                pendingAcceptAccountId = null;
            }
        }, 15000);
        String script = "(function(){try{"
                + "var inputs=[].slice.call(document.querySelectorAll('input[type=file]'));"
                + "if(inputs.length){inputs[inputs.length-1].click();return 'input';}"
                + "var btns=[].slice.call(document.querySelectorAll('button,[role=button]'));"
                + "for(var i=0;i<btns.length;i++){var t=((btns[i].getAttribute('aria-label')||'')+' '+(btns[i].title||'')+' '+(btns[i].textContent||'')).toLowerCase();"
                + "if(/attach|upload|附件|上传|添加文件|add file/.test(t)){btns[i].click();return 'button';}}"
                + "return 'none';}catch(e){return 'error';}})()";
        w.evaluateJavascript(script, value -> {
            String r = value == null ? "" : value.replace("\"", "");
            if ("button".equals(r)) {
                // Attach menu opened in page; retry clicking the file input.
                uiHandler.postDelayed(() -> {
                    WebView w2 = liveViews.get(activeId);
                    if (w2 == null) return;
                    w2.evaluateJavascript(
                            "(function(){var i=document.querySelectorAll('input[type=file]');"
                            + "if(i.length){i[i.length-1].click();return 'input';}return 'none';})()",
                            v2 -> {
                                String r2 = v2 == null ? "" : v2.replace("\"", "");
                                if (!"input".equals(r2)) {
                                    pendingAcceptOverride = null;
                                    toast("请点页面输入框旁的附件/＋按钮选择文件");
                                }
                            });
                }, 700);
            } else if (!"input".equals(r)) {
                pendingAcceptOverride = null;
                toast("当前页面没有上传入口，请点页面输入框旁的附件/＋按钮");
            }
        });
    }

    /** System file/photo/camera chooser backing WebView file inputs. */
    private boolean openFileChooser(ValueCallback<Uri[]> callback,
                                    WebChromeClient.FileChooserParams params) {
        if (filePathCallback != null) filePathCallback.onReceiveValue(null);
        filePathCallback = callback;
        String override = activeId != null
                && activeId.equals(pendingAcceptAccountId)
                ? pendingAcceptOverride : null;
        pendingAcceptOverride = null;
        pendingAcceptAccountId = null;
        boolean cameraOnly = "camera".equals(override)
                || (params != null && params.isCaptureEnabled());
        String[] accept = params != null ? params.getAcceptTypes() : null;
        boolean multiple = params != null
                && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        boolean wantsImage = "image/*".equals(override) || cameraOnly;
        if (!wantsImage && accept != null) {
            for (String t : accept) if (t != null && t.startsWith("image/")) wantsImage = true;
        }
        try {
            Intent cameraIntent = buildCameraIntent();
            if (cameraOnly && cameraIntent == null) {
                filePathCallback = null;
                callback.onReceiveValue(null);
                toast("本机没有可用的相机应用");
                return true;
            }
            if (cameraOnly) {
                startActivityForResult(cameraIntent, REQ_FILE_CHOOSER);
                return true;
            }
            Intent pick;
            if (wantsImage && !" */*".trim().equals(override)
                    && Build.VERSION.SDK_INT >= 33) {
                pick = new Intent(MediaStore.ACTION_PICK_IMAGES);
                if (multiple) pick.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 10);
            } else {
                pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                String type = "*/*";
                if ("image/*".equals(override)) type = "image/*";
                else if (accept != null && accept.length == 1 && accept[0] != null
                        && accept[0].contains("/")) type = accept[0];
                pick.setType(type);
                if (accept != null && accept.length > 1) {
                    pick.putExtra(Intent.EXTRA_MIME_TYPES, accept);
                }
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
            }
            Intent chooser = Intent.createChooser(pick,
                    wantsImage ? "选择图片" : "选择文件");
            if (wantsImage && cameraIntent != null) {
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS,
                        new Intent[]{cameraIntent});
            }
            startActivityForResult(chooser, REQ_FILE_CHOOSER);
            return true;
        } catch (Exception e) {
            filePathCallback = null;
            callback.onReceiveValue(null);
            toast("无法打开文件选择器：" + e.getMessage());
            return false;
        }
    }

    /** Camera capture via external camera app: no CAMERA permission needed. */
    private Intent buildCameraIntent() {
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            return null;
        }
        try {
            File dir = new File(getCacheDir(), "camera");
            if (!dir.exists()) dir.mkdirs();
            pendingCameraFile = new File(dir,
                    "mh-" + System.currentTimeMillis() + ".jpg");
            pendingCameraUri = Uri.parse("content://cc.musedesk.android.fileprovider/camera/"
                    + pendingCameraFile.getName());
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraUri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("capture", pendingCameraUri));
            return i;
        } catch (Exception e) {
            return null;
        }
    }

    private void deliverFileChooserResult(int resultCode, Intent data) {
        ValueCallback<Uri[]> cb = filePathCallback;
        filePathCallback = null;
        if (cb == null) return;
        List<Uri> uris = new ArrayList<>();
        if (resultCode == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                ClipData clip = data.getClipData();
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) uris.add(u);
                }
            } else if (data != null && data.getData() != null) {
                uris.add(data.getData());
            } else if (pendingCameraUri != null && pendingCameraFile != null
                    && pendingCameraFile.isFile() && pendingCameraFile.length() > 0) {
                uris.add(pendingCameraUri);
            }
        }
        for (Uri u : uris) {
            try {
                getContentResolver().takePersistableUriPermission(u,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) { }
        }
        cb.onReceiveValue(uris.isEmpty() ? null : uris.toArray(new Uri[0]));
        // Full-res capture is temp: delete after the page has had time
        // to read/upload it (startup prune is the backstop).
        final File camFile = pendingCameraFile;
        if (camFile != null) {
            uiHandler.postDelayed(() -> {
                try { camFile.delete(); } catch (Exception ignored) { }
            }, 10 * 60 * 1000L);
        }
        pendingCameraUri = null;
        pendingCameraFile = null;
    }

    // ------------------------------------------- avatar/name auto-sync

    private boolean isLoginUrl(Account a, String url) {
        return LoginState.isLoginUrl(a == null ? "custom" : a.platform, url);
    }

    /** True when the account's live page is on its own platform domain
     *  (or a known auth domain). Identity/quota/reply signals from an
     *  external site the user navigated to must never be attributed to
     *  this account. Custom sites: their own host only. */
    private boolean onAccountHost(Account a) {
        WebView w = a == null ? null : liveViews.get(a.id);
        if (w == null || w.getUrl() == null) return false;
        if (isLoginUrl(a, w.getUrl())) return true;
        String host = Uri.parse(w.getUrl()).getHost();
        if (host == null) return false;
        return SessionSync.domainAllowed("." + host,
                allowedCookieDomains(a));
    }

    private LoginState.State profileState(Account a) {
        LoginState.State st = profileSyncStates.get(a.id);
        return st == null ? LoginState.State.UNKNOWN : st;
    }

    private void setProfileState(Account a, LoginState.Event event) {
        LoginState.State next = LoginState.next(profileState(a), event);
        profileSyncStates.put(a.id, next);
        if (next == LoginState.State.LOGGED_IN_SYNCING) profileSyncing.add(a.id);
        else profileSyncing.remove(a.id);
    }

    /**
     * Verdict: not logged in. Show 未登录， cancel pending fetches, drop
     * hook-collected identity, PRESERVE cached avatar/name (never
     * overwrite with placeholder, never mark sync failed).
     */
    private void applyNotLoggedIn(Account a) {
        Runnable pending = profileCheckTasks.remove(a.id);
        if (pending != null) uiHandler.removeCallbacks(pending);
        profileSyncAttempts.remove(a.id);
        lastNotLoggedInAt.put(a.id, System.currentTimeMillis());
        lastSyncResult.put(a.id, "未登录，登录后自动同步形象");
        setProfileState(a, LoginState.Event.NOT_LOGGED_IN);
        WebView w = liveViews.get(a.id);
        if (w != null) {
            w.evaluateJavascript("try{window.__mhIdentityCandidates=[];"
                    + "window.__mhAvatar='';window.__mhName='';"
                    + "window.__mhIdentityAt=0;}catch(e){}", null);
        }
        refreshAll();
    }

    private interface ProbeCallback { void onVerdict(LoginState.Verdict verdict); }

    /** Probe URL+DOM signals; collects no identity. */
    private void probeLogin(Account a, ProbeCallback cb) {
        WebView w = liveViews.get(a.id);
        if (w == null) { cb.onVerdict(LoginState.Verdict.UNKNOWN); return; }
        String url = w.getUrl();
        if (isLoginUrl(a, url)) { cb.onVerdict(LoginState.Verdict.NOT_LOGGED_IN); return; }
        w.evaluateJavascript(LoginState.probeScript(a.platform), value -> {
            LoginState.Signals sig = new LoginState.Signals();
            try {
                JSONObject o = parseJsJson(value);
                if (o != null) {
                    sig.hasPasswordField = o.optBoolean("hasPasswordField");
                    sig.hasLoginForm = o.optBoolean("hasLoginForm");
                    sig.hasLoginCta = o.optBoolean("hasLoginCta");
                    sig.hasComposer = o.optBoolean("hasComposer");
                    sig.hasUserMenu = o.optBoolean("hasUserMenu");
                    sig.hasAccountAvatar = o.optBoolean("hasAccountAvatar");
                    sig.hasPlatformSignal = o.optBoolean("hasPlatformSignal");
                    sig.hasConnectedStatus = o.optBoolean("hasConnectedStatus");
                }
            } catch (Exception ignored) { }
            cb.onVerdict(LoginState.classify(a.platform, url, sig));
        });
    }

    private JSONObject parseJsJson(String value) {
        if (value == null || "null".equals(value)) return null;
        try {
            return new JSONObject(new org.json.JSONTokener(value).nextValue().toString());
        } catch (Exception e) {
            return null;
        }
    }


    /**
     * Fetch/XHR hook injected at page start: identity usually arrives
     * in API JSON, which is far more reliable than DOM guessing. Only
     * USER objects are collected (see __mhScanIdentity): conversation /
     * message / attachment / author objects are never entered, so a
     * chat title or file icon in an API payload cannot become the
     * account identity. Candidates stay in page memory and are still
     * validated by ProfileIdentity before anything is overwritten.
     */
    private static final String IDENTITY_HOOK_SCRIPT =
            "(function(){try{if(/(^|\\.)(challenges\\.cloudflare\\.com|hcaptcha\\.com|recaptcha\\.net)$/i.test(location.hostname))return;"
            + "if(window.__mhHooked)return;window.__mhHooked=true;"
            + "window.__mhIdentityCandidates=window.__mhIdentityCandidates||[];"
            + "var AV=['avatar_url','avatarUrl','profile_pic_url','profilePictureUrl','profile_image_url','profileImageUrl','picture','avatar'];"
            + "var AVU=['image_url','imageUrl','photo_url','photoUrl','head_img','headImg','head_url','face_url'];"
            + "var NM=['display_name','displayName','full_name','fullName','nick_name','nickname','nickName'];"
            + "var BAD=/conversation|message|attachment|thread|history|document|upload|author|sender|creator|owner|participant|assignee|assistant|bot|agent|character|persona|title/i;"
            + "function str(v){return typeof v==='string'?v.replace(/\\s+/g,' ').trim():'';}"
            + "function pick(o,ks){for(var i=0;i<ks.length;i++){var v=str(o[ks[i]]);if(v)return v;}return '';}"
            + "function add(c){var l=window.__mhIdentityCandidates;"
            + "for(var i=0;i<l.length;i++){if(l[i].avatarUrl===c.avatarUrl&&l[i].name===c.name){l[i]=c;return;}}"
            + "l.push(c);while(l.length>8)l.shift();}"
            + "// Scan one API/embedded JSON payload for USER objects only. The old hook"
            + "// regex-matched the first avatar/display_name anywhere in any response,"
            + "// so a conversation/attachment object could become the account identity."
            + "// Now: bad branches (conversation/message/attachment/author/...) are"
            + "// never entered, and a candidate needs a user-ish path, a user-ish"
            + "// endpoint, or avatar+display-name together in one object."
            + "window.__mhScanIdentity=function(text,endpoint,source){"
            + "try{"
            + "if(!text||text.length>600000)return [];"
            + "if(endpoint&&/\\/(files?|attachments?|uploads?|documents?)(\\/|$|\\?)/i.test(endpoint))return [];"
            + "var root;try{root=JSON.parse(text);}catch(e){return [];}"
            + "var epUser=!!endpoint&&/\\/(me|profile|account|userinfo|user_info|current_?user|auth\\/session|session)(\\/|$|\\?)/i.test(endpoint);"
            + "var found=[],seen=0;"
            + "function walk(o,path,depth){"
            + "if(!o||typeof o!=='object'||depth>8||seen++>4000)return;"
            + "if(Array.isArray(o)){if(depth===0&&o.length===1)walk(o[0],path,depth+1);return;}"
            + "var last=path.length?path[path.length-1]:'';"
            + "var userPath=epUser&&depth<=1||/^(user|profile|account|me|viewer|self|userinfo|user_info|current_user|currentuser)$/i.test(last);"
            + "var avatar=pick(o,AV);if(!avatar&&userPath)avatar=pick(o,AVU);"
            + "if(avatar&&!/^https?:\\/\\//i.test(avatar))avatar='';"
            + "var name=pick(o,NM),kind=name?'display':'';"
            + "if(!name&&userPath){name=str(o.name);kind=name?'display':'';}"
            + "var username=str(o.username)||str(o.user_name)||str(o.handle);"
            + "var email=str(o.email);"
            + "var paired=!!(name||username||email);"
            + "var userLike=userPath||(avatar&&name)||(name&&(email||username));"
            + "if(('title' in o)&&!userPath&&!email)userLike=false;"
            + "if(userLike&&(avatar||name||username)){"
            + "var cand={source:source||'api-user',avatarUrl:avatar,name:name||username,"
            + "nameKind:name?kind:'username',pairedIdentity:paired,"
            + "context:'api:'+path.join('.'),at:Date.now()};"
            + "found.push(cand);if(source!=='embedded-user')add(cand);}"
            + "Object.keys(o).forEach(function(k){"
            + "if(BAD.test(k))return;"
            + "var v=o[k];if(v&&typeof v==='object')walk(v,path.concat(k),depth+1);});"
            + "}"
            + "walk(root,[],0);return found;"
            + "}catch(e){return [];}};"
            // Gate by identity-ish URL BEFORE cloning/parsing: the old
            // hook cloned + JSON.parsed (<=600KB, 4k-node walk) EVERY
            // fetch/XHR response in the page, forever — chat payloads
            // included — freezing the page main thread. Identity only
            // ever comes from me/profile/account/user/session APIs;
            // DOM extraction remains as the fallback.
            + "var IDURL=/(^|[\\/._-])(me|profile|account|accounts|user|users|session|auth|whoami|current[-_]?user|userinfo|bootstrap)([\\/._?#-]|$)/i;"
            + "var of=window.fetch;"
            + "if(of){window.fetch=function(){var args=arguments;"
            + "var url='';try{url=typeof args[0]==='string'?args[0]:(args[0]&&args[0].url)||'';}catch(e){}"
            + "var p=of.apply(this,args);"
            + "if(IDURL.test(url)){p.then(function(r){try{"
            + "var ct=(r.headers&&r.headers.get('content-type'))||'';"
            + "if(/event-stream/.test(ct))return;"
            + "r.clone().text().then(function(t){"
            + "if(t&&t.length<=262144)window.__mhScanIdentity(t,url,'api-user');}).catch(function(){});}catch(e){}}).catch(function(){});}"
            + "return p;};}"
            + "var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;"
            + "XMLHttpRequest.prototype.open=function(){this.__mhUrl=arguments[1];return ox.apply(this,arguments);};"
            + "XMLHttpRequest.prototype.send=function(){var x=this;"
            + "if(IDURL.test(x.__mhUrl||'')){x.addEventListener('load',function(){try{"
            + "if(x.responseText&&x.responseText.length<=262144)"
            + "window.__mhScanIdentity(x.responseText,x.__mhUrl||'','api-user');}catch(e){}});}"
            + "return os.apply(this,arguments);};"
            + "}catch(e){}})()";

    /**
     * Login check trigger (account open / page finished / SPA navigation
     * = login transition / periodic). Schedules a CHECK, never a fetch:
     * avatar/name extraction runs only after a logged_in verdict.
     */
    private void scheduleProfileSync(Account a) {
        scheduleProfileCheck(a, 900, false);
    }

    private void scheduleProfileCheck(Account a, long delayMs, boolean force) {
        if (a == null || "custom".equals(a.platform)) return;
        // Fetched once after first login: no automatic refetch ever.
        if (!force && a.identityFetched) return;
        LoginState.State st = profileState(a);
        if (!force && st == LoginState.State.LOGGED_IN_SYNCING) return;
        if (!force && st == LoginState.State.CHECKING
                && profileCheckTasks.containsKey(a.id)) return;
        Runnable pending = profileCheckTasks.remove(a.id);
        if (pending != null) uiHandler.removeCallbacks(pending);
        Runnable task = () -> {
            profileCheckTasks.remove(a.id);
            checkLoginAndSync(a, force);
        };
        profileCheckTasks.put(a.id, task);
        uiHandler.postDelayed(task, delayMs);
    }

    /** Manual 同步形象： force overrides freshness, never the login gate. */
    private void manualSyncProfile(Account a) {
        if ("custom".equals(a.platform)) {
            toast("自定义站点不支持形象同步");
            return;
        }
        if (!liveViews.containsKey(a.id)) {
            toast("先打开该账号对话，登录后会自动同步形象");
            showAccount(a.id);
            return;
        }
        profileSyncAttempts.remove(a.id);
        toast("正在重新获取形象…");
        checkLoginAndSync(a, true);
        uiHandler.postDelayed(() -> {
            String r = lastSyncResult.get(a.id);
            toast(r == null ? LoginState.label(profileState(a)) : "同步形象：" + r);
        }, 4500);
    }

    /**
     * Login-gated sync entry point: probe first; only LOGGED_IN enters
     * LOGGED_IN_SYNCING and fetches identity. Not logged in -> 未登录，
     * no fetch, no failure, cache preserved. Unknown -> re-check with
     * backoff, fetching nothing.
     */
    private void checkLoginAndSync(Account a, boolean force) {
        if (a == null || "custom".equals(a.platform)) return;
        if (!liveViews.containsKey(a.id)) {
            lastSyncResult.put(a.id, "未打开对话");
            return;
        }
        if (profileCheckInFlight.contains(a.id)) return;
        if (!onAccountHost(a)) {
            // External page in this account's view: fetch nothing,
            // mark nothing; re-check happens on return navigation.
            lastSyncResult.put(a.id, "当前页面不在该平台域名内，未同步形象");
            return;
        }
        profileCheckInFlight.add(a.id);
        // evaluateJavascript callbacks can be lost (renderer gone):
        // never let the in-flight flag wedge all future checks.
        uiHandler.postDelayed(
                () -> profileCheckInFlight.remove(a.id), 20_000);
        lastProfileCheckAt.put(a.id, System.currentTimeMillis());
        boolean wasSynced = profileState(a) == LoginState.State.SYNCED;
        setProfileState(a, LoginState.Event.CHECK_STARTED);
        refreshAll();
        probeLogin(a, verdict -> {
            profileCheckInFlight.remove(a.id);
            if (verdict == LoginState.Verdict.NOT_LOGGED_IN) {
                applyNotLoggedIn(a);
                return;
            }
            if (verdict == LoginState.Verdict.UNKNOWN) {
                int attempts = (profileSyncAttempts.containsKey(a.id)
                        ? profileSyncAttempts.get(a.id) : 0) + 1;
                profileSyncAttempts.put(a.id, attempts);
                if (attempts < LoginState.MAX_ATTEMPTS) {
                    // Stay CHECKING; re-check only, fetch nothing.
                    scheduleProfileCheck(a, LoginState.retryDelayMs(attempts), force);
                } else {
                    profileSyncAttempts.remove(a.id);
                    setProfileState(a, LoginState.Event.VERDICT_UNKNOWN);
                    lastSyncResult.put(a.id, "未能确认登录状态，登录后自动同步形象");
                    refreshAll();
                }
                return;
            }
            // Logged in (possibly the login -> app transition).
            setProfileState(a, LoginState.Event.LOGIN_DETECTED);
            if (!LoginState.canFetch(profileState(a))) return;
            if (!force && a.identityFetched) {
                // Already fetched once: confirm login state only.
                profileSyncAttempts.remove(a.id);
                setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                refreshAll();
                return;
            }
            extractProfile(a, force);
        });
    }

    /** Extraction; caller has confirmed login (LOGGED_IN_SYNCING).
     *  The page only COLLECTS candidates (with context metadata);
     *  ProfileIdentity validates/scores them in Java and decides whether
     *  anything may overwrite the cached avatar/name. */
    private void extractProfile(Account a, boolean force) {
        WebView w = liveViews.get(a.id);
        if (w == null || !LoginState.canFetch(profileState(a))) return;
        if (isLoginUrl(a, w.getUrl())) { applyNotLoggedIn(a); return; }
        long hookNotBefore = lastNotLoggedInAt.containsKey(a.id)
                ? lastNotLoggedInAt.get(a.id) : 0;
        String script = ""
                + "(function(){try{"
                + "var out={candidates:[],names:[],rejectTitles:[],diag:''};"
                + "function txt(e){return ((e&&e.textContent)||'').replace(/\\s+/g,' ').trim();}"
                + "function vis(e){if(!e)return false;var st=getComputedStyle(e);"
                + "if(st.display==='none'||st.visibility==='hidden'||parseFloat(st.opacity)===0)return false;"
                + "var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}"
                + "function abs(u){try{return new URL(u,location.href).href;}catch(e){return u||'';}}"
                + "// Titles that must never become the account name."
                + "if(document.title)out.rejectTitles.push(document.title.replace(/\\s+/g,' ').trim());"
                + "[].forEach.call(document.querySelectorAll('h1,h2,[class*=\"conversation-title\" i],[class*=\"chat-title\" i],[data-testid*=\"chat-title\" i],[data-testid*=\"conversation-title\" i]'),"
                + "function(e){var t=txt(e);if(t&&t.length<=80&&out.rejectTitles.length<12)out.rejectTitles.push(t);});"
                + "// 1) API-hook candidates (user objects only, collected after login)."
                + "var hook=(window.__mhIdentityCandidates||[]).filter(function(c){return (c.at||0)>="
                + hookNotBefore
                + ";});"
                + "hook.forEach(function(c){out.candidates.push(c);"
                + "if(c.name)out.names.push({name:c.name,source:c.source||'api-user',nameKind:c.nameKind||'',pairedIdentity:!!c.pairedIdentity});});"
                + "// 2) Embedded JSON user objects (same scanner as the API hook)."
                + "if(window.__mhScanIdentity){"
                + "var scripts=document.querySelectorAll('script[type=\"application/json\"],script#__NEXT_DATA__');"
                + "for(var j=0;j<scripts.length&&j<6;j++){"
                + "window.__mhScanIdentity(scripts[j].textContent||'','','embedded-user').forEach(function(c){"
                + "out.candidates.push(c);"
                + "if(c.name)out.names.push({name:c.name,source:'embedded-user',nameKind:c.nameKind||'',pairedIdentity:!!c.pairedIdentity});});}}"
                + "// Status-anchored profile card (desktop Layout A): a small container"
                + "// holding an exact 已连接/Connected label plus avatar + name."
                + "var statusCards=[];"
                + "[].forEach.call(document.querySelectorAll('span,div,p'),function(e){"
                + "if(e.children.length>0)return;var t=txt(e);"
                + "if(t!=='已连接'&&t!=='Connected')return;if(!vis(e))return;"
                + "var c=e.parentElement;"
                + "for(var i=0;i<4&&c;i++){var r=c.getBoundingClientRect();"
                + "if(r.height>0&&r.height<=170&&r.width<=460&&c.querySelector('img,canvas')){statusCards.push(c);break;}"
                + "c=c.parentElement;}});"
                + "function inStatusCard(e){return statusCards.some(function(c){return c.contains(e);});}"
                + "function closest(e,sel){try{return e.closest(sel);}catch(err){return null;}}"
                + "function sigOf(e){var parts=[],c=e;"
                + "for(var i=0;i<7&&c&&c.tagName;i++){"
                + "parts.push(c.tagName.toLowerCase()+(c.id?'#'+c.id:'')+'.'+(typeof c.className==='string'?c.className:'')"
                + "+'['+(c.getAttribute('aria-label')||'')+']['+(c.getAttribute('data-testid')||'')+']['+(c.getAttribute('role')||'')+']');"
                + "c=c.parentElement;}"
                + "return parts.join(' ').slice(0,600);}"
                + "function circ(e,w,h){var c=e;for(var i=0;i<4&&c;i++){"
                + "var br=getComputedStyle(c).borderRadius||'';"
                + "if(br.indexOf('%')>=0&&parseFloat(br)>=40)return true;"
                + "var px=parseFloat(br);if(px>=Math.min(w,h)*0.38)return true;"
                + "c=c.parentElement;}return false;}"
                + "function srcOf(e){if(e.tagName==='IMG'){"
                + "var ss=e.getAttribute('srcset')||'',best='',bw=0;"
                + "ss.split(',').forEach(function(part){var bits=part.trim().split(/\\s+/);"
                + "var wd=parseInt((bits[1]||'').replace('w',''))||0;"
                + "if(bits[0]&&wd>=bw){bw=wd;best=bits[0];}});"
                + "return abs(e.currentSrc||best||e.getAttribute('src')||'');}"
                + "if(e.tagName==='VIDEO')return abs(e.poster||'');"
                + "var bg=getComputedStyle(e).backgroundImage||'';"
                + "var m=bg.match(/url\\([\"']?([^\"')]+)[\"']?\\)/i);"
                + "return m?abs(m[1]):'';}"
                + "function capture(e){try{"
                + "if(e.tagName==='IMG'&&e.complete&&e.naturalWidth>0){"
                + "var c=document.createElement('canvas');c.width=128;c.height=128;"
                + "var ctx=c.getContext('2d');var sc=Math.max(128/e.naturalWidth,128/e.naturalHeight);"
                + "ctx.drawImage(e,(128-e.naturalWidth*sc)/2,(128-e.naturalHeight*sc)/2,"
                + "e.naturalWidth*sc,e.naturalHeight*sc);"
                + "return c.toDataURL('image/jpeg',0.9);}"
                + "if(e.tagName==='CANVAS')return e.toDataURL('image/jpeg',0.9);"
                + "}catch(err){}return '';}"
                + "// 3) DOM media candidates with full context; Java scores/validates."
                + "// Message/attachment/conversation-list images are still reported (with"
                + "// flags) so diagnostics show why they were rejected, but never captured."
                + "var media=[];"
                + "var nodes=document.querySelectorAll('img,canvas,video,[style*=\"background-image\"]');"
                + "[].forEach.call(nodes,function(e){"
                + "if(!vis(e))return;var r=e.getBoundingClientRect();"
                + "if(r.width<16||r.height<16||r.width>320||r.height>320)return;"
                + "var ratio=r.width/r.height;if(ratio<0.5||ratio>2)return;"
                + "var url=srcOf(e);"
                + "var inAtt=!!closest(e,'[class*=\"attachment\" i],[class*=\"file-card\" i],[class*=\"filecard\" i],[data-testid*=\"attachment\" i],[class*=\"upload-preview\" i],[class*=\"uploaded\" i]');"
                + "var inMsg=!!closest(e,'[data-message-id],[data-testid*=\"message\" i],[class*=\"message-bubble\" i],[class*=\"message-content\" i],[class*=\"markdown\" i],[class*=\"prose\" i],article,[role=\"log\"]');"
                + "var inConv=!!closest(e,'[class*=\"conversation-list\" i],[class*=\"conversation-item\" i],[class*=\"chat-list\" i],[class*=\"history-item\" i],[class*=\"history-list\" i],a[href*=\"/chat/\"],a[href*=\"/c/\"]');"
                + "var inMenu=!!closest(e,'[data-testid*=\"user-menu\" i],[data-testid*=\"profile-button\" i],[data-testid*=\"accounts-profile\" i],button[aria-label*=\"account\" i],button[aria-label*=\"profile\" i],[aria-label*=\"user menu\" i],[aria-label*=\"个人中心\"],[aria-label*=\"我的账号\"],[class*=\"user-menu\" i],[class*=\"profile-menu\" i]');"
                + "var inCard=inStatusCard(e)||!!closest(e,'[class*=\"profile-card\" i],[class*=\"user-card\" i],[class*=\"account-card\" i],[class*=\"profile-panel\" i]');"
                + "var inHead=!!closest(e,'header,[class*=\"topbar\" i],[class*=\"top-bar\" i],[class*=\"app-header\" i],[class*=\"page-header\" i]');"
                + "var sig=sigOf(e);"
                + "var rough=(inMenu?22:inCard?20:inHead?14:0)"
                + "+(/avatar|profile|portrait|headshot|头像/.test(sig.toLowerCase()+' '+(e.alt||'').toLowerCase())?12:0)"
                + "+(circ(e,r.width,r.height)?6:0);"
                + "media.push({e:e,rough:rough,cand:{source:'dom',avatarUrl:url,imageData:'',"
                + "alt:e.alt||'',ariaLabel:e.getAttribute('aria-label')||'',"
                + "className:typeof e.className==='string'?e.className:'',context:sig,"
                + "width:Math.round(r.width),height:Math.round(r.height),"
                + "naturalWidth:e.naturalWidth||0,naturalHeight:e.naturalHeight||0,"
                + "circular:circ(e,r.width,r.height),inHeader:inHead,inUserMenu:inMenu,"
                + "inProfileCard:inCard,inMessage:inMsg,inAttachment:inAtt,"
                + "inConversationList:inConv,pairedIdentity:false}});});"
                + "media.sort(function(x,y){return y.rough-x.rough;});"
                + "var captured=0;"
                + "media.slice(0,24).forEach(function(m){"
                + "var c=m.cand;"
                + "var badCtx=c.inMessage||c.inAttachment||c.inConversationList;"
                + "if(!badCtx&&captured<8&&(c.avatarUrl.indexOf('blob:')===0||c.avatarUrl.indexOf('data:')===0"
                + "||m.e.tagName==='CANVAS'||captured<4)){"
                + "var d=capture(m.e);if(d){c.imageData=d;captured++;}}"
                + "out.candidates.push(c);});"
                + "// 4) Name candidates: profile/display-name signals ONLY. No nearby-text"
                + "// guessing (that is how a chat title became the account name)."
                + "function pushName(name,source){"
                + "name=(name||'').replace(/\\s*\\([^)]*@[^)]*\\)\\s*$/,'').replace(/\\s+/g,' ').trim();"
                + "if(!name||name.length>40)return;"
                + "if(out.names.some(function(n){return n.name===name&&n.source===source;}))return;"
                + "out.names.push({name:name,source:source,nameKind:'display',pairedIdentity:false});}"
                + "[].forEach.call(document.querySelectorAll('button,[role=\"button\"],a'),function(e){"
                + "if(!vis(e))return;var aria=(e.getAttribute('aria-label')||'').trim();if(!aria)return;"
                + "var m=aria.match(/Google Account\\s*[:：]\\s*(.+)$/i)"
                + "||aria.match(/^(?:Account|Profile|User menu|个人中心|我的账号|账号)\\s*[:：]\\s*(.+)$/i)"
                + "||aria.match(/^(.+?)(?:'s account|的账号|的个人中心)$/i);"
                + "if(m)pushName(m[1],'dom-user-menu');});"
                + "[].forEach.call(document.querySelectorAll('img[alt]'),function(e){"
                + "var alt=(e.alt||'').trim();"
                + "var m=alt.match(/^(.+?)(?:'s profile picture|'s avatar|的头像|的个人资料照片)$/i)"
                + "||alt.match(/Google Account\\s*[:：]\\s*(.+)$/i);"
                + "if(m&&vis(e))pushName(m[1],'dom-user-menu');});"
                + "[].forEach.call(document.querySelectorAll("
                + "'[class*=\"display-name\" i],[class*=\"displayname\" i],[class*=\"user-name\" i],[class*=\"username\" i],[class*=\"profile-name\" i],[class*=\"account-name\" i],[data-testid*=\"user-name\" i],[data-testid*=\"display-name\" i]'),"
                + "function(e){"
                + "if(!vis(e))return;"
                + "if(closest(e,'[data-message-id],[class*=\"markdown\" i],[class*=\"conversation\" i],[class*=\"chat-title\" i],article'))return;"
                + "var t=txt(e);if(!t||t.length>40)return;"
                + "var src=inStatusCard(e)?'status-card'"
                + ":closest(e,'[data-testid*=\"user-menu\" i],[class*=\"user-menu\" i],[class*=\"profile-card\" i],[class*=\"user-card\" i]')?'dom-profile-card'"
                + ":closest(e,'header,[class*=\"topbar\" i],[class*=\"app-header\" i]')?'dom-header-name':null;"
                + "if(src)pushName(t,src);});"
                + "statusCards.forEach(function(card){"
                + "[].forEach.call(card.querySelectorAll('span,div,p'),function(e){"
                + "if(e.children.length>0||!vis(e))return;var t=txt(e);"
                + "if(!t||t.length>28)return;"
                + "if(/^(已连接|Connected|Muse|Hark|ChatGPT|Claude|Gemini|在线|设置|Settings)$/i.test(t))return;"
                + "pushName(t,'status-card');});});"
                + "// 5) Performance entries: avatar-looking image URLs only (low confidence;"
                + "// Java will not let these overwrite an existing avatar)."
                + "try{var ents=performance.getEntriesByType('resource'),added=0;"
                + "for(var k=ents.length-1;k>=0&&added<3;k--){var u=ents[k].name||'';"
                + "if(/avatar|profile[-_]?pic|portrait|headshot/i.test(u)&&/\\.(png|jpe?g|webp)(\\?|#|$)/i.test(u)"
                + "&&!out.candidates.some(function(c){return c.avatarUrl===u;})){"
                + "out.candidates.push({source:'performance',avatarUrl:u,context:'performance-entry'});"
                + "added++;}}}catch(e){}"
                + "out.diag='candidates='+out.candidates.length+' names='+out.names.length"
                + "+' media='+media.length+' url='+location.pathname;"
                + "return JSON.stringify(out);"
                + "}catch(e){return JSON.stringify({candidates:[],names:[],rejectTitles:[],"
                + "diag:'js-error:'+e.message});}})()";
        w.evaluateJavascript(script, value -> {
            JSONObject o = parseJsJson(value);
            if (o == null) {
                retryOrFailProfileSync(a, force, "页面无返回（可能仍在加载）");
                return;
            }
            java.util.List<ProfileIdentity.Candidate> candidates = new ArrayList<>();
            JSONArray arr = o.optJSONArray("candidates");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject c = arr.optJSONObject(i);
                    if (c != null) candidates.add(candidateFromJson(c));
                }
            }
            java.util.List<ProfileIdentity.NameCandidate> names = new ArrayList<>();
            JSONArray narr = o.optJSONArray("names");
            if (narr != null) {
                for (int i = 0; i < narr.length(); i++) {
                    JSONObject n = narr.optJSONObject(i);
                    if (n == null) continue;
                    ProfileIdentity.NameCandidate nc = new ProfileIdentity.NameCandidate();
                    nc.name = n.optString("name", "");
                    nc.source = n.optString("source", "");
                    nc.nameKind = n.optString("nameKind", "");
                    nc.pairedIdentity = n.optBoolean("pairedIdentity");
                    names.add(nc);
                }
            }
            java.util.List<String> rejectTitles = new ArrayList<>();
            JSONArray tarr = o.optJSONArray("rejectTitles");
            if (tarr != null) {
                for (int i = 0; i < tarr.length(); i++) {
                    rejectTitles.add(tarr.optString(i, ""));
                }
            }
            String diag = o.optString("diag", "").trim();
            // Logout / navigation mid-fetch: re-probe and discard rather
            // than applying identity to a logged-out session.
            probeLogin(a, verdict -> {
                if (verdict == LoginState.Verdict.NOT_LOGGED_IN) {
                    applyNotLoggedIn(a);
                    return;
                }
                if (verdict != LoginState.Verdict.LOGGED_IN) {
                    setProfileState(a, LoginState.Event.CHECK_STARTED);
                    scheduleProfileCheck(a, LoginState.retryDelayMs(0), force);
                    refreshAll();
                    return;
                }
                applyIdentityCandidates(a, force, candidates, names, rejectTitles, diag);
            });
        });
    }

    private static ProfileIdentity.Candidate candidateFromJson(JSONObject c) {
        ProfileIdentity.Candidate cand = new ProfileIdentity.Candidate();
        cand.source = c.optString("source", "");
        cand.avatarUrl = c.optString("avatarUrl", "");
        cand.imageData = c.optString("imageData", "");
        cand.name = c.optString("name", "");
        cand.nameKind = c.optString("nameKind", "");
        cand.alt = c.optString("alt", "");
        cand.ariaLabel = c.optString("ariaLabel", "");
        cand.className = c.optString("className", "");
        cand.context = c.optString("context", "");
        cand.width = c.optInt("width", 0);
        cand.height = c.optInt("height", 0);
        cand.naturalWidth = c.optInt("naturalWidth", 0);
        cand.naturalHeight = c.optInt("naturalHeight", 0);
        cand.circular = c.optBoolean("circular");
        cand.inHeader = c.optBoolean("inHeader");
        cand.inUserMenu = c.optBoolean("inUserMenu");
        cand.inProfileCard = c.optBoolean("inProfileCard");
        cand.inMessage = c.optBoolean("inMessage");
        cand.inAttachment = c.optBoolean("inAttachment");
        cand.inConversationList = c.optBoolean("inConversationList");
        cand.pairedIdentity = c.optBoolean("pairedIdentity");
        return cand;
    }

    /**
     * Apply validated candidates. Avatar and name are decided
     * independently: a bad avatar candidate never blocks a good name
     * and vice versa. Neither may overwrite the cache with lower
     * confidence than what is already stored (ProfileIdentity.canReplace);
     * a rejected/weaker candidate keeps the old image/name and marks the
     * sync uncertain instead of failing or clobbering.
     */
    private void applyIdentityCandidates(Account a, boolean force,
            java.util.List<ProfileIdentity.Candidate> candidates,
            java.util.List<ProfileIdentity.NameCandidate> names,
            java.util.List<String> rejectTitles, String diag) {
        ProfileIdentity.Candidate bestAvatar = null;
        ProfileIdentity.Verdict bestAvatarVerdict = null;
        String avatarRejectReason = "";
        for (ProfileIdentity.Candidate c : candidates) {
            ProfileIdentity.Verdict v = ProfileIdentity.evaluateAvatar(c);
            if (v.accepted && (bestAvatarVerdict == null
                    || v.score > bestAvatarVerdict.score)) {
                bestAvatar = c;
                bestAvatarVerdict = v;
            } else if (!v.accepted && avatarRejectReason.isEmpty()) {
                avatarRejectReason = v.reason;
            }
        }
        ProfileIdentity.NameCandidate bestName = null;
        ProfileIdentity.Verdict bestNameVerdict = null;
        String nameRejectReason = "";
        for (ProfileIdentity.NameCandidate n : names) {
            ProfileIdentity.Verdict v = ProfileIdentity.evaluateName(n, rejectTitles);
            if (v.accepted && (bestNameVerdict == null
                    || v.score > bestNameVerdict.score)) {
                bestName = n;
                bestNameVerdict = v;
            } else if (!v.accepted && nameRejectReason.isEmpty()) {
                nameRejectReason = v.reason;
            }
        }

        boolean uncertain = false;
        // --- name --- (custom name is never overwritten)
        if (bestName != null && (a.customName == null || a.customName.isEmpty())) {
            String clean = bestName.name.replaceAll("\\s+", " ").trim();
            if (ProfileIdentity.canReplace(hasSyncedName(a), a.nameConfidence,
                    bestNameVerdict)) {
                a.syncedName = clean;
                a.nameConfidence = bestNameVerdict.score;
                a.nameSource = bestName.source;
                saveAccounts();
            } else if (clean.equals(a.syncedName)) {
                if (bestNameVerdict.score > a.nameConfidence) {
                    a.nameConfidence = bestNameVerdict.score;
                    a.nameSource = bestName.source;
                    saveAccounts();
                }
            } else {
                uncertain = true; // weaker than cached name: keep cached
            }
        } else if (hasSyncedName(a) && !names.isEmpty()) {
            uncertain = true;
        }

        // --- avatar --- (custom avatar is never overwritten)
        if (a.customAvatarFile != null && !a.customAvatarFile.isEmpty()) {
            a.identityFetched = true;
            saveAccounts();
            profileSyncAttempts.remove(a.id);
            setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
            lastSyncResult.put(a.id, "已保留自定义头像");
            refreshAll();
            return;
        }
        if (bestAvatar != null && ProfileIdentity.canReplace(
                hasAvatar(a), a.avatarConfidence, bestAvatarVerdict)) {
            lastSyncResult.put(a.id, "已获取头像（" + bestAvatar.source
                    + "，可信度 " + bestAvatarVerdict.score + "），保存中");
            saveAvatar(a, bestAvatar, bestAvatarVerdict, force);
            return;
        }
        if (hasAvatar(a)) {
            // Keep the cached avatar. Uncertain when candidates existed
            // but none was trustworthy enough to replace it: retry sooner
            // than the normal 10-minute freshness window.
            boolean hadCandidate = !candidates.isEmpty();
            uncertain = uncertain || hadCandidate;
            a.identityFetched = true; // fetched once; manual refresh to redo
            saveAccounts();
            profileSyncAttempts.remove(a.id);
            lastProfileSyncAt.put(a.id, System.currentTimeMillis());
            setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
            String why = bestAvatar != null
                    ? "候选可信度 " + bestAvatarVerdict.score + " 低于已缓存 "
                            + ProfileIdentity.effectiveExistingConfidence(
                                    true, a.avatarConfidence)
                    : (avatarRejectReason.isEmpty() ? "未找到可信头像"
                            : avatarRejectReason);
            lastSyncResult.put(a.id, uncertain
                    ? "已保留原形象（" + why + "），待确认"
                    : "形象已同步（保留缓存）");
            refreshAll();
            return;
        }
        String reason = bestAvatar != null ? "头像候选不可用"
                : (!avatarRejectReason.isEmpty() ? avatarRejectReason
                        : "未找到头像");
        if (!nameRejectReason.isEmpty() && bestName == null) {
            reason += "；名字：" + nameRejectReason;
        }
        retryOrFailProfileSync(a, force, reason
                + (diag.isEmpty() ? "" : "（" + diag + "）"));
    }

    /** Logged in but identity not ready: backoff retry, then SYNC_FAILED. */
    private void retryOrFailProfileSync(Account a, boolean force, String reason) {
        int attempts = (profileSyncAttempts.containsKey(a.id)
                ? profileSyncAttempts.get(a.id) : 0) + 1;
        profileSyncAttempts.put(a.id, attempts);
        if (attempts < LoginState.MAX_ATTEMPTS) {
            lastSyncResult.put(a.id, reason + "，将自动重试");
            setProfileState(a, LoginState.Event.CHECK_STARTED);
            scheduleProfileCheck(a, LoginState.retryDelayMs(attempts), force);
        } else {
            profileSyncAttempts.remove(a.id);
            // Failure is NOT "fetched once": the next account open /
            // login transition retries automatically. Only a success
            // (or a kept cache) sets identityFetched.
            saveAccounts();
            lastSyncResult.put(a.id, "形象同步失败（已保留原形象）：" + reason);
            setProfileState(a, LoginState.Event.SYNC_FAILED);
        }
        refreshAll();
    }

    /**
     * Cache a validated avatar locally per account; never uploaded.
     * Writes to a temp file first and only replaces the cached avatar
     * after decode + bitmap validation + a still-logged-in check, so a
     * bad download can never destroy the previously good avatar file.
     */
    private void saveAvatar(Account a, ProfileIdentity.Candidate cand,
                            ProfileIdentity.Verdict verdict, boolean force) {
        String data = cand.imageData == null ? "" : cand.imageData.trim();
        String url = cand.avatarUrl == null ? "" : cand.avatarUrl.trim();
        String avatar = data.startsWith("data:image") ? data : url;
        new Thread(() -> {
            File tmpFile = null;
            try {
                byte[] bytes;
                if (avatar.startsWith("data:image")) {
                    int comma = avatar.indexOf(',');
                    if (comma < 0 || avatar.length() > 4 * 1024 * 1024) {
                        uiHandler.post(() -> keepOrRetry(a, force, "头像数据无效或过大"));
                        return;
                    }
                    bytes = Base64.decode(avatar.substring(comma + 1), Base64.DEFAULT);
                } else if (avatar.startsWith("https://")
                        || avatar.startsWith("http://")) {
                    java.net.HttpURLConnection conn =
                            (java.net.HttpURLConnection) new java.net.URL(avatar).openConnection();
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    conn.setInstanceFollowRedirects(false);
                    // Cookies only to the platform's own domains, never
                    // to an arbitrary candidate host.
                    String avatarHost = Uri.parse(avatar).getHost();
                    if (avatarHost != null && SessionSync.domainAllowed(
                            "." + avatarHost, allowedCookieDomains(a))) {
                        String cookies = cookieManagerFor(a).getCookie(avatar);
                        if (cookies != null) {
                            conn.setRequestProperty("Cookie", cookies);
                        }
                    }
                    try (InputStream in = conn.getInputStream();
                         java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            bos.write(buf, 0, n);
                            if (bos.size() > 3 * 1024 * 1024) {
                                throw new java.io.IOException("头像文件过大，已放弃");
                            }
                        }
                        bytes = bos.toByteArray();
                    }
                } else {
                    uiHandler.post(() -> keepOrRetry(a, force,
                            "头像地址无效（" + cand.source + "）"));
                    return;
                }
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                if (bounds.outWidth > 4096 || bounds.outHeight > 4096) {
                    uiHandler.post(() -> keepOrRetry(a, force, "头像图片尺寸过大"));
                    return;
                }
                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bmp == null) {
                    uiHandler.post(() -> keepOrRetry(a, force,
                            "头像无法解码（可能是 SVG/WebP 异常）"));
                    return;
                }
                String bitmapReject = ProfileIdentity.bitmapRejectReason(
                        bmp.getWidth(), bmp.getHeight());
                if (bitmapReject != null) {
                    uiHandler.post(() -> keepOrRetry(a, force, bitmapReject));
                    return;
                }
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, 128, 128, true);
                File dir = new File(getFilesDir(), "avatars");
                if (!dir.exists()) dir.mkdirs();
                String fileName = a.id + ".jpg";
                tmpFile = new File(dir, fileName + ".tmp");
                try (FileOutputStream out = new FileOutputStream(tmpFile)) {
                    scaled.compress(Bitmap.CompressFormat.JPEG, 90, out);
                }
                File tmp = tmpFile;
                uiHandler.post(() -> {
                    // Logged out during download: discard, keep old cache.
                    if (profileState(a) == LoginState.State.NOT_LOGGED_IN) {
                        tmp.delete();
                        return;
                    }
                    try {
                        java.nio.file.Files.move(tmp.toPath(),
                                new File(dir, fileName).toPath(),
                                java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                    } catch (Exception e) {
                        tmp.delete();
                        retryOrFailProfileSync(a, force, "头像保存失败：" + e.getMessage());
                        return;
                    }
                    a.avatarFile = fileName;
                    a.identityFetched = true;
                    a.avatarConfidence = verdict.score;
                    a.avatarSource = cand.source;
                    avatarCache.put(a.id, scaled);
                    avatarCacheFile.put(a.id, fileName);
                    saveAccounts();
                    profileSyncAttempts.remove(a.id);
                    lastProfileSyncAt.put(a.id, System.currentTimeMillis());
                    setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                    // Silent: identity fetch never toasts/notifies.
                    lastSyncResult.put(a.id, "同步成功（" + cand.source
                            + "，可信度 " + verdict.score + "）"
                            + new SimpleDateFormat("HH:mm:ss", Locale.CHINA).format(new Date()));
                    refreshAll();
                });
            } catch (Exception e) {
                if (tmpFile != null) tmpFile.delete();
                uiHandler.post(() -> retryOrFailProfileSync(a, force,
                        "头像保存失败：" + e.getMessage()));
            }
        }).start();
    }

    /** Candidate failed final validation: keep any cached avatar and mark
     *  the sync uncertain; only retry/fail when there is no cache. */
    private void keepOrRetry(Account a, boolean force, String reason) {
        if (hasAvatar(a)) {
            profileSyncAttempts.remove(a.id);
            lastProfileSyncAt.put(a.id, System.currentTimeMillis() - 8 * 60_000);
            setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
            lastSyncResult.put(a.id, "已保留原形象（" + reason + "），待确认");
            refreshAll();
        } else {
            retryOrFailProfileSync(a, force, reason);
        }
    }

    private void clearAvatarCache(Account a) {
        avatarCache.remove(a.id);
        avatarCacheFile.remove(a.id);
        lastProfileSyncAt.remove(a.id);
        profileSyncing.remove(a.id);
        Runnable pending = profileCheckTasks.remove(a.id);
        if (pending != null) uiHandler.removeCallbacks(pending);
        profileSyncAttempts.remove(a.id);
        lastNotLoggedInAt.put(a.id, System.currentTimeMillis());
        // Cache clear is not a logout verdict: UNKNOWN, not 未登录.
        profileSyncStates.put(a.id, LoginState.State.UNKNOWN);
        lastSyncResult.put(a.id, "头像缓存已清除，打开对话后重新同步");
        if (a.avatarFile != null) {
            try {
                new File(new File(getFilesDir(), "avatars"), a.avatarFile).delete();
            } catch (Exception ignored) { }
            a.avatarFile = null;
        }
        a.syncedName = null;
        a.identityFetched = false;
        a.avatarConfidence = 0;
        a.nameConfidence = 0;
        a.avatarSource = "";
        a.nameSource = "";
        saveAccounts();
    }

    // ------------------------------------------- wake / UA / reply watch

    /** Proper Chrome mobile UA: device default UA minus WebView markers. */
    private String mobileChromeUa(WebView w) {
        return WebCompat.mobileUa(
                WebSettings.getDefaultUserAgent(this), Build.VERSION.RELEASE);
    }

    /**
     * Set UA string + Sec-CH-UA client-hint metadata + X-Requested-With
     * policy together, so all three tell the same story. Previously only
     * the UA string was cleaned: hints still branded the client
     * "Android WebView" and every request carried
     * "X-Requested-With: cc.musedesk.android", so verification checks
     * (Hark/Cloudflare) saw a Chrome UA from an embedded shell and
     * failed. Version/platform/model are the device's real values.
     */
    @SuppressLint("RequiresFeature")
    private void applyUserAgent(WebView w, Account account) {
        String defaultUa = WebSettings.getDefaultUserAgent(this);
        WebSettings s = w.getSettings();
        s.setUserAgentString(account.desktopUa
                ? WebCompat.desktopUa(defaultUa)
                : WebCompat.mobileUa(defaultUa, Build.VERSION.RELEASE));
        try {
            if (WebViewFeature.isFeatureSupported(
                    WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
                // Empty allow-list: no origin receives the app package
                // name in X-Requested-With.
                WebSettingsCompat.setRequestedWithHeaderOriginAllowList(
                        s, Collections.emptySet());
            }
        } catch (Exception ignored) { }
        try {
            if (WebViewFeature.isFeatureSupported(
                    WebViewFeature.USER_AGENT_METADATA)) {
                String full = WebCompat.chromeVersion(defaultUa);
                List<UserAgentMetadata.BrandVersion> brands = new ArrayList<>();
                for (String[] b : WebCompat.brands(defaultUa)) {
                    brands.add(new UserAgentMetadata.BrandVersion.Builder()
                            .setBrand(b[0])
                            .setMajorVersion(b[1]).setFullVersion(b[2])
                            .build());
                }
                UserAgentMetadata.Builder meta =
                        new UserAgentMetadata.Builder()
                                .setBrandVersionList(brands)
                                .setFullVersion(full)
                                .setWow64(false);
                if (account.desktopUa) {
                    // Matches the X11; Linux x86_64 UA segment.
                    meta.setPlatform("Linux").setPlatformVersion("")
                            .setArchitecture("x86").setBitness(64)
                            .setModel("").setMobile(false);
                } else {
                    // Real Chrome on Android: arch/bitness hints are
                    // empty, platform version is "14.0.0"-shaped.
                    meta.setPlatform("Android")
                            .setPlatformVersion(WebCompat.platformVersion(
                                    Build.VERSION.RELEASE))
                            .setArchitecture("").setBitness(0)
                            .setModel(Build.MODEL == null ? "" : Build.MODEL)
                            .setMobile(true);
                }
                WebSettingsCompat.setUserAgentMetadata(s, meta.build());
            }
        } catch (Exception ignored) { }
    }

    /**
     * Fix "opening an account shows nothing until tapping the input":
     * the view was paused/hidden and never repainted. Force resume,
     * timers, visibility, focus, layout + invalidate, and wake the
     * page JS with resize/focus/visibility events, twice (now + after
     * the slide-in animation settles).
     */
    private void wakeWebView(WebView w) {
        if (w == null) return;
        // 1.9.3 slimmed: the old version also requestFocus()ed (could
        // raise the IME), forced requestLayout, and twice dispatched
        // synthetic resize/focus/visibilitychange plus a permanent
        // body transform:translateZ(0). The transform creates a
        // containing block for fixed descendants, re-anchoring the
        // page's fixed bottom toolbar, and the synthetic resizes made
        // the page visibly jump/shake on open and tap. Resume +
        // invalidate once is enough to repaint a hidden view.
        try {
            w.setVisibility(View.VISIBLE);
            w.onResume();
            w.resumeTimers();
            // 1.9.4: no invalidate(); forcing a repaint of a live
            // WebView surface flashes a blank frame.
        } catch (Exception ignored) { }
    }

    /** JS -> Java: assistant reply activity in this account's page. */
    private final class ReplyBridge {
        private final String accountId;
        ReplyBridge(String accountId) { this.accountId = accountId; }
        @JavascriptInterface
        public void onReply() {
            uiHandler.post(() -> onReplyActivity(accountId));
        }
        @JavascriptInterface
        public void quotaResult(String label) {
            uiHandler.post(() -> onQuotaResult(accountId, label));
        }
    }

    /**
     * MutationObserver watcher: baseline = assistant-ish node count +
     * body text length; a debounced growth burst reports ONE reply.
     * Reset on account open so history rendering never counts.
     */
    private static final String REPLY_WATCH_SCRIPT =
            "(function(){try{"
            + "function sig(){var n=document.querySelectorAll("
            + "'[data-message-author-role=assistant],[class*=assistant i],"
            + "[data-testid*=assistant i]').length;"
            // textContent, not innerText: innerText forces a full
            // synchronous layout of the (long) conversation body.
            + "var t=document.body?(document.body.textContent||'').length:0;"
            + "return {n:n,t:t};}"
            + "window.__mhReplyReset=function(){window.__mhReplyBase=sig();"
            + "window.__mhReplyAt=Date.now();};"
            + "if(window.__mhReplyWatching){return;}"
            + "window.__mhReplyWatching=true;window.__mhReplyReset();"
            + "var timer=null;"
            + "function check(){var b=window.__mhReplyBase||{n:0,t:0};var c=sig();"
            + "if(Date.now()-(window.__mhReplyAt||0)<4000){window.__mhReplyBase=c;return;}"
            + "if(c.n>b.n||c.t>b.t+120){"
            + "window.__mhReplyBase=c;"
            + "try{AiProBridge.onReply();}catch(e){}}"
            + "else if(c.t<b.t){window.__mhReplyBase=c;}}"
            + "var obs=new MutationObserver(function(){"
            + "if(timer)clearTimeout(timer);timer=setTimeout(check,2500);});"
            + "function start(){if(document.body){"
            + "obs.observe(document.body,{childList:true,subtree:true,characterData:true});"
            + "window.__mhReplyReset();}}"
            + "if(document.body)start();"
            + "else document.addEventListener('DOMContentLoaded',start);"
            + "var titleEl=document.querySelector('title');"
            + "if(titleEl){new MutationObserver(function(){"
            + "if(timer)clearTimeout(timer);timer=setTimeout(check,2500);})"
            + ".observe(titleEl,{childList:true});}"
            + "}catch(e){}})()";

    private void onReplyActivity(String accountId) {
        Account a = findAccount(accountId);
        if (a == null || !liveViews.containsKey(accountId)
                || !onAccountHost(a)) return;
        boolean viewing = appForeground && inWebView
                && accountId.equals(activeId);
        if (viewing) {
            if (a.unread > 0) { a.unread = 0; saveAccounts(); refreshAll(); }
            return;
        }
        long now = System.currentTimeMillis();
        Long last = lastReplyNotifyAt.get(accountId);
        if (last != null && now - last < 15_000) return; // one per burst
        lastReplyNotifyAt.put(accountId, now);
        a.unread++;
        saveAccounts();
        refreshAll();
        // System notification when backgrounded or another account open.
        notifyNewReply(a);
    }

    private void notifyNewReply(Account a) {
        try {
            NotificationManager nm = (NotificationManager)
                    getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                    "aipro_replies", "新回复",
                    NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("已打开（保活）账号的新回复提醒");
            nm.createNotificationChannel(channel);
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(
                            "android.permission.POST_NOTIFICATIONS")
                            != PackageManager.PERMISSION_GRANTED) {
                return; // in-app badge still shows; permission-safe
            }
            Intent open = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("aipro://account/" + Uri.encode(a.id)));
            open.setPackage(getPackageName());
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(this,
                    ("reply-" + a.id).hashCode(), open,
                    PendingIntent.FLAG_UPDATE_CURRENT
                            | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, "aipro_replies")
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(displayName(a) + " · " + a.platformLabel())
                    .setContentText("有新回复（" + a.unread + " 条未读）")
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .build();
            nm.notify(("reply-" + a.id).hashCode(), n);
        } catch (Exception ignored) { }
    }

    private void cancelReplyNotification(Account a) {
        try {
            NotificationManager nm = (NotificationManager)
                    getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(("reply-" + a.id).hashCode());
        } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------ quota

    private String quotaSubtitle(Account a) {
        return QuotaProbe.subtitle(a.quotaText, a.quotaResetText,
                a.quotaReason, a.quotaCheckedAt, System.currentTimeMillis());
    }

    /** Record a probe verdict; persists + refreshes only on change. */
    private void recordQuotaReason(Account a, String reason) {
        String r = QuotaProbe.sanitizeReason(reason);
        if (r.equals(a.quotaReason)) return;
        a.quotaReason = r;
        saveAccounts();
        refreshAll();
    }

    private void extractQuota(Account a) {
        extractQuotaAttempt(a, 0, false);
    }

    /**
     * Quota probe inside the account's logged-in page (QuotaProbe:
     * desktop-parity signals + platform endpoints). Heavy probe: only
     * for the account being viewed, at most every 15 minutes; a
     * no-signal/error verdict retries twice (8s/20s) because SPA
     * usage data often lands after first paint. Login/off-host pages
     * record their precise reason instead of probing.
     */
    private void extractQuotaAttempt(Account a, int attempt, boolean force) {
        WebView w = liveViews.get(a.id);
        if (w == null || !inWebView || !a.id.equals(activeId)) return;
        boolean loginPage = isLoginUrl(a, w.getUrl());
        boolean offHost = !onAccountHost(a);
        // A forced manual re-check on muse/hark tries native first
        // even on a login/off-host page: cookies may have just been
        // imported while the page verdict is stale.
        // Retries rerun native too: a transient native failure
        // (WAF 403, cookie race) previously had no second chance,
        // only the weaker in-page probe.
        boolean nativeFirst = NativeQuota.supports(a.platform)
                && (force || (!loginPage && !offHost));
        if (!nativeFirst) {
            if (loginPage) {
                recordQuotaReason(a, QuotaProbe.NOT_LOGGED_IN);
                return;
            }
            if (offHost) {
                recordQuotaReason(a, QuotaProbe.OFF_HOST);
                return;
            }
        }
        long now = System.currentTimeMillis();
        if (!force && attempt == 0) {
            Long last = lastQuotaCheckAt.get(a.id);
            if (last != null && now - last < 900_000) return;
            // Short cooldown on attempt (2 min), full 15 min only on
            // success (applyQuotaResult): one transient failure used
            // to lock quota out for the whole 15 minutes.
            lastQuotaCheckAt.put(a.id, now - 900_000 + 120_000);
            quotaAttempts.put(a.id, 0);
        }
        quotaAttempts.put(a.id, attempt);
        if (nativeFirst) {
            extractQuotaNative(a, w);
            return;
        }
        w.evaluateJavascript(QuotaProbe.probeScript(a.platform), null);
    }

    /**
     * Native quota first (muse/hark): protocol HTTP with this
     * account profile's cookies (CookieManager) via
     * HttpURLConnection on a background thread; the in-page probe is
     * only the fallback when native returns no explicit signal.
     * Cookie values stay in the request header — never stored/logged.
     */
    private void extractQuotaNative(Account a, WebView w) {
        if (!nativeQuotaInFlight.add(a.id)) return;
        String cookieHeader = nativeCookieHeader(a);
        String userAgent = "";
        try {
            userAgent = w.getSettings().getUserAgentString();
        } catch (Exception ignored) { }
        final String header = cookieHeader;
        final String ua = userAgent;
        new Thread(() -> {
            NativeQuota.Result res =
                    NativeQuota.fetch(a.platform, header, ua);
            uiHandler.post(() -> {
                nativeQuotaInFlight.remove(a.id);
                if (!activityAlive() || findAccount(a.id) == null) return;
                String detail = res.detail
                        + (res.endpoints.isEmpty() ? ""
                                : " · 已试 " + String.join(" ",
                                        res.endpoints));
                if (!res.label.isEmpty()) {
                    quotaNativeDetail.remove(a.id);
                    applyQuotaResult(a, res.label, QuotaProbe.OK,
                            "native", detail);
                    return;
                }
                WebView live = liveViews.get(a.id);
                boolean canProbePage = live != null && inWebView
                        && a.id.equals(activeId)
                        && !isLoginUrl(a, live.getUrl())
                        && onAccountHost(a);
                if (canProbePage) {
                    // Fall back to the in-page probe; keep the native
                    // diagnostics to merge into its result.
                    quotaNativeDetail.put(a.id, detail);
                    live.evaluateJavascript(
                            QuotaProbe.probeScript(a.platform), null);
                } else if (res.unauthenticated) {
                    applyQuotaResult(a, "", QuotaProbe.NOT_LOGGED_IN,
                            "", detail);
                } else {
                    applyQuotaResult(a, "", QuotaProbe.NO_SIGNAL,
                            "", detail);
                }
            });
        }, "aipro-native-quota").start();
    }

    private void scheduleQuotaRetry(Account a, String reason) {
        int attempt = quotaAttempts.getOrDefault(a.id, 0);
        if (!QuotaProbe.shouldRetry(reason, attempt)) return;
        Runnable old = quotaRetryTasks.remove(a.id);
        if (old != null) uiHandler.removeCallbacks(old);
        Runnable task = () -> {
            quotaRetryTasks.remove(a.id);
            // Still viewing this account? extractQuotaAttempt re-checks
            // login/host; a background account never probes.
            extractQuotaAttempt(a, attempt + 1, true);
        };
        quotaRetryTasks.put(a.id, task);
        uiHandler.postDelayed(task, QuotaProbe.retryDelayMs(attempt));
    }

    private void onQuotaResult(String accountId, String payload) {
        Account a = findAccount(accountId);
        if (a == null || !onAccountHost(a)) return;
        String label = "";
        String reason = QuotaProbe.NO_SIGNAL;
        String source = "";
        String detail = "";
        try {
            JSONObject o = payload != null && payload.trim().startsWith("{")
                    ? new JSONObject(payload) : null;
            if (o != null) {
                label = o.optString("label", "");
                reason = QuotaProbe.sanitizeReason(
                        o.optString("reason", QuotaProbe.NO_SIGNAL));
                source = o.optString("source", "");
                int tried = Math.max(0, o.optInt("tried", 0));
                int ok = Math.max(0, o.optInt("ok", 0));
                int lines = Math.max(0, o.optInt("lines", 0));
                int payloads = Math.max(0, o.optInt("payloads", 0));
                detail = "尝试接口 " + tried + " 个，响应 " + ok
                        + " 个，页面信号 " + lines + " 条，用量数据 "
                        + payloads + " 份";
            } else if (payload != null) {
                label = payload; // legacy bare-label bridge payload
                reason = label.trim().isEmpty()
                        ? QuotaProbe.NO_SIGNAL : QuotaProbe.OK;
            }
        } catch (Exception e) {
            reason = QuotaProbe.PROBE_ERROR;
        }
        // Merge the native attempt's diagnostics when this page-probe
        // result is its fallback.
        String nativeDetail = quotaNativeDetail.remove(a.id);
        if (nativeDetail != null && !nativeDetail.isEmpty()) {
            detail = detail.isEmpty() ? nativeDetail
                    : nativeDetail + "；页面探针：" + detail;
        }
        applyQuotaResult(a, label, reason, source, detail);
    }

    /** Shared quota verdict application (native HTTP + page probe). */
    private void applyQuotaResult(Account a, String label, String reason,
                                  String source, String detail) {
        if (label == null) label = "";
        if (label.length() > 160) label = label.substring(0, 160);
        label = label.replaceAll("[\\r\\n\\t]+", " ").trim();
        // Digit required, except explicit no-number verdicts from the
        // native parser （无限额度/已用尽/额度偏低 carry no digit and
        // were previously discarded as “unknown”).
        boolean found = !label.isEmpty()
                && (label.matches(".*\\d.*")
                        || label.contains("无限额度")
                        || label.contains("已用尽")
                        || label.contains("额度偏低")
                        || label.contains("额度充足"));
        a.quotaCheckedAt = System.currentTimeMillis();
        if (found) {
            // Success earns the full 15-minute throttle; failures
            // keep the short cooldown set at attempt start.
            lastQuotaCheckAt.put(a.id, a.quotaCheckedAt);
        }
        a.quotaReason = found ? QuotaProbe.OK
                : (QuotaProbe.OK.equals(reason)
                                || QuotaProbe.NEVER.equals(reason)
                        ? QuotaProbe.NO_SIGNAL : reason);
        a.quotaSource = found ? source : "";
        a.quotaDetail = detail;
        if (found) {
            // Split reset tail for the detail view; subtitle rejoins.
            int cut = label.indexOf(" · ");
            if (cut > 0 && label.substring(cut).contains("重置")) {
                a.quotaText = label.substring(0, cut);
                a.quotaResetText = label.substring(cut + 3);
            } else {
                a.quotaText = label;
                a.quotaResetText = "";
            }
            Runnable pending = quotaRetryTasks.remove(a.id);
            if (pending != null) uiHandler.removeCallbacks(pending);
        }
        saveAccounts();
        refreshAll();
        if (!found) scheduleQuotaRetry(a, a.quotaReason);
    }

    /** 我页「额度检测诊断」cell value: coverage + freshest check. */
    private String quotaDiagnosticsSummary() {
        if (accounts.isEmpty()) return "暂无账号";
        int found = 0;
        long latest = 0;
        for (Account a : accounts) {
            if (a.quotaText != null && !a.quotaText.trim().isEmpty()
                    && QuotaProbe.OK.equals(a.quotaReason)) found++;
            latest = Math.max(latest, a.quotaCheckedAt);
        }
        String when = latest > 0
                ? " · 最近 " + new SimpleDateFormat("MM-dd HH:mm",
                        Locale.ROOT).format(new Date(latest))
                : " · 尚未检测";
        return found + "/" + accounts.size() + " 已检出" + when;
    }

    /** Per-account last probe result/reason; re-probe the open one. */
    private void showQuotaDiagnostics() {
        if (accounts.isEmpty()) {
            emptyDialog("额度检测诊断", "还没有账号。添加账号并登录后，"
                    + "打开对话会自动检测额度。", null, null);
            return;
        }
        StringBuilder sb = new StringBuilder(
                "额度优先用账号自己的 Cookie 直连平台用量接口"
                + "（Muse 订阅接口/Hark 账单汇总），检不到再探页面信号，"
                + "绝不编造。\n");
        for (Account a : accounts) {
            String when = a.quotaCheckedAt > 0
                    ? new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT)
                            .format(new Date(a.quotaCheckedAt)) : "";
            sb.append("\n· ").append(displayName(a))
              .append("（").append(a.platformLabel()).append("）：")
              .append(QuotaProbe.diagnosticsLine(a.quotaText,
                      a.quotaResetText, a.quotaReason, a.quotaSource,
                      a.quotaDetail, when))
              .append("\n");
        }
        Account active = findAccount(activeId);
        AlertDialog.Builder b = dialog().setTitle("额度检测诊断")
                .setMessage(sb.toString())
                .setNegativeButton("关闭", null);
        if (active != null && inWebView && liveViews.containsKey(active.id)) {
            b.setPositiveButton("重新检测当前账号", (d, w) -> {
                lastQuotaCheckAt.remove(active.id);
                extractQuotaAttempt(active, 0, true);
                toast("正在重新检测「" + displayName(active) + "」额度…");
            });
        } else {
            sb.append("\n打开某个账号的对话后会自动检测（每 15 分钟至多一次，"
                    + "检不出会自动重试两次）。");
            b.setMessage(sb.toString());
        }
        b.show();
    }

    // ------------------------------------------- Google 登录被拦截

    /** JS -> Java: Google block-page probe (title/text only). */
    private final class GoogleBlockBridge {
        private final String accountId;
        private final WebView view;
        private final boolean popup;
        GoogleBlockBridge(String accountId, WebView view, boolean popup) {
            this.accountId = accountId;
            this.view = view;
            this.popup = popup;
        }
        @JavascriptInterface
        public void googleBlockResult(String url, String title, String text) {
            uiHandler.post(() -> onGoogleBlockProbe(
                    accountId, view, popup, url, title, text));
        }
    }

    /**
     * After a page finishes on the Google auth host, probe for the
     * disallowed_useragent block page. Normal Google sign-in pages
     * never match (WebCompat.googleBlockReason needs a block phrase).
     */
    private void maybeGoogleBlockProbe(WebView view, String url,
                                       Account account, boolean popup) {
        if (view == null || account == null) return;
        if (!WebCompat.isGoogleAuthHost(WebCompat.hostOf(url))
                && (url == null
                        || !url.toLowerCase(Locale.ROOT)
                                .contains("disallowed_useragent"))) {
            return;
        }
        long now = System.currentTimeMillis();
        Long lastProbe = lastGoogleBlockProbeAt.get(account.id);
        if (lastProbe != null && now - lastProbe < 5_000) return;
        lastGoogleBlockProbeAt.put(account.id, now);
        view.evaluateJavascript(WebCompat.GOOGLE_BLOCK_PROBE_JS, null);
    }

    private void onGoogleBlockProbe(String accountId, WebView view,
                                    boolean popup, String url,
                                    String title, String text) {
        Account a = findAccount(accountId);
        if (a == null || !activityAlive() || !inWebView
                || !accountId.equals(activeId)) return;
        if (WebCompat.googleBlockReason(url, title, text) == null) return;
        long now = System.currentTimeMillis();
        Long last = lastGoogleBlockAt.get(accountId);
        if (last != null && now - last < 60_000) return;
        lastGoogleBlockAt.put(accountId, now);
        showGoogleBlockDialog(a, view, popup);
    }

    /**
     * Google refuses embedded-WebView sign-in (disallowed_useragent):
     * offer the three working alternatives instead of leaving the
     * user on Google's dead-end page.
     */
    private void showGoogleBlockDialog(Account a, WebView view,
                                       boolean popup) {
        boolean gemini = "gemini".equals(a.platform);
        // Hark: many accounts have no password, and Google sign-in in
        // the embedded view is a dead end. Lead with the guided
        // real-browser cookie import (the 叠号 shape: capture cookies
        // in the user's real browser, use them directly); email login
        // stays available.
        boolean hark = "hark".equals(a.platform);
        String message = "Google 不允许在应用内嵌窗口里完成 Google 登录"
                + "（disallowed_useragent /「此浏览器或应用可能不安全」），"
                + "这不是密码错误，重复尝试也不会通过。\n\n"
                + (gemini
                        ? "Gemini 只能用 Google 账号登录，没有邮箱密码入口，"
                                + "请用系统浏览器登录后导入 Cookie。"
                        : hark
                        ? "推荐从真实浏览器导入 Cookie：① 在 Chrome 打开 "
                                + "app.hark.com 并登录；② 用 Cookie 导出扩展"
                                + "（或开发者工具→网络→任一请求）复制 Cookie；"
                                + "③ 回到这里点「从真实浏览器导入 Cookie」粘贴。"
                                + "也可以改用邮箱密码登录。"
                        : "改用「" + a.platformLabel()
                                + "」的邮箱密码登录最省事；"
                                + "或在系统浏览器登录后导入 Cookie。");
        String[] items = hark
                ? new String[]{
                        "从真实浏览器导入 Cookie（推荐）",
                        "邮箱密码登录",
                        "在系统浏览器打开 Hark",
                        "留在当前页"}
                : new String[]{
                        "邮箱密码登录" + (gemini ? "（Gemini 不支持）" : "（推荐）"),
                        "系统浏览器登录",
                        "Cookie 导入登录",
                        "留在当前页"};
        dialog().setTitle("Google 登录被拦截 · " + displayName(a))
                .setMessage(message)
                .setItems(items, (d, which) -> {
                    if (which == 3) return;
                    if (popup && view != null) closePopupOverlay(view);
                    if (hark) {
                        if (which == 0) {
                            promptCookieImport(a);
                        } else if (which == 1) {
                            WebView main = liveViews.get(a.id);
                            if (main != null) {
                                main.loadUrl("https://hark.com/login");
                            } else {
                                showAccount(a.id);
                            }
                        } else {
                            showSystemBrowserGuidance(a);
                        }
                        return;
                    }
                    if (which == 0) {
                        if (gemini) {
                            toast("Gemini 没有邮箱登录，请用系统浏览器 + Cookie 导入");
                        }
                        WebView main = liveViews.get(a.id);
                        if (main != null) main.loadUrl(a.homeUrl());
                        else showAccount(a.id);
                    } else if (which == 1) {
                        showSystemBrowserGuidance(a);
                    } else {
                        promptCookieImport(a);
                    }
                })
                .show();
    }

    /**
     * System-browser login does NOT transfer into the app by itself
     * (per-account isolation): explain the Cookie-import bridge, then
     * open the platform URL in the system browser.
     */
    private void showSystemBrowserGuidance(Account a) {
        dialog().setTitle("系统浏览器登录 · " + a.platformLabel())
                .setMessage("1. 点「打开系统浏览器」，在浏览器里登录「"
                        + a.platformLabel() + "」。\n"
                        + "2. 登录后复制该站点的 Cookie 请求头"
                        + "（浏览器开发者工具 → 网络 → 任一请求 → "
                        + "Cookie，或 Cookie 导出扩展）。\n"
                        + "3. 回 AI Pro，长按该账号 →「导入 Cookie 登录」粘贴，"
                        + "登录态只写入这个账号的隔离配置。\n\n"
                        + "注意：只在系统浏览器登录不会自动同步到应用内，"
                        + "必须完成第 2、3 步；Cookie 等同密码，只从你自己的"
                        + "浏览器复制，不要发给任何人。")
                .setPositiveButton("打开系统浏览器", (d, w) -> {
                    String url = "hark".equals(a.platform)
                            ? "https://app.hark.com" : a.homeUrl();
                    if (!url.startsWith("https://")
                            && !url.startsWith("http://")) {
                        toast("该账号网址无法在系统浏览器打开");
                        return;
                    }
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,
                                Uri.parse(url)));
                    } catch (Exception e) {
                        toast("没有可用的系统浏览器");
                    }
                })
                .setNeutralButton("Cookie 导入", (d, w) -> promptCookieImport(a))
                .setNegativeButton("取消", null)
                .show();
    }

    // ---------------------------------------------------------- 群聊

    private String fillComposerJs(String text, boolean send) {
        return "(function(){var t=" + JSONObject.quote(text) + ";"
                + "var els=[].slice.call(document.querySelectorAll("
                + "'textarea,[contenteditable=true]')).filter(function(e){"
                + "var r=e.getBoundingClientRect();"
                + "var ph=((e.getAttribute('placeholder')||'')+' '"
                + "+(e.getAttribute('aria-label')||'')).toLowerCase();"
                + "return r.width>=120&&r.height>=20"
                + "&&!/search|搜索|password|密码|email|邮箱/.test(ph);});"
                + "els.sort(function(x,y){return y.getBoundingClientRect().width"
                + "-x.getBoundingClientRect().width;});"
                + "var el=els[0];"
                + "if(!el)return 'none';el.focus();"
                + "if(el.tagName==='TEXTAREA'){"
                + "var s=Object.getOwnPropertyDescriptor("
                + "window.HTMLTextAreaElement.prototype,'value').set;"
                + "s.call(el,t);"
                + "el.dispatchEvent(new Event('input',{bubbles:true}));}"
                + "else{document.execCommand('selectAll',false,null);"
                + "document.execCommand('insertText',false,t);}"
                + (send
                    ? "var btns=[].slice.call(document.querySelectorAll('button'));"
                      + "for(var i=0;i<btns.length;i++){var b=btns[i];"
                      + "var lab=((b.getAttribute('aria-label')||'')+' '+(b.title||''))"
                      + ".toLowerCase();"
                      + "if(/send|发送|submit/.test(lab)&&!b.disabled){b.click();"
                      + "return 'sent';}}"
                      + "el.dispatchEvent(new KeyboardEvent('keydown',"
                      + "{key:'Enter',code:'Enter',keyCode:13,bubbles:true}));"
                      + "return 'filled-nosend';"
                    : "return 'filled';")
                + "})()";
    }

    /** 群聊： pick accounts (unopened ones are opened), send one prompt
     *  to all, per-account status, tap a result to view its reply. */
    private void groupChat() {
        if (accounts.isEmpty()) { toast("暂无账号"); return; }
        String[] names = new String[accounts.size()];
        boolean[] checked = new boolean[accounts.size()];
        for (int i = 0; i < accounts.size(); i++) {
            Account a = accounts.get(i);
            names[i] = displayName(a) + " · " + a.platformLabel()
                    + (liveViews.containsKey(a.id) ? "（已打开）" : "");
            checked[i] = liveViews.containsKey(a.id);
        }
        dialog().setTitle("发起群聊 · 选择账号")
                .setMultiChoiceItems(names, checked,
                        (d, which, isChecked) -> checked[which] = isChecked)
                .setPositiveButton("下一步", (d, w) -> {
                    List<Account> selected = new ArrayList<>();
                    for (int i = 0; i < accounts.size(); i++) {
                        if (checked[i]) selected.add(accounts.get(i));
                    }
                    if (selected.isEmpty()) { toast("请先勾选账号"); return; }
                    groupChatCompose(selected);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void groupChatCompose(List<Account> selected) {
        EditText input = formInput("发给 " + selected.size()
                + " 个账号的同一条消息…", true);
        input.setMinLines(3);
        dialog().setTitle("群聊（" + selected.size() + " 个账号）")
                .setMessage("未打开的账号会自动打开（需已登录）；"
                        + "回复会以未读角标/通知提醒。")
                .setView(dialogForm(input))
                .setPositiveButton("直接发送", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) { toast("消息不能为空"); return; }
                    groupChatSend(selected, text, true);
                })
                .setNeutralButton("只填入输入框", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) { toast("消息不能为空"); return; }
                    groupChatSend(selected, text, false);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void groupChatSend(List<Account> selected, String text,
                               boolean send) {
        // Keep every selected view live for replies (temporary cap lift).
        liveCapOverride = Math.max(liveCapOverride, selected.size());
        Map<String, String> status = new LinkedHashMap<>();
        for (Account a : selected) {
            boolean wasLive = liveViews.containsKey(a.id);
            obtainWebView(a);
            status.put(a.id, wasLive ? "发送中…" : "已打开页面，等待加载…");
        }
        toast("群聊" + (send ? "发送" : "填入") + "中（"
                + selected.size() + " 个账号）…");
        // Newly opened pages need load time; retry failures once.
        uiHandler.postDelayed(
                () -> groupChatAttempt(selected, text, send, status, 1), 1500);
    }

    private void groupChatAttempt(List<Account> selected, String text,
                                  boolean send, Map<String, String> status,
                                  int attempt) {
        final int[] pending = {0};
        for (Account a : selected) {
            String cur = status.get(a.id);
            if (cur != null && (cur.startsWith("已发送")
                    || cur.startsWith("已填入"))) continue;
            WebView view = liveViews.get(a.id);
            if (view == null) {
                status.put(a.id, "页面已关闭");
                continue;
            }
            pending[0]++;
            view.evaluateJavascript(fillComposerJs(text, send), value -> {
                String r = jsString(value);
                if ("sent".equals(r)) status.put(a.id, "已发送 ✓");
                else if ("filled".equals(r)) status.put(a.id, "已填入输入框");
                else if ("filled-nosend".equals(r)) {
                    status.put(a.id, "已填入，未找到发送按钮（请手动发送）");
                } else {
                    status.put(a.id, "未找到输入框（可能未登录或仍在加载）");
                }
                if (--pending[0] == 0) {
                    boolean anyFail = false;
                    for (String v : status.values()) {
                        if (v.startsWith("未找到")) anyFail = true;
                    }
                    if (anyFail && attempt < 2) {
                        uiHandler.postDelayed(() -> groupChatAttempt(
                                selected, text, send, status, attempt + 1),
                                3000);
                    } else {
                        groupChatResults(selected, status);
                    }
                }
            });
        }
        if (pending[0] == 0) {
            groupChatResults(selected, status);
        } else {
            final int pendingAtStart = pending[0];
            uiHandler.postDelayed(() -> {
                if (pending[0] > 0 && pending[0] <= pendingAtStart) {
                    pending[0] = 0;
                    for (Account a : selected) {
                        String cur = status.get(a.id);
                        if (cur != null && (cur.startsWith("发送中")
                                || cur.startsWith("已打开"))) {
                            status.put(a.id, "页面无响应（可能仍在加载）");
                        }
                    }
                    groupChatResults(selected, status);
                }
            }, 15_000);
        }
    }

    private void groupChatResults(List<Account> selected,
                                  Map<String, String> status) {
        // Temporary cap lift ends with the group round; leaving it set
        // kept every group view live forever (memory/battery).
        liveCapOverride = 0;
        evictOverflow(activeId);
        List<String> items = new ArrayList<>();
        for (Account a : selected) {
            items.add(displayName(a) + " · " + a.platformLabel()
                    + "\n" + status.get(a.id));
        }
        listDialog("群聊结果（点按查看该账号回复）", items,
                idx -> showAccount(selected.get(idx).id));
    }

    // ---------------------------------------------- custom identity

    private void customIdentityMenu(Account a) {
        boolean hasCustomName = a.customName != null && !a.customName.isEmpty();
        boolean hasCustomAvatar = a.customAvatarFile != null
                && !a.customAvatarFile.isEmpty();
        showBottomSheet("自定义形象 · " + displayName(a),
                new String[]{
                        hasCustomName ? "修改自定义名称" : "设置自定义名称",
                        hasCustomAvatar ? "更换自定义头像" : "选择自定义头像",
                        "重新获取自动形象",
                        "恢复自动形象（清除自定义）"},
                3,
                new Runnable[]{
                        () -> promptName("自定义名称",
                                hasCustomName ? a.customName : displayName(a),
                                name -> {
                                    a.customName = name;
                                    saveAccounts();
                                    refreshAll();
                                    toast("已设置自定义名称，自动同步不会覆盖");
                                }),
                        () -> {
                            pendingCustomAvatarId = a.id;
                            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                            i.setType("image/*");
                            i.addCategory(Intent.CATEGORY_OPENABLE);
                            startActivityForResult(i, REQ_CUSTOM_AVATAR);
                        },
                        () -> manualSyncProfile(a),
                        () -> {
                            a.customName = "";
                            if (hasCustomAvatar) {
                                try {
                                    new File(new File(getFilesDir(), "avatars"),
                                            a.customAvatarFile).delete();
                                } catch (Exception ignored) { }
                                a.customAvatarFile = "";
                            }
                            avatarCache.remove(a.id);
                            avatarCacheFile.remove(a.id);
                            a.identityFetched = false;
                            saveAccounts();
                            refreshAll();
                            toast("已恢复自动形象，打开对话后重新获取");
                            if (liveViews.containsKey(a.id)) {
                                scheduleProfileCheck(a, 600, true);
                            }
                        },
                });
    }

    private void handleCustomAvatarResult(Uri uri) {
        String id = pendingCustomAvatarId;
        pendingCustomAvatarId = null;
        Account a = id == null ? null : findAccount(id);
        if (a == null || uri == null) return;
        new Thread(() -> {
            Bitmap bmp = null;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeStream(in, null, bounds);
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                    throw new Exception("图片无法解码");
                }
                int sample = 1;
                while (bounds.outWidth / (sample * 2) >= 256
                        && bounds.outHeight / (sample * 2) >= 256) {
                    sample *= 2;
                }
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = sample;
                try (InputStream in2 =
                             getContentResolver().openInputStream(uri)) {
                    bmp = BitmapFactory.decodeStream(in2, null, opts);
                }
            } catch (Exception e) {
                uiHandler.post(() -> toast("设置头像失败：" + e.getMessage()));
                return;
            }
            try {
                if (bmp == null) throw new Exception("图片无法解码");
                int side = Math.min(bmp.getWidth(), bmp.getHeight());
                Bitmap square = Bitmap.createBitmap(bmp,
                        (bmp.getWidth() - side) / 2,
                        (bmp.getHeight() - side) / 2, side, side);
                Bitmap scaled = Bitmap.createScaledBitmap(square, 256, 256, true);
                File dir = new File(getFilesDir(), "avatars");
                if (!dir.exists()) dir.mkdirs();
                String fileName = "custom-" + a.id + ".jpg";
                try (FileOutputStream out =
                             new FileOutputStream(new File(dir, fileName))) {
                    scaled.compress(Bitmap.CompressFormat.JPEG, 90, out);
                }
                uiHandler.post(() -> {
                    a.customAvatarFile = fileName;
                    avatarCache.put(a.id, scaled);
                    avatarCacheFile.put(a.id, fileName);
                    saveAccounts();
                    refreshAll();
                    toast("已设置自定义头像，自动同步不会覆盖");
                });
            } catch (Exception e) {
                uiHandler.post(() -> toast("设置头像失败：" + e.getMessage()));
            }
        }).start();
    }

    // ------------------------------------------- NAS WebDAV sync/backup
    // Preset host yuanyiwei.top (fnOS/飞牛）, WebDAV 5005 HTTP / 5006
    // HTTPS. Account/password are filled by the user in-app and stored
    // AndroidKeyStore-encrypted; nothing is hardcoded or logged.
    // Sync file: ai-pro-sync.enc.json under the configured base URL
    // (a base URL ending in .json is used as-is). Envelope reuses the
    // encrypted-backup format; sync password != WebDAV password.

    private boolean nasServiceMode() {
        // Default is the simple NAS-service form; WebDAV is advanced.
        // Anyone who configured WebDAV has nasMode stored explicitly.
        return prefs != null
                && "service".equals(prefs.getString("nasMode", "service"));
    }

    private String nasServiceUrl() {
        String url = prefs.getString("nasServiceUrl",
                "http://yuanyiwei.top:18787").trim();
        String normalized = normalizeNasAddress(url);
        return normalized.isEmpty() ? url : normalized;
    }

    /** Forgiving NAS address (mirror desktop normalizeNasAddress):
     *  paste without scheme/port, trailing /sync etc. '' = invalid. */
    private static String normalizeNasAddress(String input) {
        if (input == null) return "";
        String s = input.replaceAll("\\s+", "");
        if (s.isEmpty()) return "";
        if (!s.regionMatches(true, 0, "https://", 0, 8)
                && !s.regionMatches(true, 0, "http://", 0, 7)) {
            s = "http://" + s;
        }
        try {
            java.net.URI uri = new java.net.URI(s);
            String host = uri.getHost();
            if (host == null || host.isEmpty() || uri.getUserInfo() != null) {
                return "";
            }
            int port = uri.getPort() > 0 ? uri.getPort() : 18787;
            String path = uri.getPath() == null ? "" : uri.getPath();
            while (path.endsWith("/")) {
                path = path.substring(0, path.length() - 1);
            }
            if (!path.isEmpty() && !path.equalsIgnoreCase("/sync")
                    && !path.equalsIgnoreCase("/health")
                    && !path.equalsIgnoreCase("/sync/meta")) {
                return "";
            }
            String h = host.contains(":") ? "[" + host + "]" : host;
            return uri.getScheme().toLowerCase(Locale.ROOT)
                    + "://" + h + ":" + port;
        } catch (Exception e) {
            return "";
        }
    }

    /** Plain-Chinese sync error: what happened + what to do (mirror
     *  desktop friendlySyncError). Never show raw HTTP/English. */
    private String syncHttpError(int code) {
        if (code == 401 || code == 403) {
            return nasServiceMode()
                    ? "访问令牌不正确（或还没填）。怎么办：打开 NAS 上 AI Pro 同步的状态页核对令牌，"
                            + "把同一串令牌粘贴到同步设置里，三端填同一个；忘了令牌就在飞牛"
                            + "「应用设置 → AI Pro 同步」重置一个，再更新三端。"
                    : "WebDAV 账号或密码不正确。怎么办：核对高级设置里的 WebDAV 账号密码"
                            + "（飞牛账号），并确认 NAS 已开启 WebDAV 服务。";
        }
        if (code == 404) {
            return nasServiceMode()
                    ? "连上了这个地址，但没找到 AI Pro 同步服务。怎么办：确认地址是 NAS 状态页上"
                            + "复制的那个（带 :18787 端口），且飞牛里 AI Pro 同步应用正在运行。"
                    : "NAS 上还没有同步文件或目录不存在。怎么办：核对高级设置里的 WebDAV 路径，"
                            + "或先在另一台设备保存并同步一次。";
        }
        if (code == 409 || code == 412) {
            return "另一台设备刚刚同步过。怎么办：不用处理，稍等几秒再点一次"
                    + "「立即同步」，会自动合并。";
        }
        if (code == 413) {
            return "同步数据太大了，NAS 拒绝接收。怎么办：减少开启「同步登录状态」的账号后再试。";
        }
        if (code == 429) {
            return "同步太频繁，被 NAS 暂时限流。怎么办：等一分钟再试，自动同步也会自己重试。";
        }
        if (code >= 500) {
            return "NAS 同步服务出错了（HTTP " + code + "）。怎么办：在飞牛里重启 "
                    + "AI Pro 同步应用后再试；自动同步会自己重试。";
        }
        return "NAS 返回了意外的结果（HTTP " + code + "）。怎么办：核对地址和令牌，"
                + "确认飞牛里 AI Pro 同步应用是最新版且正在运行。";
    }

    private String syncNetError(Exception e) {
        String msg = e == null || e.getMessage() == null ? "" : e.getMessage();
        if (msg.toLowerCase(Locale.ROOT).contains("timeout")
                || msg.toLowerCase(Locale.ROOT).contains("timed out")) {
            return "连接 NAS 超时。怎么办：确认 NAS 开机、AI Pro 同步应用在运行，"
                    + "手机与 NAS 在同一网络（外网需先连 VPN 或 FN Connect），再试一次。";
        }
        return "连不上 NAS。怎么办：确认地址没填错、NAS 开机且 AI Pro 同步应用在运行，"
                + "手机与 NAS 在同一网络（外网需先连 VPN 或 FN Connect），再试一次。";
    }

    private static final String SYNC_PASSWORD_ERROR =
            "同步密码不正确，解不开 NAS 上的同步文件。怎么办：三端必须填同一个同步密码；"
                    + "如果忘了，只能三端一起改成一个新密码，并在一台设备的高级设置里手动上传覆盖。";

    /** Short status for list rows: 已同步 HH:mm / 未配置 / 同步失败. */
    private String nasStatusShort() {
        if (!nasConfigured()) return "未配置";
        if (!prefs.getString("syncLastError", "").isEmpty()) return "同步失败，点开看原因";
        long at = prefs.getLong("syncLocalUpdatedAt", 0);
        if (at <= 0) return "已配置，未同步";
        return "已同步 " + new java.text.SimpleDateFormat("HH:mm",
                Locale.getDefault()).format(new java.util.Date(at));
    }

    /** Full plain status for the sync menu / settings header. */
    private String nasStatusText() {
        if (!nasConfigured()) {
            return "还没配置。填 NAS 地址、访问令牌、同步密码三项，点保存即可。";
        }
        String err = prefs.getString("syncLastError", "");
        if (!err.isEmpty()) {
            String text = "同步失败：" + err;
            long retryAt = prefs.getLong("syncNextRetryAt", 0);
            if (retryAt > System.currentTimeMillis()) {
                text += "（" + new java.text.SimpleDateFormat("HH:mm",
                        Locale.getDefault()).format(new java.util.Date(retryAt))
                        + " 自动重试）";
            }
            return text;
        }
        long at = prefs.getLong("syncLocalUpdatedAt", 0);
        if (at <= 0) return "已配置，还没同步过。点「立即同步」试一次。";
        String text = "已同步 " + new java.text.SimpleDateFormat("HH:mm",
                Locale.getDefault()).format(new java.util.Date(at));
        String dev = prefs.getString("syncLastDevice", "");
        if (!dev.isEmpty()) text += " · " + dev;
        if (prefs.getBoolean("nasAutoSync", true)) text += " · 自动同步已开启";
        return text;
    }

    private boolean nasConfigured() {
        if (prefs == null) return false;
        // A preset address alone is not "configured": without a sync
        // password nothing can sync, and the UI must say 未配置.
        if (decryptPref("syncPassEnc").trim().length() < 8) return false;
        if (nasServiceMode()) return !nasServiceUrl().isEmpty();
        return !prefs.getString("nasUser", "").isEmpty()
                && !decryptPref("nasPassEnc").isEmpty();
    }

    private String nasBaseUrl() {
        String host = prefs.getString("nasHost", "yuanyiwei.top").trim();
        if (host.startsWith("http://") || host.startsWith("https://")) {
            return host;
        }
        boolean https = prefs.getBoolean("nasHttps", false);
        int port = prefs.getInt("nasPort", https ? 5006 : 5005);
        String path = prefs.getString("nasPath", "/ai-pro/").trim();
        if (!path.startsWith("/")) path = "/" + path;
        return (https ? "https://" : "http://") + host + ":" + port + path;
    }

    private String nasFileUrl() {
        String base = nasBaseUrl();
        if (base.endsWith(".json")) return base;
        if (!base.endsWith("/")) base += "/";
        return base + "ai-pro-sync.enc.json";
    }

    // --- AndroidKeyStore AES-GCM encrypted prefs (no AndroidX needed)
    private javax.crypto.SecretKey nasKey() throws Exception {
        java.security.KeyStore ks =
                java.security.KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias("aipro_nas")) {
            javax.crypto.KeyGenerator gen = javax.crypto.KeyGenerator
                    .getInstance(android.security.keystore.KeyProperties
                            .KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new android.security.keystore.KeyGenParameterSpec.Builder(
                    "aipro_nas",
                    android.security.keystore.KeyProperties.PURPOSE_ENCRYPT
                            | android.security.keystore.KeyProperties
                                    .PURPOSE_DECRYPT)
                    .setBlockModes(android.security.keystore.KeyProperties
                            .BLOCK_MODE_GCM)
                    .setEncryptionPaddings(android.security.keystore
                            .KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build());
            gen.generateKey();
        }
        return (javax.crypto.SecretKey) ks.getKey("aipro_nas", null);
    }

    private void encryptPref(String key, String value) {
        try {
            if (value == null || value.isEmpty()) {
                prefs.edit().remove(key).apply();
                return;
            }
            javax.crypto.Cipher c =
                    javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, nasKey());
            byte[] iv = c.getIV();
            byte[] data = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] joined = new byte[iv.length + data.length];
            System.arraycopy(iv, 0, joined, 0, iv.length);
            System.arraycopy(data, 0, joined, iv.length, data.length);
            prefs.edit().putString(key,
                    Base64.encodeToString(joined, Base64.NO_WRAP)).apply();
        } catch (Exception e) {
            toast("保存密码失败（系统密钥库不可用）");
        }
    }

    private String decryptPref(String key) {
        try {
            String stored = prefs.getString(key, "");
            if (stored.isEmpty()) return "";
            byte[] joined = Base64.decode(stored, Base64.DEFAULT);
            byte[] iv = java.util.Arrays.copyOfRange(joined, 0, 12);
            byte[] data = java.util.Arrays.copyOfRange(
                    joined, 12, joined.length);
            javax.crypto.Cipher c =
                    javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.DECRYPT_MODE, nasKey(),
                    new javax.crypto.spec.GCMParameterSpec(128, iv));
            return new String(c.doFinal(data), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    /** User tapped 保存/立即同步: report this round's outcome by toast. */
    private volatile boolean syncFeedbackPending;

    private void nasSyncMenu() {
        showBottomSheet("NAS 同步 · " + nasStatusText(),
                new String[]{"同步设置（地址 + 令牌 + 密码）", "立即同步",
                        "高级（手动上传下载 / 备份文件）"},
                -1,
                new Runnable[]{
                        this::nasSettings,
                        this::nasSyncNow,
                        this::nasSyncAdvancedMenu,
                });
    }

    private void nasSyncAdvancedMenu() {
        showBottomSheet("高级 · " + nasStatusText(),
                new String[]{"测试连接", "手动上传到 NAS", "手动从 NAS 下载",
                        "导出加密备份文件", "导入加密备份文件"},
                -1,
                new Runnable[]{
                        this::nasTest,
                        () -> nasUpload(),
                        () -> nasDownload(),
                        () -> promptBackupPassword(true),
                        () -> promptBackupPassword(false),
                });
    }

    /** 保存后/手动立即同步： one bidirectional round, plain feedback. */
    private void nasSyncNow() {
        if (!nasConfigured()) {
            toast("还没配置同步，先填地址、令牌和同步密码");
            nasSettings();
            return;
        }
        if (autoSyncRunning || syncTransferRunning) {
            toast("同步进行中，请稍候");
            return;
        }
        syncFeedbackPending = true;
        toast("正在连接 NAS 并同步…");
        nasAutoSync(true);
    }

    private void nasSettings() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(8), dp(24), dp(16));
        TextView status = label(nasStatusText(), 14,
                prefs.getString("syncLastError", "").isEmpty() ? SECONDARY : DANGER,
                false);
        status.setLineSpacing(0, 1.35f);
        status.setPadding(0, dp(4), 0, dp(8));
        col.addView(status);
        boolean webdavCreds = !prefs.getString("nasUser", "").isEmpty()
                && !decryptPref("nasPassEnc").isEmpty();
        final boolean[] serviceMode = {nasServiceMode() || !webdavCreds};

        // Main form: NAS 地址 + 访问令牌 + 同步密码. Nothing else.
        LinearLayout serviceCol = new LinearLayout(this);
        serviceCol.setOrientation(LinearLayout.VERTICAL);
        EditText serviceUrl = formInput("http://yuanyiwei.top:18787", false);
        serviceUrl.setText(nasServiceUrl());
        EditText serviceToken = formInput("粘贴 NAS 状态页生成的那串令牌", false);
        serviceToken.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        serviceToken.setText(decryptPref("nasTokenEnc"));
        serviceCol.addView(labeledField("1. NAS 地址", serviceUrl));
        TextView urlHint = label("在飞牛打开「AI Pro 同步」应用，状态页上复制地址粘贴到这里。",
                13, SECONDARY, false);
        urlHint.setPadding(0, dp(4), 0, 0);
        serviceCol.addView(urlHint);
        serviceCol.addView(labeledField("2. 访问令牌", serviceToken));
        TextView tokenHint = label("NAS 状态页首次打开会生成令牌，复制过来；三端填同一个。",
                13, SECONDARY, false);
        tokenHint.setPadding(0, dp(4), 0, 0);
        serviceCol.addView(tokenHint);
        col.addView(serviceCol);

        TextView webdavNote = label("当前用 WebDAV 同步（账号在下方高级设置里）。"
                + "想更省事，可在高级设置切回「NAS 服务」，只需地址 + 令牌 + 同步密码。",
                13, SECONDARY, false);
        webdavNote.setLineSpacing(0, 1.35f);
        col.addView(webdavNote);

        EditText syncPass = formInput("自己定一串 8 位以上，三端填同一个", false);
        syncPass.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        syncPass.setText(decryptPref("syncPassEnc"));
        col.addView(labeledField("3. 同步密码", syncPass));
        TextView passHint = label("数据先用同步密码加密再存到 NAS，NAS 上只有密文。"
                + "密码忘了无法找回，请记好。", 13, SECONDARY, false);
        passHint.setLineSpacing(0, 1.35f);
        passHint.setPadding(0, dp(4), 0, dp(4));
        col.addView(passHint);

        android.widget.CheckBox autoBox = new android.widget.CheckBox(this);
        autoBox.setText("自动同步（默认开：启动、改动后、回前台与每 5 分钟）");
        autoBox.setTextColor(INK);
        autoBox.setChecked(!nasConfigured()
                || prefs.getBoolean("nasAutoSync", true));
        android.widget.CheckBox loginBox = new android.widget.CheckBox(this);
        loginBox.setText("同步登录状态（本机总开关，仍需逐账号开启）");
        loginBox.setTextColor(INK);
        loginBox.setChecked(prefs.getBoolean("syncLoginGlobal", true));
        col.addView(autoBox);
        col.addView(loginBox);

        // Advanced (collapsed): WebDAV alternative + warnings.
        Button advancedBtn = chipButton("高级设置（WebDAV）");
        LinearLayout advancedCol = new LinearLayout(this);
        advancedCol.setOrientation(LinearLayout.VERTICAL);
        advancedCol.setVisibility(View.GONE);
        advancedBtn.setOnClickListener(v -> {
            boolean show = advancedCol.getVisibility() != View.VISIBLE;
            advancedCol.setVisibility(show ? View.VISIBLE : View.GONE);
            advancedBtn.setText(show ? "收起高级设置" : "高级设置（WebDAV）");
        });
        LinearLayout.LayoutParams advLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        advLp.setMargins(0, dp(12), 0, 0);
        col.addView(advancedBtn, advLp);
        col.addView(advancedCol);

        advancedCol.addView(formLabel("同步方式"));
        Button modeBtn = chipButton(serviceMode[0]
                ? "NAS 服务（推荐）" : "WebDAV");
        Runnable applyMode = () -> {
            modeBtn.setText(serviceMode[0] ? "NAS 服务（推荐）" : "WebDAV");
            serviceCol.setVisibility(serviceMode[0] ? View.VISIBLE : View.GONE);
            webdavNote.setVisibility(serviceMode[0] ? View.GONE : View.VISIBLE);
        };
        modeBtn.setOnClickListener(v -> {
            serviceMode[0] = !serviceMode[0];
            applyMode.run();
        });
        advancedCol.addView(modeBtn, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        EditText host = formInput("服务器（预设 yuanyiwei.top）", false);
        host.setText(prefs.getString("nasHost", "yuanyiwei.top"));
        EditText port = formInput("WebDAV 端口（飞牛/群晖 5005，HTTPS 5006）", false);
        port.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        port.setText(String.valueOf(prefs.getInt("nasPort",
                prefs.getBoolean("nasHttps", false) ? 5006 : 5005)));
        EditText path = formInput("同步目录路径，如 /ai-pro/", false);
        path.setText(prefs.getString("nasPath", "/ai-pro/"));
        EditText user = formInput("NAS 账号", false);
        user.setText(prefs.getString("nasUser", ""));
        EditText pass = formInput("NAS 密码（加密保存在本机）", false);
        pass.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        pass.setText(decryptPref("nasPassEnc"));
        String[] labels = {"服务器", "端口", "路径", "NAS 账号", "NAS 密码"};
        EditText[] fields = {host, port, path, user, pass};
        for (int i = 0; i < fields.length; i++) {
            advancedCol.addView(labeledField(labels[i], fields[i]));
        }
        android.widget.CheckBox httpsBox = new android.widget.CheckBox(this);
        httpsBox.setText("使用 HTTPS（端口通常 5006）");
        httpsBox.setTextColor(INK);
        httpsBox.setChecked(prefs.getBoolean("nasHttps", false));
        advancedCol.addView(httpsBox);
        TextView loginWarn = label("登录状态同步：逐账号长按开启后，该账号 "
                + "Cookie 随加密同步文件传输，其他设备免重新登录。"
                + "Cookie 等同密码：NAS 文件已加密，但同步密码勿泄露、"
                + "NAS 勿映射公网。关闭上方总开关后本机不发送也不接收登录状态。",
                13, DANGER, false);
        loginWarn.setPadding(0, dp(12), 0, dp(4));
        loginWarn.setLineSpacing(0, 1.35f);
        advancedCol.addView(loginWarn);
        TextView help = label("WebDAV：飞牛 fnOS 先开启 WebDAV 服务，用飞牛账号登录；"
                + "默认端口 5005（HTTP）/ 5006（HTTPS）。群晖 DSM：控制面板 → 文件服务 → "
                + "WebDAV 启用，端口同上。同步文件为 ai-pro-sync.enc.json"
                + "（同步密码加密；仅逐账号开启登录状态同步的账号含 Cookie）。",
                13, SECONDARY, false);
        help.setPadding(0, dp(12), 0, 0);
        help.setLineSpacing(0, 1.35f);
        advancedCol.addView(help);

        // Raw CheckBoxes were default-size and stacked flush; match form type.
        for (android.widget.CheckBox box
                : new android.widget.CheckBox[]{autoBox, loginBox, httpsBox}) {
            box.setTextSize(15 * fontScale);
            box.setIncludeFontPadding(false);
            box.setMinHeight(dp(48));
            box.setCompoundDrawablePadding(dp(8));
            box.setButtonTintList(
                    android.content.res.ColorStateList.valueOf(ACCENT));
        }
        applyMode.run();
        if (!serviceMode[0]) {
            advancedCol.setVisibility(View.VISIBLE);
            advancedBtn.setText("收起高级设置");
        }

        ScrollView scroll = new ScrollView(this);
        scroll.addView(col);
        AlertDialog nasDialog = dialog().setTitle("NAS 同步设置")
                .setView(scroll)
                .setPositiveButton("保存并立即同步", null)
                .setNegativeButton("取消", null)
                .create();
        // Validate without dismissing: a bad address/password used to
        // close the form and lose every typed field.
        nasDialog.setOnShowListener(d -> nasDialog
                .getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String syncPassText = syncPass.getText().toString().trim();
                    if (syncPassText.length() < 8) {
                        toast("同步密码至少 8 位：自己定一串 8 位以上，三端填同一个");
                        return;
                    }
                    String svcUrl = normalizeNasAddress(
                            serviceUrl.getText().toString());
                    if (serviceMode[0] && svcUrl.isEmpty()) {
                        toast("NAS 地址格式不对。怎么办：填 NAS 状态页上复制的地址，"
                                + "形如 http://yuanyiwei.top:18787");
                        return;
                    }
                    int portNum = prefs.getInt("nasPort", 5005);
                    String hostText = host.getText().toString().trim();
                    if (!serviceMode[0]) {
                        try {
                            portNum = Integer.parseInt(
                                    port.getText().toString().trim());
                        } catch (Exception e) {
                            toast("WebDAV 端口必须是数字（飞牛默认 5005）");
                            return;
                        }
                        if (portNum < 1 || portNum > 65535) {
                            toast("WebDAV 端口必须在 1-65535 之间");
                            return;
                        }
                        if (hostText.isEmpty() || hostText.contains(" ")
                                || hostText.contains("@")) {
                            toast("请填写 NAS 服务器地址（不要带账号或空格）");
                            return;
                        }
                    }
                    prefs.edit()
                            .putString("nasMode",
                                    serviceMode[0] ? "service" : "webdav")
                            .putString("nasServiceUrl",
                                    svcUrl.isEmpty() ? nasServiceUrl() : svcUrl)
                            .putString("nasHost", hostText)
                            .putInt("nasPort", portNum)
                            .putString("nasPath", path.getText().toString().trim())
                            .putString("nasUser", user.getText().toString().trim())
                            .putBoolean("nasHttps", httpsBox.isChecked())
                            .putBoolean("nasAutoSync", autoBox.isChecked())
                            .putBoolean("syncLoginGlobal", loginBox.isChecked())
                            .apply();
                    encryptPref("nasTokenEnc", serviceToken.getText()
                            .toString().replaceAll("\\s+", ""));
                    encryptPref("nasPassEnc", pass.getText().toString());
                    encryptPref("syncPassEnc", syncPassText);
                    nasDialog.dismiss();
                    nasSyncNow();
                }));
        nasDialog.show();
    }

    /** WebDAV request with retry on transient failures (network,
     *  408/429/5xx); auth/conflict/other 4xx return at once. Callers
     *  are worker threads, so backoff sleeps here. */
    private int webdav(String method, String url, byte[] body,
                       StringBuilder responseOut) throws Exception {
        Exception lastError = null;
        for (int attempt = 0; attempt <= 2; attempt++) {
            if (attempt > 0) Thread.sleep(SessionSync.retryDelayMs(attempt - 1));
            try {
                int code = webdavOnce(method, url, body, responseOut);
                if (!SessionSync.isRetryableStatus(code) || attempt == 2) {
                    return code;
                }
            } catch (Exception e) {
                lastError = e;
                if (attempt == 2) throw e;
            }
            if (responseOut != null) responseOut.setLength(0);
        }
        throw lastError != null ? lastError : new Exception("WebDAV 请求失败");
    }

    /** WebDAV request; credentials only in the Authorization header. */
    private int webdavOnce(String method, String url, byte[] body,
                       StringBuilder responseOut) throws Exception {
        if (url == null || !(url.regionMatches(true, 0, "https://", 0, 8)
                || url.regionMatches(true, 0, "http://", 0, 7))) {
            throw new Exception("NAS 地址不是 http(s)");
        }
        java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
                new java.net.URL(url).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(20000);
        conn.setRequestMethod(method);
        String user = prefs.getString("nasUser", "");
        String pass = decryptPref("nasPassEnc");
        String auth = Base64.encodeToString(
                (user + ":" + pass).getBytes(StandardCharsets.UTF_8),
                Base64.NO_WRAP);
        conn.setRequestProperty("Authorization", "Basic " + auth);
        conn.setRequestProperty("Depth", "0");
        if (body != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = conn.getOutputStream()) {
                out.write(body);
            }
        }
        int code = conn.getResponseCode();
        if (responseOut != null && code >= 200 && code < 300) {
            try (InputStream in = conn.getInputStream()) {
                responseOut.append(readAll(in, 16 * 1024 * 1024));
            }
        }
        conn.disconnect();
        return code;
    }

    /** AI Pro NAS service (fnOS .fpk): GET /health, PUT/GET /sync,
     *  same encrypted envelope, optional Bearer token. */
    private volatile String nasServiceEtag;

    /** NAS service request with the same retry policy as webdav();
     *  captures the sync-file ETag and sends If-Match on PUT so a
     *  racing upload gets 412 (merge) instead of being overwritten. */
    private int serviceRequest(String method, String path, byte[] body,
                               StringBuilder responseOut) throws Exception {
        Exception lastError = null;
        for (int attempt = 0; attempt <= 2; attempt++) {
            if (attempt > 0) Thread.sleep(SessionSync.retryDelayMs(attempt - 1));
            try {
                int code = serviceRequestOnce(method, path, body, responseOut);
                if (!SessionSync.isRetryableStatus(code) || attempt == 2) {
                    return code;
                }
            } catch (Exception e) {
                lastError = e;
                if (attempt == 2) throw e;
            }
            if (responseOut != null) responseOut.setLength(0);
        }
        throw lastError != null ? lastError : new Exception("NAS 服务请求失败");
    }

    private int serviceRequestOnce(String method, String path, byte[] body,
                               StringBuilder responseOut) throws Exception {
        String serviceUrl = nasServiceUrl();
        if (!(serviceUrl.regionMatches(true, 0, "https://", 0, 8)
                || serviceUrl.regionMatches(true, 0, "http://", 0, 7))) {
            throw new Exception("NAS 服务地址不是 http(s)");
        }
        java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
                new java.net.URL(serviceUrl + path).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(20000);
        conn.setRequestMethod(method);
        String token = decryptPref("nasTokenEnc").replaceAll("\\s+", "");
        if (!token.isEmpty()) {
            conn.setRequestProperty("Authorization", "Bearer " + token);
        }
        if ("PUT".equals(method) && "/sync".equals(path)
                && nasServiceEtag != null && !nasServiceEtag.isEmpty()) {
            conn.setRequestProperty("If-Match", nasServiceEtag);
        }
        if (body != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = conn.getOutputStream()) {
                out.write(body);
            }
        }
        int code = conn.getResponseCode();
        if ("/sync".equals(path)) {
            String etag = conn.getHeaderField("ETag");
            if (etag != null && !etag.isEmpty()) nasServiceEtag = etag;
        }
        if (responseOut != null && code >= 200 && code < 300) {
            try (InputStream in = conn.getInputStream()) {
                responseOut.append(readAll(in, 16 * 1024 * 1024));
            }
        }
        conn.disconnect();
        return code;
    }

    private void nasTest() {
        if (!nasConfigured()) {
            toast("还没配置同步，先填地址、令牌和同步密码");
            nasSettings();
            return;
        }
        toast("正在测试 NAS 连接…");
        new Thread(() -> {
            String msg;
            if (nasServiceMode()) {
                try {
                    // /sync/meta requires the token (unlike open /health),
                    // so a wrong/missing token fails here, not at sync.
                    int code = serviceRequest("GET", "/sync/meta", null, null);
                    if (code >= 200 && code < 300) {
                        msg = "✅ 连接正常，令牌也正确（" + nasServiceUrl() + "）";
                    } else if (code == 404
                            && serviceRequest("GET", "/health", null, null) == 200) {
                        msg = "连上了，但 NAS 上是旧版 AI Pro 同步服务。怎么办："
                                + "在飞牛应用中心把 AI Pro 同步更新到最新版，再试。";
                    } else {
                        msg = "❌ " + syncHttpError(code);
                    }
                } catch (Exception e) {
                    msg = "❌ " + syncNetError(e);
                }
                String m = msg;
                uiHandler.post(() -> { if (activityAlive()) dialog().setTitle("NAS 连接测试")
                        .setMessage(m)
                        .setPositiveButton("知道了", null).show(); });
                return;
            }
            try {
                int code = webdav("PROPFIND", nasBaseUrl(), null, null);
                if (code == 207 || code == 200 || code == 404) {
                    msg = "✅ 连接正常（" + nasBaseUrl() + "）"
                            + (code == 404 ? "，同步目录尚不存在，同步时自动创建" : "");
                } else {
                    msg = "❌ " + syncHttpError(code);
                }
            } catch (Exception e) {
                // 5005 HTTP unreachable -> try 5006 HTTPS (fnOS/Synology).
                String host = prefs.getString("nasHost", "yuanyiwei.top");
                String alt = null;
                if (!prefs.getBoolean("nasHttps", false)
                        && !host.startsWith("http")) {
                    String path = prefs.getString("nasPath", "/ai-pro/");
                    if (!path.startsWith("/")) path = "/" + path;
                    try {
                        int code = webdav("PROPFIND",
                                "https://" + host + ":5006" + path, null, null);
                        if (code == 207 || code == 200 || code == 404) {
                            alt = "https://" + host + ":5006" + path;
                        }
                    } catch (Exception ignored) { }
                }
                if (alt != null) {
                    prefs.edit().putBoolean("nasHttps", true)
                            .putInt("nasPort", 5006).apply();
                    msg = "✅ HTTP 5005 不通，已自动切换 HTTPS 5006 并连接成功（"
                            + alt + "）";
                } else {
                    msg = "❌ " + syncNetError(e)
                            + "（WebDAV 需先在 NAS 开启，端口 5005/5006）";
                }
            }
            String finalMsg = msg;
            uiHandler.post(() -> { if (activityAlive()) dialog().setTitle("NAS 连接测试")
                    .setMessage(finalMsg)
                    .setPositiveButton("知道了", null).show(); });
        }).start();
    }

    private void touchSync() {
        if (!applyingSync && prefs != null) {
            // Do NOT bump syncLocalUpdatedAt here: it is the last-sync
            // watermark for remote-newer detection, and stamping local
            // edits into it made a newer remote file look older, so
            // auto-sync overwrote it. Local edits are detected by the
            // sync signature instead. Sync soon (debounced).
            scheduleAutoSyncSoon(20_000);
        }
    }

    private final Runnable autoSyncSoon = this::nasAutoSync;
    private long lastAutoSyncAttemptAt;

    /** Debounced auto-sync trigger (data change / resume). */
    private void scheduleAutoSyncSoon(long delayMs) {
        if (prefs == null || !prefs.getBoolean("nasAutoSync", true)) return;
        uiHandler.removeCallbacks(autoSyncSoon);
        uiHandler.postDelayed(autoSyncSoon, delayMs);
    }

    /**
     * Sync plaintext (shared format with desktop). Sessions (login
     * cookies) only for opted-in accounts, collected by the caller on
     * the UI thread; signature hashing passes null so cookie values
     * never influence the stored signature.
     */
    private String buildSyncPlaintext(JSONArray sessions) throws Exception {
        JSONObject root = new JSONObject();
        root.put("syncVersion", 1);
        root.put("updatedAt", System.currentTimeMillis());
        root.put("device", "android");
        String model = android.os.Build.MODEL == null
                ? "" : android.os.Build.MODEL.trim();
        if (!model.isEmpty()) {
            root.put("deviceName",
                    model.length() > 64 ? model.substring(0, 64) : model);
        }
        JSONArray arr = new JSONArray();
        for (Account a : accounts) {
            JSONArray tags = new JSONArray();
            if (a.tags != null) {
                for (String t : a.tags.split(",")) {
                    if (!t.trim().isEmpty()) tags.put(t.trim());
                }
            }
            JSONObject o = new JSONObject()
                    .put("id", a.id).put("name", a.name)
                    .put("platform", a.platform)
                    // Desktop expects a URL; Android stores '' for
                    // built-in platforms, so send the home URL.
                    .put("url", a.url == null || a.url.isEmpty()
                            ? a.homeUrl() : a.url)
                    .put("pinned", a.pinned)
                    .put("tags", tags)
                    .put("note", a.note == null ? "" : a.note)
                    .put("syncLoginState", a.syncLoginState);
            if (a.customName != null && !a.customName.isEmpty()) {
                o.put("customName", a.customName);
            }
            arr.put(o);
        }
        root.put("accounts", arr);
        root.put("prompts", templates());
        root.put("phrases", phrases());
        String notebook = "";
        try {
            if (notesFile().exists()) {
                notebook = readAll(new FileInputStream(notesFile()));
            }
        } catch (Exception ignored) { }
        root.put("notebook", notebook);
        JSONObject settings = new JSONObject();
        settings.put("theme", prefs.getString("theme", "system"));
        settings.put("fontScale", (double) fontScale);
        settings.put("keepaliveCap", maxLiveWebViews);
        settings.put("sortMode", prefs.getInt("sortMode", 0));
        settings.put("noWebCache", noWebCache());
        root.put("settings", settings);
        root.put("sessions", sessions == null ? new JSONArray() : sessions);
        return root.toString();
    }

    /** Hash of sync-relevant local data, to detect local edits since
     *  the last upload/download (download then asks before merging). */
    private String syncSignature() {
        try {
            String plain = buildSyncPlaintext(null);
            JSONObject o = new JSONObject(plain);
            o.remove("updatedAt");
            o.remove("device");
            o.remove("deviceName");
            o.remove("sessions");
            java.security.MessageDigest md =
                    java.security.MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(
                    o.toString().getBytes(StandardCharsets.UTF_8));
            return Base64.encodeToString(digest, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }


    // ------------------------------------- login-state (cookie) sync
    // Per-account opt-in (Account.syncLoginState, flag syncs with the
    // account) + per-device master gate (pref syncLoginGlobal, default
    // on). Sessions ride the same AES-GCM sync envelope. Cookie values
    // are never stored in prefs/config/logs; only hash+time meta is.

    private boolean sessionSyncGlobal() {
        return prefs == null || prefs.getBoolean("syncLoginGlobal", true);
    }

    private List<String> allowedCookieDomains(Account a) {
        List<String> out = new ArrayList<>();
        if (!a.cookieDomain().isEmpty()) out.add(a.cookieDomain());
        for (String d : SessionSync.extraDomains(a.platform)) {
            if (!out.contains(d)) out.add(d);
        }
        try {
            String host = Uri.parse(a.homeUrl()).getHost();
            if (host != null) {
                String d = "." + (host.startsWith("www.")
                        ? host.substring(4) : host);
                if (!out.contains(d)) out.add(d);
            }
        } catch (Exception ignored) { }
        return out;
    }

    private JSONObject sessionMeta() {
        try {
            return new JSONObject(prefs.getString("sessionMeta18", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private void saveSessionMeta(JSONObject meta) {
        prefs.edit().putString("sessionMeta18", meta.toString()).apply();
    }

    /**
     * Collect sessions for opted-in accounts (UI thread: CookieManager
     * + profile lookup). Android getCookie returns name=value only, so
     * domain is the assumed platform domain, path=/, secure=true and
     * expiry/httpOnly/sameSite are unknown (see SessionSync).
     */
    private JSONArray collectSessions(
            Map<String, JSONArray> localStorageByAccount) {
        JSONArray sessions = new JSONArray();
        if (!sessionSyncGlobal()) return sessions;
        JSONObject meta = sessionMeta();
        boolean metaChanged = false;
        for (Account a : accounts) {
            if (!a.syncLoginState) continue;
            CookieManager cm = cookieManagerFor(a);
            cm.setAcceptCookie(true);
            // query URL -> assumed cookie domain
            LinkedHashMap<String, String> queries = new LinkedHashMap<>();
            String assumed = a.cookieDomain();
            if (assumed == null || assumed.isEmpty()) {
                try {
                    String host = Uri.parse(a.homeUrl()).getHost();
                    assumed = host == null ? "" : "." + (host.startsWith("www.")
                            ? host.substring(4) : host);
                } catch (Exception ignored) { assumed = ""; }
            }
            if (!assumed.isEmpty()) queries.put(a.homeUrl(), assumed);
            for (String domain : allowedCookieDomains(a)) {
                String base = domain.startsWith(".")
                        ? domain.substring(1) : domain;
                queries.put("https://" + base + "/", domain);
                if (base.split("\\.").length == 2) {
                    queries.put("https://www." + base + "/", domain);
                }
            }
            LinkedHashMap<String, JSONObject> byKey = new LinkedHashMap<>();
            List<String[]> canonical = new ArrayList<>();
            for (Map.Entry<String, String> q : queries.entrySet()) {
                String header;
                try {
                    header = cm.getCookie(q.getKey());
                } catch (Exception e) {
                    continue;
                }
                for (Map.Entry<String, String> pair
                        : SessionSync.parseCookiePairs(header).entrySet()) {
                    String key = pair.getKey() + "@" + q.getValue();
                    if (byKey.containsKey(key)) continue;
                    if (byKey.size() >= SessionSync.MAX_COOKIES) break;
                    try {
                        byKey.put(key, new JSONObject()
                                .put("name", pair.getKey())
                                .put("value", pair.getValue())
                                .put("domain", q.getValue())
                                .put("path", "/")
                                .put("secure", true)
                                .put("httpOnly", false));
                    } catch (Exception ignored) { }
                    canonical.add(new String[]{pair.getKey(),
                            pair.getValue(), q.getValue(), "/"});
                }
            }
            if (byKey.isEmpty()) continue;
            String hash = SessionSync.sha256Hex(
                    SessionSync.canonical(canonical));
            JSONObject m = meta.optJSONObject(a.id);
            long updatedAt = m != null && hash.equals(m.optString("hash"))
                    && m.optLong("updatedAt") > 0
                    ? m.optLong("updatedAt") : System.currentTimeMillis();
            if (m == null || !hash.equals(m.optString("hash"))) {
                try {
                    meta.put(a.id, new JSONObject()
                            .put("updatedAt", updatedAt).put("hash", hash)
                            .put("uploadedHash",
                                    m == null ? "" : m.optString("uploadedHash")));
                    metaChanged = true;
                } catch (Exception ignored) { }
            }
            try {
                JSONArray cookies = new JSONArray();
                for (JSONObject c : byKey.values()) cookies.put(c);
                JSONObject session = new JSONObject()
                        .put("accountId", a.id)
                        .put("platform", a.platform)
                        .put("updatedAt", updatedAt)
                        .put("cookies", cookies);
                JSONArray ls = localStorageByAccount == null
                        ? null : localStorageByAccount.get(a.id);
                if (ls != null && ls.length() > 0) {
                    session.put("localStorage", ls);
                }
                sessions.put(session);
            } catch (Exception ignored) { }
        }
        if (metaChanged) saveSessionMeta(meta);
        return sessions;
    }

    /** True when an opted-in session changed since the last upload. */
    private boolean sessionsChangedSinceUpload() {
        if (!sessionSyncGlobal()) return false;
        JSONArray sessions = collectSessions(null);
        JSONObject meta = sessionMeta();
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.optJSONObject(i);
            if (session == null) continue;
            JSONObject m = meta.optJSONObject(session.optString("accountId"));
            if (m == null || !m.optString("hash")
                    .equals(m.optString("uploadedHash"))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Apply remote sessions after account merge (UI thread): opt-in +
     * master gate + platform-domain filter + newer-wins, so a fresher
     * local login is never overwritten by an older remote session.
     * Returns applied account names; skipped count in outSkipped[0].
     */
    private List<String> applySessions(JSONObject root, int[] outSkipped) {
        List<String> applied = new ArrayList<>();
        JSONArray sessions = root.optJSONArray("sessions");
        if (sessions == null) return applied;
        if (!sessionSyncGlobal()) {
            outSkipped[0] += sessions.length();
            return applied;
        }
        JSONObject meta = sessionMeta();
        boolean metaChanged = false;
        long nowSec = System.currentTimeMillis() / 1000L;
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.optJSONObject(i);
            if (session == null) continue;
            Account a = findAccount(session.optString("accountId", ""));
            if (a == null || !a.syncLoginState) {
                outSkipped[0]++;
                continue;
            }
            long remoteAt = session.optLong("updatedAt", 0);
            JSONObject m = meta.optJSONObject(a.id);
            long localAt = m == null ? 0 : m.optLong("updatedAt", 0);
            if (!SessionSync.shouldApply(localAt, remoteAt)) {
                outSkipped[0]++;
                continue;
            }
            List<String> allowed = allowedCookieDomains(a);
            CookieManager cm = cookieManagerFor(a);
            cm.setAcceptCookie(true);
            JSONArray cookies = session.optJSONArray("cookies");
            int count = 0;
            List<String[]> canonical = new ArrayList<>();
            if (cookies != null) {
                for (int j = 0; j < cookies.length()
                        && count < SessionSync.MAX_COOKIES; j++) {
                    JSONObject c = cookies.optJSONObject(j);
                    if (c == null) continue;
                    String name = c.optString("name", "").trim();
                    String value = c.optString("value", "");
                    String domain = c.optString("domain", "")
                            .trim().toLowerCase(Locale.ROOT);
                    if (name.isEmpty() || name.length() > SessionSync.MAX_NAME
                            || value.isEmpty()
                            || value.length() > SessionSync.MAX_VALUE) {
                        continue;
                    }
                    if (!SessionSync.domainAllowed(domain, allowed)) continue;
                    long expires = c.optLong("expires",
                            c.optLong("expirationDate", 0));
                    if (SessionSync.isExpired(expires, nowSec)) continue;
                    String path = c.optString("path", "/");
                    if (!path.startsWith("/")) path = "/";
                    String host = domain.startsWith(".")
                            ? domain.substring(1) : domain;
                    cm.setCookie("https://" + host + path,
                            SessionSync.cookieSetString(name, value, domain,
                                    path,
                                    SessionSync.clampExpires(expires, nowSec),
                                    c.optBoolean("secure", true),
                                    c.optBoolean("httpOnly", false),
                                    c.optString("sameSite", "")));
                    canonical.add(new String[]{name, value, domain, path});
                    count++;
                }
            }
            if (count == 0) {
                outSkipped[0]++;
                continue;
            }
            cm.flush();
            try {
                String hash = SessionSync.sha256Hex(
                        SessionSync.canonical(canonical));
                meta.put(a.id, new JSONObject()
                        .put("updatedAt", remoteAt).put("hash", hash)
                        .put("uploadedHash", hash));
                metaChanged = true;
            } catch (Exception ignored) { }
            a.sessionLastSyncedAt = System.currentTimeMillis();
            profileSyncStates.put(a.id, LoginState.State.UNKNOWN);
            applySessionLocalStorage(a, session);
            WebView view = liveViews.get(a.id);
            if (view != null) view.loadUrl(a.homeUrl());
            applied.add(displayName(a));
        }
        if (metaChanged) saveSessionMeta(meta);
        return applied;
    }

    /** localStorage import only into a live view on the same origin. */
    private void applySessionLocalStorage(Account a, JSONObject session) {
        JSONArray ls = session.optJSONArray("localStorage");
        WebView view = liveViews.get(a.id);
        if (ls == null || view == null || view.getUrl() == null) return;
        try {
            Uri current = Uri.parse(view.getUrl());
            if (!"https".equals(current.getScheme())) return;
            String origin = current.getScheme() + "://" + current.getHost()
                    + (current.getPort() > 0 ? ":" + current.getPort() : "");
            for (int i = 0; i < ls.length(); i++) {
                JSONObject entry = ls.optJSONObject(i);
                if (entry == null
                        || !origin.equals(entry.optString("origin"))) {
                    continue;
                }
                JSONObject items = entry.optJSONObject("items");
                if (items == null || items.length() > 200
                        || items.toString().length() > 262144) return;
                view.evaluateJavascript(
                        "(function(){var items=" + items.toString() + ";"
                                + "try{for(var k in items){"
                                + "try{localStorage.setItem(k,items[k]);}"
                                + "catch(e){}}}catch(e){}})()",
                        null);
                return;
            }
        } catch (Exception ignored) { }
    }

    /**
     * Best-effort localStorage dump from live views of opted-in
     * accounts (async evaluateJavascript, 3s cap), then callback on
     * the UI thread with accountId -> [{origin,items}].
     */
    private void collectLocalStorage(
            java.util.function.Consumer<Map<String, JSONArray>> done) {
        Map<String, JSONArray> out = new HashMap<>();
        List<Account> targets = new ArrayList<>();
        if (sessionSyncGlobal()) {
            for (Account a : accounts) {
                if (a.syncLoginState && liveViews.containsKey(a.id)) {
                    targets.add(a);
                }
            }
        }
        if (targets.isEmpty()) {
            done.accept(out);
            return;
        }
        final int[] remaining = {targets.size()};
        final boolean[] finished = {false};
        Runnable finish = () -> {
            if (!finished[0]) {
                finished[0] = true;
                done.accept(out);
            }
        };
        uiHandler.postDelayed(finish, 3000);
        for (Account a : targets) {
            WebView view = liveViews.get(a.id);
            String url = view == null ? null : view.getUrl();
            String host = url == null ? null : Uri.parse(url).getHost();
            if (view == null || host == null
                    || !SessionSync.domainAllowed(
                            "." + host, allowedCookieDomains(a))) {
                if (--remaining[0] == 0) finish.run();
                continue;
            }
            Uri uri = Uri.parse(url);
            String origin = uri.getScheme() + "://" + host
                    + (uri.getPort() > 0 ? ":" + uri.getPort() : "");
            view.evaluateJavascript(
                    "(function(){var out={};var total=0;try{"
                            + "for(var i=0;i<localStorage.length;i++){"
                            + "var k=localStorage.key(i);if(!k)continue;"
                            + "var v=localStorage.getItem(k)||'';"
                            + "if(v.length>65536)continue;"
                            + "total+=k.length+v.length;"
                            + "if(total>262144)break;out[k]=v;}"
                            + "}catch(e){}return JSON.stringify(out);})()",
                    value -> {
                        try {
                            if (value != null && !"null".equals(value)) {
                                String json = new JSONArray(
                                        "[" + value + "]").optString(0, "");
                                JSONObject items = new JSONObject(json);
                                if (items.length() > 0) {
                                    JSONArray arr = new JSONArray();
                                    arr.put(new JSONObject()
                                            .put("origin", origin)
                                            .put("items", items));
                                    out.put(a.id, arr);
                                }
                            }
                        } catch (Exception ignored) { }
                        if (--remaining[0] == 0) finish.run();
                    });
        }
    }

    private void nasUpload() { nasUpload(false); }

    private void nasUpload(boolean auto) {
        if (syncTransferRunning) {
            if (!auto) toast("同步进行中，请稍候");
            return;
        }
        if (!nasConfigured()) {
            if (!auto) { toast("请先完成 NAS 同步设置"); nasSettings(); }
            return;
        }
        String syncPass = decryptPref("syncPassEnc").trim();
        if (syncPass.length() < 8) {
            if (!auto) { toast("请先设置同步密码（至少 8 位）"); nasSettings(); }
            return;
        }
        if (!auto) toast("正在上传同步到 NAS…");
        syncTransferRunning = true;
        // localStorage (live views) + cookies collected on UI thread,
        // encryption + network on a worker thread.
        collectLocalStorage(lsByAccount -> {
            JSONArray sessions = collectSessions(lsByAccount);
            new Thread(() -> {
                try {
                    String plain = buildSyncPlaintext(sessions);
                    long updatedAt = new JSONObject(plain).optLong("updatedAt");
                    String envelope = encryptBackup(plain, syncPass);
                    String fileUrl = nasFileUrl();
                    int code = nasServiceMode()
                            ? serviceRequest("PUT", "/sync",
                                    envelope.getBytes(StandardCharsets.UTF_8), null)
                            : webdav("PUT", fileUrl,
                                    envelope.getBytes(StandardCharsets.UTF_8), null);
                    if (!nasServiceMode() && (code == 409 || code == 404)) {
                        String parent = fileUrl.substring(
                                0, fileUrl.lastIndexOf('/') + 1);
                        try { webdav("MKCOL", parent, null, null); }
                        catch (Exception ignored) { }
                        code = webdav("PUT", fileUrl,
                                envelope.getBytes(StandardCharsets.UTF_8), null);
                    }
                    if (code >= 200 && code < 300) {
                        prefs.edit().putString("syncSignature", syncSignature())
                                .putLong("syncLocalUpdatedAt", updatedAt)
                                .putLong("lastBackupAt", System.currentTimeMillis())
                                .putString("syncLastDevice", "android")
                                .putString("syncLastError", "")
                                .putLong("syncNextRetryAt", 0)
                                .apply();
                        autoSyncFailures = 0;
                        uiHandler.post(() -> {
                            markSessionsUploaded(sessions);
                            if (!auto || syncFeedbackPending) {
                                syncFeedbackPending = false;
                                toast("已同步 " + new java.text.SimpleDateFormat(
                                        "HH:mm", Locale.getDefault())
                                        .format(new java.util.Date())
                                        + "（" + accounts.size()
                                        + " 个账号"
                                        + (sessions.length() > 0
                                                ? "，含 " + sessions.length()
                                                        + " 个登录状态" : "")
                                        + "）");
                            }
                        });
                    } else if (code == 412) {
                        // Another device uploaded since our last GET:
                        // merge theirs in, then upload the union.
                        prefs.edit().putString("syncLastError",
                                "远端刚被其他设备更新，正在合并后重试").apply();
                        uiHandler.post(() -> {
                            if (!auto) toast("远端已更新，正在合并后重新上传…");
                            // Force one merge round even if auto-sync
                            // is off, so the manual upload completes.
                            uiHandler.postDelayed(() -> nasAutoSync(true),
                                    1_000);
                        });
                    } else {
                        prefs.edit().putString("syncLastError",
                                syncHttpError(code)).apply();
                        if (!auto || syncFeedbackPending) {
                            syncFeedbackPending = false;
                            int finalCode = code;
                            uiHandler.post(() -> toast("同步失败："
                                    + syncHttpError(finalCode)));
                        }
                    }
                } catch (Exception e) {
                    prefs.edit().putString("syncLastError",
                            syncNetError(e)).apply();
                    if (!auto || syncFeedbackPending) {
                        syncFeedbackPending = false;
                        uiHandler.post(() -> toast("同步失败：" + syncNetError(e)));
                    }
                } finally {
                    syncTransferRunning = false;
                }
            }).start();
        });
    }

    /** Stamp uploaded session hashes + per-account last-synced time. */
    private void markSessionsUploaded(JSONArray sessions) {
        if (sessions.length() == 0) return;
        JSONObject meta = sessionMeta();
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.optJSONObject(i);
            if (session == null) continue;
            String id = session.optString("accountId");
            JSONObject m = meta.optJSONObject(id);
            if (m != null) {
                try {
                    m.put("uploadedHash", m.optString("hash"));
                    meta.put(id, m);
                } catch (Exception ignored) { }
            }
            Account a = findAccount(id);
            if (a != null) a.sessionLastSyncedAt = System.currentTimeMillis();
        }
        saveSessionMeta(meta);
        saveAccounts();
    }

    private void nasDownload() {
        if (syncTransferRunning) { toast("同步进行中，请稍候"); return; }
        if (!nasConfigured()) { toast("请先完成 NAS 同步设置"); nasSettings(); return; }
        String syncPass = decryptPref("syncPassEnc").trim();
        if (syncPass.length() < 8) { toast("请先设置同步密码（至少 8 位）"); nasSettings(); return; }
        toast("正在从 NAS 下载同步…");
        syncTransferRunning = true;
        new Thread(() -> {
            try {
                StringBuilder sb = new StringBuilder();
                int code = nasServiceMode()
                        ? serviceRequest("GET", "/sync", null, sb)
                        : webdav("GET", nasFileUrl(), null, sb);
                if (code == 404) {
                    uiHandler.post(() -> toast(
                            "NAS 上还没有同步文件。怎么办：先在任一台设备填好三项"
                                    + "并保存同步，再回来这台保存。"));
                    return;
                }
                if (code < 200 || code >= 300) {
                    uiHandler.post(() -> toast("同步失败：" + syncHttpError(code)));
                    return;
                }
                String plain = decryptBackup(sb.toString(), syncPass);
                JSONObject root = new JSONObject(plain);
                long remoteAt = root.optLong("updatedAt", 0);
                long localAt = prefs.getLong("syncLocalUpdatedAt", 0);
                String knownSig = prefs.getString("syncSignature", "");
                boolean localChanged = !knownSig.isEmpty()
                        && !knownSig.equals(syncSignature());
                uiHandler.post(() -> {
                    if ((localAt > remoteAt && remoteAt > 0) || localChanged) {
                        dialog().setTitle("本地数据更新")
                                .setMessage("本机修改时间比 NAS 同步文件新。"
                                        + "继续下载合并可能覆盖本地的账号备注/模板/笔记，确定吗？")
                                .setPositiveButton("继续合并",
                                        (d, w) -> applySync(root, remoteAt))
                                .setNegativeButton("取消", null)
                                .show();
                    } else {
                        applySync(root, remoteAt);
                    }
                });
            } catch (Exception e) {
                uiHandler.post(() -> toast("同步失败：" + SYNC_PASSWORD_ERROR));
            } finally {
                syncTransferRunning = false;
            }
        }).start();
    }

    private boolean autoSyncRunning;
    private int autoSyncFailures;
    private volatile boolean syncTransferRunning;

    /**
     * Auto-sync (pref nasAutoSync, default on): remote newer and no
     * local edits -> download-merge (incl. opted-in login states,
     * notified by toast); local edits or a changed session -> upload.
     * Silent on no-op/failure; never pops a conflict dialog.
     */
    private void nasAutoSync() { nasAutoSync(false); }

    private void nasAutoSync(boolean force) {
        if (autoSyncRunning || syncTransferRunning || prefs == null
                || (!force && !prefs.getBoolean("nasAutoSync", true))
                || !nasConfigured()) {
            return;
        }
        String syncPass = decryptPref("syncPassEnc").trim();
        if (syncPass.length() < 8) return;
        autoSyncRunning = true;
        lastAutoSyncAttemptAt = System.currentTimeMillis();
        new Thread(() -> {
            try {
                StringBuilder sb = new StringBuilder();
                int code = nasServiceMode()
                        ? serviceRequest("GET", "/sync", null, sb)
                        : webdav("GET", nasFileUrl(), null, sb);
                if (code == 404) {
                    uiHandler.post(() -> nasUpload(true));
                    return;
                }
                if (code < 200 || code >= 300) {
                    // Auth/conflict will not fix themselves: surface in
                    // the sync menu, retry only transient failures.
                    prefs.edit().putString("syncLastError",
                            syncHttpError(code)).apply();
                    if (syncFeedbackPending) {
                        syncFeedbackPending = false;
                        uiHandler.post(() -> toast("同步失败："
                                + syncHttpError(code)));
                    }
                    if (SessionSync.isRetryableStatus(code)) {
                        scheduleAutoSyncRetry();
                    }
                    return;
                }
                JSONObject root;
                try {
                    root = new JSONObject(
                            decryptBackup(sb.toString(), syncPass));
                } catch (Exception decryptError) {
                    prefs.edit().putString("syncLastError",
                            SYNC_PASSWORD_ERROR)
                            .putLong("syncNextRetryAt", 0).apply();
                    if (syncFeedbackPending) {
                        syncFeedbackPending = false;
                        uiHandler.post(() -> toast("同步失败："
                                + SYNC_PASSWORD_ERROR));
                    }
                    return;
                }
                long remoteAt = root.optLong("updatedAt", 0);
                long localAt = prefs.getLong("syncLocalUpdatedAt", 0);
                String knownSig = prefs.getString("syncSignature", "");
                boolean localChanged = (!knownSig.isEmpty()
                        && !knownSig.equals(syncSignature()));
                uiHandler.post(() -> {
                    boolean sessionChanged = sessionsChangedSinceUpload();
                    int plan = SessionSync.planAutoSync(true, remoteAt,
                            localAt, localChanged || sessionChanged);
                    if (plan == SessionSync.PLAN_DOWNLOAD) {
                        applySync(root, remoteAt);
                    } else if (plan == SessionSync.PLAN_MERGE_UPLOAD) {
                        // Both sides changed: merge remote in (local
                        // notebook/settings kept), then upload union.
                        applySync(root, remoteAt, true);
                        nasUpload(true);
                    } else if (plan == SessionSync.PLAN_UPLOAD) {
                        nasUpload(true);
                    } else {
                        if (!prefs.getString("syncLastError", "").isEmpty()) {
                            prefs.edit().putString("syncLastError", "")
                                    .putLong("syncNextRetryAt", 0).apply();
                            autoSyncFailures = 0;
                        }
                        if (syncFeedbackPending) {
                            syncFeedbackPending = false;
                            toast("已同步 " + new java.text.SimpleDateFormat(
                                    "HH:mm", Locale.getDefault())
                                    .format(new java.util.Date())
                                    + "，已经是最新");
                        }
                    }
                });
            } catch (Exception e) {
                prefs.edit().putString("syncLastError",
                        syncNetError(e)).apply();
                if (syncFeedbackPending) {
                    syncFeedbackPending = false;
                    uiHandler.post(() -> toast("同步失败：" + syncNetError(e)));
                }
                scheduleAutoSyncRetry();
            } finally {
                autoSyncRunning = false;
            }
        }).start();
    }

    /** Backoff retry after a transient auto-sync failure (1m→15m). */
    private void scheduleAutoSyncRetry() {
        autoSyncFailures++;
        long delay = Math.min(60_000L << Math.min(autoSyncFailures - 1, 4),
                15 * 60_000L);
        prefs.edit().putLong("syncNextRetryAt",
                System.currentTimeMillis() + delay).apply();
        uiHandler.removeCallbacks(autoSyncSoon);
        uiHandler.postDelayed(autoSyncSoon, delay);
    }

    private final Runnable autoSyncTick = new Runnable() {
        @Override public void run() {
            nasAutoSync();
            uiHandler.postDelayed(this, 5 * 60_000L);
        }
    };

    /** Merge by id; remote fields win for matched accounts. */
    private void applySync(JSONObject root, long remoteAt) {
        applySync(root, remoteAt, false);
    }

    /**
     * Merge; when preserveLocal (both sides changed), the local
     * notebook and settings are kept and the union is uploaded after,
     * so neither side's edits are silently overwritten.
     */
    private void applySync(JSONObject root, long remoteAt,
                           boolean preserveLocal) {
        applyingSync = true;
        try {
            int added = 0, updated = 0;
            JSONArray arr = root.optJSONArray("accounts");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    String id = o.optString("id", "").trim();
                    if (id.isEmpty() || id.length() > 128) continue;
                    String remotePlatform = o.optString("platform", "muse");
                    if (!isKnownPlatform(remotePlatform)) {
                        remotePlatform = "muse";
                    }
                    Account a = findAccount(id);
                    if (a == null) {
                        a = new Account(id, "好友", remotePlatform,
                                "custom".equals(remotePlatform)
                                        ? sanitizeCustomUrl(
                                                o.optString("url", "")) : "");
                        accounts.add(a);
                        added++;
                    } else {
                        updated++;
                    }
                    String remoteName = o.optString("name", a.name).trim();
                    if (!remoteName.isEmpty()) {
                        a.name = remoteName.length() > 64
                                ? remoteName.substring(0, 64) : remoteName;
                    }
                    a.platform = remotePlatform;
                    // Built-in platforms ignore url (homeUrl); only
                    // custom sites take the remote URL.
                    if ("custom".equals(a.platform)) {
                        String cleanUrl = sanitizeCustomUrl(
                                o.optString("url", a.url));
                        if (!cleanUrl.isEmpty()) a.url = cleanUrl;
                    }
                    a.pinned = o.optBoolean("pinned", a.pinned);
                    Object tagsRaw = o.opt("tags");
                    if (tagsRaw instanceof JSONArray) {
                        JSONArray tagArr = (JSONArray) tagsRaw;
                        StringBuilder tb = new StringBuilder();
                        for (int t = 0; t < tagArr.length(); t++) {
                            if (tb.length() > 0) tb.append(",");
                            tb.append(tagArr.optString(t));
                        }
                        a.tags = Features18.joinTags(
                                Features18.parseTags(tb.toString()));
                    } else if (tagsRaw instanceof String) {
                        a.tags = Features18.joinTags(
                                Features18.parseTags((String) tagsRaw));
                    }
                    String remoteNote = o.optString("note", a.note);
                    a.note = remoteNote.length() > 2000
                            ? remoteNote.substring(0, 2000) : remoteNote;
                    if (o.has("syncLoginState")) {
                        a.syncLoginState = o.optBoolean("syncLoginState",
                                a.syncLoginState);
                    }
                    if (o.has("customName")) {
                        a.customName = o.optString("customName", "");
                    }
                }
            }
            // Prompts merge by title; phrases merge by text.
            JSONArray prompts = root.optJSONArray("prompts");
            if (prompts != null) {
                JSONArray local = templates();
                Set<String> titles = new HashSet<>();
                for (int i = 0; i < local.length(); i++) {
                    JSONObject o = local.optJSONObject(i);
                    if (o != null) titles.add(o.optString("title"));
                }
                for (int i = 0; i < prompts.length(); i++) {
                    JSONObject o = prompts.optJSONObject(i);
                    if (o != null && !titles.contains(o.optString("title"))) {
                        local.put(o);
                    }
                }
                saveJsonArrayPref("templates18", local);
            }
            JSONArray phrasesArr = root.optJSONArray("phrases");
            if (phrasesArr != null) {
                JSONArray local = phrases();
                Set<String> texts = new HashSet<>();
                for (int i = 0; i < local.length(); i++) {
                    texts.add(local.optString(i));
                }
                for (int i = 0; i < phrasesArr.length(); i++) {
                    String t = phrasesArr.optString(i);
                    if (!t.isEmpty() && !texts.contains(t)) local.put(t);
                }
                saveJsonArrayPref("phrases18", local);
            }
            Object notebook = preserveLocal ? null : root.opt("notebook");
            if (notebook instanceof String
                    && !((String) notebook).isEmpty()) {
                try (FileOutputStream out =
                             new FileOutputStream(notesFile())) {
                    out.write(((String) notebook)
                            .getBytes(StandardCharsets.UTF_8));
                } catch (Exception ignored) { }
            } else if (notebook instanceof JSONArray) {
                StringBuilder nb = new StringBuilder();
                JSONArray nbArr = (JSONArray) notebook;
                for (int i = 0; i < nbArr.length(); i++) {
                    Object item = nbArr.opt(i);
                    if (item instanceof JSONObject) {
                        nb.append(((JSONObject) item).optString("body",
                                ((JSONObject) item).optString("text", "")));
                    } else if (item != null) {
                        nb.append(item.toString());
                    }
                    nb.append("\n\n");
                }
                if (nb.length() > 0) {
                    try (FileOutputStream out =
                                 new FileOutputStream(notesFile())) {
                        out.write(nb.toString()
                                .getBytes(StandardCharsets.UTF_8));
                    } catch (Exception ignored) { }
                }
            }
            JSONObject settings = preserveLocal
                    ? null : root.optJSONObject("settings");
            boolean recreateForSettings = false;
            if (settings != null) {
                android.content.SharedPreferences.Editor ed = prefs.edit();
                if (settings.has("theme")) {
                    String theme = settings.optString("theme", "system");
                    if (!"dark".equals(theme) && !"light".equals(theme)) {
                        theme = "system";
                    }
                    if (!theme.equals(prefs.getString("theme", "system"))) {
                        recreateForSettings = true;
                    }
                    ed.putString("theme", theme);
                }
                if (settings.has("fontScale")) {
                    double fs = settings.optDouble("fontScale", 1.0);
                    if (Double.isFinite(fs) && fs >= 0.85 && fs <= 1.28
                            && Math.abs(fs - fontScale) > 0.001) {
                        ed.putFloat("fontScale", (float) fs);
                        recreateForSettings = true;
                    }
                }
                if (settings.has("sortMode")) {
                    ed.putInt("sortMode", Math.max(0, Math.min(3,
                            settings.optInt("sortMode", 0))));
                }
                if (settings.has("keepaliveCap")) {
                    maxLiveWebViews = Math.max(1, Math.min(3,
                            settings.optInt("keepaliveCap", 2)));
                    ed.putInt("keepaliveCap", maxLiveWebViews);
                }
                if (settings.has("noWebCache")) {
                    ed.putBoolean("noWebCache",
                            settings.optBoolean("noWebCache", true));
                }
                ed.apply();
            }
            int[] sessionSkipped = {0};
            List<String> sessionsApplied = applySessions(root, sessionSkipped);
            saveAccounts();
            // On a merge (preserveLocal) the union still has to be
            // uploaded: keep the old signature/watermark so a failed
            // upload is retried instead of looking already-synced.
            android.content.SharedPreferences.Editor syncEd = prefs.edit();
            if (!preserveLocal) {
                syncEd.putString("syncSignature", syncSignature())
                        .putLong("syncLocalUpdatedAt",
                                Math.max(remoteAt,
                                        System.currentTimeMillis()));
            }
            syncEd.putString("syncLastDevice",
                            root.optString("deviceName",
                                    root.optString("device", "")))
                    .putString("syncLastError", "")
                    .putLong("syncNextRetryAt", 0)
                    .apply();
            autoSyncFailures = 0;
            refreshAll();
            if (recreateForSettings && activityAlive()) {
                // Theme/font from another device: rebuild surfaces
                // (state restore lands back on the same tab/account).
                uiHandler.postDelayed(this::recreate, 600);
            }
            syncFeedbackPending = false;
            toast("已同步 " + new java.text.SimpleDateFormat("HH:mm",
                    Locale.getDefault()).format(new java.util.Date())
                    + "：新增 " + added + " 个账号，更新 " + updated + " 个"
                    + (sessionsApplied.isEmpty() ? ""
                            : "，已同步登录状态：" + String.join("、",
                                    sessionsApplied) + "（打开即已登录）")
                    + (sessionSkipped[0] > 0
                            ? "（" + sessionSkipped[0]
                                    + " 个登录状态未应用：本机更新或未开启）"
                            : ""));
        } catch (Exception e) {
            toast("同步失败：" + SYNC_PASSWORD_ERROR);
        } finally {
            applyingSync = false;
        }
    }

    // ------------------------------------------------------- bottom sheet

    /** WeChat-style bottom sheet: 28dp top corners, 56dp rows, cancel apart. */
    private void showBottomSheet(String title, String[] labels, int dangerIndex,
                                 Runnable[] actions) {
        showBottomSheet(title, labels,
                dangerIndex >= 0 ? new int[]{dangerIndex} : new int[0],
                new int[0], actions);
    }

    private void showBottomSheet(String title, String[] labels, int[] dangerIndexes,
                                 int[] disabledIndexes, Runnable[] actions) {
        if (labels == null || actions == null || labels.length == 0
                || !activityAlive()) return;
        Dialog dialog = new Dialog(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(CANVAS);
        col.setPadding(0, 0, 0, 0);

        LinearLayout sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(PAGE);
        float r = dp(12); // WeChat ActionSheet: top corners only
        bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        sheet.setBackground(bg);
        sheet.setPadding(0, dp(4), 0, dp(4));
        if (title != null && !title.isEmpty()) {
            TextView t = label(title, 13, SECONDARY, false);
            t.setGravity(Gravity.CENTER);
            t.setMaxLines(2); // long phrase/template titles can't fill the sheet
            t.setEllipsize(android.text.TextUtils.TruncateAt.END);
            t.setLineSpacing(0, 1.3f);
            t.setPadding(dp(16), dp(12), dp(16), dp(4));
            sheet.addView(t);
        }
        java.util.Set<Integer> danger = new HashSet<>();
        for (int d : dangerIndexes) danger.add(d);
        java.util.Set<Integer> disabled = new HashSet<>();
        for (int d : disabledIndexes) disabled.add(d);
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            boolean isDisabled = disabled.contains(i);
            TextView row = label(labels[i], 17,
                    isDisabled ? TERTIARY : danger.contains(i) ? DANGER : INK, false);
            row.setBackground(pressedBg(PAGE, 0));
            row.setGravity(Gravity.CENTER);
            row.setLineSpacing(0, 1.25f);
            row.setPadding(dp(16), dp(8), dp(16), dp(8));
            row.setMinimumHeight(dp(56));
            row.setEnabled(!isDisabled);
            row.setContentDescription(labels[i] + (isDisabled ? "（不可用）" : ""));
            if (!isDisabled) {
                row.setOnClickListener(v -> {
                    dialog.dismiss();
                    if (idx < actions.length && actions[idx] != null) {
                        actions[idx].run();
                    }
                });
            }
            sheet.addView(row);
            if (i < labels.length - 1) {
                View d = hairlineView();
                LinearLayout.LayoutParams dlp = (LinearLayout.LayoutParams) d.getLayoutParams();
                dlp.setMargins(dp(16), 0, dp(16), 0);
                sheet.addView(d);
            }
        }
        ScrollView sheetScroll = new ScrollView(this);
        sheetScroll.setVerticalScrollBarEnabled(false);
        sheetScroll.setFillViewport(true);
        sheet.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        sheetScroll.addView(sheet);
        col.addView(sheetScroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                labels.length > 8
                        ? Math.min(dp(560),
                                getResources().getDisplayMetrics().heightPixels * 3 / 4)
                        : ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView cancel = label("取消", 17, INK, true);
        cancel.setContentDescription("取消");
        cancel.setGravity(Gravity.CENTER);
        cancel.setPadding(dp(16), dp(8), dp(16), dp(8));
        cancel.setMinimumHeight(dp(56));
        cancel.setBackground(pressedBg(PAGE, 0));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
        clp.setMargins(0, dp(8), 0, 0); // 8dp gray groove above cancel
        cancel.setLayoutParams(clp);
        cancel.setOnClickListener(v -> dialog.dismiss());
        col.addView(cancel);

        dialog.setContentView(col);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setGravity(Gravity.BOTTOM);
            window.setWindowAnimations(R.style.BottomSheetAnim);
            window.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(
                    Color.TRANSPARENT));
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT);
        }
        // 取消 row must clear the navigation bar (see applySheetInsets).
        applySheetInsets(dialog, col, 0, 0, 0, 0);
        dialog.show();
    }

    /** Platform picker: searchable, grouped 国际/国内, glyph+color badges
     *  (no copied logos). Each platform = isolated friend session. */
    private void addFriendMenu() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(CANVAS);
        LinearLayout searchWrap = new LinearLayout(this);
        searchWrap.setOrientation(LinearLayout.HORIZONTAL);
        searchWrap.setGravity(Gravity.CENTER_VERTICAL);
        searchWrap.setBackground(rounded(PAGE, 0, 6)); // match main search row
        searchWrap.setPadding(dp(12), 0, dp(12), 0);
        searchWrap.addView(iconView(R.drawable.ic_search, 20, TERTIARY));
        EditText search = formInput("搜索 AI 平台（ChatGPT / 豆包 / Kimi…）", false);
        search.setBackgroundColor(Color.TRANSPARENT);
        search.setTextSize(15 * fontScale); // same as 消息页 search field
        search.setMinHeight(0); // formInput's 52dp overflowed the 44dp wrap
        search.setPadding(dp(8), 0, dp(4), 0);
        searchWrap.addView(search, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(44));
        slp.setMargins(dp(16), dp(16), dp(16), 0);
        searchWrap.setLayoutParams(slp);
        col.addView(searchWrap);
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(list);
        col.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                Math.min(dp(520),
                        getResources().getDisplayMetrics().heightPixels * 3 / 5)));
        AlertDialog dialog = dialog()
                .setTitle("添加 AI 朋友")
                .setView(col)
                .setNegativeButton("取消", null)
                .create();
        Runnable render = () -> {
            list.removeAllViews();
            String q = search.getText().toString().trim().toLowerCase(Locale.ROOT);
            String[][] regions = {{"intl", "国际 AI"}, {"cn", "国内 AI"}, {"custom", "其他"}};
            for (String[] region : regions) {
                boolean headerAdded = false;
                for (int i = 0; i < PLATFORM_IDS.length; i++) {
                    if (!region[0].equals(PLATFORM_REGIONS[i])) continue;
                    if (!q.isEmpty() && !PLATFORM_LABELS[i].toLowerCase(Locale.ROOT).contains(q)
                            && !PLATFORM_IDS[i].contains(q)) continue;
                    if (!headerAdded) {
                        TextView h = label(region[1], 13, SECONDARY, false);
                        h.setPadding(dp(16), dp(16), dp(16), dp(8));
                        list.addView(h);
                        headerAdded = true;
                    }
                    final int idx = i;
                    LinearLayout row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setGravity(Gravity.CENTER_VERTICAL);
                    row.setBackground(pressedBg(PAGE, 0));
                    row.setPadding(dp(16), dp(8), dp(16), dp(8));
                    row.setMinimumHeight(dp(64));
                    row.setContentDescription("添加" + PLATFORM_LABELS[i] + "账号");
                    TextView glyph = label(PLATFORM_GLYPHS[i], 17, Color.WHITE, true);
                    glyph.setGravity(Gravity.CENTER);
                    glyph.setBackground(rounded(darken(PLATFORM_COLORS[i], 0.25f), 0, 8)); // white glyph AA
                    row.addView(glyph, new LinearLayout.LayoutParams(dp(48), dp(48))); // avatar column width
                    LinearLayout texts = new LinearLayout(this);
                    texts.setOrientation(LinearLayout.VERTICAL);
                    texts.setPadding(dp(12), 0, 0, 0);
                    texts.addView(label(PLATFORM_LABELS[i], 17, INK, false)); // same as friend name
                    TextView url = label("custom".equals(PLATFORM_IDS[i])
                                    ? "输入任意网址" // was example.com placeholder
                                    : PLATFORM_URLS[i].replace("https://", ""),
                            12, SECONDARY, false);
                    url.setPadding(0, dp(4), 0, 0);
                    texts.addView(url);
                    row.addView(texts, new LinearLayout.LayoutParams(
                            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    row.setOnClickListener(v -> {
                        dialog.dismiss();
                        promptAddAccount(PLATFORM_IDS[idx]);
                    });
                    list.addView(row);
                    boolean moreInRegion = false;
                    for (int j = i + 1; j < PLATFORM_IDS.length; j++) {
                        if (!region[0].equals(PLATFORM_REGIONS[j])) continue;
                        if (q.isEmpty()
                                || PLATFORM_LABELS[j].toLowerCase(Locale.ROOT).contains(q)
                                || PLATFORM_IDS[j].contains(q)) moreInRegion = true;
                    }
                    if (moreInRegion) list.addView(insetDivider(76)); // text edge 16+48+12
                }
            }
            if (list.getChildCount() == 0) {
                TextView none = label("没有匹配的平台，换个关键词试试", 14, SECONDARY, false);
                none.setGravity(Gravity.CENTER);
                none.setLineSpacing(0, 1.35f);
                none.setBackgroundColor(PAGE);
                none.setPadding(dp(24), dp(32), dp(24), dp(32));
                list.addView(none);
            }
        };
        search.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
            public void onTextChanged(CharSequence c, int a, int b, int d) { render.run(); }
            public void afterTextChanged(Editable e) { }
        });
        render.run();
        dialog.show();
    }

    // ---------------------------------------------------------- WebViews

    /** Dark-page CSS injected when the APP is dark (forced dark on a
     *  light system included): declares color-scheme so scrollbars /
     *  form controls / sites keying off it go dark, and paints html/body
     *  #111 so light-only pages (and the pre-paint gap) never flash
     *  white. Idempotent: re-injection reuses the same <style>. */
    private static final String DARK_CSS_SCRIPT =
            "(function(){try{if(/(^|\\.)(challenges\\.cloudflare\\.com|hcaptcha\\.com|recaptcha\\.net)$/i.test(location.hostname))return;"
            + "var id='ai-pro-dark-css';"
            + "var st=document.getElementById(id);"
            + "if(!st){st=document.createElement('style');st.id=id;"
            + "(document.head||document.documentElement).appendChild(st);}"
            + "st.textContent=':root{color-scheme:dark!important}'"
            + "+'html,body{background-color:#111111!important}';"
            + "var m=document.querySelector('meta[name=color-scheme]');"
            + "if(!m){m=document.createElement('meta');m.name='color-scheme';"
            + "(document.head||document.documentElement).appendChild(m);}"
            + "m.content='dark';"
            + "}catch(e){}})();";


    /**
     * Hide Muse's own mobile bottom navigation bar (the icon row
     * under the composer) inside AI Pro: the app already provides
     * navigation, and the bar wastes space / gets clipped. Only on
     * muse.ai hosts. Precise match, never the composer: a fixed
     * element pinned to the viewport bottom, full width, 36-96px
     * tall, containing >=4 icon buttons/links and NO text input.
     * Idempotent; a MutationObserver (throttled) re-hides it when
     * the SPA re-renders, without touching anything else.
     */
    private static final String MUSE_HIDE_BOTTOM_BAR_SCRIPT =
            "(function(){try{"
            + "if(!/(^|\\.)muse\\.ai$/i.test(location.hostname))return;"
            + "function hide(){try{"
            + "var vh=window.innerHeight,vw=window.innerWidth;"
            + "var els=document.querySelectorAll('nav,[role=navigation],div,footer');"
            + "for(var i=0;i<els.length;i++){var el=els[i];"
            + "if(el.dataset&&el.dataset.aiProHidden)continue;"
            + "var r=el.getBoundingClientRect();"
            + "if(r.height<36||r.height>96||r.width<vw*0.8)continue;"
            + "if(Math.abs(r.bottom-vh)>4)continue;"
            + "var cs=getComputedStyle(el);"
            + "if(cs.position!=='fixed'&&cs.position!=='sticky')continue;"
            + "if(el.querySelector('textarea,input,[contenteditable=true]'))continue;"
            + "var btns=el.querySelectorAll('a,button,[role=button]');"
            + "var icons=el.querySelectorAll('svg');"
            + "if(btns.length>=4&&icons.length>=4){"
            + "el.style.setProperty('display','none','important');"
            + "if(el.dataset)el.dataset.aiProHidden='1';}}"
            + "}catch(e){}}"
            + "hide();"
            + "if(!window.__aiProBarWatch){window.__aiProBarWatch=true;"
            + "var t=null;var obs=new MutationObserver(function(){"
            + "if(t)return;t=setTimeout(function(){t=null;hide();},300);});"
            + "obs.observe(document.documentElement,"
            + "{childList:true,subtree:true});}"
            + "}catch(e){}})();";

    private void injectMuseChrome(WebView view, Account account) {
        if (view == null || account == null) return;
        if (!"muse".equals(account.platform)) return;
        try { view.evaluateJavascript(MUSE_HIDE_BOTTOM_BAR_SCRIPT, null); }
        catch (Exception ignored) { }
    }

    private void injectDarkCss(WebView view) {
        if (!isDark || view == null) return; // light mode untouched
        try { view.evaluateJavascript(DARK_CSS_SCRIPT, null); }
        catch (Exception ignored) { }
    }

    /** Apply the app theme to a WebView: dark surface + forced/algorithmic
     *  darkening in dark mode, everything explicitly off in light mode.
     *  Theme switches recreate() the activity (and a system night toggle
     *  recreates via uiMode not being in configChanges), so fresh views
     *  pick this up at creation; re-applying to an existing view is
     *  cheap and covers any path where isDark changed underneath it. */
    @SuppressLint("RequiresFeature")
    private void applyWebViewTheme(WebView w) {
        // Painted before the page loads: kills the white flash.
        w.setBackgroundColor(isDark ? Color.parseColor("#111111") : Color.WHITE);
        WebSettings s = w.getSettings();
        try {
            if (WebViewFeature.isFeatureSupported(
                    WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, isDark);
            }
        } catch (Exception ignored) { }
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
                // FORCE_DARK_ON (not AUTO): app-forced dark on a light
                // system must darken the page too.
                WebSettingsCompat.setForceDark(s, isDark
                        ? WebSettingsCompat.FORCE_DARK_ON
                        : WebSettingsCompat.FORCE_DARK_OFF);
            }
        } catch (Exception ignored) { }
        try {
            if (isDark && WebViewFeature.isFeatureSupported(
                    WebViewFeature.FORCE_DARK_STRATEGY)) {
                // Prefer the site's own dark theme (Muse/ChatGPT/...)
                // over user-agent algorithmic inversion; inversion is
                // only the fallback for light-only pages.
                WebSettingsCompat.setForceDarkStrategy(s,
                        WebSettingsCompat
                                .DARK_STRATEGY_PREFER_WEB_THEME_OVER_USER_AGENT_DARKENING);
            }
        } catch (Exception ignored) { }
    }

    private WebView obtainWebView(Account account) {
        return obtainWebView(account, null);
    }

    @SuppressLint("RequiresFeature")
    private WebView obtainWebView(Account account, String restoreUrl) {
        WebView existing = liveViews.get(account.id);
        if (existing != null) {
            // 1.9.4 flicker fix: existing views keep their UA/theme;
            // re-applying force-dark/UA on every open repainted the
            // page. Settings are set at creation / on real changes.
            return existing;
        }

        WebView w = new WebView(this);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            // Must set the profile before any load.
            WebViewCompat.setProfile(w, profileName(account));
        }
        WebSettings s = w.getSettings();
        // Clean Chrome UA + matching client hints (see applyUserAgent):
        // Google/Gemini login and Cloudflare verification reject
        // embedded-WebView identities.
        applyUserAgent(w, account);
        s.setTextZoom(Math.max(50, Math.min(250, account.zoomPercent)));
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        w.setContentDescription(displayName(account) + "的对话页面");
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        // Gemini/Google pages pull mixed subresources; compatibility mode
        // there only, strict elsewhere.
        s.setMixedContentMode("gemini".equals(account.platform)
                ? WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        applyCacheSettings(w);
        applyWebViewTheme(w); // before loadUrl: no white flash in dark
        w.setFocusable(true);
        w.setFocusableInTouchMode(true);
        // New-reply bridge: page script reports assistant-reply activity;
        // bound to THIS account, only bumps its unread count.
        w.addJavascriptInterface(new ReplyBridge(account.id), "AiProBridge");
        w.addJavascriptInterface(
                new GoogleBlockBridge(account.id, w, false),
                "AiProBlockBridge");
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                ProfileStore.getInstance().getOrCreateProfile(profileName(account))
                        .getCookieManager().setAcceptThirdPartyCookies(w, true);
            } else {
                CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
            }
            cookieManagerFor(account).setAcceptCookie(true);
        } catch (Exception ignored) { }

        w.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                injectDarkCss(view);
                view.evaluateJavascript(IDENTITY_HOOK_SCRIPT, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Persist this profile's cookies now (login / verification
                // clearance) instead of hoping for a clean shutdown.
                try { cookieManagerFor(account).flush(); }
                catch (Exception ignored) { }
                injectDarkCss(view); // head/body now exist for sure
                injectMuseChrome(view, account);
                persistLiveSession();
                if (webProgress != null && account.id.equals(activeId)) {
                    webProgress.setVisibility(View.GONE);
                }
                // Navigation only schedules a login CHECK; avatar/name
                // fetch waits for a logged_in verdict (guest pages share
                // the app URL, so URL alone never proves login).
                view.evaluateJavascript(REPLY_WATCH_SCRIPT, null);
                maybeGoogleBlockProbe(view, url, account, false);
                if (isLoginUrl(account, url)) applyNotLoggedIn(account);
                else {
                    scheduleProfileSync(account);
                    uiHandler.postDelayed(() -> extractQuota(account), 2500);
                }
                if (inWebView && account.id.equals(activeId)) wakeWebView(view);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url,
                    boolean isReload) {
                super.doUpdateVisitedHistory(view, url, isReload);
                injectDarkCss(view); // SPA route swaps can drop the style
                maybeGoogleBlockProbe(view, url, account, false);
                persistLiveSession();
                // SPA login transition (login page -> app page, no reload).
                if (isLoginUrl(account, url)) applyNotLoggedIn(account);
                else scheduleProfileSync(account);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req,
                                        android.webkit.WebResourceError error) {
                super.onReceivedError(view, req, error);
                if (req.isForMainFrame()) {
                    if (webProgress != null && account.id.equals(activeId)) {
                        webProgress.setVisibility(View.GONE);
                    }
                    if (activityAlive() && inWebView
                            && account.id.equals(activeId)) {
                        dialog().setTitle("页面加载失败")
                                .setMessage("「" + displayName(account)
                                        + "」页面没加载出来，请检查网络后重试。")
                                .setPositiveButton("重新加载",
                                        (d, w2) -> view.reload())
                                .setNegativeButton("返回列表",
                                        (d, w2) -> exitWebView())
                                .show();
                    }
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view,
                    android.webkit.RenderProcessGoneDetail detail) {
                // Renderer crashed/OOM: drop this view, keep app + other
                // accounts alive; reopening recreates it from the profile.
                liveViews.remove(account.id);
                if (view.getParent() instanceof ViewGroup) {
                    ((ViewGroup) view.getParent()).removeView(view);
                }
                try { view.destroy(); } catch (Exception ignored) { }
                toast("「" + displayName(account) + "」页面进程已恢复，点开即可重新加载");
                persistLiveSession();
                applyKeepAlive();
                refreshAll();
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return handleOverrideUrl(view, req);
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (webProgress == null || !account.id.equals(activeId)) return;
                webProgress.setProgress(newProgress);
                webProgress.setVisibility(
                        newProgress >= 100 ? View.GONE : View.VISIBLE);
                if (webProgress.getParent() == stage) {
                    stage.bringChildToFront(webProgress);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                return openFileChooser(callback, params);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                handleWebPermission(account, request);
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture, android.os.Message resultMsg) {
                return openPopupWindow(account, resultMsg);
            }
        });

        // Inject identity hook before page scripts run (document-start),
        // so early API JSON responses are not missed. Falls back to
        // onPageStarted evaluateJavascript on older WebViews.
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(w, IDENTITY_HOOK_SCRIPT,
                        Collections.singleton("*"));
                if (isDark) {
                    // Pre-paint dark surface; onPageStarted/Finished
                    // re-inject for WebViews without document-start.
                    WebViewCompat.addDocumentStartJavaScript(w, DARK_CSS_SCRIPT,
                            Collections.singleton("*"));
                }
            }
        } catch (Exception ignored) { }
        w.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                handleDownload(account, url, userAgent,
                        contentDisposition, mimeType));
        liveViews.put(account.id, w);
        evictOverflow(account.id);
        String target = restoreUrl != null
                && (restoreUrl.startsWith("https://")
                    || restoreUrl.startsWith("http://"))
                && !isLoginUrl(account, restoreUrl)
                ? restoreUrl : account.homeUrl();
        w.loadUrl(target);
        persistLiveSession();
        applyKeepAlive();
        return w;
    }


    private void handleDownload(Account account, String url,
                                String userAgent, String contentDisposition,
                                String mimeType) {
        try {
            if (url == null || !(url.startsWith("https://")
                    || url.startsWith("http://"))) {
                toast("该下载链接无法直接下载（blob/data 链接请在页面内保存）");
                return;
            }
            String fileName = URLUtil.guessFileName(
                    url, contentDisposition, mimeType);
            fileName = new File(fileName == null ? "download" : fileName)
                    .getName();
            if (fileName.isEmpty() || fileName.equals(".")
                    || fileName.equals("..")) fileName = "download";
            DownloadManager.Request req =
                    new DownloadManager.Request(Uri.parse(url));
            req.setMimeType(mimeType);
            if (userAgent != null) req.addRequestHeader("User-Agent", userAgent);
            String cookies = cookieManagerFor(account).getCookie(url);
            if (cookies != null) req.addRequestHeader("Cookie", cookies);
            req.setTitle(fileName);
            req.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS, fileName);
            DownloadManager dm = (DownloadManager)
                    getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(req);
                toast("已开始下载到系统下载目录");
            }
        } catch (Exception e) {
            toast("下载失败：" + e.getMessage());
        }
    }

    /**
     * Shared navigation policy for account views and their popups:
     * http(s) stays inside this account's profile (incl. auth and
     * verification hosts — bouncing to a browser would lose isolation
     * and the opener relationship); intent:// uses its fallback; other
     * schemes go to the system.
     */
    private boolean handleOverrideUrl(WebView view, WebResourceRequest req) {
        String scheme = req.getUrl().getScheme();
        if ("https".equals(scheme) || "http".equals(scheme)) return false;
        if ("intent".equals(scheme)) {
            try {
                Intent parsed = Intent.parseUri(
                        req.getUrl().toString(), Intent.URI_INTENT_SCHEME);
                String fallback = parsed.getStringExtra("browser_fallback_url");
                if (fallback != null && (fallback.startsWith("https://")
                        || fallback.startsWith("http://"))) {
                    view.loadUrl(fallback);
                }
            } catch (Exception ignored) { }
            return true;
        }
        // Only benign external schemes leave the app; file/content/
        // javascript/data/blob/aipro from page content are blocked.
        if ("tel".equals(scheme) || "mailto".equals(scheme)
                || "sms".equals(scheme) || "smsto".equals(scheme)
                || "geo".equals(scheme) || "market".equals(scheme)) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl()));
            } catch (Exception ignored) { }
        }
        return true;
    }

    /**
     * window.open popup (OAuth / human verification): a real, visible
     * child WebView in the SAME account profile, shown as an overlay.
     * The old implementation never attached the popup to the window and
     * hijacked every navigation into the opener via loadUrl — the user
     * could not see or interact with the popup, window.opener /
     * postMessage and the Referer were destroyed, and verification or
     * OAuth flows that depend on them simply failed.
     */
    @SuppressLint("RequiresFeature")
    private boolean openPopupWindow(Account account,
                                    android.os.Message resultMsg) {
        if (resultMsg == null || resultMsg.obj == null) return false;
        if (popupOverlays.size() >= 3) {
            toast("弹窗过多，请先关闭已有弹窗");
            return false;
        }
        WebView popup = new WebView(MainActivity.this);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            WebViewCompat.setProfile(popup, profileName(account));
        }
        WebSettings ps = popup.getSettings();
        applyUserAgent(popup, account);
        ps.setJavaScriptEnabled(true);
        ps.setDomStorageEnabled(true);
        ps.setDatabaseEnabled(true);
        ps.setSupportMultipleWindows(true);
        ps.setJavaScriptCanOpenWindowsAutomatically(true);
        ps.setLoadWithOverviewMode(true);
        ps.setUseWideViewPort(true);
        ps.setMediaPlaybackRequiresUserGesture(true);
        ps.setMixedContentMode("gemini".equals(account.platform)
                ? WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        applyCacheSettings(popup);
        applyWebViewTheme(popup);
        try {
            CookieManager cm = cookieManagerFor(account);
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(popup, true);
        } catch (Exception ignored) { }
        popup.addJavascriptInterface(
                new GoogleBlockBridge(account.id, popup, true),
                "AiProBlockBridge");
        popup.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v,
                                                    WebResourceRequest r) {
                return handleOverrideUrl(v, r);
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap favicon) {
                super.onPageStarted(v, url, favicon);
                injectDarkCss(v); // Hark/OAuth popup follows app dark too
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                injectDarkCss(v);
                maybeGoogleBlockProbe(v, url, account, true);
                try { cookieManagerFor(account).flush(); }
                catch (Exception ignored) { }
            }
        });
        popup.setDownloadListener((url, userAgent, contentDisposition,
                mimeType, contentLength) ->
                handleDownload(account, url, userAgent,
                        contentDisposition, mimeType));
        popup.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture,
                                          android.os.Message msg) {
                return openPopupWindow(account, msg);
            }

            @Override
            public void onCloseWindow(WebView window) {
                closePopupOverlay(window);
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                return openFileChooser(callback, params);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                handleWebPermission(account, request);
            }
        });
        // Visible overlay on the stage, with a close affordance. The
        // transport handshake below preserves window.opener.
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(isDark ? Color.parseColor("#111111")
                : Color.WHITE);
        overlay.addView(popup, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        TextView close = new TextView(this);
        close.setText("✕");
        close.setTextSize(18);
        close.setContentDescription("关闭弹窗");
        close.setGravity(Gravity.CENTER);
        close.setMinWidth(dp(48));
        close.setMinHeight(dp(48));
        close.setPadding(dp(14), dp(10), dp(14), dp(10));
        close.setTextColor(isDark ? Color.WHITE : Color.BLACK);
        close.setOnClickListener(v -> closePopupOverlay(popup));
        FrameLayout.LayoutParams closeLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        closeLp.gravity = Gravity.TOP | Gravity.END;
        overlay.addView(close, closeLp);
        overlay.setTag(popup);
        popupOverlays.add(overlay);
        if (stage != null) {
            stage.addView(overlay, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        }
        WebView.WebViewTransport transport =
                (WebView.WebViewTransport) resultMsg.obj;
        transport.setWebView(popup);
        resultMsg.sendToTarget();
        return true;
    }

    private void closePopupOverlay(WebView popup) {
        for (int i = popupOverlays.size() - 1; i >= 0; i--) {
            View overlay = popupOverlays.get(i);
            if (overlay.getTag() == popup) {
                popupOverlays.remove(i);
                if (overlay.getParent() instanceof ViewGroup) {
                    ((ViewGroup) overlay.getParent()).removeView(overlay);
                }
            }
        }
        try { popup.stopLoading(); popup.destroy(); }
        catch (Exception ignored) { }
    }

    private void closeAllPopups() {
        while (!popupOverlays.isEmpty()) {
            Object tag = popupOverlays.get(0).getTag();
            if (tag instanceof WebView) closePopupOverlay((WebView) tag);
            else popupOverlays.remove(0);
        }
    }

    private PermissionRequest pendingWebPermission;
    private static final int REQ_WEB_PERMISSION = 97;

    /** WebView device permission: show origin + resources, then make
     *  sure the matching Android runtime permission is actually held
     *  before granting (granting without it silently failed voice /
     *  video in chat). */
    private void handleWebPermission(Account account,
                                     PermissionRequest request) {
        runOnUiThread(() -> {
            if (!activityAlive()) {
                try { request.deny(); } catch (Exception ignored) { }
                return;
            }
            String origin = request.getOrigin() == null ? ""
                    : String.valueOf(request.getOrigin());
            dialog()
                    .setTitle("网页请求设备权限")
                    .setMessage("「" + account.platformLabel() + "」页面请求使用："
                            + permissionLabels(request.getResources())
                            + (origin.isEmpty() ? "" : "\n来源：" + origin)
                            + "\n仅在你确认后授予当前页面。")
                    .setPositiveButton("允许", (d, w2) -> {
                        List<String> needed = new ArrayList<>();
                        for (String r : request.getResources()) {
                            if (r.contains("VIDEO_CAPTURE")
                                    && checkSelfPermission(
                                            "android.permission.CAMERA")
                                            != PackageManager.PERMISSION_GRANTED) {
                                needed.add("android.permission.CAMERA");
                            }
                            if (r.contains("AUDIO_CAPTURE")
                                    && checkSelfPermission(
                                            "android.permission.RECORD_AUDIO")
                                            != PackageManager.PERMISSION_GRANTED) {
                                needed.add("android.permission.RECORD_AUDIO");
                            }
                        }
                        if (needed.isEmpty()) {
                            request.grant(request.getResources());
                        } else {
                            if (pendingWebPermission != null) {
                                try { pendingWebPermission.deny(); }
                                catch (Exception ignored) { }
                            }
                            pendingWebPermission = request;
                            requestPermissions(
                                    needed.toArray(new String[0]),
                                    REQ_WEB_PERMISSION);
                        }
                    })
                    .setNegativeButton("拒绝", (d, w2) -> request.deny())
                    .setOnCancelListener(d -> request.deny())
                    .show();
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode,
            String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_WEB_PERMISSION
                || pendingWebPermission == null) return;
        PermissionRequest request = pendingWebPermission;
        pendingWebPermission = null;
        boolean allGranted = grantResults.length > 0;
        for (int r : grantResults) {
            if (r != PackageManager.PERMISSION_GRANTED) allGranted = false;
        }
        try {
            if (allGranted) request.grant(request.getResources());
            else {
                request.deny();
                toast("未授予系统权限，页面无法使用摄像头/麦克风");
            }
        } catch (Exception ignored) { }
    }

    private String permissionLabels(String[] resources) {
        List<String> out = new ArrayList<>();
        for (String r : resources) {
            if (r.contains("VIDEO_CAPTURE")) out.add("摄像头");
            else if (r.contains("AUDIO_CAPTURE")) out.add("麦克风");
            else if (r.contains("MIDI")) out.add("MIDI 设备");
            else if (r.contains("PROTECTED_MEDIA")) out.add("受保护媒体");
            else out.add(r);
        }
        return String.join("、", out);
    }

    private void evictOverflow(String keepId) {
        int cap = Math.max(maxLiveWebViews, liveCapOverride);
        while (liveViews.size() > cap) {
            String eldest = null;
            for (String id : liveViews.keySet()) {
                if (!id.equals(keepId)) { eldest = id; break; }
            }
            if (eldest == null) break;
            WebView w = liveViews.remove(eldest);
            if (w != null) {
                if (stage != null) stage.removeView(w);
                w.stopLoading();
                if (noWebCache()) {
                    try { w.clearCache(true); } catch (Exception ignored) { }
                }
                w.destroy(); // hibernate: profile cookies persist
            }
        }
        persistLiveSession();
        applyKeepAlive();
    }

    private void showAccount(String id) {
        Account a = findAccount(id);
        if (a == null) return;
        String previousActiveId = activeId;
        activeId = id;
        a.lastUsed = System.currentTimeMillis();
        a.openCount++; // 排序「打开次数」用
        saveAccounts();
        updateDynamicShortcuts();
        boolean wasInWebView = inWebView;
        if (!id.equals(previousActiveId)) closeAllPopups();
        inWebView = true;
        webRoot.animate().cancel();
        webRoot.setTranslationX(0);
        webRoot.setAlpha(1f);
        mainRoot.setVisibility(View.GONE);
        webRoot.setVisibility(View.VISIBLE);
        // 1.9.4: no slide/alpha animation on the WebView container.
        // Animating alpha/translation of a hardware-accelerated
        // WebView surface makes the page flash black/blank on many
        // OEM GPUs (the reported screen flicker); show it directly.
        // Opening clears unread for this account.
        if (a.unread > 0) { a.unread = 0; saveAccounts(); }
        cancelReplyNotification(a);
        obtainWebView(a);
        for (Map.Entry<String, WebView> e : liveViews.entrySet()) {
            WebView w = e.getValue();
            if (w.getParent() != stage) {
                stage.addView(w, 0, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
            }
            boolean show = e.getKey().equals(id);
            w.setVisibility(show ? View.VISIBLE : View.GONE);
            // Hidden keepalive views are NOT paused: pausing froze the
            // renderer (blank page until tapping the composer) and would
            // stop new-reply detection. Only visibility toggles.
            // 1.9.4: do NOT clearCache() hidden views here; it ran
            // on every account open (disk IO on the UI path + forced
            // repaints). Cache is cleared on hide/exit paths instead.
        }
        WebView active = liveViews.get(id);
        if (active != null) {
            if (webProgress != null) {
                int prog = active.getProgress();
                webProgress.setProgress(prog);
                webProgress.setVisibility(
                        prog > 0 && prog < 100 ? View.VISIBLE : View.GONE);
            }
            stage.bringChildToFront(active);
            if (webProgress != null) stage.bringChildToFront(webProgress);
            // 1.9.4 flicker fix: re-applying force-dark/theme and
            // re-injecting scripts on EVERY open forced full page
            // repaints (visible flashing). Theme/scripts are applied
            // at view creation and on page load; here only the Muse
            // bottom-bar hide (idempotent, no-op if already hidden)
            // and the reply baseline reset run.
            injectMuseChrome(active, a);
            active.evaluateJavascript(
                    "try{window.__mhReplyReset&&window.__mhReplyReset();}catch(e){}",
                    null);
            wakeWebView(active);
        }
        scheduleProfileSync(a);
        uiHandler.postDelayed(() -> extractQuota(a), 3000);
        // 1.9.4: no requestApplyInsets() here; insets are already
        // applied and re-requesting resized the WebView on open.
        refreshAll();
    }

    // ------------------------------------------------------ account admin

    private interface NameCallback { void onName(String name); }

    private void promptName(String title, String initial, NameCallback cb) {
        String fieldLabel = title.contains("网址") ? "站点网址"
                : title.contains("名称") ? "名称" : "备注名";
        EditText input = formInput("输入" + fieldLabel, false);
        String safeInitial = initial == null ? "" : initial;
        input.setText(safeInitial);
        input.setSelection(safeInitial.length());
        AlertDialog nameDialog = dialog()
                .setTitle(title)
                .setView(dialogForm(labeledField(fieldLabel, input)))
                .setPositiveButton("确定", null)
                .setNegativeButton("取消", null)
                .create();
        nameDialog.setOnShowListener(d -> nameDialog
                .getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String name = input.getText().toString().trim();
                    if (name.isEmpty()) {
                        toast("名称不能为空");
                        return;
                    }
                    if (name.length() > 2048) {
                        toast("内容过长");
                        return;
                    }
                    nameDialog.dismiss();
                    cb.onName(name);
                }));
        nameDialog.show();
    }

    private void cyclePlatformFilter() {
        String[] order = {"all", "intl", "cn", "custom"};
        int idx = 0;
        for (int i = 0; i < order.length; i++) if (order[i].equals(platformFilter)) idx = i;
        choiceDialog("平台筛选",
                new String[]{"全部平台", "国际 AI", "国内 AI", "自定义"}, idx, chosen -> {
                    platformFilter = order[chosen];
                    refreshAll();
                    toast("平台筛选：" + filterLabel());
                });
    }

    /** Default remark that never collides after deletions. */
    private String uniqueDefaultName(String base) {
        int n = 1;
        while (true) {
            String candidate = base + " " + n;
            boolean taken = false;
            for (Account a : accounts) if (candidate.equals(a.name)) taken = true;
            if (!taken) return candidate;
            n++;
        }
    }

    private void promptAddAccount(String platform) {
        String label = PLATFORM_LABELS[platformIndex(platform)];
        if ("custom".equals(platform)) {
            promptName("自定义站点网址", "https://", url -> {
                String clean = sanitizeCustomUrl(url);
                if (clean.isEmpty()) {
                    toast("网址格式不正确，请输入完整域名");
                    return;
                }
                if (clean.startsWith("http://")) {
                    toast("注意：http 站点可能被系统拦截，建议使用 https");
                }
                promptName("新朋友备注", uniqueDefaultName("自定义"), name -> {
                    Account a = new Account(UUID.randomUUID().toString(), name, platform, clean);
                    accounts.add(a);
                    saveAccounts();
                    showAccount(a.id);
                });
            });
        } else {
            promptName("添加 " + label + " 朋友", uniqueDefaultName(label), name -> {
                Account a = new Account(UUID.randomUUID().toString(), name, platform, "");
                accounts.add(a);
                saveAccounts();
                showAccount(a.id);
            });
        }
    }

    /** WebView profile name for an account; UUID ids pass through
     *  unchanged (existing profiles), anything else is hashed so a
     *  synced/imported id with '/' etc. cannot crash setProfile. */
    private static String profileName(Account a) {
        String id = a == null || a.id == null ? "" : a.id;
        if (id.matches("[A-Za-z0-9._-]{1,128}")) return "muse-acct-" + id;
        return "muse-acct-" + SessionSync.sha256Hex(id).substring(0, 32);
    }

    @SuppressLint("RequiresFeature")
    private CookieManager cookieManagerFor(Account a) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            return ProfileStore.getInstance()
                    .getOrCreateProfile(profileName(a)).getCookieManager();
        }
        return CookieManager.getInstance();
    }

    private void promptCookieImport(Account a) {
        EditText input = formInput("粘贴 Cookie 请求头", true);
        input.setMinLines(3);
        dialog()
                .setTitle("Cookie 登录 · " + a.name)
                .setMessage(("hark".equals(a.platform)
                        ? "Hark 推荐登录方式：① 在 Chrome 打开 app.hark.com 并登录；"
                                + "② 用 Cookie 导出扩展（或开发者工具→网络→任一请求→Cookie）"
                                + "复制完整 Cookie；③ 粘贴到下方导入。"
                                + "也可以改用邮箱密码登录。\n"
                        : "用于绕过 Google/Apple 内嵌登录拦截。")
                        + "Cookie 等同登录凭证，只从你自己的浏览器复制；它只写入该账号的隔离配置，不保存到账号文件、不导出。"
                        + (multiProfile ? "" : "\n本机不支持多配置隔离，Cookie 会进入共享配置。"))
                .setView(dialogForm(input))
                .setPositiveButton("导入并打开", (d, w) -> {
                    String header = input.getText().toString().trim();
                    CookieManager cm = cookieManagerFor(a);
                    cm.setAcceptCookie(true);
                    int count = importCookies(a, cm, header);
                    cm.flush();
                    input.setText("");
                    if (count == 0) {
                        toast("未解析到 Cookie，请粘贴完整的 Cookie 请求头");
                    } else {
                        toast("已导入 " + count + " 个 Cookie 到「" + a.name + "」");
                        WebView view = liveViews.get(a.id);
                        if (a.id.equals(activeId) && view != null) view.loadUrl(a.homeUrl());
                        else showAccount(a.id);
                    }
                })
                .setNegativeButton("取消", null)
                .show();
    }


    /** Cookie import, three formats: Cookie header, Netscape cookies.txt,
     *  JSON array. Only domains belonging to this platform are imported
     *  (Muse also accepts .meta.com so Meta account identity works). */
    private int importCookies(Account a, CookieManager cm, String text) {
        if (text == null) return 0;
        List<String> allowed = allowedCookieDomains(a);
        int count = 0;
        long nowSec = System.currentTimeMillis() / 1000L;
        try {
            if (text.trim().startsWith("[")) {
                JSONArray arr = new JSONArray(text.trim());
                for (int i = 0; i < arr.length()
                        && count < SessionSync.MAX_COOKIES; i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    String domain = o.optString("domain", a.cookieDomain())
                            .trim().toLowerCase(Locale.ROOT);
                    if (!SessionSync.domainAllowed(domain, allowed)) continue;
                    String name = SessionSync.sanitizeCookieField(
                            o.optString("name"));
                    String value = SessionSync.sanitizeCookieField(
                            o.optString("value"));
                    if (name.isEmpty() || value.isEmpty()
                            || name.length() > SessionSync.MAX_NAME
                            || value.length() > SessionSync.MAX_VALUE) {
                        continue;
                    }
                    long expires = o.optLong("expirationDate",
                            o.optLong("expires", 0));
                    if (SessionSync.isExpired(expires, nowSec)) continue;
                    String host = domain.startsWith(".")
                            ? domain.substring(1) : domain;
                    cm.setCookie("https://" + host + "/",
                            SessionSync.cookieSetString(name, value, domain,
                                    o.optString("path", "/"),
                                    SessionSync.clampExpires(expires, nowSec),
                                    o.optBoolean("secure", true),
                                    o.optBoolean("httpOnly", false),
                                    o.optString("sameSite", "")));
                    count++;
                }
                return count;
            }
        } catch (Exception ignored) { }
        boolean netscape = text.contains("\t");
        for (String rawLine : text.split("\n")) {
            if (count >= SessionSync.MAX_COOKIES) break;
            String line = rawLine.trim();
            if (line.isEmpty()) continue;
            boolean httpOnly = false;
            if (line.startsWith("#HttpOnly_")) {
                httpOnly = true;
                line = line.substring("#HttpOnly_".length());
            } else if (line.startsWith("#")) {
                continue;
            }
            if (netscape && line.contains("\t")) {
                String[] f = line.split("\t", -1);
                if (f.length < 7) continue;
                String domain = f[0].trim().toLowerCase(Locale.ROOT);
                if (!SessionSync.domainAllowed(domain, allowed)) continue;
                String name = SessionSync.sanitizeCookieField(f[5]);
                String value = SessionSync.sanitizeCookieField(f[6]);
                if (name.isEmpty() || value.isEmpty()) continue;
                long expires = 0;
                try { expires = Long.parseLong(f[4].trim()); }
                catch (Exception ignored) { }
                if (SessionSync.isExpired(expires, nowSec)) continue;
                String host = domain.startsWith(".")
                        ? domain.substring(1) : domain;
                cm.setCookie("https://" + host + "/",
                        SessionSync.cookieSetString(name, value, domain,
                                f[2].trim(),
                                SessionSync.clampExpires(expires, nowSec),
                                "TRUE".equalsIgnoreCase(f[3].trim()),
                                httpOnly, ""));
                count++;
            } else {
                String header = line.toLowerCase(Locale.ROOT)
                        .startsWith("cookie:")
                        ? line.substring(7).trim() : line;
                for (Map.Entry<String, String> pair
                        : SessionSync.parseCookiePairs(header).entrySet()) {
                    String domain = a.cookieDomain();
                    String name = SessionSync.sanitizeCookieField(pair.getKey());
                    String value = SessionSync.sanitizeCookieField(pair.getValue());
                    if (name.isEmpty() || value.isEmpty()) continue;
                    // Skip attribute-looking pairs pasted from Set-Cookie.
                    String ln = name.toLowerCase(Locale.ROOT);
                    if (ln.equals("path") || ln.equals("domain")
                            || ln.equals("expires") || ln.equals("max-age")
                            || ln.equals("samesite") || ln.equals("secure")
                            || ln.equals("httponly")) continue;
                    cm.setCookie(a.homeUrl(),
                            SessionSync.cookieSetString(name, value, domain,
                                    "/", SessionSync.clampExpires(0, nowSec),
                                    a.homeUrl().startsWith("https://"),
                                    false, ""));
                    count++;
                }
            }
        }
        return count;
    }

    /** Per-account login-state sync opt-in, with security warning. */
    private void toggleSyncLoginState(Account a) {
        if (a.syncLoginState) {
            a.syncLoginState = false;
            saveAccounts();
            touchSync();
            toast("已关闭「" + a.name + "」的登录状态同步（下次同步后其他设备也不再接收）");
            return;
        }
        dialog().setTitle("同步登录状态？")
                .setMessage("开启后，「" + a.name + "」的 Cookie 将随加密的 NAS "
                        + "同步文件传输到你的其他设备，免重新登录。\n\n"
                        + "Cookie 等同密码：同步文件用同步密码加密，但同步密码"
                        + "勿泄露、NAS 勿映射公网。部分平台会话绑定设备/IP，"
                        + "同步后仍可能要求验证。")
                .setPositiveButton("开启", (d, w) -> {
                    a.syncLoginState = true;
                    saveAccounts();
                    touchSync();
                    toast("已开启「" + a.name + "」登录状态同步，"
                            + "上传同步后其他设备自动接收");
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void showAccountDetail(Account a) {
        String sync = lastSyncResult.get(a.id);
        String msg = "平台：" + a.platformLabel() + "\n"
                + "备注名：" + a.name + "\n"
                + "同步名字：" + (a.syncedName == null ? "未同步" : a.syncedName) + "\n"
                + "头像：" + (!hasAvatar(a) ? "未同步（显示首字母占位）"
                        : "已同步（可信度 "
                                + ProfileIdentity.effectiveExistingConfidence(
                                        true, a.avatarConfidence)
                                + (a.avatarConfidence == 0 ? "，旧缓存待确认"
                                        : "，" + a.avatarSource) + "）") + "\n"
                + "隔离：" + (multiProfile ? "独立配置生效" : "本机共享登录状态") + "\n"
                + "登录/同步状态：" + LoginState.label(profileState(a)) + "\n"
                + "最近同步：" + (sync == null ? "尚未同步，打开对话登录后自动同步" : sync)
                + "\n标签：" + (a.tags.isEmpty() ? "无" : a.tags)
                + "\n备注：" + (a.note.isEmpty() ? "无" : a.note)
                + "\n打开次数：" + a.openCount
                + "\n桌面 UA：" + (a.desktopUa ? "开" : "关")
                + " · 缩放：" + a.zoomPercent + "%"
                + "\n提醒：" + (a.reminderAt > System.currentTimeMillis()
                        ? new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT)
                                .format(new Date(a.reminderAt)) : "无");
        msg += "\n额度：" + QuotaProbe.diagnosticsLine(a.quotaText,
                        a.quotaResetText, a.quotaReason, a.quotaSource,
                        a.quotaDetail,
                        a.quotaCheckedAt > 0
                                ? new SimpleDateFormat("MM-dd HH:mm",
                                        Locale.ROOT).format(
                                                new Date(a.quotaCheckedAt))
                                : "")
                + "\n自定义形象："
                + ((a.customName != null && !a.customName.isEmpty())
                        || (a.customAvatarFile != null
                                && !a.customAvatarFile.isEmpty())
                        ? "已设置（自动同步不覆盖）" : "未设置")
                + "\n未读回复：" + a.unread
                + "（仅已打开保活的账号能检测新回复）"
                + "\n登录状态同步：" + (a.syncLoginState
                        ? "开" + (sessionSyncGlobal() ? "" : "（本机总开关已关）")
                        : "关（长按账号可开启）")
                + (a.sessionLastSyncedAt > 0
                        ? " · 上次同步 " + new SimpleDateFormat(
                                "MM-dd HH:mm", Locale.ROOT)
                                .format(new Date(a.sessionLastSyncedAt))
                        : "");
        AlertDialog detail = dialog()
                .setTitle(displayName(a) + " · 账号详情")
                .setMessage(msg)
                .setPositiveButton("重新获取形象", (d, w) -> manualSyncProfile(a))
                .setNeutralButton("打开对话", (d, w) -> showAccount(a.id))
                .setNegativeButton("关闭", null)
                .create();
        detail.show();
        if ("custom".equals(a.platform)) {
            Button syncBtn = detail.getButton(AlertDialog.BUTTON_POSITIVE);
            syncBtn.setEnabled(false);
            syncBtn.setText("重新获取形象（不支持）");
        }
    }

    private void accountMenu(Account a) {
        boolean isCurrent = inWebView && a.id.equals(activeId);
        showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                new String[]{"打开对话", "备注（重命名）",
                        a.pinned ? "取消置顶" : "置顶",
                        "编辑标签", "账号备注", "定时提醒",
                        a.desktopUa ? "关闭桌面模式 UA" : "桌面模式 UA",
                        "自定义形象", "账号详情",
                        "同步登录状态：" + (a.syncLoginState ? "开" : "关"),
                        "导入 Cookie 登录", "清除登录状态", "删除好友"},
                new int[]{11, 12},
                isCurrent ? new int[]{0} : new int[0],
                new Runnable[]{
                        () -> showAccount(a.id),
                        () -> promptName("备注", a.name, name -> {
                            a.name = name;
                            saveAccounts();
                            refreshAll();
                        }),
                        () -> {
                            a.pinned = !a.pinned;
                            saveAccounts();
                            refreshAll();
                            toast(a.pinned ? "已置顶「" + a.name + "」"
                                    : "已取消置顶「" + a.name + "」");
                        },
                        () -> editTags(a),
                        () -> editNote(a),
                        () -> setReminder(a),
                        () -> toggleDesktopUa(a),
                        () -> customIdentityMenu(a),
                        () -> showAccountDetail(a),
                        () -> toggleSyncLoginState(a),
                        () -> promptCookieImport(a),
                        () -> dialog()
                                .setTitle("清除登录状态？")
                                .setMessage("将退出「" + a.name
                                        + "」并清除其 Cookie 与站点存储，账号本身保留。")
                                .setPositiveButton("清除", (d2, w2) ->
                                        clearAccountData(a, false))
                                .setNegativeButton("取消", null)
                                .show(),
                        () -> dialog()
                                .setTitle("删除好友？")
                                .setMessage("将删除「" + a.name + "」及其登录状态，此操作不可恢复。")
                                .setPositiveButton("删除", (d2, w2) -> deleteAccount(a))
                                .setNegativeButton("取消", null).show(),
                });
    }

    @SuppressLint("RequiresFeature")
    private void clearAccountData(Account a, boolean deleting) {
        clearAvatarCache(a);
        JSONObject meta = sessionMeta();
        meta.remove(a.id);
        saveSessionMeta(meta);
        a.sessionLastSyncedAt = 0;
        saveAccounts();
        WebView w = liveViews.remove(a.id);
        if (w != null) {
            if (stage != null) stage.removeView(w);
            w.stopLoading();
            w.destroy();
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try {
                ProfileStore store = ProfileStore.getInstance();
                Profile p = store.getProfile(profileName(a));
                if (p != null) {
                    p.getCookieManager().removeAllCookies(null);
                    p.getWebStorage().deleteAllData();
                    if (deleting) store.deleteProfile(profileName(a));
                }
            } catch (Exception ignored) { }
        } else {
            CookieManager.getInstance().removeAllCookies(null);
            android.webkit.WebStorage.getInstance().deleteAllData();
        }
        if (!deleting && inWebView && a.id.equals(activeId)) showAccount(a.id);
        else if (!deleting) refreshAll();
        toast("已清除「" + a.name + "」的登录状态");
    }

    private void deleteAccount(Account a) {
        boolean wasOpen = inWebView && a.id.equals(activeId);
        scheduleReminderQuiet(a, 0);
        cancelReplyNotification(a);
        if (a.customAvatarFile != null && !a.customAvatarFile.isEmpty()) {
            try {
                new File(new File(getFilesDir(), "avatars"),
                        new File(a.customAvatarFile).getName()).delete();
            } catch (Exception ignored) { }
            a.customAvatarFile = "";
        }
        closeAllPopups();
        clearAccountData(a, true);
        accounts.remove(a);
        if (accounts.isEmpty()) {
            accounts.add(new Account(UUID.randomUUID().toString(), "Muse 1"));
        }
        if (a.id.equals(activeId)) activeId = accounts.get(0).id;
        saveAccounts();
        shortcutSignature = "";
        updateDynamicShortcuts();
        if (wasOpen) exitWebView(); else refreshAll();
    }

    /** Cancel a reminder alarm without toast/UI side effects. */
    private void scheduleReminderQuiet(Account a, long atMs) {
        try {
            Intent intent = new Intent(this, ReminderReceiver.class);
            intent.putExtra("accountId", a.id);
            PendingIntent pi = PendingIntent.getBroadcast(this,
                    a.id.hashCode(), intent,
                    PendingIntent.FLAG_UPDATE_CURRENT
                            | PendingIntent.FLAG_IMMUTABLE);
            AlarmManager am = (AlarmManager)
                    getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(pi);
        } catch (Exception ignored) { }
        a.reminderAt = atMs;
    }


    private File notesFile() { return new File(getFilesDir(), "notes.md"); }

    /** 全局笔记本: local Markdown notes, exportable, insertable into chat. */
    private void openNotes() { openNotes(null); }

    private void openNotes(String draft) {
        EditText input = formInput("Markdown 笔记（保存在本机）…", true);
        input.setMinLines(10);
        String original = "";
        try {
            if (notesFile().exists()) {
                original = readAll(new FileInputStream(notesFile()),
                        2 * 1024 * 1024);
            }
        } catch (Exception ignored) { }
        input.setText(draft != null ? draft : original);
        final String loadedNotes = original;
        AlertDialog notesDialog = dialog().setTitle("全局笔记本")
                .setView(dialogForm(input))
                .setPositiveButton("保存", (d, w) -> {
                    try (FileOutputStream out = new FileOutputStream(notesFile())) {
                        out.write(input.getText().toString().getBytes(StandardCharsets.UTF_8));
                        touchSync();
                        toast("笔记已保存");
                    } catch (Exception e) { toast("保存失败：" + e.getMessage()); }
                })
                .setNeutralButton("复制全文", (d, w) -> {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("notes", input.getText()));
                    toast("已复制，可粘贴到任意账号对话");
                })
                .setNegativeButton("关闭", null)
                .create();
        Runnable confirmDiscard = () -> {
            if (!input.getText().toString().equals(loadedNotes)) {
                dialog().setTitle("放弃未保存的修改？")
                        .setMessage("笔记有未保存的修改，关闭将丢失。")
                        .setPositiveButton("放弃修改", null)
                        .setNeutralButton("继续编辑", (d2, w2) ->
                                openNotes(input.getText().toString()))
                        .show();
            }
        };
        notesDialog.setOnShowListener(d -> notesDialog
                .getButton(AlertDialog.BUTTON_NEGATIVE)
                .setOnClickListener(v -> {
                    notesDialog.dismiss();
                    confirmDiscard.run();
                }));
        notesDialog.setOnCancelListener(d -> confirmDiscard.run());
        notesDialog.show();
    }

    // One home per function: tools in 发现, settings in 我, per-account
    // actions in the account long-press menu, page actions in chat ＋.

    private void readAccountExtras(Account a, JSONObject o) {
        a.tags = o.optString("tags", "");
        a.note = o.optString("note", "");
        a.desktopUa = o.optBoolean("desktopUa", false);
        a.zoomPercent = Math.max(50, Math.min(250, o.optInt("zoomPercent", 100)));
        a.reminderAt = o.optLong("reminderAt", 0);
        a.openCount = o.optInt("openCount", 0);
        a.avatarConfidence = Math.max(0, Math.min(98, o.optInt("avatarConfidence", 0)));
        a.nameConfidence = Math.max(0, Math.min(98, o.optInt("nameConfidence", 0)));
        a.avatarSource = o.optString("avatarSource", "");
        a.nameSource = o.optString("nameSource", "");
        a.customName = o.optString("customName", "");
        a.identityFetched = o.optBoolean("identityFetched", false);
        a.quotaText = o.optString("quotaText", "");
        a.quotaResetText = o.optString("quotaResetText", "");
        a.quotaCheckedAt = o.optLong("quotaCheckedAt", 0);
        a.quotaReason = QuotaProbe.sanitizeReason(
                o.optString("quotaReason", QuotaProbe.NEVER));
        a.quotaSource = o.optString("quotaSource", "");
        a.quotaDetail = o.optString("quotaDetail", "");
        a.unread = Math.max(0, o.optInt("unread", 0));
        a.syncLoginState = o.optBoolean("syncLoginState", false);
        a.sessionLastSyncedAt = o.optLong("sessionLastSyncedAt", 0);
    }

    // ------------------------------------------------------ small helpers
    private JSONArray jsonArrayPref(String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private void saveJsonArrayPref(String key, JSONArray arr) {
        prefs.edit().putString(key, arr.toString()).apply();
        if ("templates18".equals(key) || "phrases18".equals(key)) touchSync();
    }

    private void copyText(String labelText, String text) {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText(labelText, text));
        toast("已复制到剪贴板");
    }

    private void shareText(String title, String text) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_SUBJECT, title);
            i.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(i, title));
        } catch (Exception e) {
            toast("没有可用的分享应用");
        }
    }

    private interface TextCallback { void onText(String text); }

    private void promptText(String title, String hint, String initial,
                            boolean multiline, TextCallback cb) {
        EditText input = formInput(hint, multiline);
        input.setText(initial == null ? "" : initial);
        dialog()
                .setTitle(title)
                .setView(dialogForm(input))
                .setPositiveButton("确定", (d, w) -> cb.onText(input.getText().toString()))
                .setNegativeButton("取消", null)
                .show();
    }

    private interface IndexCallback { void onIndex(int idx); }

    private void listDialog(String title, List<String> items, IndexCallback cb) {
        if (items == null || items.isEmpty() || !activityAlive()) return;
        dialog()
                .setTitle(title)
                .setItems(items.toArray(new String[0]), (d, which) -> cb.onIndex(which))
                .setNegativeButton("关闭", null)
                .show();
    }

    private String jsString(String value) {
        if (value == null || "null".equals(value)) return "";
        try {
            return new JSONObject("{\"v\":" + value + "}").optString("v", "");
        } catch (Exception e) {
            return "";
        }
    }

    /** Insert text into the active account composer (never auto-sends). */
    private boolean insertIntoActiveComposer(String text) {
        WebView w = liveViews.get(activeId);
        if (w == null || !inWebView) return false;
        String js = "(function(){var t=" + JSONObject.quote(text) + ";"
                + "var els=[].slice.call(document.querySelectorAll("
                + "'textarea,[contenteditable=true]')).filter(function(e){"
                + "var r=e.getBoundingClientRect();"
                + "var ph=((e.getAttribute('placeholder')||'')+' '"
                + "+(e.getAttribute('aria-label')||'')).toLowerCase();"
                + "return r.width>=120&&r.height>=20"
                + "&&!/search|搜索|password|密码|email|邮箱/.test(ph);});"
                + "els.sort(function(x,y){return y.getBoundingClientRect().width"
                + "-x.getBoundingClientRect().width;});"
                + "var el=els[0];"
                + "if(!el)return 'none';el.focus();"
                + "if(el.tagName==='TEXTAREA'){var s=Object.getOwnPropertyDescriptor("
                + "window.HTMLTextAreaElement.prototype,'value').set;"
                + "s.call(el,(el.value?el.value+'\\n':'')+t);"
                + "el.dispatchEvent(new Event('input',{bubbles:true}));}"
                + "else{document.execCommand('insertText',false,t);}"
                + "return 'ok';})()";
        w.evaluateJavascript(js, value -> {
            if (!"ok".equals(jsString(value))) {
                copyText("aipro", text);
                toast("未找到输入框，已复制，粘贴即可");
            } else {
                toast("已填入输入框，检查后发送");
            }
        });
        return true;
    }

    /** Deliver template/phrase/clip text: insert in chat, else copy. */
    private void deliverText(String text) {
        if (!insertIntoActiveComposer(text)) copyText("aipro", text);
    }

    private String sortModeLabel() {
        String[] labels = {"最近使用", "名称", "平台", "打开次数"};
        return labels[Math.max(0, Math.min(3, prefs.getInt("sortMode", 0)))];
    }

    // ------------------------------------------------ prompt templates
    private JSONArray templates() {
        JSONArray arr = jsonArrayPref("templates18");
        if (arr.length() == 0 && !prefs.getBoolean("templatesSeeded", false)) {
            String[][] seed = {
                    {"总结要点", "请用中文总结以下内容的核心要点（不超过 5 条）：\n{{内容}}"},
                    {"翻译润色", "请把下面这段话翻译成{{目标语言}}，并保持自然流畅：\n{{原文}}"},
                    {"代码审查", "请审查这段{{语言}}代码，指出 bug、性能与可读性问题并给出改法：\n{{代码}}"},
                    {"周报生成", "根据以下工作记录生成一份简洁周报（完成/进行中/下周计划）：\n{{记录}}"},
            };
            try {
                for (String[] t : seed) {
                    arr.put(new JSONObject().put("title", t[0]).put("body", t[1]));
                }
            } catch (Exception ignored) { }
            saveJsonArrayPref("templates18", arr);
            prefs.edit().putBoolean("templatesSeeded", true).apply();
        }
        return arr;
    }

    private void openTemplates() {
        JSONArray arr = templates();
        List<String> items = new ArrayList<>();
        items.add("新建模板");
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            items.add(o == null ? "模板" : o.optString("title")
                    + " — " + Features18.truncate(o.optString("body"), 36));
        }
        listDialog("Prompt 模板库（{{变量}} 使用时填写）", items, which -> {
            if (which == 0) {
                editTemplate(null, -1);
                return;
            }
            int idx = which - 1;
            JSONObject o = arr.optJSONObject(idx);
            if (o == null) return;
            showBottomSheet(o.optString("title"),
                    new String[]{"使用（填入对话）", "复制全文", "编辑", "删除"}, 3,
                    new Runnable[]{
                            () -> useTemplate(o),
                            () -> copyText("template", o.optString("body")),
                            () -> editTemplate(o, idx),
                            () -> {
                                JSONArray out = new JSONArray();
                                for (int i = 0; i < arr.length(); i++) {
                                    if (i != idx) out.put(arr.optJSONObject(i));
                                }
                                saveJsonArrayPref("templates18", out);
                                openTemplates();
                            },
                    });
        });
    }

    private void editTemplate(JSONObject existing, int idx) {
        promptText(existing == null ? "新建模板" : "编辑模板", "模板名称",
                existing == null ? "" : existing.optString("title"), false, title -> {
                    if (title.trim().isEmpty()) { toast("名称不能为空"); return; }
                    promptText(title.trim(), "模板内容，用 {{变量}} 占位",
                            existing == null ? "" : existing.optString("body"), true, body -> {
                                if (body.trim().isEmpty()) { toast("内容不能为空"); return; }
                                JSONArray arr = templates();
                                try {
                                    JSONObject o = new JSONObject()
                                            .put("title", title.trim()).put("body", body);
                                    if (idx >= 0) arr.put(idx, o); else arr.put(o);
                                } catch (Exception ignored) { }
                                saveJsonArrayPref("templates18", arr);
                                toast("模板已保存");
                                openTemplates();
                            });
                });
    }

    private void useTemplate(JSONObject o) {
        String body = o.optString("body");
        List<String> vars = Features18.templateVars(body);
        if (vars.isEmpty()) {
            deliverText(body);
            return;
        }
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(8), dp(24), dp(16));
        List<EditText> inputs = new ArrayList<>();
        for (String var : vars) {
            EditText input = formInput("填写「" + var + "」", true);
            input.setMinLines(2);
            col.addView(labeledField(var, input));
            inputs.add(input);
        }
        ScrollView scroll = new ScrollView(this);
        scroll.addView(col);
        dialog()
                .setTitle(o.optString("title"))
                .setView(scroll)
                .setPositiveButton("填入对话", (d, w) -> {
                    Map<String, String> values = new HashMap<>();
                    for (int i = 0; i < vars.size(); i++) {
                        values.put(vars.get(i), inputs.get(i).getText().toString());
                    }
                    deliverText(Features18.fillTemplate(body, values));
                })
                .setNeutralButton("复制", (d, w) -> {
                    Map<String, String> values = new HashMap<>();
                    for (int i = 0; i < vars.size(); i++) {
                        values.put(vars.get(i), inputs.get(i).getText().toString());
                    }
                    copyText("template", Features18.fillTemplate(body, values));
                })
                .setNegativeButton("取消", null)
                .show();
    }

    // ---------------------------------------------------- quick phrases
    private JSONArray phrases() {
        JSONArray arr = jsonArrayPref("phrases18");
        if (arr.length() == 0 && !prefs.getBoolean("phrasesSeeded", false)) {
            for (String p : new String[]{"请继续", "请用中文回答", "请举例说明",
                    "请简短一点", "请一步步分析", "谢谢！"}) arr.put(p);
            saveJsonArrayPref("phrases18", arr);
            prefs.edit().putBoolean("phrasesSeeded", true).apply();
        }
        return arr;
    }

    private void openPhrases() {
        JSONArray arr = phrases();
        List<String> items = new ArrayList<>();
        items.add("新建短语");
        for (int i = 0; i < arr.length(); i++) items.add(arr.optString(i));
        listDialog("快捷短语（点选填入当前对话）", items, which -> {
            if (which == 0) {
                promptText("新建短语", "短语内容", "", false, text -> {
                    if (text.trim().isEmpty()) { toast("短语不能为空"); return; }
                    JSONArray next = phrases();
                    next.put(text.trim());
                    saveJsonArrayPref("phrases18", next);
                    openPhrases();
                });
                return;
            }
            int idx = which - 1;
            String text = arr.optString(idx);
            showBottomSheet(text,
                    new String[]{"填入当前对话", "复制", "编辑", "删除"}, 3,
                    new Runnable[]{
                            () -> deliverText(text),
                            () -> copyText("phrase", text),
                            () -> promptText("编辑短语", "短语内容", text, false, next -> {
                                if (next.trim().isEmpty()) { toast("短语不能为空"); return; }
                                JSONArray all = phrases();
                                try { all.put(idx, next.trim()); } catch (Exception ignored) { }
                                saveJsonArrayPref("phrases18", all);
                                openPhrases();
                            }),
                            () -> {
                                JSONArray out = new JSONArray();
                                for (int i = 0; i < arr.length(); i++) {
                                    if (i != idx) out.put(arr.optString(i));
                                }
                                saveJsonArrayPref("phrases18", out);
                                openPhrases();
                            },
                    });
        });
    }

    // ----------------------------------------------------- global search
    private void globalSearch() {
        promptText("全局搜索", "账号 / 标签 / 备注 / 模板 / 短语 / 笔记", "", false, q -> {
            if (q.trim().isEmpty()) { toast("请输入搜索关键词"); return; }
            List<String> items = new ArrayList<>();
            List<Runnable> actions = new ArrayList<>();
            List<Account> matched = new ArrayList<>();
            for (Account a : accounts) {
                if (Features18.searchScore(q, displayName(a), a.name, a.platformLabel(),
                        hostOf(a), a.tags, a.note) > 0) matched.add(a);
            }
            Collections.sort(matched, (x, y) -> Integer.compare(
                    Features18.searchScore(q, displayName(y), y.tags, y.note),
                    Features18.searchScore(q, displayName(x), x.tags, x.note)));
            for (Account a : matched) {
                items.add("[账号] " + displayName(a) + " · " + a.platformLabel()
                        + (a.tags.isEmpty() ? "" : " · " + a.tags));
                actions.add(() -> showAccount(a.id));
            }
            JSONArray tpl = templates();
            for (int i = 0; i < tpl.length(); i++) {
                JSONObject o = tpl.optJSONObject(i);
                if (o != null && Features18.searchScore(q, o.optString("title"),
                        o.optString("body")) > 0) {
                    items.add("[模板] " + o.optString("title"));
                    actions.add(() -> useTemplate(o));
                }
            }
            JSONArray ph = phrases();
            for (int i = 0; i < ph.length(); i++) {
                String text = ph.optString(i);
                if (Features18.searchScore(q, text) > 0) {
                    items.add("[短语] " + Features18.truncate(text, 40));
                    actions.add(() -> deliverText(text));
                }
            }
            new Thread(() -> {
                boolean inNotes = false;
                try {
                    if (notesFile().exists()) {
                        inNotes = readAll(new FileInputStream(notesFile()))
                                .toLowerCase(Locale.ROOT)
                                .contains(q.trim().toLowerCase(Locale.ROOT));
                    }
                } catch (Exception ignored) { }
                boolean found = inNotes;
                uiHandler.post(() -> {
                    if (!activityAlive()) return;
                    if (found) {
                        items.add("[笔记本] 全局笔记本中有匹配");
                        actions.add(this::openNotes);
                    }
                    if (items.isEmpty()) {
                        toast("没有找到「" + q.trim() + "」");
                        return;
                    }
                    listDialog("搜索「" + q.trim() + "」（" + items.size() + "）",
                            items, idx -> actions.get(idx).run());
                });
            }).start();
        });
    }

    // ------------------------------------------- tags / batch / per-account
    private void chooseTagFilter() {
        Set<String> all = new java.util.TreeSet<>();
        for (Account a : accounts) all.addAll(Features18.parseTags(a.tags));
        if (all.isEmpty()) {
            emptyDialog("标签分组筛选",
                    "还没有标签。在通讯录长按账号，选「编辑标签」添加后，"
                            + "可按标签筛选好友列表。",
                    "去通讯录", () -> showTab(1));
            return;
        }
        List<String> items = new ArrayList<>();
        items.add("全部标签");
        items.addAll(all);
        listDialog("标签分组筛选", items, which -> {
            tagFilter = which == 0 ? "" : items.get(which);
            refreshAll();
            toast(tagFilter.isEmpty() ? "已显示全部账号" : "只看标签「" + tagFilter + "」");
            showTab(0);
        });
    }

    private void batchManage() {
        if (accounts.isEmpty()) { toast("暂无账号"); return; }
        String[] names = new String[accounts.size()];
        boolean[] checked = new boolean[accounts.size()];
        for (int i = 0; i < accounts.size(); i++) {
            Account a = accounts.get(i);
            names[i] = displayName(a) + " · " + a.platformLabel();
        }
        dialog()
                .setTitle("批量管理（多选账号）")
                .setMultiChoiceItems(names, checked, (d, which, isChecked) ->
                        checked[which] = isChecked)
                .setPositiveButton("下一步", (d, w) -> {
                    List<Account> selected = new ArrayList<>();
                    for (int i = 0; i < accounts.size(); i++) {
                        if (checked[i]) selected.add(accounts.get(i));
                    }
                    if (selected.isEmpty()) { toast("请先勾选账号"); return; }
                    showBottomSheet("已选 " + selected.size() + " 个账号",
                            new String[]{"批量置顶", "取消置顶", "批量加标签",
                                    "删除所选"}, 3,
                            new Runnable[]{
                                    () -> {
                                        for (Account a : selected) a.pinned = true;
                                        saveAccounts(); refreshAll();
                                        toast("已置顶 " + selected.size() + " 个账号");
                                    },
                                    () -> {
                                        for (Account a : selected) a.pinned = false;
                                        saveAccounts(); refreshAll();
                                        toast("已取消置顶");
                                    },
                                    () -> promptText("批量加标签", "标签（逗号分隔）", "", false,
                                            text -> {
                                                List<String> add = Features18.parseTags(text);
                                                if (add.isEmpty()) {
                                                    toast("标签不能为空");
                                                    return;
                                                }
                                                for (Account a : selected) {
                                                    Set<String> merged = new java.util.LinkedHashSet<>(
                                                            Features18.parseTags(a.tags));
                                                    merged.addAll(add);
                                                    a.tags = Features18.joinTags(
                                                            new ArrayList<>(merged));
                                                }
                                                saveAccounts(); refreshAll();
                                                toast("标签已添加");
                                            }),
                                    () -> dialog()
                                            .setTitle("删除所选 " + selected.size() + " 个账号？")
                                            .setMessage("将删除这些账号及其登录状态，不可恢复。")
                                            .setPositiveButton("删除", (d2, w2) -> {
                                                for (Account a : new ArrayList<>(selected)) {
                                                    deleteAccount(a);
                                                }
                                                refreshAll();
                                            })
                                            .setNegativeButton("取消", null).show(),
                            });
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void editTags(Account a) {
        promptText("编辑标签 · " + displayName(a), "逗号分隔，如：工作,重要", a.tags, false,
                text -> {
                    a.tags = Features18.joinTags(Features18.parseTags(text));
                    saveAccounts(); refreshAll();
                    toast(a.tags.isEmpty() ? "标签已清空" : "标签：" + a.tags);
                });
    }

    private void editNote(Account a) {
        promptText("账号备注 · " + displayName(a), "这个账号的用途/注意事项（可搜索）",
                a.note, true, text -> {
                    a.note = text.trim();
                    saveAccounts(); refreshAll();
                    toast("备注已保存");
                });
    }

    private void toggleDesktopUa(Account a) {
        a.desktopUa = !a.desktopUa;
        saveAccounts();
        WebView w = liveViews.get(a.id);
        if (w != null) {
            applyUserAgent(w, a);
            w.reload();
        }
        toast(a.desktopUa ? "已开启桌面模式 UA（页面已刷新）" : "已恢复移动 UA");
    }

    // --------------------------------------------------------- reminders
    private void setReminder(Account a) {
        boolean hasReminder = a.reminderAt > System.currentTimeMillis();
        showBottomSheet("定时提醒 · " + displayName(a)
                        + (hasReminder ? "（当前 "
                                + new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT)
                                        .format(new Date(a.reminderAt)) + "）" : ""),
                new String[]{"1 小时后", "今晚 20:00", "明早 9:00",
                        "自定义分钟", "取消提醒"},
                new int[0], hasReminder ? new int[0] : new int[]{4},
                new Runnable[]{
                        () -> scheduleReminder(a, System.currentTimeMillis() + 3_600_000L),
                        () -> scheduleReminder(a, Features18.nextAtTime(
                                System.currentTimeMillis(), 20, 0)),
                        () -> scheduleReminder(a, Features18.nextAtTime(
                                System.currentTimeMillis(), 9, 0)),
                        () -> promptText("自定义提醒", "多少分钟后提醒", "30", false, text -> {
                            try {
                                long minutes = Long.parseLong(text.trim());
                                if (minutes <= 0 || minutes > 60 * 24 * 30) {
                                    toast("请输入 1 分钟到 30 天之间的分钟数");
                                    return;
                                }
                                scheduleReminder(a,
                                        System.currentTimeMillis() + minutes * 60_000L);
                            } catch (Exception e) {
                                toast("请输入数字分钟");
                            }
                        }),
                        () -> scheduleReminder(a, 0),
                });
    }

    private void scheduleReminder(Account a, long atMs) {
        Intent intent = new Intent(this, ReminderReceiver.class);
        intent.putExtra("accountId", a.id);
        intent.putExtra("accountName", displayName(a));
        PendingIntent pi = PendingIntent.getBroadcast(this, a.id.hashCode(), intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        a.reminderAt = atMs;
        saveAccounts();
        refreshAll();
        if (atMs <= 0) {
            if (am != null) am.cancel(pi);
            toast("已取消提醒");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 88);
        }
        if (am != null) {
            // Inexact on purpose: no exact-alarm permission needed.
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
        }
        String when = new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT).format(new Date(atMs));
        toast("已设提醒：" + when);
    }

    // ------------------------------------------- deep link + shortcuts
    private void handleDeepLink(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        String uri = intent.getData().toString();
        String accountId = Features18.deepLinkAccountId(uri);
        if (accountId != null) {
            Account a = findAccount(accountId);
            if (a != null) {
                showAccount(a.id);
            } else {
                toast("深链账号不存在（可能已删除）");
            }
            return;
        }
        int tab = Features18.deepLinkTab(uri);
        if (tab >= 0) showTab(tab);
    }

    private void updateDynamicShortcuts() {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            List<Account> sorted = new ArrayList<>(accounts);
            Collections.sort(sorted, (x, y) -> Features18.compareAccounts(0,
                    x.pinned, x.lastUsed, displayName(x), x.platformLabel(), x.openCount,
                    y.pinned, y.lastUsed, displayName(y), y.platformLabel(), y.openCount));
            List<Account> top = sorted.subList(0, Math.min(4, sorted.size()));
            StringBuilder sig = new StringBuilder();
            for (Account a : top) sig.append(a.id).append(displayName(a)).append(';');
            if (sig.toString().equals(shortcutSignature)) return;
            shortcutSignature = sig.toString();
            ShortcutManager sm = getSystemService(ShortcutManager.class);
            if (sm == null) return;
            List<ShortcutInfo> shortcuts = new ArrayList<>();
            for (Account a : top) {
                Intent i = new Intent(Intent.ACTION_VIEW,
                        Uri.parse("aipro://account/" + Uri.encode(a.id)));
                i.setPackage(getPackageName());
                shortcuts.add(new ShortcutInfo.Builder(this, "acct-" + a.id)
                        .setShortLabel(Features18.truncate(displayName(a), 12))
                        .setLongLabel(displayName(a) + " · " + a.platformLabel())
                        .setIcon(Icon.createWithResource(this, R.mipmap.ic_launcher))
                        .setIntent(i)
                        .build());
            }
            sm.setDynamicShortcuts(shortcuts);
        } catch (Exception ignored) { }
    }

    // ---------------------------------------------------- chat page tools
    private void adjustZoom(int dir) {
        Account a = findAccount(activeId);
        if (a == null) return;
        a.zoomPercent = Features18.zoomStep(a.zoomPercent, dir);
        saveAccounts();
        WebView w = liveViews.get(a.id);
        if (w != null) w.getSettings().setTextZoom(a.zoomPercent);
        toast("页面缩放 " + a.zoomPercent + "%（已保存）");
    }

    private void findInPage() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        EditText input = formInput("在当前页面查找…", false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(8), dp(24), dp(16));
        col.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView status = label("输入关键词后点「查找」", 13, SECONDARY, false);
        status.setPadding(0, dp(8), 0, dp(8));
        col.addView(status);
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        String[] labels = {"查找", "下一个", "上一个", "清除高亮"};
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            Button b = chipButton(labels[i]);
            LinearLayout.LayoutParams blp2 =
                    new LinearLayout.LayoutParams(0, dp(48), 1f);
            if (i > 0) blp2.setMargins(dp(8), 0, 0, 0);
            b.setLayoutParams(blp2);
            b.setOnClickListener(v -> {
                if (idx == 0) {
                    String q = input.getText().toString().trim();
                    if (q.isEmpty()) { status.setText("请输入要查找的文字"); return; }
                    w.setFindListener((activeMatchOrdinal, numberOfMatches, isDoneCounting) -> {
                        if (isDoneCounting) {
                            status.setText(numberOfMatches == 0
                                    ? "未找到「" + q + "」"
                                    : "共 " + numberOfMatches + " 处，当前第 "
                                            + (activeMatchOrdinal + 1) + " 处");
                        }
                    });
                    w.findAllAsync(q);
                } else if (idx == 1 || idx == 2) {
                    if (input.getText().toString().trim().isEmpty()) {
                        status.setText("先输入关键词并点「查找」");
                        return;
                    }
                    w.findNext(idx == 1);
                } else {
                    w.clearMatches();
                    status.setText("已清除高亮");
                }
            });
            row.addView(b);
        }
        col.addView(row);
        AlertDialog findDialog = dialog()
                .setTitle("页内查找")
                .setView(col)
                .setNegativeButton("关闭", null)
                .create();
        findDialog.setOnDismissListener(d -> {
            try { w.clearMatches(); } catch (Exception ignored) { }
        });
        findDialog.show();
    }

    private void exportConversation() {
        WebView w = liveViews.get(activeId);
        Account a = findAccount(activeId);
        if (w == null || a == null) { toast("请先打开一个账号对话"); return; }
        String js = "(function(){return document.title+'\\n'+location.href+'\\n\\n'"
                + "+(document.body?document.body.innerText.slice(0,30000):'');})()";
        w.evaluateJavascript(js, value -> {
            String text = jsString(value);
            if (text.trim().isEmpty()) { toast("本页暂无可导出文本"); return; }
            String header = "AI Pro 对话导出 · " + displayName(a) + "（"
                    + a.platformLabel() + "）\n"
                    + new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT)
                            .format(new Date()) + "\n\n";
            String full = header + text;
            dialog()
                    .setTitle("导出对话文本")
                    .setMessage(Features18.truncate(full, 600))
                    .setPositiveButton("分享", (d, which) -> shareText("对话导出", full))
                    .setNeutralButton("复制全文", (d, which) -> copyText("export", full))
                    .setNegativeButton("关闭", null)
                    .show();
        });
    }

    private void screenshotChat() {
        WebView w = liveViews.get(activeId);
        Account a = findAccount(activeId);
        if (w == null || a == null || w.getWidth() == 0 || w.getHeight() == 0) {
            toast("请先打开一个账号对话");
            return;
        }
        Bitmap bmp = Bitmap.createBitmap(w.getWidth(), w.getHeight(),
                Bitmap.Config.ARGB_8888);
        android.graphics.Canvas canvas = new android.graphics.Canvas(bmp);
        w.draw(canvas);
        String name = "aipro-" + System.currentTimeMillis() + ".png";
        new Thread(() -> {
            String savedTo = null;
            File cacheFile = null;
            try {
                File dir = new File(getCacheDir(), "screenshots");
                if (!dir.exists()) dir.mkdirs();
                cacheFile = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(cacheFile)) {
                    bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
                }
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues values = new android.content.ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/AIPro");
                    Uri uri = getContentResolver().insert(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                            if (out != null) {
                                bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
                                savedTo = "相册 Pictures/AIPro/" + name;
                            }
                        }
                    }
                }
            } catch (Exception ignored) { }
            String finalSavedTo = savedTo;
            File finalCache = cacheFile;
            bmp.recycle();
            uiHandler.post(() -> {
                if (!activityAlive()) return;
                if (finalCache == null || !finalCache.isFile()) {
                    toast("截图保存失败");
                    return;
                }
                dialog()
                        .setTitle("截图已保存")
                        .setMessage(finalSavedTo == null
                                ? "已保存在应用缓存，可分享保存到相册/文件。"
                                : "已保存到" + finalSavedTo)
                        .setPositiveButton("分享图片", (d, which) -> {
                            try {
                                Intent i = new Intent(Intent.ACTION_SEND);
                                i.setType("image/png");
                                i.putExtra(Intent.EXTRA_STREAM, Uri.parse(
                                        "content://cc.musedesk.android.fileprovider/screenshots/"
                                                + name));
                                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(Intent.createChooser(i, "分享截图"));
                            } catch (Exception e) {
                                toast("没有可用的分享应用");
                            }
                        })
                        .setNegativeButton("知道了", null)
                        .show();
            });
        }).start();
    }

    // ---------------------------------------------- backup reminder etc.
    private String backupAgeLabel() {
        long last = prefLong("lastBackupAt", 0);
        if (last <= 0) return "从未备份";
        long days = Features18.daysBetween(last, System.currentTimeMillis());
        return days == 0 ? "今天已备份" : days + " 天前备份";
    }

    private void maybeRemindBackup() {
        if (!prefBool("backupRemindEnabled", true)) return;
        long last = prefLong("lastBackupAt", 0);
        if (last <= 0) return;
        long days = Features18.daysBetween(last, System.currentTimeMillis());
        if (days < 7) return;
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        if (today.equals(prefString("backupRemindDay", ""))) return;
        prefs.edit().putString("backupRemindDay", today).apply();
        toast("已 " + days + " 天未备份，可在「发现 → NAS 同步与备份」里备份");
    }

    private void maybeShowOnboarding() {
        if (!prefBool("onboarded18", false)) {
            prefs.edit().putBoolean("onboarded18", true).apply();
            uiHandler.postDelayed(() -> showOnboarding(false), 600);
        }
    }

    private void showOnboarding(boolean replay) {
        dialog()
                .setTitle("欢迎使用 AI Pro " + APP_VERSION)
                .setMessage("1. 消息：每位 AI 账号像好友一样排列，点开即聊；长按可置顶/标签/备注/提醒。\n\n"
                        + "2. 通讯录：按平台分组，支持标签筛选与批量管理。\n\n"
                        + "3. 发现：模板与短语、笔记本、群聊、全局搜索、NAS 同步与备份。\n\n"
                        + "4. 我：账号总览 + 设置（深色/字体/排序/保活/缓存）。\n\n"
                        + "5. 聊天页「＋」：上传图片/文件、模板、截图、导出对话、页内查找。\n\n"
                        + "每个账号独立隔离登录状态；名称头像在首次登录后自动获取一次，"
                        + "可自定义覆盖；已打开账号有新回复会以未读角标和通知提醒；后台保活等级（关/标准/强，默认标准）在「我」里设置，标准/强会显示一条低调常驻通知。")
                .setPositiveButton(replay ? "知道了" : "开始使用", null)
                .show();
    }

    // ------------------------------------------------------------ storage

    private Account findAccount(String id) {
        for (Account a : accounts) if (a.id.equals(id)) return a;
        return null;
    }

    private void loadAccounts() {
        try {
            File f = new File(getFilesDir(), "accounts.json");
            if (!f.exists()) return;
            JSONObject root;
            try {
                root = new JSONObject(readAll(new FileInputStream(f)));
            } catch (Exception corrupt) {
                File bak = new File(getFilesDir(), "accounts.json.bak");
                if (!bak.exists()) throw corrupt;
                root = new JSONObject(readAll(new FileInputStream(bak)));
            }
            activeId = root.optString("activeId", null);
            JSONArray arr = root.optJSONArray("accounts");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    String id = o.optString("id", "").trim();
                    if (id.isEmpty() || id.length() > 128
                            || findAccount(id) != null) continue;
                    String platform = o.optString("platform", "muse");
                    if (!isKnownPlatform(platform)) platform = "muse";
                    String name = o.optString("name", "Muse").trim();
                    if (name.isEmpty()) name = "Muse";
                    Account a = new Account(id, name, platform,
                            "custom".equals(platform)
                                    ? sanitizeCustomUrl(o.optString("url", ""))
                                    : o.optString("url", ""));
                    a.pinned = o.optBoolean("pinned", false);
                    a.lastUsed = Math.max(0, o.optLong("lastUsed", 0));
                    a.syncedName = emptyToNull(o.optString("syncedName", null));
                    a.avatarFile = emptyToNull(o.optString("avatarFile", null));
                    if (a.avatarFile != null) {
                        a.avatarFile = new File(a.avatarFile).getName();
                    }
                    a.customAvatarFile = o.optString("customAvatarFile", "");
                    if (!a.customAvatarFile.isEmpty()) {
                        a.customAvatarFile =
                                new File(a.customAvatarFile).getName();
                    }
                    readAccountExtras(a, o);
                    if (a.tags == null) a.tags = "";
                    if (a.note == null) a.note = "";
                    if (a.customName == null) a.customName = "";
                    // Legacy accounts already have an identity: fetched once.
                    if (!a.identityFetched
                            && (hasAvatar(a) || hasSyncedName(a))) {
                        a.identityFetched = true;
                    }
                    accounts.add(a);
                }
            }
        } catch (Exception ignored) { }
    }

    private void saveAccounts() {
        try {
            JSONObject root = new JSONObject();
            root.put("activeId", activeId);
            JSONArray arr = new JSONArray();
            for (Account a : accounts) {
                arr.put(new JSONObject().put("id", a.id).put("name", a.name)
                        .put("platform", a.platform).put("url", a.url)
                        .put("pinned", a.pinned).put("lastUsed", a.lastUsed)
                        .put("syncedName", a.syncedName == null ? "" : a.syncedName)
                        .put("avatarFile", a.avatarFile == null ? "" : a.avatarFile)
                        .put("avatarConfidence", a.avatarConfidence)
                        .put("nameConfidence", a.nameConfidence)
                        .put("avatarSource", a.avatarSource == null ? "" : a.avatarSource)
                        .put("nameSource", a.nameSource == null ? "" : a.nameSource)
                        .put("tags", a.tags).put("note", a.note)
                        .put("desktopUa", a.desktopUa)
                        .put("zoomPercent", a.zoomPercent)
                        .put("reminderAt", a.reminderAt)
                        .put("openCount", a.openCount)
                        .put("customName", a.customName == null ? "" : a.customName)
                        .put("customAvatarFile",
                                a.customAvatarFile == null ? "" : a.customAvatarFile)
                        .put("identityFetched", a.identityFetched)
                        .put("quotaText", a.quotaText == null ? "" : a.quotaText)
                        .put("quotaResetText",
                                a.quotaResetText == null ? "" : a.quotaResetText)
                        .put("quotaCheckedAt", a.quotaCheckedAt)
                        .put("quotaReason",
                                a.quotaReason == null ? "" : a.quotaReason)
                        .put("quotaSource",
                                a.quotaSource == null ? "" : a.quotaSource)
                        .put("quotaDetail",
                                a.quotaDetail == null ? "" : a.quotaDetail)
                        .put("unread", a.unread)
                        .put("syncLoginState", a.syncLoginState)
                        .put("sessionLastSyncedAt", a.sessionLastSyncedAt));
            }
            root.put("accounts", arr);
            // Serialize on the UI thread (small), write off it: the old
            // version did file write + .bak copy synchronously on
            // every saveAccounts() — twice per account open, plus
            // unread/quota/profile callbacks. Bursts coalesce into
            // one background write; flushSaveAccounts() forces it
            // before pause/backup-export.
            pendingAccountsJson = root.toString();
            accountsSaveGen++;
            if (!accountsSaveQueued) {
                accountsSaveQueued = true;
                uiHandler.postDelayed(this::writeAccountsAsync, 300);
            }
            touchSync();
        } catch (Exception ignored) { }
    }

    private String pendingAccountsJson;
    private int accountsSaveGen;
    private boolean accountsSaveQueued;

    private void writeAccountsAsync() {
        accountsSaveQueued = false;
        final String json = pendingAccountsJson;
        final int gen = accountsSaveGen;
        if (json == null) return;
        new Thread(() -> {
            synchronized (MainActivity.this) {
                if (gen != accountsSaveGen) return; // superseded/flushed
                writeAccountsFile(json);
                if (gen == accountsSaveGen) pendingAccountsJson = null;
            }
        }).start();
    }

    private void writeAccountsFile(String json) {
        try {
            File tmp = new File(getFilesDir(), "accounts.json.tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
            }
            File dest = new File(getFilesDir(), "accounts.json");
            if (dest.exists()) {
                try {
                    java.nio.file.Files.copy(dest.toPath(),
                            new File(getFilesDir(), "accounts.json.bak").toPath(),
                            java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                } catch (Exception ignored) { }
            }
            if (!tmp.renameTo(dest)) {
                try (FileOutputStream out = new FileOutputStream(dest)) {
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                }
                tmp.delete();
            }
        } catch (Exception ignored) { }
    }

    /** Force any debounced accounts write to disk (pause / backup). */
    private void flushSaveAccounts() {
        String json = pendingAccountsJson;
        if (json == null) return;
        accountsSaveGen++; // invalidate in-flight background write
        pendingAccountsJson = null;
        synchronized (this) { writeAccountsFile(json); }
    }

    private static String readAll(InputStream in) throws Exception {
        return readAll(in, 32 * 1024 * 1024);
    }

    /** Bounded read: NAS/backup/notebook payloads must not OOM the app. */
    private static String readAll(InputStream in, int maxChars)
            throws Exception {
        if (in == null) throw new java.io.IOException("无数据");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(
                new InputStreamReader(in, StandardCharsets.UTF_8))) {
            char[] buf = new char[8192];
            int n;
            while ((n = r.read(buf)) > 0) {
                sb.append(buf, 0, n);
                if (sb.length() > maxChars) {
                    throw new java.io.IOException("文件过大");
                }
            }
        }
        return sb.toString();
    }

    private boolean activityAlive() {
        return !isFinishing() && !isDestroyed();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }


    // ------------------------------------------- background keepalive
    // 关： no service, timers paused in background (most battery-friendly,
    //     no background reply detection).
    // 标准 (default): foreground service + low-importance notification;
    //     process/WebViews stay alive, CPU may still sleep in Doze.
    // 强： + partial wake lock + frequent timer re-assert; most reliable,
    //     most battery. Only already-open (live) accounts are kept.

    private int keepAliveLevel() {
        return KeepAliveService.level(this);
    }

    private String keepAliveLevelLabel() {
        int level = keepAliveLevel();
        return level == KeepAliveService.LEVEL_OFF ? "关"
                : level == KeepAliveService.LEVEL_STRONG ? "强" : "标准";
    }

    /** Start/update/stop the FGS to match level + live WebViews. */
    private void applyKeepAlive() {
        if (prefs == null) return;
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF
                || liveViews.isEmpty()) {
            KeepAliveService.stop(this);
            return;
        }
        KeepAliveService.apply(this, liveViews.size());
    }

    /** Service heartbeat (main thread): keep hidden views' JS running. */
    private void keepAliveHeartbeat() {
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF) return;
        for (WebView w : liveViews.values()) {
            try {
                w.onResume();
                w.resumeTimers();
                // Re-inject is idempotent (__mhReplyWatching guard) and
                // revives the observer after SPA body replacement.
                w.evaluateJavascript(REPLY_WATCH_SCRIPT, null);
            } catch (Exception ignored) { }
        }
    }

    private boolean batteryExempt() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager)
                    getSystemService(Context.POWER_SERVICE);
            return pm != null
                    && pm.isIgnoringBatteryOptimizations(getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    private boolean notificationGranted() {
        return Build.VERSION.SDK_INT < 33
                || checkSelfPermission(
                        "android.permission.POST_NOTIFICATIONS")
                        == PackageManager.PERMISSION_GRANTED;
    }

    private void chooseKeepAliveLevel() {
        String state = keepAliveLevel() == KeepAliveService.LEVEL_OFF
                ? "当前：关"
                : KeepAliveService.running
                        ? "当前：" + keepAliveLevelLabel() + "，保活服务运行中"
                        : liveViews.isEmpty()
                                ? "当前：" + keepAliveLevelLabel()
                                        + "，打开任一账号后自动启动"
                                : "当前：" + keepAliveLevelLabel()
                                        + "，服务未运行"
                                        + (KeepAliveService.lastStartError.isEmpty()
                                                ? "" : "（系统拒绝启动："
                                                        + KeepAliveService.lastStartError
                                                        + "，回到前台会自动重试）");
        dialog()
                .setTitle("后台保活等级")
                .setMessage(state + "\n\n"
                        + "关：最省电。切到后台后暂停页面，后台不检测新回复，"
                        + "系统也更容易回收进程。\n\n"
                        + "标准（推荐）：前台服务 + 一条低调常驻通知，"
                        + "已打开账号保持存活并检测新回复；手机深度休眠（Doze）"
                        + "时检测可能延迟到亮屏。耗电较低。\n\n"
                        + "强：再加唤醒锁并更频繁唤醒页面，后台检测最可靠；"
                        + "明显更耗电，建议插电或确实需要即时提醒时使用。\n\n"
                        + "只保活已打开的账号（受「后台保活上限」约束）；"
                        + "从最近任务划掉或强行停止后，任何等级都无法保活，"
                        + "重新打开会自动恢复上次打开的账号。")
                .setPositiveButton("标准", (d, w) -> setKeepAliveLevel(1))
                .setNeutralButton("强", (d, w) -> setKeepAliveLevel(2))
                .setNegativeButton("关", (d, w) -> setKeepAliveLevel(0))
                .show();
    }

    private void setKeepAliveLevel(int level) {
        prefs.edit().putInt(KeepAliveService.KEY_LEVEL, level).apply();
        if (level == KeepAliveService.LEVEL_OFF) {
            KeepAliveService.stop(this);
            toast("后台保活已关，后台将暂停页面以省电");
        } else {
            // Enabling is the right moment to ask for notifications:
            // without it the FGS notice + reply alerts stay hidden.
            if (!notificationGranted()) {
                requestPermissions(new String[]{
                        "android.permission.POST_NOTIFICATIONS"}, 89);
            }
            for (WebView w : liveViews.values()) {
                try { w.onResume(); w.resumeTimers(); }
                catch (Exception ignored) { }
            }
            applyKeepAlive();
            toast(liveViews.isEmpty()
                    ? "保活已设为" + keepAliveLevelLabel() + "，打开账号后自动启动"
                    : "保活已设为" + keepAliveLevelLabel());
            if (!batteryExempt()
                    && !prefs.getBoolean("batteryGuideShown", false)) {
                prefs.edit().putBoolean("batteryGuideShown", true).apply();
                batteryGuidance();
            }
        }
        showTab(3);
    }

    private void toggleKeepAliveBoot() {
        boolean on = prefs.getBoolean(KeepAliveService.KEY_BOOT, false);
        dialog()
                .setTitle("开机自动保活")
                .setMessage("开启后，手机重启时自动启动保活服务并显示一条"
                        + "低调通知；点按通知打开 AI Pro，会自动恢复上次"
                        + "打开的账号并继续检测新回复。\n\n"
                        + "系统不允许开机直接拉起界面/网页，所以恢复需要"
                        + "点按一次通知。保活等级为「关」时此项不生效。"
                        + "部分国产 ROM 还需在系统设置里允许 AI Pro 自启动。")
                .setPositiveButton(on ? "关闭" : "开启", (d, w) -> {
                    prefs.edit().putBoolean(
                            KeepAliveService.KEY_BOOT, !on).apply();
                    toast("开机自动保活已" + (!on ? "开启" : "关闭"));
                    showTab(3);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void batteryGuidance() {
        boolean exempt = batteryExempt();
        dialog()
                .setTitle("电池优化豁免")
                .setMessage(exempt
                        ? "AI Pro 已被系统豁免电池优化，后台保活不受 Doze "
                                + "深度休眠限制（国产 ROM 的自启动/后台运行"
                                + "开关仍可能影响，见下方说明）。"
                        : "当前未豁免：手机深度休眠时，后台检测可能被延迟，"
                                + "进程也更容易被系统回收。豁免后保活更可靠，"
                                + "代价是后台耗电略增；「标准」等级通常够用，"
                                + "「强」等级建议豁免。"
                        + "\n\n国产 ROM 额外设置（名称因品牌而异）："
                        + "\n· 小米/红米：设置 → 应用设置 → AI Pro → 自启动开，"
                        + "省电策略选「无限制」"
                        + "\n· 华为/荣耀：设置 → 应用 → AI Pro → 电池 → "
                        + "允许后台活动/自启动"
                        + "\n· OPPO/一加：设置 → 电池 → AI Pro → 允许后台运行"
                        + "\n· vivo/iQOO：设置 → 电池 → 后台耗电管理 → "
                        + "AI Pro 允许后台高耗电，并开启自启动")
                .setPositiveButton(exempt ? "知道了" : "去申请豁免",
                        (d, w) -> {
                            if (exempt) return;
                            try {
                                Intent i = new Intent(
                                        android.provider.Settings
                                                .ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                        Uri.parse("package:"
                                                + getPackageName()));
                                startActivity(i);
                            } catch (Exception e) {
                                openAppSettings();
                            }
                        })
                .setNeutralButton("应用设置", (d, w) -> openAppSettings())
                .setNegativeButton("取消", null)
                .show();
    }

    private void openAppSettings() {
        try {
            Intent i = new Intent(
                    android.provider.Settings
                            .ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName()));
            startActivity(i);
        } catch (Exception ignored) { }
    }

    private void notificationGuidance() {
        if (notificationGranted()) {
            dialog().setTitle("通知权限")
                    .setMessage("已允许：新回复提醒与保活常驻通知都会正常显示。"
                            + "保活通知可在系统通知设置里单独设为静默/隐藏，"
                            + "不影响保活本身。")
                    .setPositiveButton("知道了", null)
                    .show();
            return;
        }
        dialog().setTitle("通知权限")
                .setMessage("未允许：保活服务仍会运行，但常驻通知与新回复"
                        + "提醒不会显示（应用内未读角标不受影响）。"
                        + "建议允许，以便确认保活状态并及时看到新回复。")
                .setPositiveButton("去允许", (d, w) -> {
                    if (Build.VERSION.SDK_INT >= 33) {
                        requestPermissions(new String[]{
                                "android.permission.POST_NOTIFICATIONS"}, 89);
                    }
                })
                .setNeutralButton("应用设置", (d, w) -> openAppSettings())
                .setNegativeButton("取消", null)
                .show();
    }

    // Live-session restore: which accounts were open + their last URL,
    // local prefs only (never synced/exported). Restored on launch when
    // keepalive is on, so process kill / boot tap / task swipe recover
    // background detection without reopening each account by hand.
    private String lastPersistedSession = "";
    private Runnable heartbeatRunnable;

    private void persistLiveSession() {
        if (prefs == null) return;
        try {
            JSONArray arr = new JSONArray();
            for (Map.Entry<String, WebView> e : liveViews.entrySet()) {
                Account a = findAccount(e.getKey());
                if (a == null) continue;
                String url = e.getValue().getUrl();
                if (url == null || !(url.startsWith("https://")
                        || url.startsWith("http://"))
                        || isLoginUrl(a, url)) {
                    url = a.homeUrl();
                }
                JSONObject o = new JSONObject();
                o.put("id", e.getKey());
                o.put("url", url);
                arr.put(o);
            }
            String json = arr.toString();
            if (json.equals(lastPersistedSession)) return;
            lastPersistedSession = json;
            prefs.edit().putString("liveSession", json).apply();
        } catch (Exception ignored) { }
    }

    private void restoreLiveSession() {
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF) return;
        try {
            JSONArray arr = new JSONArray(
                    prefString("liveSession", "[]"));
            int cap = Math.max(1, maxLiveWebViews);
            int delay = 1500;
            int restored = 0;
            for (int i = 0; i < arr.length() && restored < cap; i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                Account a = findAccount(o.optString("id", ""));
                if (a == null || liveViews.containsKey(a.id)) continue;
                String url = o.optString("url", "");
                restored++;
                uiHandler.postDelayed(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    WebView w;
                    try {
                        w = obtainWebView(a, url);
                    } catch (Throwable t) {
                        // Broken WebView provider / profile store:
                        // skip restore instead of crashing on open.
                        CrashGuard.record(this, "restore-webview", t);
                        return;
                    }
                    if (stage != null && w.getParent() != stage) {
                        stage.addView(w, 0, new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT));
                    }
                    if (!inWebView || !a.id.equals(activeId)) {
                        w.setVisibility(View.GONE);
                    }
                    try { w.onResume(); w.resumeTimers(); }
                    catch (Exception ignored) { }
                    refreshAll();
                }, delay);
                delay += 1800;
            }
        } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------ lifecycle

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putInt("tab", currentTab);
        outState.putBoolean("inWeb", inWebView);
        outState.putString("activeId", activeId);
        outState.putString("platformFilter", platformFilter);
        outState.putString("tagFilter", tagFilter);
        outState.putString("searchQuery", searchQuery);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER) {
            deliverFileChooserResult(resultCode, data);
            return;
        }
        if (requestCode == REQ_CUSTOM_AVATAR) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                handleCustomAvatarResult(data.getData());
            } else {
                pendingCustomAvatarId = null;
            }
            return;
        }
        if (requestCode == REQ_MAAM_IMPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                handleMaamResult(data.getData());
            } else {
                pendingMaamPassword = null;
            }
            return;
        }
        if (requestCode == REQ_BACKUP_EXPORT || requestCode == REQ_BACKUP_IMPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                handleBackupResult(requestCode, data.getData());
            } else {
                pendingBackupPassword = null;
            }
            return;
        }
    }

    @Override
    public void onBackPressed() {
        if (!popupOverlays.isEmpty()) {
            Object tag = popupOverlays.get(popupOverlays.size() - 1).getTag();
            if (tag instanceof WebView) closePopupOverlay((WebView) tag);
            return;
        }
        if (inWebView) {
            WebView w = liveViews.get(activeId);
            if (w != null && w.canGoBack()) w.goBack();
            else exitWebView();
            return;
        }
        if (currentTab != 0) {
            showTab(0);
            return;
        }
        // Keepalive on + accounts open: back goes to background instead
        // of finishing (finishing would destroy the live WebViews).
        if (keepAliveLevel() != KeepAliveService.LEVEL_OFF
                && !liveViews.isEmpty()) {
            if (!prefs.getBoolean("keepAliveBackHintShown", false)) {
                prefs.edit().putBoolean("keepAliveBackHintShown", true)
                        .apply();
                toast("已退到后台保活，通知栏可停止保活");
            }
            moveTaskToBack(true);
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleDeepLink(intent);
    }

    @Override
    protected void onStart() {
        super.onStart();
        appForeground = true;
    }

    @Override
    protected void onPause() {
        super.onPause();
        // appForeground is driven by onStart/onStop: a dialog, file
        // picker or permission prompt pauses but is not background,
        // and must not turn the viewed account's replies into unread.
        CookieManager.getInstance().flush();
        // Per-account profiles have their own cookie stores; the default
        // flush above does not persist them.
        for (String id : liveViews.keySet()) {
            Account a = findAccount(id);
            if (a == null) continue;
            try { cookieManagerFor(a).flush(); } catch (Exception ignored) { }
        }
        persistLiveSession();
        flushSaveAccounts();
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF) {
            // 关： pause pages + timers in background to save battery;
            // background reply detection is off at this level.
            for (WebView w : liveViews.values()) {
                try { w.onPause(); w.pauseTimers(); }
                catch (Exception ignored) { }
            }
        } else {
            // 标准/强： WebViews stay resumed so new replies are detected
            // and notified while backgrounded; FGS keeps the process.
            for (WebView w : liveViews.values()) {
                try { w.onResume(); w.resumeTimers(); }
                catch (Exception ignored) { }
            }
            applyKeepAlive();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        appForeground = true;
        if (updateManager != null) updateManager.onResume();
        // Back in foreground: pick up other devices' logins promptly.
        if (System.currentTimeMillis() - lastAutoSyncAttemptAt >= 60_000) {
            scheduleAutoSyncSoon(1_500);
        }
        // Foreground again: timers always resume; FGS (re)start is
        // allowed from here under Android 12+ restrictions.
        for (WebView v : liveViews.values()) {
            try { v.onResume(); v.resumeTimers(); }
            catch (Exception ignored) { }
        }
        applyKeepAlive();
        // 1.9.4: insets persist across pause/resume; re-requesting
        // resized the WebView and flashed on every foreground.
        WebView w = liveViews.get(activeId);
        if (w != null && inWebView) wakeWebView(w);
        // Battery/notification status may have changed in system settings.
        if (currentTab == 3 && !inWebView) showTab(3);
    }

    @Override
    protected void onStop() {
        super.onStop();
        appForeground = false;
        if (isFinishing() && noWebCache()) clearWebCacheNow();
    }

    @Override
    protected void onDestroy() {
        if (KeepAliveService.heartbeatCallback == heartbeatRunnable) {
            KeepAliveService.heartbeatCallback = null;
        }
        if (isFinishing()) {
            // Intentional exit: stop keepalive and forget the session.
            KeepAliveService.stop(this);
            if (prefs != null) {
                prefs.edit().remove("liveSession").apply();
            }
        }
        uiHandler.removeCallbacks(autoSyncTick);
        uiHandler.removeCallbacks(autoSyncSoon);
        for (Runnable r : profileCheckTasks.values()) uiHandler.removeCallbacks(r);
        profileCheckTasks.clear();
        closeAllPopups();
        if (filePathCallback != null) {
            try { filePathCallback.onReceiveValue(null); }
            catch (Exception ignored) { }
            filePathCallback = null;
        }
        if (pendingWebPermission != null) {
            try { pendingWebPermission.deny(); } catch (Exception ignored) { }
            pendingWebPermission = null;
        }
        for (WebView w : liveViews.values()) {
            w.stopLoading();
            if (noWebCache()) {
                try { w.clearCache(true); } catch (Exception ignored) { }
            }
            w.destroy();
        }
        // No disk sweep on the UI thread here (ANR on destroy);
        // startup pruneCacheAsync cleans cache dirs next launch.
        liveViews.clear();
        super.onDestroy();
    }
}
