package cc.musedesk.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

    // Warm Folio palette, echoing the desktop MuseDesk.
    private static final int CANVAS = Color.parseColor("#F5EFE1");
    private static final int PAGE = Color.parseColor("#FBF6EC");
    private static final int INK = Color.parseColor("#23251D");
    private static final int SECONDARY = Color.parseColor("#5E5A52");
    private static final int ACCENT = Color.parseColor("#2F5D46");
    private static final int HAIRLINE = Color.parseColor("#E5DDC5");
    private static final int CHIP = Color.parseColor("#EEE7D6");

    static final class Account {
        String id;
        String name;
        String platform; // muse | hark | custom (missing in old data => muse)
        String url;      // custom-site home URL; empty for muse/hark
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
    private LinearLayout accountBar;
    private TextView titleView;
    private TextView statusView;
    private View inventoryPanel;
    private TextView inventorySummary;
    private EditText inventoryText;
    private UpdateManager updateManager;
    private String platformFilter = "all";
    private Button filterButton;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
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
        showAccount(activeId);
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
        b.setTextSize(13);
        b.setTextColor(INK);
        b.setAllCaps(false);
        b.setBackground(rounded(CHIP, HAIRLINE, 999));
        b.setPadding(dp(14), dp(6), dp(14), dp(6));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(4), dp(4), dp(4), dp(4));
        b.setLayoutParams(lp);
        return b;
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(CANVAS);

        // Top bar
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(16), dp(10), dp(12), dp(6));

        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView brand = label("MH 多开", 20, INK, true);
        brand.setTypeface(Typeface.SERIF, Typeface.BOLD);
        titleView = label("", 12, SECONDARY, false);
        titles.addView(brand);
        titles.addView(titleView);
        top.addView(titles, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button reload = chipButton("刷新");
        reload.setOnClickListener(v -> {
            WebView w = liveViews.get(activeId);
            if (w != null) w.reload();
        });
        top.addView(reload);

        Button hub = chipButton("技能/MCP");
        hub.setOnClickListener(v -> toggleInventory());
        top.addView(hub);
        root.addView(top);

        LinearLayout statusRow = new LinearLayout(this);
        statusRow.setOrientation(LinearLayout.HORIZONTAL);
        statusRow.setGravity(Gravity.CENTER_VERTICAL);
        statusView = label("", 11, SECONDARY, false);
        statusView.setPadding(dp(16), 0, dp(4), dp(4));
        statusRow.addView(statusView, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        filterButton = chipButton("全部平台");
        filterButton.setOnClickListener(v -> cyclePlatformFilter());
        statusRow.addView(filterButton);
        Button update = chipButton("检查更新");
        update.setOnClickListener(v -> updateManager.checkForUpdates());
        statusRow.addView(update);
        root.addView(statusRow);

        // Stage: WebViews + inventory panel
        stage = new FrameLayout(this);
        stage.setBackground(rounded(PAGE, HAIRLINE, 16));
        LinearLayout.LayoutParams stageLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        stageLp.setMargins(dp(10), dp(2), dp(10), dp(6));
        root.addView(stage, stageLp);

        inventoryPanel = buildInventoryPanel();
        inventoryPanel.setVisibility(View.GONE);
        stage.addView(inventoryPanel, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Account bar
        HorizontalScrollView scroll = new HorizontalScrollView(this);
        scroll.setHorizontalScrollBarEnabled(false);
        accountBar = new LinearLayout(this);
        accountBar.setOrientation(LinearLayout.HORIZONTAL);
        accountBar.setPadding(dp(8), dp(2), dp(8), dp(10));
        scroll.addView(accountBar);
        root.addView(scroll);

        setContentView(root);
        refreshAccountBar();
        updateStatus();
    }

    private void refreshAccountBar() {
        accountBar.removeAllViews();
        for (Account a : accounts) {
            if (!"all".equals(platformFilter) && !platformFilter.equals(a.platform)) continue;
            boolean active = a.id.equals(activeId);
            Button b = chipButton((active ? "● " : "") + "[" + a.platformLabel() + "] " + a.name);
            if (active) {
                b.setBackground(rounded(ACCENT, ACCENT, 999));
                b.setTextColor(Color.WHITE);
            }
            b.setOnClickListener(v -> showAccount(a.id));
            b.setOnLongClickListener(v -> { accountMenu(a); return true; });
            accountBar.addView(b);
        }
        Button add = chipButton("＋ 新账号");
        add.setOnClickListener(v -> promptPlatform());
        accountBar.addView(add);
    }

    private void updateStatus() {
        Account a = findAccount(activeId);
        titleView.setText(a == null ? "" : "[" + a.platformLabel() + "] " + a.name);
        String base = multiProfile
                ? "账号隔离：独立 WebView 配置（不串号）· 长按账号可管理/Cookie 登录"
                : "⚠ 本机 WebView 不支持多配置隔离，账号会共享登录状态；升级 Android System WebView 后可隔离";
        if (a != null && "hark".equals(a.platform)) {
            base += " · Hark 建议邮箱登录，Google/Apple 可能被内嵌窗口拦截";
        }
        statusView.setText(base);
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
        saveAccounts();
        inventoryPanel.setVisibility(View.GONE);
        WebView target = obtainWebView(a);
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
        refreshAccountBar();
        updateStatus();
    }

    // ------------------------------------------------------ account admin

    private interface NameCallback { void onName(String name); }

    private void promptName(String title, String initial, NameCallback cb) {
        EditText input = new EditText(this);
        input.setText(initial);
        input.setSelection(initial.length());
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(input)
                .setPositiveButton("确定", (d, w) -> {
                    String name = input.getText().toString().trim();
                    if (!name.isEmpty()) cb.onName(name);
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void cyclePlatformFilter() {
        String[] order = {"all", "muse", "hark", "custom"};
        String[] labels = {"全部平台", "Muse", "Hark", "自定义"};
        int idx = 0;
        for (int i = 0; i < order.length; i++) if (order[i].equals(platformFilter)) idx = i;
        idx = (idx + 1) % order.length;
        platformFilter = order[idx];
        filterButton.setText(labels[idx]);
        refreshAccountBar();
    }

    private void promptPlatform() {
        new AlertDialog.Builder(this)
                .setTitle("选择账号平台")
                .setItems(PLATFORM_LABELS, (d, which) -> {
                    String platform = PLATFORM_IDS[which];
                    String label = PLATFORM_LABELS[which];
                    if ("custom".equals(platform)) {
                        promptName("自定义站点网址", "https://", url -> {
                            String clean = url.startsWith("http") ? url : "https://" + url;
                            promptName("新账号", "自定义 " + (accounts.size() + 1), name -> {
                                Account a = new Account(UUID.randomUUID().toString(), name, platform, clean);
                                accounts.add(a);
                                saveAccounts();
                                showAccount(a.id);
                            });
                        });
                    } else {
                        promptName("新" + label + "账号", label + " " + (accounts.size() + 1), name -> {
                            Account a = new Account(UUID.randomUUID().toString(), name, platform, "");
                            accounts.add(a);
                            saveAccounts();
                            showAccount(a.id);
                        });
                    }
                })
                .setNegativeButton("取消", null)
                .show();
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
        new AlertDialog.Builder(this)
                .setTitle(a.name)
                .setItems(new CharSequence[]{"重命名", "Cookie 登录（导入）", "清除登录状态", "删除账号"}, (d, which) -> {
                    if (which == 0) {
                        promptName("重命名", a.name, name -> {
                            a.name = name;
                            saveAccounts();
                            refreshAccountBar();
                            updateStatus();
                        });
                    } else if (which == 1) {
                        promptCookieImport(a);
                    } else if (which == 2) {
                        clearAccountData(a, false);
                    } else {
                        new AlertDialog.Builder(this)
                                .setTitle("删除账号？")
                                .setMessage("将删除「" + a.name + "」及其登录状态，此操作不可恢复。")
                                .setPositiveButton("删除", (d2, w2) -> deleteAccount(a))
                                .setNegativeButton("取消", null)
                                .show();
                    }
                })
                .show();
    }

    @SuppressLint("RequiresFeature")
    private void clearAccountData(Account a, boolean deleting) {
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
        if (!deleting && a.id.equals(activeId)) showAccount(a.id);
        toast("已清除「" + a.name + "」的登录状态");
    }

    private void deleteAccount(Account a) {
        clearAccountData(a, true);
        accounts.remove(a);
        if (accounts.isEmpty()) {
            accounts.add(new Account(UUID.randomUUID().toString(), "Muse 1"));
        }
        if (a.id.equals(activeId)) activeId = accounts.get(0).id;
        saveAccounts();
        showAccount(activeId);
    }

    // ------------------------------------------------- inventory (skills)

    private View buildInventoryPanel() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(PAGE);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(18), dp(16), dp(18), dp(24));
        scroll.addView(col);

        col.addView(label("技能 & MCP 共享中心", 19, INK, true));
        TextView hint = label(
                "导入/导出桌面版 MuseDesk 的盘点 JSON："
                        + "[{\"kind\":\"skill\",\"name\":…,\"description\":…,\"skillContent\":…},"
                        + " {\"kind\":\"mcp\",\"name\":…,\"mcpUrl\":…,\"mcpTransport\":…,\"mcpCommand\":…}]。"
                        + "内容只保存在本机，不会自动发送给任何账号。技能/MCP 同步仅适用于 Muse 账号，Hark/自定义账号不会被同步。",
                12, SECONDARY, false);
        hint.setPadding(0, dp(6), 0, dp(10));
        col.addView(hint);

        inventorySummary = label("", 13, ACCENT, true);
        col.addView(inventorySummary);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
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
        row.addView(importFile);
        row.addView(exportFile);
        row.addView(copy);
        col.addView(row);

        inventoryText = new EditText(this);
        inventoryText.setHint("把盘点 JSON 粘贴到这里，或从文件导入…");
        inventoryText.setTextSize(11);
        inventoryText.setGravity(Gravity.TOP);
        inventoryText.setBackground(rounded(Color.WHITE, HAIRLINE, 12));
        inventoryText.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(360));
        lp.setMargins(0, dp(10), 0, dp(10));
        col.addView(inventoryText, lp);

        Button save = chipButton("校验并保存");
        save.setOnClickListener(v -> saveInventory(inventoryText.getText().toString()));
        col.addView(save);

        loadInventoryIntoUi();
        return scroll;
    }

    private void toggleInventory() {
        boolean show = inventoryPanel.getVisibility() != View.VISIBLE;
        inventoryPanel.setVisibility(show ? View.VISIBLE : View.GONE);
        if (show) {
            stage.bringChildToFront(inventoryPanel);
            loadInventoryIntoUi();
        }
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
                    accounts.add(new Account(o.getString("id"), o.optString("name", "Muse"), o.optString("platform", "muse"), o.optString("url", "")));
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
                arr.put(new JSONObject().put("id", a.id).put("name", a.name).put("platform", a.platform).put("url", a.url));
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
        if (inventoryPanel.getVisibility() == View.VISIBLE) {
            inventoryPanel.setVisibility(View.GONE);
            return;
        }
        WebView w = liveViews.get(activeId);
        if (w != null && w.canGoBack()) {
            w.goBack();
        } else {
            super.onBackPressed();
        }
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
        if (w != null && inventoryPanel.getVisibility() != View.VISIBLE) w.onResume();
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
