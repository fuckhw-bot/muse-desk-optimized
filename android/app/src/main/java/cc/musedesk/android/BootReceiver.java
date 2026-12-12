package cc.musedesk.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Optional 开机自动保活 (off by default): after boot, start the keepalive
 * foreground service so its low-importance notification is present and
 * one tap reopens AI Pro, which restores the previously-open accounts
 * (MainActivity.restoreLiveSession). Android does not allow launching
 * the activity itself from boot, and WebViews cannot exist without it,
 * so the notification is the honest restore path.
 *
 * BOOT_COMPLETED is one of the broadcasts exempt from the Android 12+
 * background FGS-start restrictions; KeepAliveService.apply still
 * catches and degrades if an OEM build refuses.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !"android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            return;
        }
        try {
            if (KeepAliveService.level(context)
                    == KeepAliveService.LEVEL_OFF) {
                return;
            }
            if (!KeepAliveService.bootEnabled(context)) return;
            KeepAliveService.apply(context, 0);
        } catch (Throwable t) {
            CrashGuard.record(context, "boot-receiver", t);
        }
    }
}
