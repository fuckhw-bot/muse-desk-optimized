package cc.musedesk.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Foreground service that keeps the AI Pro process (and therefore the
 * live account WebViews owned by MainActivity) alive in the background
 * so new-reply detection keeps running.
 *
 * Levels (pref "keepAliveLevel", default 1 = 标准）:
 *   0 关   — no service; MainActivity pauses WebView timers on background.
 *   1 标准 — FGS + low-importance ongoing notification only. No wake lock:
 *            the CPU may still sleep in Doze, so detection can be delayed
 *            until the device wakes. Modest battery cost.
 *   2 强   — FGS + partial wake lock + more frequent heartbeat re-asserting
 *            WebView timers. Most reliable, clearly higher battery cost.
 *
 * FGS type is specialUse (Android 14+): the honest type for "keep
 * user-opened AI chat sessions alive to detect replies"; dataSync would
 * hit the Android 15 6-hour cap and is not what this does.
 *
 * Android 12+ start restrictions: this service is only started from the
 * foreground (MainActivity onCreate/onResume/open account), from the
 * BOOT_COMPLETED receiver (an exempt broadcast), or via START_STICKY
 * system restart. Every start is wrapped: a
 * ForegroundServiceStartNotAllowedException degrades to "not running"
 * (surfaced in settings) instead of crashing.
 */
public class KeepAliveService extends Service {

    static final String PREFS = "mh_settings";
    static final String KEY_LEVEL = "keepAliveLevel";
    static final String KEY_BOOT = "keepAliveBoot";
    static final int LEVEL_OFF = 0;
    static final int LEVEL_STANDARD = 1;
    static final int LEVEL_STRONG = 2;

    private static final String CHANNEL_ID = "aipro_keepalive";
    private static final int NOTIFICATION_ID = 0xA17;
    private static final String ACTION_STOP_USER =
            "cc.musedesk.android.KEEPALIVE_STOP";
    static final String EXTRA_LIVE_COUNT = "liveCount";

    /** Set by MainActivity; re-asserts WebView timers on heartbeat. */
    static volatile Runnable heartbeatCallback;
    static volatile boolean running;
    static volatile String lastStartError = "";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private int liveCount;
    private boolean heartbeatScheduled;

    private final Runnable heartbeat = new Runnable() {
        @Override
        public void run() {
            heartbeatScheduled = false;
            int level = level(KeepAliveService.this);
            if (level == LEVEL_OFF) {
                stopSelf();
                return;
            }
            applyWakeLock(level);
            Runnable cb = heartbeatCallback;
            if (cb != null) {
                try { cb.run(); } catch (Throwable e) {
                    CrashGuard.record(KeepAliveService.this, "keepalive-heartbeat", e);
                }
            }
            scheduleHeartbeat(level);
        }
    };

    static int level(Context ctx) {
        // Type-safe: wrong-typed stored value must not crash startup.
        Object raw = null;
        try {
            raw = ctx.getSharedPreferences(PREFS, MODE_PRIVATE)
                    .getAll().get(KEY_LEVEL);
        } catch (Throwable ignored) { }
        int v = raw instanceof Number
                ? ((Number) raw).intValue() : LEVEL_STANDARD;
        return v < LEVEL_OFF ? LEVEL_OFF
                : v > LEVEL_STRONG ? LEVEL_STRONG : v;
    }

    static boolean bootEnabled(Context ctx) {
        try {
            Object raw = ctx.getSharedPreferences(PREFS, MODE_PRIVATE)
                    .getAll().get(KEY_BOOT);
            return raw instanceof Boolean && (Boolean) raw;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * Start/update the service if level > 0, stop it if level == 0.
     * Returns true when a start was accepted by the system.
     * Callers must be foreground (or the boot receiver) on Android 12+.
     */
    static boolean apply(Context ctx, int liveCount) {
        if (level(ctx) == LEVEL_OFF) {
            stop(ctx);
            return false;
        }
        Intent intent = new Intent(ctx, KeepAliveService.class);
        intent.putExtra(EXTRA_LIVE_COUNT, liveCount);
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
            lastStartError = "";
            return true;
        } catch (Throwable e) {
            // ForegroundServiceStartNotAllowedException (API 31+) and
            // friends: background start refused. Degrade, don't crash;
            // settings UI shows this state and the next foreground
            // visit retries.
            lastStartError = e.getClass().getSimpleName();
            return false;
        }
    }

    static void stop(Context ctx) {
        try {
            ctx.stopService(new Intent(ctx, KeepAliveService.class));
        } catch (Exception ignored) { }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        int level = level(this);
        boolean stopRequested = intent != null
                && ACTION_STOP_USER.equals(intent.getAction());
        if (intent != null && intent.hasExtra(EXTRA_LIVE_COUNT)) {
            liveCount = Math.max(0, intent.getIntExtra(EXTRA_LIVE_COUNT, 0));
        }
        // Enter foreground FIRST, unconditionally: when started via
        // startForegroundService the system crashes the process
        // (ForegroundServiceDidNotStartInTimeException) if
        // startForeground is not called promptly — including on the
        // level-off / stop paths, which previously stopSelf()'d
        // without ever entering foreground.
        try {
            Notification n = buildNotification(
                    level == LEVEL_OFF ? LEVEL_STANDARD : level);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, n,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
            running = true;
            lastStartError = "";
        } catch (Throwable e) {
            running = false;
            lastStartError = e.getClass().getSimpleName();
            CrashGuard.record(this, "keepalive-fgs", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (stopRequested) {
            // Notification "停止保活": respect it durably, not just once.
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putInt(KEY_LEVEL, LEVEL_OFF).apply();
            running = false;
            handler.removeCallbacks(heartbeat);
            heartbeatScheduled = false;
            releaseWakeLock();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (level == LEVEL_OFF) {
            running = false;
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        applyWakeLock(level);
        // Level may have changed （标准->强）: reschedule so the new
        // heartbeat cadence applies now, not after the old delay.
        handler.removeCallbacks(heartbeat);
        heartbeatScheduled = false;
        scheduleHeartbeat(level);
        // If the system kills us under memory pressure, come back when
        // it can; MainActivity session restore recreates the WebViews
        // next time the user opens the app.
        return START_STICKY;
    }

    /**
     * Android 15 FGS timeout callback (no @Override: compile SDK is 34,
     * the method only exists on API 35+; signature match still overrides
     * at runtime). specialUse has no timeout today, but stop cleanly if
     * the platform ever imposes one instead of being force-stopped.
     */
    public void onTimeout(int startId, int fgsType) {
        running = false;
        handler.removeCallbacks(heartbeat);
        heartbeatScheduled = false;
        releaseWakeLock();
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(heartbeat);
        heartbeatScheduled = false;
        releaseWakeLock();
        super.onDestroy();
    }

    private void scheduleHeartbeat(int level) {
        if (heartbeatScheduled) return;
        heartbeatScheduled = true;
        long delay = level == LEVEL_STRONG
                ? 4L * 60 * 1000 : 15L * 60 * 1000;
        handler.postDelayed(heartbeat, delay);
    }

    private void applyWakeLock(int level) {
        if (level != LEVEL_STRONG) {
            releaseWakeLock();
            return;
        }
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager)
                        getSystemService(Context.POWER_SERVICE);
                if (pm == null) return;
                wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "AIPro:keepalive");
                wakeLock.setReferenceCounted(false);
            }
            // Bounded acquire, re-asserted by heartbeat: a leaked lock
            // can never drain the battery forever.
            wakeLock.acquire(6L * 60 * 60 * 1000);
        } catch (Exception ignored) { }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) { }
    }

    private Notification buildNotification(int level) {
        NotificationManager nm = (NotificationManager)
                getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "后台保活",
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription(
                    "保活已打开账号以便检测新回复，可在「我 → 后台保活等级」关闭");
            channel.setShowBadge(false);
            nm.createNotificationChannel(channel);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT
                        | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, KeepAliveService.class);
        stop.setAction(ACTION_STOP_USER);
        PendingIntent stopPi = PendingIntent.getService(this, 2, stop,
                PendingIntent.FLAG_UPDATE_CURRENT
                        | PendingIntent.FLAG_IMMUTABLE);
        String text = liveCount > 0
                ? "正在后台保活 " + liveCount + " 个已打开账号，新回复会提醒"
                        + (level == LEVEL_STRONG ? "（强）" : "")
                : "点按打开 AI Pro，恢复上次打开的账号";
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        return b.setSmallIcon(android.R.drawable.stat_notify_sync)
                .setContentTitle("AI Pro 后台保活中")
                .setContentText(text)
                .setContentIntent(openPi)
                .addAction(new Notification.Action.Builder(
                        null, "停止保活", stopPi).build())
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .build();
    }
}
