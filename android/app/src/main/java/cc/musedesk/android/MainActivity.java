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
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

import androidx.webkit.Profile;
import androidx.webkit.ProfileStore;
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
import java.util.Calendar;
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
 * to account config or exported. Hark Google/Apple login may be blocked in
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
    private static final String[] PLATFORM_URLS = {"https://muse.ai", "https://hark.com", "https://chatgpt.com", "https://claude.ai", "https://gemini.google.com", "https://grok.com", "https://www.perplexity.ai", "https://copilot.microsoft.com", "https://poe.com", "https://www.meta.ai", "https://chat.deepseek.com", "https://www.doubao.com", "https://kimi.moonshot.cn", "https://www.qianwen.com", "https://yiyan.baidu.com", "https://chatglm.cn", "https://yuanbao.tencent.com", "https://xinghuo.xfyun.cn", "https://hailuoai.com", "https://chat.stepfun.com", "https://example.com"};
    private static final String[] PLATFORM_REGIONS = {"intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "intl", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "custom"};
    private static final String[] PLATFORM_GLYPHS = {"M", "H", "G", "C", "✦", "X", "P", "Co", "Po", "∞", "D", "豆", "K", "千", "文", "智", "元", "星", "海", "跃", "自"};
    private static final int[] PLATFORM_COLORS = {Color.parseColor("#B85A42"), Color.parseColor("#0F766E"), Color.parseColor("#10A37F"), Color.parseColor("#D97757"), Color.parseColor("#4285F4"), Color.parseColor("#111111"), Color.parseColor("#20808D"), Color.parseColor("#7B5EA7"), Color.parseColor("#5B5BD6"), Color.parseColor("#0082FB"), Color.parseColor("#4D6BFE"), Color.parseColor("#3B6FF6"), Color.parseColor("#16161A"), Color.parseColor("#615CED"), Color.parseColor("#315EFB"), Color.parseColor("#3859FF"), Color.parseColor("#00B578"), Color.parseColor("#E60012"), Color.parseColor("#FF5C38"), Color.parseColor("#6C3CE9"), Color.parseColor("#1677FF")};
    static int platformIndex(String id) {
        for (int i = 0; i < PLATFORM_IDS.length; i++)
            if (PLATFORM_IDS[i].equals(id)) return i;
        return 0;
    }
    private static final int REQ_IMPORT = 41;
    private static final int REQ_EXPORT = 42;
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
    private static int BADGE_RED = Color.parseColor("#FA5151"); // WeChat badge red (dot, no text)
    private static int WARN_BG = Color.parseColor("#FDF0E2");
    private static int WARN_INK = Color.parseColor("#9A5B13");
    private static final String APP_VERSION = "1.8.3";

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
        boolean favorite;       // 收藏
        int frameColor;         // 头像框颜色 ARGB, 0 = none
        boolean desktopUa;      // 桌面模式 UA
        boolean incognito;      // 无痕账号
        int zoomPercent = 100;  // 页面缩放 (persisted)
        long reminderAt;        // 提醒时间 epoch millis, 0 = none
        int openCount;          // 使用统计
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
    private final View[] tabPages = new View[4];
    private FrameLayout tabContent;       // 消息 / 通讯录 / 发现 / 我
    private final ImageView[] tabIcons = new ImageView[4];
    private final TextView[] tabLabels = new TextView[4];
    private final View[] tabDots = new View[4];
    private android.widget.ProgressBar webProgress;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Map<String, Bitmap> avatarCache = new HashMap<>();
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
    private final Map<String, Long> lastProfileSyncAt = new HashMap<>();
    private final Map<String, View> contactGroupHeaders = new HashMap<>();
    private ScrollView contactsScroll;
    private ScrollView messageScroll;
    private ScrollView discoverScroll;
    private ScrollView meScroll;
    private LinearLayout contactsRail;
    private View inventoryPage;
    private LinearLayout messageList;
    private LinearLayout contactsList;
    private TextView webTitle;
    private TextView webBadge;
    private FrameLayout webAvatarHolder;
    private TextView inventorySummary;
    private EditText inventoryText;
    private UpdateManager updateManager;
    private String platformFilter = "all";
    private String searchQuery = "";
    private int currentTab = 0;
    private boolean inWebView;
    private boolean inventoryOpen;
    private final Set<String> collapsedGroups = new HashSet<>();
    // 1.8.0 state
    private String tagFilter = "";
    private final Set<String> readingModeIds = new HashSet<>();
    private long lastTopBarTapAt;
    private String shortcutSignature = "";
    private SensorManager sensorManager;
    private long lastShakeAt;
    private static final int REQ_CONFIG_EXPORT = 71;
    private static final int REQ_CONFIG_IMPORT = 72;
    private static final String DESKTOP_UA = "Mozilla/5.0 (X11; Linux x86_64) "
            + "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("mh_settings", MODE_PRIVATE);
        maxLiveWebViews = prefs.getInt("keepaliveCap", 2);
        fontScale = prefs.getFloat("fontScale", 1f);
        initColors();
        multiProfile = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE);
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
        applyKeepScreenOn();
        buildUi();
        showTab(0);
        handleDeepLink(getIntent());
        updateDynamicShortcuts();
        maybeShowOnboarding();
        maybeRemindBackup();
        // Periodic refresh while logged in (login-gated per account).
        uiHandler.postDelayed(profilePollTask, 60_000);
    }

    /** WeChat-pattern surfaces, MH blue scheme; theme pref overrides system. */
    private void initColors() {
        String theme = prefs == null ? "system" : prefs.getString("theme", "system");
        int night = getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        boolean dark = "dark".equals(theme)
                || ("system".equals(theme) && night == Configuration.UI_MODE_NIGHT_YES)
                || ("timed".equals(theme) && Features18.isDarkByHour(
                        Calendar.getInstance().get(Calendar.HOUR_OF_DAY)));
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
            BADGE_RED = Color.parseColor("#FA5151");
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
        BADGE_RED = Color.parseColor("#FA5151");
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
        return t;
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
        input.setBackground(rounded(CHIP, 0, 8));
        input.setPadding(dp(12), dp(12), dp(12), dp(12));
        input.setMinHeight(dp(52));
        if (multiline) {
            input.setMinLines(4);
            input.setGravity(Gravity.TOP);
        } else {
            input.setSingleLine(true);
        }
        return input;
    }

    /** Wrap a form field with dialog content margins (24dp sides). */
    private View dialogForm(View field) {
        LinearLayout holder = new LinearLayout(this);
        holder.setPadding(dp(24), dp(8), dp(24), 0);
        holder.addView(field, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return holder;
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

    /** Rebuild 发现/我 when a tool changed their counts/state in place,
     *  so returning from a dialog never shows stale numbers. */
    private void refreshVisibleToolPage() {
        if (!inWebView && (currentTab == 2 || currentTab == 3)) showTab(currentTab);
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
        b.setBackground(pressedBg(CHIP, 8));
        b.setPadding(dp(16), dp(6), dp(16), dp(6));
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
        t.setContentDescription(title + "（双击回顶部）");
        t.setPadding(dp(16), 0, dp(16), 0); // >=48dp touch target (was text-only)
        t.setMinHeight(dp(48));
        t.setOnClickListener(v -> { // 双击顶栏回顶部（只滚当前页，含发现/我）
            long now = System.currentTimeMillis();
            if (now - lastTopBarTapAt < 350) {
                ScrollView cur = currentTab == 0 ? messageScroll
                        : currentTab == 1 ? contactsScroll
                        : currentTab == 2 ? discoverScroll : meScroll;
                if (cur != null) cur.smoothScrollTo(0, 0);
            }
            lastTopBarTapAt = now;
        });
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
        return wrap;
    }

    /** WeChat ⊕ dropdown: dark gray rounded menu with triangle pointer. */
    private void showPlusMenu(View anchor) {
        LinearLayout menu = new LinearLayout(this);
        menu.setOrientation(LinearLayout.VERTICAL);
        menu.setBackground(rounded(Color.parseColor("#3A3A3A"), 0, 8));
        menu.setPadding(0, dp(4), 0, dp(4));
        String[] labels = {"添加 AI 朋友", "添加自定义站点"};
        int[] menuIcons = {R.drawable.ic_person_add, R.drawable.ic_globe}; // folder != custom site
        Runnable[] actions = {
                () -> addFriendMenu(),
                () -> promptAddAccount("custom"),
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
        searchInput.setHint(tr("搜索朋友 / 标签 / 备注", "Search friends, tags, notes"));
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
        searchInput.setPadding(dp(8), 0, 0, 0);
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
        clear.setGravity(Gravity.CENTER);
        clear.setContentDescription("取消搜索");
        clear.setVisibility(View.GONE);
        clear.setMinWidth(dp(48)); // 48dp touch target (was ~36x40)
        clear.setPadding(dp(8), 0, dp(4), 0);
        clear.setBackground(pressedBg(CANVAS, 8));
        clear.setOnClickListener(v -> {
            searchInput.setText("");
            searchInput.clearFocus();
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
        outer.setPadding(dp(12), dp(4), dp(8), dp(4));
        outer.addView(wrap, new LinearLayout.LayoutParams(
                0, dp(44), 1f)); // was 40dp touch height
        outer.addView(clear, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        return outer;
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
        tabPages[0] = buildMessagesPage();
        tabPages[1] = buildContactsPage();
        tabPages[2] = buildDiscoverPage();
        tabPages[3] = buildMePage();
        for (View page : tabPages) {
            content.addView(page, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        }
        inventoryPage = buildInventoryPage();
        inventoryPage.setVisibility(View.GONE);
        content.addView(inventoryPage, new FrameLayout.LayoutParams(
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

        setContentView(root);
        refreshAll();
    }

    private LinearLayout buildTabBar() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setBackgroundColor(TAB_BG);
        View divider = new View(this);
        divider.setBackgroundColor(HAIRLINE);
        wrap.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(0, dp(4), 0, dp(4));
        String[] names = {tr("消息", "Chats"), tr("通讯录", "Contacts"), tr("发现", "Discover"), tr("我", "Me")};
        int[] icons = {R.drawable.ic_tab_message, R.drawable.ic_tab_contacts,
                R.drawable.ic_tab_discover, R.drawable.ic_tab_me};
        for (int i = 0; i < 4; i++) {
            final int tab = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setContentDescription(names[i]);
            FrameLayout iconWrap = new FrameLayout(this);
            ImageView icon = new ImageView(this);
            icon.setImageResource(icons[i]);
            iconWrap.addView(icon, new FrameLayout.LayoutParams(dp(28), dp(28)));
            View dot = new View(this); // unread dot （通知中心）, WeChat-style
            GradientDrawable dotBg = new GradientDrawable();
            dotBg.setShape(GradientDrawable.OVAL);
            dotBg.setColor(BADGE_RED);
            dot.setBackground(dotBg);
            dot.setVisibility(View.GONE);
            FrameLayout.LayoutParams dotLp = new FrameLayout.LayoutParams(dp(8), dp(8));
            dotLp.gravity = Gravity.TOP | Gravity.END;
            dotLp.setMargins(0, -dp(2), -dp(4), 0);
            iconWrap.addView(dot, dotLp);
            tabDots[i] = dot;
            item.addView(iconWrap, new LinearLayout.LayoutParams(dp(28), dp(28)));
            TextView text = label(names[i], 10, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            item.addView(text);
            tabIcons[i] = icon;
            tabLabels[i] = text;
            item.setOnClickListener(v -> {
                feedback(v);
                if (tab == currentTab) {
                    ScrollView cur = tab == 0 ? messageScroll
                            : tab == 1 ? contactsScroll
                            : tab == 2 ? discoverScroll : meScroll;
                    if (cur != null) cur.smoothScrollTo(0, 0);
                }
                showTab(tab);
            });
            item.setBackground(pressedBg(TAB_BG, 0));
            bar.addView(item, new LinearLayout.LayoutParams(0, dp(52), 1f));
        }
        wrap.addView(bar);
        return wrap;
    }

    private void showTab(int tab) {
        // Rebuild 发现/我 each visit so profile header, storage and
        // discover-management toggles are never stale.
        if (tabContent != null && (tab == 2 || tab == 3)) {
            View old = tabPages[tab];
            int idx = tabContent.indexOfChild(old);
            tabContent.removeView(old);
            tabPages[tab] = tab == 2 ? buildDiscoverPage() : buildMePage();
            tabContent.addView(tabPages[tab], idx, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
        }
        currentTab = tab;
        inventoryOpen = false;
        inventoryPage.setVisibility(View.GONE);
        for (int i = 0; i < 4; i++) {
            tabPages[i].setVisibility(i == tab ? View.VISIBLE : View.GONE);
            if (i == tab) {
                tabPages[i].setAlpha(0f);
                tabPages[i].animate().alpha(1f).setDuration(160)
                        .setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
            }
            int color = i == tab ? TAB_ACTIVE : SECONDARY;
            int[] filled = {R.drawable.ic_tab_message, R.drawable.ic_tab_contacts,
                    R.drawable.ic_tab_discover, R.drawable.ic_tab_me};
            int[] outline = {R.drawable.ic_tab_message_outline,
                    R.drawable.ic_tab_contacts_outline,
                    R.drawable.ic_tab_discover_outline,
                    R.drawable.ic_tab_me_outline};
            tabIcons[i].setImageResource(i == tab ? filled[i] : outline[i]);
            tabIcons[i].setColorFilter(color);
            tabLabels[i].setTextColor(color);
            tabLabels[i].setTypeface(i == tab
                    ? Typeface.create("sans-serif-medium", Typeface.NORMAL)
                    : Typeface.DEFAULT);
            if (tabLabels[i].getParent() instanceof View) {
                ((View) tabLabels[i].getParent()).setContentDescription(
                        tabLabels[i].getText() + (i == tab ? "，已选中" : ""));
            }
            if (tabDots[i] != null) {
                tabDots[i].setVisibility(
                        i == 2 && unreadCount() > 0 ? View.VISIBLE : View.GONE);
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
                        a.platformLabel(), hostOf(a), a.tags, a.note,
                        a.favorite ? "收藏 favorite" : "") > 0;
    }

    private void refreshMessageList() {
        if (messageList == null) return;
        messageList.removeAllViews();
        List<Account> shown = new ArrayList<>();
        for (Account a : accounts) if (matchesFilter(a)) shown.add(a);
        // 置顶 first; then the user's 账号排序 mode (recent/name/platform/opens).
        int sortMode = prefs == null ? 0 : prefs.getInt("sortMode", 0);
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
        if (a.avatarFile == null || a.avatarFile.isEmpty()) return null;
        Bitmap cached = avatarCache.get(a.id);
        if (cached != null) return cached;
        try {
            File f = new File(new File(getFilesDir(), "avatars"), a.avatarFile);
            if (!f.exists()) return null;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = 2;
            Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath(), opts);
            if (bmp != null) avatarCache.put(a.id, bmp);
            return bmp;
        } catch (Exception e) { return null; }
    }

    private View avatarView(Account a, int sizeDp) {
        return avatarView(a, sizeDp, a.pinned ? PINNED_BG : PAGE);
    }

    /** ringColor = surface behind the avatar, so the status-dot ring
     *  blends instead of showing a white halo on pinned/canvas rows. */
    private View avatarView(Account a, int sizeDp, int ringColor) {
        FrameLayout holder = new FrameLayout(this);
        holder.setContentDescription(displayName(a) + "的头像");
        if (a.frameColor != 0) { // 头像框颜色自定义
            holder.setBackground(rounded(0, a.frameColor, 8));
            int pad = Math.max(2, dp(2));
            holder.setPadding(pad, pad, pad, pad);
        }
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
            String initial = name.isEmpty() ? "?" : name.substring(0, 1).toUpperCase(Locale.ROOT);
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
        if (!contactsStyle && a.lastUsed <= 0) {
            View redDot = new View(this);
            GradientDrawable rd = new GradientDrawable();
            rd.setShape(GradientDrawable.OVAL);
            rd.setColor(BADGE_RED);
            redDot.setBackground(rd);
            FrameLayout.LayoutParams rdlp = new FrameLayout.LayoutParams(dp(10), dp(10));
            rdlp.gravity = Gravity.TOP | Gravity.END;
            rdlp.setMargins(0, -dp(3), -dp(3), 0); // straddle avatar corner (WeChat badge)
            avatarHolder.addView(redDot, rdlp);
        }
        row.addView(avatarHolder);

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(12), 0, dp(8), 0);
        LinearLayout nameRow = new LinearLayout(this);
        nameRow.setOrientation(LinearLayout.HORIZONTAL);
        nameRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = label(displayName(a), 17, INK, false);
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
        blp.setMargins(dp(6), 0, 0, 0);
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
        } else if (a.lastUsed > 0) {
            subtitle = hostOf(a) + " · 最近使用"; // platform already in badge
        } else {
            subtitle = hostOf(a) + " · 未打开";
        }
        if ("hark".equals(a.platform) && !contactsStyle) {
            subtitle += " · 建议邮箱登录";
        }
        if (a.favorite) subtitle = "收藏 · " + subtitle;
        if (!a.tags.isEmpty()) subtitle += " · " + a.tags.replace(",", " ");
        if (a.incognito) subtitle += " · 无痕";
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
            right.setGravity(Gravity.END);
            right.setPadding(0, dp(2), 0, 0);
            TextView time = label(timeLabel(a.lastUsed), 12, SECONDARY, false); // TERTIARY on pinned bg 4.24:1
            right.addView(time);
            row.addView(right);
        }

        row.setContentDescription(displayName(a) + "，" + a.platformLabel()
                + (a.pinned ? "，已置顶" : "") + (a.favorite ? "，已收藏" : "")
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
        page.addView(topBar(tr("通讯录", "Contacts"), true, true));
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
        FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rlp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
        body.addView(rail, rlp);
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
            row.addView(v);
        }
        ImageView chevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
        LinearLayout.LayoutParams chLp = new LinearLayout.LayoutParams(dp(20), dp(20));
        chLp.setMargins(dp(4), 0, 0, 0);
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
                tr("标签分组筛选", "Filter by tag"),
                tagFilter.isEmpty() ? "全部标签" : tagFilter,
                () -> chooseTagFilter()));
        contactsList.addView(insetDivider(68));
        contactsList.addView(entryRow(R.drawable.ic_group, Color.parseColor("#0F766E"),
                tr("批量管理", "Batch manage"), accounts.size() + " 个账号",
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
            header.setPadding(dp(16), 0, dp(12), 0);
            header.setMinimumHeight(dp(44)); // was 32dp touch target
            TextView title = label(PLATFORM_LABELS[g] + " 好友", 13, SECONDARY, false);
            header.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            header.addView(label(online + "/" + members.size() + " 已打开",
                    12, SECONDARY, false)); // TERTIARY on canvas was 3.88:1
            ImageView fold = iconView(R.drawable.ic_chevron_right, 18, SECONDARY);
            fold.setRotation(collapsed ? 0 : 90); // vector, was ›/⌄ glyph chars
            LinearLayout.LayoutParams foldLp =
                    new LinearLayout.LayoutParams(dp(18), dp(18));
            foldLp.setMargins(dp(4), 0, 0, 0);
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
                    empty.setMinimumHeight(dp(48));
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
            t.setMinWidth(dp(36)); // was ~22x20dp touch target
            t.setMinHeight(dp(28));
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
        return n > 0 ? label(String.valueOf(n), 14, TERTIARY, false) : null;
    }

    /** Red count pill (white on BADGE_RED at 12sp medium, WeChat badge). */
    private TextView badgePill(int n) {
        TextView t = label(n > 99 ? "99+" : String.valueOf(n), 12, Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setBackground(rounded(Color.parseColor("#D93A3A"), 0, 999)); // white 12sp: 4.55:1 (BADGE_RED was 3.3)
        t.setPadding(dp(7), dp(1), dp(7), dp(1));
        t.setMinWidth(dp(20));
        return t;
    }

    /** WeChat 发现： low-frequency tools live here, not on the home list. */
    private View buildDiscoverPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar(tr("发现", "Discover"), false, true));
        ScrollView scroll = new ScrollView(this);
        discoverScroll = scroll;
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // 发现 owns tools only (settings in 我, add in 通讯录/⊕). 1.8.1:
        // 16 tools regrouped 4x4 by job — 创作 / 账号 / 记录 / 系统 — with a
        // distinct semantic icon each (previously ic_file/ic_info/ic_refresh
        // repeated 3-4x and groups were 4/3/4/5), plus live counts so the
        // page scans by data, not just labels.
        int amber = Color.parseColor(isDark ? "#E0A526" : "#B96A1B");
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_template, TAB_ACTIVE, tr("Prompt 模板库", "Prompt templates"),
                        countValue(templates().length()), v -> openTemplates()),
                meCell(R.drawable.ic_smile, TEAL, tr("快捷短语", "Quick phrases"),
                        countValue(phrases().length()), v -> openPhrases()),
                meCell(R.drawable.ic_star, amber, tr("收藏夹", "Favorites"),
                        countValue(jsonArrayPref("favSnippets18").length()),
                        v -> openFavorites()),
                meCell(R.drawable.ic_note, CORAL, "全局笔记本", null, v -> openNotes()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_broadcast, TAB_ACTIVE, "群发提问", null,
                        v -> groupBroadcast()),
                meCell(R.drawable.ic_switch, TEAL, "智能切号", null, v -> smartSwitch()),
                meCell(R.drawable.ic_overview, CORAL, "账号总览",
                        countValue(accounts.size()), v -> accountOverview()),
                meCell(R.drawable.ic_health, TAB_ACTIVE, tr("账号健康中心", "Account health"),
                        null, v -> healthCheck()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_search, TEAL, tr("全局搜索", "Global search"), null,
                        v -> globalSearch()),
                meCell(R.drawable.ic_clipboard, CORAL, tr("剪贴板历史", "Clipboard history"),
                        countValue(jsonArrayPref("clipHistory18").length()),
                        v -> openClipboardHistory()),
                meCell(R.drawable.ic_bell, TAB_ACTIVE, tr("通知中心", "Notifications"),
                        unreadCount() > 0 ? badgePill(unreadCount()) : null,
                        v -> openNotificationCenter()),
                meCell(R.drawable.ic_history, TEAL, tr("最近文件", "Recent files"),
                        countValue(jsonArrayPref("recentFiles18").length()),
                        v -> openRecentFiles()),
        }));
        java.util.List<View> system = new java.util.ArrayList<>();
        system.add(meCell(R.drawable.ic_chart, CORAL, tr("使用统计", "Usage stats"), null,
                v -> usageStats()));
        system.add(meCell(R.drawable.ic_wifi, TEAL, tr("网络诊断", "Network check"), null,
                v -> networkDiagnostics()));
        if (prefs.getBoolean("discoverTheater", true)) system.add(
                meCell(R.drawable.ic_theater, TAB_ACTIVE, "双账号剧场",
                        label(liveViews.size() + " 个已打开", 14, SECONDARY, false),
                        v -> dualTheater()));
        if (prefs.getBoolean("discoverSkills", true)) system.add(
                meCell(R.drawable.ic_puzzle, CORAL, "技能 · MCP 共享中心", null,
                        v -> openInventory()));
        col.addView(cellGroup(system.toArray(new View[0])));
        return page;
    }

    // ---------------------------------------------------------- 我的 page

    /**
     * 「我」= 设置中心 (single ownership: settings live here only).
     * Profile header + grouped WeChat cells; each group opens a sub-dialog.
     */
    private View buildMePage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        // WeChat「我」has no top bar: profile header is the first thing.
        ScrollView scroll = new ScrollView(this);
        meScroll = scroll;
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setBackground(pressedBg(PAGE, 0)); // clickable but had no pressed state
        head.setPadding(dp(16), dp(40), dp(16), dp(24));
        Account me = findAccount(activeId);
        if (me != null) {
            head.addView(avatarView(me, 64));
        } else {
            TextView logo = label("AI", 20, Color.WHITE, true);
            logo.setGravity(Gravity.CENTER);
            logo.setBackground(rounded(ACCENT, 0, 8));
            head.addView(logo, new LinearLayout.LayoutParams(dp(64), dp(64)));
        }
        LinearLayout headTexts = new LinearLayout(this);
        headTexts.setOrientation(LinearLayout.VERTICAL);
        headTexts.setPadding(dp(16), 0, 0, 0);
        TextView headName = label(me != null ? displayName(me) : "AI Pro", 20, INK, true);
        headName.setSingleLine(true);
        headName.setEllipsize(android.text.TextUtils.TruncateAt.END);
        headTexts.addView(headName);
        TextView sub = label(me != null
                ? me.platformLabel() + " · " + hostOf(me)
                : "20+ 主流 AI 多账号工作台", 14, SECONDARY, false);
        sub.setPadding(0, dp(4), 0, 0);
        headTexts.addView(sub);
        TextView pill = label(multiProfile ? "隔离生效" : "共享登录状态", 12,
                multiProfile ? ACCENT_TEXT : WARN_INK, false);
        pill.setPadding(dp(12), dp(10), dp(12), dp(10));
        pill.setMinHeight(dp(40)); // was 32dp touch target
        pill.setBackground(pressedBg(multiProfile ? CUSTOM_SOFT : WARN_BG, 999));
        pill.setGravity(Gravity.CENTER);
        pill.setContentDescription("账号隔离状态，点按查看说明");
        LinearLayout.LayoutParams pillLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pillLp.setMargins(0, dp(10), 0, 0);
        pill.setLayoutParams(pillLp);
        pill.setOnClickListener(v -> showIsolationInfo());
        headTexts.addView(pill);
        head.addView(headTexts, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (me != null) {
            ImageView headChevron = iconView(R.drawable.ic_chevron_right, 20, TERTIARY);
            head.addView(headChevron, new LinearLayout.LayoutParams(dp(20), dp(20)));
            head.setContentDescription(displayName(me) + "，点按查看账号详情");
            head.setOnClickListener(v -> showAccountDetail(me));
        }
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
                meCell(R.drawable.ic_person, ACCENT, "账号管理",
                        label(accounts.size() + " 个", 14, SECONDARY, false),
                        v -> accountManageDialog()),
                meCell(R.drawable.ic_shield, TEAL, "账号隔离状态",
                        label(multiProfile ? "隔离生效" : "共享登录", 14, SECONDARY, false),
                        v -> showIsolationInfo()),
                meCell(R.drawable.ic_lock, CORAL, "加密备份与恢复",
                        label(backupAgeLabel(), 14, SECONDARY, false),
                        v -> backupMenu()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_refresh, ACCENT, "后台保活上限", keepVal, v ->
                        choiceDialog("后台保活上限",
                                new String[]{"1 个（最省内存）", "2 个（推荐）", "3 个（切换更快）"},
                                maxLiveWebViews - 1, idx -> {
                                    maxLiveWebViews = idx + 1;
                                    prefs.edit().putInt("keepaliveCap", maxLiveWebViews).apply();
                                    keepVal.setText(maxLiveWebViews + " 个");
                                    evictOverflow(activeId);
                                    toast("保活上限已设为 " + maxLiveWebViews + " 个账号");
                                })),
                meCell(R.drawable.ic_gear, CORAL, "发现页管理",
                        label(discoverManageLabel(), 14, SECONDARY, false), v ->
                        choiceDialog("发现页管理",
                                new String[]{"剧场+技能都显示", "隐藏剧场", "隐藏技能", "都隐藏"},
                                (!prefs.getBoolean("discoverTheater", true) ? 1 : 0)
                                        + (!prefs.getBoolean("discoverSkills", true) ? 2 : 0) == 3 ? 3
                                        : !prefs.getBoolean("discoverTheater", true) ? 1
                                        : !prefs.getBoolean("discoverSkills", true) ? 2 : 0,
                                idx -> {
                                    prefs.edit()
                                            .putBoolean("discoverTheater", idx == 0 || idx == 2)
                                            .putBoolean("discoverSkills", idx == 0 || idx == 1)
                                            .apply();
                                    toast("发现页入口已更新");
                                    showTab(3); // refresh the value label
                                })),
                meCell(R.drawable.ic_route, TEAL, "代理说明", null, v -> dialog()
                        .setTitle("代理")
                        .setMessage("安卓 WebView 没有可靠的每账号代理 API，AI Pro 不做假代理开关。"
                                + "需要分账号出口时请用系统 VPN/代理；桌面版支持每账号 HTTP/SOCKS5 代理。")
                        .setPositiveButton("打开系统 VPN 设置", (d, w) -> {
                            try {
                                startActivity(new Intent(
                                        android.provider.Settings.ACTION_VPN_SETTINGS));
                            } catch (Exception e) {
                                toast("无法打开 VPN 设置，请在系统设置中手动打开");
                            }
                        })
                        .setNegativeButton("知道了", null).show()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_moon, ACCENT, "深色模式", themeVal, v ->
                        choiceDialog("深色模式",
                                new String[]{"跟随系统", "浅色", "深色", "定时（19:00 后深色）"},
                                themeIndex(), idx -> {
                                    String[] vals = {"system", "light", "dark", "timed"};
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
                meCell(R.drawable.ic_bell, CORAL, "同步完成提醒",
                        label(prefs.getBoolean("notifySync", true) ? "开" : "关",
                                14, SECONDARY, false), v ->
                        choiceDialog("同步完成提醒",
                                new String[]{"开启", "关闭"},
                                prefs.getBoolean("notifySync", true) ? 0 : 1, idx -> {
                                    prefs.edit().putBoolean("notifySync", idx == 0).apply();
                                    toast(idx == 0 ? "已开启同步提醒" : "已关闭同步提醒");
                                    showTab(3);
                                })),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_list, ACCENT, tr("账号排序", "Account sort"),
                        label(sortModeLabel(), 14, SECONDARY, false), v ->
                        choiceDialog("账号排序",
                                new String[]{"最近使用", "名称", "平台", "打开次数"},
                                prefs.getInt("sortMode", 0), idx -> {
                                    prefs.edit().putInt("sortMode", idx).apply();
                                    refreshAll();
                                    showTab(3);
                                })),
                meCell(R.drawable.ic_sun, TEAL, tr("保持屏幕常亮", "Keep screen on"),
                        label(prefs.getBoolean("keepScreenOn", false) ? "开" : "关", 14, SECONDARY, false),
                        v -> togglePref("keepScreenOn", "保持屏幕常亮")),
                meCell(R.drawable.ic_sound, CORAL, tr("声音与触感", "Sound & haptics"),
                        label(feedbackLabel(), 14, SECONDARY, false), v ->
                        choiceDialog("声音与触感",
                                new String[]{"触感+声音", "仅触感", "仅声音", "都关闭"},
                                prefs.getInt("feedbackMode", 0), idx -> {
                                    prefs.edit().putInt("feedbackMode", idx).apply();
                                    showTab(3);
                                })),
                meCell(R.drawable.ic_shake, ACCENT, tr("摇一摇切号", "Shake to switch"),
                        label(prefs.getBoolean("shakeSwitch", false) ? "开" : "关", 14, SECONDARY, false),
                        v -> togglePref("shakeSwitch", "摇一摇切号")),
                meCell(R.drawable.ic_globe, TEAL, tr("语言 / Language", "Language / 语言"),
                        label(tr("中文", "English（主界面）"), 14, SECONDARY, false), v ->
                        choiceDialog("语言 / Language",
                                new String[]{"中文", "English（主界面，弹窗仍为中文）"},
                                "en".equals(prefs.getString("lang", "zh")) ? 1 : 0, idx -> {
                                    prefs.edit().putString("lang", idx == 1 ? "en" : "zh").apply();
                                    recreate();
                                })),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_storage, ACCENT, "缓存与数据占用", storageVal, v ->
                        storageMenu(storageVal)),
                meCell(R.drawable.ic_share, ACCENT, tr("配置导出 / 导入", "Export / import config"),
                        null, v -> configMenu()),
                meCell(R.drawable.ic_clock, CORAL, tr("备份提醒", "Backup reminder"),
                        label(prefs.getBoolean("backupRemindEnabled", true)
                                ? backupAgeLabel() : "已关闭", 14, SECONDARY, false),
                        v -> backupReminderMenu()),
                meCell(R.drawable.ic_health, TEAL, tr("诊断信息", "Diagnostics"), null,
                        v -> showDiagnostics()),
                meCell(R.drawable.ic_book, ACCENT, tr("新手引导", "Getting started"), null,
                        v -> showOnboarding(true)),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_update, CORAL, "检查更新",
                        label("当前 " + APP_VERSION, 14, SECONDARY, false),
                        v -> updateManager.checkForUpdates()),
                meCell(R.drawable.ic_history, TEAL, "更新日志", null, v -> showChangelog()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_info, SECONDARY, "关于 AI Pro", null, v -> showAbout()),
                meCell(R.drawable.ic_file, SECONDARY, "开源许可", null, v -> dialog()
                        .setTitle("开源许可")
                        .setMessage("AI Pro基于 Uki1206/muse-desk（MIT License）优化，"
                                + "参考 ldjx7/multi-agent-account-manager（Apache-2.0）的多账号模式，"
                                + "未复制其代码。界面模式参考微信/QQ 的信息架构，不含其商标与素材。")
                        .setPositiveButton("知道了", null).show()),
                meCell(R.drawable.ic_tab_message_outline, SECONDARY, "意见反馈", null, v -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,
                                Uri.parse("https://github.com/fuckhw-bot/muse-desk-optimized/issues")));
                    } catch (Exception e) {
                        toast("无法打开浏览器");
                    }
                }),
        }));
        View bottomPad = new View(this);
        col.addView(bottomPad, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(24)));
        return page;
    }


    private String discoverManageLabel() {
        boolean theater = prefs.getBoolean("discoverTheater", true);
        boolean skills = prefs.getBoolean("discoverSkills", true);
        return theater && skills ? "全部显示" : theater ? "隐藏技能"
                : skills ? "隐藏剧场" : "都隐藏";
    }

    /** 账号管理: real list -> per-account menu (was toast redirect). */
    private void accountManageDialog() {
        List<String> items = new ArrayList<>();
        for (Account a : accounts) {
            items.add(displayName(a) + " · " + a.platformLabel()
                    + (liveViews.containsKey(a.id) ? " · 已打开" : " · 未打开")
                    + (a.pinned ? " · 已置顶" : ""));
        }
        listDialog("账号管理（" + accounts.size() + "）", items,
                idx -> accountMenu(accounts.get(idx)));
    }

    /** 备份提醒: its own setting (was a duplicate of 加密备份与恢复). */
    private void backupReminderMenu() {
        boolean on = prefs.getBoolean("backupRemindEnabled", true);
        showBottomSheet("备份提醒 · " + backupAgeLabel(),
                new String[]{on ? "关闭备份提醒" : "开启备份提醒（7 天未备份时提醒）",
                        "立即导出加密备份"}, -1,
                new Runnable[]{
                        () -> {
                            prefs.edit().putBoolean("backupRemindEnabled", !on).apply();
                            toast(!on ? "已开启备份提醒" : "已关闭备份提醒");
                            showTab(3);
                        },
                        () -> promptBackupPassword(true),
                });
    }

    /**
     * 双账号剧场 (real relay, was a desktop-only placeholder dialog):
     * pick source + target opened accounts, take the source page text,
     * fill it into the target composer with an instruction, switch to
     * the target for review/send. Nothing is auto-sent.
     */
    private void dualTheater() {
        List<Account> live = new ArrayList<>();
        for (Account a : accounts) if (liveViews.containsKey(a.id)) live.add(a);
        if (live.size() < 2) {
            emptyDialog("双账号剧场",
                    "剧场需要至少 2 个已打开的账号：把一个账号页面里的内容"
                            + "接力填到另一个账号的输入框（点评/续写/对比），"
                            + "你检查后再发送。当前已打开 " + live.size() + " 个。",
                    "去打开账号", () -> showTab(0));
            return;
        }
        List<String> names = new ArrayList<>();
        for (Account a : live) names.add(displayName(a) + " · " + a.platformLabel());
        listDialog("剧场 · 选择内容来源账号", names, srcIdx -> {
            Account src = live.get(srcIdx);
            List<Account> targets = new ArrayList<>();
            List<String> targetNames = new ArrayList<>();
            for (Account a : live) {
                if (a.id.equals(src.id)) continue;
                targets.add(a);
                targetNames.add(displayName(a) + " · " + a.platformLabel());
            }
            listDialog("剧场 · 接力给哪个账号", targetNames, dstIdx -> {
                Account dst = targets.get(dstIdx);
                promptText("剧场接力指令", "让目标账号做什么",
                        "请点评并补充下面的内容，指出问题并给出更好的版本：",
                        true, instruction -> {
                            WebView w = liveViews.get(src.id);
                            if (w == null) { toast("来源账号页面已关闭"); return; }
                            String js = "(function(){var sel=String(window.getSelection()||'');"
                                    + "if(sel.trim())return sel.slice(0,4000);"
                                    + "return document.body?document.body.innerText.slice(-4000):'';})()";
                            w.evaluateJavascript(js, value -> {
                                String text = jsString(value).trim();
                                if (text.isEmpty()) {
                                    toast("来源页面暂无可接力文本");
                                    return;
                                }
                                String payload = instruction.trim() + "\n\n---\n"
                                        + text + "\n---";
                                showAccount(dst.id);
                                uiHandler.postDelayed(() -> {
                                    if (!insertIntoActiveComposer(payload)) {
                                        copyText("theater", payload);
                                    }
                                    toast("已接力到「" + displayName(dst)
                                            + "」，检查后发送");
                                }, 400);
                            });
                        });
            });
        });
    }

    private String themeLabel() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? tr("深色", "Dark") : "light".equals(t) ? tr("浅色", "Light")
                : "timed".equals(t) ? tr("定时（19点后深色）", "Timed") : tr("跟随系统", "System");
    }

    private int themeIndex() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? 2 : "light".equals(t) ? 1 : "timed".equals(t) ? 3 : 0;
    }

    /** i18n shell: zh/en for main surfaces (tabs, titles, key cells). */
    private String tr(String zh, String en) {
        return prefs != null && "en".equals(prefs.getString("lang", "zh")) ? en : zh;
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
        long total = dirSize(getCacheDir()) + dirSize(getFilesDir());
        return formatBytes(total);
    }

    /** 存储分析: category breakdown computed off the main thread. */
    private void storageMenu(TextView valueView) {
        toast("正在分析存储…");
        new Thread(() -> {
            long cache = dirSize(getCacheDir());
            long avatars = dirSize(new File(getFilesDir(), "avatars"));
            long files = dirSize(getFilesDir());
            long webview = dirSize(new File(getDataDir(), "app_webview"));
            long total = cache + files + webview;
            StringBuilder sb = new StringBuilder();
            sb.append("总占用：").append(formatBytes(total)).append("\n\n");
            sb.append("网页数据（登录态/站点存储）：").append(formatBytes(webview))
              .append("（").append(Features18.percentOf(webview, total)).append("%）\n");
            sb.append("缓存：").append(formatBytes(cache))
              .append("（").append(Features18.percentOf(cache, total)).append("%）\n");
            sb.append("头像缓存：").append(formatBytes(avatars)).append("\n");
            sb.append("账号/笔记/清单数据：").append(formatBytes(Math.max(0, files - avatars)))
              .append("\n\n各账号头像：\n");
            File avatarDir = new File(getFilesDir(), "avatars");
            for (Account a : accounts) {
                long sz = a.avatarFile == null ? 0
                        : dirSize(new File(avatarDir, a.avatarFile));
                sb.append("· ").append(displayName(a)).append("：")
                  .append(sz > 0 ? formatBytes(sz) : "未同步").append("\n");
            }
            sb.append("\n清除缓存不会退出登录；清除头像缓存后下次打开对话会重新同步。");
            uiHandler.post(() -> dialog()
                    .setTitle("存储分析")
                    .setMessage(sb.toString())
                    .setPositiveButton("清除缓存", (d, w) -> {
                        for (WebView view : liveViews.values()) view.clearCache(true);
                        new Thread(() -> {
                            deleteRecursive(getCacheDir());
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
                        toast("头像缓存已清除，打开对话后自动重新同步");
                    })
                    .setNegativeButton("关闭", null)
                    .show());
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
                .setMessage("1.8.3：修复头像同步误抓附件文件图标（MD/PDF 等）与会话标题覆盖账号形象/名称；头像与名称候选可信度评分，弱候选不再覆盖已有形象。\n\n1.8.2：修复 19 个图标不显示（矢量 pathData 属性写错，设置中心/搜索/上传等图标缺失），全量图标审计+回归检查。\n\n1.8.1：UI 深度打磨——发现页 4×4 重组+实时计数、28 个新语义图标、弹窗跟随应用主题、表单统一、对比度 AA、聊天加载进度；桌面修复设置中心空白页、mac 红绿灯重叠、命令面板滚动、键盘可达。\n\n1.8.0：新增 42 项功能——Prompt 模板库/快捷短语/收藏夹/剪贴板历史/全局搜索/标签分组/账号备注/批量管理/账号排序/头像框颜色/桌面 UA/无痕账号/页面缩放/阅读模式/页内查找/对话导出/截图分享/总结本页/翻译选中/账号提醒/深链 aipro:// /桌面快捷方式/定时深色/屏幕常亮/声音触感/摇一摇切号/配置导入导出/备份提醒/诊断信息/新手引导/中英切换/账号列表导出/分享账号/双击回顶/每账号清缓存/使用统计/账号健康中心/网络诊断/存储分析/通知中心/最近文件/无障碍描述。\n\n1.7.3：头像改为登录后自动获取（未登录不误抓、不覆盖缓存）；全面对标微信 39 项偏差修复。\n\n1.7.2：UI 设计评审修复（对比度达标、按压态、48dp 触控、顶栏图标尺寸、字阶与动效收敛）。\n\n1.7.1：独立审计修复（版本号统一、平台命名、头像文档起始注入、下载与权限、渲染崩溃恢复）；补齐叠号功能（智能切号/总览/笔记本/群发提问/登录检查/Cookie多格式导入/发现页管理）；全面对标微信规格（中性灰阶+蓝色系）。\n\n1.7.0：聊天「＋」面板改为相册/拍摄/文件上传并打通 WebView 文件选择；"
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

    private void backupMenu() {
        showBottomSheet("加密备份与恢复",
                new String[]{"导出加密备份", "导入加密备份"}, -1,
                new Runnable[]{
                        () -> promptBackupPassword(true),
                        () -> promptBackupPassword(false),
                });
    }

    private void promptBackupPassword(boolean export) {
        EditText input = formInput("备份密码（至少 8 位）", false);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        dialog()
                .setTitle(export ? "导出加密备份" : "导入加密备份")
                .setMessage(export
                        ? "备份只含账号列表与备注（不含登录 Cookie）。密码丢失无法恢复。"
                        : "导入会合并备份中的账号（同 id 跳过），登录状态需重新登录。")
                .setView(dialogForm(input))
                .setPositiveButton("继续", (d, w) -> {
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
                    startActivityForResult(i, export ? REQ_BACKUP_EXPORT : REQ_BACKUP_IMPORT);
                })
                .setNegativeButton("取消", null)
                .show();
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
        new Thread(() -> {
            try {
                if (requestCode == REQ_BACKUP_EXPORT) {
                    File f = new File(getFilesDir(), "accounts.json");
                    String plain = f.exists()
                            ? readAll(new FileInputStream(f)) : "{\"accounts\":[]}";
                    String env = encryptBackup(plain, password);
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(env.getBytes(StandardCharsets.UTF_8));
                    }
                    uiHandler.post(() -> {
                        prefs.edit().putLong("lastBackupAt", System.currentTimeMillis()).apply();
                        logEvent("备份", "加密备份已导出");
                        toast("加密备份已导出");
                    });
                } else {
                    String env = readAll(getContentResolver().openInputStream(uri));
                    String plain = decryptBackup(env, password);
                    JSONObject root = new JSONObject(plain);
                    JSONArray arr = root.optJSONArray("accounts");
                    int added = 0;
                    if (arr != null) {
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject o = arr.getJSONObject(i);
                            String id = o.optString("id", "");
                            if (id.isEmpty() || findAccount(id) != null) continue;
                            Account a = new Account(id,
                                    o.optString("name", "好友"),
                                    o.optString("platform", "muse"),
                                    o.optString("url", ""));
                            a.pinned = o.optBoolean("pinned", false);
                            readAccountExtras(a, o);
                            accounts.add(a);
                            added++;
                        }
                    }
                    int finalAdded = added;
                    uiHandler.post(() -> {
                        saveAccounts();
                        refreshAll();
                        toast("已导入 " + finalAdded + " 个账号，需重新登录");
                    });
                }
            } catch (Exception e) {
                uiHandler.post(() -> toast("备份操作失败：密码错误或文件损坏"));
            }
        }).start();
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
                View d = new View(this);
                d.setBackgroundColor(HAIRLINE);
                LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
                dlp.setMargins(dp(64), 0, 0, 0);
                d.setLayoutParams(dlp);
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
        cell.setPadding(dp(16), 0, dp(12), 0);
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
        chLp.setMargins(dp(4), 0, 0, 0);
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
                        + "Hark 的 Google/Apple 登录可能被内嵌窗口拦截，建议邮箱登录或导入 Cookie。\n"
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

    private void refreshAll() {
        refreshMessageList();
        refreshContacts();
        updateWebHeader();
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
        titles.setPadding(dp(12), 0, dp(8), 0);
        webTitle = label("", 17, INK, true);
        webTitle.setContentDescription("账号名（点按详情，双击回页面顶部）");
        webTitle.setMinHeight(dp(48));
        webTitle.setGravity(Gravity.CENTER_VERTICAL);
        webTitle.setOnClickListener(v -> {
            long now = System.currentTimeMillis();
            if (now - lastTopBarTapAt < 350) {
                lastTopBarTapAt = 0;
                WebView w = liveViews.get(activeId);
                if (w != null) w.evaluateJavascript(
                        "window.scrollTo({top:0,behavior:'smooth'})", null);
                return;
            }
            lastTopBarTapAt = now;
            // Single tap = account detail (was dead); wait out the
            // double-tap window so both gestures keep working.
            uiHandler.postDelayed(() -> {
                if (lastTopBarTapAt == now && inWebView) {
                    Account a = findAccount(activeId);
                    if (a != null) showAccountDetail(a);
                }
            }, 360);
        });
        webTitle.setSingleLine(true);
        webTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(webTitle);
        webBadge = label("", 11, CORAL, true);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.setMargins(dp(6), 0, 0, 0);
        titles.addView(webBadge, blp);
        bar.addView(titles, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView overflow = iconButton(R.drawable.ic_more, "更多操作");
        overflow.setOnClickListener(v -> webOverflowMenu());
        bar.addView(overflow);
        screen.addView(bar);
        View divider = new View(this);
        divider.setBackgroundColor(HAIRLINE);
        screen.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2)));

        stage = new FrameLayout(this);
        stage.setBackgroundColor(PAGE);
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

        // WeChat chat-shell bottom bar: hint field + ⊕ grid panel entry.
        // The real composer lives inside the web page above.
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER_VERTICAL);
        bottom.setBackgroundColor(TAB_BG);
        bottom.setPadding(dp(12), dp(8), dp(12), dp(8));
        TextView hint = label("在上方页面输入框中发消息，＋ 可上传图片/文件", 14, TERTIARY, false);
        hint.setBackground(pressedBg(SEARCH_BG, 6));
        hint.setPadding(dp(12), dp(10), dp(12), dp(10));
        hint.setSingleLine(true);
        hint.setEllipsize(android.text.TextUtils.TruncateAt.END);
        hint.setContentDescription("点按定位到页面输入框");
        hint.setMinHeight(dp(48));
        hint.setGravity(Gravity.CENTER_VERTICAL);
        hint.setOnClickListener(v -> focusPageComposer());
        LinearLayout.LayoutParams hintLp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        hintLp.setMargins(dp(6), 0, dp(6), 0);
        bottom.addView(hint, hintLp);
        ImageView gridBtn = iconView(R.drawable.ic_plus_circle, 48, SECONDARY);
        gridBtn.setContentDescription("更多功能：相册、拍摄、文件");
        gridBtn.setPadding(dp(10), dp(10), dp(10), dp(10)); // 28dp glyph in 48dp target
        gridBtn.setBackground(pressedBg(TAB_BG, 12));
        gridBtn.setOnClickListener(v -> showChatGridMenu());
        bottom.addView(gridBtn, new LinearLayout.LayoutParams(dp(48), dp(48)));
        screen.addView(bottom);
        return screen;
    }

    /** Focus the page's own composer (chat hint bar was toast-only). */
    private void focusPageComposer() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        w.requestFocus();
        String js = "(function(){var el=document.querySelector("
                + "'textarea,[contenteditable=true],input[type=text]');"
                + "if(!el)return 'none';el.scrollIntoView({block:'center'});"
                + "el.focus();return 'ok';})()";
        w.evaluateJavascript(js, value -> {
            if ("ok".equals(jsString(value))) {
                android.view.inputmethod.InputMethodManager imm =
                        (android.view.inputmethod.InputMethodManager)
                                getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) imm.showSoftInput(w,
                        android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
            } else {
                toast("当前页面没有输入框，＋ 可上传图片/文件");
            }
        });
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
        inWebView = false;
        mainRoot.setVisibility(View.VISIBLE);
        webRoot.animate().translationX(dp(56)).alpha(0.6f).setDuration(200)
                .setInterpolator(new android.view.animation.AccelerateInterpolator())
                .withEndAction(() -> {
                    webRoot.setVisibility(View.GONE);
                    webRoot.setTranslationX(0);
                    webRoot.setAlpha(1f);
                }).start();
        WebView w = liveViews.get(activeId);
        if (w != null) {
            w.onPause();
            Account cur = findAccount(activeId);
            if (cur != null && cur.incognito) { // 无痕：退出清缓存/历史（不清登录）
                w.clearCache(true);
                w.clearHistory();
                w.clearFormData();
            }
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
        col.setBackgroundColor(TAB_BG);
        col.setPadding(dp(16), dp(8), dp(16), dp(20));
        View handle = new View(this); // sheet affordance
        handle.setBackground(rounded(TERTIARY, 0, 999));
        LinearLayout.LayoutParams handleLp = new LinearLayout.LayoutParams(dp(36), dp(4));
        handleLp.gravity = Gravity.CENTER_HORIZONTAL;
        handleLp.setMargins(0, 0, 0, dp(16));
        handle.setLayoutParams(handleLp);
        col.addView(handle);
        boolean reading = a != null && readingModeIds.contains(a.id);
        int zoom = a == null ? 100 : a.zoomPercent;
        String[] labels = {"相册", "拍摄", "文件", "刷新",
                "模板", "短语", "页内查找", reading ? "阅读·开" : "阅读模式",
                "截图", "导出对话", "总结本页", "翻译选中",
                "缩小 " + zoom + "%", "放大", "收藏本页", "返回列表"};
        // Distinct semantic icon per action (缩小/放大 previously shared
        // ic_filter; 截图=拍摄, 导出=文件, 翻译=收藏 all collided).
        int[] icons = {R.drawable.ic_image, R.drawable.ic_camera,
                R.drawable.ic_folder, R.drawable.ic_refresh,
                R.drawable.ic_template, R.drawable.ic_smile,
                R.drawable.ic_search, R.drawable.ic_book,
                R.drawable.ic_screenshot, R.drawable.ic_share,
                R.drawable.ic_summary, R.drawable.ic_translate,
                R.drawable.ic_minus_circle, R.drawable.ic_plus_circle,
                R.drawable.ic_star, R.drawable.ic_list};
        Runnable[] actions = {
                () -> triggerPageUpload("image/*"),
                () -> triggerPageUpload("camera"),
                () -> triggerPageUpload("*/*"),
                () -> { WebView w = liveViews.get(activeId); if (w != null) w.reload(); },
                () -> openTemplates(),
                () -> openPhrases(),
                () -> findInPage(),
                () -> toggleReadingMode(),
                () -> screenshotChat(),
                () -> exportConversation(),
                () -> summarizePage(),
                () -> translateSelection(),
                () -> adjustZoom(-1),
                () -> adjustZoom(1),
                () -> favoriteCurrentPage(),
                () -> { showTab(0); exitWebView(); },
        };
        for (int row = 0; row < 4; row++) {
            LinearLayout grid = new LinearLayout(this);
            grid.setOrientation(LinearLayout.HORIZONTAL);
            if (row > 0) grid.setPadding(0, dp(16), 0, 0);
            for (int c = 0; c < 4; c++) {
                final int idx = row * 4 + c;
                LinearLayout item = new LinearLayout(this);
                item.setOrientation(LinearLayout.VERTICAL);
                item.setGravity(Gravity.CENTER);
                FrameLayout tile = new FrameLayout(this);
                tile.setBackground(rounded(SEARCH_BG, 0, 12));
                ImageView icon = iconView(icons[idx], 28, SECONDARY);
                FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(28), dp(28));
                ilp.gravity = Gravity.CENTER;
                tile.addView(icon, ilp);
                item.addView(tile, new LinearLayout.LayoutParams(dp(56), dp(56)));
                TextView text = label(labels[idx], 12, SECONDARY, false);
                text.setGravity(Gravity.CENTER);
                text.setSingleLine(true);
                text.setPadding(0, dp(6), 0, 0);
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
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT);
        }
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
        uiHandler.postDelayed(() -> {
            if (mode.equals(pendingAcceptOverride)) pendingAcceptOverride = null;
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
        String override = pendingAcceptOverride;
        pendingAcceptOverride = null;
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
            if (cameraOnly && cameraIntent != null) {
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
        for (Uri u : uris) recordRecentFile(u.toString(), "上传文件");
        cb.onReceiveValue(uris.isEmpty() ? null : uris.toArray(new Uri[0]));
        pendingCameraUri = null;
        pendingCameraFile = null;
    }

    // ------------------------------------------- avatar/name auto-sync

    private boolean isLoginUrl(Account a, String url) {
        return LoginState.isLoginUrl(a == null ? "custom" : a.platform, url);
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

    /** Periodic refresh: only accounts previously confirmed logged in. */
    private final Runnable profilePollTask = new Runnable() {
        @Override public void run() {
            for (Account a : accounts) {
                if ("custom".equals(a.platform) || !liveViews.containsKey(a.id)) continue;
                LoginState.State st = profileState(a);
                if (st == LoginState.State.NOT_LOGGED_IN
                        || st == LoginState.State.CHECKING
                        || st == LoginState.State.LOGGED_IN_SYNCING) continue;
                long lastSync = lastProfileSyncAt.containsKey(a.id)
                        ? lastProfileSyncAt.get(a.id) : 0;
                long lastCheck = lastProfileCheckAt.containsKey(a.id)
                        ? lastProfileCheckAt.get(a.id) : 0;
                if (st == LoginState.State.SYNCED
                        && System.currentTimeMillis() - lastSync < 10 * 60_000) continue;
                if (st == LoginState.State.SYNC_FAILED
                        && System.currentTimeMillis() - lastCheck
                                < LoginState.retryDelayMs(LoginState.MAX_ATTEMPTS)) continue;
                checkLoginAndSync(a, false);
            }
            uiHandler.postDelayed(this, 60_000);
        }
    };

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
            "(function(){try{if(window.__mhHooked)return;window.__mhHooked=true;"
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
            + "var of=window.fetch;"
            + "if(of){window.fetch=function(){var args=arguments;"
            + "var url='';try{url=typeof args[0]==='string'?args[0]:(args[0]&&args[0].url)||'';}catch(e){}"
            + "var p=of.apply(this,args);"
            + "p.then(function(r){try{r.clone().text().then(function(t){"
            + "window.__mhScanIdentity(t,url,'api-user');}).catch(function(){});}catch(e){}}).catch(function(){});"
            + "return p;};}"
            + "var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;"
            + "XMLHttpRequest.prototype.open=function(){this.__mhUrl=arguments[1];return ox.apply(this,arguments);};"
            + "XMLHttpRequest.prototype.send=function(){var x=this;"
            + "x.addEventListener('load',function(){try{"
            + "window.__mhScanIdentity(x.responseText,x.__mhUrl||'','api-user');}catch(e){}});"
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
        toast("正在确认登录状态…");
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
        profileCheckInFlight.add(a.id);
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
            long lastSync = lastProfileSyncAt.containsKey(a.id)
                    ? lastProfileSyncAt.get(a.id) : 0;
            if (!force && wasSynced && hasAvatar(a)
                    && System.currentTimeMillis() - lastSync < 10 * 60_000) {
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
        // --- name ---
        if (bestName != null) {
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

        // --- avatar ---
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
            profileSyncAttempts.remove(a.id);
            lastProfileSyncAt.put(a.id, System.currentTimeMillis()
                    - (uncertain ? 8 * 60_000 : 0));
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
                } else if (avatar.startsWith("http")) {
                    java.net.HttpURLConnection conn =
                            (java.net.HttpURLConnection) new java.net.URL(avatar).openConnection();
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    String cookies = cookieManagerFor(a).getCookie(avatar);
                    if (cookies != null) conn.setRequestProperty("Cookie", cookies);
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
                    a.avatarConfidence = verdict.score;
                    a.avatarSource = cand.source;
                    avatarCache.put(a.id, scaled);
                    saveAccounts();
                    profileSyncAttempts.remove(a.id);
                    lastProfileSyncAt.put(a.id, System.currentTimeMillis());
                    setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                    logEvent("形象同步", "「" + displayName(a) + "」形象已同步");
                    if (prefs != null && prefs.getBoolean("notifySync", true)) {
                        toast("「" + displayName(a) + "」形象已同步");
                    }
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
        a.avatarConfidence = 0;
        a.nameConfidence = 0;
        a.avatarSource = "";
        a.nameSource = "";
        saveAccounts();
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
            t.setPadding(dp(16), dp(8), dp(16), dp(8));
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
            row.setPadding(dp(16), dp(8), dp(16), dp(8));
            row.setMinimumHeight(dp(56));
            row.setEnabled(!isDisabled);
            row.setContentDescription(labels[i] + (isDisabled ? "（不可用）" : ""));
            if (!isDisabled) {
                row.setOnClickListener(v -> {
                    dialog.dismiss();
                    if (actions[idx] != null) actions[idx].run();
                });
            }
            sheet.addView(row);
            if (i < labels.length - 1) {
                View d = new View(this);
                d.setBackgroundColor(HAIRLINE);
                LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
                dlp.setMargins(dp(16), 0, dp(16), 0);
                d.setLayoutParams(dlp);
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
        search.setPadding(dp(8), 0, 0, 0);
        searchWrap.addView(search, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(48));
        slp.setMargins(dp(16), dp(16), dp(16), dp(8));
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
                    row.addView(glyph, new LinearLayout.LayoutParams(dp(44), dp(44)));
                    LinearLayout texts = new LinearLayout(this);
                    texts.setOrientation(LinearLayout.VERTICAL);
                    texts.setPadding(dp(12), 0, 0, 0);
                    texts.addView(label(PLATFORM_LABELS[i], 16, INK, false));
                    TextView url = label("custom".equals(PLATFORM_IDS[i])
                                    ? "输入任意网址" // was example.com placeholder
                                    : PLATFORM_URLS[i].replace("https://", ""),
                            12, SECONDARY, false);
                    url.setPadding(0, dp(2), 0, 0);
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
                    if (moreInRegion) list.addView(insetDivider(72)); // text edge
                }
            }
            if (list.getChildCount() == 0) {
                TextView none = label("没有匹配的平台，换个关键词试试", 14, SECONDARY, false);
                none.setGravity(Gravity.CENTER);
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

    @SuppressLint("RequiresFeature")
    private WebView obtainWebView(Account account) {
        WebView existing = liveViews.get(account.id);
        if (existing != null) return existing;

        WebView w = new WebView(this);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            // Must set the profile before any load.
            WebViewCompat.setProfile(w, "muse-acct-" + account.id);
        }
        WebSettings s = w.getSettings();
        if (account.desktopUa) s.setUserAgentString(DESKTOP_UA); // 桌面模式 UA
        s.setTextZoom(account.zoomPercent); // 页面缩放（每账号持久化）
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        w.setContentDescription(displayName(account) + "的对话页面");
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                ProfileStore.getInstance().getOrCreateProfile("muse-acct-" + account.id)
                        .getCookieManager().setAcceptThirdPartyCookies(w, true);
            } else {
                CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
            }
        } catch (Exception ignored) { }

        w.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                view.evaluateJavascript(IDENTITY_HOOK_SCRIPT, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (webProgress != null && account.id.equals(activeId)) {
                    webProgress.setVisibility(View.GONE);
                }
                // Navigation only schedules a login CHECK; avatar/name
                // fetch waits for a logged_in verdict (guest pages share
                // the app URL, so URL alone never proves login).
                if (isLoginUrl(account, url)) applyNotLoggedIn(account);
                else scheduleProfileSync(account);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url,
                    boolean isReload) {
                super.doUpdateVisitedHistory(view, url, isReload);
                // SPA login transition (login page -> app page, no reload).
                if (isLoginUrl(account, url)) applyNotLoggedIn(account);
                else scheduleProfileSync(account);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req,
                                        android.webkit.WebResourceError error) {
                super.onReceivedError(view, req, error);
                if (req.isForMainFrame()) {
                    if (webProgress != null) webProgress.setVisibility(View.GONE);
                    if (inWebView && account.id.equals(activeId)) {
                        toast("页面加载失败，请检查网络后点「＋ → 刷新」重试");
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
                refreshAll();
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String scheme = req.getUrl().getScheme();
                if ("https".equals(scheme) || "http".equals(scheme)) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl()));
                } catch (Exception ignored) { }
                return true;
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
                runOnUiThread(() -> dialog()
                        .setTitle("网页请求设备权限")
                        .setMessage("「" + account.platformLabel() + "」页面请求使用："
                                + permissionLabels(request.getResources())
                                + "\n仅在你确认后授予当前页面。")
                        .setPositiveButton("允许", (d, w2) -> request.grant(request.getResources()))
                        .setNegativeButton("拒绝", (d, w2) -> request.deny())
                        .setOnCancelListener(d -> request.deny())
                        .show());
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture, android.os.Message resultMsg) {
                // OAuth popups: load in the same account view so the login
                // flow stays inside this account's profile.
                WebView popup = new WebView(MainActivity.this);
                if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    WebViewCompat.setProfile(popup, "muse-acct-" + account.id);
                }
                popup.getSettings().setJavaScriptEnabled(true);
                popup.getSettings().setDomStorageEnabled(true);
                popup.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        view.loadUrl(r.getUrl().toString());
                        return true;
                    }
                });
                WebView.WebViewTransport transport =
                        (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popup);
                resultMsg.sendToTarget();
                return true;
            }
        });

        // Inject identity hook before page scripts run (document-start),
        // so early API JSON responses are not missed. Falls back to
        // onPageStarted evaluateJavascript on older WebViews.
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(w, IDENTITY_HOOK_SCRIPT,
                        Collections.singleton("*"));
            }
        } catch (Exception ignored) { }
        w.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            try {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setMimeType(mimeType);
                req.addRequestHeader("User-Agent", userAgent);
                String cookies = cookieManagerFor(account).getCookie(url);
                if (cookies != null) req.addRequestHeader("Cookie", cookies);
                req.setTitle(URLUtil.guessFileName(url, contentDisposition, mimeType));
                req.setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,
                        URLUtil.guessFileName(url, contentDisposition, mimeType));
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) { dm.enqueue(req); toast("已开始下载到系统下载目录"); }
            } catch (Exception e) {
                toast("下载失败：" + e.getMessage());
            }
        });
        liveViews.put(account.id, w);
        evictOverflow(account.id);
        w.loadUrl(account.homeUrl());
        return w;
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
        while (liveViews.size() > maxLiveWebViews) {
            String eldest = null;
            for (String id : liveViews.keySet()) {
                if (!id.equals(keepId)) { eldest = id; break; }
            }
            if (eldest == null) break;
            WebView w = liveViews.remove(eldest);
            if (w != null) {
                stage.removeView(w);
                w.stopLoading();
                w.destroy(); // hibernate: profile cookies persist
            }
        }
    }

    private void showAccount(String id) {
        Account a = findAccount(id);
        if (a == null) return;
        activeId = id;
        a.lastUsed = System.currentTimeMillis();
        if (!a.incognito) a.openCount++; // 使用统计（无痕账号不记录）
        saveAccounts();
        updateDynamicShortcuts();
        boolean wasInWebView = inWebView;
        inWebView = true;
        mainRoot.setVisibility(View.GONE);
        webRoot.setVisibility(View.VISIBLE);
        if (!wasInWebView) { // WeChat push: 200ms ease-out slide-in, no bounce
            webRoot.setTranslationX(dp(56));
            webRoot.setAlpha(0.6f);
            webRoot.animate().translationX(0).alpha(1f).setDuration(200)
                    .setInterpolator(new android.view.animation.DecelerateInterpolator())
                    .start();
        }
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
            if (show) w.onResume(); else w.onPause();
        }
        WebView active = liveViews.get(id);
        if (active != null) active.evaluateJavascript(IDENTITY_HOOK_SCRIPT, null);
        scheduleProfileSync(a);
        refreshAll();
    }

    // ------------------------------------------------------ account admin

    private interface NameCallback { void onName(String name); }

    private void promptName(String title, String initial, NameCallback cb) {
        EditText input = formInput(title, false);
        input.setText(initial);
        LinearLayout holder = new LinearLayout(this);
        holder.setPadding(dp(24), dp(8), dp(24), 0);
        holder.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        input.setSelection(initial.length());
        dialog()
                .setTitle(title)
                .setView(holder)
                .setPositiveButton("确定", (d, w) -> {
                    String name = input.getText().toString().trim();
                    if (name.isEmpty()) toast("名称不能为空");
                    else cb.onName(name);
                })
                .setNegativeButton("取消", null)
                .show();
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
                String clean = url.startsWith("https://") ? url
                        : url.startsWith("http://") ? url : "https://" + url;
                if (Uri.parse(clean).getHost() == null) {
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

    @SuppressLint("RequiresFeature")
    private CookieManager cookieManagerFor(Account a) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            return ProfileStore.getInstance()
                    .getOrCreateProfile("muse-acct-" + a.id).getCookieManager();
        }
        return CookieManager.getInstance();
    }

    private void promptCookieImport(Account a) {
        EditText input = formInput("粘贴 Cookie 请求头", true);
        input.setMinLines(3);
        dialog()
                .setTitle("Cookie 登录 · " + a.name)
                .setMessage("用于绕过 Google/Apple 内嵌登录拦截。Cookie 等同登录凭证，只从你自己的浏览器复制；它只写入该账号的隔离配置，不保存到账号文件、不导出。"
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
        java.util.Set<String> allowed = new java.util.HashSet<>();
        allowed.add(a.cookieDomain());
        if ("muse".equals(a.platform)) { allowed.add(".meta.com"); allowed.add(".muse.ai"); }
        int count = 0;
        try {
            if (text.startsWith("[")) {
                JSONArray arr = new JSONArray(text);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    String domain = o.optString("domain", a.cookieDomain());
                    if (!allowed.contains(domain) && !allowed.contains("." + domain)) continue;
                    String name = o.optString("name"), value = o.optString("value");
                    if (name.isEmpty()) continue;
                    cm.setCookie("https://" + domain.replaceFirst("^\\.", ""),
                            name + "=" + value + "; Path=" + o.optString("path", "/")
                                    + "; Secure; Domain=" + domain);
                    count++;
                }
                return count;
            }
        } catch (Exception ignored) { }
        boolean netscape = text.contains("\t");
        for (String line : text.split("\n")) {
            line = line.trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            if (netscape && line.contains("\t")) {
                String[] f = line.split("\t");
                if (f.length < 7) continue;
                String domain = f[0].trim();
                if (!allowed.contains(domain)) continue;
                cm.setCookie("https://" + domain.replaceFirst("^\\.", ""),
                        f[5].trim() + "=" + f[6].trim() + "; Path=" + f[2].trim()
                                + "; Secure; Domain=" + domain);
                count++;
            } else {
                String header = line.toLowerCase().startsWith("cookie:")
                        ? line.substring(7).trim() : line;
                for (String part : header.split(";")) {
                    String pair = part.trim();
                    int eq = pair.indexOf('=');
                    if (eq <= 0) continue;
                    String domain = a.cookieDomain();
                    cm.setCookie(a.homeUrl(), pair + "; Path=/; Secure"
                            + (domain.isEmpty() ? "" : "; Domain=" + domain));
                    count++;
                }
            }
        }
        return count;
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
                + "\n收藏：" + (a.favorite ? "是" : "否")
                + " · 打开次数：" + a.openCount
                + "\n桌面 UA：" + (a.desktopUa ? "开" : "关")
                + " · 无痕：" + (a.incognito ? "开" : "关")
                + " · 缩放：" + a.zoomPercent + "%"
                + "\n提醒：" + (a.reminderAt > System.currentTimeMillis()
                        ? new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT)
                                .format(new Date(a.reminderAt)) : "无");
        AlertDialog detail = dialog()
                .setTitle(displayName(a) + " · 账号详情")
                .setMessage(msg)
                .setPositiveButton("同步形象", (d, w) -> manualSyncProfile(a))
                .setNeutralButton("打开对话", (d, w) -> showAccount(a.id))
                .setNegativeButton("关闭", null)
                .create();
        detail.show();
        if ("custom".equals(a.platform)) {
            Button syncBtn = detail.getButton(AlertDialog.BUTTON_POSITIVE);
            syncBtn.setEnabled(false); // custom sites have no profile sync
            syncBtn.setText("同步形象（不支持）");
        }
    }

    private void accountMenu(Account a) {
        boolean isCurrent = inWebView && a.id.equals(activeId);
        showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                new String[]{"打开对话", "备注（重命名）",
                        a.pinned ? "取消置顶" : "置顶",
                        a.favorite ? "取消收藏" : "收藏账号",
                        "编辑标签", "账号备注", "头像框颜色",
                        "定时提醒", "分享账号",
                        a.desktopUa ? "关闭桌面模式 UA" : "桌面模式 UA",
                        a.incognito ? "关闭无痕模式" : "无痕模式",
                        "清除网页缓存",
                        "同步形象", "账号详情",
                        "导入 Cookie 登录", "清除登录状态", "删除好友"},
                new int[]{15, 16},
                isCurrent && "custom".equals(a.platform) ? new int[]{0, 12}
                        : isCurrent ? new int[]{0}
                        : "custom".equals(a.platform) ? new int[]{12} : new int[0],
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
                        () -> {
                            a.favorite = !a.favorite;
                            saveAccounts(); refreshAll();
                            toast(a.favorite ? "已收藏「" + displayName(a) + "」" : "已取消收藏");
                        },
                        () -> editTags(a),
                        () -> editNote(a),
                        () -> chooseFrameColor(a),
                        () -> setReminder(a),
                        () -> shareAccount(a),
                        () -> toggleDesktopUa(a),
                        () -> toggleIncognito(a),
                        () -> clearWebCache(a),
                        () -> manualSyncProfile(a),
                        () -> showAccountDetail(a),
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
                                .setNegativeButton("取消", null)
                                .show(),
                });
    }

    @SuppressLint("RequiresFeature")
    private void clearAccountData(Account a, boolean deleting) {
        clearAvatarCache(a);
        saveAccounts();
        WebView w = liveViews.remove(a.id);
        if (w != null) {
            stage.removeView(w);
            w.stopLoading();
            w.destroy();
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try {
                ProfileStore store = ProfileStore.getInstance();
                Profile p = store.getProfile("muse-acct-" + a.id);
                if (p != null) {
                    p.getCookieManager().removeAllCookies(null);
                    p.getWebStorage().deleteAllData();
                    if (deleting) store.deleteProfile("muse-acct-" + a.id);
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
        clearAccountData(a, true);
        accounts.remove(a);
        if (accounts.isEmpty()) {
            accounts.add(new Account(UUID.randomUUID().toString(), "Muse 1"));
        }
        if (a.id.equals(activeId)) activeId = accounts.get(0).id;
        saveAccounts();
        if (wasOpen) exitWebView(); else refreshAll();
    }


    // ------------------------------------------- 叠号-style tools (WeChat homes)
    /** 智能切号: least-recently-used account of same platform (quota data
     *  needs private protocols, so recency is the honest signal). */
    private void smartSwitch() {
        Account cur = findAccount(activeId);
        Account best = null;
        for (Account a : accounts) {
            if (cur != null && a.id.equals(cur.id)) continue;
            if (cur != null && !a.platform.equals(cur.platform)) continue;
            if (best == null || a.lastUsed < best.lastUsed) best = a;
        }
        if (best == null) { toast("没有同平台的其他账号可切换"); return; }
        toast("智能切号 → " + displayName(best));
        showAccount(best.id);
    }

    private void accountOverview() {
        StringBuilder sb = new StringBuilder();
        for (Account a : accounts) {
            sb.append(displayName(a)).append(" · ").append(a.platformLabel())
              .append(liveViews.containsKey(a.id) ? " · 已打开" : " · 未打开")
              .append(a.avatarFile != null ? " · 头像已同步" : " · 头像未同步")
              .append("\n最近使用：")
              .append(a.lastUsed > 0 ? timeLabel(a.lastUsed) : "从未").append("\n\n");
        }
        dialog().setTitle("账号总览（" + accounts.size() + "）")
                .setMessage(sb.toString().trim())
                .setPositiveButton("关闭", null).show();
    }

    /** 账号健康中心: login state + avatar + usage + flags per account. */
    private void healthCheck() {
        StringBuilder sb = new StringBuilder();
        int loggedIn = 0, notLoggedIn = 0, unknown = 0;
        for (Account a : accounts) {
            WebView w = liveViews.get(a.id);
            String state = w == null ? "未打开（不猜测登录态）"
                    : LoginState.label(profileState(a));
            if (w != null) {
                scheduleProfileSync(a); // re-probe live views
                LoginState.State st = profileState(a);
                if (st == LoginState.State.SYNCED
                        || st == LoginState.State.LOGGED_IN_SYNCING) loggedIn++;
                else if (st == LoginState.State.NOT_LOGGED_IN) notLoggedIn++;
                else unknown++;
            } else unknown++;
            sb.append(a.favorite ? "[收藏] " : "").append(displayName(a))
              .append(" · ").append(a.platformLabel()).append("\n  ")
              .append(state)
              .append(a.avatarFile != null ? " · 头像已同步" : " · 头像未同步")
              .append(" · 打开 ").append(a.openCount).append(" 次")
              .append("\n  最近使用：")
              .append(a.lastUsed > 0 ? timeLabel(a.lastUsed) : "从未");
            if (!a.tags.isEmpty()) sb.append(" · 标签 ").append(a.tags);
            if (a.incognito) sb.append(" · 无痕");
            if (a.desktopUa) sb.append(" · 桌面UA");
            if (a.reminderAt > System.currentTimeMillis()) sb.append(" · 有提醒");
            sb.append("\n\n");
        }
        String head = "共 " + accounts.size() + " 个账号 · 已确认登录 " + loggedIn
                + " · 未登录 " + notLoggedIn + " · 未确认 " + unknown + "\n\n";
        dialog().setTitle("账号健康中心")
                .setMessage(head + sb.toString().trim())
                .setPositiveButton("导出账号列表", (d, w) -> exportAccountList(accounts))
                .setNeutralButton("网络诊断", (d, w) -> networkDiagnostics())
                .setNegativeButton("关闭", null).show();
    }

    private File notesFile() { return new File(getFilesDir(), "notes.md"); }

    /** 全局笔记本: local Markdown notes, exportable, insertable into chat. */
    private void openNotes() { openNotes(null); }

    private void openNotes(String draft) {
        EditText input = formInput("Markdown 笔记（保存在本机）…", true);
        input.setMinLines(10);
        String original = "";
        try {
            if (notesFile().exists()) original = readAll(new FileInputStream(notesFile()));
        } catch (Exception ignored) { }
        input.setText(draft != null ? draft : original);
        final String loadedNotes = original;
        dialog().setTitle("全局笔记本")
                .setView(dialogForm(input))
                .setPositiveButton("保存", (d, w) -> {
                    try (FileOutputStream out = new FileOutputStream(notesFile())) {
                        out.write(input.getText().toString().getBytes(StandardCharsets.UTF_8));
                        toast("笔记已保存");
                    } catch (Exception e) { toast("保存失败：" + e.getMessage()); }
                })
                .setNeutralButton("复制全文", (d, w) -> {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("notes", input.getText()));
                    toast("已复制，可粘贴到任意账号对话");
                })
                .setNegativeButton("关闭", (d, w) -> {
                    if (!input.getText().toString().equals(loadedNotes)) {
                        dialog().setTitle("放弃未保存的修改？")
                                .setMessage("笔记有未保存的修改，关闭将丢失。")
                                .setPositiveButton("放弃修改", null)
                                .setNeutralButton("继续编辑", (d2, w2) ->
                                        openNotes(input.getText().toString()))
                                .show();
                    }
                }).show();
    }

    /** 群发提问: same prompt into every live account composer (web
     *  automation; user reviews and sends in each page). */
    private void groupBroadcast() {
        if (liveViews.isEmpty()) { toast("先打开至少一个账号对话再群发"); return; }
        EditText input = formInput("要发给所有已打开账号的问题…", true);
        input.setMinLines(3);
        dialog().setTitle("群发提问（" + liveViews.size() + " 个已打开账号）")
                .setView(dialogForm(input))
                .setPositiveButton("填入各账号输入框", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) { toast("问题不能为空"); return; }
                    String js = "(function(){var t=" + JSONObject.quote(text) + ";"
                            + "var el=document.querySelector('textarea,[contenteditable=true]');"
                            + "if(!el)return 'none';el.focus();"
                            + "if(el.tagName==='TEXTAREA'){var s=Object.getOwnPropertyDescriptor("
                            + "window.HTMLTextAreaElement.prototype,'value').set;s.call(el,t);"
                            + "el.dispatchEvent(new Event('input',{bubbles:true}));}"
                            + "else{document.execCommand('selectAll',false,null);"
                            + "document.execCommand('insertText',false,t);}"
                            + "return 'ok';})()";
                    final int[] filled = {0};
                    final int total = liveViews.size();
                    for (WebView view : liveViews.values()) {
                        view.evaluateJavascript(js, value -> {
                            if ("ok".equals(jsString(value))) filled[0]++;
                        });
                    }
                    uiHandler.postDelayed(() -> toast(filled[0] > 0
                            ? "已填入 " + filled[0] + "/" + total
                                    + " 个账号，请逐个检查后发送"
                            : "没有账号页面找到输入框，未填入"), 600);
                })
                .setNegativeButton("取消", null).show();
    }

    // ------------------------------------------------- inventory (skills)

    private View buildInventoryPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(CANVAS);
        bar.setPadding(dp(4), dp(4), dp(16), dp(4));
        ImageView back = iconButton(R.drawable.ic_back, "返回发现");
        back.setOnClickListener(v -> showTab(2));
        bar.addView(back);
        TextView title = label("技能 · MCP 共享中心", 17, INK, true); // match entry name
        bar.addView(title, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        page.addView(bar);
        page.addView(buildInventoryPanel(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return page;
    }

    private void openInventory() {
        inventoryOpen = true;
        for (View page : tabPages) page.setVisibility(View.GONE);
        inventoryPage.setVisibility(View.VISIBLE);
        loadInventoryIntoUi();
    }

    private View buildInventoryPanel() {
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        scroll.setBackgroundColor(CANVAS);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(16), dp(12), dp(16), dp(24));
        scroll.addView(col);

        TextView hint = label(
                "导入/导出桌面版 MuseDesk 的盘点 JSON："
                        + "[{\"kind\":\"skill\",\"name\":…,\"description\":…,\"skillContent\":…},"
                        + " {\"kind\":\"mcp\",\"name\":…,\"mcpUrl\":…,\"mcpTransport\":…,\"mcpCommand\":…}]。"
                        + "内容只保存在本机，不会自动发送给任何账号。技能/MCP 同步仅适用于 Muse 账号，Hark/自定义账号不会被同步。",
                13, SECONDARY, false);
        hint.setLineSpacing(0, 1.4f);
        hint.setPadding(0, 0, 0, dp(12));
        col.addView(hint);

        TextView inventorySummary = label("", 14, ACCENT_TEXT, true);
        this.inventorySummary = inventorySummary;
        col.addView(inventorySummary);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(12), 0, 0);
        Button importFile = chipButton("从文件导入");
        importFile.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("application/json");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, REQ_IMPORT);
        });
        Button exportFile = chipButton("导出文件");
        exportFile.setOnClickListener(v -> {
            if (inventoryText.getText().toString().trim().isEmpty()) {
                toast("清单为空，先导入或粘贴 JSON 再导出");
                return;
            }
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.setType("application/json");
            i.putExtra(Intent.EXTRA_TITLE, "skills-mcp-inventory.json");
            startActivityForResult(i, REQ_EXPORT);
        });
        Button copy = chipButton("复制");
        copy.setOnClickListener(v -> {
            if (inventoryText.getText().toString().trim().isEmpty()) {
                toast("清单为空，无可复制内容");
                return;
            }
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("inventory", inventoryText.getText()));
            toast("已复制到剪贴板");
        });
        for (Button b : new Button[]{importFile, exportFile, copy}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(48), 1f);
            if (b != importFile) lp.setMargins(dp(8), 0, 0, 0);
            b.setLayoutParams(lp);
            row.addView(b);
        }
        col.addView(row);

        inventoryText = new EditText(this);
        inventoryText.setHint("把盘点 JSON 粘贴到这里，或从文件导入…");
        inventoryText.setHintTextColor(SECONDARY);
        inventoryText.setTextColor(INK);
        inventoryText.setTextSize(12 * fontScale);
        inventoryText.setGravity(Gravity.TOP);
        inventoryText.setBackground(rounded(PAGE, HAIRLINE, 12));
        inventoryText.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(320));
        lp.setMargins(0, dp(12), 0, dp(12));
        col.addView(inventoryText, lp);

        Button save = chipButton("校验并保存");
        save.setBackground(pressedBg(PRIMARY, 8));
        save.setTextColor(Color.WHITE);
        save.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(48)));
        save.setOnClickListener(v -> saveInventory(inventoryText.getText().toString()));
        col.addView(save);

        loadInventoryIntoUi();
        return scroll;
    }

    private File inventoryFile() {
        return new File(getFilesDir(), "skills-mcp-inventory.json");
    }

    private void loadInventoryIntoUi() {
        try {
            File f = inventoryFile();
            if (f.exists()) {
                String text = readAll(new FileInputStream(f));
                inventoryText.setText(text);
                inventorySummary.setText(summarize(text));
            } else {
                inventorySummary.setText("尚未导入任何技能/MCP 清单");
            }
        } catch (Exception e) {
            inventorySummary.setText("读取清单失败：" + e.getMessage());
        }
    }

    private String summarize(String json) {
        try {
            JSONArray arr = new JSONArray(json);
            int skills = 0, mcps = 0;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if ("skill".equals(o.optString("kind"))) skills++;
                else if ("mcp".equals(o.optString("kind"))) mcps++;
            }
            return "已收录 " + skills + " 个 skill · " + mcps + " 个 MCP/Connector";
        } catch (Exception e) {
            return "JSON 格式不正确：" + e.getMessage();
        }
    }

    private void saveInventory(String json) {
        String summary = summarize(json);
        if (summary.startsWith("JSON")) {
            toast(summary);
            return;
        }
        try (FileOutputStream out = new FileOutputStream(inventoryFile())) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            toast("保存失败：" + e.getMessage());
            return;
        }
        inventorySummary.setText(summary);
        toast("已保存：" + summary);
    }

    // ============================================== 1.8.0 feature set
    // One home per function: tools in 发现, settings in 我, per-account
    // actions in the account long-press menu, page actions in chat ＋.

    private void readAccountExtras(Account a, JSONObject o) {
        a.tags = o.optString("tags", "");
        a.note = o.optString("note", "");
        a.favorite = o.optBoolean("favorite", false);
        a.frameColor = o.optInt("frameColor", 0);
        a.desktopUa = o.optBoolean("desktopUa", false);
        a.incognito = o.optBoolean("incognito", false);
        a.zoomPercent = Math.max(50, Math.min(250, o.optInt("zoomPercent", 100)));
        a.reminderAt = o.optLong("reminderAt", 0);
        a.openCount = o.optInt("openCount", 0);
        a.avatarConfidence = Math.max(0, Math.min(98, o.optInt("avatarConfidence", 0)));
        a.nameConfidence = Math.max(0, Math.min(98, o.optInt("nameConfidence", 0)));
        a.avatarSource = o.optString("avatarSource", "");
        a.nameSource = o.optString("nameSource", "");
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
    }

    private void copyText(String labelText, String text) {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText(labelText, text));
        recordClip(text);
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
        LinearLayout holder = new LinearLayout(this);
        holder.setPadding(dp(24), dp(8), dp(24), 0);
        holder.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        dialog()
                .setTitle(title)
                .setView(holder)
                .setPositiveButton("确定", (d, w) -> cb.onText(input.getText().toString()))
                .setNegativeButton("取消", null)
                .show();
    }

    private interface IndexCallback { void onIndex(int idx); }

    private void listDialog(String title, List<String> items, IndexCallback cb) {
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
                + "var el=document.querySelector('textarea,[contenteditable=true]');"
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

    private void feedback(View v) {
        int mode = prefs == null ? 0 : prefs.getInt("feedbackMode", 0);
        if (mode == 0 || mode == 1) {
            v.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP);
        }
        if (mode == 0 || mode == 2) {
            v.playSoundEffect(android.view.SoundEffectConstants.CLICK);
        }
    }

    private String feedbackLabel() {
        String[] labels = {"触感+声音", "仅触感", "仅声音", "都关闭"};
        return labels[Math.max(0, Math.min(3, prefs.getInt("feedbackMode", 0)))];
    }

    private String sortModeLabel() {
        String[] labels = {"最近使用", "名称", "平台", "打开次数"};
        return labels[Math.max(0, Math.min(3, prefs.getInt("sortMode", 0)))];
    }

    private void togglePref(String key, String labelText) {
        boolean now = !prefs.getBoolean(key, false);
        prefs.edit().putBoolean(key, now).apply();
        if ("keepScreenOn".equals(key)) applyKeepScreenOn();
        if ("shakeSwitch".equals(key)) {
            if (now) registerShake(); else unregisterShake();
        }
        toast(labelText + (now ? "已开启" : "已关闭"));
        showTab(3);
    }

    private void applyKeepScreenOn() {
        if (prefs != null && prefs.getBoolean("keepScreenOn", false)) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    // ------------------------------------------------- notification center
    private void logEvent(String title, String body) {
        if (prefs == null) return;
        JSONArray arr = jsonArrayPref("notifCenter18");
        JSONArray out = new JSONArray();
        try {
            out.put(new JSONObject()
                    .put("time", System.currentTimeMillis())
                    .put("title", title).put("body", body).put("read", false));
            for (int i = 0; i < arr.length() && out.length() < 50; i++) out.put(arr.get(i));
        } catch (Exception ignored) { }
        saveJsonArrayPref("notifCenter18", out);
    }

    private int unreadCount() {
        JSONArray arr = jsonArrayPref("notifCenter18");
        int n = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && !o.optBoolean("read", false)) n++;
        }
        return n;
    }

    private void openNotificationCenter() {
        JSONArray arr = jsonArrayPref("notifCenter18");
        if (arr.length() == 0) {
            emptyDialog("通知中心",
                    "暂无消息。形象同步、备份、提醒、截图等事件会记录在这里，"
                            + "未读消息会在「发现」标签上显示红点。",
                    null, null);
            return;
        }
        List<String> items = new ArrayList<>();
        SimpleDateFormat fmt = new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            items.add((o.optBoolean("read", false) ? "" : "[未读] ")
                    + fmt.format(new Date(o.optLong("time"))) + " "
                    + o.optString("title") + "：" + Features18.truncate(o.optString("body"), 40));
        }
        dialog()
                .setTitle("通知中心")
                .setItems(items.toArray(new String[0]), (d, which) -> {
                    JSONObject o = arr.optJSONObject(which);
                    if (o != null) {
                        try { o.put("read", true); } catch (Exception ignored) { }
                        saveJsonArrayPref("notifCenter18", arr); // opening = read
                        refreshVisibleToolPage();
                        dialog()
                                .setTitle(o.optString("title"))
                                .setMessage(o.optString("body"))
                                .setPositiveButton("知道了", null).show();
                    }
                })
                .setPositiveButton("全部已读", (d, w) -> {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject o = arr.optJSONObject(i);
                        if (o != null) {
                            try { o.put("read", true); } catch (Exception ignored) { }
                        }
                    }
                    saveJsonArrayPref("notifCenter18", arr);
                    showTab(2);
                })
                .setNeutralButton("清空", (d, w) -> {
                    saveJsonArrayPref("notifCenter18", new JSONArray());
                    showTab(2);
                })
                .setNegativeButton("关闭", null)
                .show();
    }

    // ------------------------------------------------------- recent files
    private void recordRecentFile(String uri, String labelText) {
        if (prefs == null || uri == null) return;
        JSONArray arr = jsonArrayPref("recentFiles18");
        JSONArray out = new JSONArray();
        try {
            out.put(new JSONObject().put("uri", uri).put("label", labelText)
                    .put("time", System.currentTimeMillis()));
            for (int i = 0; i < arr.length() && out.length() < 30; i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o != null && !uri.equals(o.optString("uri"))) out.put(o);
            }
        } catch (Exception ignored) { }
        saveJsonArrayPref("recentFiles18", out);
    }

    private void openRecentFiles() {
        JSONArray arr = jsonArrayPref("recentFiles18");
        if (arr.length() == 0) {
            emptyDialog("最近文件",
                    "暂无记录。上传文件、聊天截图、配置导出后会记录在这里，"
                            + "点按可直接打开。",
                    null, null);
            return;
        }
        List<String> items = new ArrayList<>();
        SimpleDateFormat fmt = new SimpleDateFormat("MM-dd HH:mm", Locale.ROOT);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            String uri = o.optString("uri");
            items.add(o.optString("label") + " · "
                    + fmt.format(new Date(o.optLong("time"))) + "\n"
                    + Features18.truncate(Uri.parse(uri).getLastPathSegment(), 48));
        }
        dialog()
                .setTitle("最近文件")
                .setItems(items.toArray(new String[0]), (d, which) -> {
                    JSONObject o = arr.optJSONObject(which);
                    if (o == null) return;
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setData(Uri.parse(o.optString("uri")));
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(i);
                    } catch (Exception e) {
                        toast("无法打开该文件（可能已被移动或权限失效）");
                    }
                })
                .setNeutralButton("清空记录", (d, w) -> {
                    saveJsonArrayPref("recentFiles18", new JSONArray());
                    refreshVisibleToolPage(); // discover count was stale
                })
                .setNegativeButton("关闭", null)
                .show();
    }

    // --------------------------------------------------- clipboard history
    private void recordClip(String text) {
        if (prefs == null || !prefs.getBoolean("clipAuto", true)) return;
        JSONArray arr = jsonArrayPref("clipHistory18");
        List<String> history = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) history.add(arr.optString(i));
        List<String> next = Features18.pushClip(history, text, 30);
        if (next.equals(history)) return;
        JSONArray out = new JSONArray();
        for (String h : next) out.put(h);
        saveJsonArrayPref("clipHistory18", out);
    }

    private void captureClipboard() {
        if (prefs == null || !prefs.getBoolean("clipAuto", true)) return;
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null && cm.hasPrimaryClip() && cm.getPrimaryClip() != null
                    && cm.getPrimaryClip().getItemCount() > 0) {
                CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(this);
                if (t != null) recordClip(t.toString());
            }
        } catch (Exception ignored) { }
    }

    private void openClipboardHistory() {
        JSONArray arr = jsonArrayPref("clipHistory18");
        boolean auto = prefs.getBoolean("clipAuto", true);
        List<String> items = new ArrayList<>();
        items.add(auto ? "暂停自动收录" : "开启自动收录");
        items.add("收录当前剪贴板");
        for (int i = 0; i < arr.length(); i++) {
            items.add(Features18.truncate(arr.optString(i), 60));
        }
        // No dead placeholder row: empty state lives in the title count.
        dialog()
                .setTitle("剪贴板历史（" + arr.length() + " 条，仅本机，自动跳过 Cookie/令牌）")
                .setItems(items.toArray(new String[0]), (d, which) -> {
                    if (which == 0) {
                        prefs.edit().putBoolean("clipAuto", !auto).apply();
                        toast(!auto ? "已开启自动收录" : "已暂停自动收录");
                        openClipboardHistory();
                    } else if (which == 1) {
                        boolean was = prefs.getBoolean("clipAuto", true);
                        prefs.edit().putBoolean("clipAuto", true).apply();
                        captureClipboard();
                        prefs.edit().putBoolean("clipAuto", was).apply();
                        openClipboardHistory();
                    } else if (which - 2 < arr.length()) {
                        String text = arr.optString(which - 2);
                        showBottomSheet(Features18.truncate(text, 40),
                                new String[]{"填入当前对话", "复制", "收藏", "删除"}, 3,
                                new Runnable[]{
                                        () -> deliverText(text),
                                        () -> copyText("clip", text),
                                        () -> addFavoriteSnippet("剪贴板", text),
                                        () -> {
                                            JSONArray out = new JSONArray();
                                            for (int i = 0; i < arr.length(); i++) {
                                                if (i != which - 2) out.put(arr.optString(i));
                                            }
                                            saveJsonArrayPref("clipHistory18", out);
                                            openClipboardHistory();
                                        },
                                });
                    }
                })
                .setNeutralButton("清空", (d, w) -> {
                    saveJsonArrayPref("clipHistory18", new JSONArray());
                    refreshVisibleToolPage();
                })
                .setNegativeButton("关闭", null)
                .show();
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
        col.setPadding(dp(24), dp(8), dp(24), 0);
        List<EditText> inputs = new ArrayList<>();
        for (String var : vars) {
            TextView labelView = label(var, 14, SECONDARY, false);
            labelView.setPadding(0, dp(12), 0, dp(6));
            col.addView(labelView);
            EditText input = formInput("填写「" + var + "」", true);
            input.setMinLines(2);
            col.addView(input, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT));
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

    // -------------------------------------------------------- favorites
    private void addFavoriteSnippet(String title, String text) {
        JSONArray arr = jsonArrayPref("favSnippets18");
        JSONArray out = new JSONArray();
        try {
            out.put(new JSONObject().put("title", title).put("text", text)
                    .put("time", System.currentTimeMillis()));
            for (int i = 0; i < arr.length() && out.length() < 100; i++) out.put(arr.get(i));
        } catch (Exception ignored) { }
        saveJsonArrayPref("favSnippets18", out);
        toast("已收藏到收藏夹");
    }

    private void openFavorites() {
        List<Account> favAccounts = new ArrayList<>();
        for (Account a : accounts) if (a.favorite) favAccounts.add(a);
        JSONArray snippets = jsonArrayPref("favSnippets18");
        List<String> items = new ArrayList<>();
        for (Account a : favAccounts) {
            items.add("[收藏账号] " + displayName(a) + " · " + a.platformLabel());
        }
        for (int i = 0; i < snippets.length(); i++) {
            JSONObject o = snippets.optJSONObject(i);
            if (o != null) {
                items.add("[收藏片段] " + o.optString("title") + "："
                        + Features18.truncate(o.optString("text"), 40));
            }
        }
        if (items.isEmpty()) {
            emptyDialog("收藏夹",
                    "收藏夹为空。在通讯录长按账号选「收藏账号」，"
                            + "或在聊天页「＋」里选「收藏本页」。",
                    "去通讯录", () -> showTab(1));
            return;
        }
        listDialog("收藏夹", items, which -> {
            if (which < favAccounts.size()) {
                showAccount(favAccounts.get(which).id);
                return;
            }
            int idx = which - favAccounts.size();
            JSONObject o = snippets.optJSONObject(idx);
            if (o == null) return;
            String text = o.optString("text");
            showBottomSheet(o.optString("title"),
                    new String[]{"填入当前对话", "复制", "分享", "删除"}, 3,
                    new Runnable[]{
                            () -> deliverText(text),
                            () -> copyText("favorite", text),
                            () -> shareText(o.optString("title"), text),
                            () -> {
                                JSONArray out = new JSONArray();
                                for (int i = 0; i < snippets.length(); i++) {
                                    if (i != idx) out.put(snippets.optJSONObject(i));
                                }
                                saveJsonArrayPref("favSnippets18", out);
                                openFavorites();
                            },
                    });
        });
    }

    private void favoriteCurrentPage() {
        WebView w = liveViews.get(activeId);
        Account a = findAccount(activeId);
        if (w == null || a == null) { toast("请先打开一个账号对话"); return; }
        String js = "(function(){var sel=String(window.getSelection()||'');"
                + "if(sel.trim())return sel;"
                + "return document.title+'\\n'+location.href+'\\n'"
                + "+(document.body?document.body.innerText.slice(0,500):'');})()";
        w.evaluateJavascript(js, value -> {
            String text = jsString(value);
            if (text.trim().isEmpty()) { toast("本页暂无可收藏文本"); return; }
            addFavoriteSnippet(displayName(a), text);
        });
    }

    // ----------------------------------------------------- global search
    private void globalSearch() {
        promptText("全局搜索", "账号 / 标签 / 备注 / 模板 / 短语 / 笔记 / 收藏", "", false, q -> {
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
            JSONArray sn = jsonArrayPref("favSnippets18");
            for (int i = 0; i < sn.length(); i++) {
                JSONObject o = sn.optJSONObject(i);
                if (o != null && Features18.searchScore(q, o.optString("title"),
                        o.optString("text")) > 0) {
                    items.add("[收藏] " + o.optString("title"));
                    String text = o.optString("text");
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
                                    "导出所选列表", "删除所选"}, 4,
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
                                    () -> exportAccountList(selected),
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

    private void chooseFrameColor(Account a) {
        String[] names = {"无边框", "蓝色", "青色", "橙色", "紫色", "红色", "绿色"};
        int[] colors = {0, Color.parseColor("#1677FF"), Color.parseColor("#0F766E"),
                Color.parseColor("#F5A623"), Color.parseColor("#7B5EA7"),
                Color.parseColor("#E5484D"), Color.parseColor("#00B578")};
        int checkedIdx = 0;
        for (int i = 0; i < colors.length; i++) if (colors[i] == a.frameColor) checkedIdx = i;
        choiceDialog("头像框颜色", names, checkedIdx, idx -> {
            a.frameColor = colors[idx];
            saveAccounts(); refreshAll();
            toast("头像框：" + names[idx]);
        });
    }

    private void toggleDesktopUa(Account a) {
        a.desktopUa = !a.desktopUa;
        saveAccounts();
        WebView w = liveViews.get(a.id);
        if (w != null) {
            w.getSettings().setUserAgentString(a.desktopUa ? DESKTOP_UA : null);
            w.reload();
        }
        toast(a.desktopUa ? "已开启桌面模式 UA（页面已刷新）" : "已恢复移动 UA");
    }

    private void toggleIncognito(Account a) {
        a.incognito = !a.incognito;
        saveAccounts(); refreshAll();
        toast(a.incognito
                ? "无痕已开：退出对话清缓存/历史，且不计使用统计（不清登录）"
                : "无痕已关");
    }

    private void clearWebCache(Account a) {
        WebView w = liveViews.get(a.id);
        if (w != null) {
            w.clearCache(true);
            w.clearHistory();
            toast("已清除「" + displayName(a) + "」网页缓存（登录保留）");
        } else {
            toast("该账号未打开，暂无运行时缓存可清");
        }
    }

    private void shareAccount(Account a) {
        String text = "AI Pro 账号：" + displayName(a) + "（" + a.platformLabel() + "）\n"
                + "站点：" + a.homeUrl() + "\n"
                + (a.tags.isEmpty() ? "" : "标签：" + a.tags + "\n")
                + "在本机 AI Pro 中打开：aipro://account/" + a.id;
        showBottomSheet("分享账号",
                new String[]{"分享卡片", "复制深链"}, -1,
                new Runnable[]{
                        () -> shareText("AI Pro 账号", text),
                        () -> copyText("deeplink", "aipro://account/" + a.id),
                });
    }

    private void exportAccountList(List<Account> list) {
        StringBuilder sb = new StringBuilder("名称,平台,站点,标签,最近使用,打开次数\n");
        for (Account a : list) {
            sb.append(Features18.accountCsvRow(displayName(a), a.platformLabel(),
                    hostOf(a), a.tags, a.lastUsed, a.openCount)).append("\n");
        }
        String csv = sb.toString();
        dialog()
                .setTitle("账号列表（" + list.size() + "，CSV）")
                .setMessage(csv)
                .setPositiveButton("分享", (d, w) -> shareText("AI Pro 账号列表", csv))
                .setNeutralButton("复制", (d, w) -> copyText("accounts", csv))
                .setNegativeButton("关闭", null)
                .show();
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
        logEvent("账号提醒", "「" + displayName(a) + "」将于 " + when + " 提醒");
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
                        Uri.parse("aipro://account/" + a.id));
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

    // --------------------------------------------------------- shake
    private SensorEventListener shakeListener;

    private void registerShake() {
        if (prefs == null || !prefs.getBoolean("shakeSwitch", false)) return;
        if (sensorManager == null) {
            sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        }
        if (sensorManager == null) return;
        if (shakeListener == null) {
            shakeListener = new SensorEventListener() {
                @Override
                public void onSensorChanged(SensorEvent event) {
                    long now = System.currentTimeMillis();
                    if (now - lastShakeAt < 2500) return;
                    if (Features18.isShake(event.values[0], event.values[1], event.values[2])) {
                        lastShakeAt = now;
                        toast("摇一摇切号");
                        smartSwitch();
                    }
                }

                @Override
                public void onAccuracyChanged(Sensor sensor, int accuracy) { }
            };
        }
        Sensor accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (accel != null) {
            sensorManager.registerListener(shakeListener, accel,
                    SensorManager.SENSOR_DELAY_UI);
        }
    }

    private void unregisterShake() {
        if (sensorManager != null && shakeListener != null) {
            sensorManager.unregisterListener(shakeListener);
        }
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

    private void toggleReadingMode() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        boolean on = !readingModeIds.contains(activeId);
        if (on) readingModeIds.add(activeId); else readingModeIds.remove(activeId);
        String js = on
                ? "(function(){var s=document.createElement('style');s.id='aipro-reading';"
                        + "s.textContent='body{font-size:18px!important;line-height:1.8!important}'"
                        + "+'p,li{font-size:18px!important;line-height:1.8!important}'"
                        + "+'main,article{max-width:760px!important;margin:auto!important}';"
                        + "document.head.appendChild(s);return 'on';})()"
                : "(function(){var s=document.getElementById('aipro-reading');"
                        + "if(s)s.remove();return 'off';})()";
        w.evaluateJavascript(js, null);
        toast(on ? "阅读模式已开（大字号/宽行距）" : "阅读模式已关");
    }

    private void findInPage() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        EditText input = formInput("在当前页面查找…", false);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(8), dp(24), 0);
        col.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        TextView status = label("输入关键词后点「查找」", 13, SECONDARY, false);
        status.setPadding(0, dp(8), 0, dp(4));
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
        dialog()
                .setTitle("页内查找")
                .setView(col)
                .setNegativeButton("关闭", null)
                .show();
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
            uiHandler.post(() -> {
                if (finalCache == null || !finalCache.isFile()) {
                    toast("截图保存失败");
                    return;
                }
                recordRecentFile("content://cc.musedesk.android.fileprovider/screenshots/"
                        + name, "聊天截图");
                logEvent("截图", "「" + displayName(a) + "」截图已保存"
                        + (finalSavedTo == null ? "" : "到" + finalSavedTo));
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

    private void summarizePage() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        String js = "(function(){return document.title+' '+location.href;})()";
        w.evaluateJavascript(js, value -> {
            String ref = jsString(value);
            deliverText("请总结我们当前对话/页面（" + ref
                    + "）的核心内容：结论、关键依据、待办事项，用中文分条列出。");
        });
    }

    private void translateSelection() {
        WebView w = liveViews.get(activeId);
        if (w == null) { toast("请先打开一个账号对话"); return; }
        w.evaluateJavascript("String(window.getSelection()||'')", value -> {
            String text = jsString(value).trim();
            if (text.isEmpty()) {
                toast("请先在页面长按选中要翻译的文字");
                return;
            }
            try {
                Intent i = new Intent(Intent.ACTION_PROCESS_TEXT);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_PROCESS_TEXT, text);
                i.putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true);
                startActivity(Intent.createChooser(i, "翻译选中文本"));
            } catch (Exception e) {
                shareText("翻译选中文本", text);
            }
        });
    }

    // ------------------------------------------------ stats / diagnostics
    private void usageStats() {
        int totalOpens = 0;
        Map<String, Integer> byPlatform = new HashMap<>();
        Account most = null;
        for (Account a : accounts) {
            totalOpens += a.openCount;
            byPlatform.put(a.platformLabel(),
                    byPlatform.getOrDefault(a.platformLabel(), 0) + a.openCount);
            if (most == null || a.openCount > most.openCount) most = a;
        }
        StringBuilder sb = new StringBuilder();
        sb.append("账号总数：").append(accounts.size())
          .append(" · 累计打开：").append(totalOpens).append(" 次\n");
        if (most != null && most.openCount > 0) {
            sb.append("最常用：").append(displayName(most)).append("（")
              .append(most.openCount).append(" 次）\n");
        }
        sb.append("\n按平台：\n");
        for (Map.Entry<String, Integer> e : byPlatform.entrySet()) {
            sb.append("· ").append(e.getKey()).append("：").append(e.getValue())
              .append(" 次（").append(Features18.percentOf(e.getValue(), totalOpens))
              .append("%）\n");
        }
        sb.append("\n各账号：\n");
        List<Account> sorted = new ArrayList<>(accounts);
        Collections.sort(sorted, (x, y) -> Integer.compare(y.openCount, x.openCount));
        for (Account a : sorted) {
            int bars = totalOpens == 0 ? 0 : a.openCount * 10 / Math.max(1, totalOpens);
            sb.append(displayName(a)).append(" ").append(a.openCount).append(" 次 ")
              .append(barsText(bars)).append("\n");
        }
        sb.append("\n（无痕账号不计入统计；数据仅保存在本机）");
        dialog().setTitle("使用统计")
                .setMessage(sb.toString())
                .setPositiveButton("关闭", null).show();
    }

    private String barsText(int n) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++) sb.append("█");
        return sb.toString();
    }

    private void networkDiagnostics() {
        toast("正在诊断网络…");
        Set<String> hosts = new java.util.LinkedHashSet<>();
        for (Account a : accounts) hosts.add(hostOf(a));
        hosts.add("github.com");
        new Thread(() -> {
            StringBuilder sb = new StringBuilder();
            for (String host : hosts) {
                long start = System.currentTimeMillis();
                String result;
                try {
                    java.net.InetAddress addr = java.net.InetAddress.getByName(host);
                    long dnsMs = System.currentTimeMillis() - start;
                    java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
                            new java.net.URL("https://" + host + "/").openConnection();
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(6000);
                    conn.setRequestMethod("HEAD");
                    conn.setInstanceFollowRedirects(false);
                    int code = conn.getResponseCode();
                    long totalMs = System.currentTimeMillis() - start;
                    conn.disconnect();
                    result = "DNS " + dnsMs + "ms · HTTPS " + code + " · 共 " + totalMs + "ms";
                    if (addr == null) result = "DNS 失败";
                } catch (Exception e) {
                    result = "失败：" + Features18.truncate(String.valueOf(e.getMessage()), 60);
                }
                sb.append("· ").append(host).append("\n  ").append(result).append("\n");
            }
            String text = sb.toString();
            uiHandler.post(() -> dialog()
                    .setTitle("网络诊断")
                    .setMessage(text)
                    .setPositiveButton("复制结果", (d, w) -> copyText("netdiag", text))
                    .setNegativeButton("关闭", null).show());
        }).start();
    }

    private void showDiagnostics() {
        StringBuilder sb = new StringBuilder();
        sb.append("AI Pro ").append(APP_VERSION).append("\n");
        sb.append("设备：").append(Build.MANUFACTURER).append(" ").append(Build.MODEL)
          .append(" · Android ").append(Build.VERSION.RELEASE)
          .append(" (API ").append(Build.VERSION.SDK_INT).append(")\n");
        try {
            sb.append("WebView：").append(WebView.getCurrentWebViewPackage() == null
                    ? "未知" : WebView.getCurrentWebViewPackage().versionName).append("\n");
        } catch (Exception ignored) { }
        sb.append("多配置隔离：").append(multiProfile ? "支持" : "不支持").append("\n");
        sb.append("账号：").append(accounts.size()).append(" 个 · 已打开 ")
          .append(liveViews.size()).append(" 个 · 保活上限 ").append(maxLiveWebViews).append("\n");
        sb.append("主题：").append(themeLabel()).append(" · 字体 ").append(fontLabel())
          .append(" · 语言 ").append(prefs.getString("lang", "zh")).append("\n");
        sb.append("模板 ").append(templates().length()).append(" · 短语 ")
          .append(phrases().length()).append(" · 收藏片段 ")
          .append(jsonArrayPref("favSnippets18").length()).append("\n");
        sb.append("上次备份：").append(backupAgeLabel()).append("\n");
        String text = sb.toString();
        dialog()
                .setTitle("诊断信息（反馈时附上）")
                .setMessage(text)
                .setPositiveButton("复制", (d, w) -> copyText("diagnostics", text))
                .setNeutralButton("分享", (d, w) -> shareText("AI Pro 诊断信息", text))
                .setNegativeButton("关闭", null)
                .show();
    }

    // ------------------------------------------- config export / import
    private static final String[] CONFIG_KEYS = {
            "theme", "lang", "fontScale", "keepaliveCap", "sortMode",
            "feedbackMode", "keepScreenOn", "shakeSwitch", "clipAuto",
            "notifySync", "discoverTheater", "discoverSkills", "backupRemindEnabled",
            "templates18", "phrases18", "templatesSeeded", "phrasesSeeded"};

    private void configMenu() {
        showBottomSheet("配置导出 / 导入（设置+模板+短语，不含账号与 Cookie）",
                new String[]{"导出配置 JSON", "导入配置 JSON"}, -1,
                new Runnable[]{
                        () -> {
                            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                            i.setType("application/json");
                            i.putExtra(Intent.EXTRA_TITLE, "aipro-config.json");
                            startActivityForResult(i, REQ_CONFIG_EXPORT);
                        },
                        () -> {
                            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                            i.setType("application/json");
                            i.addCategory(Intent.CATEGORY_OPENABLE);
                            startActivityForResult(i, REQ_CONFIG_IMPORT);
                        },
                });
    }

    private void handleConfigResult(int requestCode, Uri uri) {
        new Thread(() -> {
            try {
                if (requestCode == REQ_CONFIG_EXPORT) {
                    JSONObject settings = new JSONObject();
                    Map<String, ?> all = prefs.getAll();
                    for (String key : CONFIG_KEYS) {
                        Object v = all.get(key);
                        if (v != null) settings.put(key, v);
                    }
                    JSONObject root = new JSONObject()
                            .put("format", "aipro-config")
                            .put("version", 1)
                            .put("appVersion", APP_VERSION)
                            .put("settings", settings);
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(root.toString(2).getBytes(StandardCharsets.UTF_8));
                    }
                    uiHandler.post(() -> {
                        recordRecentFile(uri.toString(), "配置导出");
                        logEvent("配置", "配置 JSON 已导出");
                        toast("配置已导出");
                    });
                } else {
                    JSONObject root = new JSONObject(
                            readAll(getContentResolver().openInputStream(uri)));
                    if (!"aipro-config".equals(root.optString("format"))) {
                        throw new IllegalArgumentException("不是 AI Pro 配置文件");
                    }
                    JSONObject settings = root.optJSONObject("settings");
                    if (settings == null) throw new IllegalArgumentException("配置为空");
                    android.content.SharedPreferences.Editor editor = prefs.edit();
                    int applied = 0;
                    for (String key : CONFIG_KEYS) {
                        if (!settings.has(key)) continue;
                        Object v = settings.get(key);
                        if (v instanceof Boolean) editor.putBoolean(key, (Boolean) v);
                        else if (v instanceof Integer) editor.putInt(key, (Integer) v);
                        else if (v instanceof Number) {
                            editor.putFloat(key, ((Number) v).floatValue());
                        } else if (v instanceof String) editor.putString(key, (String) v);
                        else continue;
                        applied++;
                    }
                    editor.apply();
                    int finalApplied = applied;
                    uiHandler.post(() -> {
                        logEvent("配置", "已导入 " + finalApplied + " 项配置");
                        toast("已导入 " + finalApplied + " 项配置，正在刷新…");
                        recreate();
                    });
                }
            } catch (Exception e) {
                uiHandler.post(() -> toast("配置操作失败：" + e.getMessage()));
            }
        }).start();
    }

    // ---------------------------------------------- backup reminder etc.
    private String backupAgeLabel() {
        long last = prefs.getLong("lastBackupAt", 0);
        if (last <= 0) return "从未备份";
        long days = Features18.daysBetween(last, System.currentTimeMillis());
        return days == 0 ? "今天已备份" : days + " 天前备份";
    }

    private void maybeRemindBackup() {
        if (!prefs.getBoolean("backupRemindEnabled", true)) return;
        long last = prefs.getLong("lastBackupAt", 0);
        if (last <= 0) return;
        long days = Features18.daysBetween(last, System.currentTimeMillis());
        if (days < 7) return;
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        if (today.equals(prefs.getString("backupRemindDay", ""))) return;
        prefs.edit().putString("backupRemindDay", today).apply();
        logEvent("备份提醒", "已 " + days + " 天未备份，建议导出加密备份");
        toast("已 " + days + " 天未备份，可在「我」里导出加密备份");
    }

    private void maybeShowOnboarding() {
        if (!prefs.getBoolean("onboarded18", false)) {
            prefs.edit().putBoolean("onboarded18", true).apply();
            uiHandler.postDelayed(() -> showOnboarding(false), 600);
        }
    }

    private void showOnboarding(boolean replay) {
        dialog()
                .setTitle("欢迎使用 AI Pro " + APP_VERSION)
                .setMessage("1. 消息：每位 AI 账号像好友一样排列，点开即聊；长按可置顶/标签/备注/提醒。\n\n"
                        + "2. 通讯录：按平台分组，支持标签筛选与批量管理。\n\n"
                        + "3. 发现：模板库、快捷短语、收藏、全局搜索、剪贴板历史等工具。\n\n"
                        + "4. 我：设置中心（主题/字体/排序/配置导入导出/备份）。\n\n"
                        + "5. 聊天页「＋」：上传、模板、截图、导出对话、阅读模式、页内查找。\n\n"
                        + "每个账号独立隔离登录状态；头像在登录后自动同步。")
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
                    JSONObject o = arr.getJSONObject(i);
                    Account a = new Account(o.getString("id"), o.optString("name", "Muse"),
                            o.optString("platform", "muse"), o.optString("url", ""));
                    a.pinned = o.optBoolean("pinned", false);
                    a.lastUsed = o.optLong("lastUsed", 0);
                    a.syncedName = emptyToNull(o.optString("syncedName", null));
                    a.avatarFile = emptyToNull(o.optString("avatarFile", null));
                    readAccountExtras(a, o);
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
                        .put("favorite", a.favorite).put("frameColor", a.frameColor)
                        .put("desktopUa", a.desktopUa).put("incognito", a.incognito)
                        .put("zoomPercent", a.zoomPercent)
                        .put("reminderAt", a.reminderAt)
                        .put("openCount", a.openCount));
            }
            root.put("accounts", arr);
            File tmp = new File(getFilesDir(), "accounts.json.tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(root.toString().getBytes(StandardCharsets.UTF_8));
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
                    out.write(root.toString().getBytes(StandardCharsets.UTF_8));
                }
                tmp.delete();
            }
        } catch (Exception ignored) { }
    }

    private static String readAll(InputStream in) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(
                new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line).append('\n');
        }
        return sb.toString();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    // ------------------------------------------------------------ lifecycle

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER) {
            deliverFileChooserResult(resultCode, data);
            return;
        }
        if (requestCode == REQ_CONFIG_EXPORT || requestCode == REQ_CONFIG_IMPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                handleConfigResult(requestCode, data.getData());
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
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (requestCode == REQ_IMPORT) {
                String text = readAll(getContentResolver().openInputStream(uri));
                inventoryText.setText(text);
                saveInventory(text);
            } else if (requestCode == REQ_EXPORT) {
                String text = inventoryText.getText().toString();
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                }
                toast("已导出清单");
            }
        } catch (Exception e) {
            toast("文件操作失败：" + e.getMessage());
        }
    }

    @Override
    public void onBackPressed() {
        if (inWebView) {
            WebView w = liveViews.get(activeId);
            if (w != null && w.canGoBack()) w.goBack();
            else exitWebView();
            return;
        }
        if (inventoryOpen) {
            showTab(2);
            return;
        }
        if (currentTab != 0) {
            showTab(0);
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
    protected void onPause() {
        super.onPause();
        unregisterShake();
        CookieManager.getInstance().flush();
        WebView w = liveViews.get(activeId);
        if (w != null) w.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (updateManager != null) updateManager.onResume();
        captureClipboard();
        registerShake();
        applyKeepScreenOn();
        WebView w = liveViews.get(activeId);
        if (w != null && inWebView) w.onResume();
    }

    @Override
    protected void onDestroy() {
        uiHandler.removeCallbacks(profilePollTask);
        for (Runnable r : profileCheckTasks.values()) uiHandler.removeCallbacks(r);
        profileCheckTasks.clear();
        for (WebView w : liveViews.values()) {
            w.stopLoading();
            w.destroy();
        }
        liveViews.clear();
        super.onDestroy();
    }
}
