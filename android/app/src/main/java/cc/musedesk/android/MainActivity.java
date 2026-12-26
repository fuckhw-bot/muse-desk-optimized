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
import android.content.ContentValues;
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
import java.util.LinkedHashSet;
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
 * Per-account proxy: WebView proxy APIs are process-wide, so the
 * WebView itself cannot use it; the native quota protocol client
 * does (NativeQuota tunnel transport, fail-closed — 叠号 model).
 */
public class MainActivity extends Activity {

    private int maxLiveWebViews = 2;
    private float fontScale = 1f;
    private android.content.SharedPreferences prefs;
    // Platform registry (extensible): 20 AI + 6 social + custom,
    // mirroring desktop/src/types.ts ids/labels/homeUrls/colors.
    private static final String[] PLATFORM_IDS = {"muse", "hark", "chatgpt", "claude", "gemini", "grok", "perplexity", "copilot", "poe", "metaai", "deepseek", "doubao", "kimi", "qianwen", "wenxin", "chatglm", "yuanbao", "xinghuo", "hailuo", "stepfun", "tiktok", "whatsapp", "telegram", "instagram", "facebook", "x", "custom"};
    private static final String[] PLATFORM_LABELS = {"Muse", "Hark", "ChatGPT", "Claude", "Gemini", "Grok", "Perplexity", "Copilot", "Poe", "Meta AI", "DeepSeek", "豆包", "Kimi", "通义千问", "文心一言", "智谱清言", "腾讯元宝", "讯飞星火", "海螺 MiniMax", "跃问 StepFun", "TikTok", "WhatsApp", "Telegram", "Instagram", "Facebook", "X", "自定义站点"};
    private static final String[] PLATFORM_URLS = {"https://muse.ai", "https://hark.com", "https://chatgpt.com", "https://claude.ai", "https://gemini.google.com/app", "https://grok.com", "https://www.perplexity.ai", "https://copilot.microsoft.com", "https://poe.com", "https://www.meta.ai", "https://chat.deepseek.com", "https://www.doubao.com", "https://kimi.moonshot.cn", "https://www.qianwen.com", "https://yiyan.baidu.com", "https://chatglm.cn", "https://yuanbao.tencent.com", "https://xinghuo.xfyun.cn", "https://hailuoai.com", "https://chat.stepfun.com", "https://www.tiktok.com", "https://web.whatsapp.com", "https://web.telegram.org", "https://www.instagram.com", "https://www.facebook.com", "https://x.com", "https://example.com"};
    private static final String[] PLATFORM_REGIONS = {"intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "social", "social", "social", "social", "social", "social", "custom"};
    private static final String[] PLATFORM_GLYPHS = {"M", "H", "G", "C", "✦", "X", "P", "Co", "Po", "∞", "D", "豆", "K", "千", "文", "智", "元", "星", "海", "跃", "T", "W", "Tg", "Ig", "f", "X", "自"};
    private static final int[] PLATFORM_COLORS = {Color.parseColor("#B85A42"), Color.parseColor("#0F766E"), Color.parseColor("#10A37F"), Color.parseColor("#D97757"), Color.parseColor("#4285F4"), Color.parseColor("#111111"), Color.parseColor("#20808D"), Color.parseColor("#7B5EA7"), Color.parseColor("#5B5BD6"), Color.parseColor("#0082FB"), Color.parseColor("#4D6BFE"), Color.parseColor("#3B6FF6"), Color.parseColor("#16161A"), Color.parseColor("#615CED"), Color.parseColor("#315EFB"), Color.parseColor("#3859FF"), Color.parseColor("#00B578"), Color.parseColor("#E60012"), Color.parseColor("#FF5C38"), Color.parseColor("#6C3CE9"), Color.parseColor("#FE2C55"), Color.parseColor("#25D366"), Color.parseColor("#229ED9"), Color.parseColor("#E1306C"), Color.parseColor("#1877F2"), Color.parseColor("#000000"), Color.parseColor("#1677FF")};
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
    private static final String APP_VERSION = "2.6.0";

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
        boolean pinned;  // 置顶 (missing in old data => false)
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
        boolean identityFetched;       // one full auto-fetch cycle done after 1st login;
                                       // only identityComplete() stops auto-fetch for good
        long identityAttemptAt;        // last exhausted partial-identity cycle (24h throttle)
        String quotaText = "";         // in-page quota signal, "" = unknown (never fabricated)
        String quotaResetText = "";
        long quotaCheckedAt;   // last SUCCESSFUL quota check only
        long quotaAttemptAt;   // last attempt (success or failure);
                               // failure must not refresh freshness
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
        String proxyUrl = "";  // per-account proxy (叠号 import/sync);
                               // native quota only, fail-closed
        String proxyRelayUrl = ""; // front relay (叠号 v0.9.13)
        boolean proxySkipSystemProxy; // direct landing (desktop;
                               // Android has no system-proxy chain,
                               // kept for cross-device fidelity)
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
    // IME value when the current keyboard animation started. During
    // the animation the layout is NOT resized per frame (that forced
    // a full WebView viewport resize + page reflow every frame --
    // the keyboard/chat jitter); the screens are only translated
    // (GPU transform, no relayout) and the final padding is applied
    // once in onEnd. See applyImeFrame.
    private int imeStartBottom;
    private int imeAnimGeneration;
    private long lastImeProgressAt;
    private final View[] tabPages = new View[3];
    private FrameLayout tabContent;       // 通讯录（消息合并）/ 发现 / 我
    private final ImageView[] tabIcons = new ImageView[3];
    private final TextView[] tabLabels = new TextView[3];
    private final FrameLayout[] tabIconWraps = new FrameLayout[3];
    private final LinearLayout[] tabItems = new LinearLayout[3];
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
    private ScrollView discoverScroll;
    private ScrollView meScroll;
    private LinearLayout contactsList;
    private TextView webTitle;
    private UpdateManager updateManager;
    private String searchQuery = "";
    private int currentTab = 0;
    private boolean inWebView;
    private final Set<String> collapsedGroups = new HashSet<>();
    // 1.8.0 state
    private TextView tabBadge;            // 通讯录 tab unread count badge
    private boolean appForeground = true;
    private final Map<String, Long> lastReplyNotifyAt = new HashMap<>();
    private final Map<String, Long> lastQuotaCheckAt = new HashMap<>();
    private final Map<String, Integer> quotaAttempts = new HashMap<>();
    private final Map<String, Runnable> quotaRetryTasks = new HashMap<>();
    // Native (Cookie-direct HTTP) quota: in-flight guard + last native
    // diagnostics detail to merge into the page-probe fallback result.
    private final java.util.Set<String> nativeQuotaInFlight =
            java.util.Collections.newSetFromMap(
                    new java.util.concurrent.ConcurrentHashMap<>());
    private final Map<String, String> quotaNativeDetail = new HashMap<>();
    // Muse native 409 auto-repair (clear stale deployment-affinity
    // cookies + live-view cache, retry native once): last attempt per
    // account, throttled so a persistent 409 cannot loop clearing.
    private final Map<String, Long> lastQuota409RepairAt = new HashMap<>();
    private static final long QUOTA_409_REPAIR_THROTTLE_MS = 15 * 60_000L;
    // Google block dialog cooldown per account (page reloads / SPA
    // history updates must not stack the same dialog).
    private final Map<String, Long> lastGoogleBlockAt = new HashMap<>();
    private final Map<String, Long> lastGoogleBlockProbeAt = new HashMap<>();
    private int liveCapOverride;          // group chat temporarily keeps more views live
    private String pendingCustomAvatarId;
    private static final int REQ_CUSTOM_AVATAR = 73;
    // Group-chat document attachments (diehao v0.9.0 doc extraction):
    // extracted locally, text rides along with the group prompt.
    private static final int REQ_GROUP_DOC = 74;
    private final List<DocExtract.Doc> pendingGroupDocs = new ArrayList<>();
    private TextView groupDocStatus;
    private boolean applyingSync;
    private String shortcutSignature = "";
    // Open window.open popups (OAuth / verification), shown as overlays
    // on the stage so the user can actually interact with them.
    private final List<View> popupOverlays = new ArrayList<>();

    private boolean safeMode;
    private final Map<String, Long> rendererGoneAt = new HashMap<>();
    private final Map<String, Integer> rendererGoneCount = new HashMap<>();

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
        // Stale staged-download cleanup (upstream v0.9.8 dropped-
        // attachment expiry lesson): blob downloads killed mid-
        // stream leave .part files in cache; drop day-old ones.
        new Thread(() -> {
            try {
                java.io.File dir = new java.io.File(
                        getCacheDir(), "blob-downloads");
                java.io.File[] stale = dir.listFiles();
                if (stale == null) return;
                long cutoff = System.currentTimeMillis()
                        - 24L * 60 * 60 * 1000;
                for (java.io.File file : stale) {
                    if (file.isFile()
                            && file.lastModified() < cutoff) {
                        try { file.delete(); } catch (Exception ignored) { }
                    }
                }
            } catch (Exception ignored) { }
        }).start();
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
            if (savedInstanceState.containsKey("tab2")) {
                restoredTab = Math.max(0, Math.min(2,
                        savedInstanceState.getInt("tab2", 0)));
            } else {
                // Legacy 4-tab state: 消息/通讯录 -> 通讯录，
                // 发现 -> 1, 我 -> 2.
                int legacy = savedInstanceState.getInt("tab", 0);
                restoredTab = legacy <= 1 ? 0 : legacy - 1;
            }
            restoredInWeb = savedInstanceState.getBoolean("inWeb", false);
            String savedActive = savedInstanceState.getString("activeId");
            if (savedActive != null && findAccount(savedActive) != null) {
                activeId = savedActive;
            }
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
        // Identity is fetched ONCE after first login (identityFetched),
        // Muse accounts only -- other platforms never fetch identity
        // and show their platform app icon by default. No periodic
        // profile polling. Manual refresh stays available (Muse).
        // 1.9.7: Muse accounts imported from 叠号 before this version
        // may still lack identity — background-fetch it once.
        if (!safeMode) {
            List<Account> needIdentity = new ArrayList<>();
            for (Account a : accounts) {
                if (a.id != null && a.id.startsWith("maam-")
                        && identitySyncSupported(a)
                        && !identityComplete(a)) {
                    needIdentity.add(a);
                }
            }
            if (!needIdentity.isEmpty()) {
                uiHandler.postDelayed(
                        () -> queueImportedIdentity(needIdentity), 6000);
            }
            fetchPlatformIcons();
        }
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

    private static boolean hasCustomName(Account a) {
        return a.customName != null && !a.customName.trim().isEmpty();
    }

    private static boolean hasCustomAvatar(Account a) {
        return a.customAvatarFile != null && !a.customAvatarFile.isEmpty();
    }

    /**
     * Identity is complete only when BOTH halves resolved (custom
     * override counts as resolved). The old gate used identityFetched
     * alone, and that flag was set on avatar-only success -- so an
     * account whose first extraction found the avatar before the name
     * API/DOM was ready kept the placeholder name forever and never
     * auto-refreshed again. Complete => never auto-fetch again (the
     * fetch-once rule); incomplete => bounded retries, then a 24h
     * throttle (identityAttemptAt), manual refresh always allowed.
     */
    private static boolean identityComplete(Account a) {
        return identitySyncSupported(a)
                && (hasCustomName(a) || hasSyncedName(a))
                && (hasCustomAvatar(a) || hasAvatar(a));
    }

    /** Only Muse accounts fetch/refresh identity (name + avatar).
     *  Every other platform uses its platform app icon by default
     *  and never runs the identity probe/extraction. */
    private static boolean identitySyncSupported(Account a) {
        return a != null && "muse".equals(a.platform);
    }

    /** Friend display name: user remark wins, else (Muse only) the
     *  synced name; other platforms keep the account name. */
    private String displayName(Account a) {
        if (a.customName != null && !a.customName.trim().isEmpty())
            return a.customName.trim();
        if (!isPlaceholderName(a)) return a.name;
        return identitySyncSupported(a) && a.syncedName != null
                && !a.syncedName.isEmpty() ? a.syncedName : a.name;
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

    // ---- Liquid Glass (tasteful, fake-glass): translucent fill +
    // specular hairline edge + elevation shadow. No backdrop blur:
    // RenderEffect blur needs API 31+ and a captured backdrop, and
    // re-blurring scrolling rows under the capsule is exactly the
    // jank/stability risk this app must not take. Alpha stays high
    // (>=0.92) so secondary text keeps AA contrast over any row,
    // avatar or photo passing underneath.
    private static int withAlpha(int color, int alpha) {
        return Color.argb(Math.max(0, Math.min(255, alpha)),
                Color.red(color), Color.green(color), Color.blue(color));
    }

    private int glassAlpha() { return isDark ? 235 : 240; } // ~0.92/0.94

    private GradientDrawable glassBg(int fill, int alpha, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(withAlpha(fill, alpha));
        d.setCornerRadius(dp(radiusDp));
        // Specular edge: bright rim in light, faint rim in dark.
        d.setStroke(Math.max(1, dp(1) / 2), isDark
                ? withAlpha(Color.WHITE, 36) : withAlpha(Color.WHITE, 160));
        return d;
    }

    /** Glass surface with instant pressed/focused states (no animation). */
    private android.graphics.drawable.StateListDrawable glassStateBg(
            int fill, int alpha, int radiusDp) {
        int pressedFill = Color.rgb(
                (int) (Color.red(fill) * 0.92 + Color.red(INK) * 0.08),
                (int) (Color.green(fill) * 0.92 + Color.green(INK) * 0.08),
                (int) (Color.blue(fill) * 0.92 + Color.blue(INK) * 0.08));
        GradientDrawable focused = glassBg(fill, alpha, radiusDp);
        focused.setStroke(dp(1), ACCENT);
        android.graphics.drawable.StateListDrawable st =
                new android.graphics.drawable.StateListDrawable();
        st.addState(new int[]{android.R.attr.state_pressed},
                glassBg(pressedFill, alpha, radiusDp));
        st.addState(new int[]{android.R.attr.state_focused}, focused);
        st.addState(new int[]{}, glassBg(fill, alpha, radiusDp));
        return st;
    }

    /** Pressed/focused overlay for rows sitting ON a glass surface:
     *  default fully transparent so the glass shows through (an opaque
     *  PAGE row background would paint the glass away). */
    private android.graphics.drawable.StateListDrawable glassRowBg(
            int radiusDp) {
        GradientDrawable focused = new GradientDrawable();
        focused.setColor(Color.TRANSPARENT);
        focused.setCornerRadius(dp(radiusDp));
        focused.setStroke(dp(1), ACCENT);
        android.graphics.drawable.StateListDrawable st =
                new android.graphics.drawable.StateListDrawable();
        st.addState(new int[]{android.R.attr.state_pressed},
                rounded(withAlpha(INK, isDark ? 30 : 20), 0, radiusDp));
        st.addState(new int[]{android.R.attr.state_focused}, focused);
        st.addState(new int[]{}, rounded(Color.TRANSPARENT, 0, radiusDp));
        return st;
    }

    /** Bottom-sheet grabber pill. */
    private View sheetGrabber() {
        View handle = new View(this);
        handle.setBackground(rounded(withAlpha(TERTIARY, 140), 0, 999));
        LinearLayout.LayoutParams lp =
                new LinearLayout.LayoutParams(dp(36), dp(5));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        lp.setMargins(0, dp(10), 0, dp(6));
        handle.setLayoutParams(lp);
        return handle;
    }

    /** Scroll clearance under the floating capsule nav: nominal
     *  capsule 64dp + 10dp gap + nav/IME extra + 16dp breathing. */
    private int capsuleClearancePx() {
        int extra = InsetMath.bottomBarExtra(navInsetBottom, imeInsetBottom);
        return InsetMath.capsuleClearance(dp(64), dp(10), extra, dp(16));
    }

    private void applyCapsuleClearance(ScrollView scroll) {
        if (scroll == null) return;
        scroll.setClipToPadding(false); // rows slide under the capsule
        setPaddingIfChanged(scroll, scroll.getPaddingLeft(),
                scroll.getPaddingTop(), scroll.getPaddingRight(),
                capsuleClearancePx());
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
        int pressed = Color.argb(Color.alpha(base),
                (int) (Color.red(base) * 0.92 + Color.red(INK) * 0.08),
                (int) (Color.green(base) * 0.92 + Color.green(INK) * 0.08),
                (int) (Color.blue(base) * 0.92 + Color.blue(INK) * 0.08));
        android.graphics.drawable.StateListDrawable s =
                new android.graphics.drawable.StateListDrawable();
        int disabled = Color.argb(Color.alpha(base),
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
        b.setGravity(Gravity.CENTER);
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
        tile.setBackground(rounded(color, 0, 10));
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

    /** Top bar: centred title; the + exists ONLY on the merged
     *  通讯录 tab (发现/我 pass withPlus=false). */
    private LinearLayout topBar(String title, boolean withPlus) {
        FrameLayout bar = new FrameLayout(this);
        bar.setBackgroundColor(CANVAS);
        bar.setMinimumHeight(dp(56));
        TextView t = label(title, 17, INK, true);
        t.setContentDescription(title);
        // Full-width with symmetric side padding: title stays at
        // the true screen centre whether or not the + is present.
        t.setPadding(dp(64), 0, dp(64), 0);
        t.setMinHeight(dp(48));
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        t.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.gravity = Gravity.CENTER;
        bar.addView(t, tlp);
        if (withPlus) {
            ImageView plus = iconView(R.drawable.ic_plus_circle, 48, INK);
            plus.setContentDescription("添加账号");
            plus.setPadding(dp(12), dp(12), dp(12), dp(12));
            plus.setBackground(pressedBg(CANVAS, 12));
            plus.setOnClickListener(v -> addFriendMenu());
            FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rlp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
            rlp.setMargins(0, 0, dp(4), 0);
            bar.addView(plus, rlp);
        }
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.addView(bar);
        wrap.addView(hairlineView());
        return wrap;
    }

    private EditText searchInput;
    private final Runnable searchRefreshRunnable = this::refreshContacts;

    private EditText findSearchInput() { return searchInput; }

    private View searchRow() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.HORIZONTAL);
        wrap.setGravity(Gravity.CENTER_VERTICAL);
        wrap.setBackground(rounded(SEARCH_BG, 0, 12));
        wrap.setPadding(dp(12), 0, dp(12), 0);
        wrap.addView(iconView(R.drawable.ic_search, 20, TERTIARY));
        searchInput = new EditText(this);
        searchInput.setHint(""); // no placeholder text (2.0)
        searchInput.setContentDescription("搜索");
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
        searchInput.setGravity(Gravity.CENTER_VERTICAL);
        searchInput.setIncludeFontPadding(false);
        searchInput.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
            public void onTextChanged(CharSequence c, int a, int b, int d) {
                searchQuery = c.toString().trim().toLowerCase(Locale.ROOT);
                // Debounce: rebuilding the whole contacts list on
                // every keystroke (while the IME is animating) was
                // visible typing jitter. One trailing rebuild.
                uiHandler.removeCallbacks(searchRefreshRunnable);
                uiHandler.postDelayed(searchRefreshRunnable, 120);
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

    private void clearImeTranslation() {
        if (mainRoot != null) mainRoot.setTranslationY(0f);
        if (webRoot != null) webRoot.setTranslationY(0f);
    }

    /** IME animation frame (2.0.3): apply the animated IME inset as
     *  root padding every frame, like Chrome/WeChat adjustResize.
     *  The old translate-then-resize-at-onEnd scheme jumped twice:
     *  the whole screen (header included) slid up during the
     *  animation, then the WebView viewport shrank by the full
     *  keyboard height in one frame at the end (plus a nav-height
     *  drop from the bottom-bar padding split). Continuous padding
     *  = one continuous reflow, composer glued to the keyboard. */
    private int lastImeAppliedBottom = -1;
    private void applyImeFrame(View root, WindowInsets insets) {
        // 2.0.5 renderer-crash fix: per-frame padding resized the
        // WebView viewport ~60x per keyboard animation; each resize
        // reallocates the GPU surface and forces the SPA to reflow.
        // On the user's device the renderer died mid-typing (black
        // page + reload, video 2026-12-13). Quantize to 40dp steps:
        // composer still tracks the keyboard, surface reallocs drop
        // ~10x. onEnd applies the exact final inset.
        int ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
        if (lastImeAppliedBottom >= 0
                && Math.abs(ime - lastImeAppliedBottom) < dp(40)
                && ime != 0) {
            return;
        }
        lastImeAppliedBottom = ime;
        applyRootInsets(root, insets);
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
            // Floating capsule: fixed-height pill lifted 10dp above
            // the nav bar (extra), never stretched by the inset --
            // the old in-flow bar grew each item by the inset, which
            // is what made labels sit in dead padding. The whole
            // capsule is the touch target now.
            setPaddingIfChanged(tabBarWrap, dp(16), 0, dp(16),
                    dp(10) + extra);
        }
        // Lists scroll UNDER the capsule; bottom padding lets the
        // last row clear it (recomputed when nav/IME state changes).
        applyCapsuleClearance(contactsScroll);
        applyCapsuleClearance(discoverScroll);
        applyCapsuleClearance(meScroll);
        if (webBottomBar != null) {
            // web screen (1.9.7, no bottom bar): only nav clearance.
            setPaddingIfChanged(webBottomBar, 0, 0, 0, extra);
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
            setPaddingIfChanged(v, left, baseTop, right, bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(CANVAS);

        // ---- main shell: tab pages + floating capsule nav overlay
        // （通讯录/发现/我）. Content is full-bleed and scrolls under
        // the capsule; each list carries capsuleClearancePx() bottom
        // padding so its last row is never trapped beneath it.
        FrameLayout main = new FrameLayout(this);
        mainRoot = main;
        FrameLayout content = new FrameLayout(this);
        tabContent = content;
        main.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        // Lazy tab pages: building all three before first paint froze
        // cold start. Only 通讯录 (merged 消息+通讯录) is built now;
        // 发现/我 build on first visit in showTab().
        tabPages[0] = buildContactsPage();
        content.addView(tabPages[0], new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        FrameLayout.LayoutParams capsuleLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        capsuleLp.gravity = Gravity.BOTTOM;
        main.addView(buildTabBar(), capsuleLp);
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
                // During an IME animation onProgress drives padding
                // per frame; the listener's final-state insets would
                // snap the viewport ahead of the keyboard, so skip
                // while animating (onEnd re-requests the true final).
                if (!imeAnimating) applyRootInsets(v, insets);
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
                            try { applyImeFrame(root, insets); }
                            catch (Throwable t) {
                                imeAnimating = false;
                                CrashGuard.record(MainActivity.this,
                                        "ime-progress", t);
                            }
                            return insets;
                        }

                        @Override
                        public void onEnd(
                                WindowInsetsAnimation animation) {
                            imeAnimating = false;
                            lastImeAppliedBottom = -1;
                            try { root.requestApplyInsets(); }
                            catch (Throwable ignored) { }
                        }
                    });
        }
        setContentView(root);
        root.requestApplyInsets();
        refreshAll();
        // 叠号 model: quota for every account in the background
        // (cookie-direct, no WebView needed), not only the opened
        // one — the list subtitle was 额度未知 until each account
        // was opened. 2s kickoff: stored profile cookies are read
        // on the UI thread, HTTP runs bounded-parallel in background.
        uiHandler.postDelayed(this::refreshAllNativeQuota, 2000);
        // 叠号 silent_sync default interval: 15 min. Self-rescheduling
        // sweep while the process lives (throttles inside dedupe).
        Runnable quotaPeriodic = new Runnable() {
            @Override public void run() {
                refreshAllNativeQuota();
                uiHandler.postDelayed(this, 15 * 60_000L);
            }
        };
        uiHandler.postDelayed(quotaPeriodic, 15 * 60_000L);
        uiHandler.postDelayed(() -> {
            for (Account a : accounts) maybeQuotaAlert(a);
        }, 12_000);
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
            boolean fromVault = legacyVault() && !a.id.equals(activeId);
            // 叠号 mobile export: entry URL + every allowed host
            // (providers.rs cookie_hosts), duplicates kept, entry
            // host first. www. variants too: CookieManager.getCookie
            // only returns cookies matching that exact URL, while
            // 叠号's export returns stored cookies by host suffix
            // (host-only www.muse.ai included); exact duplicate
            // pairs are dropped in mergeCookieHeadersAll.
            java.util.LinkedHashSet<String> urls =
                    new java.util.LinkedHashSet<>();
            urls.add(NativeQuota.originFor(a.platform) + "/");
            for (String host : NativeQuota.cookieHosts(a.platform)) {
                urls.add("https://" + host + "/");
                urls.add("https://www." + host + "/");
            }
            java.util.List<String> headers = new java.util.ArrayList<>();
            for (String url : urls) {
                String h = fromVault
                        ? LegacyCookieVault.headerForUrl(this, a.id, url)
                        : cm.getCookie(url);
                if (h != null && !h.isEmpty()) headers.add(h);
            }
            return NativeQuota.mergeCookieHeadersAll(
                    headers.toArray(new String[0]));
        } catch (Exception e) {
            return "";
        }
    }

    private boolean nativeQuotaRetryScheduled;
    private boolean cacheSizeRevealed;
    private String cacheSizeText = "";

    /**
     * Shared native-result application: label wins; failure falls
     * back to the in-page same-origin fetch probe when this
     * account has a live view on its platform host (active or
     * background keepalive view), else records the failure verdict
     * (attempt only — freshness untouched). Shared-profile devices
     * only ever probe the ACTIVE account's page/session.
     */
    private void applyNativeQuotaResult(Account a,
                                        NativeQuota.Result res) {
        applyNativeQuotaResult(a, res, "");
    }

    /**
     * {@code repairNote} non-empty = this result IS the one native
     * retry after a 409 deployment-affinity repair; it is prepended
     * to the diagnostic detail and the repair never re-triggers on
     * it (the per-account throttle below is the second guard).
     */
    private void applyNativeQuotaResult(Account a,
                                        NativeQuota.Result res,
                                        String repairNote) {
        String detail = res.detail
                + (res.endpoints.isEmpty() ? ""
                        : " · 已试 " + String.join(" ", res.endpoints));
        if (repairNote != null && !repairNote.isEmpty()) {
            detail = repairNote + "；重试结果：" + detail;
        } else if (NativeQuota.isMuseAction409NoLabel(a.platform, res)
                && (multiProfile || a.id.equals(activeId))
                && !nativeQuotaInFlight.contains(a.id)) {
            // Stale-deployment 409: clear ONLY deployment-affinity
            // cookies (__vdpl/__vercel/deployment/skew, never
            // auth/session — NativeQuota guard) + the live view's
            // cache, then retry native ONCE. The failure verdict is
            // deferred to the retry result; login state is untouched.
            long now = System.currentTimeMillis();
            Long lastRepair = lastQuota409RepairAt.get(a.id);
            if (lastRepair == null
                    || now - lastRepair >= QUOTA_409_REPAIR_THROTTLE_MS) {
                lastQuota409RepairAt.put(a.id, now);
                String note = repairMuse409Affinity(a, detail);
                extractQuotaNative(a, note);
                return;
            }
            detail += " · 409 自动修复 15 分钟内已执行过，本次不重复"
                    + "清 Cookie（可长按账号「修复此账号（清缓存分区）」）";
        }
        if (!res.label.isEmpty()) {
            quotaNativeDetail.remove(a.id);
            applyQuotaResult(a, res.label, QuotaProbe.OK,
                    "native", detail);
            return;
        }
        if (res.proxyFailed) {
            // Fail-closed: a configured-but-broken proxy must not
            // fall back to a direct in-page probe (wrong exit IP).
            applyQuotaResult(a, "", QuotaProbe.NO_SIGNAL, "", detail);
            return;
        }
        WebView live = liveViews.get(a.id);
        boolean canProbePage = live != null
                && (multiProfile || a.id.equals(activeId))
                && !isLoginUrl(a, live.getUrl())
                && onAccountHost(a);
        if (canProbePage) {
            quotaNativeDetail.put(a.id, detail);
            live.evaluateJavascript(
                    QuotaProbe.probeScript(a.platform), null);
        } else if (res.unauthenticated) {
            applyQuotaResult(a, "", QuotaProbe.NOT_LOGGED_IN,
                    "", detail);
        } else {
            applyQuotaResult(a, "", QuotaProbe.NO_SIGNAL, "", detail);
        }
    }

    /**
     * 409 auto-repair step (UI thread): expire only this profile's
     * deployment-affinity cookies and clear the live view's cache
     * (history/login untouched, view NOT destroyed). Returns the
     * diagnostic note carried into the one native retry's detail.
     * Cookie NAMES only in the note, never values.
     */
    private String repairMuse409Affinity(Account a, String firstDetail) {
        java.util.List<String> cleared =
                clearDeploymentAffinityCookies(a);
        WebView live = liveViews.get(a.id);
        boolean cacheCleared = false;
        if (live != null && (multiProfile || a.id.equals(activeId))) {
            try {
                live.clearCache(true);
                cacheCleared = true;
            } catch (Throwable ignored) { }
        }
        return "原生额度 409 自动修复：已清部署亲和 Cookie "
                + cleared.size() + " 个"
                + (cleared.isEmpty() ? "（未发现 __vdpl 等）"
                        : " [" + String.join(", ", cleared) + "]")
                + (cacheCleared ? " + 页面缓存" : "")
                + "，未动登录 Cookie；首次：" + firstDetail;
    }

    /**
     * Expire deployment-affinity cookies visible to this account's
     * profile on the Muse cookie hosts. getCookie() exposes names
     * only (no domain/path attributes), so each name is expired as
     * host-only, as .host, and (for www hosts) as the parent domain,
     * all Path=/ — the shape Vercel sets __vdpl with. Auth/session
     * names can never reach setCookie: NativeQuota's guard filters
     * the names and expiredCookieValue re-checks each one.
     */
    private java.util.List<String> clearDeploymentAffinityCookies(
            Account a) {
        java.util.LinkedHashSet<String> cleared =
                new java.util.LinkedHashSet<>();
        try {
            CookieManager cm = cookieManagerFor(a);
            cm.flush();
            java.util.LinkedHashSet<String> urls =
                    new java.util.LinkedHashSet<>();
            urls.add(NativeQuota.originFor(a.platform) + "/");
            for (String host : NativeQuota.cookieHosts(a.platform)) {
                urls.add("https://" + host + "/");
                urls.add("https://www." + host + "/");
            }
            for (String url : urls) {
                String header;
                try {
                    header = cm.getCookie(url);
                } catch (Exception e) {
                    continue;
                }
                java.util.List<String> names = NativeQuota
                        .deploymentAffinityCookieNames(header);
                if (names.isEmpty()) continue;
                String host = Uri.parse(url).getHost();
                if (host == null || host.isEmpty()) continue;
                java.util.LinkedHashSet<String> domains =
                        new java.util.LinkedHashSet<>();
                domains.add(""); // host-only variant
                domains.add("." + host);
                if (host.startsWith("www.")) {
                    domains.add("." + host.substring(4));
                }
                for (String name : names) {
                    for (String domain : domains) {
                        String value = NativeQuota
                                .expiredCookieValue(name, domain);
                        if (!value.isEmpty()) cm.setCookie(url, value);
                    }
                    cleared.add(name);
                }
            }
            cm.flush();
        } catch (Exception ignored) { }
        return new ArrayList<>(cleared);
    }

    /** Background native quota for ALL muse/hark accounts (opened or
     *  not) from stored profile cookies, bounded-parallel (3 workers,
     *  mirroring desktop): a sequential sweep over 27 accounts left
     *  the tail rows at 额度未知 for minutes after startup.
     *  Shared-profile (no MULTI_PROFILE): every account reads the
     *  SAME cookie store, so only the active account is checked —
     *  applying that one header to all accounts would stamp one
     *  account's quota onto every row. */
    private void refreshAllNativeQuota() {
        if (!activityAlive()) return;
        long now = System.currentTimeMillis();
        java.util.List<Account> targets = new java.util.ArrayList<>();
        for (Account a : accounts) {
            if (!NativeQuota.supports(a.platform)) continue;
            if (!canNativeQuota(a)) continue;
            Long last = lastQuotaCheckAt.get(a.id);
            if (last != null && now - last < 900_000) continue;
            // Register in-flight NOW (UI thread): overlapping sweeps
            // / manual refresh must not double-fetch the same account.
            if (!nativeQuotaInFlight.add(a.id)) continue;
            lastQuotaCheckAt.put(a.id, now - 900_000 + 120_000);
            // Sweep has its own 125s retry below; per-account retry
            // would double-fetch every failing account.
            quotaAttempts.put(a.id, QuotaProbe.MAX_ATTEMPTS - 1);
            targets.add(a);
        }
        if (targets.isEmpty()) return;
        // Headers MUST be read here (UI thread) — see
        // nativeCookieHeader. Only the HTTP runs in background.
        java.util.Map<String, String> headers = new HashMap<>();
        for (Account a : targets) {
            headers.put(a.id, nativeCookieHeader(a));
        }
        // Bounded-parallel HTTP (headers already collected above).
        java.util.concurrent.atomic.AtomicInteger next =
                new java.util.concurrent.atomic.AtomicInteger();
        java.util.concurrent.atomic.AtomicInteger remaining =
                new java.util.concurrent.atomic.AtomicInteger(targets.size());
        java.util.concurrent.atomic.AtomicBoolean anyFailure =
                new java.util.concurrent.atomic.AtomicBoolean();
        int workers = Math.min(3, targets.size());
        for (int w = 0; w < workers; w++) {
            new Thread(() -> {
                while (true) {
                    int i = next.getAndIncrement();
                    if (i >= targets.size()) return;
                    Account a = targets.get(i);
                    String header = headers.getOrDefault(a.id, "");
                    NativeQuota.Result res;
                    if (!activityAlive()) {
                        res = new NativeQuota.Result();
                        res.detail = "页面已关闭";
                    } else if (header.isEmpty()) {
                        anyFailure.set(true);
                        res = new NativeQuota.Result();
                        res.unauthenticated = true;
                        res.detail = "原生接口无 Cookie（未登录）";
                    } else {
                        try {
                            res = NativeQuota.fetch(a.platform, header, null,
                                    a.proxyUrl, a.proxyRelayUrl);
                        } catch (Throwable t) {
                            CrashGuard.record(this, "native-quota", t);
                            res = new NativeQuota.Result();
                            res.detail = "原生接口异常："
                                    + t.getClass().getSimpleName();
                        }
                        if (res.label.isEmpty()) anyFailure.set(true);
                    }
                    final NativeQuota.Result result = res;
                    uiHandler.post(() -> {
                        nativeQuotaInFlight.remove(a.id);
                        if (activityAlive() && findAccount(a.id) != null) {
                            applyNativeQuotaResult(a, result);
                        }
                    });
                    // Last finisher schedules the 125s retry (failure
                    // never refreshed freshness, so it is not
                    // throttled by a fake success timestamp).
                    if (remaining.decrementAndGet() == 0
                            && anyFailure.get()
                            && !nativeQuotaRetryScheduled) {
                        nativeQuotaRetryScheduled = true;
                        uiHandler.postDelayed(() -> {
                            nativeQuotaRetryScheduled = false;
                            refreshAllNativeQuota();
                        }, 125_000);
                    }
                }
            }, "aipro-native-quota-all").start();
        }
    }

    /** Paint tab selection instantly: blue icon/label + soft-blue
     *  glass pill behind the selected item. No click/switch animation
     *  on the bottom icons (user rule) -- colour and pill only. */
    private void paintTabSelection(int selected) {
        for (int j = 0; j < 3; j++) {
            boolean on = j == selected;
            // Not ACCENT: #1677FF on the soft-blue pill is ~3.5:1.
            // Light uses primary-hover #0B57C4 (~5.2:1 on the pill,
            // AA for the 11sp label); dark ACCENT_TEXT #5EA8FF is
            // already 5.2:1 on its pill.
            int c = on ? (isDark ? ACCENT_TEXT
                    : Color.parseColor("#0B57C4")) : SECONDARY;
            if (tabIcons[j] != null) tabIcons[j].setColorFilter(c);
            if (tabLabels[j] != null) tabLabels[j].setTextColor(c);
            if (tabItems[j] != null) {
                tabItems[j].setBackground(on
                        ? glassStateBg(CUSTOM_SOFT, isDark ? 200 : 185, 999)
                        : glassRowBg(999));
                tabItems[j].setSelected(on);
            }
        }
    }

    /** Floating Liquid Glass capsule nav (叠号 v0.8 pattern, toned
     *  down): translucent pill lifted off the bottom edge, content
     *  scrolls beneath it. Three tabs only, quota-only list and no
     *  right-side index are untouched. */
    private View buildTabBar() {
        LinearLayout wrap = new LinearLayout(this);
        tabBarWrap = wrap; // bottom padding = 10dp gap + nav inset
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setPadding(dp(16), 0, dp(16), dp(10));
        wrap.setClipChildren(false); // badge + shadow spill past bounds
        wrap.setClipToPadding(false);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackground(glassBg(TAB_BG, glassAlpha(), 32));
        bar.setElevation(dp(12)); // soft float shadow over the list
        bar.setPadding(dp(6), dp(6), dp(6), dp(6));
        bar.setClipChildren(false); // tab badge straddles the icon corner
        bar.setClipToPadding(false);
        String[] names = {"通讯录", "发现", "我"};
        int[] icons = {R.drawable.ic_tab_contacts_outline,
                R.drawable.ic_tab_discover_outline,
                R.drawable.ic_tab_me_outline};
        for (int i = 0; i < 3; i++) {
            final int tab = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER_HORIZONTAL);
            item.setPadding(0, dp(5), 0, dp(4));
            item.setMinimumHeight(dp(52));
            item.setClickable(true);
            item.setFocusable(true);
            item.setContentDescription(names[i]);
            tabItems[i] = item;
            FrameLayout iconWrap = new FrameLayout(this);
            iconWrap.setClipChildren(false);
            iconWrap.setClipToPadding(false);
            item.setClipChildren(false);
            item.setClipToPadding(false);
            ImageView icon = new ImageView(this);
            icon.setImageResource(icons[i]);
            icon.setScaleType(ImageView.ScaleType.CENTER);
            FrameLayout.LayoutParams iconLp =
                    new FrameLayout.LayoutParams(dp(25), dp(25));
            iconLp.gravity = Gravity.CENTER;
            iconWrap.addView(icon, iconLp);
            tabIconWraps[i] = iconWrap;
            if (i == 0) {
                tabBadge = unreadBadge(0, false);
                tabBadge.setVisibility(View.GONE);
                FrameLayout.LayoutParams badgeLp =
                        new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.WRAP_CONTENT, dp(16));
                badgeLp.gravity = Gravity.TOP | Gravity.END;
                badgeLp.setMargins(0, -dp(2), dp(7), 0);
                iconWrap.addView(tabBadge, badgeLp);
            }
            LinearLayout.LayoutParams iconWrapLp =
                    new LinearLayout.LayoutParams(dp(48), dp(28));
            iconWrapLp.gravity = Gravity.CENTER_HORIZONTAL;
            item.addView(iconWrap, iconWrapLp);
            TextView text = label(names[i], 11, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            text.setSingleLine(true);
            text.setIncludeFontPadding(false);
            text.setPadding(0, dp(2), 0, 0);
            item.addView(text, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT));
            tabIcons[i] = icon;
            tabLabels[i] = text;
            item.setOnClickListener(v -> {
                if (tab == currentTab && !inWebView) {
                    // Re-tap: scroll to top only (no rebuild jitter).
                    ScrollView cur = tab == 0 ? contactsScroll
                            : tab == 1 ? discoverScroll : meScroll;
                    if (cur != null) cur.smoothScrollTo(0, 0);
                    return;
                }
                // Paint selection first, build/switch next frame:
                // rebuilding 发现/我 synchronously made taps look dead.
                paintTabSelection(tab);
                v.post(() -> showTab(tab));
            });
            bar.addView(item, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        paintTabSelection(currentTab);
        wrap.addView(bar);
        return wrap;
    }

    private void showTab(int tab) {
        tab = Math.max(0, Math.min(2, tab));
        // Rebuild 发现/我 each visit so counts/storage are never stale,
        // but keep the scroll position.
        if (tabContent != null && tabPages[tab] == null) {
            tabPages[tab] = tab == 1 ? buildDiscoverPage() : buildMePage();
            tabContent.addView(tabPages[tab], new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        } else if (tabContent != null && tab > 0) {
            ScrollView oldScroll = tab == 1 ? discoverScroll : meScroll;
            int scrollY = oldScroll == null ? 0 : oldScroll.getScrollY();
            View old = tabPages[tab];
            int idx = tabContent.indexOfChild(old);
            tabContent.removeView(old);
            tabPages[tab] = tab == 1 ? buildDiscoverPage() : buildMePage();
            tabContent.addView(tabPages[tab], idx, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
            ScrollView newScroll = tab == 1 ? discoverScroll : meScroll;
            if (newScroll != null && scrollY > 0) {
                newScroll.post(() -> newScroll.scrollTo(0, scrollY));
            }
        }
        currentTab = tab;
        if (tab == 0) refreshAllNativeQuota();
        int[] outline = {R.drawable.ic_tab_contacts_outline,
                R.drawable.ic_tab_discover_outline,
                R.drawable.ic_tab_me_outline};
        for (int i = 0; i < 3; i++) {
            // 2.0.5: style every tab even when its page is not built
            // yet -- the old continue left 发现/我 icons un-tinted
            // (black vector) until first visit, invisible in dark mode.
            if (tabPages[i] != null) {
            tabPages[i].setVisibility(i == tab ? View.VISIBLE : View.GONE);
            // No tab-switch animation: instant switch, selected by
            // colour only (same outline glyph).
            tabPages[i].animate().cancel();
            tabPages[i].setAlpha(1f);
            tabPages[i].setTranslationX(0f);
            }
            tabIcons[i].setImageResource(outline[i]);
            tabLabels[i].setTypeface(Typeface.DEFAULT);
            if (tabLabels[i].getParent() instanceof View) {
                ((View) tabLabels[i].getParent()).setContentDescription(
                        tabLabels[i].getText() + (i == tab ? "，已选中" : ""));
            }
        }
        paintTabSelection(tab);
        refreshAll();
    }

    /** Warning bar only when isolation is unsupported; quiet otherwise. */
    private View isolationWarning() {
        TextView t = label("本机 WebView 不支持多配置隔离，已启用 Cookie 隔离回退："
                + "切换账号自动保存/恢复各自登录 Cookie；站点存储仍共享。"
                + "升级 Android System WebView 后可完全隔离", 13, WARN_INK, false);
        t.setBackgroundColor(WARN_BG);
        t.setPadding(dp(16), dp(12), dp(16), dp(12));
        t.setLineSpacing(0, 1.3f);
        return t;
    }

    private boolean matchesFilter(Account a) {
        return searchQuery.isEmpty()
                || Features18.searchScore(searchQuery, displayName(a), a.name,
                        a.platformLabel(), hostOf(a), a.tags, a.note) > 0;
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
        // User-chosen custom avatar wins on every platform; the
        // auto-fetched avatar is Muse-only. Other platforms fall
        // through to their platform app icon (avatarView).
        String file = a.customAvatarFile != null && !a.customAvatarFile.isEmpty()
                ? a.customAvatarFile
                : identitySyncSupported(a) ? a.avatarFile : null;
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
    private final Map<String, Bitmap> platformIconCache = new HashMap<>();
    private final Set<String> platformIconFetching = new HashSet<>();
    // Pending icon consumers (add-account dialog cells). A consumer is
    // only invoked with a real bitmap, so a cell never has to show a
    // blank placeholder tile while a fetch is in flight / failing.
    private final Map<String, java.util.function.Consumer<Bitmap>>
            platformIconTargets = new HashMap<>();

    /** Default avatar for platforms (Hark etc.) is the original app/site
     *  icon. Bundled asset first (assets/platform-icons/<id>.png, one
     *  per platform incl. generated letter tiles for qianwen/wenxin/
     *  custom): the old favicon-only path left ChatGPT/Gemini/Grok/
     *  DeepSeek/豆包/通义千问/文心一言 as blank gray tiles whenever the
     *  host had no apple-touch-icon or the fetch failed. Then the disk
     *  cache, then a one-off network fetch as last resort. */
    private Bitmap platformIcon(Account a) {
        return platformIcon(a.platform);
    }

    private Bitmap platformIcon(String platform) {
        if (platform == null) return null;
        boolean known = false;
        for (String id : PLATFORM_IDS) if (id.equals(platform)) known = true;
        if (!known) return null;
        Bitmap cached = platformIconCache.get(platform);
        if (cached != null && !cached.isRecycled()) return cached;
        try (InputStream in = getAssets().open(
                "platform-icons/" + platform + ".png")) {
            Bitmap bmp = BitmapFactory.decodeStream(in);
            if (bmp != null) {
                platformIconCache.put(platform, bmp);
                return bmp;
            }
        } catch (Exception ignored) { }
        File f = new File(new File(getFilesDir(), "avatars"),
                "platform-" + platform + ".png");
        if (f.exists()) {
            Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath());
            if (bmp != null) {
                platformIconCache.put(platform, bmp);
                return bmp;
            }
        }
        // Custom sites have no canonical host to fetch a favicon from
        // (PLATFORM_URLS holds example.com); letter tile is the fallback.
        if (!"custom".equals(platform)) fetchPlatformIcon(platform);
        return null;
    }

    /** Icon tile for the add-account grid: white backing (platform
     *  icons are designed on white; transparent ones like Hark/Muse
     *  vanish on a dark chip) + hairline so the tile edge reads on the
     *  white PAGE surface in light theme. */
    private ImageView platformIconView(Bitmap bmp) {
        ImageView img = new ImageView(this);
        img.setImageBitmap(bmp);
        img.setScaleType(ImageView.ScaleType.CENTER_CROP);
        img.setBackground(rounded(Color.WHITE, HAIRLINE, 12));
        img.setClipToOutline(true);
        return img;
    }

    private void fetchPlatformIcons() {
        java.util.Set<String> seen = new HashSet<>();
        for (Account a : accounts) {
            if (!"custom".equals(a.platform) && seen.add(a.platform)) {
                platformIcon(a);
            }
        }
    }

    private void fetchPlatformIcon(String platform) {
        if (!platformIconFetching.add(platform)) return;
        String host;
        try {
            host = Uri.parse(PLATFORM_URLS[platformIndex(platform)])
                    .getHost();
        } catch (Exception e) { host = null; }
        if (host == null) { platformIconFetching.remove(platform); return; }
        final String iconHost = host;
        new Thread(() -> {
            Bitmap bmp = null;
            // Prefer a larger touch icon, fall back to favicon.ico.
            String[] urls = {
                    "https://" + iconHost + "/apple-touch-icon.png",
                    "https://" + iconHost + "/favicon.ico"};
            for (String u : urls) {
                try {
                    java.net.HttpURLConnection conn =
                            (java.net.HttpURLConnection)
                                    new java.net.URL(u).openConnection();
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    conn.setRequestProperty("User-Agent",
                            "Mozilla/5.0 (Linux; Android) AppleWebKit/537.36 "
                            + "Chrome/136.0 Mobile Safari/537.36");
                    try (InputStream in = conn.getInputStream()) {
                        bmp = BitmapFactory.decodeStream(in);
                    }
                    if (bmp != null && bmp.getWidth() >= 16) break;
                    bmp = null;
                } catch (Exception ignored) { }
            }
            final Bitmap got = bmp;
            uiHandler.post(() -> {
                platformIconFetching.remove(platform);
                if (got == null) return;
                Bitmap scaled = Bitmap.createScaledBitmap(got, 128, 128, true);
                platformIconCache.put(platform, scaled);
                java.util.function.Consumer<Bitmap> target =
                        platformIconTargets.remove(platform);
                if (target != null) target.accept(scaled);
                new Thread(() -> {
                    try {
                        File dir = new File(getFilesDir(), "avatars");
                        if (!dir.exists()) dir.mkdirs();
                        try (FileOutputStream out = new FileOutputStream(
                                new File(dir, "platform-" + platform + ".png"))) {
                            scaled.compress(Bitmap.CompressFormat.PNG, 100, out);
                        }
                    } catch (Exception ignored) { }
                }).start();
                refreshAll();
            });
        }).start();
    }

    private View avatarView(Account a, int sizeDp) {
        return avatarView(a, sizeDp, a.pinned ? PINNED_BG : PAGE);
    }

    /** ringColor = surface behind the avatar, so the status-dot ring
     *  blends instead of showing a white halo on pinned/canvas rows. */
    private View avatarView(Account a, int sizeDp, int ringColor) {
        FrameLayout holder = new FrameLayout(this);
        holder.setContentDescription(displayName(a) + "的头像");
        Bitmap bmp = avatarBitmap(a);
        boolean platformBmp = false;
        // Original app icon for known platforms; custom-site accounts
        // keep their name initial (more informative than the generic
        // 自 tile, which is only the add-account picker's icon).
        if (bmp == null && !"custom".equals(a.platform)) {
            bmp = platformIcon(a);
            platformBmp = bmp != null;
        }
        if (bmp != null) {
            ImageView img = new ImageView(this);
            img.setImageBitmap(bmp);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            // Platform icons are designed on white and several are
            // transparent PNGs (Hark's black mark, Muse's blue M):
            // on the dark CHIP backing they vanished. White tile +
            // hairline in both themes; identity avatars keep CHIP.
            img.setBackground(platformBmp
                    ? rounded(Color.WHITE, HAIRLINE, 8)
                    : rounded(CHIP, 0, 8));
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
            avatar.setBackground(rounded(darken(platformColor(a), 0.25f), 0, 8)); // white initial AA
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

    /** Merged 通讯录 row: avatar + name + platform badge, subtitle is
     *  quota ONLY (no chat preview, no identity-sync/failure text, no
     *  tags/reminder), unread badge straddling the avatar corner. */
    private View friendRow(Account a) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(pressedBg(a.pinned ? PINNED_BG : PAGE, 0));
        row.setPadding(dp(16), dp(11), dp(16), dp(11));
        row.setMinimumHeight(dp(72));
        FrameLayout avatarHolder = (FrameLayout) avatarView(a, 48);
        if (a.unread > 0) {
            TextView badge = unreadBadge(a.unread, false);
            FrameLayout.LayoutParams rdlp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(16));
            rdlp.gravity = Gravity.TOP | Gravity.END;
            rdlp.setMargins(0, -dp(6), -dp(6), 0);
            avatarHolder.setClipChildren(false);
            avatarHolder.setClipToPadding(false);
            row.setClipChildren(false);
            row.setClipToPadding(false);
            avatarHolder.addView(badge, rdlp);
        }
        row.addView(avatarHolder);

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(12), 0, 0, 0);
        LinearLayout nameRow = new LinearLayout(this);
        nameRow.setOrientation(LinearLayout.HORIZONTAL);
        nameRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = label(displayName(a), 17, INK, a.unread > 0);
        name.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        name.setSingleLine(true);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        nameRow.addView(name, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView badge = platformBadge(a);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.setMargins(dp(8), 0, 0, 0);
        nameRow.addView(badge, blp);
        texts.addView(nameRow);
        String subtitle = quotaSubtitle(a);
        TextView sub = label(subtitle, 13,
                !QuotaProbe.isSocialPlatform(a.platform)
                        && QuotaProbe.isWarning(a.quotaText)
                        ? WARN_INK : SECONDARY,
                false);
        sub.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        sub.setSingleLine(true);
        sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
        sub.setPadding(0, dp(3), 0, 0);
        texts.addView(sub);
        row.addView(texts, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        row.setContentDescription(displayName(a) + "，" + a.platformLabel()
                + "，" + subtitle
                + (a.unread > 0 ? "，" + a.unread + " 条未读" : "")
                + (a.pinned ? "，已置顶" : "")
                + "，长按更多操作");
        row.setOnClickListener(v -> showAccount(a.id));
        row.setOnLongClickListener(v -> { accountMenu(a); return true; });
        return row;
    }

    // ------------------------------------------- 通讯录 page (merged)
    // 消息 + 通讯录 in one tab: search, 群聊 entry, then accounts
    // grouped by platform with quota subtitle + unread badge.

    private View buildContactsPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("通讯录", true));
        page.addView(searchRow());
        if (!multiProfile) page.addView(isolationWarning());
        FrameLayout body = new FrameLayout(this);
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        contactsScroll = scroll;
        applyCapsuleClearance(scroll);
        scroll.setFillViewport(true);
        contactsList = new LinearLayout(this);
        contactsList.setOrientation(LinearLayout.VERTICAL);
        contactsList.setBackgroundColor(PAGE);
        scroll.addView(contactsList);
        body.addView(scroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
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
        text.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        text.setSingleLine(true);
        text.setEllipsize(android.text.TextUtils.TruncateAt.END);
        text.setPadding(dp(12), 0, dp(8), 0); // text edge 68 = divider inset
        row.setContentDescription(value == null ? title : title + "，" + value);
        row.addView(text, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (value != null) {
            TextView v = label(value, 14, SECONDARY, false);
            v.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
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

    private String lastContactsSignature;

    /** Everything refreshContacts() renders, as one comparable
     *  string. Quota/profile/reply callbacks that change nothing
     *  visible (the common case) must not tear down and rebuild
     *  every row -- that was list jitter while scrolling/typing. */
    private String contactsSignature() {
        StringBuilder sb = new StringBuilder();
        sb.append(searchQuery).append('|').append(multiProfile)
                .append('|').append(accounts.size()).append('|');
        java.util.List<String> collapsed =
                new ArrayList<>(collapsedGroups);
        Collections.sort(collapsed);
        sb.append(collapsed).append('|');
        java.util.List<String> icons =
                new ArrayList<>(platformIconCache.keySet());
        Collections.sort(icons);
        sb.append(icons);
        for (Account a : accounts) {
            sb.append('\n').append(a.id).append('|').append(a.platform)
                    .append('|').append(displayName(a))
                    .append('|').append(a.name)
                    .append('|').append(a.tags)
                    .append('|').append(a.note)
                    .append('|').append(a.url)
                    .append('|').append(a.pinned ? 1 : 0)
                    .append('|').append(a.unread)
                    .append('|').append(a.lastUsed)
                    .append('|').append(quotaSubtitle(a))
                    .append('|').append(a.quotaText)
                    .append('|').append(a.customAvatarFile)
                    .append('|').append(identitySyncSupported(a)
                            ? a.avatarFile : null)
                    .append('|').append(avatarCacheFile.get(a.id))
                    .append('|').append(liveViews.containsKey(a.id) ? 1 : 0);
        }
        return sb.toString();
    }

    private void refreshContacts() {
        if (contactsList == null) return;
        String signature = contactsSignature();
        if (signature.equals(lastContactsSignature)
                && contactsList.getChildCount() > 0) {
            return; // nothing visible changed: keep the rows
        }
        lastContactsSignature = signature;
        contactsList.removeAllViews();
        contactGroupHeaders.clear();
        boolean searching = !searchQuery.isEmpty();
        if (!searching) {
            // 群聊 entry lives in the merged tab (removed from 发现).
            contactsList.addView(entryRow(R.drawable.ic_group,
                    Color.parseColor("#0F766E"), "群聊",
                    accounts.size() + " 个账号", () -> groupChat()));
            contactsList.addView(entryRow(R.drawable.ic_folder,
                    ACCENT, "从叠号导入", ".maam",
                    () -> promptMaamImport()));
            View gap = new View(this);
            gap.setBackgroundColor(CANVAS);
            contactsList.addView(gap, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(8)));
        }
        int shown = 0;
        for (int g = 0; g < PLATFORM_IDS.length; g++) {
            String platform = PLATFORM_IDS[g];
            List<Account> members = new ArrayList<>();
            int online = 0;
            for (Account a : accounts) {
                if (!platform.equals(a.platform)) continue;
                if (!matchesFilter(a)) continue;
                members.add(a);
                if (liveViews.containsKey(a.id)) online++;
            }
            if (members.isEmpty()
                    && (searching || !"muse".equals(platform))) continue;
            shown += members.size();
            // Pinned first, then most recently used (message feel
            // inside each platform group).
            Collections.sort(members, (x, y) -> {
                if (x.pinned != y.pinned) return x.pinned ? -1 : 1;
                if (x.lastUsed != y.lastUsed) {
                    return Long.compare(y.lastUsed, x.lastUsed);
                }
                return displayName(x).compareTo(displayName(y));
            });
            boolean collapsed = collapsedGroups.contains(platform);
            LinearLayout header = new LinearLayout(this);
            header.setOrientation(LinearLayout.HORIZONTAL);
            header.setGravity(Gravity.CENTER_VERTICAL);
            header.setBackground(pressedBg(CANVAS, 0));
            header.setPadding(dp(16), 0, dp(16), 0);
            header.setMinimumHeight(dp(40));
            // Group header: platform name only, no 好友 wording.
            TextView title = label(PLATFORM_LABELS[g], 13, SECONDARY, true);
            title.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            header.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView count = label(members.size()
                            + (online > 0 ? " · " + online + " 已打开" : ""),
                    12, SECONDARY, false);
            count.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
            header.addView(count);
            ImageView fold = iconView(R.drawable.ic_chevron_right, 18, SECONDARY);
            fold.setRotation(collapsed ? 0 : 90);
            LinearLayout.LayoutParams foldLp =
                    new LinearLayout.LayoutParams(dp(18), dp(18));
            foldLp.setMargins(dp(8), 0, 0, 0);
            header.addView(fold, foldLp);
            header.setContentDescription(PLATFORM_LABELS[g] + "分组，"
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
                    TextView empty = label("暂无账号，点按添加", 14, SECONDARY, false);
                    empty.setBackground(pressedBg(PAGE, 0));
                    empty.setPadding(dp(16), dp(12), dp(16), dp(12));
                    empty.setMinimumHeight(dp(56));
                    empty.setGravity(Gravity.CENTER_VERTICAL);
                    empty.setContentDescription("暂无账号，点按添加账号");
                    empty.setOnClickListener(v -> addFriendMenu());
                    contactsList.addView(empty);
                }
                for (int i = 0; i < members.size(); i++) {
                    contactsList.addView(friendRow(members.get(i)));
                    if (i < members.size() - 1) {
                        contactsList.addView(insetDivider(76));
                    }
                }
            }
            View gap = new View(this);
            gap.setBackgroundColor(CANVAS);
            contactsList.addView(gap, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(8)));
        }
        if (searching && shown == 0) {
            contactsList.addView(emptyState(
                    "没有找到「" + searchQuery + "」", "清除搜索",
                    R.drawable.ic_search,
                    v -> {
                        if (searchInput != null) searchInput.setText("");
                        refreshAll();
                    }));
        }
    }

    // ---------------------------------------------------------- 发现 page

    private TextView countValue(int n) {
        return n > 0 ? label(String.valueOf(n), 14, SECONDARY, false) : null; // match other cell values
    }

    /** 发现 = tools only, one home each: 模板与短语/笔记本/全局搜索/
     *  从叠号导入. 群聊 lives in 通讯录, NAS 同步 in 我; no + here. */
    private View buildDiscoverPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("发现", false));
        ScrollView scroll = new ScrollView(this);
        discoverScroll = scroll;
        applyCapsuleClearance(scroll);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        int promptCount = templates().length() + phrases().length();
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_template, ACCENT, "模板与短语",
                        countValue(promptCount), v -> openPromptLibrary()),
                meCell(R.drawable.ic_note, ACCENT, "笔记本", null,
                        v -> openNotes()),
                meCell(R.drawable.ic_search, ACCENT, "全局搜索", null,
                        v -> globalSearch()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_folder, ACCENT, "从叠号导入",
                        label(".maam", 14, SECONDARY, false),
                        v -> promptMaamImport()),
        }));
        View bottomPad = new View(this);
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
     * 「我」= data overview card (total / logged-in / quota-warning)
     * + slim settings only: 深色模式 / 四端同步 / 后台保活 / 缓存 /
     * 健康检查 / 检查更新. No +, no 字体/排序/诊断/更新日志/许可.
     */
    private View buildMePage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("我", false));
        ScrollView scroll = new ScrollView(this);
        meScroll = scroll;
        applyCapsuleClearance(scroll);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        int loggedIn = 0, notLoggedIn = 0, quotaWarn = 0, unreadTotal = 0;
        java.util.LinkedHashMap<String, Integer> perPlatform =
                new java.util.LinkedHashMap<>();
        for (Account a : accounts) {
            perPlatform.merge(a.platformLabel(), 1, Integer::sum);
            unreadTotal += Math.max(0, a.unread);
            if (isLoggedInEvidence(a)) loggedIn++;
            else if (profileState(a) == LoginState.State.NOT_LOGGED_IN
                    || QuotaProbe.NOT_LOGGED_IN.equals(a.quotaReason)) {
                notLoggedIn++;
            }
            if (!QuotaProbe.isSocialPlatform(a.platform)
                    && QuotaProbe.isWarning(a.quotaText)) quotaWarn++;
        }
        StringBuilder plat = new StringBuilder();
        for (Map.Entry<String, Integer> e : perPlatform.entrySet()) {
            if (plat.length() > 0) plat.append(" · ");
            plat.append(e.getKey()).append(" ×").append(e.getValue());
        }

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(rounded(PAGE, HAIRLINE, 16));
        card.setPadding(dp(20), dp(18), dp(20), dp(18));
        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        cardLp.setMargins(dp(16), dp(12), dp(16), dp(4));
        card.setLayoutParams(cardLp);
        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setOrientation(LinearLayout.HORIZONTAL);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView logo = label("AI", 15, Color.WHITE, true);
        logo.setGravity(Gravity.CENTER);
        logo.setBackground(rounded(PRIMARY, 0, 10));
        titleRow.addView(logo, new LinearLayout.LayoutParams(dp(40), dp(40)));
        LinearLayout titleTexts = new LinearLayout(this);
        titleTexts.setOrientation(LinearLayout.VERTICAL);
        titleTexts.setPadding(dp(12), 0, 0, 0);
        titleTexts.addView(label("AI Pro", 18, INK, true));
        titleRow.addView(titleTexts, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        card.addView(titleRow);

        LinearLayout stats = new LinearLayout(this);
        stats.setOrientation(LinearLayout.HORIZONTAL);
        stats.setPadding(0, dp(18), 0, 0);
        stats.addView(overviewStat(accounts.size(), "账号总数", INK));
        stats.addView(overviewStat(loggedIn, "已登录", ACCENT_TEXT));
        stats.addView(overviewStat(quotaWarn, "额度预警",
                quotaWarn > 0 ? WARN_INK : INK));
        card.addView(stats);
        card.setContentDescription("数据总览：账号总数 " + accounts.size()
                + "，已登录 " + loggedIn + "，额度预警 " + quotaWarn
                + "，点按做健康检查");
        card.setOnClickListener(v -> healthCheck());
        col.addView(card);

        // Cache size stays hidden until the row is tapped (no
        // size clutter / no disk walk on every 我 page build).
        TextView storageVal = label(cacheSizeRevealed ? cacheSizeText : "",
                14, SECONDARY, false);
        if (cacheSizeRevealed) {
            new Thread(() -> {
                String v = storageSummary();
                cacheSizeText = v;
                uiHandler.post(() -> storageVal.setText(v));
            }).start();
        }

        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_moon, ACCENT, "深色模式",
                        null, v ->
                        choiceDialog("深色模式",
                                new String[]{"跟随系统", "浅色", "深色"},
                                themeIndex(), idx -> {
                                    String[] vals = {"system", "light", "dark"};
                                    prefs.edit().putString("theme", vals[idx]).apply();
                                    recreate();
                                })),
                meCell(R.drawable.ic_refresh, ACCENT, "四端同步",
                        null,
                        v -> nasSyncMenu()),
                meCell(R.drawable.ic_broadcast, ACCENT, "后台保活",
                        null,
                        v -> keepAliveMenu()),
                meCell(R.drawable.ic_lock, ACCENT, "自动审批权限",
                        null,
                        v -> autoApproveMenu()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_storage, ACCENT, "缓存与数据",
                        null, v -> cacheMenu(storageVal)),
                meCell(R.drawable.ic_health, ACCENT, "健康检查",
                        null,
                        v -> healthCheck()),
                meCell(R.drawable.ic_update, ACCENT, "检查更新",
                        null,
                        v -> updateManager.checkForUpdates()),
                meCell(R.drawable.ic_info, ACCENT, "崩溃日志",
                        null,
                        v -> showCrashLog()),
        }));
        View bottomPad = new View(this);
        col.addView(bottomPad, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(24)));
        return page;
    }

    /** Crash log viewer （我 → 崩溃日志）: view / copy / clear, so a
     *  闪退 report can include the actual stack instead of guessing. */
    private void showCrashLog() {
        String log = CrashGuard.readLogTail(this, 16000);
        if (log.isEmpty()) log = "暂无崩溃记录。";
        TextView body = label(log, 12, INK, false);
        body.setTextIsSelectable(true);
        body.setPadding(dp(16), dp(8), dp(16), dp(8));
        ScrollView scroll = new ScrollView(this);
        scroll.addView(body);
        final String copy = log;
        dialog().setTitle("崩溃日志")
                .setView(scroll)
                .setPositiveButton("复制日志",
                        (d, w) -> copyText("crash-log", copy))
                .setNeutralButton("清除",
                        (d, w) -> { CrashGuard.clearLog(this);
                                toast("崩溃日志已清除"); showTab(2); })
                .setNegativeButton("关闭", null)
                .show();
    }

    private View overviewStat(int value, String caption, int color) {
        LinearLayout stat = new LinearLayout(this);
        stat.setOrientation(LinearLayout.VERTICAL);
        stat.setGravity(Gravity.CENTER_HORIZONTAL);
        TextView num = label(String.valueOf(value), 24, color, true);
        num.setGravity(Gravity.CENTER);
        stat.addView(num, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView cap = label(caption, 12, SECONDARY, false);
        cap.setGravity(Gravity.CENTER);
        cap.setPadding(0, dp(2), 0, 0);
        stat.addView(cap, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        stat.setLayoutParams(new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return stat;
    }

    /** Logged-in evidence without guessing: confirmed profile state,
     *  a fresh quota OK verdict, or a synced session on record. */
    private boolean isLoggedInEvidence(Account a) {
        LoginState.State st = profileState(a);
        if (st == LoginState.State.SYNCED
                || st == LoginState.State.LOGGED_IN_SYNCING) return true;
        if (QuotaProbe.OK.equals(a.quotaReason)
                && a.quotaCheckedAt > System.currentTimeMillis()
                        - QuotaProbe.STALE_MS) return true;
        return a.sessionLastSyncedAt > 0
                && profileState(a) != LoginState.State.NOT_LOGGED_IN;
    }

    /** 保活 essentials in one place (level/cap/boot/battery/notice). */
    private void keepAliveMenu() {
        showBottomSheet("后台保活 · " + keepAliveLevelLabel()
                        + " · 上限 " + maxLiveWebViews + " 个",
                new String[]{"保活等级：" + keepAliveLevelLabel(),
                        "保活上限：" + maxLiveWebViews + " 个账号",
                        "开机自动保活："
                                + (prefs.getBoolean(KeepAliveService.KEY_BOOT, false)
                                        ? "开" : "关"),
                        "电池优化豁免：" + (batteryExempt() ? "已豁免" : "未豁免"),
                        "通知权限：" + (notificationGranted() ? "已允许" : "未允许")},
                -1,
                new Runnable[]{
                        this::chooseKeepAliveLevel,
                        () -> choiceDialog("后台保活上限",
                                new String[]{"1 个（最省内存）", "2 个（推荐）",
                                        "3 个（切换更快）"},
                                maxLiveWebViews - 1, idx -> {
                                    maxLiveWebViews = idx + 1;
                                    prefs.edit().putInt("keepaliveCap",
                                            maxLiveWebViews).apply();
                                    evictOverflow(activeId);
                                    toast("保活上限已设为 " + maxLiveWebViews
                                            + " 个账号");
                                    showTab(2);
                                }),
                        this::toggleKeepAliveBoot,
                        this::batteryGuidance,
                        this::notificationGuidance,
                });
    }

    /** Cache essentials: clear now / analysis / no-cache toggle.
     *  First tap reveals the size (computed then, not on page
     *  build), then opens the sheet with it. */
    private void cacheMenu(TextView storageVal) {
        if (!cacheSizeRevealed) {
            new Thread(() -> {
                String v = storageSummary();
                cacheSizeText = v;
                cacheSizeRevealed = true;
                uiHandler.post(() -> {
                    storageVal.setText(v);
                    if (activityAlive()) cacheMenu(storageVal);
                });
            }).start();
            return;
        }
        showBottomSheet("缓存与数据 · " + storageVal.getText(),
                new String[]{"清除缓存（不退出登录）", "存储分析",
                        "不保留网页缓存：" + (noWebCache() ? "开" : "关")},
                -1,
                new Runnable[]{
                        () -> {
                            clearWebCacheNow();
                            toast("缓存已清除");
                            new Thread(() -> {
                                String v = storageSummary();
                                cacheSizeText = v;
                                uiHandler.post(() -> storageVal.setText(v));
                            }).start();
                        },
                        () -> storageMenu(storageVal),
                        () -> dialog().setTitle("不保留网页缓存")
                                .setMessage("默认保留适量网页缓存（约 150MB 上限，超限启动时自动清理），"
                                        + "切换/重开账号更快、更稳定；登录状态（Cookie/站点存储）始终保留。"
                                        + "\n\n开启本项后网页不写磁盘缓存，退出/切换账号时清除缓存，"
                                        + "缓存不留在手机上。代价：每次打开页面都要重新下载，"
                                        + "加载稍慢、更耗流量、更容易白屏重试。")
                                .setPositiveButton(noWebCache() ? "关闭" : "开启",
                                        (d, w) -> {
                                            prefs.edit().putBoolean("noWebCache",
                                                    !noWebCache()).apply();
                                            for (WebView view : liveViews.values()) {
                                                applyCacheSettings(view);
                                            }
                                            if (noWebCache()) clearWebCacheNow();
                                            showTab(2);
                                        })
                                .setNegativeButton("取消", null).show(),
                });
    }

    /** Auto-approve in-page tool/permission prompts (叠号
     *  autoApprove): default off, this device only. The watcher
     *  script self-gates by host/prompt shape and never clicks
     *  always-allow or danger prompts (see AutoApprove.java). */
    private boolean autoApproveEnabled() {
        return prefs != null
                && prefs.getBoolean(AutoApprove.PREF_KEY, false);
    }

    private void autoApproveMenu() {
        boolean on = autoApproveEnabled();
        dialog().setTitle("自动审批权限请求")
                .setMessage("当前：" + (on ? "开" : "关")
                        + "\n\n开启后自动允许账号页面里的工具授权"
                        + "（上传/分享/运行/访问等，只点「本次允许」），"
                        + "后台账号不会卡在授权弹窗上。"
                        + "\n\n删除、退出登录、支付、密码、密钥等高危请求"
                        + "不会自动处理，仍需你手动确认；「始终允许」也"
                        + "永远不会自动点。默认关闭，仅本机生效，不随同步开启。")
                .setPositiveButton(on ? "关闭" : "开启", (d, w) -> {
                    boolean next = !autoApproveEnabled();
                    prefs.edit().putBoolean(AutoApprove.PREF_KEY, next)
                            .apply();
                    // Live-apply to open account pages; new pages read
                    // the pref at page-start / document-start.
                    for (WebView view : liveViews.values()) {
                        try {
                            safeEval(view, next
                                    ? AutoApprove.script(true)
                                    : AutoApprove.setScript(false));
                        } catch (Exception ignored) { }
                    }
                    toast(next ? "自动审批已开启" : "自动审批已关闭");
                    showTab(2);
                })
                .setNegativeButton("取消", null).show();
    }

    private String themeLabel() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? "深色" : "light".equals(t) ? "浅色" : "跟随系统";
    }

    private int themeIndex() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? 2 : "light".equals(t) ? 1 : 0;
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
    // Balanced cache: keep enough HTTP/code/GPU cache for fast,
    // stable account switching (zero cache re-downloaded every
    // SPA bundle on every open), but bound the total across all
    // per-account profiles; startup prunes past this cap.
    private static final long WEB_CACHE_AUTO_CLEAN_BYTES = 150L * 1024 * 1024;
    private static final long TEMP_CAP_BYTES = 50L * 1024 * 1024;
    private static final String[] WEB_CACHE_DIR_NAMES = {
            "Cache", "Code Cache", "GPUCache", "DawnCache", "GrShaderCache",
            "ShaderCache", "CacheStorage"};

    /** Zero-cache is opt-in only; default keeps the bounded cache
     *  above. An explicit earlier toggle is still honoured. */
    private boolean noWebCache() {
        return prefs != null && prefBool("noWebCache", false);
    }

    /** LOAD_NO_CACHE only when 不保留网页缓存 is explicitly on;
     *  otherwise LOAD_DEFAULT (normal HTTP caching) so reopening /
     *  switching accounts reuses bundles instead of re-downloading.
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
                        ? "备份含全部账号及其登录状态（Cookie/session，"
                                + "已打开账号的 localStorage 一并包含，"
                                + "另含模板/笔记/设置），"
                                + "用备份密码加密；导入到另一台设备可恢复登录，"
                                + "无需逐个重新登录。Cookie 等同密码："
                                + "备份文件与密码勿泄露，密码丢失无法恢复。"
                                + (multiProfile ? ""
                                        : "\n本机为 Cookie 隔离回退模式：备份会按账号"
                                                + "分别收集登录态（当前账号读共享存储，"
                                                + "其他账号读各自的加密 Cookie 库）。")
                        : "导入会合并备份中的账号（已存在的账号也会更新，"
                                + "不会跳过），并恢复备份里的登录状态"
                                + "（Cookie/session，覆盖本机同账号的旧登录态）；"
                                + "旧版仅账号列表的备份仍可导入，"
                                + "那类备份没有登录态，需重新登录。"
                                + (multiProfile ? ""
                                        : "\n本机为 Cookie 隔离回退模式：各账号登录态"
                                                + "分别写入各自的加密 Cookie 库，打开账号"
                                                + "时自动恢复，不会互相覆盖。"))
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
        flushSaveAccounts();
        if (requestCode == REQ_BACKUP_EXPORT) {
            // Explicit export: the sync plaintext (accounts + quotas
            // + templates/notebook/settings) with sessions for ALL
            // accounts — force-all bypasses the per-account opt-in
            // and the master gate, which only govern background sync.
            // localStorage comes from live views (async, UI thread);
            // cookies are collected on the UI thread too, encryption
            // + file write on a worker thread.
            collectLocalStorage(lsByAccount -> {
                JSONArray sessions = collectSessions(lsByAccount, true);
                int sessionCount = sessions.length();
                new Thread(() -> {
                    try {
                        String plain = buildSyncPlaintext(sessions);
                        String env = encryptBackup(plain, password);
                        try (OutputStream out = getContentResolver()
                                .openOutputStream(uri)) {
                            if (out == null) {
                                throw new java.io.IOException("无法写入");
                            }
                            out.write(env.getBytes(StandardCharsets.UTF_8));
                        }
                        uiHandler.post(() -> {
                            prefs.edit().putLong("lastBackupAt",
                                    System.currentTimeMillis()).apply();
                            toast("加密备份已导出（" + accounts.size()
                                    + " 个账号，含 " + sessionCount
                                    + " 个登录状态）");
                        });
                    } catch (Exception e) {
                        uiHandler.post(() -> toast("备份导出失败："
                                + "无法写入所选文件"));
                    }
                }).start();
            }, true);
            return;
        }
        new Thread(() -> {
            try {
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
                // Current backups carry the sync payload
                // (syncVersion + sessions): merge accounts via
                // the applySync path (existing accounts update,
                // never skipped) and force-apply sessions so
                // login restores cross-device regardless of
                // opt-in/master/newer gates. Legacy accounts-only
                // backups keep the merge below.
                if (root.has("syncVersion")
                        || root.optJSONArray("sessions") != null) {
                    uiHandler.post(() -> applySync(root,
                            root.optLong("updatedAt", 0),
                            false, true));
                    return;
                }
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
                            String name = o.optString("name", "账号").trim();
                            if (name.isEmpty()) name = "账号";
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
                    toast("已导入 " + added + " 个账号"
                            + "（旧版备份不含登录态，需重新登录）");
                });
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
        List<Account> imported = new ArrayList<>();
        int added = 0, updated = 0, skipped = 0;
        int cookieAccounts = 0, cookieCount = 0, proxiesSkipped = 0;
        int proxiesApplied = 0;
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
                        ? mappedLabel(mapped[0]) + " " + (i + 1) : alias;
                nameBySourceKey.put(providerId + ":" + uuid, name);
                String importedProxy = o.optString("proxyUrl", "").trim();
                boolean proxyUsable =
                        MaamImport.isUsableProxy(importedProxy);
                if (!proxyUsable
                        && !o.optString("proxyPoolId", "").isEmpty()) {
                    proxiesSkipped++; // proxy pools not ported
                }
                String id = MaamImport.accountId(providerId, uuid);
                Account a = findAccount(id);
                if (a == null) {
                    a = new Account(id, name, mapped[0], mapped[1]);
                    accounts.add(a);
                    added++;
                } else {
                    a.tags = stripMaamTag(a.tags);
                    if (a.customName == null || a.customName.isEmpty()) {
                        a.name = name;
                    }
                    a.platform = mapped[0];
                    a.url = mapped[1];
                    updated++;
                }
                if (proxyUsable) {
                    a.proxyUrl = importedProxy;
                    proxiesApplied++;
                    // 叠号 v0.9.13 relay / direct-landing; only
                    // plain socks/http relays run here.
                    String rawRelay = o.optString("proxyRelayUrl", "")
                            .trim();
                    if (rawRelay.isEmpty()) {
                        rawRelay = o.optString("proxy_relay_url", "")
                                .trim();
                    }
                    if (!rawRelay.isEmpty()
                            && MaamImport.isUsableProxy(rawRelay)) {
                        a.proxyRelayUrl = rawRelay;
                        a.proxySkipSystemProxy = false;
                    } else if (!rawRelay.isEmpty()) {
                        proxiesSkipped++;
                        a.proxyRelayUrl = "";
                    }
                    if (a.proxyRelayUrl == null
                            || a.proxyRelayUrl.isEmpty()) {
                        a.proxySkipSystemProxy = o.optBoolean(
                                "proxySkipSystemProxy",
                                o.optBoolean("proxy_skip_system_proxy",
                                        false));
                    }
                }
                imported.add(a);
                // 1.9.7: 叠号 payload carries avatarUrl — cache it as the
                // account identity right away (custom avatar wins).
                String maamAvatar = o.optString("avatarUrl", "").trim();
                if (maamAvatar.startsWith("https://")
                        && (a.customAvatarFile == null
                            || a.customAvatarFile.isEmpty())
                        && !hasAvatar(a)) {
                    ProfileIdentity.Candidate cand =
                            new ProfileIdentity.Candidate();
                    cand.source = "maam-import";
                    cand.avatarUrl = maamAvatar;
                    cand.pairedIdentity = true;
                    saveAvatar(a, cand,
                            new ProfileIdentity.Verdict(80, ""),
                            false);
                }
                String quota = o.optString("quotaText",
                        o.optString("quotaLabel", "")).trim();
                if (!quota.isEmpty()) {
                    if (quota.length() > 120) {
                        quota = quota.substring(0, 120);
                    }
                    long importNow = System.currentTimeMillis();
                    boolean existingFreshReal =
                            QuotaProbe.hasRealPercent(a.quotaText)
                            && a.quotaCheckedAt > importNow
                                    - QuotaProbe.STALE_MS;
                    // Imported snapshot is not a live check: it
                    // expires (checkedAt = import time, or the
                    // payload's own older checkedAt) and a live
                    // fresh percent / placeholder rule wins.
                    if (!existingFreshReal
                            && !QuotaProbe.placeholderWouldOverwrite(
                                    a.quotaText, quota)) {
                        a.quotaText = quota;
                        a.quotaResetText = "";
                        long payloadChecked = o.optLong(
                                "quotaCheckedAt", 0);
                        a.quotaCheckedAt = payloadChecked > 0
                                && payloadChecked < importNow
                                ? payloadChecked : importNow;
                        a.quotaAttemptAt = importNow;
                        a.quotaReason = QuotaProbe.NO_SIGNAL;
                        a.quotaSource = "import";
                        a.quotaDetail = "导入快照，等待实时检测";
                    }
                    // Force a live check for imported accounts.
                    lastQuotaCheckAt.remove(a.id);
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
        if (proxiesApplied > 0) {
            msg.append("；").append(proxiesApplied)
                    .append(" 个账号代理已保存（用于额度检测，")
                    .append("WebView 仍走系统网络）");
        }
        if (proxiesSkipped > 0) {
            msg.append("；").append(proxiesSkipped)
                    .append(" 个代理池未应用（安卓未移植代理池）");
        }
        if (skipped > 0) {
            msg.append("；").append(skipped)
                    .append(" 个账号未导入（API/CLI 或未知平台）");
        }
        toast(msg.toString());
        // 1.9.7: auto-fetch identity for imported Muse accounts
        // that still have none (background, one at a time,
        // login-gated; queueImportedIdentity filters platforms).
        queueImportedIdentity(imported);
        // Imported cookies/snapshots: live quota check now (the
        // snapshot expires; it is not a substitute for checking).
        uiHandler.postDelayed(this::refreshAllNativeQuota, 800);
    }

    private final java.util.ArrayDeque<Account> identityQueue =
            new java.util.ArrayDeque<>();
    private boolean identityQueueRunning;

    private void queueImportedIdentity(List<Account> list) {
        for (Account a : list) {
            // Muse only: other platforms never fetch identity and
            // are not warmed up just to probe for an avatar.
            if (!identitySyncSupported(a)) continue;
            if (identityComplete(a)) continue;
            if (!identityQueue.contains(a)) identityQueue.add(a);
        }
        if (!identityQueueRunning) {
            identityQueueRunning = true;
            uiHandler.postDelayed(this::drainIdentityQueue, 1500);
        }
    }

    /** One hidden account view at a time: load home page so the normal
     *  login-gated identity extraction runs, wait, then next. */
    private void drainIdentityQueue() {
        Account a = identityQueue.poll();
        if (a == null) { identityQueueRunning = false; return; }
        if (identityComplete(a) || findAccount(a.id) == null) {
            uiHandler.postDelayed(this::drainIdentityQueue, 300);
            return;
        }
        try {
            WebView w = obtainWebView(a);
            if (w == null) return;
            if (stage != null && w.getParent() != stage) {
                w.setVisibility(View.GONE);
                stage.addView(w, 0, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
            }
            scheduleProfileSync(a);
        } catch (Exception ignored) { }
        // Give extraction time; next account after 20s regardless
        // (identityFetched short-circuits re-runs, opening the account
        // also triggers the same path).
        uiHandler.postDelayed(this::drainIdentityQueue, 20_000);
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
            writeCookie(a, "https://" + host + path,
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
            lastQuotaCheckAt.remove(a.id);
            // Legacy non-active: cookies are in the vault; the live
            // view (if any) must not reload under the active
            // account's shared session. showAccount restores+reloads.
            WebView view = liveViews.get(a.id);
            if (view != null && (!legacyVault() || a.id.equals(activeId))) {
                view.loadUrl(a.homeUrl());
            }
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

    /** Inset grouped card: 16dp page margin, 16dp radius (large step
     *  of the 8/12/16 ladder), hairline dividers at text edge. */
    private View cellGroup(View[] cells) {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackground(rounded(PAGE, 0, 16));
        group.setClipToOutline(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(16), dp(12), dp(16), 0);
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
        ImageView icon = iconView(iconRes, 24, iconColor); // 24dp unified glyph
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(24), dp(24));
        ilp.gravity = Gravity.CENTER;
        iconHolder.addView(icon, ilp);
        cell.addView(iconHolder, new LinearLayout.LayoutParams(dp(32), dp(32)));
        TextView t = label(title, 17, INK, false); // WeChat cell: 17 regular
        t.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        t.setPadding(dp(16), 0, dp(8), 0);
        cell.addView(t, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (valueView != null) {
            valueView.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
            valueView.setSingleLine(true);
            valueView.setEllipsize(android.text.TextUtils.TruncateAt.END);
            valueView.setMaxWidth(dp(160)); // storage summary etc. can't squeeze title
            cell.addView(valueView);
            // Keep a11y description in sync when the value changes in place.
            valueView.addTextChangedListener(new TextWatcher() {
                public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
                public void onTextChanged(CharSequence c, int a, int b, int d) {
                    cell.setContentDescription(c.length() == 0
                            ? title : title + "，" + c);
                }
                public void afterTextChanged(Editable e) { }
            });
        }
        ImageView chevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
        LinearLayout.LayoutParams chLp = new LinearLayout.LayoutParams(dp(20), dp(20));
        chLp.setMargins(dp(8), 0, 0, 0);
        cell.addView(chevron, chLp);
        cell.setContentDescription(valueView != null
                && valueView.getText().length() > 0
                ? title + "，" + valueView.getText() : title);
        cell.setOnClickListener(action);
        return cell;
    }

    private void showIsolationInfo() {
        dialog()
                .setTitle("账号隔离状态")
                .setMessage(multiProfile
                        ? "本机 WebView 支持多配置隔离：每个账号使用独立的 WebView 配置，"
                                + "Cookie 与站点存储互不串号。"
                        : "本机 WebView 不支持多配置隔离，已启用 Cookie 隔离回退"
                                + "（叠号 v0.9.4 同类方案）：切换账号时自动保存并恢复"
                                + "各自的登录 Cookie（加密保存在本机），同平台账号"
                                + "不再串号；localStorage 等站点存储仍共享，"
                                + "个别站点可能仍需重新验证。升级 Android System "
                                + "WebView 后可完全隔离。")
                .setPositiveButton("知道了", null)
                .show();
    }

    private long lastRefreshAllAt;
    private boolean refreshAllQueued;

    /** Rebuild only the visible list (badge/header are cheap).
     *  The old version rebuilt BOTH the message and contacts lists
     *  (every row + avatar view) from ~40 call sites — reply/quota/
     *  profile callbacks while chatting rebuilt hidden lists too.
     *  Rebuilds are at most one per 200ms (trailing): avatar
     *  decodes and per-account quota results land sequentially a
     *  few dozen ms apart and each used to rebuild the whole list.
     *  A refresh after an idle period still runs immediately, so
     *  user actions (pin/delete/rename) feel instant. The hidden
     *  list refreshes when its tab is shown (showTab), and
     *  refreshContacts() itself skips no-op rebuilds by signature. */
    private void refreshAll() {
        long now = System.currentTimeMillis();
        long since = now - lastRefreshAllAt;
        if (since < 200) {
            if (!refreshAllQueued) {
                refreshAllQueued = true;
                uiHandler.postDelayed(() -> {
                    refreshAllQueued = false;
                    refreshAllNow();
                }, 200 - since);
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
        if (!inWebView && currentTab == 0) refreshContacts();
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
                    total > 0 ? "通讯录，" + total + " 条未读" : "通讯录");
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
        ImageView back = iconButton(R.drawable.ic_back, "返回通讯录");
        back.setOnClickListener(v -> exitWebView());
        bar.addView(back);
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.HORIZONTAL);
        titles.setGravity(Gravity.CENTER_VERTICAL);
        titles.setPadding(dp(4), 0, dp(8), 0); // dedup header: back + name + … only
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

        // 1.9.7: no chat bottom bar / bottom ＋ (user asked repeatedly).
        // Upload/tools live in the top-bar … menu (accountMenu prepends
        // 上传与工具 while chatting); the page composer sits at the real
        // bottom. The screen itself absorbs the nav-bar inset so the
        // composer is not covered by the gesture bar.
        webBottomBar = screen;
        return screen;
    }

    private void updateWebHeader() {
        if (webTitle == null) return;
        Account a = findAccount(activeId);
        if (a == null) return;
        // Name only: avatar/platform badge duplicated the page's own
        // top identity (and the list row the user just tapped).
        webTitle.setText(displayName(a));
        webTitle.setContentDescription(displayName(a) + "，" + a.platformLabel()
                + "，点按查看详情");
    }

    private void exitWebView() {
        closeAllPopups();
        inWebView = false;
        // No exit animation (same as entry, 1.9.4): alpha/translation
        // of the full-screen hardware WebView surface over the list
        // underneath composited both layers for 200ms and read as
        // lag/jitter; the contacts rebuild also ran mid-animation.
        webRoot.animate().cancel();
        webRoot.setTranslationX(0);
        webRoot.setAlpha(1f);
        mainRoot.setVisibility(View.VISIBLE);
        webRoot.setVisibility(View.GONE);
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
        // Outer col is the transparent floating margin (insets pad
        // it); inner sheet is the glass surface.
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(Color.TRANSPARENT);
        LinearLayout sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackground(glassBg(TAB_BG, glassAlpha(), 28));
        sheet.setElevation(dp(16));
        sheet.setClipToOutline(true);
        sheet.setPadding(dp(16), 0, dp(16), dp(20));
        col.addView(sheet);
        View handle = sheetGrabber();
        ((LinearLayout.LayoutParams) handle.getLayoutParams())
                .setMargins(0, dp(10), 0, dp(14));
        sheet.addView(handle);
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
                tile.setBackground(glassBg(SEARCH_BG,
                        isDark ? 200 : 215, 16)); // glass tile on glass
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
                item.setBackground(glassRowBg(16));
                item.setOnClickListener(v -> { dialog.dismiss(); actions[idx].run(); });
                grid.addView(item, new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            }
            sheet.addView(grid);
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
        // Floating margins: 12dp sides/bottom + nav/IME clearance.
        applySheetInsets(dialog, col, dp(12), 0, dp(12), dp(12));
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
        if (identitySyncSupported(a)) {
            lastSyncResult.put(a.id, "未登录，登录后自动同步形象");
        }
        setProfileState(a, LoginState.Event.NOT_LOGGED_IN);
        WebView w = identitySyncSupported(a) ? liveViews.get(a.id) : null;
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
        if (!identitySyncSupported(a)) return; // Muse only
        // Fetched once after first login: complete identity is never
        // auto-refetched. A partial identity (e.g. avatar but no name)
        // may retry, throttled to one cycle per 24h after exhaustion.
        if (!force && identityComplete(a)) return;
        if (!force && a.identityFetched
                && System.currentTimeMillis() - a.identityAttemptAt
                        < 24L * 3600 * 1000) return;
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
        if (!identitySyncSupported(a)) {
            toast("仅 Muse 同步形象，其他平台使用平台图标");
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
        if (!identitySyncSupported(a)) return; // Muse only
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
            if (!force && identityComplete(a)) {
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
        if (!identitySyncSupported(a)) return; // Muse only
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
        if (hasCustomAvatar(a)) {
            if (!identityComplete(a)) {
                // Custom avatar kept, but the name half is still
                // missing: retry for the name instead of marking the
                // once-fetch done with a placeholder name.
                retryOrFailProfileSync(a, force,
                        "已保留自定义头像，名字待获取", true);
                return;
            }
            a.identityFetched = true;
            saveAccounts();
            profileSyncAttempts.remove(a.id);
            setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
            lastSyncResult.put(a.id, "已保留自定义头像");
            refreshAll();
            return;
        }
        if (bestAvatar != null && ProfileIdentity.canReplace(
                hasAvatar(a), a.avatarConfidence, bestAvatarVerdict)
                && (force || !hasAvatar(a)
                        || bestAvatarVerdict.score
                                > ProfileIdentity.effectiveExistingConfidence(
                                        true, a.avatarConfidence))) {
            // Equal-confidence candidate + cached avatar: skip the
            // re-download (auto partial-identity retries would loop
            // it); manual refresh (force) still re-saves.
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
            if (!identityComplete(a)) {
                // Avatar cached but name still missing: do NOT mark
                // the once-fetch done (that froze the placeholder
                // name forever); bounded-retry for the name.
                retryOrFailProfileSync(a, force,
                        "头像已获取，名字待获取", true);
                return;
            }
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

    private void retryOrFailProfileSync(Account a, boolean force,
            String reason) {
        retryOrFailProfileSync(a, force, reason, false);
    }

    /**
     * Logged in but identity not ready: backoff retry, then SYNC_FAILED.
     * partial=true means one half (avatar or custom avatar) already
     * resolved and only the name is missing: after the bounded cycle
     * exhausts, stamp identityAttemptAt so auto-retry throttles to
     * 24h instead of re-extracting on every account open forever.
     */
    private void retryOrFailProfileSync(Account a, boolean force,
            String reason, boolean partial) {
        int attempts = (profileSyncAttempts.containsKey(a.id)
                ? profileSyncAttempts.get(a.id) : 0) + 1;
        profileSyncAttempts.put(a.id, attempts);
        if (attempts < LoginState.MAX_ATTEMPTS) {
            lastSyncResult.put(a.id, reason + "，将自动重试");
            setProfileState(a, LoginState.Event.CHECK_STARTED);
            scheduleProfileCheck(a, LoginState.retryDelayMs(attempts), force);
        } else {
            profileSyncAttempts.remove(a.id);
            // Total failure is NOT "fetched once": the next account
            // open / login transition retries automatically. Partial
            // failure stamps the 24h throttle; completeness (not this
            // flag) is what stops auto-fetch for good.
            if (partial && !force) {
                a.identityFetched = true;
                a.identityAttemptAt = System.currentTimeMillis();
            }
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
                    if (identityComplete(a)) a.identityFetched = true;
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
                    if (!identityComplete(a)) {
                        // Avatar saved, name not yet: keep trying for
                        // the name within this bounded cycle instead
                        // of freezing the placeholder name.
                        retryOrFailProfileSync(a, force,
                                "头像已获取，名字待获取", true);
                    }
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
     * last assistant node's text length; a debounced growth burst
     * reports ONE reply. Reset on account open so history rendering
     * never counts.
     */
    private static final String REPLY_WATCH_SCRIPT =
            "(function(){try{"
            + "function sig(){var els=document.querySelectorAll("
            + "'[data-message-author-role=assistant],[class*=assistant i],"
            + "[data-testid*=assistant i]');"
            // Last assistant node only: body.textContent concatenated
            // the WHOLE conversation on every check (long chats =
            // MBs of string building on the page main thread).
            // Streaming growth shows in the last node; a new reply
            // adds a node. No assistant nodes -> body child count
            // as a cheap fallback signal.
            + "var last=els.length?els[els.length-1]:null;"
            + "var t=last?(last.textContent||'').length:"
            + "(document.body?document.body.childElementCount:0);"
            + "return {n:els.length,t:t};}"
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
        // Social platforms have no quota: subtitle is the platform
        // name (desktop parity), never 额度未知 / a stale quota label
        // synced from elsewhere, and no chat content.
        if (QuotaProbe.isSocialPlatform(a.platform)) {
            return a.platformLabel();
        }
        return QuotaProbe.subtitle(a.quotaText, a.quotaResetText,
                a.quotaReason, a.quotaCheckedAt, System.currentTimeMillis());
    }

    /**
     * Quota alert: notify once per account per day per distinct
     * warning text (probe/sync/startup all funnel here, so a warning
     * learned on another end alerts here too). Tap opens the account.
     */
    private void maybeQuotaAlert(Account a) {
        if (a == null || prefs == null
                || QuotaProbe.isSocialPlatform(a.platform)
                || !QuotaProbe.isWarning(a.quotaText)) return;
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
                .format(new Date());
        String key = "quotaAlert_" + a.id;
        String stamp = day + "|" + a.quotaText.trim();
        if (stamp.equals(prefs.getString(key, ""))) return;
        prefs.edit().putString(key, stamp).apply();
        try {
            NotificationManager nm = (NotificationManager)
                    getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                    "aipro_quota", "额度预警",
                    NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("账号额度偏低/已用尽时提醒（每账号每天至多一次）");
            nm.createNotificationChannel(channel);
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(
                            "android.permission.POST_NOTIFICATIONS")
                            != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            Intent open = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("aipro://account/" + Uri.encode(a.id)));
            open.setPackage(getPackageName());
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(this,
                    ("quota-" + a.id).hashCode(), open,
                    PendingIntent.FLAG_UPDATE_CURRENT
                            | PendingIntent.FLAG_IMMUTABLE);
            String reset = a.quotaResetText == null
                    || a.quotaResetText.isEmpty()
                    ? "" : "，" + a.quotaResetText;
            Notification n = new Notification.Builder(this, "aipro_quota")
                    .setSmallIcon(android.R.drawable.ic_dialog_alert)
                    .setContentTitle(displayName(a) + " · "
                            + a.platformLabel() + " 额度预警")
                    .setContentText(a.quotaText.trim() + reset
                            + "。点按打开，可切换其他账号。")
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .build();
            nm.notify(("quota-" + a.id).hashCode(), n);
        } catch (Exception ignored) { }
    }

    private boolean accountNeedsLoginRepair(Account a) {
        return profileState(a) == LoginState.State.NOT_LOGGED_IN
                || QuotaProbe.NOT_LOGGED_IN.equals(a.quotaReason);
    }

    /** One-line health state for the 我 cell. */
    private String healthSummary() {
        int issues = 0;
        for (Account a : accounts) {
            if (accountNeedsLoginRepair(a)) issues++;
            if (!QuotaProbe.isSocialPlatform(a.platform)
                    && QuotaProbe.isWarning(a.quotaText)) issues++;
        }
        if (!nasConfigured()
                || !prefs.getString("syncLastError", "").isEmpty()) issues++;
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF) issues++;
        return issues == 0 ? "正常" : issues + " 项待处理";
    }

    /**
     * Health check across the whole app (generalized, not one
     * symptom): login state, quota warning/staleness, four-end sync
     * config/error/staleness + login-sync coverage, identity gaps,
     * keepalive/battery/notification, isolation. Every issue row is
     * tappable and lands on its repair flow.
     */
    private void healthCheck() {
        List<String> items = new ArrayList<>();
        List<Runnable> actions = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (Account a : accounts) {
            if (accountNeedsLoginRepair(a)) {
                items.add("未登录：" + displayName(a) + " · "
                        + a.platformLabel() + "（点按修复）");
                actions.add(() -> loginRepair(a));
            }
        }
        for (Account a : accounts) {
            if (!QuotaProbe.isSocialPlatform(a.platform)
                    && QuotaProbe.isWarning(a.quotaText)) {
                items.add("额度预警：" + displayName(a) + " · "
                        + quotaSubtitle(a));
                actions.add(() -> showAccount(a.id));
            }
        }
        int quotaStale = 0;
        for (Account a : accounts) {
            if (!QuotaProbe.isSocialPlatform(a.platform)
                    && !accountNeedsLoginRepair(a)
                    && (a.quotaCheckedAt <= 0
                            || now - a.quotaCheckedAt
                                    > QuotaProbe.STALE_MS)) {
                quotaStale++;
            }
        }
        if (quotaStale > 0) {
            items.add("额度待检测：" + quotaStale + " 个账号（点按重新检测）");
            actions.add(() -> {
                lastQuotaCheckAt.clear();
                refreshAllNativeQuota();
                toast("正在重新检测全部账号额度…");
            });
        }
        if (!nasConfigured()) {
            items.add("四端同步未配置：账号/登录/额度无法跨端（点按配置）");
            actions.add(this::nasSettings);
        } else if (!prefs.getString("syncLastError", "").isEmpty()) {
            items.add("四端同步失败：" + prefs.getString("syncLastError", "")
                    + "（点按处理）");
            actions.add(this::nasSyncMenu);
        } else if (now - prefs.getLong("syncLocalUpdatedAt", 0)
                > 24L * 3600 * 1000) {
            items.add("四端同步已超过一天未同步（点按立即同步）");
            actions.add(this::nasSyncNow);
        }
        int loginSyncOff = 0;
        for (Account a : accounts) if (!a.syncLoginState) loginSyncOff++;
        if (nasConfigured() && loginSyncOff > 0) {
            items.add("登录状态未同步：" + loginSyncOff
                    + " 个账号未开启（点按全部开启）");
            actions.add(this::enableAllLoginSync);
        }
        List<Account> identityMissing = new ArrayList<>();
        for (Account a : accounts) {
            if (identitySyncSupported(a)
                    && !identityComplete(a)
                    && !accountNeedsLoginRepair(a)) {
                identityMissing.add(a);
            }
        }
        if (!identityMissing.isEmpty()) {
            items.add("形象待获取：" + identityMissing.size()
                    + " 个账号（点按后台补抓）");
            actions.add(() -> {
                queueImportedIdentity(identityMissing);
                toast("已在后台逐个补抓形象");
            });
        }
        if (keepAliveLevel() == KeepAliveService.LEVEL_OFF) {
            items.add("后台保活已关：后台不检测新回复（点按开启）");
            actions.add(this::chooseKeepAliveLevel);
        } else if (!batteryExempt()) {
            items.add("未豁免电池优化：深度休眠可能延迟检测（点按处理）");
            actions.add(this::batteryGuidance);
        }
        if (!notificationGranted()) {
            items.add("通知未允许：额度预警/新回复提醒不会显示（点按处理）");
            actions.add(this::notificationGuidance);
        }
        if (!multiProfile) {
            items.add("账号隔离为 Cookie 回退模式：站点存储仍共享（点按说明）");
            actions.add(this::showIsolationInfo);
        }
        if (items.isEmpty()) {
            dialog().setTitle("健康检查 · 全部正常")
                    .setMessage("账号 " + accounts.size() + " 个，已登录 "
                            + countLoggedIn() + " 个；额度、四端同步、"
                            + "保活与通知均无待处理项。")
                    .setPositiveButton("知道了", null)
                    .setNeutralButton("重新检测额度", (d, w) -> {
                        lastQuotaCheckAt.clear();
                        refreshAllNativeQuota();
                    })
                    .show();
            return;
        }
        items.add("重新检测全部额度");
        actions.add(() -> {
            lastQuotaCheckAt.clear();
            refreshAllNativeQuota();
            toast("正在重新检测全部账号额度…");
        });
        items.add("额度诊断（点按复制）");
        actions.add(() -> copyQuotaDiagnostics(null));
        showBottomSheet("健康检查 · " + (items.size() - 2) + " 项待处理",
                items.toArray(new String[0]), -1,
                actions.toArray(new Runnable[0]));
    }

    private int countLoggedIn() {
        int n = 0;
        for (Account a : accounts) if (isLoggedInEvidence(a)) n++;
        return n;
    }

    /** Enable login-state sync for every account (confirm first). */
    private void enableAllLoginSync() {
        dialog().setTitle("全部开启登录状态同步？")
                .setMessage("开启后，全部账号的 Cookie 将随加密的同步文件"
                        + "传输到你的其他设备（安卓/Windows/mac/飞牛），"
                        + "免重新登录。\n\nCookie 等同密码：同步密码勿泄露，"
                        + "NAS 勿映射公网。")
                .setPositiveButton("全部开启并同步", (d, w) -> {
                    for (Account a : accounts) a.syncLoginState = true;
                    saveAccounts();
                    touchSync();
                    nasSyncNow();
                })
                .setNegativeButton("取消", null)
                .show();
    }

    /**
     * Login repair flow for one account, in order of least effort:
     * restore from four-end sync, open the login page, import cookies
     * from a real browser, or re-detect. Also reachable from the
     * account long-press menu for any account.
     */
    private void loginRepair(Account a) {
        List<String> items = new ArrayList<>();
        List<Runnable> actions = new ArrayList<>();
        items.add("从四端同步恢复登录"
                + (a.syncLoginState ? "" : "（将开启该账号登录同步）"));
        actions.add(() -> {
            if (!nasConfigured()) {
                toast("还没配置四端同步，先填地址、令牌和同步密码");
                nasSettings();
                return;
            }
            a.syncLoginState = true;
            saveAccounts();
            nasSyncNow();
            toast("同步完成后打开该账号即已登录（其他端需已开启并同步过）");
        });
        items.add("打开登录页重新登录");
        actions.add(() -> showAccount(a.id));
        items.add("导入 Cookie 登录（真实浏览器）");
        actions.add(() -> promptCookieImport(a));
        items.add("重新检测登录与额度");
        actions.add(() -> {
            lastQuotaCheckAt.remove(a.id);
            refreshAllNativeQuota();
            if (liveViews.containsKey(a.id)) {
                scheduleProfileSync(a);
            }
            toast("正在重新检测…");
        });
        showBottomSheet("登录修复 · " + displayName(a) + " · "
                        + a.platformLabel(),
                items.toArray(new String[0]), -1,
                actions.toArray(new Runnable[0]));
    }

    /** Record a probe verdict; persists + refreshes only on change.
     *  Attempt time moves, success freshness (quotaCheckedAt) does
     *  not: a login/off-host verdict is not a quota check. */
    private void recordQuotaReason(Account a, String reason) {
        String r = QuotaProbe.sanitizeReason(reason);
        a.quotaAttemptAt = System.currentTimeMillis();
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
        // Social platforms have no quota signal to probe; probing
        // their pages would only risk stamping a bogus label.
        if (QuotaProbe.isSocialPlatform(a.platform)) return;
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
        // Page-hook first: replay the page's own subscription /
        // billing fetch; the wrapped fetch captures the response
        // and bridges the label back. Native/probe still run as
        // fallback (their failure verdicts must not overwrite a
        // hook success — applyQuotaResult keeps real percents).
        if (QuotaHook.supports(a.platform)
                && (a.proxyUrl == null || a.proxyUrl.trim().isEmpty())) {
            w.evaluateJavascript(
                    "try{window.__aiproTriggerQuota&&"
                    + "window.__aiproTriggerQuota(true);}catch(e){}",
                    null);
        }
        if (nativeFirst) {
            extractQuotaNative(a);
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
    private void extractQuotaNative(Account a) {
        extractQuotaNative(a, "");
    }

    /** {@code repairNote} non-empty marks the single 409-repair retry. */
    private void extractQuotaNative(Account a, String repairNote) {
        // Shared profile without a vault entry: the cookie header
        // would belong to whichever account logged in last.
        if (!canNativeQuota(a)) return;
        if (!nativeQuotaInFlight.add(a.id)) return;
        // Header read AFTER any 409 affinity-cookie expiry, on the
        // UI thread, so the retry cannot replay the stale __vdpl.
        final String header = nativeCookieHeader(a);
        new Thread(() -> {
            NativeQuota.Result res = NativeQuota.fetch(
                    a.platform, header, null, a.proxyUrl,
                    a.proxyRelayUrl);
            uiHandler.post(() -> {
                nativeQuotaInFlight.remove(a.id);
                if (!activityAlive() || findAccount(a.id) == null) return;
                // Native failure -> in-page same-origin fetch
                // fallback when a live view exists (see
                // applyNativeQuotaResult).
                applyNativeQuotaResult(a, res, repairNote);
            });
        }, "aipro-native-quota").start();
    }

    /**
     * Manual refresh (long-press menu): force, bypassing the
     * 15-minute / attempt throttles. Native platforms work for
     * background accounts too; page-only platforms need a live
     * view on the platform host.
     */
    private void manualRefreshQuota(Account a) {
        if (a == null) return;
        if (QuotaProbe.isSocialPlatform(a.platform)) {
            toast(a.platformLabel() + " 是社交平台，不显示额度");
            return;
        }
        if (nativeQuotaInFlight.contains(a.id)) {
            toast("「" + displayName(a) + "」额度检测中…");
            return;
        }
        lastQuotaCheckAt.remove(a.id);
        quotaAttempts.put(a.id, 0);
        Runnable pending = quotaRetryTasks.remove(a.id);
        if (pending != null) uiHandler.removeCallbacks(pending);
        if (NativeQuota.supports(a.platform)) {
            if (!canNativeQuota(a)) {
                toast("打开「" + displayName(a)
                        + "」登录一次后才能检测它的额度");
                return;
            }
            toast("正在刷新「" + displayName(a) + "」额度…");
            extractQuotaNative(a);
            return;
        }
        if (!multiProfile && !a.id.equals(activeId)) {
            toast("本机共享登录状态：打开「" + displayName(a)
                    + "」后才能检测它的额度");
            return;
        }
        WebView live = liveViews.get(a.id);
        if (live != null && onAccountHost(a)
                && !isLoginUrl(a, live.getUrl())) {
            toast("正在刷新「" + displayName(a) + "」额度…");
            live.evaluateJavascript(
                    QuotaProbe.probeScript(a.platform), null);
        } else {
            toast("打开「" + displayName(a) + "」对话后检测额度");
            showAccount(a.id);
        }
    }

    private void scheduleQuotaRetry(Account a, String reason) {
        int attempt = quotaAttempts.getOrDefault(a.id, 0);
        if (!QuotaProbe.shouldRetry(reason, attempt)) return;
        Runnable old = quotaRetryTasks.remove(a.id);
        if (old != null) uiHandler.removeCallbacks(old);
        Runnable task = () -> {
            quotaRetryTasks.remove(a.id);
            quotaAttempts.put(a.id, attempt + 1);
            if (inWebView && a.id.equals(activeId)
                    && liveViews.containsKey(a.id)) {
                extractQuotaAttempt(a, attempt + 1, true);
            } else if (NativeQuota.supports(a.platform)
                    && canNativeQuota(a)) {
                // Background retry for non-active accounts: native
                // cookie-direct fetch needs no WebView, with the
                // in-page same-origin fallback if a keepalive view
                // exists. (Previously retries silently died when
                // the user left the account.)
                extractQuotaNative(a);
            }
        };
        quotaRetryTasks.put(a.id, task);
        uiHandler.postDelayed(task, QuotaProbe.retryDelayMs(attempt));
    }

    private void onQuotaResult(String accountId, String payload) {
        Account a = findAccount(accountId);
        if (a == null || !onAccountHost(a)) return;
        // Shared profile: a background view's probe reads the
        // shared session, which may belong to the active account.
        if (!multiProfile && !accountId.equals(activeId)) return;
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
        boolean found = QuotaProbe.isQuotaLabel(label);
        long now = System.currentTimeMillis();
        a.quotaAttemptAt = now;
        // A failure verdict (native HTTP / probe) must not
        // downgrade a fresh hook/native success from minutes ago:
        // the hook trigger and the native fallback race, and the
        // loser used to flip reason to no_signal over a real label.
        if (!found && QuotaProbe.OK.equals(a.quotaReason)
                && QuotaProbe.isQuotaLabel(a.quotaText)
                && a.quotaCheckedAt > 0
                && now - a.quotaCheckedAt < 900_000) {
            return;
        }
        // 额度充足 placeholder must not overwrite a real percent:
        // keep the precise label + its original success time (so
        // it still expires and rechecks), record the attempt.
        boolean keepReal = found && QuotaProbe.isQuotaLabel(a.quotaText)
                && QuotaProbe.placeholderWouldOverwrite(a.quotaText, label);
        if (keepReal) {
            a.quotaReason = QuotaProbe.OK;
            a.quotaDetail = (detail == null ? "" : detail)
                    + " · 额度充足（保留已检出百分比）";
            Runnable pending = quotaRetryTasks.remove(a.id);
            if (pending != null) uiHandler.removeCallbacks(pending);
            saveAccounts();
            refreshAll();
            return;
        }
        if (found) {
            // ONLY success refreshes freshness + the 15-minute
            // throttle. Failure moves quotaAttemptAt alone, so a
            // stale label still expires on schedule and remote
            // sync cannot propagate a fresh-but-empty snapshot.
            a.quotaCheckedAt = now;
            lastQuotaCheckAt.put(a.id, now);
        }
        // Clear a previously stored mis-captured label (chat preview
        // from the old visible-text scan) instead of letting it
        // linger in subtitle/diagnostics/sync. Its freshness clock
        // goes too: it was never a real reading.
        boolean clearedBadLabel = false;
        if (!found && a.quotaText != null && !a.quotaText.trim().isEmpty()
                && !QuotaProbe.isQuotaLabel(a.quotaText)) {
            a.quotaText = "";
            a.quotaResetText = "";
            a.quotaCheckedAt = 0;
            clearedBadLabel = true;
        }
        String prevReason = a.quotaReason;
        String prevDetail = a.quotaDetail;
        a.quotaReason = found ? QuotaProbe.OK
                : (QuotaProbe.OK.equals(reason)
                                || QuotaProbe.NEVER.equals(reason)
                        ? QuotaProbe.NO_SIGNAL : reason);
        boolean unchangedFailure = !found && !clearedBadLabel
                && a.quotaReason.equals(prevReason)
                && java.util.Objects.equals(prevDetail, detail);
        if (found) a.quotaSource = source;
        a.quotaDetail = detail;
        if (unchangedFailure) {
            // Same verdict as last attempt (sweep retries): attempt
            // time moved in memory; no save/list rebuild churn.
            scheduleQuotaRetry(a, a.quotaReason);
            return;
        }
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
        if (found) {
            maybeQuotaAlert(a);
            touchSync(); // quota snapshot rides the next sync round
        }
        // Clearing a bad stored label must sync too, so other ends
        // drop the mis-captured chat text as well.
        if (clearedBadLabel) touchSync();
        if (!found) scheduleQuotaRetry(a, a.quotaReason);
    }

    /** 我页「额度检测诊断」cell value: coverage + freshest check. */
    private String quotaDiagnosticsSummary() {
        if (accounts.isEmpty()) return "暂无账号";
        int found = 0;
        int total = 0;
        long latest = 0;
        for (Account a : accounts) {
            if (QuotaProbe.isSocialPlatform(a.platform)) continue;
            total++;
            if (QuotaProbe.isQuotaLabel(a.quotaText)
                    && QuotaProbe.OK.equals(a.quotaReason)) found++;
            latest = Math.max(latest, a.quotaCheckedAt);
        }
        if (total == 0) return "社交账号不检测额度";
        String when = latest > 0
                ? " · 最近 " + new SimpleDateFormat("MM-dd HH:mm",
                        Locale.ROOT).format(new Date(latest))
                : " · 尚未检测";
        return found + "/" + total + " 已检出" + when;
    }

    /**
     * One-tap-copy diagnostics: cookie count + NAMES only (never
     * values), endpoint statuses + parse verdict from the last
     * attempt, success vs attempt times. Safe to paste anywhere.
     */
    private String quotaDiagnosticsText(Account only) {
        StringBuilder sb = new StringBuilder();
        sb.append("AI Pro 额度诊断 ").append(APP_VERSION)
          .append(" · 隔离=").append(multiProfile ? "独立配置" : "Cookie隔离回退")
          .append("\n");
        java.util.List<Account> list = only != null
                ? java.util.Collections.singletonList(only) : accounts;
        SimpleDateFormat fmt =
                new SimpleDateFormat("MM-dd HH:mm:ss", Locale.ROOT);
        for (Account a : list) {
            String header;
            try {
                header = NativeQuota.supports(a.platform)
                        ? nativeCookieHeader(a)
                        : cookieManagerFor(a).getCookie(a.homeUrl());
            } catch (Exception e) {
                header = "";
            }
            java.util.List<String> names =
                    NativeQuota.cookieNames(header);
            sb.append("\n· ").append(displayName(a))
              .append("（").append(a.platformLabel()).append("）\n")
              .append("  解析：")
              .append(QuotaProbe.diagnosticsLine(a.quotaText,
                      a.quotaResetText, a.quotaReason, a.quotaSource,
                      "", ""))
              .append("\n  接口/详情：")
              .append(a.quotaDetail == null || a.quotaDetail.isEmpty()
                      ? "（无）" : a.quotaDetail)
              .append("\n  Cookie：").append(names.size()).append(" 个")
              .append(!multiProfile && !a.id.equals(activeId)
                      ? "（Cookie库）" : "")
              .append(names.isEmpty() ? ""
                      : " [" + String.join(", ", names) + "]")
              .append("\n  成功检测：")
              .append(a.quotaCheckedAt > 0
                      ? fmt.format(new Date(a.quotaCheckedAt)) : "从未")
              .append(" · 最近尝试：")
              .append(a.quotaAttemptAt > 0
                      ? fmt.format(new Date(a.quotaAttemptAt)) : "从未")
              .append("\n");
        }
        return sb.toString();
    }

    private void copyQuotaDiagnostics(Account only) {
        copyText("aipro-quota-diagnostics", quotaDiagnosticsText(only));
    }

    /** Per-account last probe result/reason; copy + re-probe. */
    private void showQuotaDiagnostics() {
        if (accounts.isEmpty()) {
            emptyDialog("额度检测诊断", "还没有账号。添加账号并登录后，"
                    + "打开对话会自动检测额度。", null, null);
            return;
        }
        String text = "额度优先用账号自己的 Cookie 直连平台用量接口"
                + "（Muse 订阅接口/Hark 账单汇总），检不到再探页面信号，"
                + "绝不编造。诊断只含 Cookie 名称，不含值。\n"
                + quotaDiagnosticsText(null);
        Account active = findAccount(activeId);
        AlertDialog.Builder b = dialog().setTitle("额度检测诊断")
                .setMessage(text)
                .setNeutralButton("复制诊断",
                        (d, w) -> copyQuotaDiagnostics(null))
                .setNegativeButton("关闭", null);
        if (active != null) {
            b.setPositiveButton("重新检测当前账号",
                    (d, w) -> manualRefreshQuota(active));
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
        safeEval(view, WebCompat.GOOGLE_BLOCK_PROBE_JS);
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
                        + "3. 回 AI Pro，长按该账号 →「登录修复 → 导入 Cookie」粘贴，"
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
        pendingGroupDocs.clear();
        EditText input = formInput("发给 " + selected.size()
                + " 个账号的同一条消息…", true);
        input.setMinLines(3);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView attach = label("附件文档（docx/xlsx/pptx/pdf/txt…）", 13, ACCENT_TEXT, true);
        attach.setGravity(Gravity.CENTER);
        attach.setBackground(rounded(CHIP, 0, 999));
        attach.setPadding(dp(14), dp(9), dp(14), dp(9));
        LinearLayout.LayoutParams attachLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        attachLp.setMargins(0, dp(10), 0, 0);
        attach.setLayoutParams(attachLp);
        attach.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            try {
                startActivityForResult(i, REQ_GROUP_DOC);
            } catch (Exception e) {
                toast("无法打开文件选择器");
            }
        });
        box.addView(attach);
        groupDocStatus = label("", 12, SECONDARY, false);
        groupDocStatus.setPadding(0, dp(8), 0, 0);
        box.addView(groupDocStatus);
        AlertDialog dlg = dialog()
                .setTitle("群聊（" + selected.size() + " 个账号）")
                .setMessage("未打开的账号会自动打开（需已登录）；"
                        + "回复会以未读角标/通知提醒。附件文档在本机提取"
                        + "文本后随消息发送，不上传原文件。")
                .setView(dialogForm(box))
                .setPositiveButton("直接发送", (d, w) -> {
                    String text = DocExtract.promptWithDocuments(
                            input.getText().toString(), pendingGroupDocs);
                    if (text.isEmpty()) { toast("消息不能为空"); return; }
                    groupChatSend(selected, text, true);
                })
                .setNeutralButton("只填入输入框", (d, w) -> {
                    String text = DocExtract.promptWithDocuments(
                            input.getText().toString(), pendingGroupDocs);
                    if (text.isEmpty()) { toast("消息不能为空"); return; }
                    groupChatSend(selected, text, false);
                })
                .setNegativeButton("取消", null)
                .create();
        dlg.setOnDismissListener(d -> {
            pendingGroupDocs.clear();
            groupDocStatus = null;
        });
        dlg.show();
    }

    private void handleGroupDocResult(Intent data) {
        List<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount() && uris.size() < 10; i++) {
                Uri u = data.getClipData().getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }
        if (uris.isEmpty()) return;
        if (groupDocStatus != null) groupDocStatus.setText("正在提取文档…");
        new Thread(() -> {
            List<DocExtract.Doc> added = new ArrayList<>();
            String error = null;
            for (Uri uri : uris) {
                String name = "附件文档";
                try (android.database.Cursor c = getContentResolver().query(
                        uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME},
                        null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        String n = c.getString(0);
                        if (n != null && !n.trim().isEmpty()) name = n.trim();
                    }
                } catch (Exception ignored) { }
                String mime = getContentResolver().getType(uri);
                // octet-stream / undeclared types pass the gate:
                // DocExtract routes by sniffed bytes （叠号 v0.9.15),
                // so a renamed doc still extracts and real media
                // comes back unextracted instead of misparsed.
                String mimeNorm = mime == null ? ""
                        : mime.trim().toLowerCase(Locale.ROOT);
                if (!DocExtract.isDocument(name, mime)
                        && !mimeNorm.isEmpty()
                        && !mimeNorm.equals("application/octet-stream")) {
                    error = "「" + name + "」不是支持的文档格式";
                    continue;
                }
                try (java.io.InputStream in =
                             getContentResolver().openInputStream(uri)) {
                    if (in == null) { error = "无法读取「" + name + "」"; continue; }
                    java.io.ByteArrayOutputStream buf =
                            new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[8192];
                    int n;
                    boolean oversize = false;
                    while ((n = in.read(chunk)) > 0) {
                        if (buf.size() + n > DocExtract.MAX_BYTES) {
                            oversize = true;
                            break;
                        }
                        buf.write(chunk, 0, n);
                    }
                    if (oversize) {
                        error = "「" + name + "」超过 50MB，未添加";
                        continue;
                    }
                    added.add(new DocExtract.Doc(name,
                            DocExtract.extract(name, mime, buf.toByteArray())));
                } catch (Exception e) {
                    error = "读取「" + name + "」失败";
                }
            }
            String finalError = error;
            uiHandler.post(() -> {
                for (DocExtract.Doc doc : added) {
                    if (pendingGroupDocs.size() < 10) pendingGroupDocs.add(doc);
                }
                if (groupDocStatus != null) {
                    StringBuilder sb = new StringBuilder();
                    for (DocExtract.Doc doc : pendingGroupDocs) {
                        if (sb.length() > 0) sb.append("\n");
                        sb.append(doc.name).append(doc.text != null
                                ? "（" + doc.text.codePointCount(0, doc.text.length()) + "字）"
                                : "（未提取到文本）");
                    }
                    groupDocStatus.setText(sb.toString());
                }
                if (finalError != null) toast(finalError);
            });
        }).start();
    }

    private void groupChatSend(List<Account> selected, String text,
                               boolean send) {
        // 2.0.5 stability: never create/destroy every selected
        // WebView at once (27 accounts = renderer OOM / 闪退).
        // Process sequentially, at most the live cap resident.
        liveCapOverride = Math.max(liveCapOverride,
                Math.min(selected.size(), 4));
        Map<String, String> status = new LinkedHashMap<>();
        for (Account a : selected) status.put(a.id, "等待…");
        toast("群聊" + (send ? "发送" : "填入") + "中（"
                + selected.size() + " 个账号）…");
        groupChatOne(selected, text, send, status, 0, 1);
    }

    private void groupChatOne(List<Account> selected, String text,
                              boolean send, Map<String, String> status,
                              int index, int attempt) {
        if (!activityAlive()) { liveCapOverride = 0; return; }
        if (index >= selected.size()) {
            groupChatResults(selected, status);
            return;
        }
        Account a = selected.get(index);
        boolean wasLive = liveViews.containsKey(a.id);
        WebView view;
        try { view = obtainWebView(a); }
        catch (Throwable t) {
            CrashGuard.record(this, "group-obtain", t);
            view = null;
        }
        if (view == null) {
            status.put(a.id, "页面打开失败");
            groupChatOne(selected, text, send, status, index + 1, 1);
            return;
        }
        status.put(a.id, wasLive ? "发送中…" : "已打开页面，等待加载…");
        final boolean[] done = {false};
        Runnable finish = () -> {
            if (done[0]) return;
            done[0] = true;
            String cur = status.get(a.id);
            boolean fail = cur != null && cur.startsWith("未找到");
            if (fail && attempt < 2) {
                uiHandler.postDelayed(() -> groupChatOne(
                        selected, text, send, status, index, attempt + 1),
                        2500);
            } else {
                groupChatOne(selected, text, send, status, index + 1, 1);
            }
        };
        uiHandler.postDelayed(() -> {
            WebView v = liveViews.get(a.id);
            if (v == null) {
                status.put(a.id, "页面已关闭");
                finish.run();
                return;
            }
            try {
                v.evaluateJavascript(fillComposerJs(text, send), value -> {
                    String r = jsString(value);
                    if ("sent".equals(r)) status.put(a.id, "已发送 ✓");
                    else if ("filled".equals(r)) {
                        status.put(a.id, "已填入输入框");
                    } else if ("filled-nosend".equals(r)) {
                        status.put(a.id, "已填入，未找到发送按钮（请手动发送）");
                    } else {
                        status.put(a.id, "未找到输入框（可能未登录或仍在加载）");
                    }
                    finish.run();
                });
            } catch (Throwable t) {
                status.put(a.id, "页面无响应（可能仍在加载）");
                finish.run();
            }
        }, wasLive ? 300 : 1800);
        // Watchdog: a dead renderer never calls back.
        uiHandler.postDelayed(() -> {
            if (!done[0]) {
                status.put(a.id, "页面无响应（可能仍在加载）");
                finish.run();
            }
        }, 15_000);
    }

    private void groupChatResults(List<Account> selected,
                                  Map<String, String> status) {
        // Temporary cap lift ends with the group round; leaving it set
        // kept every group view live forever (memory/battery).
        liveCapOverride = 0;
        evictOverflow(activeId);
        List<String> items = new ArrayList<>();
        // Compact round summary in the title （叠号 v0.9.3 本轮状态条）:
        // done/total plus manual/blocked counts, no scanning every row.
        int done = 0, manual = 0, blocked = 0;
        for (Account a : selected) {
            String st = status.get(a.id);
            items.add(displayName(a) + " · " + a.platformLabel()
                    + "\n" + st);
            if (st != null && (st.startsWith("已发送") || st.equals("已填入输入框"))) {
                done++;
            } else if (st != null && st.contains("未找到发送按钮")) {
                manual++;
            } else {
                blocked++;
            }
        }
        StringBuilder title = new StringBuilder("群聊结果 · 本轮 ")
                .append(done).append("/").append(selected.size());
        if (manual > 0) title.append(" · ").append(manual).append(" 待手动发送");
        if (blocked > 0) title.append(" · ").append(blocked).append(" 受阻");
        listDialog(title.toString(), items,
                idx -> showAccount(selected.get(idx).id));
    }

    // ---------------------------------------------- custom identity

    private void customIdentityMenu(Account a) {
        boolean hasCustomName = a.customName != null && !a.customName.isEmpty();
        boolean hasCustomAvatar = a.customAvatarFile != null
                && !a.customAvatarFile.isEmpty();
        boolean museIdentity = identitySyncSupported(a);
        showBottomSheet("自定义形象 · " + displayName(a),
                new String[]{
                        hasCustomName ? "修改自定义名称" : "设置自定义名称",
                        hasCustomAvatar ? "更换自定义头像" : "选择自定义头像",
                        museIdentity ? "重新获取自动形象"
                                : "自动形象：平台图标（仅 Muse 同步）",
                        museIdentity ? "恢复自动形象（清除自定义）"
                                : "恢复平台图标（清除自定义）"},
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
                            if (museIdentity) a.identityFetched = false;
                            saveAccounts();
                            refreshAll();
                            toast(museIdentity
                                    ? "已恢复自动形象，打开对话后重新获取"
                                    : "已恢复平台图标");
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
                    String mime = getContentResolver().getType(uri);
                    throw new Exception(DownloadFiles.isHeic("", mime)
                            ? "此设备无法解码 HEIC 图片，请先转成 JPG/PNG"
                            : "图片无法解码");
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
                // Stepped halving downscale (v0.9.5 avatar lesson):
                // sharper than one jump from a large photo to 256.
                Bitmap stepped = square;
                for (int step : DownloadFiles.steppedSizes(side, 256)) {
                    stepped = Bitmap.createScaledBitmap(
                            stepped, step, step, true);
                }
                final Bitmap scaled = stepped;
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
                            + "把同一串令牌粘贴到同步设置里，四端填同一个；忘了令牌就在飞牛"
                            + "「应用设置 → AI Pro 同步」重置一个，再更新四端。"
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
        if (code == 405) {
            return nasServiceMode()
                    ? "NAS 同步服务拒绝了这次请求（HTTP 405）。怎么办：确认地址是 NAS "
                            + "状态页上复制的那个（带 :18787 端口），且飞牛里 AI Pro "
                            + "同步应用是最新版并正在运行。"
                    : "NAS 拒绝写入同步文件（HTTP 405）。怎么办：核对高级设置里的 "
                            + "WebDAV 路径——它应指向一个可写目录（如 /ai-pro/），"
                            + "路径本身若已是目录或账号对该目录没有写权限都会这样；"
                            + "确认飞牛账号对该目录有读写权限后再试。";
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
            "同步密码不正确，解不开 NAS 上的同步文件。怎么办：四端必须填同一个同步密码；"
                    + "如果忘了，只能四端一起改成一个新密码，并在一台设备的高级设置里手动上传覆盖。";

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

    /**
     * Android 16+ (SDK 37) gates LAN access behind the runtime
     * ACCESS_LOCAL_NETWORK permission (叠号 v0.9.1 同类处理）; older
     * systems grant it implicitly. Ask once, in context, when the user
     * opens NAS sync — never at cold start.
     */
    private void ensureLocalNetworkPermission() {
        if (Build.VERSION.SDK_INT >= 37
                && checkSelfPermission("android.permission.ACCESS_LOCAL_NETWORK")
                        != PackageManager.PERMISSION_GRANTED
                && !prefBool("lanPermAsked", false)) {
            prefs.edit().putBoolean("lanPermAsked", true).apply();
            requestPermissions(
                    new String[]{"android.permission.ACCESS_LOCAL_NETWORK"}, 90);
        }
    }

    private void nasSyncMenu() {
        ensureLocalNetworkPermission();
        showBottomSheet("四端同步 · " + nasStatusText(),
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
        TextView tokenHint = label("NAS 状态页首次打开会生成令牌，复制过来；四端填同一个。",
                13, SECONDARY, false);
        tokenHint.setPadding(0, dp(4), 0, 0);
        serviceCol.addView(tokenHint);
        col.addView(serviceCol);

        TextView webdavNote = label("当前用 WebDAV 同步（账号在下方高级设置里）。"
                + "想更省事，可在高级设置切回「NAS 服务」，只需地址 + 令牌 + 同步密码。",
                13, SECONDARY, false);
        webdavNote.setLineSpacing(0, 1.35f);
        col.addView(webdavNote);

        EditText syncPass = formInput("自己定一串 8 位以上，四端填同一个", false);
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
        AlertDialog nasDialog = dialog().setTitle("四端同步设置")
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
                        toast("同步密码至少 8 位：自己定一串 8 位以上，四端填同一个");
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

    /** WebDAV request; credentials only in the Authorization header.
     *  Manual redirects (叠号 v0.9.13 WebDAV import fix): servers
     *  commonly 301/302/307/308 (trailing slash, http->https,
     *  reverse proxy) and the old no-follow code treated the
     *  redirect itself as the result. Follow GET/HEAD and
     *  body-preserving 307/308, max 5 hops; refuse https->http
     *  downgrade; strip Authorization on cross-origin hops. */
    private int webdavOnce(String method, String url, byte[] body,
                       StringBuilder responseOut) throws Exception {
        if (url == null || !(url.regionMatches(true, 0, "https://", 0, 8)
                || url.regionMatches(true, 0, "http://", 0, 7))) {
            throw new Exception("NAS 地址不是 http(s)");
        }
        String user = prefs.getString("nasUser", "");
        String pass = decryptPref("nasPassEnc");
        String auth = "Basic " + Base64.encodeToString(
                (user + ":" + pass).getBytes(StandardCharsets.UTF_8),
                Base64.NO_WRAP);
        String current = url;
        boolean sendAuth = true;
        for (int hop = 0; hop <= 5; hop++) {
            java.net.URL target = new java.net.URL(current);
            java.net.HttpURLConnection conn =
                    (java.net.HttpURLConnection) target.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(10000);
            // Big sync bundles on slow NAS links need >20s
            // (叠号 v0.9.13 raised GET/PUT to 180s).
            conn.setReadTimeout(("GET".equals(method)
                    || "PUT".equals(method)
                    || "POST".equals(method)) ? 180000 : 30000);
            conn.setRequestMethod(method);
            if (sendAuth) conn.setRequestProperty("Authorization", auth);
            conn.setRequestProperty("Depth", "0");
            if (body != null) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = conn.getOutputStream()) {
                    out.write(body);
                }
            }
            int code = conn.getResponseCode();
            String location = conn.getHeaderField("Location");
            boolean redirect = (code == 301 || code == 302 || code == 303
                    || code == 307 || code == 308)
                    && location != null && !location.isEmpty();
            boolean followable = "GET".equals(method)
                    || "HEAD".equals(method) || code == 307 || code == 308;
            if (!redirect || !followable || hop == 5) {
                if (responseOut != null && code >= 200 && code < 300) {
                    try (InputStream in = conn.getInputStream()) {
                        responseOut.append(readAll(in, 16 * 1024 * 1024));
                    }
                }
                conn.disconnect();
                return code;
            }
            java.net.URL next = new java.net.URL(target, location);
            conn.disconnect();
            if ("https".equalsIgnoreCase(target.getProtocol())
                    && "http".equalsIgnoreCase(next.getProtocol())) {
                throw new Exception("同步地址重定向到不安全的 http，已拒绝");
            }
            if (!target.getProtocol().equalsIgnoreCase(next.getProtocol())
                    || !target.getHost().equalsIgnoreCase(next.getHost())
                    || target.getPort() != next.getPort()) {
                sendAuth = false;
            }
            current = next.toString();
        }
        throw new Exception("WebDAV 重定向次数过多");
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
    private JSONObject quotaJson(Account a) throws Exception {
        return new JSONObject()
                .put("text", a.quotaText == null ? "" : a.quotaText)
                .put("resetText",
                        a.quotaResetText == null ? "" : a.quotaResetText)
                .put("reason", a.quotaReason == null ? "" : a.quotaReason)
                .put("source", a.quotaSource == null ? "" : a.quotaSource)
                .put("checkedAt", a.quotaCheckedAt)
                .put("warning", QuotaProbe.isWarning(a.quotaText));
    }

    /**
     * Apply a remote quota snapshot (account.quota, flat account
     * fields, or quotas[] entry): strictly newer checkedAt wins,
     * future-dated (>10min skew) and oversized values are dropped,
     * reason is sanitized, warning is recomputed locally.
     */
    private boolean applyRemoteQuota(Account a, JSONObject q) {
        if (a == null || q == null) return false;
        long checkedAt = q.optLong("checkedAt",
                q.optLong("quotaCheckedAt", 0));
        long now = System.currentTimeMillis();
        String text = q.optString("text",
                q.optString("quotaText", "")).trim();
        String reset = q.optString("resetText",
                q.optString("quotaResetText", "")).trim();
        if (text.length() > 160 || reset.length() > 80) return false;
        // Empty remote snapshot never wipes a local label; a
        // 额度充足 placeholder never overwrites a real percent;
        // strictly newer success timestamp wins.
        if (!QuotaProbe.remoteShouldApply(a.quotaText, a.quotaCheckedAt,
                text, checkedAt, now)) return false;
        a.quotaText = text;
        a.quotaResetText = reset;
        a.quotaReason = QuotaProbe.sanitizeReason(q.optString("reason",
                q.optString("quotaReason", "")));
        String source = q.optString("source",
                q.optString("quotaSource", "")).trim();
        a.quotaSource = source.length() > 32 ? "" : source;
        a.quotaCheckedAt = checkedAt;
        maybeQuotaAlert(a);
        return true;
    }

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
                    .put("syncLoginState", a.syncLoginState)
                    .put("proxyUrl",
                            a.proxyUrl == null ? "" : a.proxyUrl)
                    .put("proxyRelayUrl",
                            a.proxyRelayUrl == null ? "" : a.proxyRelayUrl)
                    .put("proxySkipSystemProxy",
                            a.proxySkipSystemProxy);
            if (a.customName != null && !a.customName.isEmpty()) {
                o.put("customName", a.customName);
            }
            // Four-end (Android/Win/mac/fnOS) identity + quota:
            // syncedName/identityFetched ride the account; quota is
            // {text,resetText,reason,source,checkedAt,warning} here
            // AND in the top-level quotas[] below, so ends that only
            // read one of the two shapes still converge. Newer
            // checkedAt wins on apply; warning is advisory only.
            if (a.syncedName != null && !a.syncedName.isEmpty()) {
                o.put("syncedName", a.syncedName);
            }
            o.put("identityFetched", a.identityFetched);
            o.put("quota", quotaJson(a));
            arr.put(o);
        }
        root.put("accounts", arr);
        JSONArray quotas = new JSONArray();
        for (Account a : accounts) {
            JSONObject q = quotaJson(a);
            q.put("accountId", a.id);
            q.put("platform", a.platform);
            quotas.put(q);
        }
        root.put("quotas", quotas);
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
            // checkedAt advances on every probe; hashing it would
            // re-upload on every auto-sync tick. Text/reason changes
            // still change the signature and sync promptly.
            JSONArray sigAccounts = o.optJSONArray("accounts");
            if (sigAccounts != null) {
                for (int i = 0; i < sigAccounts.length(); i++) {
                    JSONObject ao = sigAccounts.optJSONObject(i);
                    JSONObject qo = ao == null ? null
                            : ao.optJSONObject("quota");
                    if (qo != null) qo.remove("checkedAt");
                }
            }
            JSONArray sigQuotas = o.optJSONArray("quotas");
            if (sigQuotas != null) {
                for (int i = 0; i < sigQuotas.length(); i++) {
                    JSONObject qo = sigQuotas.optJSONObject(i);
                    if (qo != null) qo.remove("checkedAt");
                }
            }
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
        return collectSessions(localStorageByAccount, false);
    }

    /**
     * {@code forceAll} (explicit encrypted-backup export only):
     * collect EVERY account's session, bypassing the per-account
     * opt-in and the master gate — those govern background sync,
     * not a backup the user explicitly asked for. The platform
     * domain filter on the queries below still applies.
     */
    private JSONArray collectSessions(
            Map<String, JSONArray> localStorageByAccount,
            boolean forceAll) {
        JSONArray sessions = new JSONArray();
        if (!forceAll && !sessionSyncGlobal()) return sessions;
        JSONObject meta = sessionMeta();
        boolean metaChanged = false;
        for (Account a : accounts) {
            if (!forceAll && !a.syncLoginState) continue;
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
            // Parent domains first, so a parent-domain cookie seen
            // again at a subdomain query dedupes instead of being
            // exported twice under both domains.
            List<Map.Entry<String, String>> orderedQueries =
                    new ArrayList<>(queries.entrySet());
            orderedQueries.sort((x, y) -> Integer.compare(
                    x.getValue().length(), y.getValue().length()));
            java.util.Set<String> parentExported =
                    new java.util.HashSet<>();
            for (Map.Entry<String, String> q : orderedQueries) {
                String header;
                try {
                    header = cookieHeaderFor(a, q.getKey());
                } catch (Exception e) {
                    continue;
                }
                String queryHost = "";
                try {
                    String h = Uri.parse(q.getKey()).getHost();
                    if (h != null) queryHost = h;
                } catch (Exception ignored) { }
                for (Map.Entry<String, String> pair
                        : SessionSync.parseCookiePairs(header).entrySet()) {
                    String exportDomain = SessionSync.exportDomain(
                            pair.getKey(), q.getValue(), queryHost);
                    if (SessionSync.isParentDomainDuplicate(
                            parentExported, pair.getKey(),
                            pair.getValue(), exportDomain)) {
                        continue;
                    }
                    String key = pair.getKey() + "@" + exportDomain;
                    if (byKey.containsKey(key)) continue;
                    if (byKey.size() >= SessionSync.MAX_COOKIES) break;
                    try {
                        byKey.put(key, new JSONObject()
                                .put("name", pair.getKey())
                                .put("value", pair.getValue())
                                .put("domain", exportDomain)
                                .put("path", "/")
                                .put("secure", true)
                                .put("httpOnly", false));
                    } catch (Exception ignored) { }
                    parentExported.add(pair.getKey() + "="
                            + pair.getValue() + "@" + exportDomain);
                    canonical.add(new String[]{pair.getKey(),
                            pair.getValue(), exportDomain, "/"});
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
        return applySessions(root, outSkipped, false);
    }

    /**
     * {@code forceAll} (explicit encrypted-backup import only):
     * apply every session for a known account — including accounts
     * that already existed locally — bypassing the per-account
     * opt-in, the master gate and the newer-wins check, so a backup
     * restores login cross-device even over a fresher local stamp.
     * The platform-domain filter, expiry and size caps below still
     * apply to every cookie.
     */
    private List<String> applySessions(JSONObject root, int[] outSkipped,
                                       boolean forceAll) {
        List<String> applied = new ArrayList<>();
        List<Account> appliedAccounts = new ArrayList<>();
        JSONArray sessions = root.optJSONArray("sessions");
        if (sessions == null) return applied;
        if (!forceAll && !sessionSyncGlobal()) {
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
            if (a == null || (!forceAll && !a.syncLoginState)) {
                outSkipped[0]++;
                continue;
            }
            long remoteAt = session.optLong("updatedAt", 0);
            JSONObject m = meta.optJSONObject(a.id);
            long localAt = m == null ? 0 : m.optLong("updatedAt", 0);
            if (!forceAll
                    && !SessionSync.shouldApply(localAt, remoteAt)) {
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
                    writeCookie(a, "https://" + host + path,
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
                // Explicit backup import wins now: stamp at least
                // the import time so an older sync payload cannot
                // immediately overwrite the restored login.
                long stampAt = forceAll
                        ? Math.max(remoteAt, System.currentTimeMillis())
                        : remoteAt;
                meta.put(a.id, new JSONObject()
                        .put("updatedAt", stampAt).put("hash", hash)
                        .put("uploadedHash", hash));
                metaChanged = true;
            } catch (Exception ignored) { }
            a.sessionLastSyncedAt = System.currentTimeMillis();
            profileSyncStates.put(a.id, LoginState.State.UNKNOWN);
            applySessionLocalStorage(a, session);
            WebView view = liveViews.get(a.id);
            if (view != null && (!legacyVault() || a.id.equals(activeId))) {
                view.loadUrl(a.homeUrl());
            }
            applied.add(displayName(a));
            appliedAccounts.add(a);
        }
        if (metaChanged) saveSessionMeta(meta);
        if (!appliedAccounts.isEmpty()) {
            // Synced-in sessions must trigger quota: clear the
            // throttle for those accounts and sweep (native fetch
            // reads the just-applied cookies; shared-profile sweep
            // still only checks the active account).
            for (Account a : appliedAccounts) {
                lastQuotaCheckAt.remove(a.id);
                quotaAttempts.put(a.id, 0);
            }
            uiHandler.postDelayed(this::refreshAllNativeQuota, 800);
        }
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
        collectLocalStorage(done, false);
    }

    /** {@code forceAll}: explicit backup export — live views of ALL
     *  accounts, bypassing opt-in/master (domain check below stays). */
    private void collectLocalStorage(
            java.util.function.Consumer<Map<String, JSONArray>> done,
            boolean forceAll) {
        Map<String, JSONArray> out = new HashMap<>();
        List<Account> targets = new ArrayList<>();
        if (forceAll || sessionSyncGlobal()) {
            for (Account a : accounts) {
                if ((forceAll || a.syncLoginState)
                        && liveViews.containsKey(a.id)) {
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
            if (!auto) { toast("请先完成四端同步设置"); nasSettings(); }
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
                    if (!nasServiceMode() && (code == 404
                            || code == 405 || code == 409)) {
                        // Parent chain may not exist yet （叠号
                        // v0.9.14/15): MKCOL every ancestor level
                        // (dav/webdav root mount skipped), ignoring
                        // per-level failures (405/409 = already
                        // there), then retry the PUT once.
                        for (String dir : SessionSync
                                .webdavAncestorDirs(fileUrl)) {
                            try { webdav("MKCOL", dir, null, null); }
                            catch (Exception ignored) { }
                        }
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
        if (!nasConfigured()) { toast("请先完成四端同步设置"); nasSettings(); return; }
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
                    // Login collected after the remote file was
                    // written: merge even on first sync instead of
                    // the download overwriting the fresh login.
                    long newestSessionAt = 0;
                    JSONObject meta = sessionMeta();
                    java.util.Iterator<String> ids = meta.keys();
                    while (ids.hasNext()) {
                        JSONObject m = meta.optJSONObject(ids.next());
                        if (m != null) {
                            newestSessionAt = Math.max(newestSessionAt,
                                    m.optLong("updatedAt", 0));
                        }
                    }
                    int plan = SessionSync.planAutoSync(true, remoteAt,
                            localAt, localChanged || sessionChanged,
                            sessionChanged && newestSessionAt > remoteAt);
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
        applySync(root, remoteAt, preserveLocal, false);
    }

    /**
     * {@code backupImport} (explicit encrypted-backup import): same
     * account/settings merge, but sessions force-apply (login
     * restore for new AND existing accounts), the NAS sync
     * signature/watermark is NOT stamped (a file import is not a
     * sync round), and the toast reports the restored-login count.
     */
    private void applySync(JSONObject root, long remoteAt,
                           boolean preserveLocal, boolean backupImport) {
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
                        a = new Account(id, mappedLabel(remotePlatform), remotePlatform,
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
                    if (o.has("proxyUrl")) {
                        a.proxyUrl = o.optString("proxyUrl", "");
                    }
                    if (o.has("proxyRelayUrl")) {
                        a.proxyRelayUrl = o.optString("proxyRelayUrl", "");
                    }
                    if (o.has("proxySkipSystemProxy")) {
                        a.proxySkipSystemProxy = o.optBoolean(
                                "proxySkipSystemProxy", false)
                                && (a.proxyRelayUrl == null
                                    || a.proxyRelayUrl.isEmpty());
                    }
                    if (o.has("customName")) {
                        a.customName = o.optString("customName", "");
                    }
                    String remoteSynced = o.optString("syncedName", "")
                            .trim();
                    if (identitySyncSupported(a)
                            && !remoteSynced.isEmpty()
                            && remoteSynced.length() <= 64
                            && !remoteSynced.equals(a.syncedName)) {
                        a.syncedName = remoteSynced;
                    }
                    if (identitySyncSupported(a)
                            && o.optBoolean("identityFetched", false)) {
                        a.identityFetched = true;
                    }
                    JSONObject remoteQuota = o.optJSONObject("quota");
                    if (remoteQuota != null) {
                        applyRemoteQuota(a, remoteQuota);
                    } else if (o.has("quotaText")
                            || o.has("quotaCheckedAt")) {
                        applyRemoteQuota(a, o);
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
                            settings.optBoolean("noWebCache", false));
                }
                ed.apply();
            }
            JSONArray remoteQuotas = root.optJSONArray("quotas");
            if (remoteQuotas != null) {
                for (int i = 0; i < remoteQuotas.length(); i++) {
                    JSONObject q = remoteQuotas.optJSONObject(i);
                    if (q == null) continue;
                    Account qa = findAccount(q.optString("accountId", ""));
                    if (qa != null) applyRemoteQuota(qa, q);
                }
            }
            int[] sessionSkipped = {0};
            List<String> sessionsApplied = applySessions(
                    root, sessionSkipped, backupImport);
            saveAccounts();
            if (!backupImport) {
                // On a merge (preserveLocal) the union still has to be
                // uploaded: keep the old signature/watermark so a failed
                // upload is retried instead of looking already-synced.
                // A backup import stamps neither: it is not a sync.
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
            }
            refreshAll();
            if (recreateForSettings && activityAlive()) {
                // Theme/font from another device: rebuild surfaces
                // (state restore lands back on the same tab/account).
                uiHandler.postDelayed(this::recreate, 600);
            }
            syncFeedbackPending = false;
            if (backupImport) {
                toast("备份已导入：新增 " + added + " 个账号，更新 "
                        + updated + " 个，登录态恢复 "
                        + sessionsApplied.size() + " 个"
                        + (sessionsApplied.isEmpty() ? ""
                                : "（" + String.join("、",
                                        sessionsApplied)
                                        + "，打开即已登录）")
                        + (sessionSkipped[0] > 0
                                ? "（" + sessionSkipped[0]
                                        + " 个登录态未恢复：账号不存在"
                                        + "或 Cookie 已失效/域名不符）"
                                : ""));
            } else {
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
            }
        } catch (Exception e) {
            toast(backupImport ? "备份导入失败：文件损坏或格式不对"
                    : "同步失败：" + SYNC_PASSWORD_ERROR);
        } finally {
            applyingSync = false;
        }
    }

    // ------------------------------------------------------- bottom sheet

    /** Floating Liquid Glass bottom sheet: 28dp corners all round,
     *  12dp side/bottom margins, grabber, 56dp rows, cancel as its
     *  own glass capsule apart (叠号 v0.8 pattern, WeChat rows). */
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
        col.setBackgroundColor(Color.TRANSPARENT); // sheet floats
        col.setPadding(0, 0, 0, 0);

        LinearLayout sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackground(glassBg(PAGE, glassAlpha(), 28));
        sheet.setElevation(dp(16));
        sheet.setClipToOutline(true); // rows clip to the glass corners
        sheet.setPadding(0, 0, 0, dp(6));
        sheet.addView(sheetGrabber());
        if (title != null && !title.isEmpty()) {
            TextView t = label(title, 13, SECONDARY, false);
            t.setGravity(Gravity.CENTER);
            t.setMaxLines(2); // long phrase/template titles can't fill the sheet
            t.setEllipsize(android.text.TextUtils.TruncateAt.END);
            t.setLineSpacing(0, 1.3f);
            t.setPadding(dp(16), dp(2), dp(16), dp(6));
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
            row.setBackground(glassRowBg(0));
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
        cancel.setBackground(glassStateBg(PAGE, glassAlpha(), 28));
        cancel.setElevation(dp(12));
        cancel.setClipToOutline(true);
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
        // Floating margins: 12dp sides/bottom + nav/IME clearance.
        applySheetInsets(dialog, col, dp(12), 0, dp(12), dp(12));
        dialog.show();
    }

    /** Platform picker: no search box; compact 4-column grid of bundled
     *  platform app icons (branded letter tile only if an icon asset is
     *  ever missing), grouped 国际 AI/国内 AI/社交/其他. Custom Dialog with its own
     *  rounded PAGE container, title and cancel rows: the previous
     *  AlertDialog setTitle/setNegativeButton rendered as system gray
     *  square bars above/below the grid in both themes. */
    private void addFriendMenu() {
        if (!activityAlive()) return;
        Dialog dialog = new Dialog(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackground(glassBg(PAGE, glassAlpha(), 28));
        col.setClipToOutline(true);
        col.setElevation(dp(16));

        TextView title = label("添加账号", 18, INK, true);
        title.setGravity(Gravity.CENTER_VERTICAL);
        title.setPadding(dp(20), dp(18), dp(20), dp(2));
        col.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView maamBtn = label("从叠号导入（.maam）", 15, Color.WHITE, true);
        maamBtn.setGravity(Gravity.CENTER);
        maamBtn.setMinimumHeight(dp(48));
        maamBtn.setBackground(rounded(ACCENT, 0, 14));
        maamBtn.setContentDescription("从叠号导入 .maam");
        LinearLayout.LayoutParams maamLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        maamLp.setMargins(dp(20), dp(10), dp(20), dp(4));
        maamBtn.setOnClickListener(v -> { dialog.dismiss(); promptMaamImport(); });
        col.addView(maamBtn, maamLp);

        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(dp(12), dp(2), dp(12), dp(12));
        scroll.addView(list);
        col.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                Math.min(dp(540),
                        getResources().getDisplayMetrics().heightPixels * 62 / 100)));
        dialog.setOnDismissListener(d -> platformIconTargets.clear());
        String[][] regions = {{"intl", "国际 AI"}, {"cn", "国内 AI"},
                {"social", "社交"}, {"custom", "其他"}};
        boolean firstRegion = true;
        for (String[] region : regions) {
            TextView h = label(region[1], 13, SECONDARY, true);
            h.setPadding(dp(8), dp(firstRegion ? 8 : 16), dp(8), dp(6));
            firstRegion = false;
            list.addView(h);
            if ("social".equals(region[0])) {
                TextView hint = label(
                        "WhatsApp / Telegram 扫码配对，其余登录后使用；不显示额度",
                        12, TERTIARY, false);
                hint.setPadding(dp(8), 0, dp(8), dp(6));
                list.addView(hint);
            }
            LinearLayout row = null;
            int inRow = 0;
            for (int i = 0; i < PLATFORM_IDS.length; i++) {
                if (!region[0].equals(PLATFORM_REGIONS[i])) continue;
                if (row == null || inRow == 4) {
                    row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    list.addView(row);
                    inRow = 0;
                }
                final int idx = i;
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setGravity(Gravity.CENTER_HORIZONTAL);
                cell.setBackground(glassRowBg(16));
                cell.setPadding(dp(2), dp(8), dp(2), dp(8));
                cell.setMinimumHeight(dp(86));
                cell.setContentDescription("添加" + PLATFORM_LABELS[i] + "账号");
                FrameLayout iconBox = new FrameLayout(this);
                // The icon ImageView is added ONLY once a real bitmap
                // exists; otherwise the branded letter tile shows. The
                // old code always added the ImageView with an opaque
                // CHIP background, so a failed favicon fetch covered
                // the glyph with a blank gray tile.
                Bitmap icon = platformIcon(PLATFORM_IDS[i]);
                if (icon != null) {
                    iconBox.addView(platformIconView(icon),
                            new FrameLayout.LayoutParams(dp(48), dp(48)));
                } else {
                    TextView glyph = label(PLATFORM_GLYPHS[i], 18, Color.WHITE, true);
                    glyph.setGravity(Gravity.CENTER);
                    glyph.setBackground(
                            rounded(darken(PLATFORM_COLORS[i], 0.25f), 0, 12));
                    iconBox.addView(glyph,
                            new FrameLayout.LayoutParams(dp(48), dp(48)));
                    final FrameLayout box = iconBox;
                    platformIconTargets.put(PLATFORM_IDS[i], bmp ->
                            box.addView(platformIconView(bmp),
                                    new FrameLayout.LayoutParams(dp(48), dp(48))));
                }
                cell.addView(iconBox, new LinearLayout.LayoutParams(dp(48), dp(48)));
                TextView name = label(PLATFORM_LABELS[i], 13, INK, false);
                name.setGravity(Gravity.CENTER);
                name.setSingleLine(true);
                name.setEllipsize(android.text.TextUtils.TruncateAt.END);
                name.setPadding(0, dp(6), 0, 0);
                cell.addView(name, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));
                cell.setOnClickListener(v -> {
                    dialog.dismiss();
                    promptAddAccount(PLATFORM_IDS[idx]);
                });
                row.addView(cell, new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                inRow++;
            }
            while (row != null && inRow > 0 && inRow < 4) {
                row.addView(new View(this), new LinearLayout.LayoutParams(
                        0, dp(1), 1f));
                inRow++;
            }
        }

        View divider = hairlineView();
        LinearLayout.LayoutParams dlp =
                (LinearLayout.LayoutParams) divider.getLayoutParams();
        dlp.setMargins(dp(20), 0, dp(20), 0);
        col.addView(divider);

        TextView cancel = label("取消", 16, SECONDARY, true);
        cancel.setContentDescription("取消");
        cancel.setGravity(Gravity.CENTER);
        cancel.setMinimumHeight(dp(52));
        cancel.setPadding(dp(16), dp(8), dp(16), dp(8));
        // Transparent pressed overlay; the container's clipToOutline
        // rounds its bottom corners to the 28dp glass radius.
        cancel.setBackground(glassRowBg(0));
        cancel.setOnClickListener(v -> dialog.dismiss());
        col.addView(cancel, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        dialog.setContentView(col);
        dialog.setCanceledOnTouchOutside(true);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(
                    new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            window.setDimAmount(0.45f);
            window.setGravity(Gravity.CENTER);
            int width = Math.min(dp(400),
                    getResources().getDisplayMetrics().widthPixels - dp(32));
            window.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT);
        }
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
     * Hide Muse's own mobile bottom navigation bar and the
     * avatar image in its top bar (duplicates our chat header;
     * buttons/title in that bar stay). Bottom bar (the icon row
     * under the composer) inside AI Pro: the app already provides
     * navigation, and the bar wastes space / gets clipped. Only on
     * muse.ai hosts. Precise match, never the composer: a fixed
     * element pinned to the viewport bottom, full width, 36-96px
     * tall, containing >=4 icon buttons/links and NO text input.
     * Idempotent; a MutationObserver (throttled) re-hides it when
     * the SPA re-renders, without touching anything else. Perf:
     * the hidden elements are remembered and, while still
     * connected, hide() is a no-op -- previously every streaming
     * mutation burst re-scanned every div with
     * getBoundingClientRect() (forced layout) every 300ms for the
     * whole reply, which is exactly chat lag.
     */
    private static final String MUSE_HIDE_BOTTOM_BAR_SCRIPT =
            "(function(){try{"
            + "if(!/(^|\\.)muse\\.ai$/i.test(location.hostname))return;"
            + "function hide(){try{"
            + "var vh=window.innerHeight,vw=window.innerWidth;"
            + "if(!(window.__aiProBarEl&&window.__aiProBarEl.isConnected)){"
            + "var els=document.querySelectorAll('nav,[role=navigation],div,footer');"
            + "for(var i=0;i<els.length;i++){var el=els[i];"
            + "if(el.dataset&&el.dataset.aiProHidden){window.__aiProBarEl=el;break;}"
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
            + "if(el.dataset)el.dataset.aiProHidden='1';"
            + "window.__aiProBarEl=el;break;}}}"
            + "if(window.__aiProTopEl&&window.__aiProTopEl.isConnected)return;"
            + "var tops=document.querySelectorAll('header,nav,[role=navigation],div');"
            + "for(var k=0;k<tops.length;k++){var bar=tops[k];"
            + "var br=bar.getBoundingClientRect();"
            + "if(br.top>4||br.height<36||br.height>96||br.width<vw*0.8)continue;"
            + "var bcs=getComputedStyle(bar);"
            + "if(bcs.position!=='fixed'&&bcs.position!=='sticky')continue;"
            + "var imgs=bar.querySelectorAll('img');var hid=false;"
            + "for(var m=0;m<imgs.length;m++){var ir=imgs[m].getBoundingClientRect();"
            + "if(ir.width>=18&&ir.width<=52&&ir.height>=18&&ir.height<=52){"
            + "imgs[m].style.setProperty('display','none','important');hid=true;}}"
            + "if(hid)window.__aiProTopEl=bar;"
            + "break;}"
            + "}catch(e){}}"
            + "hide();"
            + "if(!window.__aiProBarWatch){window.__aiProBarWatch=true;"
            + "var t=null;var obs=new MutationObserver(function(){"
            + "if(t)return;t=setTimeout(function(){t=null;hide();},1000);});"
            + "obs.observe(document.documentElement,"
            + "{childList:true,subtree:true});}"
            + "}catch(e){}})();";

    private void injectMuseChrome(WebView view, Account account) {
        if (view == null || account == null) return;
        if (!"muse".equals(account.platform)) return;
        try { safeEval(view, MUSE_HIDE_BOTTOM_BAR_SCRIPT); }
        catch (Exception ignored) { }
    }

    private void injectDarkCss(WebView view) {
        if (!isDark || view == null) return; // light mode untouched
        try { safeEval(view, DARK_CSS_SCRIPT); }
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

    /** Destroy a WebView without ever crashing the caller:
     *  detach, stop, drop JS bridges/clients, then destroy.
     *  (loadUrl("about:blank") right before destroy raced the
     *  renderer on some OEM WebViews.) */
    /** Crash-safe JS injection (叠号 v0.9.12 Android 16 lesson):
     *  evaluateJavascript on a dying renderer can throw. */
    private void safeEval(WebView w, String script) {
        if (w == null) return;
        try { w.evaluateJavascript(script, null); }
        catch (Throwable ignored) { }
    }

    private void destroyWebViewSafely(WebView w) {
        if (w == null) return;
        try {
            if (w.getParent() instanceof ViewGroup) {
                ((ViewGroup) w.getParent()).removeView(w);
            }
        } catch (Throwable ignored) { }
        try { w.stopLoading(); } catch (Throwable ignored) { }
        try { w.removeJavascriptInterface("AiProBridge"); }
        catch (Throwable ignored) { }
        try { w.removeJavascriptInterface("AiProBlockBridge"); }
        catch (Throwable ignored) { }
        try { w.setWebViewClient(null); } catch (Throwable ignored) { }
        try { w.setWebChromeClient(null); } catch (Throwable ignored) { }
        try { w.destroy(); } catch (Throwable ignored) { }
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

        WebView w;
        try {
            w = new WebView(this);
            if (android.os.Build.VERSION.SDK_INT
                    >= android.os.Build.VERSION_CODES.O) {
                try {
                    w.setRendererPriorityPolicy(
                            WebView.RENDERER_PRIORITY_IMPORTANT, false);
                } catch (Throwable ignored) { }
            }
            if (WebViewFeature.isFeatureSupported(
                    WebViewFeature.MULTI_PROFILE)) {
                // Must set the profile before any load.
                WebViewCompat.setProfile(w, profileName(account));
            }
        } catch (Throwable t) {
            // Broken/missing WebView provider or profile store must
            // degrade to "cannot open", never 闪退.
            CrashGuard.record(this, "obtain-webview", t);
            toast("页面引擎暂时不可用，请稍后重试");
            return null;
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
        w.addJavascriptInterface(new DownloadBridge(),
                "AiProDownloadBridge");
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
                safeEval(view, BLOB_DOWNLOAD_SCRIPT);
                // Identity hook is Muse-only; other platforms get
                // no fetch/XHR wrapping at all.
                if (identitySyncSupported(account)) {
                    safeEval(view, IDENTITY_HOOK_SCRIPT);
                }
                // Quota network hook (muse/hark): document-start
                // injection below is primary; this covers WebViews
                // without DOCUMENT_START_SCRIPT and SPA reloads.
                if (QuotaHook.supports(account.platform)) {
                    safeEval(view, QuotaHook.SCRIPT);
                }
                // Auto-approve watcher (opt-in): re-checked per page
                // so toggling needs no view recreation. OAuth popups
                // deliberately get no watcher.
                if (autoApproveEnabled()) {
                    safeEval(view, 
                            AutoApprove.script(true));
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Persist this profile's cookies now (login / verification
                // clearance) instead of hoping for a clean shutdown.
                try { cookieManagerFor(account).flush(); }
                catch (Exception ignored) { }
                injectDarkCss(view); // head/body now exist for sure
                // Watcher re-inject (install-once + scan): covers
                // page-start injection landing in the previous doc.
                if (autoApproveEnabled()) {
                    safeEval(view, 
                            AutoApprove.script(true));
                }
                injectMuseChrome(view, account);
                persistLiveSession();
                if (webProgress != null && account.id.equals(activeId)) {
                    webProgress.setVisibility(View.GONE);
                }
                // Navigation only schedules a login CHECK; avatar/name
                // fetch waits for a logged_in verdict (guest pages share
                // the app URL, so URL alone never proves login).
                safeEval(view, REPLY_WATCH_SCRIPT);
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
                if (isLoginUrl(account, url)) {
                    applyNotLoggedIn(account);
                    recordQuotaReason(account, QuotaProbe.NOT_LOGGED_IN);
                } else {
                    scheduleProfileSync(account);
                    // SPA login must trigger quota too (previously
                    // only onPageFinished did, so an in-page login
                    // left 额度未知 until reopen). A prior
                    // not-logged-in verdict clears the attempt
                    // cooldown so the fresh session checks now;
                    // ordinary SPA routes stay throttled inside.
                    if (QuotaProbe.NOT_LOGGED_IN.equals(
                            account.quotaReason)) {
                        lastQuotaCheckAt.remove(account.id);
                        quotaAttempts.put(account.id, 0);
                    }
                    uiHandler.postDelayed(
                            () -> extractQuota(account), 1500);
                }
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
                // accounts alive. If the user was looking at it,
                // recreate once automatically (bounded: repeated
                // deaths in a minute fall back to the list instead of
                // a recreate-crash loop).
                boolean wasActive = inWebView
                        && account.id.equals(activeId);
                CrashGuard.recordEvent(MainActivity.this,
                        "renderer-gone account=" + account.id
                        + " crashed=" + detail.didCrash()
                        + " active=" + wasActive);
                liveViews.remove(account.id);
                destroyWebViewSafely(view);
                persistLiveSession();
                applyKeepAlive();
                long now = System.currentTimeMillis();
                long last = rendererGoneAt.getOrDefault(account.id, 0L);
                int count = now - last < 60_000
                        ? rendererGoneCount.getOrDefault(account.id, 0) + 1
                        : 1;
                rendererGoneAt.put(account.id, now);
                rendererGoneCount.put(account.id, count);
                if (wasActive && count <= 2 && activityAlive()) {
                    toast("「" + displayName(account) + "」页面正在恢复…");
                    uiHandler.postDelayed(() -> {
                        if (activityAlive() && inWebView
                                && account.id.equals(activeId)) {
                            try { showAccount(account.id); }
                            catch (Throwable t) {
                                CrashGuard.record(MainActivity.this,
                                        "renderer-recover", t);
                                exitWebView();
                            }
                        }
                    }, 400);
                } else {
                    if (wasActive) exitWebView();
                    toast("「" + displayName(account)
                            + "」页面进程已恢复，点开即可重新加载");
                }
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
                if (webProgress.getProgress() != newProgress) {
                    webProgress.setProgress(newProgress);
                }
                int vis = newProgress >= 100 ? View.GONE : View.VISIBLE;
                if (webProgress.getVisibility() != vis) {
                    webProgress.setVisibility(vis);
                    // Front only on show, not every progress tick
                    // (bringChildToFront churned layout/draw order).
                    if (vis == View.VISIBLE
                            && webProgress.getParent() == stage) {
                        stage.bringChildToFront(webProgress);
                    }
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
                if (identitySyncSupported(account)) {
                    WebViewCompat.addDocumentStartJavaScript(w,
                            IDENTITY_HOOK_SCRIPT,
                            Collections.singleton("*"));
                }
                if (QuotaHook.supports(account.platform)) {
                    WebViewCompat.addDocumentStartJavaScript(w,
                            QuotaHook.SCRIPT,
                            Collections.singleton("*"));
                }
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
        // Attach BEFORE loadUrl at full size: loading detached gave
        // a 0x0 viewport layout then a full-screen relayout+rescale
        // on attach (the content-pop/scale jump in the video).
        if (stage != null && w.getParent() == null) {
            w.setVisibility(View.GONE);
            stage.addView(w, 0, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        }
        // Hidden renderers are waivable: system may reclaim them
        // under memory pressure instead of killing the process.
        try {
            boolean fg = inWebView && account.id.equals(activeId);
            w.setRendererPriorityPolicy(fg
                    ? WebView.RENDERER_PRIORITY_IMPORTANT
                    : WebView.RENDERER_PRIORITY_WAIVED, !fg);
        } catch (Exception ignored) { }
        String target = restoreUrl != null
                && (restoreUrl.startsWith("https://")
                    || restoreUrl.startsWith("http://"))
                && !isLoginUrl(account, restoreUrl)
                ? restoreUrl : account.homeUrl();
        // Legacy vault: a background view for a same-domain account
        // would load under the ACTIVE account's cookies and could
        // fetch its identity/quota as this account. Defer the load;
        // showAccount swaps cookies and reloads on open.
        Account activeAcct = findAccount(activeId);
        boolean deferLegacyLoad = legacyVault()
                && !account.id.equals(activeId) && activeAcct != null
                && LegacyCookieVault.domainsOverlap(
                        allowedCookieDomains(activeAcct),
                        allowedCookieDomains(account));
        if (!deferLegacyLoad) w.loadUrl(target);
        persistLiveSession();
        applyKeepAlive();
        return w;
    }



    // ------------------------------------------- blob/data downloads
    // Upstream v0.9.5 lesson: pages that generate files in-page
    // (blob:/data: anchors with download attr) cannot go through
    // DownloadManager. A page script streams the blob in base64
    // chunks to this bridge; Java caps, sanitizes and saves via
    // MediaStore (images to Pictures/AI Pro gallery, rest Downloads).
    private static final class BlobDownload {
        String name; String mime; java.io.File file; long bytes;
    }
    private final java.util.Map<String, BlobDownload> blobDownloads =
            new java.util.HashMap<>();

    private final class DownloadBridge {
        @JavascriptInterface
        public void begin(String token, String name, String mime) {
            if (token == null || token.length() > 64) return;
            synchronized (blobDownloads) {
                if (blobDownloads.size() >= 4) return;
                try {
                    java.io.File dir = new java.io.File(
                            getCacheDir(), "blob-downloads");
                    if (!dir.exists()) dir.mkdirs();
                    BlobDownload d = new BlobDownload();
                    d.name = DownloadFiles.sanitizeFilename(name, mime);
                    // Absent/octet-stream blob types re-derive from
                    // the extension so images still reach the gallery.
                    d.mime = DownloadFiles.normalizeMime(d.name, mime);
                    d.file = java.io.File.createTempFile(
                            "dl-", ".part", dir);
                    blobDownloads.put(token, d);
                } catch (Exception ignored) { }
            }
        }
        @JavascriptInterface
        public void chunk(String token, String base64) {
            BlobDownload d;
            synchronized (blobDownloads) { d = blobDownloads.get(token); }
            if (d == null || base64 == null || base64.length() > 600_000) {
                fail(token, "下载数据异常");
                return;
            }
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                synchronized (d) {
                    if (d.bytes + bytes.length
                            > DownloadFiles.MAX_BLOB_BYTES) {
                        throw new Exception("文件超过 64MB 上限");
                    }
                    try (java.io.FileOutputStream out =
                                 new java.io.FileOutputStream(d.file, true)) {
                        out.write(bytes);
                    }
                    d.bytes += bytes.length;
                }
            } catch (Exception e) {
                fail(token, e.getMessage());
            }
        }
        @JavascriptInterface
        public void finish(String token) {
            BlobDownload d;
            synchronized (blobDownloads) {
                d = blobDownloads.remove(token);
            }
            if (d == null) return;
            new Thread(() -> saveBlobDownload(d)).start();
        }
        @JavascriptInterface
        public void fail(String token, String message) {
            BlobDownload d;
            synchronized (blobDownloads) {
                d = blobDownloads.remove(token);
            }
            if (d != null) {
                try { d.file.delete(); } catch (Exception ignored) { }
            }
            uiHandler.post(() -> toast("下载失败："
                    + (message == null || message.isEmpty()
                            ? "页面未能提供文件" : message)));
        }
    }

    private void saveBlobDownload(BlobDownload d) {
        try {
            // Images -> Pictures/AI Pro, video -> Movies/AI Pro,
            // audio -> Music/AI Pro (upstream v0.9.8 video-gallery
            // lesson); gallery insert failure falls back to
            // Downloads instead of losing the file.
            // Magic sniff (叠号 v0.9.13): octet-stream blobs that
            // are really png/mp4 must still reach the gallery.
            if ("application/octet-stream".equals(d.mime)) {
                try (java.io.FileInputStream in =
                             new java.io.FileInputStream(d.file)) {
                    byte[] head = new byte[16];
                    int n = in.read(head);
                    if (n > 0) {
                        String sniffed = DownloadFiles.sniffMime(
                                java.util.Arrays.copyOf(head, n));
                        if (sniffed != null) {
                            d.mime = sniffed;
                            d.name = DownloadFiles.sanitizeFilename(
                                    d.name, sniffed);
                        }
                    }
                } catch (Exception ignored) { }
            }
            int kind = DownloadFiles.galleryKind(d.mime);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                android.net.Uri uri = null;
                String savedWhere = null;
                if (kind != DownloadFiles.GALLERY_NONE) {
                    ContentValues values = new ContentValues();
                    android.net.Uri collection;
                    if (kind == DownloadFiles.GALLERY_VIDEO) {
                        values.put(MediaStore.Video.Media.DISPLAY_NAME, d.name);
                        values.put(MediaStore.Video.Media.MIME_TYPE, d.mime);
                        values.put(MediaStore.Video.Media.RELATIVE_PATH,
                                Environment.DIRECTORY_MOVIES + "/AI Pro");
                        values.put(MediaStore.Video.Media.IS_PENDING, 1);
                        collection = MediaStore.Video.Media.getContentUri(
                                MediaStore.VOLUME_EXTERNAL_PRIMARY);
                        savedWhere = "已保存到相册 Movies/AI Pro：";
                    } else if (kind == DownloadFiles.GALLERY_AUDIO) {
                        values.put(MediaStore.Audio.Media.DISPLAY_NAME, d.name);
                        values.put(MediaStore.Audio.Media.MIME_TYPE, d.mime);
                        values.put(MediaStore.Audio.Media.RELATIVE_PATH,
                                Environment.DIRECTORY_MUSIC + "/AI Pro");
                        values.put(MediaStore.Audio.Media.IS_PENDING, 1);
                        collection = MediaStore.Audio.Media.getContentUri(
                                MediaStore.VOLUME_EXTERNAL_PRIMARY);
                        savedWhere = "已保存到音乐 Music/AI Pro：";
                    } else {
                        values.put(MediaStore.Images.Media.DISPLAY_NAME, d.name);
                        values.put(MediaStore.Images.Media.MIME_TYPE, d.mime);
                        values.put(MediaStore.Images.Media.RELATIVE_PATH,
                                Environment.DIRECTORY_PICTURES + "/AI Pro");
                        values.put(MediaStore.Images.Media.IS_PENDING, 1);
                        collection = MediaStore.Images.Media.getContentUri(
                                MediaStore.VOLUME_EXTERNAL_PRIMARY);
                        savedWhere = "已保存到相册 Pictures/AI Pro：";
                    }
                    try {
                        uri = getContentResolver().insert(collection, values);
                    } catch (Exception ignored) { uri = null; }
                    if (uri == null) savedWhere = null;
                }
                if (uri == null) {
                    kind = DownloadFiles.GALLERY_NONE;
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, d.name);
                    values.put(MediaStore.Downloads.MIME_TYPE, d.mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS);
                    values.put(MediaStore.Downloads.IS_PENDING, 1);
                    uri = getContentResolver().insert(
                            MediaStore.Downloads.getContentUri(
                                    MediaStore.VOLUME_EXTERNAL_PRIMARY),
                            values);
                    savedWhere = "已保存到下载目录：";
                }
                if (uri == null) throw new Exception("无法创建下载文件");
                try (java.io.InputStream in =
                             new java.io.FileInputStream(d.file);
                     java.io.OutputStream out = getContentResolver()
                             .openOutputStream(uri, "w")) {
                    if (out == null) throw new Exception("无法写入下载文件");
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                } catch (Exception e) {
                    try { getContentResolver().delete(uri, null, null); }
                    catch (Exception ignored) { }
                    throw e;
                }
                ContentValues done = new ContentValues();
                done.put(kind == DownloadFiles.GALLERY_VIDEO
                        ? MediaStore.Video.Media.IS_PENDING
                        : kind == DownloadFiles.GALLERY_AUDIO
                        ? MediaStore.Audio.Media.IS_PENDING
                        : kind == DownloadFiles.GALLERY_IMAGE
                        ? MediaStore.Images.Media.IS_PENDING
                        : MediaStore.Downloads.IS_PENDING, 0);
                getContentResolver().update(uri, done, null, null);
                final String where = savedWhere;
                uiHandler.post(() -> toast(where + d.name));
            } else {
                java.io.File dir = getExternalFilesDir(
                        Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) dir = new java.io.File(
                        getFilesDir(), "Download");
                if (!dir.exists()) dir.mkdirs();
                java.io.File dest = new java.io.File(dir, d.name);
                try (java.io.InputStream in =
                             new java.io.FileInputStream(d.file);
                     java.io.OutputStream out =
                             new java.io.FileOutputStream(dest)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                uiHandler.post(() -> toast(
                        "已保存到应用下载目录：" + d.name));
            }
        } catch (Exception e) {
            uiHandler.post(() -> toast("下载失败：" + e.getMessage()));
        } finally {
            try { d.file.delete(); } catch (Exception ignored) { }
        }
    }

    private static final String BLOB_DOWNLOAD_SCRIPT =
            "(function(){try{"
            + "if(window.__aiproBlobDl)return;window.__aiproBlobDl=1;"
            + "var recent={};"
            + "function dup(k){var now=Date.now();"
            + "if(recent[k]&&now-recent[k]<1500)return true;"
            + "recent[k]=now;return false;}"
            + "async function stream(url,name){"
            + "var bridge=window.AiProDownloadBridge;if(!bridge)return false;"
            + "if(dup(url+'|'+name))return true;"
            + "var token='dl_'+Date.now()+'_'+Math.random().toString(36).slice(2);"
            + "try{var res=await fetch(url);var blob=await res.blob();"
            + "if(blob.size>67108864){bridge.fail(token,'文件超过 64MB 上限');return true;}"
            + "bridge.begin(token,name||'',blob.type||'');"
            + "var off=0;while(off<blob.size){"
            + "var buf=await blob.slice(off,off+262144).arrayBuffer();"
            + "var bytes=new Uint8Array(buf);var bin='';"
            + "for(var i=0;i<bytes.length;i+=32768){"
            + "bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+32768));}"
            + "bridge.chunk(token,btoa(bin));off+=262144;}"
            + "bridge.finish(token);"
            + "}catch(e){try{bridge.fail(token,String(e&&e.message||e));}catch(_){}}"
            + "return true;}"
            + "function handle(a){try{"
            + "if(!a||!a.href)return false;"
            + "var url=a.href;var isBlob=url.indexOf('blob:')===0;"
            + "var isData=url.indexOf('data:')===0;"
            + "if(!isBlob&&!isData)return false;"
            + "if(!a.hasAttribute('download')&&!isBlob)return false;"
            + "stream(url,a.download||'');return true;"
            + "}catch(e){return false;}}"
            + "document.addEventListener('click',function(e){"
            + "var a=e.target&&e.target.closest?e.target.closest('a'):null;"
            + "if(a&&handle(a)){e.preventDefault();e.stopPropagation();}"
            + "},true);"
            + "var origClick=HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click=function(){"
            + "if(handle(this))return;return origClick.apply(this,arguments);};"
            + "}catch(e){}})();";

    private void handleDownload(Account account, String url,
                                String userAgent, String contentDisposition,
                                String mimeType) {
        try {
            if (url == null || !(url.startsWith("https://")
                    || url.startsWith("http://"))) {
                toast("该下载链接无法直接下载（blob/data 请点页面内的下载按钮）");
                return;
            }
            String guessed = URLUtil.guessFileName(
                    url, contentDisposition, mimeType);
            // Signed URLs often hide the real name in the query
            // while guessFileName falls back to downloadfile.*.
            if (guessed == null || !guessed.contains(".")
                    || guessed.toLowerCase(java.util.Locale.ROOT)
                            .startsWith("downloadfile")) {
                String fromQuery =
                        DownloadFiles.filenameFromUrlQuery(url);
                if (fromQuery != null) guessed = fromQuery;
            }
            String fileName = DownloadFiles.sanitizeFilename(
                    guessed, mimeType);
            DownloadManager.Request req =
                    new DownloadManager.Request(Uri.parse(url));
            req.setMimeType(
                    DownloadFiles.normalizeMime(fileName, mimeType));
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
        if (popupOverlays.size() >= 2) {
            toast("弹窗过多，请先关闭已有弹窗");
            return false;
        }
        WebView popup;
        try {
            popup = new WebView(MainActivity.this);
            if (WebViewFeature.isFeatureSupported(
                    WebViewFeature.MULTI_PROFILE)) {
                WebViewCompat.setProfile(popup, profileName(account));
            }
        } catch (Throwable t) {
            CrashGuard.record(this, "popup-obtain", t);
            return false;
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
        // Same quota bridge/hook as the main view: a billing or
        // subscription response inside a popup still counts.
        popup.addJavascriptInterface(new ReplyBridge(account.id),
                "AiProBridge");
        popup.addJavascriptInterface(new DownloadBridge(),
                "AiProDownloadBridge");
        try {
            if (QuotaHook.supports(account.platform)
                    && WebViewFeature.isFeatureSupported(
                            WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(popup,
                        QuotaHook.SCRIPT, Collections.singleton("*"));
            }
        } catch (Exception ignored) { }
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
                v.evaluateJavascript(BLOB_DOWNLOAD_SCRIPT, null);
                if (QuotaHook.supports(account.platform)) {
                    v.evaluateJavascript(QuotaHook.SCRIPT, null);
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView v,
                    android.webkit.RenderProcessGoneDetail detail) {
                // Popup renderer died: without this override the
                // platform kills the whole app process （闪退）.
                CrashGuard.recordEvent(MainActivity.this,
                        "popup-renderer-gone account=" + account.id
                        + " crashed=" + detail.didCrash());
                closePopupOverlay(v);
                toast("弹窗页面已恢复，请重新打开");
                return true;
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
        destroyWebViewSafely(popup);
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
                if (!id.equals(keepId) && !id.equals(activeId)) {
                    eldest = id; break;
                }
            }
            if (eldest == null) break;
            WebView w = liveViews.remove(eldest);
            if (w != null) {
                if (noWebCache()) {
                    try { w.clearCache(true); } catch (Throwable ignored) { }
                }
                destroyWebViewSafely(w); // profile cookies persist
            }
        }
        persistLiveSession();
        applyKeepAlive();
    }

    private void showAccount(String id) {
        Account a = findAccount(id);
        if (a == null) return;
        // Legacy vault: swap the shared CookieManager to this
        // account's cookies BEFORE any page load, then reload its
        // live view (it may hold the previous account's session).
        if (legacyVault() && !id.equals(activeId)) {
            Account prev = findAccount(activeId);
            boolean disjoint = prev == null
                    || !LegacyCookieVault.domainsOverlap(
                            allowedCookieDomains(prev),
                            allowedCookieDomains(a));
            LegacyCookieVault.switchTo(this,
                    prev == null ? "" : prev.id,
                    prev == null ? null : vaultUrls(prev),
                    a.id, vaultUrls(a), disjoint,
                    () -> {
                        if (!activityAlive() || findAccount(id) == null) {
                            return;
                        }
                        showAccountInternal(id, true);
                    });
            return;
        }
        showAccountInternal(id, false);
    }

    private void showAccountInternal(String id, boolean reloadAfterVault) {
        Account a = findAccount(id);
        if (a == null) return;
        String previousActiveId = activeId;
        activeId = id;
        a.lastUsed = System.currentTimeMillis();
        a.openCount++; // 排序「打开次数」用
        // Defer JSON/IPC off the tap frame (first paint first).
        uiHandler.post(() -> { saveAccounts(); updateDynamicShortcuts(); });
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
        if (obtainWebView(a) == null) {
            inWebView = wasInWebView;
            if (!wasInWebView) {
                webRoot.setVisibility(View.GONE);
                mainRoot.setVisibility(View.VISIBLE);
            }
            refreshAll();
            return;
        }
        if (reloadAfterVault) {
            WebView existing = liveViews.get(id);
            if (existing != null) existing.loadUrl(a.homeUrl());
        }
        for (Map.Entry<String, WebView> e : liveViews.entrySet()) {
            WebView w = e.getValue();
            if (w.getParent() != stage) {
                stage.addView(w, 0, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
            }
            boolean show = e.getKey().equals(id);
            // Hidden = GONE: INVISIBLE kept a full-screen GPU
            // surface per keepalive account (renderer OOM while
            // typing). Timers keep running; wake on show.
            w.setVisibility(show ? View.VISIBLE : View.GONE);
            try {
                // Active renderer is not waivable; hidden ones are,
                // so LMK reclaims background pages before the app.
                w.setRendererPriorityPolicy(show
                        ? WebView.RENDERER_PRIORITY_IMPORTANT
                        : WebView.RENDERER_PRIORITY_WAIVED, !show);
            } catch (Throwable ignored) { }
            // Background quiet mode (muse-switcher warm-pool lesson,
            // MIT): hidden warm views pause rendering/media work;
            // JS timers/reply watch keep running. Active resumes.
            try { if (show) w.onResume(); else w.onPause(); }
            catch (Throwable ignored) { }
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
                        prog < 100 ? View.VISIBLE : View.GONE);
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
        // List rebuild behind the chat screen: after first frame.
        uiHandler.post(this::refreshAll);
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

    // --- Legacy cookie vault (叠号 v0.9.4 LegacyCookieVault):
    // WebViews without MULTI_PROFILE share one CookieManager, so
    // per-account login cookies are snapshot/restored on switch
    // (encrypted at rest; localStorage stays shared, see
    // LegacyCookieVault). All legacy reads/writes for a NON-active
    // account go through the vault, never the shared store.
    private boolean legacyVault() { return !multiProfile; }

    private List<String> vaultUrls(Account a) {
        LinkedHashSet<String> urls = new LinkedHashSet<>();
        urls.add(a.homeUrl());
        for (String domain : allowedCookieDomains(a)) {
            String base = LegacyCookieVault.bareDomain(domain);
            if (base.isEmpty()) continue;
            urls.add("https://" + base + "/");
            urls.add("https://www." + base + "/");
        }
        return new ArrayList<>(urls);
    }

    private void writeCookie(Account a, String url, String setString) {
        if (legacyVault() && !a.id.equals(activeId)) {
            LegacyCookieVault.putCookie(this, a.id, url, setString);
        } else {
            cookieManagerFor(a).setCookie(url, setString);
        }
    }

    private String cookieHeaderFor(Account a, String url) {
        if (legacyVault() && !a.id.equals(activeId)) {
            return LegacyCookieVault.headerForUrl(this, a.id, url);
        }
        try {
            String h = cookieManagerFor(a).getCookie(url);
            return h == null ? "" : h;
        } catch (Exception e) {
            return "";
        }
    }

    /** Native quota may run when this account's own cookies are
     *  readable: its profile, the active shared store, or its
     *  legacy vault. Never another account's shared session. */
    private boolean canNativeQuota(Account a) {
        return multiProfile || a.id.equals(activeId)
                || LegacyCookieVault.hasCookies(this, a.id);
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
                        + (multiProfile ? "" : "\n本机为 Cookie 隔离回退模式：导入的 Cookie 加密保存在该账号的 Cookie 库，打开时自动恢复。"))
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
                        // Fresh cookies = fresh session: bypass the
                        // quota throttle and check right away.
                        lastQuotaCheckAt.remove(a.id);
                        quotaAttempts.put(a.id, 0);
                        WebView view = liveViews.get(a.id);
                        if (a.id.equals(activeId) && view != null) view.loadUrl(a.homeUrl());
                        else showAccount(a.id);
                        if (NativeQuota.supports(a.platform)) {
                            uiHandler.postDelayed(
                                    () -> extractQuotaNative(a), 1200);
                        }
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
                    writeCookie(a, "https://" + host + "/",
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
                writeCookie(a, "https://" + host + "/",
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
                    writeCookie(a, a.homeUrl(),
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
        boolean museIdentity = identitySyncSupported(a);
        String sync = lastSyncResult.get(a.id);
        String msg = "平台：" + a.platformLabel() + "\n"
                + "备注名：" + a.name + "\n"
                + (museIdentity
                        ? "同步名字：" + (a.syncedName == null ? "未同步" : a.syncedName) + "\n"
                        : "形象：平台图标（仅 Muse 同步名字/头像）\n")
                + "头像：" + (!museIdentity ? "平台图标（自定义头像优先）"
                        : !hasAvatar(a) ? "未同步（显示平台图标占位）"
                        : "已同步（可信度 "
                                + ProfileIdentity.effectiveExistingConfidence(
                                        true, a.avatarConfidence)
                                + (a.avatarConfidence == 0 ? "，旧缓存待确认"
                                        : "，" + a.avatarSource) + "）") + "\n"
                + "隔离：" + (multiProfile ? "独立配置生效" : "Cookie 隔离回退（站点存储共享）") + "\n"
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
        msg += "\n额度：" + (QuotaProbe.isSocialPlatform(a.platform)
                ? "不显示（社交平台）"
                : QuotaProbe.diagnosticsLine(a.quotaText,
                        a.quotaResetText, a.quotaReason, a.quotaSource,
                        a.quotaDetail,
                        a.quotaCheckedAt > 0
                                ? new SimpleDateFormat("MM-dd HH:mm",
                                        Locale.ROOT).format(
                                                new Date(a.quotaCheckedAt))
                                : ""))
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
        if (!museIdentity) {
            Button syncBtn = detail.getButton(AlertDialog.BUTTON_POSITIVE);
            syncBtn.setEnabled(false);
            syncBtn.setText("重新获取形象（仅 Muse）");
        }
    }

    private void accountMenu(Account a) {
        boolean isCurrent = inWebView && a.id.equals(activeId);
        if (isCurrent) {
            // 1.9.7: chat bottom ＋ removed; upload/tools entry here.
            showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                    new String[]{"上传与工具（相册/拍摄/文件）", "账号管理…"},
                    new int[0], new int[0],
                    new Runnable[]{this::showChatGridMenu,
                            () -> accountManageMenu(a)});
            return;
        }
        accountManageMenu(a);
    }

    private void accountManageMenu(Account a) {
        boolean isCurrent = inWebView && a.id.equals(activeId);
        showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                new String[]{"打开对话", "备注（重命名）",
                        a.pinned ? "取消置顶" : "置顶",
                        "编辑标签", "账号备注", "定时提醒",
                        a.desktopUa ? "关闭桌面模式 UA" : "桌面模式 UA",
                        "自定义形象", "账号详情",
                        "立即刷新额度", "复制额度诊断",
                        "同步登录状态：" + (a.syncLoginState ? "开" : "关"),
                        "登录修复", "修复此账号（清缓存分区）", "删除账号"},
                new int[]{13, 14},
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
                        () -> manualRefreshQuota(a),
                        () -> copyQuotaDiagnostics(a),
                        () -> toggleSyncLoginState(a),
                        () -> loginRepair(a),
                        () -> dialog()
                                .setTitle("修复此账号（清缓存分区）？")
                                .setMessage(multiProfile
                                        ? "将只退出「" + a.name + "」这一个账号："
                                                + "清除其独立分区的 Cookie、站点存储、"
                                                + "页面缓存与历史记录，额度状态一并重置；"
                                                + "账号本身保留，其他账号的登录状态"
                                                + "不受影响。重新打开后需重新登录。"
                                        : "本机为 Cookie 隔离回退模式：将清除「" + a.name
                                                + "」加密 Cookie 库中的登录状态"
                                                + (a.id.equals(activeId)
                                                        ? "，并退出当前共享存储中的登录状态、"
                                                                + "清除站点存储（站点存储为共享，"
                                                                + "可能影响其他账号的站点数据）"
                                                        : "（其他账号的登录状态不受影响）")
                                                + "。账号本身保留，重新打开后需重新登录。")
                                .setPositiveButton("修复并退出", (d2, w2) ->
                                        clearAccountData(a, false))
                                .setNegativeButton("取消", null)
                                .show(),
                        () -> dialog()
                                .setTitle("删除账号？")
                                .setMessage("将删除「" + a.name + "」及其登录状态，此操作不可恢复。")
                                .setPositiveButton("删除", (d2, w2) -> deleteAccount(a))
                                .setNegativeButton("取消", null).show(),
                });
    }

    /**
     * 「修复此账号（清缓存分区）」/ delete: destroy this account's live
     * view (after clearing its cache + history), wipe its profile
     * cookies + web storage, and reset every quota field + throttle
     * so no stale label/diagnostic survives the repair. With
     * MULTI_PROFILE this logs out only this account; on a
     * shared-profile device the cookie/storage wipe is the shared
     * store (the confirm dialog warns about exactly that).
     */
    @SuppressLint("RequiresFeature")
    private void clearAccountData(Account a, boolean deleting) {
        clearAvatarCache(a);
        JSONObject meta = sessionMeta();
        meta.remove(a.id);
        saveSessionMeta(meta);
        a.sessionLastSyncedAt = 0;
        // Quota reset: label, reset tail, success/attempt clocks,
        // verdict, source and diagnostic detail all go, plus the
        // in-memory throttles/retries that could resurrect them.
        a.quotaText = "";
        a.quotaResetText = "";
        a.quotaCheckedAt = 0;
        a.quotaAttemptAt = 0;
        a.quotaReason = QuotaProbe.NEVER;
        a.quotaSource = "";
        a.quotaDetail = "";
        lastQuotaCheckAt.remove(a.id);
        quotaAttempts.remove(a.id);
        quotaNativeDetail.remove(a.id);
        lastQuota409RepairAt.remove(a.id);
        Runnable quotaRetry = quotaRetryTasks.remove(a.id);
        if (quotaRetry != null) uiHandler.removeCallbacks(quotaRetry);
        saveAccounts();
        WebView w = liveViews.remove(a.id);
        if (w != null) {
            if (stage != null) stage.removeView(w);
            try { w.stopLoading(); } catch (Throwable ignored) { }
            try { w.clearCache(true); } catch (Throwable ignored) { }
            try { w.clearHistory(); } catch (Throwable ignored) { }
            try { w.clearFormData(); } catch (Throwable ignored) { }
            destroyWebViewSafely(w);
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try {
                ProfileStore store = ProfileStore.getInstance();
                Profile p = store.getProfile(profileName(a));
                if (p != null) {
                    p.getCookieManager().removeAllCookies(null);
                    p.getCookieManager().flush();
                    p.getWebStorage().deleteAllData();
                    if (deleting) store.deleteProfile(profileName(a));
                }
            } catch (Exception ignored) { }
        } else {
            // Legacy vault: drop this account's vault entry; only
            // the active account's live cookies are in the shared
            // store, so clearing a background account must not log
            // out the active one (the old removeAllCookies did).
            LegacyCookieVault.deleteProfile(this, a.id);
            if (a.id.equals(activeId)) {
                CookieManager.getInstance().removeAllCookies(null);
                CookieManager.getInstance().flush();
                android.webkit.WebStorage.getInstance().deleteAllData();
            }
        }
        if (!deleting && inWebView && a.id.equals(activeId)) showAccount(a.id);
        else if (!deleting) refreshAll();
        if (!deleting) {
            toast("已修复「" + a.name + "」：缓存分区已清除，请重新登录");
        }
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

    private static String mappedLabel(String platform) {
        for (int i = 0; i < PLATFORM_IDS.length; i++) {
            if (PLATFORM_IDS[i].equals(platform)) return PLATFORM_LABELS[i];
        }
        return "账号";
    }

    /** 1.9.7: imported accounts no longer carry/show the 叠号导入 tag. */
    static String stripMaamTag(String tags) {
        if (tags == null || tags.isEmpty()) return "";
        List<String> kept = new ArrayList<>();
        for (String t : tags.split(",")) {
            String v = t.trim();
            if (!v.isEmpty() && !"叠号导入".equals(v)) kept.add(v);
        }
        return String.join(",", kept);
    }

    private void readAccountExtras(Account a, JSONObject o) {
        a.tags = stripMaamTag(o.optString("tags", ""));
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
        a.identityAttemptAt = Math.max(0, o.optLong("identityAttemptAt", 0));
        a.quotaText = o.optString("quotaText", "");
        a.quotaResetText = o.optString("quotaResetText", "");
        a.quotaCheckedAt = o.optLong("quotaCheckedAt", 0);
        a.quotaAttemptAt = o.optLong("quotaAttemptAt", 0);
        a.quotaReason = QuotaProbe.sanitizeReason(
                o.optString("quotaReason", QuotaProbe.NEVER));
        a.quotaSource = o.optString("quotaSource", "");
        a.quotaDetail = o.optString("quotaDetail", "");
        a.unread = Math.max(0, o.optInt("unread", 0));
        a.syncLoginState = o.optBoolean("syncLoginState", false);
        a.sessionLastSyncedAt = o.optLong("sessionLastSyncedAt", 0);
        a.proxyUrl = o.optString("proxyUrl", "");
        a.proxyRelayUrl = o.optString("proxyRelayUrl", "");
        a.proxySkipSystemProxy = o.optBoolean("proxySkipSystemProxy", false)
                && a.proxyRelayUrl.isEmpty();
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
                        .setIcon(Icon.createWithResource(this, R.mipmap.aipro_launcher))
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
        toast("已 " + days + " 天未备份，可在「我 → 四端同步」里备份");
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
                .setMessage("1. 通讯录：账号按平台分组，副标题显示额度，未读有角标；顶部可发起群聊，右上角 + 添加账号。\n\n"
                        + "2. 发现：模板与短语、笔记本、全局搜索、从叠号导入。\n\n"
                        + "3. 我：数据总览（总数/已登录/额度预警）+ 深色、四端同步、保活、缓存、健康检查与更新。\n\n"
                        + "4. 聊天页顶栏 …：上传图片/文件、模板、截图、导出对话、页内查找。\n\n"
                        + "每个账号独立隔离登录状态；名称头像在首次登录后自动获取一次，"
                        + "可自定义覆盖；额度偏低会提醒，未登录可在健康检查里一键修复。")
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
                    // Legacy accounts with a COMPLETE identity count as
                    // fetched once. Avatar-only/name-only legacy caches
                    // stay eligible so the missing half can still be
                    // auto-fetched after login (identityAttemptAt=0
                    // means the 24h throttle does not block them).
                    if (!a.identityFetched && identityComplete(a)) {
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
                        .put("identityAttemptAt", a.identityAttemptAt)
                        .put("quotaText", a.quotaText == null ? "" : a.quotaText)
                        .put("quotaResetText",
                                a.quotaResetText == null ? "" : a.quotaResetText)
                        .put("quotaCheckedAt", a.quotaCheckedAt)
                        .put("quotaAttemptAt", a.quotaAttemptAt)
                        .put("quotaReason",
                                a.quotaReason == null ? "" : a.quotaReason)
                        .put("quotaSource",
                                a.quotaSource == null ? "" : a.quotaSource)
                        .put("quotaDetail",
                                a.quotaDetail == null ? "" : a.quotaDetail)
                        .put("unread", a.unread)
                        .put("syncLoginState", a.syncLoginState)
                        .put("sessionLastSyncedAt", a.sessionLastSyncedAt)
                        .put("proxyUrl",
                                a.proxyUrl == null ? "" : a.proxyUrl)
                        .put("proxyRelayUrl",
                                a.proxyRelayUrl == null ? ""
                                        : a.proxyRelayUrl)
                        .put("proxySkipSystemProxy",
                                a.proxySkipSystemProxy));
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
        // Warm keepalive stays limited to the live-view cap
        // (default 2, max 3, LRU-evicted in evictOverflow).
        for (Map.Entry<String, WebView> e : liveViews.entrySet()) {
            WebView w = e.getValue();
            try {
                w.onResume();
                w.resumeTimers();
                // Re-inject is idempotent (__mhReplyWatching guard) and
                // revives the observer after SPA body replacement.
                // Skip the page being viewed: its observer is alive
                // (page-finished re-injects on navigation) and reply
                // detection there never notifies anyway.
                if (!(appForeground && inWebView
                        && e.getKey().equals(activeId))) {
                    w.evaluateJavascript(REPLY_WATCH_SCRIPT, null);
                }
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
        showTab(2);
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
                    showTab(2);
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
                    if (w == null) return;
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
        // Android 16: WebView hierarchy state can crash / bloat
        // the saved bundle; we restore from our own fields below.
        outState.remove("android:viewHierarchyState");
        outState.putInt("tab2", currentTab);
        outState.putBoolean("inWeb", inWebView);
        outState.putString("activeId", activeId);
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
        if (requestCode == REQ_GROUP_DOC) {
            if (resultCode == RESULT_OK && data != null) {
                handleGroupDocResult(data);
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
        imeAnimating = false; // interrupted IME anim must not freeze insets
        // appForeground is driven by onStart/onStop: a dialog, file
        // picker or permission prompt pauses but is not background,
        // and must not turn the viewed account's replies into unread.
        CookieManager.getInstance().flush();
        if (legacyVault()) {
            Account active = findAccount(activeId);
            if (active != null) {
                LegacyCookieVault.snapshot(this, active.id,
                        vaultUrls(active));
            }
        }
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
        // Foreground again: quota sweep (throttled inside; failure
        // attempts don't fake freshness) + active page probe.
        uiHandler.postDelayed(this::refreshAllNativeQuota, 600);
        Account active = findAccount(activeId);
        if (active != null && inWebView) {
            uiHandler.postDelayed(() -> extractQuota(active), 1800);
        }
        // Battery/notification status may have changed in system settings.
        if (rootView != null) {
            try { rootView.requestApplyInsets(); }
            catch (Throwable ignored) { }
        }
        if (currentTab == 2 && !inWebView) showTab(2);
    }

    @Override
    protected void onStop() {
        super.onStop();
        appForeground = false;
        if (isFinishing() && noWebCache()) clearWebCacheNow();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_MODERATE) {
            avatarCache.clear();
            platformIconCache.clear();
        }
        if (level >= TRIM_MEMORY_RUNNING_CRITICAL) {
            // Shed hidden keepalive renderers before LMK kills us.
            for (Map.Entry<String, WebView> e
                    : new ArrayList<>(liveViews.entrySet())) {
                if (!(inWebView && e.getKey().equals(activeId))) {
                    liveViews.remove(e.getKey());
                    destroyWebViewSafely(e.getValue());
                }
            }
            persistLiveSession();
        }
    }

    @Override
    protected void onDestroy() {
        // Kill every pending delayed task first: quota retries,
        // identity drain and restore lambdas capturing this Activity
        // otherwise create WebViews on a destroyed instance after
        // recreate (leak + growing jank the longer it runs).
        uiHandler.removeCallbacksAndMessages(null);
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
        for (WebView w : new ArrayList<>(liveViews.values())) {
            if (noWebCache()) {
                try { w.clearCache(true); } catch (Throwable ignored) { }
            }
            destroyWebViewSafely(w);
        }
        // No disk sweep on the UI thread here (ANR on destroy);
        // startup pruneCacheAsync cleans cache dirs next launch.
        liveViews.clear();
        super.onDestroy();
    }
}
