package cc.musedesk.android;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Crash guard + safe-mode fallback (1.9.2, after 1.9.1 "crash on
 * open" reports with no logcat available):
 *
 *  - An uncaught-exception handler writes the stack trace to
 *    files/crash.log (capped) and flags the crash before delegating
 *    to the system handler, so the next launch knows.
 *  - Startup sets a "startup incomplete" marker (committed
 *    synchronously) that is only cleared a few seconds after the UI
 *    is up. If the process dies in that window — crash in restore /
 *    keepalive / WebView creation / auto-sync — the next launch
 *    enters safe mode: message list only, skipping session restore,
 *    keepalive FGS, auto-sync, deep link and onboarding, with the
 *    crash log shown for copying. That breaks crash-on-open loops
 *    instead of bricking the app until data is cleared.
 *  - Non-essential startup steps are individually guarded by the
 *    caller via record() so one bad step cannot take down onCreate.
 */
final class CrashGuard {
    private CrashGuard() { }

    private static final String PREFS = "mh_settings";
    private static final String KEY_STARTUP_INCOMPLETE =
            "crashGuardStartupIncomplete";
    private static final String KEY_CRASHED = "crashGuardCrashed";
    private static final String KEY_FAIL_STREAK = "crashGuardFailStreak";
    private static final int MAX_LOG_BYTES = 64 * 1024;
    private static boolean handlerInstalled;
    /** Once startup completed in this process, recreate() (theme/font)
     *  must not be mistaken for a crashed previous launch. */
    private static volatile boolean completedInProcess;

    /**
     * Pure decision, unit-tested (1.9.6): safe mode ONLY after
     * repeated failed startups. A single incomplete/crashed launch
     * (user swipe-kill inside the marker window, one transient OEM
     * window exception, an update mid-startup) must not pop the
     * safe-mode screen on the next open — that was the "开屏自动弹"
     * complaint. failStreak counts consecutive failed startups
     * including the previous one.
     */
    static boolean shouldEnterSafeMode(boolean startupIncomplete,
                                       boolean crashedLastRun,
                                       int failStreak) {
        return (startupIncomplete || crashedLastRun) && failStreak >= 2;
    }

    /** Consecutive-failure streak after observing the previous run. */
    static int nextFailStreak(int storedStreak, boolean prevFailed) {
        return prevFailed ? Math.max(0, storedStreak) + 1 : 0;
    }

    /** Pure formatting, unit-tested: header + capped stack trace. */
    static String formatCrash(String where, String threadName,
                              Throwable t, String version, int sdk,
                              long timeMs) {
        StringWriter sw = new StringWriter();
        if (t != null) t.printStackTrace(new PrintWriter(sw));
        String trace = sw.toString();
        if (trace.length() > 16_000) {
            trace = trace.substring(0, 16_000) + "\n...(truncated)";
        }
        String when = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss",
                Locale.ROOT).format(new Date(timeMs));
        return "==== AI Pro " + version + " crash " + when
                + " sdk=" + sdk + " where=" + where
                + " thread=" + threadName + " ====\n" + trace + "\n";
    }

    /**
     * Pure redaction, unit-tested: crash text is shown in-app and
     * copied/shared for diagnosis, so anything that looks like a
     * credential or personal identifier is masked first — emails,
     * mobile numbers, Bearer/token/api_key-style key-values, Cookie
     * headers, JWT shapes, and home-directory usernames. Applied on
     * write (append) and on read (readLogTail, covering logs written
     * by older builds), so the on-disk log is already clean.
     * Order matters: JWT/Bearer/Cookie before generic key-values,
     * key-values before email/phone so a masked value is not
     * partially re-matched.
     */
    static String redact(String s) {
        if (s == null || s.isEmpty()) return s;
        String out = s;
        // Cookie / Set-Cookie header: whole value to end of line.
        out = out.replaceAll("(?im)^([ \\t]*(?:set-)?cookie[ \\t]*:).*$",
                "$1 [REDACTED]");
        out = out.replaceAll("(?i)\\b(cookie[ \\t]*[:=][ \\t]*)[^\\n]+",
                "$1[REDACTED]");
        // JWT shape (header.payload.signature, base64url).
        out = out.replaceAll(
                "\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+",
                "[REDACTED-JWT]");
        // Authorization: Bearer <token>
        out = out.replaceAll("(?i)\\b(Bearer)[ \\t]+[A-Za-z0-9._~+/=-]+",
                "$1 [REDACTED]");
        // token/api_key/secret/password/... key-values (quoted or bare,
        // stops at whitespace/comma/semicolon/&/] so URLs stay readable).
        out = out.replaceAll(
                "(?i)\\b(access[_-]?token|refresh[_-]?token|auth[_-]?token"
                + "|session[_-]?id|api[_-]?key|apikey|token|secret"
                + "|password|passwd|authorization)"
                + "([ \\t]*[:=][ \\t]*)(?![Bb]earer\\b)"
                + "(\"[^\"]*\"|'[^']*'|[^\\s,;&\\]]+)",
                "$1$2[REDACTED]");
        // Email addresses.
        out = out.replaceAll(
                "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}",
                "[REDACTED-EMAIL]");
        // Mobile numbers: optional +86, optional space/dash grouping.
        // Digit lookarounds keep longer ids/timestamps untouched.
        out = out.replaceAll(
                "(?<!\\d)(?:\\+86[ -]?)?1[3-9]\\d[ -]?\\d{4}[ -]?\\d{4}(?!\\d)",
                "[REDACTED-PHONE]");
        // Home-directory usernames (unix + Windows).
        out = out.replaceAll("(/home/|/Users/)[^/\\s:'\"]+",
                "$1[REDACTED-USER]");
        out = out.replaceAll("(?i)([A-Z]:\\\\Users\\\\)[^\\\\\\s:'\"]+",
                "$1[REDACTED-USER]");
        return out;
    }

    static synchronized void install(Context ctx, String version) {
        if (handlerInstalled) return;
        handlerInstalled = true;
        final Context app = ctx.getApplicationContext();
        final Thread.UncaughtExceptionHandler previous =
                Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, t) -> {
            try {
                record(app, "uncaught", t, version);
                prefs(app).edit().putBoolean(KEY_CRASHED, true).commit();
            } catch (Throwable ignored) { }
            if (previous != null) {
                previous.uncaughtException(thread, t);
            } else {
                android.os.Process.killProcess(android.os.Process.myPid());
                System.exit(10);
            }
        });
    }

    /**
     * Call first in onCreate. Returns true when this launch should
     * run in safe mode. Marks startup incomplete until
     * markStartupComplete() (call delayed, after restore window).
     */
    static boolean beginStartup(Context ctx) {
        if (completedInProcess) return false;
        SharedPreferences p = prefs(ctx);
        boolean incomplete = boolPref(p, KEY_STARTUP_INCOMPLETE);
        boolean crashed = boolPref(p, KEY_CRASHED);
        int streak = nextFailStreak(intPref(p, KEY_FAIL_STREAK),
                incomplete || crashed);
        boolean safe = shouldEnterSafeMode(incomplete, crashed, streak);
        // commit(), not apply(): the marker must survive a crash
        // milliseconds later.
        p.edit().putBoolean(KEY_STARTUP_INCOMPLETE, true)
                .putInt(KEY_FAIL_STREAK, streak).commit();
        return safe;
    }

    static void markStartupComplete(Context ctx) {
        completedInProcess = true;
        try {
            prefs(ctx).edit()
                    .putBoolean(KEY_STARTUP_INCOMPLETE, false)
                    .putBoolean(KEY_CRASHED, false)
                    .putInt(KEY_FAIL_STREAK, 0)
                    .apply();
        } catch (Throwable ignored) { }
    }

    /** User chose retry from the safe-mode screen. */
    static void clearFlags(Context ctx) {
        completedInProcess = false;
        try {
            prefs(ctx).edit()
                    .putBoolean(KEY_STARTUP_INCOMPLETE, false)
                    .putBoolean(KEY_CRASHED, false)
                    .putInt(KEY_FAIL_STREAK, 0)
                    .commit();
        } catch (Throwable ignored) { }
    }

    static void record(Context ctx, String where, Throwable t) {
        record(ctx, where, t, "");
    }

    static synchronized void record(Context ctx, String where,
                                    Throwable t, String version) {
        try {
            String entry = formatCrash(where,
                    Thread.currentThread().getName(), t, version,
                    Build.VERSION.SDK_INT, System.currentTimeMillis());
            append(ctx, entry);
        } catch (Throwable ignored) { }
    }

    /** Non-fatal event (renderer gone, FGS timeout...): same log,
     *  so 我 → 崩溃日志 shows the full stability picture. */
    static synchronized void recordEvent(Context ctx, String event) {
        try {
            String when = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss",
                    Locale.ROOT).format(new Date());
            append(ctx, "==== AI Pro event " + when + " sdk="
                    + Build.VERSION.SDK_INT + " " + event + " ====\n");
        } catch (Throwable ignored) { }
    }

    /** Append + trim. Append mode (not read-rewrite) so concurrent
     *  records and a crash mid-write cannot lose/corrupt the log. */
    private static void append(Context ctx, String entry) {
        try {
            File f = new File(ctx.getFilesDir(), "crash.log");
            try (FileOutputStream out = new FileOutputStream(f, true)) {
                out.write(redact(entry).getBytes(StandardCharsets.UTF_8));
            }
            if (f.length() > MAX_LOG_BYTES) {
                String tail = readLogTail(ctx, MAX_LOG_BYTES / 2);
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(tail.getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (Throwable ignored) { }
    }

    static boolean hasLog(Context ctx) {
        try {
            File f = new File(ctx.getFilesDir(), "crash.log");
            return f.exists() && f.length() > 0;
        } catch (Throwable ignored) { return false; }
    }

    static void clearLog(Context ctx) {
        try { new File(ctx.getFilesDir(), "crash.log").delete(); }
        catch (Throwable ignored) { }
    }

    /** Last chunk of crash.log for display/copy, "" when none. */
    static String readLogTail(Context ctx, int maxChars) {
        try {
            File f = new File(ctx.getFilesDir(), "crash.log");
            if (!f.exists()) return "";
            long skip = Math.max(0, f.length() - MAX_LOG_BYTES);
            try (FileInputStream in = new FileInputStream(f)) {
                if (skip > 0) in.skip(skip);
                byte[] buf = new byte[(int) Math.min(f.length(),
                        MAX_LOG_BYTES)];
                int n = in.read(buf);
                if (n <= 0) return "";
                String text = redact(new String(buf, 0, n,
                        StandardCharsets.UTF_8));
                return text.length() > maxChars
                        ? text.substring(text.length() - maxChars) : text;
            }
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Type-safe boolean read: a wrong-typed stored value (upgrade /
     *  sync corruption) must not ClassCastException-crash startup. */
    private static int intPref(SharedPreferences p, String key) {
        try {
            Object v = p.getAll().get(key);
            return v instanceof Number ? ((Number) v).intValue() : 0;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static boolean boolPref(SharedPreferences p, String key) {
        try {
            Object v = p.getAll().get(key);
            return v instanceof Boolean && (Boolean) v;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
