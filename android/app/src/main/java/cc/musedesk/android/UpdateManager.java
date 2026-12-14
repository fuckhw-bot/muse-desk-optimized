package cc.musedesk.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * GitHub Releases updater for AI Pro Android.
 *
 * Checks the latest release of fuckhw-bot/muse-desk-optimized, compares the
 * tag with the installed versionName, downloads the .apk asset into the
 * app-private cache, verifies SHA-256 when the release provides a checksum
 * (asset or notes), then hands the file to the system installer through
 * ApkFileProvider. No third-party dependencies.
 */
final class UpdateManager {
    private static final String RELEASES_API =
            "https://api.github.com/repos/fuckhw-bot/muse-desk-optimized/releases/latest";
    private static final String RELEASES_PAGE =
            "https://github.com/fuckhw-bot/muse-desk-optimized/releases/latest";
    private static final String PREFERRED_APK = "AI-Pro-Android.apk";
    private static final Pattern SHA256 = Pattern.compile("\\b[0-9a-fA-F]{64}\\b");

    private final Activity activity;
    /** One check/download at a time; cancelling the progress dialog
     *  must actually stop the work (previously the thread kept going
     *  and still popped the result dialog / launched the installer
     *  after the user pressed Back). */
    private final java.util.concurrent.atomic.AtomicBoolean busy =
            new java.util.concurrent.atomic.AtomicBoolean();
    private File pendingInstall;
    private boolean awaitingInstallPermission;

    UpdateManager(Activity activity) {
        this.activity = activity;
    }

    /** Dialogs follow the app theme pref, matching MainActivity.dialog(). */
    private android.content.Context themedContext() {
        String theme = activity.getSharedPreferences("mh_settings",
                android.content.Context.MODE_PRIVATE).getString("theme", "system");
        int night = activity.getResources().getConfiguration().uiMode
                & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        // Legacy "timed" value falls through to system behaviour.
        boolean dark = "dark".equals(theme)
                || (!"light".equals(theme)
                        && night == android.content.res.Configuration.UI_MODE_NIGHT_YES);
        return new android.view.ContextThemeWrapper(activity,
                dark ? R.style.DialogDark : R.style.DialogLight);
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(themedContext());
    }

    private boolean activityAlive() {
        return !activity.isFinishing() && !activity.isDestroyed();
    }

    void checkForUpdates() {
        if (!activityAlive() || !busy.compareAndSet(false, true)) return;
        java.util.concurrent.atomic.AtomicBoolean cancelled =
                new java.util.concurrent.atomic.AtomicBoolean();
        ProgressDialog progress = new ProgressDialog(themedContext());
        progress.setMessage("正在检查 GitHub 更新…");
        progress.setCancelable(true);
        progress.setOnCancelListener(d -> cancelled.set(true));
        progress.show();
        new Thread(() -> {
            try {
                JSONObject release = fetchJson(RELEASES_API);
                String tag = release.optString("tag_name", "");
                String latest = normalizeVersion(tag);
                String current = currentVersion();
                String notes = summarize(release.optString("body", ""));
                String htmlUrl = release.optString("html_url", RELEASES_PAGE);

                String apkUrl = null;
                String apkName = null;
                String checksumUrl = null;
                JSONArray assets = release.optJSONArray("assets");
                java.util.List<String[]> assetList = new java.util.ArrayList<>();
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.optJSONObject(i);
                        if (asset == null) continue;
                        String name = asset.optString("name", "");
                        String url = asset.optString("browser_download_url", "");
                        if (!url.startsWith("https://")) continue;
                        assetList.add(new String[]{name, url});
                        if (name.toLowerCase(Locale.ROOT).endsWith(".apk")
                                && (apkUrl == null || PREFERRED_APK.equals(name))) {
                            apkUrl = url;
                            apkName = name;
                        }
                    }
                }
                // Checksum must belong to the CHOSEN apk (a checksum for
                // a different asset previously failed every update), or
                // be a generic checksums file parsed by apk name below.
                if (apkName != null) {
                    for (String[] a : assetList) {
                        String lower = a[0].toLowerCase(Locale.ROOT);
                        if (a[0].equals(apkName + ".sha256")
                                || a[0].equals(apkName + ".sha256sum")) {
                            checksumUrl = a[1];
                            break;
                        }
                        if (checksumUrl == null && lower.contains("checksums")) {
                            checksumUrl = a[1];
                        }
                    }
                }
                String expectedSha = null;
                if (checksumUrl != null) {
                    try {
                        expectedSha = findShaInText(fetchText(checksumUrl), apkName);
                    } catch (Exception ignored) {
                        // Checksum is best-effort; signature check still applies.
                    }
                }
                if (expectedSha == null) {
                    expectedSha = findShaForFileInText(
                            release.optString("body", ""), apkName);
                }

                final String fApkUrl = apkUrl;
                final String fApkName = apkName;
                final String fSha = expectedSha;
                activity.runOnUiThread(() -> {
                    busy.set(false);
                    progress.dismiss();
                    if (!activityAlive() || cancelled.get()) return;
                    if (compareVersions(latest, current) <= 0) {
                        dialog()
                                .setTitle("已是最新版本")
                                .setMessage("当前版本 v" + current
                                        + (latest.isEmpty() ? "" : "，GitHub 最新 v" + latest) + "。")
                                .setPositiveButton("好", null)
                                .setNeutralButton("查看发布页", (d, w) -> openPage(htmlUrl))
                                .show();
                        return;
                    }
                    StringBuilder msg = new StringBuilder();
                    msg.append("当前 v").append(current).append(" → 最新 v").append(latest).append("\n\n");
                    if (!notes.isEmpty()) msg.append(notes).append("\n\n");
                    if (fApkUrl == null) {
                        msg.append("该 Release 未附带 APK，请到发布页手动下载。");
                    } else if (fSha != null) {
                        msg.append("下载后将校验 SHA-256，再打开系统安装器。");
                    } else {
                        msg.append("该 Release 未提供 SHA-256 校验和，将依赖 Android 签名校验。");
                    }
                    AlertDialog.Builder builder = dialog()
                            .setTitle("发现新版本 v" + latest)
                            .setMessage(msg.toString())
                            .setNegativeButton("稍后", null)
                            .setNeutralButton("查看发布页", (d, w) -> openPage(htmlUrl));
                    if (fApkUrl != null) {
                        builder.setPositiveButton("下载并安装",
                                (d, w) -> downloadAndInstall(fApkUrl, fSha, htmlUrl));
                    }
                    builder.show();
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> {
                    busy.set(false);
                    progress.dismiss();
                    if (!activityAlive() || cancelled.get()) return;
                    dialog()
                            .setTitle("检查更新失败")
                            .setMessage("无法访问 GitHub Releases，请检查网络后重试。\n"
                                    + safeMessage(e))
                            .setPositiveButton("好", null)
                            .setNeutralButton("打开发布页", (d, w) -> openPage(RELEASES_PAGE))
                            .show();
                });
            }
        }).start();
    }

    private void downloadAndInstall(String apkUrl, String expectedSha, String htmlUrl) {
        if (!busy.compareAndSet(false, true)) return;
        java.util.concurrent.atomic.AtomicBoolean cancelled =
                new java.util.concurrent.atomic.AtomicBoolean();
        ProgressDialog progress = new ProgressDialog(themedContext());
        progress.setTitle("下载更新");
        progress.setMessage("正在从 GitHub 下载 APK…");
        progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progress.setMax(100);
        progress.setCancelable(true);
        progress.setOnCancelListener(d -> cancelled.set(true));
        progress.show();
        new Thread(() -> {
            File outFile = null;
            try {
                File dir = new File(activity.getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("无法创建下载目录");
                outFile = new File(dir, PREFERRED_APK);
                // Two attempts: a truncated/corrupt first download (or a
                // replaced asset) retries once before giving up.
                for (int attempt = 1; ; attempt++) {
                try {
                HttpURLConnection conn = open(apkUrl);
                int total = conn.getContentLength();
                if (total > 300 * 1024 * 1024) {
                    conn.disconnect();
                    throw new Exception("更新包过大，已放弃下载");
                }
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buf = new byte[64 * 1024];
                    long done = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled.get()) {
                            throw new java.io.InterruptedIOException(
                                    "已取消下载");
                        }
                        out.write(buf, 0, n);
                        done += n;
                        if (done > 300L * 1024 * 1024) {
                            throw new Exception("更新包过大，已放弃下载");
                        }
                        if (total > 0) {
                            int pct = (int) Math.min(100, done * 100 / total);
                            activity.runOnUiThread(() -> progress.setProgress(pct));
                        }
                    }
                } finally {
                    conn.disconnect();
                }
                if (outFile.length() == 0) throw new Exception("下载文件为空");
                if (expectedSha != null) {
                    String actual = sha256(outFile);
                    if (!actual.equalsIgnoreCase(expectedSha.trim())) {
                        //noinspection ResultOfMethodCallIgnored
                        outFile.delete();
                        throw new Exception("SHA-256 校验失败，已删除下载文件");
                    }
                }
                break;
                } catch (Exception attemptError) {
                    if (attempt >= 2 || cancelled.get()) throw attemptError;
                    activity.runOnUiThread(() -> progress.setMessage(
                            "下载校验未通过，正在重试…"));
                }
                }
                final File ready = outFile;
                activity.runOnUiThread(() -> {
                    busy.set(false);
                    progress.dismiss();
                    if (activityAlive() && !cancelled.get()) install(ready);
                });
            } catch (Exception e) {
                if (outFile != null && outFile.exists()
                        && (expectedSha != null || cancelled.get())) {
                    // Keep a verified-or-unknown file only when failure was not checksum;
                    // simplest safe behavior: remove partial downloads.
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                activity.runOnUiThread(() -> {
                    busy.set(false);
                    progress.dismiss();
                    if (!activityAlive() || cancelled.get()) return;
                    dialog()
                            .setTitle("下载失败")
                            .setMessage(safeMessage(e)
                                    + "\n\n可到 GitHub 发布页手动下载 APK 安装（覆盖安装，数据保留）。")
                            .setPositiveButton("打开发布页", (d, w) -> openPage(htmlUrl))
                            .setNegativeButton("关闭", null)
                            .show();
                });
            }
        }).start();
    }

    private void install(File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            pendingInstall = apk;
            awaitingInstallPermission = true;
            dialog()
                    .setTitle("需要允许安装未知应用")
                    .setMessage("Android 需要你允许 AI Pro安装更新包。点「去设置」开启后返回本应用，将自动继续安装。")
                    .setPositiveButton("去设置", (d, w) -> {
                        try {
                            Intent intent = new Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + activity.getPackageName()));
                            activity.startActivity(intent);
                        } catch (Exception e) {
                            Toast.makeText(activity, "无法打开设置，请手动允许未知来源安装",
                                    Toast.LENGTH_LONG).show();
                        }
                    })
                    .setNegativeButton("取消", (d, w) -> {
                        pendingInstall = null;
                        awaitingInstallPermission = false;
                    })
                    .setOnCancelListener(d -> {
                        pendingInstall = null;
                        awaitingInstallPermission = false;
                    })
                    .show();
            return;
        }
        launchInstaller(apk);
    }

    void onResume() {
        if (!awaitingInstallPermission || pendingInstall == null) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || activity.getPackageManager().canRequestPackageInstalls()) {
            File apk = pendingInstall;
            pendingInstall = null;
            awaitingInstallPermission = false;
            launchInstaller(apk);
        }
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = Uri.parse("content://" + activity.getPackageName()
                    + ".fileprovider/updates/" + apk.getName());
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(activity, "无法打开系统安装器：" + safeMessage(e),
                    Toast.LENGTH_LONG).show();
        }
    }

    private String currentVersion() {
        try {
            PackageInfo info = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            if (info.versionName != null) return normalizeVersion(info.versionName);
        } catch (Exception ignored) { }
        return "2.1.1";
    }

    private void openPage(String url) {
        if (url == null || !url.startsWith("https://")) url = RELEASES_PAGE;
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) { }
    }

    private static HttpURLConnection open(String url) throws Exception {
        if (url == null || !url.startsWith("https://")) {
            throw new Exception("更新地址不是 HTTPS");
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(60000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("Accept", "application/vnd.github+json");
        conn.setRequestProperty("User-Agent", "AI-Pro-Android");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
        return conn;
    }

    private static JSONObject fetchJson(String url) throws Exception {
        return new JSONObject(fetchText(url));
    }

    private static String fetchText(String url) throws Exception {
        HttpURLConnection conn = open(url);
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                conn.getInputStream(), StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append('\n');
                if (sb.length() > 4 * 1024 * 1024) {
                    throw new Exception("响应过大");
                }
            }
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }

    private static String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) digest.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : digest.digest()) sb.append(String.format(Locale.ROOT, "%02x", b));
        return sb.toString();
    }

    /** Checksum-file parsing: line naming the APK wins; a bare hash is
     *  accepted only when it is the ONLY hash in the file. */
    private static String findShaInText(String text, String apkName) {
        if (text == null || text.isEmpty()) return null;
        String byName = findShaForFileInText(text, apkName);
        if (byName != null) return byName;
        Matcher m = SHA256.matcher(text);
        String only = null;
        while (m.find()) {
            if (only != null && !only.equalsIgnoreCase(m.group())) return null;
            only = m.group();
        }
        return only;
    }

    /** Release-notes parsing: ONLY a line that names the APK file. */
    private static String findShaForFileInText(String text, String apkName) {
        if (text == null || text.isEmpty() || apkName == null) return null;
        for (String line : text.split("\n")) {
            if (line.contains(apkName)) {
                Matcher m = SHA256.matcher(line);
                if (m.find()) return m.group();
            }
        }
        return null;
    }

    private static String normalizeVersion(String v) {
        return VersionCompare.normalize(v);
    }

    private static int compareVersions(String a, String b) {
        return VersionCompare.compare(a, b);
    }

    private static String summarize(String body) {
        if (body == null) return "";
        String text = body.replaceAll("(?m)^#{1,6}\\s*", "")
                .replaceAll("\\*\\*([^*]+)\\*\\*", "$1")
                .trim();
        if (text.length() > 1200) text = text.substring(0, 1200) + "…";
        return text;
    }

    private static String safeMessage(Exception e) {
        return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
    }
}
