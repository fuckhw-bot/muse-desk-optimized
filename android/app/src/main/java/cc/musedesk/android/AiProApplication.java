package cc.musedesk.android;

import android.app.Application;
import android.content.pm.PackageInfo;

/** Installs the crash handler at process start, so crashes in the
 *  keepalive service / receivers (before MainActivity exists) are
 *  also captured to 我 → 崩溃日志 instead of vanishing. */
public class AiProApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        String version = "";
        try {
            PackageInfo pi = getPackageManager()
                    .getPackageInfo(getPackageName(), 0);
            version = pi.versionName == null ? "" : pi.versionName;
        } catch (Throwable ignored) { }
        CrashGuard.install(this, version);
    }
}
