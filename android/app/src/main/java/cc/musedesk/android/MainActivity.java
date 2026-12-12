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
    private static int CANVAS = Color.parseColor("#EEF2F7");   // warm gray page bg
    private static int PAGE = Color.parseColor("#FFFFFF");     // white list surface
    private static int INK = Color.parseColor("#191919");
    private static int SECONDARY = Color.parseColor("#54657D");
    private static int TERTIARY = Color.parseColor("#8A9BB3");
    private static int ACCENT = Color.parseColor("#1677FF");   // MH blue primary
    private static int TAB_ACTIVE = Color.parseColor("#1677FF"); // selected-tab blue
    private static int HAIRLINE = Color.parseColor("#DDE6F0");
    private static int CHIP = Color.parseColor("#E8EEF6");
    private static int PINNED_BG = Color.parseColor("#F2F6FC");
    private static int CORAL = Color.parseColor("#B85A42");    // Muse badge/avatar
    private static int CORAL_SOFT = Color.parseColor("#F6E3DC");
    private static int TEAL = Color.parseColor("#0F766E");     // Hark badge/avatar
    private static int TEAL_SOFT = Color.parseColor("#D9ECE9");
    private static int CUSTOM_SOFT = Color.parseColor("#DBEAFE");
    private static int DANGER = Color.parseColor("#E5484D");
    private static int TAB_BG = Color.parseColor("#F7F7F7");    // WeChat BG-1 tab/input bar
    private static int SEARCH_BG = Color.parseColor("#FFFFFF"); // search box on canvas
    private static int BADGE_RED = Color.parseColor("#FA5151"); // WeChat badge red (dot, no text)
    private static int WARN_BG = Color.parseColor("#FDF0E2");
    private static int WARN_INK = Color.parseColor("#9A5B13");
    private static final String APP_VERSION = "1.7.3";

    static final class Account {
        String id;
        String name;
        String platform; // muse | hark | custom (missing in old data => muse)
        String syncedName; // display name auto-fetched after login (local only)
        String avatarFile; // cached avatar image filename (local only)
        String url;      // custom-site home URL; empty for muse/hark
        boolean pinned;  // 置顶好友 (missing in old data => false)
        long lastUsed;   // epoch millis, 0 = never opened (old data => 0)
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
        buildUi();
        showTab(0);
        // Periodic refresh while logged in (login-gated per account).
        uiHandler.postDelayed(profilePollTask, 60_000);
    }

    /** WeChat-pattern surfaces, MH blue scheme; theme pref overrides system. */
    private void initColors() {
        String theme = prefs == null ? "system" : prefs.getString("theme", "system");
        int night = getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        boolean dark = "dark".equals(theme)
                || ("system".equals(theme) && night == Configuration.UI_MODE_NIGHT_YES);
        if (!dark) {
            CANVAS = Color.parseColor("#EDEDED"); PAGE = Color.parseColor("#FFFFFF");
            INK = Color.parseColor("#1A1A1A"); SECONDARY = Color.parseColor("#595959");
            TERTIARY = Color.parseColor("#767676"); ACCENT = Color.parseColor("#1677FF");
            TAB_ACTIVE = Color.parseColor("#1677FF"); HAIRLINE = Color.parseColor("#E6E6E6");
            CHIP = Color.parseColor("#F7F7F7"); PINNED_BG = Color.parseColor("#F7F7F7");
            CORAL = Color.parseColor("#B85A42"); CORAL_SOFT = Color.parseColor("#F6E3DC");
            TEAL = Color.parseColor("#0F766E"); TEAL_SOFT = Color.parseColor("#D9ECE9");
            CUSTOM_SOFT = Color.parseColor("#DBEAFE"); DANGER = Color.parseColor("#E5484D");
            TAB_BG = Color.parseColor("#F7F7F7"); SEARCH_BG = Color.parseColor("#FFFFFF");
            BADGE_RED = Color.parseColor("#FA5151");
            WARN_BG = Color.parseColor("#FDF0E2"); WARN_INK = Color.parseColor("#9A5B13");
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
    }

    private boolean isPlaceholderName(Account a) {
        for (String l : PLATFORM_LABELS) {
            if (a.name.matches("^" + java.util.regex.Pattern.quote(l) + "\\s*\\d+$")) return true;
        }
        return a.name.matches("^(自定义|自定义站点)\\s*\\d+$");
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
        s.addState(new int[]{android.R.attr.state_pressed}, rounded(pressed, 0, radiusDp));
        s.addState(new int[]{android.R.attr.state_focused}, rounded(base, ACCENT, radiusDp));
        s.addState(new int[]{}, rounded(base, 0, radiusDp));
        return s;
    }

    private Button chipButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(14);
        b.setTextColor(INK);
        b.setAllCaps(false);
        b.setMinHeight(dp(48));
        b.setBackground(pressedBg(CHIP, 8));
        b.setPadding(dp(14), dp(6), dp(14), dp(6));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48));
        lp.setMargins(dp(4), dp(4), dp(4), dp(4));
        b.setLayoutParams(lp);
        return b;
    }

    private TextView iconButton(String glyph, float sizeSp, String desc) {
        TextView t = label(glyph, sizeSp, INK, false);
        t.setGravity(Gravity.CENTER);
        t.setContentDescription(desc);
        t.setBackground(pressedBg(CANVAS, 12));
        t.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        return t;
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
        TextView t = label(title, 17, INK, false);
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
            search.setPadding(dp(11), dp(11), dp(11), dp(11));
            search.setBackground(pressedBg(CANVAS, 12));
            search.setOnClickListener(v -> {
                showTab(0);
                EditText input = findSearchInput();
                if (input != null) input.requestFocus();
            });
            right.addView(search);
        }
        if (withPlus) {
            ImageView plus = iconView(R.drawable.ic_plus_circle, 48, INK);
            plus.setContentDescription("更多");
            plus.setPadding(dp(11), dp(11), dp(11), dp(11));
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
        int[] menuIcons = {R.drawable.ic_person_add, R.drawable.ic_folder};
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
        wrap.addView(iconView(R.drawable.ic_search, 18, TERTIARY));
        searchInput = new EditText(this);
        searchInput.setHint("搜索朋友");
        searchInput.setHintTextColor(TERTIARY);
        searchInput.setTextSize(15);
        searchInput.setTextColor(INK);
        searchInput.setSingleLine(true);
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
        TextView clear = label("取消", 15, ACCENT, false);
        clear.setGravity(Gravity.CENTER);
        clear.setContentDescription("取消搜索");
        clear.setVisibility(View.GONE);
        clear.setPadding(dp(12), 0, dp(4), 0);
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
        outer.setPadding(dp(12), dp(8), dp(12), dp(8));
        outer.addView(wrap, new LinearLayout.LayoutParams(
                0, dp(40), 1f));
        outer.addView(clear, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)));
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
        String[] names = {"消息", "通讯录", "发现", "我"};
        int[] icons = {R.drawable.ic_tab_message, R.drawable.ic_tab_contacts,
                R.drawable.ic_tab_discover, R.drawable.ic_tab_me};
        for (int i = 0; i < 4; i++) {
            final int tab = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setContentDescription(names[i]);
            ImageView icon = new ImageView(this);
            icon.setImageResource(icons[i]);
            item.addView(icon, new LinearLayout.LayoutParams(dp(28), dp(28)));
            TextView text = label(names[i], 10, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            item.addView(text);
            tabIcons[i] = icon;
            tabLabels[i] = text;
            item.setOnClickListener(v -> {
                v.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP);
                if (tab == currentTab) {
                    if (messageScroll != null) messageScroll.smoothScrollTo(0, 0);
                    if (contactsScroll != null) contactsScroll.smoothScrollTo(0, 0);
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
        TextView t = label("⚠ 本机 WebView 不支持多配置隔离，好友账号会共享登录状态；"
                + "升级 Android System WebView 后可隔离", 13, WARN_INK, false);
        t.setBackgroundColor(WARN_BG);
        t.setPadding(dp(16), dp(10), dp(16), dp(10));
        t.setLineSpacing(0, 1.3f);
        return t;
    }

    private boolean matchesFilter(Account a) {
        if (!"all".equals(platformFilter)
                && !platformFilter.equals(PLATFORM_REGIONS[platformIndex(a.platform)])) return false;
        return searchQuery.isEmpty()
                || displayName(a).toLowerCase(Locale.ROOT).contains(searchQuery)
                || a.platformLabel().toLowerCase(Locale.ROOT).contains(searchQuery)
                || hostOf(a).toLowerCase(Locale.ROOT).contains(searchQuery);
    }

    private void refreshMessageList() {
        if (messageList == null) return;
        messageList.removeAllViews();
        List<Account> shown = new ArrayList<>();
        for (Account a : accounts) if (matchesFilter(a)) shown.add(a);
        // 置顶 first, then most recently used (conversation-list order).
        Collections.sort(shown, (x, y) -> {
            if (x.pinned != y.pinned) return x.pinned ? -1 : 1;
            if (x.lastUsed != y.lastUsed) return Long.compare(y.lastUsed, x.lastUsed);
            return x.name.compareTo(y.name);
        });
        if (shown.isEmpty()) {
            messageList.addView(emptyState(
                    searchQuery.isEmpty() ? "还没有好友" : "没有找到「" + searchQuery + "」",
                    searchQuery.isEmpty() ? "添加朋友" : "清除筛选",
                    v -> {
                        if (searchQuery.isEmpty()) addFriendMenu();
                        else {
                            platformFilter = "all";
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

    private View emptyState(String text, String buttonText, View.OnClickListener action) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(32), dp(64), dp(32), dp(32));
        ImageView icon = iconView(R.drawable.ic_tab_message_outline, 48, TERTIARY);
        col.addView(icon, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView t = label(text, 14, SECONDARY, false);
        t.setPadding(0, dp(16), 0, dp(16));
        col.addView(t);
        Button b = chipButton(buttonText);
        b.setBackground(pressedBg(ACCENT, 8));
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
        FrameLayout holder = new FrameLayout(this);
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
            TextView avatar = label(initial, sizeDp >= 48 ? 20 : 15, Color.WHITE, true);
            avatar.setGravity(Gravity.CENTER);
            avatar.setBackground(rounded(platformColor(a), 0, 6));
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
        dotBg.setStroke(dp(2), PAGE);
        dot.setBackground(dotBg);
        FrameLayout.LayoutParams dlp = new FrameLayout.LayoutParams(dp(12), dp(12));
        dlp.gravity = Gravity.BOTTOM | Gravity.END;
        holder.addView(dot, dlp);
        holder.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        return holder;
    }

    private TextView platformBadge(Account a) {
        TextView badge = label(a.platformLabel(), 11, platformColor(a), true);
        badge.setBackground(rounded(platformSoft(a), 0, 999));
        badge.setPadding(dp(8), dp(3), dp(8), dp(3));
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
        name.setMaxWidth(dp(200));
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        nameRow.addView(name, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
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
        if (!contactsStyle) { // WeChat contacts row: name only, no preview
            TextView sub = label(subtitle, 14, SECONDARY, false);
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
            TextView time = label(timeLabel(a.lastUsed), 12, TERTIARY, false);
            right.addView(time);
            row.addView(right);
        }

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
        // WeChat alphabet index rail (platform edition: star / M / H / custom)
        LinearLayout rail = new LinearLayout(this);
        rail.setOrientation(LinearLayout.VERTICAL);
        rail.setGravity(Gravity.CENTER);
        java.util.List<String[]> indexList = new java.util.ArrayList<>();
        for (int i = 0; i < PLATFORM_IDS.length; i++) {
            boolean has = "muse".equals(PLATFORM_IDS[i]);
            for (Account a : accounts) if (PLATFORM_IDS[i].equals(a.platform)) has = true;
            if (has) indexList.add(new String[]{PLATFORM_GLYPHS[i], PLATFORM_IDS[i]});
        }
        for (String[] item : indexList) {
            final String key = item[1];
            TextView t = label(item[0], 10, TERTIARY, false);
            t.setGravity(Gravity.CENTER);
            t.setPadding(dp(6), dp(3), dp(6), dp(3));
            t.setBackground(pressedBg(PAGE, 8));
            t.setOnClickListener(v -> {
                View header = contactGroupHeaders.get(key);
                if (header != null && contactsScroll != null) {
                    contactsScroll.smoothScrollTo(0, Math.max(0, header.getTop() - dp(8)));
                }
            });
            rail.addView(t);
        }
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
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(pressedBg(PAGE, 0));
        row.setPadding(dp(16), dp(8), dp(16), dp(8));
        row.setMinimumHeight(dp(64));
        row.addView(iconTile(iconRes, color, 40));
        TextView text = label(title, 17, INK, false);
        text.setPadding(dp(14), 0, 0, 0);
        row.addView(text, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        row.setOnClickListener(v -> action.run());
        return row;
    }

    private void refreshContacts() {
        if (contactsList == null) return;
        contactsList.removeAllViews();
        contactGroupHeaders.clear();
        contactsList.addView(entryRow(R.drawable.ic_person_add, Color.parseColor("#F5A623"), "新的朋友",
                () -> addFriendMenu()));
        contactsList.addView(insetDivider(70));
        contactsList.addView(entryRow(R.drawable.ic_tag, Color.parseColor("#4C8DFF"), "标签 · 平台筛选",
                () -> cyclePlatformFilter()));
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
                return x.name.compareTo(y.name);
            });
            boolean collapsed = collapsedGroups.contains(platform);
            LinearLayout header = new LinearLayout(this);
            header.setOrientation(LinearLayout.HORIZONTAL);
            header.setGravity(Gravity.CENTER_VERTICAL);
            header.setBackground(pressedBg(CANVAS, 0)); // WeChat group band
            header.setPadding(dp(16), 0, dp(16), 0);
            header.setMinimumHeight(dp(32));
            TextView title = label(PLATFORM_LABELS[g] + " 好友", 13, SECONDARY, false);
            header.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            header.addView(label(online + "/" + members.size() + " 已打开"
                    + (collapsed ? "  ›" : ""), 12, TERTIARY, false));
            header.setOnClickListener(v -> {
                if (collapsed) collapsedGroups.remove(platform);
                else collapsedGroups.add(platform);
                refreshContacts();
            });
            contactGroupHeaders.put(platform, header);
            contactsList.addView(header);
            if (!collapsed) {
                if (members.isEmpty()) {
                    TextView empty = label("暂无好友，点右上角 ＋ 添加", 13, TERTIARY, false);
                    empty.setBackgroundColor(PAGE);
                    empty.setPadding(dp(40), dp(12), dp(16), dp(16));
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
    }

    // ---------------------------------------------------------- 发现 page

    /** WeChat 发现： low-frequency tools live here, not on the home list. */
    private View buildDiscoverPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("发现", false, true));
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // 发现 owns tools only: theater + skills/MCP. Settings/update/add
        // live in 我/通讯录 respectively (single ownership, see QA doc).
        java.util.List<View> tools = new java.util.ArrayList<>();
        if (prefs.getBoolean("discoverTheater", true)) tools.add(
                meCell(R.drawable.ic_theater, TAB_ACTIVE, "双账号剧场", null, v -> new AlertDialog.Builder(this)
                        .setTitle("双账号剧场")
                        .setMessage("剧场（双 AI 互动接力）在桌面版提供；安卓版可用下方「群发提问」把同一问题发给多个账号，或从消息列表快速切换。")
                        .setPositiveButton("知道了", null).show()));
        if (prefs.getBoolean("discoverSkills", true)) tools.add(
                meCell(R.drawable.ic_puzzle, TEAL, "技能 · MCP 共享中心", null, v -> openInventory()));
        tools.add(meCell(R.drawable.ic_file, CORAL, "全局笔记本", null, v -> openNotes()));
        tools.add(meCell(R.drawable.ic_group, TAB_ACTIVE, "群发提问", null, v -> groupBroadcast()));
        col.addView(cellGroup(tools.toArray(new View[0])));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_refresh, TEAL, "智能切号", null, v -> smartSwitch()),
                meCell(R.drawable.ic_info, CORAL, "账号总览", null, v -> accountOverview()),
                meCell(R.drawable.ic_shield, TAB_ACTIVE, "登录状态检查", null, v -> healthCheck()),
        }));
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
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setBackgroundColor(PAGE);
        head.setPadding(dp(20), dp(40), dp(16), dp(24));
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
        headTexts.addView(label(me != null ? displayName(me) : "AI Pro", 20, INK, true));
        TextView sub = label(me != null
                ? me.platformLabel() + " · " + hostOf(me)
                : "20+ 主流 AI 多账号工作台", 14, SECONDARY, false);
        sub.setPadding(0, dp(4), 0, 0);
        headTexts.addView(sub);
        TextView pill = label(multiProfile ? "＋ 隔离生效" : "＋ 共享登录状态", 12, SECONDARY, false);
        pill.setBackground(rounded(0, TERTIARY, 999));
        pill.setPadding(dp(12), dp(5), dp(12), dp(5));
        LinearLayout.LayoutParams pillLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pillLp.setMargins(0, dp(10), 0, 0);
        pill.setLayoutParams(pillLp);
        pill.setOnClickListener(v -> showIsolationInfo());
        headTexts.addView(pill);
        head.addView(headTexts, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView headChevron = label("›", 20, TERTIARY, false);
        headChevron.setGravity(Gravity.CENTER);
        head.addView(headChevron, new LinearLayout.LayoutParams(dp(24), dp(48)));
        if (me != null) head.setOnClickListener(v -> showAccountDetail(me));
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
                meCell(R.drawable.ic_person, ACCENT, "账号管理", null, v -> {
                    showTab(1);
                    toast("在通讯录长按好友可备注、置顶、同步形象或删除");
                }),
                meCell(R.drawable.ic_shield, TEAL, "账号隔离状态", null, v -> showIsolationInfo()),
                meCell(R.drawable.ic_folder, CORAL, "加密备份与恢复", null, v -> backupMenu()),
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
                meCell(R.drawable.ic_tag, CORAL, "发现页管理", null, v ->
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
                                })),
                meCell(R.drawable.ic_filter, TEAL, "代理说明", null, v -> new AlertDialog.Builder(this)
                        .setTitle("代理")
                        .setMessage("安卓 WebView 没有可靠的每账号代理 API，AI Pro不做假代理开关。"
                                + "需要分账号出口时请用系统 VPN/代理；桌面版支持每账号 HTTP/SOCKS5 代理。")
                        .setPositiveButton("知道了", null).show()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_smile, ACCENT, "深色模式", themeVal, v ->
                        choiceDialog("深色模式",
                                new String[]{"跟随系统", "浅色", "深色"},
                                themeIndex(), idx -> {
                                    String[] vals = {"system", "light", "dark"};
                                    prefs.edit().putString("theme", vals[idx]).apply();
                                    recreate();
                                })),
                meCell(R.drawable.ic_info, TEAL, "字体大小", fontVal, v ->
                        choiceDialog("字体大小",
                                new String[]{"小", "标准", "大"},
                                fontIndex(), idx -> {
                                    float[] vals = {0.9f, 1f, 1.15f};
                                    prefs.edit().putFloat("fontScale", vals[idx]).apply();
                                    recreate();
                                })),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_smile, CORAL, "同步完成提醒", null, v ->
                        choiceDialog("同步完成提醒",
                                new String[]{"开启", "关闭"},
                                prefs.getBoolean("notifySync", true) ? 0 : 1, idx -> {
                                    prefs.edit().putBoolean("notifySync", idx == 0).apply();
                                    toast(idx == 0 ? "已开启同步提醒" : "已关闭同步提醒");
                                })),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_folder, ACCENT, "缓存与数据占用", storageVal, v ->
                        storageMenu(storageVal)),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_update, CORAL, "检查更新",
                        label("当前 " + APP_VERSION, 14, SECONDARY, false),
                        v -> updateManager.checkForUpdates()),
                meCell(R.drawable.ic_file, TEAL, "更新日志", null, v -> showChangelog()),
        }));
        col.addView(cellGroup(new View[]{
                meCell(R.drawable.ic_info, SECONDARY, "关于 AI Pro", null, v -> showAbout()),
                meCell(R.drawable.ic_file, SECONDARY, "开源许可", null, v -> new AlertDialog.Builder(this)
                        .setTitle("开源许可")
                        .setMessage("AI Pro基于 Uki1206/muse-desk（MIT License）优化，"
                                + "参考 ldjx7/multi-agent-account-manager（Apache-2.0）的多账号模式，"
                                + "未复制其代码。界面模式参考微信/QQ 的信息架构，不含其商标与素材。")
                        .setPositiveButton("知道了", null).show()),
                meCell(R.drawable.ic_person_add, SECONDARY, "意见反馈", null, v -> {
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


    private String themeLabel() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? "深色" : "light".equals(t) ? "浅色" : "跟随系统";
    }

    private int themeIndex() {
        String t = prefs.getString("theme", "system");
        return "dark".equals(t) ? 2 : "light".equals(t) ? 1 : 0;
    }

    private String fontLabel() {
        return fontScale < 0.95f ? "小" : fontScale > 1.05f ? "大" : "标准";
    }

    private int fontIndex() {
        return fontScale < 0.95f ? 0 : fontScale > 1.05f ? 2 : 1;
    }

    private interface ChoiceCallback { void onChoice(int idx); }

    private void choiceDialog(String title, String[] options, int checked,
                              ChoiceCallback cb) {
        new AlertDialog.Builder(this)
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

    private void storageMenu(TextView valueView) {
        long cache = dirSize(getCacheDir());
        long avatars = dirSize(new File(getFilesDir(), "avatars"));
        new AlertDialog.Builder(this)
                .setTitle("存储")
                .setMessage("缓存：" + formatBytes(cache) + "\n头像缓存："
                        + formatBytes(avatars) + "\n账号数据："
                        + formatBytes(dirSize(getFilesDir()) - avatars)
                        + "\n\n清除缓存不会退出登录；清除头像缓存后下次打开对话会重新同步。")
                .setPositiveButton("清除缓存", (d, w) -> {
                    for (WebView view : liveViews.values()) view.clearCache(true);
                    deleteRecursive(getCacheDir());
                    valueView.setText(storageSummary());
                    toast("缓存已清除");
                })
                .setNeutralButton("清除头像缓存", (d, w) -> {
                    for (Account a : accounts) clearAvatarCache(a);
                    saveAccounts();
                    valueView.setText(storageSummary());
                    refreshAll();
                    toast("头像缓存已清除，打开对话后自动重新同步");
                })
                .setNegativeButton("关闭", null)
                .show();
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
        new AlertDialog.Builder(this)
                .setTitle("更新日志 · " + APP_VERSION)
                .setMessage("1.7.3：头像改为登录后自动获取（未登录不误抓、不覆盖缓存）；全面对标微信 39 项偏差修复。\n\n1.7.2：UI 设计评审修复（对比度达标、按压态、48dp 触控、顶栏图标尺寸、字阶与动效收敛）。\n\n1.7.1：独立审计修复（版本号统一、平台命名、头像文档起始注入、下载与权限、渲染崩溃恢复）；补齐叠号功能（智能切号/总览/笔记本/群发提问/登录检查/Cookie多格式导入/发现页管理）；全面对标微信规格（中性灰阶+蓝色系）。\n\n1.7.0：聊天「＋」面板改为相册/拍摄/文件上传并打通 WebView 文件选择；"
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
        EditText input = new EditText(this);
        input.setHint("备份密码（至少 8 位）");
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        new AlertDialog.Builder(this)
                .setTitle(export ? "导出加密备份" : "导入加密备份")
                .setMessage(export
                        ? "备份只含账号列表与备注（不含登录 Cookie）。密码丢失无法恢复。"
                        : "导入会合并备份中的账号（同 id 跳过），登录状态需重新登录。")
                .setView(input)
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
                    uiHandler.post(() -> toast("加密备份已导出"));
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
        TextView t = label(title, 17, INK, true);
        t.setPadding(dp(16), 0, 0, 0);
        cell.addView(t, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (valueView != null) cell.addView(valueView);
        TextView chevron = label("›", 18, TERTIARY, false);
        chevron.setPadding(dp(8), 0, 0, 0);
        cell.addView(chevron);
        cell.setOnClickListener(action);
        return cell;
    }

    private void showIsolationInfo() {
        new AlertDialog.Builder(this)
                .setTitle("账号隔离状态")
                .setMessage(multiProfile
                        ? "本机 WebView 支持多配置隔离：每位好友账号使用独立的 WebView 配置，"
                                + "Cookie 与站点存储互不串号。"
                        : "⚠ 本机 WebView 不支持多配置隔离，账号会共享登录状态。"
                                + "升级 Android System WebView 后可隔离。")
                .setPositiveButton("知道了", null)
                .show();
    }

    private void showAbout() {
        new AlertDialog.Builder(this)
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
        TextView back = iconButton("‹", 28, "返回消息列表");
        back.setOnClickListener(v -> exitWebView());
        bar.addView(back);
        webAvatarHolder = new FrameLayout(this);
        bar.addView(webAvatarHolder, new LinearLayout.LayoutParams(dp(32), dp(32)));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.HORIZONTAL);
        titles.setGravity(Gravity.CENTER_VERTICAL);
        titles.setPadding(dp(10), 0, 0, 0);
        webTitle = label("", 17, INK, true);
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
        TextView overflow = iconButton("···", 20, "更多操作");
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

        // WeChat chat-shell bottom bar: hint field + ⊕ grid panel entry.
        // The real composer lives inside the web page above.
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER_VERTICAL);
        bottom.setBackgroundColor(TAB_BG);
        bottom.setPadding(dp(12), dp(8), dp(12), dp(8));
        TextView hint = label("在上方页面输入框中发消息，＋ 可上传图片/文件", 14, TERTIARY, false);
        hint.setBackground(rounded(SEARCH_BG, 0, 6));
        hint.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams hintLp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        hintLp.setMargins(dp(6), 0, dp(6), 0);
        bottom.addView(hint, hintLp);
        ImageView gridBtn = iconView(R.drawable.ic_plus_circle, 48, SECONDARY);
        gridBtn.setContentDescription("更多功能：相册、拍摄、文件");
        gridBtn.setPadding(dp(10), dp(10), dp(10), dp(10));
        gridBtn.setBackground(pressedBg(TAB_BG, 12));
        gridBtn.setOnClickListener(v -> showChatGridMenu());
        bottom.addView(gridBtn, new LinearLayout.LayoutParams(dp(48), dp(48)));
        screen.addView(bottom);
        return screen;
    }

    private void updateWebHeader() {
        if (webTitle == null) return;
        Account a = findAccount(activeId);
        if (a == null) return;
        webTitle.setText(displayName(a));
        webBadge.setText(a.platformLabel());
        webBadge.setTextColor(platformColor(a));
        webBadge.setBackground(rounded(platformSoft(a), 0, 999));
        webBadge.setPadding(dp(7), dp(2), dp(7), dp(2));
        if (webAvatarHolder != null) {
            webAvatarHolder.removeAllViews();
            View av = avatarView(a, 32);
            webAvatarHolder.addView(av, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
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
        if (w != null) w.onPause();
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
        col.setPadding(dp(16), dp(20), dp(16), dp(24));
        String[] labels = {"相册", "拍摄", "文件", "刷新",
                "同步形象", "账号详情", "账号管理", "返回列表"};
        int[] icons = {R.drawable.ic_image, R.drawable.ic_camera,
                R.drawable.ic_folder, R.drawable.ic_refresh,
                R.drawable.ic_person, R.drawable.ic_info,
                R.drawable.ic_person_add, R.drawable.ic_group};
        Runnable[] actions = {
                () -> triggerPageUpload("image/*"),
                () -> triggerPageUpload("camera"),
                () -> triggerPageUpload("*/*"),
                () -> { WebView w = liveViews.get(activeId); if (w != null) w.reload(); },
                () -> { if (a != null) manualSyncProfile(a); },
                () -> { if (a != null) showAccountDetail(a); },
                () -> { if (a != null) accountMenu(a); },
                () -> { showTab(0); exitWebView(); },
        };
        for (int row = 0; row < 2; row++) {
            LinearLayout grid = new LinearLayout(this);
            grid.setOrientation(LinearLayout.HORIZONTAL);
            if (row == 1) grid.setPadding(0, dp(20), 0, 0);
            for (int c = 0; c < 4; c++) {
                final int idx = row * 4 + c;
                LinearLayout item = new LinearLayout(this);
                item.setOrientation(LinearLayout.VERTICAL);
                item.setGravity(Gravity.CENTER);
                FrameLayout tile = new FrameLayout(this);
                tile.setBackground(rounded(SEARCH_BG, 0, 12));
                ImageView icon = iconView(icons[idx], 30, SECONDARY);
                FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(30), dp(30));
                ilp.gravity = Gravity.CENTER;
                tile.addView(icon, ilp);
                item.addView(tile, new LinearLayout.LayoutParams(dp(60), dp(60)));
                TextView text = label(labels[idx], 12, SECONDARY, false);
                text.setGravity(Gravity.CENTER);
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
            w.evaluateJavascript("try{window.__mhAvatar='';window.__mhName='';"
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
     * Fetch/XHR hook injected at page start (approach verified in
     * ldjx7/multi-agent-account-manager, Apache-2.0): identity usually
     * arrives in API JSON (avatar_url / profile_pic_url / picture +
     * display_name), which is far more reliable than DOM guessing.
     * Only avatar URL + display name are kept, in page memory.
     */
    private static final String IDENTITY_HOOK_SCRIPT =
            "(function(){try{if(window.__mhHooked)return;window.__mhHooked=true;"
            + "function scan(t){try{if(!t||t.length>600000)return;"
            + "var m=t.match(/\"(?:avatar_url|avatarUrl|profile_pic_url|profilePictureUrl|picture|avatar)\"\\s*:\\s*\"(https?:[^\"\\\\]+)\"/);"
            + "if(m){window.__mhAvatar=m[1].replace(/\\\\\\//g,'/');window.__mhIdentityAt=Date.now();}"
            + "var n=t.match(/\"(?:display_name|displayName|full_name|fullName)\"\\s*:\\s*\"([^\"\\\\]{1,40})\"/);"
            + "if(n){window.__mhName=n[1];window.__mhIdentityAt=Date.now();}}catch(e){}}"
            + "var of=window.fetch;if(of){window.fetch=function(){var p=of.apply(this,arguments);"
            + "p.then(function(r){try{r.clone().text().then(scan).catch(function(){});}catch(e){}}).catch(function(){});"
            + "return p;};}"
            + "var ox=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;"
            + "XMLHttpRequest.prototype.open=function(){this.__mhUrl=arguments[1];return ox.apply(this,arguments);};"
            + "XMLHttpRequest.prototype.send=function(){var x=this;"
            + "x.addEventListener('load',function(){try{scan(x.responseText);}catch(e){}});"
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
            if (!force && wasSynced && a.avatarFile != null
                    && System.currentTimeMillis() - lastSync < 10 * 60_000) {
                profileSyncAttempts.remove(a.id);
                setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                refreshAll();
                return;
            }
            extractProfile(a, force);
        });
    }

    /** Extraction; caller has confirmed login (LOGGED_IN_SYNCING). */
    private void extractProfile(Account a, boolean force) {
        WebView w = liveViews.get(a.id);
        if (w == null || !LoginState.canFetch(profileState(a))) return;
        if (isLoginUrl(a, w.getUrl())) { applyNotLoggedIn(a); return; }
        long hookNotBefore = lastNotLoggedInAt.containsKey(a.id)
                ? lastNotLoggedInAt.get(a.id) : 0;
        // Multi-strategy extraction, best first:
        // 1) API-JSON hook result  2) status-anchored profile card (desktop
        // Layout A)  3) header circular media (desktop Layout B)
        // 4) scored square media anywhere (img/canvas/video/bg, srcset)
        // 5) embedded JSON scripts  6) performance image entries
        // 7) og:image meta (last resort, logo-filtered)
        String script = "(function(){try{"
                + "var hookFresh=(window.__mhIdentityAt||0)>=" + hookNotBefore + ";"
                + "var out={name:hookFresh?(window.__mhName||''):'',avatar:'',via:'',diag:''};"
                + "function abs(u){try{return new URL(u,location.href).href;}catch(e){return u||'';}}"
                + "function vis(e){if(!e)return false;var st=getComputedStyle(e);"
                + "if(st.display==='none'||st.visibility==='hidden')return false;"
                + "var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}"
                + "function circ(e,w,h){var c=e;for(var i=0;i<4&&c;i++){"
                + "var br=getComputedStyle(c).borderRadius||'';"
                + "if(br.indexOf('%')>=0&&parseFloat(br)>=40)return true;"
                + "var px=parseFloat(br);if(px>=Math.min(w,h)*0.38)return true;"
                + "c=c.parentElement;}return false;}"
                + "function srcOf(e){if(e.tagName==='IMG'){"
                + "var ss=e.getAttribute('srcset')||'';var best='',bw=0;"
                + "ss.split(',').forEach(function(part){var bits=part.trim().split(/\\s+/);"
                + "var wd=parseInt((bits[1]||'').replace('w',''))||0;"
                + "if(bits[0]&&wd>=bw){bw=wd;best=bits[0];}});"
                + "return abs(e.currentSrc||best||e.getAttribute('src')||'');}"
                + "var bg=getComputedStyle(e).backgroundImage||'';"
                + "var m=bg.match(/url\\([\"']?([^\"')]+)[\"']?\\)/i);"
                + "return m?abs(m[1]):'';}"
                + "function capture(e){try{if(e.tagName==='IMG'&&e.complete&&e.naturalWidth>0){"
                + "var c=document.createElement('canvas');c.width=128;c.height=128;"
                + "var ctx=c.getContext('2d');var sc=Math.max(128/e.naturalWidth,128/e.naturalHeight);"
                + "ctx.drawImage(e,(128-e.naturalWidth*sc)/2,(128-e.naturalHeight*sc)/2,"
                + "e.naturalWidth*sc,e.naturalHeight*sc);"
                + "return c.toDataURL('image/jpeg',0.9);}}catch(err){}"
                + "if(e.tagName==='CANVAS'){try{return e.toDataURL('image/jpeg',0.9);}catch(err){}}"
                + "var src=srcOf(e);"
                + "return (src&&src.indexOf('data:image/svg')!==0)?src:'';}"
                + "function media(root,min,max){var out2=[];"
                + "var nodes=root.querySelectorAll('img,canvas,video,[style*=\"background-image\"]');"
                + "[].forEach.call(nodes,function(e){if(!vis(e))return;"
                + "var r=e.getBoundingClientRect();"
                + "if(r.width<min||r.height<min||r.width>max||r.height>max)return;"
                + "var ratio=r.width/r.height;if(ratio<0.7||ratio>1.4)return;"
                + "var sig=((e.alt||'')+' '+(e.className||'')+' '+(e.getAttribute('src')||'')+' '"
                + "+(e.getAttribute('aria-label')||'')).toLowerCase();"
                + "if(/favicon|brand-logo|site-logo|wordmark|qr-code|qrcode/.test(sig))return;"
                + "out2.push({e:e,r:r,circ:circ(e,r.width,r.height),"
                + "score:(circ(e,r.width,r.height)?40:0)"
                + "+(/avatar|profile|portrait|headshot/.test(sig)?50:0)"
                + "+Math.min(30,r.width/6)-(r.top>400?25:0)});});"
                + "return out2.sort(function(x,y){return y.score-x.score;});}"
                + "function nameNear(r){var bad=/^(muse|hark|home|settings|login|sign in|welcome|chat|new chat|已连接|在线|聊天|登录|首页|设置|我的)$/i;"
                + "var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);"
                + "var n,best='',bd=1e9;"
                + "while(n=walker.nextNode()){var t=(n.nodeValue||'').replace(/\\s+/g,' ').trim();"
                + "if(!t||t.length>28||bad.test(t)||/[，。！？!?]/.test(t))continue;"
                + "var range=document.createRange();range.selectNodeContents(n);"
                + "var tr=range.getBoundingClientRect();if(tr.width<=0)continue;"
                + "var dy=tr.top-r.bottom;if(dy<-8||dy>64)continue;"
                + "var dx=Math.abs((tr.left+tr.width/2)-(r.left+r.width/2));if(dx>150)continue;"
                + "var d=Math.abs(dy)+dx*0.5;if(d<bd){bd=d;best=t;}}return best;}"
                // 1) API hook
                + "if(hookFresh&&window.__mhAvatar){out.avatar=window.__mhAvatar;out.via='api-json';"
                + "return JSON.stringify(out);}"
                // 2+3+4) DOM media, scored
                + "var cands=media(document.body,28,300);"
                + "out.diag='media='+cands.length;"
                + "for(var i=0;i<cands.length;i++){var av=capture(cands[i].e);"
                + "if(av){out.avatar=av;out.via='dom-media';"
                + "if(!out.name)out.name=nameNear(cands[i].r);"
                + "return JSON.stringify(out);}}"
                // 5) embedded JSON
                + "var scripts=document.querySelectorAll('script[type=\"application/json\"],script#__NEXT_DATA__');"
                + "for(var j=0;j<scripts.length;j++){var t=scripts[j].textContent||'';"
                + "var m=t.match(/\"(?:avatar_url|avatarUrl|profile_pic_url|profilePictureUrl|picture)\"\\s*:\\s*\"(https?:[^\"\\\\]+)\"/);"
                + "if(m){out.avatar=m[1].replace(/\\\\\\//g,'/');out.via='embedded-json';"
                + "return JSON.stringify(out);}}"
                // 6) performance entries
                + "try{var ents=performance.getEntriesByType('resource');"
                + "for(var k=ents.length-1;k>=0;k--){var u=ents[k].name||'';"
                + "if(/avatar|profile|portrait|headshot/i.test(u)&&/\\.(png|jpe?g|webp)/i.test(u)){"
                + "out.avatar=u;out.via='performance';return JSON.stringify(out);}}}catch(e){}"
                // 7) og:image
                + "var og=document.querySelector('meta[property=\"og:image\"],meta[name=\"twitter:image\"]');"
                + "if(og){var c=og.getAttribute('content')||'';"
                + "if(c&&!/logo|favicon/i.test(c)){out.avatar=abs(c);out.via='og-image';"
                + "return JSON.stringify(out);}}"
                + "out.diag=out.diag+' no-candidate url='+location.pathname;"
                + "return JSON.stringify(out);}catch(e){"
                + "return JSON.stringify({name:'',avatar:'',via:'',diag:'js-error:'+e.message});}})()";
        w.evaluateJavascript(script, value -> {
            JSONObject o = parseJsJson(value);
            if (o == null) {
                retryOrFailProfileSync(a, force, "页面无返回（可能仍在加载）");
                return;
            }
            String name = o.optString("name", "").trim();
            String avatar = o.optString("avatar", "").trim();
            String via = o.optString("via", "").trim();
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
                if (!name.isEmpty() && !name.equals(a.syncedName)) {
                    a.syncedName = name;
                    saveAccounts();
                }
                if (!avatar.isEmpty()) {
                    lastSyncResult.put(a.id, "已获取头像（" + via + "），保存中");
                    saveAvatar(a, avatar, force);
                } else if (a.avatarFile != null
                        && a.syncedName != null && !a.syncedName.isEmpty()) {
                    profileSyncAttempts.remove(a.id);
                    lastProfileSyncAt.put(a.id, System.currentTimeMillis());
                    setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                    refreshAll();
                } else {
                    retryOrFailProfileSync(a, force, "未找到头像"
                            + (diag.isEmpty() ? "" : "：" + diag));
                }
            });
        });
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

    /** Cache avatar locally per account; never uploaded anywhere. */
    private void saveAvatar(Account a, String avatar, boolean force) {
        new Thread(() -> {
            try {
                byte[] bytes;
                if (avatar.startsWith("data:image")) {
                    int comma = avatar.indexOf(',');
                    if (avatar.length() > 4 * 1024 * 1024) {
                        uiHandler.post(() -> retryOrFailProfileSync(a, force, "头像文件过大"));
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
                    uiHandler.post(() -> retryOrFailProfileSync(a, force, "头像地址无效"));
                    return;
                }
                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bmp == null) {
                    uiHandler.post(() -> retryOrFailProfileSync(a, force,
                            "头像下载成功但无法解码（可能是 SVG/WebP 异常）"));
                    return;
                }
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, 128, 128, true);
                File dir = new File(getFilesDir(), "avatars");
                if (!dir.exists()) dir.mkdirs();
                String fileName = a.id + ".jpg";
                try (FileOutputStream out = new FileOutputStream(new File(dir, fileName))) {
                    scaled.compress(Bitmap.CompressFormat.JPEG, 90, out);
                }
                uiHandler.post(() -> {
                    // Logged out during download: discard, keep old cache.
                    if (profileState(a) == LoginState.State.NOT_LOGGED_IN) return;
                    profileSyncAttempts.remove(a.id);
                    lastProfileSyncAt.put(a.id, System.currentTimeMillis());
                    setProfileState(a, LoginState.Event.SYNC_SUCCEEDED);
                    if (prefs != null && prefs.getBoolean("notifySync", true)) {
                        toast("「" + displayName(a) + "」形象已同步");
                    }
                    lastSyncResult.put(a.id, "同步成功 "
                            + new SimpleDateFormat("HH:mm:ss", Locale.CHINA).format(new Date()));
                    a.avatarFile = fileName;
                    avatarCache.put(a.id, scaled);
                    saveAccounts();
                    refreshAll();
                });
            } catch (Exception e) {
                uiHandler.post(() -> retryOrFailProfileSync(a, force,
                        "头像保存失败：" + e.getMessage()));
            }
        }).start();
    }

    private void clearAvatarCache(Account a) {
        avatarCache.remove(a.id);
        lastProfileSyncAt.remove(a.id);
        profileSyncing.remove(a.id);
        Runnable pending = profileCheckTasks.remove(a.id);
        if (pending != null) uiHandler.removeCallbacks(pending);
        profileSyncAttempts.remove(a.id);
        lastNotLoggedInAt.put(a.id, System.currentTimeMillis());
        profileSyncStates.put(a.id, LoginState.State.NOT_LOGGED_IN);
        lastSyncResult.put(a.id, "未登录，登录后自动同步形象");
        if (a.avatarFile != null) {
            try {
                new File(new File(getFilesDir(), "avatars"), a.avatarFile).delete();
            } catch (Exception ignored) { }
            a.avatarFile = null;
        }
        a.syncedName = null;
    }

    // ------------------------------------------------------- bottom sheet

    /** WeChat-style bottom sheet: 28dp top corners, 56dp rows, cancel apart. */
    private void showBottomSheet(String title, String[] labels, int dangerIndex,
                                 Runnable[] actions) {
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
        sheet.setPadding(0, dp(8), 0, dp(8));
        if (title != null && !title.isEmpty()) {
            TextView t = label(title, 13, SECONDARY, false);
            t.setGravity(Gravity.CENTER);
            t.setPadding(dp(16), dp(8), dp(16), dp(8));
            sheet.addView(t);
        }
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            TextView row = label(labels[i], 17,
                    i == dangerIndex ? DANGER : INK, false);
            row.setBackground(pressedBg(PAGE, 0));
            row.setGravity(Gravity.CENTER);
            row.setMinimumHeight(dp(56));
            row.setOnClickListener(v -> {
                dialog.dismiss();
                if (actions[idx] != null) actions[idx].run();
            });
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
        col.addView(sheet);

        TextView cancel = label("取消", 17, INK, true);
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
        EditText search = new EditText(this);
        search.setHint("搜索 AI 平台（ChatGPT / 豆包 / Kimi…）");
        search.setHintTextColor(TERTIARY);
        search.setTextColor(INK);
        search.setSingleLine(true);
        search.setBackground(rounded(PAGE, 0, 8));
        search.setPadding(dp(14), dp(10), dp(14), dp(10));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(48));
        slp.setMargins(dp(16), dp(16), dp(16), dp(8));
        search.setLayoutParams(slp);
        col.addView(search);
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false); // WeChat: no persistent scrollbar
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(list);
        col.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(520)));
        AlertDialog dialog = new AlertDialog.Builder(this)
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
                        h.setPadding(dp(16), dp(14), dp(16), dp(6));
                        list.addView(h);
                        headerAdded = true;
                    }
                    final int idx = i;
                    LinearLayout row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setGravity(Gravity.CENTER_VERTICAL);
                    row.setBackgroundColor(PAGE);
                    row.setPadding(dp(16), dp(10), dp(16), dp(10));
                    TextView glyph = label(PLATFORM_GLYPHS[i], 15, Color.WHITE, true);
                    glyph.setGravity(Gravity.CENTER);
                    glyph.setBackground(rounded(PLATFORM_COLORS[i], 0, 10));
                    row.addView(glyph, new LinearLayout.LayoutParams(dp(44), dp(44)));
                    LinearLayout texts = new LinearLayout(this);
                    texts.setOrientation(LinearLayout.VERTICAL);
                    texts.setPadding(dp(14), 0, 0, 0);
                    texts.addView(label(PLATFORM_LABELS[i], 16, INK, false));
                    texts.addView(label(PLATFORM_URLS[i].replace("https://", ""),
                            12, TERTIARY, false));
                    row.addView(texts, new LinearLayout.LayoutParams(
                            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    row.setOnClickListener(v -> {
                        dialog.dismiss();
                        promptAddAccount(PLATFORM_IDS[idx]);
                    });
                    list.addView(row);
                    list.addView(insetDivider());
                }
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
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                return openFileChooser(callback, params);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> new AlertDialog.Builder(MainActivity.this)
                        .setTitle("网页请求设备权限")
                        .setMessage("「" + account.platformLabel() + "」页面请求使用："
                                + String.join(", ", request.getResources())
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
        saveAccounts();
        boolean wasInWebView = inWebView;
        inWebView = true;
        mainRoot.setVisibility(View.GONE);
        webRoot.setVisibility(View.VISIBLE);
        if (!wasInWebView) { // WeChat push: ~240ms slide-in, no bounce
            webRoot.setTranslationX(dp(56));
            webRoot.setAlpha(0.6f);
            webRoot.animate().translationX(0).alpha(1f).setDuration(240)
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
        EditText input = new EditText(this);
        input.setText(initial);
        input.setTextSize(16);
        LinearLayout holder = new LinearLayout(this);
        holder.setPadding(dp(20), dp(8), dp(20), 0);
        holder.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        input.setSelection(initial.length());
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(holder)
                .setPositiveButton("确定", (d, w) -> {
                    String name = input.getText().toString().trim();
                    if (!name.isEmpty()) cb.onName(name);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void cyclePlatformFilter() {
        String[] order = {"all", "intl", "cn", "custom"};
        int idx = 0;
        for (int i = 0; i < order.length; i++) if (order[i].equals(platformFilter)) idx = i;
        platformFilter = order[(idx + 1) % order.length];
        refreshAll();
        toast("平台筛选：" + filterLabel());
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
                promptName("新朋友备注", "自定义 " + (accounts.size() + 1), name -> {
                    Account a = new Account(UUID.randomUUID().toString(), name, platform, clean);
                    accounts.add(a);
                    saveAccounts();
                    showAccount(a.id);
                });
            });
        } else {
            promptName("添加 " + label + " 朋友", label + " " + (accounts.size() + 1), name -> {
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
        EditText input = new EditText(this);
        input.setHint("粘贴 Cookie 请求头");
        input.setMinLines(3);
        new AlertDialog.Builder(this)
                .setTitle("Cookie 登录 · " + a.name)
                .setMessage("用于绕过 Google/Apple 内嵌登录拦截。Cookie 等同登录凭证，只从你自己的浏览器复制；它只写入该账号的隔离配置，不保存到账号文件、不导出。"
                        + (multiProfile ? "" : "\n⚠ 本机不支持多配置隔离，Cookie 会进入共享配置。"))
                .setView(input)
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
                + "头像：" + (a.avatarFile == null ? "未同步（显示首字母占位）" : "已同步") + "\n"
                + "隔离：" + (multiProfile ? "独立配置生效" : "⚠ 本机共享登录状态") + "\n"
                + "登录/同步状态：" + LoginState.label(profileState(a)) + "\n"
                + "最近同步：" + (sync == null ? "尚未同步，打开对话登录后自动同步" : sync);
        new AlertDialog.Builder(this)
                .setTitle(displayName(a) + " · 账号详情")
                .setMessage(msg)
                .setPositiveButton("同步形象", (d, w) -> manualSyncProfile(a))
                .setNegativeButton("关闭", null)
                .show();
    }

    private void accountMenu(Account a) {
        showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                new String[]{"打开对话", "备注（重命名）",
                        a.pinned ? "取消置顶" : "置顶",
                        "同步形象", "账号详情",
                        "导入 Cookie 登录", "清除登录状态", "删除好友"},
                7,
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
                        () -> manualSyncProfile(a),
                        () -> showAccountDetail(a),
                        () -> promptCookieImport(a),
                        () -> clearAccountData(a, false),
                        () -> new AlertDialog.Builder(this)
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
        new AlertDialog.Builder(this).setTitle("账号总览（" + accounts.size() + "）")
                .setMessage(sb.toString().trim())
                .setPositiveButton("关闭", null).show();
    }

    /** Login-state check for live views; unopened accounts are not guessed. */
    private void healthCheck() {
        StringBuilder sb = new StringBuilder();
        for (Account a : accounts) {
            WebView w = liveViews.get(a.id);
            String state = w == null ? "未打开（不猜测登录态）"
                    : LoginState.label(profileState(a));
            if (w != null) scheduleProfileSync(a); // re-probe live views
            sb.append(displayName(a)).append("：").append(state).append("\n");
        }
        new AlertDialog.Builder(this).setTitle("登录状态检查")
                .setMessage(sb.toString().trim())
                .setPositiveButton("关闭", null).show();
    }

    private File notesFile() { return new File(getFilesDir(), "notes.md"); }

    /** 全局笔记本: local Markdown notes, exportable, insertable into chat. */
    private void openNotes() {
        EditText input = new EditText(this);
        input.setHint("Markdown 笔记（保存在本机）…");
        input.setMinLines(10);
        input.setGravity(Gravity.TOP);
        try {
            if (notesFile().exists()) input.setText(readAll(new FileInputStream(notesFile())));
        } catch (Exception ignored) { }
        new AlertDialog.Builder(this).setTitle("全局笔记本")
                .setView(input)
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
                .setNegativeButton("关闭", null).show();
    }

    /** 群发提问: same prompt into every live account composer (web
     *  automation; user reviews and sends in each page). */
    private void groupBroadcast() {
        if (liveViews.isEmpty()) { toast("先打开至少一个账号对话再群发"); return; }
        EditText input = new EditText(this);
        input.setHint("要发给所有已打开账号的问题…");
        input.setMinLines(3);
        new AlertDialog.Builder(this).setTitle("群发提问（" + liveViews.size() + " 个已打开账号）")
                .setView(input)
                .setPositiveButton("填入各账号输入框", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) return;
                    String js = "(function(){var t=" + JSONObject.quote(text) + ";"
                            + "var el=document.querySelector('textarea,[contenteditable=true]');"
                            + "if(!el)return 'none';el.focus();"
                            + "if(el.tagName==='TEXTAREA'){var s=Object.getOwnPropertyDescriptor("
                            + "window.HTMLTextAreaElement.prototype,'value').set;s.call(el,t);"
                            + "el.dispatchEvent(new Event('input',{bubbles:true}));}"
                            + "else{document.execCommand('selectAll',false,null);"
                            + "document.execCommand('insertText',false,t);}"
                            + "return 'ok';})()";
                    for (WebView view : liveViews.values()) view.evaluateJavascript(js, null);
                    toast("已填入，请逐个账号检查后发送");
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
        TextView back = iconButton("‹", 28, "返回发现");
        back.setOnClickListener(v -> showTab(2));
        bar.addView(back);
        TextView title = label("技能 · MCP", 17, INK, true);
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

        TextView inventorySummary = label("", 14, ACCENT, true);
        this.inventorySummary = inventorySummary;
        col.addView(inventorySummary);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(8), 0, 0);
        Button importFile = chipButton("从文件导入");
        importFile.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("application/json");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, REQ_IMPORT);
        });
        Button exportFile = chipButton("导出文件");
        exportFile.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.setType("application/json");
            i.putExtra(Intent.EXTRA_TITLE, "skills-mcp-inventory.json");
            startActivityForResult(i, REQ_EXPORT);
        });
        Button copy = chipButton("复制");
        copy.setOnClickListener(v -> {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("inventory", inventoryText.getText()));
            toast("已复制到剪贴板");
        });
        for (Button b : new Button[]{importFile, exportFile, copy}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(48), 1f);
            lp.setMargins(dp(4), dp(4), dp(4), dp(4));
            b.setLayoutParams(lp);
            row.addView(b);
        }
        col.addView(row);

        inventoryText = new EditText(this);
        inventoryText.setHint("把盘点 JSON 粘贴到这里，或从文件导入…");
        inventoryText.setTextSize(12);
        inventoryText.setGravity(Gravity.TOP);
        inventoryText.setBackground(rounded(PAGE, HAIRLINE, 12));
        inventoryText.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(320));
        lp.setMargins(0, dp(12), 0, dp(12));
        col.addView(inventoryText, lp);

        Button save = chipButton("校验并保存");
        save.setBackground(rounded(ACCENT, 0, 8));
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
                    a.syncedName = o.optString("syncedName", null);
                    a.avatarFile = o.optString("avatarFile", null);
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
                        .put("avatarFile", a.avatarFile == null ? "" : a.avatarFile));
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
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        WebView w = liveViews.get(activeId);
        if (w != null) w.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (updateManager != null) updateManager.onResume();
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
