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
 * MH 多开 for Android (MVP).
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

    private static final int MAX_LIVE_WEBVIEWS = 2;
    // Platform registry (extensible): muse / hark / custom.
    private static final String[] PLATFORM_IDS = {"muse", "hark", "custom"};
    private static final String[] PLATFORM_LABELS = {"Muse", "Hark", "自定义站点"};
    private static final int REQ_IMPORT = 41;
    private static final int REQ_EXPORT = 42;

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
    private static int WARN_BG = Color.parseColor("#FDF0E2");
    private static int WARN_INK = Color.parseColor("#9A5B13");
    private static final String APP_VERSION = "1.6.3";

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
            if ("hark".equals(platform)) return "https://hark.com";
            if ("custom".equals(platform) && !url.isEmpty()) return url;
            return "https://muse.ai";
        }
        String cookieDomain() {
            if ("hark".equals(platform)) return ".hark.com";
            if ("custom".equals(platform)) {
                try { return Uri.parse(homeUrl()).getHost(); } catch (Exception e) { return ""; }
            }
            return ".muse.ai";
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
    private final View[] tabPages = new View[4];       // 消息 / 通讯录 / 发现 / 我
    private final ImageView[] tabIcons = new ImageView[4];
    private final TextView[] tabLabels = new TextView[4];
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Map<String, Bitmap> avatarCache = new HashMap<>();
    private final Set<String> profileSyncing = new HashSet<>();
    private final Map<String, Long> lastProfileSyncAt = new HashMap<>();
    private final Map<String, View> contactGroupHeaders = new HashMap<>();
    private ScrollView contactsScroll;
    private View inventoryPage;
    private LinearLayout messageList;
    private LinearLayout contactsList;
    private TextView webTitle;
    private TextView webBadge;
    private TextView webAvatar;
    private TextView meFilterValue;
    private TextView meIsolationValue;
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
    }

    /** WeChat-pattern dark, MH blue scheme: navy-tinted canvas/cells. */
    private void initColors() {
        int night = getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        if (night != Configuration.UI_MODE_NIGHT_YES) return;
        CANVAS = Color.parseColor("#0E141C");
        PAGE = Color.parseColor("#18222E");
        INK = Color.parseColor("#E8EFF8");
        SECONDARY = Color.parseColor("#9DB0C6");
        TERTIARY = Color.parseColor("#64788F");
        ACCENT = Color.parseColor("#5EA8FF");
        HAIRLINE = Color.parseColor("#263242");
        CHIP = Color.parseColor("#243140");
        PINNED_BG = Color.parseColor("#1D2A3A");
        CORAL = Color.parseColor("#F0A184");
        CORAL_SOFT = Color.parseColor("#4A2C20");
        TEAL = Color.parseColor("#5EC8BC");
        TEAL_SOFT = Color.parseColor("#1E3A36");
        CUSTOM_SOFT = Color.parseColor("#17345C");
        DANGER = Color.parseColor("#FA5151");
        WARN_BG = Color.parseColor("#33270F");
        WARN_INK = Color.parseColor("#E0A526");
    }

    private boolean isPlaceholderName(Account a) {
        return a.name.matches("^(Muse|Hark|自定义)\\s*\\d+$");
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
        t.setTextSize(sizeSp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button chipButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(14);
        b.setTextColor(INK);
        b.setAllCaps(false);
        b.setMinHeight(dp(48));
        b.setBackground(rounded(CHIP, 0, 8));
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
        t.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        return t;
    }

    /** WeChat-style top bar: left title, right actions only (search / +). */
    private LinearLayout topBar(String title, boolean withSearch, boolean withPlus) {
        FrameLayout bar = new FrameLayout(this);
        bar.setBackgroundColor(CANVAS);
        bar.setMinimumHeight(dp(52));
        TextView t = label(title, 17, INK, true);
        t.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.gravity = Gravity.CENTER;
        bar.addView(t, tlp);
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.HORIZONTAL);
        right.setGravity(Gravity.CENTER_VERTICAL);
        right.setPadding(0, 0, dp(8), 0);
        if (withSearch) {
            TextView search = iconButton("\u2315", 22, "搜索朋友");
            search.setOnClickListener(v -> {
                showTab(0);
                EditText input = findSearchInput();
                if (input != null) input.requestFocus();
            });
            right.addView(search);
        }
        if (withPlus) {
            TextView plus = iconButton("\u2295", 22, "更多");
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
        menu.setPadding(0, dp(6), 0, dp(6));
        String[] labels = {"添加 Muse 朋友", "添加 Hark 朋友", "添加自定义站点", "检查更新"};
        String[] glyphs = {"\u25CB", "\u25C9", "\u25A1", "\u21BB"};
        Runnable[] actions = {
                () -> promptAddAccount("muse"),
                () -> promptAddAccount("hark"),
                () -> promptAddAccount("custom"),
                () -> updateManager.checkForUpdates(),
        };
        PopupWindow popup = new PopupWindow(menu, dp(196),
                ViewGroup.LayoutParams.WRAP_CONTENT, true);
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setMinimumHeight(dp(52));
            row.setPadding(dp(16), 0, dp(16), 0);
            TextView icon = label(glyphs[i], 18, Color.WHITE, false);
            icon.setGravity(Gravity.CENTER);
            row.addView(icon, new LinearLayout.LayoutParams(dp(28), dp(28)));
            TextView text = label(labels[i], 15, Color.WHITE, false);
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
        popup.showAsDropDown(anchor, -dp(150), dp(2));
    }

    private EditText searchInput;

    private EditText findSearchInput() { return searchInput; }

    private View searchRow() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.HORIZONTAL);
        wrap.setGravity(Gravity.CENTER_VERTICAL);
        wrap.setBackground(rounded(PAGE, 0, 8));
        wrap.setPadding(dp(12), 0, dp(12), 0);
        TextView icon = label("⌕", 16, TERTIARY, false);
        wrap.addView(icon);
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
        LinearLayout outer = new LinearLayout(this);
        outer.setPadding(dp(12), dp(4), dp(12), dp(8));
        outer.addView(wrap, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(38)));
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
        wrap.setBackgroundColor(PAGE);
        View divider = new View(this);
        divider.setBackgroundColor(HAIRLINE);
        wrap.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(0, dp(4), 0, dp(6));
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
            item.addView(icon, new LinearLayout.LayoutParams(dp(24), dp(24)));
            TextView text = label(names[i], 11, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            item.addView(text);
            tabIcons[i] = icon;
            tabLabels[i] = text;
            item.setOnClickListener(v -> showTab(tab));
            bar.addView(item, new LinearLayout.LayoutParams(0, dp(52), 1f));
        }
        wrap.addView(bar);
        return wrap;
    }

    private void showTab(int tab) {
        currentTab = tab;
        inventoryOpen = false;
        inventoryPage.setVisibility(View.GONE);
        for (int i = 0; i < 4; i++) {
            tabPages[i].setVisibility(i == tab ? View.VISIBLE : View.GONE);
            if (i == tab) {
                tabPages[i].setAlpha(0f);
                tabPages[i].animate().alpha(1f).setDuration(180).start();
            }
            int color = i == tab ? TAB_ACTIVE : SECONDARY;
            tabIcons[i].setColorFilter(color);
            tabLabels[i].setTextColor(color);
        }
        refreshAll();
    }

    // --------------------------------------------------------- 消息 page

    private View buildMessagesPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("MH 多开", true, true));
        page.addView(searchRow());
        if (!multiProfile) page.addView(isolationWarning());
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        messageList = new LinearLayout(this);
        messageList.setOrientation(LinearLayout.VERTICAL);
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
        if (!"all".equals(platformFilter) && !platformFilter.equals(a.platform)) return false;
        return searchQuery.isEmpty()
                || displayName(a).toLowerCase(Locale.ROOT).contains(searchQuery);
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
        TextView icon = label("＋", 28, Color.WHITE, false);
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(rounded(ACCENT, 0, 12));
        col.addView(icon, new LinearLayout.LayoutParams(dp(56), dp(56)));
        TextView t = label(text, 15, SECONDARY, false);
        t.setPadding(0, dp(16), 0, dp(16));
        col.addView(t);
        Button b = chipButton(buttonText);
        b.setBackground(rounded(ACCENT, 0, 8));
        b.setTextColor(Color.WHITE);
        b.setPadding(dp(24), 0, dp(24), 0);
        b.setOnClickListener(action);
        col.addView(b);
        return col;
    }

    private View insetDivider() {
        View d = new View(this);
        d.setBackgroundColor(HAIRLINE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
        lp.setMargins(dp(76), 0, 0, 0); // starts at text area (16+48+12)
        d.setLayoutParams(lp);
        LinearLayout holder = new LinearLayout(this);
        holder.setBackgroundColor(PAGE);
        holder.addView(d);
        return holder;
    }

    private int platformColor(Account a) {
        if ("hark".equals(a.platform)) return TEAL;
        if ("custom".equals(a.platform)) return ACCENT;
        return CORAL;
    }

    private int platformSoft(Account a) {
        if ("hark".equals(a.platform)) return TEAL_SOFT;
        if ("custom".equals(a.platform)) return CUSTOM_SOFT;
        return CORAL_SOFT;
    }

    private String hostOf(Account a) {
        try {
            String host = Uri.parse(a.homeUrl()).getHost();
            return host == null ? a.homeUrl() : host;
        } catch (Exception e) { return a.homeUrl(); }
    }

    /** WeChat list time: HH:mm / 昨天 / 周X / M月D日 / 跨年. */
    private String timeLabel(long ts) {
        if (ts <= 0) return "";
        Calendar now = Calendar.getInstance();
        Calendar then = Calendar.getInstance();
        then.setTimeInMillis(ts);
        long dayMs = 24L * 3600 * 1000;
        Calendar startNow = (Calendar) now.clone();
        startNow.set(Calendar.HOUR_OF_DAY, 0); startNow.set(Calendar.MINUTE, 0);
        startNow.set(Calendar.SECOND, 0); startNow.set(Calendar.MILLISECOND, 0);
        Calendar startThen = (Calendar) then.clone();
        startThen.set(Calendar.HOUR_OF_DAY, 0); startThen.set(Calendar.MINUTE, 0);
        startThen.set(Calendar.SECOND, 0); startThen.set(Calendar.MILLISECOND, 0);
        long diffDays = (startNow.getTimeInMillis() - startThen.getTimeInMillis()) / dayMs;
        if (diffDays <= 0) return new SimpleDateFormat("HH:mm", Locale.CHINA).format(new Date(ts));
        if (diffDays == 1) return "昨天";
        if (diffDays < 7) {
            String[] week = {"周日", "周一", "周二", "周三", "周四", "周五", "周六"};
            return week[then.get(Calendar.DAY_OF_WEEK) - 1];
        }
        if (then.get(Calendar.YEAR) == now.get(Calendar.YEAR)) {
            return (then.get(Calendar.MONTH) + 1) + "月" + then.get(Calendar.DAY_OF_MONTH) + "日";
        }
        return then.get(Calendar.YEAR) + "年" + (then.get(Calendar.MONTH) + 1)
                + "月" + then.get(Calendar.DAY_OF_MONTH) + "日";
    }

    /** Avatar 48dp radius 6 + status dot at its corner. */
    private Bitmap avatarBitmap(Account a) {
        if (a.avatarFile == null || a.avatarFile.isEmpty()) return null;
        Bitmap cached = avatarCache.get(a.id);
        if (cached != null) return cached;
        try {
            File f = new File(new File(getFilesDir(), "avatars"), a.avatarFile);
            if (!f.exists()) return null;
            Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath());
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
        FrameLayout.LayoutParams dlp = new FrameLayout.LayoutParams(dp(13), dp(13));
        dlp.gravity = Gravity.BOTTOM | Gravity.END;
        holder.addView(dot, dlp);
        holder.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        return holder;
    }

    private TextView platformBadge(Account a) {
        TextView badge = label(a.platformLabel(), 10, platformColor(a), true);
        badge.setBackground(rounded(platformSoft(a), 0, 999));
        badge.setPadding(dp(7), dp(2), dp(7), dp(2));
        badge.setGravity(Gravity.CENTER);
        return badge;
    }

    /** WeChat conversation/friend row: 72dp, white, avatar+name+preview. */
    private View friendRow(Account a, boolean contactsStyle) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundColor(a.pinned ? PINNED_BG : PAGE);
        row.setPadding(dp(16), dp(12), dp(16), dp(12));
        row.setMinimumHeight(dp(72));
        FrameLayout avatarHolder = (FrameLayout) avatarView(a, 48);
        if (!contactsStyle && a.lastUsed <= 0) {
            View redDot = new View(this);
            GradientDrawable rd = new GradientDrawable();
            rd.setShape(GradientDrawable.OVAL);
            rd.setColor(DANGER);
            redDot.setBackground(rd);
            FrameLayout.LayoutParams rdlp = new FrameLayout.LayoutParams(dp(10), dp(10));
            rdlp.gravity = Gravity.TOP | Gravity.END;
            avatarHolder.addView(redDot, rdlp);
        }
        row.addView(avatarHolder);

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(12), 0, dp(8), 0);
        LinearLayout nameRow = new LinearLayout(this);
        nameRow.setOrientation(LinearLayout.HORIZONTAL);
        nameRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = label(displayName(a), 16, INK, false);
        name.setSingleLine(true);
        name.setMaxWidth(dp(190));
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
        if (profileSyncing.contains(a.id) && a.avatarFile == null) {
            subtitle = "正在同步形象…";
        } else if (contactsStyle) {
            // 个性签名-style status line
            subtitle = (!multiProfile ? "隔离不支持"
                    : liveViews.containsKey(a.id) ? "隔离生效 · 已打开" : "隔离生效 · 待打开")
                    + " · " + hostOf(a);
        } else if (a.lastUsed > 0) {
            subtitle = a.platformLabel() + " · " + hostOf(a) + " · 最近使用";
        } else {
            subtitle = a.platformLabel() + " · " + hostOf(a) + " · 未打开";
        }
        if ("hark".equals(a.platform) && !contactsStyle) {
            subtitle += " · 建议邮箱登录";
        }
        TextView sub = label(subtitle, 13, SECONDARY, false);
        sub.setSingleLine(true);
        sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
        sub.setPadding(0, dp(4), 0, 0);
        texts.addView(sub);
        row.addView(texts, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.END);
        TextView time = label(timeLabel(a.lastUsed), 11, TERTIARY, false);
        right.addView(time);
        if (a.pinned) {
            TextView pin = label("置顶", 10, SECONDARY, false);
            pin.setPadding(0, dp(4), 0, 0);
            right.addView(pin);
        }
        row.addView(right);

        row.setOnClickListener(v -> showAccount(a.id));
        row.setOnLongClickListener(v -> { accountMenu(a); return true; });
        return row;
    }

    // ------------------------------------------------------- 联系人 page

    private View buildContactsPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("联系人", false, true));
        if (!multiProfile) page.addView(isolationWarning());
        FrameLayout body = new FrameLayout(this);
        ScrollView scroll = new ScrollView(this);
        contactsScroll = scroll;
        scroll.setFillViewport(true);
        contactsList = new LinearLayout(this);
        contactsList.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(contactsList);
        body.addView(scroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        // WeChat alphabet index rail (platform edition: star / M / H / custom)
        LinearLayout rail = new LinearLayout(this);
        rail.setOrientation(LinearLayout.VERTICAL);
        rail.setGravity(Gravity.CENTER);
        String[][] indexItems = {{"\u2605", "pinned"}, {"M", "muse"}, {"H", "hark"}, {"自", "custom"}};
        for (String[] item : indexItems) {
            final String key = item[1];
            TextView t = label(item[0], 11, TERTIARY, false);
            t.setGravity(Gravity.CENTER);
            t.setPadding(dp(4), dp(3), dp(4), dp(3));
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
    private View entryRow(String glyph, int color, String title, Runnable action) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundColor(PAGE);
        row.setPadding(dp(16), dp(8), dp(16), dp(8));
        row.setMinimumHeight(dp(64));
        TextView icon = label(glyph, 16, Color.WHITE, true);
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(rounded(color, 0, 8));
        row.addView(icon, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView text = label(title, 16, INK, false);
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
        contactsList.addView(entryRow("新", Color.parseColor("#F5A623"), "新的朋友",
                () -> addFriendMenu()));
        contactsList.addView(entryRow("群", TAB_ACTIVE, "群聊 · 双账号剧场",
                () -> new AlertDialog.Builder(this)
                        .setTitle("双账号剧场")
                        .setMessage("剧场（双 Muse 互动）在桌面版提供；安卓版可从消息列表快速切换账号对话。")
                        .setPositiveButton("知道了", null).show()));
        contactsList.addView(entryRow("标", Color.parseColor("#4C8DFF"), "标签 · 平台筛选",
                () -> cyclePlatformFilter()));
        contactsList.addView(entryRow("技", TEAL, "技能 · MCP", () -> openInventory()));
        String[] groupNames = {"Muse 好友", "Hark 好友", "自定义站点"};
        for (int g = 0; g < PLATFORM_IDS.length; g++) {
            String platform = PLATFORM_IDS[g];
            List<Account> members = new ArrayList<>();
            int online = 0;
            for (Account a : accounts) {
                if (!platform.equals(a.platform)) continue;
                members.add(a);
                if (liveViews.containsKey(a.id)) online++;
            }
            Collections.sort(members, (x, y) -> {
                if (x.pinned != y.pinned) return x.pinned ? -1 : 1;
                return x.name.compareTo(y.name);
            });
            boolean collapsed = collapsedGroups.contains(platform);
            LinearLayout header = new LinearLayout(this);
            header.setOrientation(LinearLayout.HORIZONTAL);
            header.setGravity(Gravity.CENTER_VERTICAL);
            header.setBackgroundColor(PAGE);
            header.setPadding(dp(16), 0, dp(16), 0);
            header.setMinimumHeight(dp(52));
            TextView chevron = label(collapsed ? "›" : "⌄", 18, SECONDARY, false);
            chevron.setLayoutParams(new LinearLayout.LayoutParams(dp(24), dp(48)));
            chevron.setGravity(Gravity.CENTER);
            header.addView(chevron);
            TextView title = label(groupNames[g], 15, INK, false);
            header.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            header.addView(label(online + "/" + members.size() + " 在线",
                    13, SECONDARY, false));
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
                    if (i < members.size() - 1) contactsList.addView(insetDivider());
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
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // 宫格 shortcuts
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.HORIZONTAL);
        grid.setBackgroundColor(PAGE);
        grid.setPadding(dp(8), dp(16), dp(8), dp(16));
        String[] gridLabels = {"技能 · MCP", "添加朋友", "检查更新", "隔离状态"};
        String[] gridGlyphs = {"技", "加", "更", "隔"};
        int[] gridColors = {TEAL, Color.parseColor("#F5A623"), TAB_ACTIVE, ACCENT};
        Runnable[] gridActions = {
                () -> openInventory(),
                () -> addFriendMenu(),
                () -> updateManager.checkForUpdates(),
                () -> showIsolationInfo(),
        };
        for (int i = 0; i < gridLabels.length; i++) {
            final int idx = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            TextView icon = label(gridGlyphs[i], 18, Color.WHITE, true);
            icon.setGravity(Gravity.CENTER);
            icon.setBackground(rounded(gridColors[i], 0, 12));
            item.addView(icon, new LinearLayout.LayoutParams(dp(52), dp(52)));
            TextView text = label(gridLabels[i], 12, INK, false);
            text.setGravity(Gravity.CENTER);
            text.setPadding(0, dp(8), 0, 0);
            item.addView(text);
            item.setOnClickListener(v -> gridActions[idx].run());
            grid.addView(item, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        col.addView(grid);

        col.addView(cellGroup(new View[]{
                meCell("剧", TAB_ACTIVE, "双账号剧场", null, v -> new AlertDialog.Builder(this)
                        .setTitle("双账号剧场")
                        .setMessage("剧场（双 Muse 互动）在桌面版提供；安卓版可从消息列表快速切换账号对话。")
                        .setPositiveButton("知道了", null).show()),
                meCell("技", TEAL, "技能 · MCP 共享中心", null, v -> openInventory()),
        }));
        col.addView(cellGroup(new View[]{
                meCell("更", CORAL, "检查更新", null, v -> updateManager.checkForUpdates()),
                meCell("关", SECONDARY, "关于 MH 多开", null, v -> showAbout()),
        }));
        TextView note = label("发现页收纳低频工具，消息与通讯录保持干净。", 12, TERTIARY, false);
        note.setPadding(dp(16), dp(16), dp(16), dp(16));
        col.addView(note);
        return page;
    }

    // ---------------------------------------------------------- 我的 page

    private View buildMePage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(topBar("我的", false, false));
        ScrollView scroll = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(col);
        page.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // profile header card
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setBackgroundColor(PAGE);
        head.setPadding(dp(20), dp(24), dp(20), dp(24));
        Account me = findAccount(activeId);
        if (me != null) {
            head.addView(avatarView(me, 64));
        } else {
            TextView logo = label("MH", 20, Color.WHITE, true);
            logo.setGravity(Gravity.CENTER);
            logo.setBackground(rounded(ACCENT, 0, 8));
            head.addView(logo, new LinearLayout.LayoutParams(dp(64), dp(64)));
        }
        LinearLayout headTexts = new LinearLayout(this);
        headTexts.setOrientation(LinearLayout.VERTICAL);
        headTexts.setPadding(dp(16), 0, 0, 0);
        headTexts.addView(label(me != null ? displayName(me) : "MH 多开", 20, INK, true));
        TextView ver = label("MH 多开 · 版本 " + APP_VERSION, 13, SECONDARY, false);
        ver.setPadding(0, dp(4), 0, 0);
        headTexts.addView(ver);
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
        TextView headChevron = label("›", 22, TERTIARY, false);
        head.addView(headChevron);
        col.addView(head);

        col.addView(cellGroup(new View[]{
                meCell("更", CORAL, "检查更新", null, v -> updateManager.checkForUpdates()),
                meCell("技", TEAL, "技能 · MCP", null, v -> openInventory()),
                meCell("加", ACCENT, "添加朋友", null, v -> addFriendMenu()),
        }));
        meIsolationValue = label("", 13, SECONDARY, false);
        meFilterValue = label("", 13, SECONDARY, false);
        col.addView(cellGroup(new View[]{
                meCell("隔", ACCENT, "账号隔离状态", meIsolationValue, v -> showIsolationInfo()),
                meCell("筛", TEAL, "平台筛选", meFilterValue, v -> cyclePlatformFilter()),
                meCell("刷", CORAL, "刷新当前账号", null, v -> {
                    WebView w = liveViews.get(activeId);
                    if (w != null) { w.reload(); toast("已刷新当前账号"); }
                    else toast("当前账号尚未打开");
                }),
        }));
        col.addView(cellGroup(new View[]{
                meCell("关", SECONDARY, "关于 MH 多开", null, v -> showAbout()),
        }));
        return page;
    }

    private View cellGroup(View[] cells) {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackgroundColor(PAGE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(12), 0, 0);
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
    private View meCell(String glyph, int iconColor, String title,
                        TextView valueView, View.OnClickListener action) {
        LinearLayout cell = new LinearLayout(this);
        cell.setOrientation(LinearLayout.HORIZONTAL);
        cell.setGravity(Gravity.CENTER_VERTICAL);
        cell.setPadding(dp(16), 0, dp(12), 0);
        cell.setMinimumHeight(dp(56));
        TextView icon = label(glyph, 17, iconColor, true);
        icon.setGravity(Gravity.CENTER);
        cell.addView(icon, new LinearLayout.LayoutParams(dp(32), dp(32)));
        TextView t = label(title, 16, INK, false);
        t.setPadding(dp(16), 0, 0, 0);
        cell.addView(t, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (valueView != null) cell.addView(valueView);
        TextView chevron = label("›", 20, TERTIARY, false);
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
                .setTitle("关于 MH 多开")
                .setMessage("版本 " + APP_VERSION + "\n"
                        + "Muse / Hark / 自定义站点多账号工作台，每位账号像好友一样独立隔离。\n"
                        + "Hark 的 Google/Apple 登录可能被内嵌窗口拦截，建议邮箱登录或导入 Cookie。\n"
                        + "每账号代理在安卓 WebView 无可靠 per-profile API，请用系统 VPN/代理。")
                .setPositiveButton("知道了", null)
                .show();
    }

    private String filterLabel() {
        if ("muse".equals(platformFilter)) return "Muse";
        if ("hark".equals(platformFilter)) return "Hark";
        if ("custom".equals(platformFilter)) return "自定义";
        return "全部平台";
    }

    private void refreshAll() {
        refreshMessageList();
        refreshContacts();
        if (meFilterValue != null) meFilterValue.setText(filterLabel());
        if (meIsolationValue != null) {
            meIsolationValue.setText(multiProfile ? "独立隔离" : "⚠ 共享登录状态");
            meIsolationValue.setTextColor(multiProfile ? SECONDARY : WARN_INK);
        }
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
        webAvatar = label("?", 14, Color.WHITE, true);
        webAvatar.setGravity(Gravity.CENTER);
        bar.addView(webAvatar, new LinearLayout.LayoutParams(dp(32), dp(32)));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.HORIZONTAL);
        titles.setGravity(Gravity.CENTER_VERTICAL);
        titles.setPadding(dp(10), 0, 0, 0);
        webTitle = label("", 17, INK, true);
        webTitle.setSingleLine(true);
        webTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(webTitle);
        webBadge = label("", 10, CORAL, true);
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
        bottom.setBackgroundColor(CANVAS);
        bottom.setPadding(dp(12), dp(8), dp(12), dp(8));
        TextView hint = label("在上方页面中输入消息", 14, TERTIARY, false);
        hint.setBackground(rounded(PAGE, 0, 8));
        hint.setPadding(dp(12), dp(10), dp(12), dp(10));
        bottom.addView(hint, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView gridBtn = iconButton("\u2295", 24, "更多功能");
        gridBtn.setOnClickListener(v -> showChatGridMenu());
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(dp(44), dp(44));
        glp.setMargins(dp(8), 0, 0, 0);
        gridBtn.setLayoutParams(glp);
        bottom.addView(gridBtn);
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
        String name = displayName(a).trim();
        webAvatar.setText(name.isEmpty() ? "?" : name.substring(0, 1).toUpperCase(Locale.ROOT));
        webAvatar.setBackground(rounded(platformColor(a), 0, 6));
    }

    private void exitWebView() {
        inWebView = false;
        webRoot.setVisibility(View.GONE);
        mainRoot.setVisibility(View.VISIBLE);
        WebView w = liveViews.get(activeId);
        if (w != null) w.onPause();
        refreshAll();
    }

    private void webOverflowMenu() {
        Account a = findAccount(activeId);
        showBottomSheet(a == null ? "更多" : a.name,
                new String[]{"刷新", "账号管理", "检查更新", "技能 · MCP", "返回消息列表"},
                -1,
                new Runnable[]{
                        () -> { WebView w = liveViews.get(activeId); if (w != null) w.reload(); },
                        () -> { if (a != null) accountMenu(a); },
                        () -> updateManager.checkForUpdates(),
                        () -> { exitWebView(); openInventory(); },
                        () -> { showTab(0); exitWebView(); },
                });
    }

    /** WeChat chat ＋ panel: 4-column grid of actions. */
    private void showChatGridMenu() {
        Account a = findAccount(activeId);
        Dialog dialog = new Dialog(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(CANVAS);
        col.setPadding(dp(16), dp(20), dp(16), dp(24));
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.HORIZONTAL);
        String[] labels = {"刷新", "账号管理", "技能 · MCP", "检查更新"};
        String[] glyphs = {"刷", "管", "技", "更"};
        int[] colors = {TAB_ACTIVE, Color.parseColor("#F5A623"), TEAL, CORAL};
        Runnable[] actions = {
                () -> { WebView w = liveViews.get(activeId); if (w != null) w.reload(); },
                () -> { if (a != null) accountMenu(a); },
                () -> { exitWebView(); openInventory(); },
                () -> updateManager.checkForUpdates(),
        };
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            TextView icon = label(glyphs[i], 20, INK, true);
            icon.setGravity(Gravity.CENTER);
            icon.setBackground(rounded(PAGE, 0, 16));
            item.addView(icon, new LinearLayout.LayoutParams(dp(60), dp(60)));
            TextView text = label(labels[i], 12, SECONDARY, false);
            text.setGravity(Gravity.CENTER);
            text.setPadding(0, dp(8), 0, 0);
            item.addView(text);
            item.setOnClickListener(v -> { dialog.dismiss(); actions[idx].run(); });
            grid.addView(item, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        col.addView(grid);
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

    // ------------------------------------------- avatar/name auto-sync

    private boolean isLoginUrl(String url) {
        if (url == null) return true;
        String u = url.toLowerCase(Locale.ROOT);
        return u.contains("/login") || u.contains("/signin") || u.contains("/sign-in")
                || u.contains("/auth") || u.contains("accounts.google")
                || u.contains("appleid.apple");
    }

    /** Triggered automatically after login lands on the main page, and on open. */
    private void scheduleProfileSync(Account a) {
        if (a == null || "custom".equals(a.platform)) return;
        long last = lastProfileSyncAt.containsKey(a.id) ? lastProfileSyncAt.get(a.id) : 0;
        boolean stale = System.currentTimeMillis() - last > 10 * 60_000;
        if (a.avatarFile != null && !stale) return;
        for (long delay : new long[]{1500, 4000, 9000}) {
            uiHandler.postDelayed(() -> syncProfile(a), delay);
        }
    }

    private void syncProfile(Account a) {
        WebView w = liveViews.get(a.id);
        if (w == null || isLoginUrl(w.getUrl())) return;
        if (!profileSyncing.contains(a.id)) {
            profileSyncing.add(a.id);
            refreshAll();
        }
        String script = "(function(){try{"
                + "var bad=/^(muse|hark|home|settings|login|sign in|welcome|chat|new chat|已连接|在线|聊天|登录|首页|设置|我的)$/i;"
                + "function vis(e){if(!e)return false;var r=e.getBoundingClientRect();"
                + "return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none';}"
                + "function circ(e){var c=e;for(var i=0;i<4&&c;i++){var br=getComputedStyle(c).borderRadius||'';"
                + "if(br.indexOf('%')>=0&&parseFloat(br)>=40)return true;c=c.parentElement;}return false;}"
                + "var imgs=[].slice.call(document.querySelectorAll('img,canvas'));"
                + "var cands=imgs.filter(function(e){if(!vis(e))return false;"
                + "var r=e.getBoundingClientRect();var ratio=r.width/r.height;"
                + "if(r.width<28||r.width>220||ratio<0.7||ratio>1.4)return false;"
                + "var sig=((e.alt||'')+' '+(e.className||'')+' '+(e.getAttribute('src')||'')).toLowerCase();"
                + "if(/favicon|logo|wordmark|qr/.test(sig))return false;"
                + "return circ(e)||/avatar|profile|portrait/.test(sig);});"
                + "cands.sort(function(x,y){var rx=x.getBoundingClientRect(),ry=y.getBoundingClientRect();"
                + "return (ry.width*ry.height)-(rx.width*rx.height);});"
                + "var out={name:'',avatar:''};"
                + "if(cands.length){var e=cands[0];"
                + "try{var c=document.createElement('canvas');c.width=128;c.height=128;"
                + "var ctx=c.getContext('2d');var sw=e.naturalWidth||e.width,sh=e.naturalHeight||e.height;"
                + "if(sw&&sh){var sc=Math.max(128/sw,128/sh);"
                + "ctx.drawImage(e,(128-sw*sc)/2,(128-sh*sc)/2,sw*sc,sh*sc);"
                + "out.avatar=c.toDataURL('image/jpeg',0.9);}}catch(err){}"
                + "if(!out.avatar&&e.tagName==='IMG'){var src=e.currentSrc||e.getAttribute('src')||'';"
                + "try{out.avatar=new URL(src,location.href).href;}catch(err){out.avatar=src;}}"
                + "var r=e.getBoundingClientRect();var best='',bd=1e9;"
                + "var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;"
                + "while(n=walker.nextNode()){var t=(n.nodeValue||'').replace(/\\s+/g,' ').trim();"
                + "if(!t||t.length>28||bad.test(t)||/[，。！？!?]/.test(t))continue;"
                + "var range=document.createRange();range.selectNodeContents(n);"
                + "var tr=range.getBoundingClientRect();if(tr.width<=0)continue;"
                + "var dy=tr.top-r.bottom;if(dy<-6||dy>60)continue;"
                + "var dx=Math.abs((tr.left+tr.width/2)-(r.left+r.width/2));if(dx>140)continue;"
                + "var d=dy+dx*0.5;if(d<bd){bd=d;best=t;}}"
                + "out.name=best;}"
                + "return JSON.stringify(out);}catch(e){return '';}})()";
        w.evaluateJavascript(script, value -> {
            profileSyncing.remove(a.id);
            lastProfileSyncAt.put(a.id, System.currentTimeMillis());
            try {
                if (value == null || "null".equals(value)) { refreshAll(); return; }
                String json = new org.json.JSONTokener(value).nextValue().toString();
                JSONObject o = new JSONObject(json);
                String name = o.optString("name", "").trim();
                String avatar = o.optString("avatar", "").trim();
                boolean changed = false;
                if (!name.isEmpty() && !name.equals(a.syncedName)) {
                    a.syncedName = name;
                    changed = true;
                }
                if (changed) saveAccounts();
                if (!avatar.isEmpty()) {
                    saveAvatar(a, avatar);
                } else {
                    refreshAll();
                }
            } catch (Exception e) {
                refreshAll();
            }
        });
    }

    /** Cache avatar locally per account; never uploaded anywhere. */
    private void saveAvatar(Account a, String avatar) {
        new Thread(() -> {
            try {
                byte[] bytes;
                if (avatar.startsWith("data:image")) {
                    int comma = avatar.indexOf(',');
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
                        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                        bytes = bos.toByteArray();
                    }
                } else {
                    return;
                }
                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bmp == null) return;
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, 128, 128, true);
                File dir = new File(getFilesDir(), "avatars");
                if (!dir.exists()) dir.mkdirs();
                String fileName = a.id + ".jpg";
                try (FileOutputStream out = new FileOutputStream(new File(dir, fileName))) {
                    scaled.compress(Bitmap.CompressFormat.JPEG, 90, out);
                }
                uiHandler.post(() -> {
                    a.avatarFile = fileName;
                    avatarCache.put(a.id, scaled);
                    saveAccounts();
                    refreshAll();
                });
            } catch (Exception ignored) { }
        }).start();
    }

    private void clearAvatarCache(Account a) {
        avatarCache.remove(a.id);
        lastProfileSyncAt.remove(a.id);
        profileSyncing.remove(a.id);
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
        col.setPadding(dp(8), 0, dp(8), dp(12));

        LinearLayout sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(PAGE);
        float r = dp(28);
        bg.setCornerRadii(new float[]{r, r, r, r, r, r, r, r});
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
            TextView row = label(labels[i], 16,
                    i == dangerIndex ? DANGER : INK, false);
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

        TextView cancel = label("取消", 16, INK, true);
        cancel.setGravity(Gravity.CENTER);
        cancel.setMinimumHeight(dp(56));
        cancel.setBackground(rounded(PAGE, 0, 16));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
        clp.setMargins(0, dp(8), 0, 0);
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

    private void addFriendMenu() {
        showBottomSheet("添加朋友",
                new String[]{"添加 Muse 朋友", "添加 Hark 朋友", "添加自定义站点",
                        "导入 Cookie 说明"},
                -1,
                new Runnable[]{
                        () -> promptAddAccount("muse"),
                        () -> promptAddAccount("hark"),
                        () -> promptAddAccount("custom"),
                        () -> new AlertDialog.Builder(this)
                                .setTitle("导入 Cookie 登录")
                                .setMessage("长按任意好友 →「导入 Cookie 登录」，粘贴你自己浏览器里的 "
                                        + "Cookie 请求头即可。Cookie 只写入该账号的隔离配置，"
                                        + "不保存到账号文件、不导出。")
                                .setPositiveButton("知道了", null)
                                .show(),
                });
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
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Login completed (main app page reached): auto-fetch avatar/name.
                if (!isLoginUrl(url)) scheduleProfileSync(account);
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

        liveViews.put(account.id, w);
        evictOverflow(account.id);
        w.loadUrl(account.homeUrl());
        return w;
    }

    private void evictOverflow(String keepId) {
        while (liveViews.size() > MAX_LIVE_WEBVIEWS) {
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
        inWebView = true;
        mainRoot.setVisibility(View.GONE);
        webRoot.setVisibility(View.VISIBLE);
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
        String[] order = {"all", "muse", "hark", "custom"};
        int idx = 0;
        for (int i = 0; i < order.length; i++) if (order[i].equals(platformFilter)) idx = i;
        platformFilter = order[(idx + 1) % order.length];
        refreshAll();
        toast("平台筛选：" + filterLabel());
    }

    private void promptAddAccount(String platform) {
        String label = "custom".equals(platform) ? "自定义站点"
                : "hark".equals(platform) ? "Hark" : "Muse";
        if ("custom".equals(platform)) {
            promptName("自定义站点网址", "https://", url -> {
                String clean = url.startsWith("http") ? url : "https://" + url;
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
                    if (header.toLowerCase().startsWith("cookie:")) header = header.substring(7).trim();
                    CookieManager cm = cookieManagerFor(a);
                    cm.setAcceptCookie(true);
                    int count = 0;
                    for (String part : header.split(";")) {
                        String pair = part.trim();
                        int eq = pair.indexOf('=');
                        if (eq <= 0) continue;
                        String domain = a.cookieDomain();
                        String value = pair + "; Path=/; Secure"
                                + (domain == null || domain.isEmpty() ? "" : "; Domain=" + domain);
                        cm.setCookie(a.homeUrl(), value);
                        count++;
                    }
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

    private void accountMenu(Account a) {
        showBottomSheet(displayName(a) + " · " + a.platformLabel(),
                new String[]{"打开对话", "备注（重命名）",
                        a.pinned ? "取消置顶" : "置顶",
                        "导入 Cookie 登录", "清除登录状态", "删除好友"},
                5,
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

    // ------------------------------------------------- inventory (skills)

    private View buildInventoryPage() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(CANVAS);
        bar.setPadding(dp(4), dp(4), dp(16), dp(4));
        TextView back = iconButton("‹", 28, "返回我的");
        back.setOnClickListener(v -> showTab(3));
        bar.addView(back);
        TextView title = label("技能 · MCP", 18, INK, true);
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
            JSONObject root = new JSONObject(readAll(new FileInputStream(f)));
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
            try (FileOutputStream out =
                         new FileOutputStream(new File(getFilesDir(), "accounts.json"))) {
                out.write(root.toString().getBytes(StandardCharsets.UTF_8));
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
            showTab(3);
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
        for (WebView w : liveViews.values()) {
            w.stopLoading();
            w.destroy();
        }
        liveViews.clear();
        super.onDestroy();
    }
}
