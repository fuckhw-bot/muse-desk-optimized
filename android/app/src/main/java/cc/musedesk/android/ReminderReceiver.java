package cc.musedesk.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/** Fires the per-account reminder notification (AlarmManager, inexact). */
public class ReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL_ID = "aipro_reminders";

    @Override
    public void onReceive(Context context, Intent intent) {
        try { onReceiveInternal(context, intent); }
        catch (Throwable t) {
            if (context != null) CrashGuard.record(context, "reminder", t);
        }
    }

    private void onReceiveInternal(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String accountId = intent.getStringExtra("accountId");
        String accountName = intent.getStringExtra("accountName");
        NotificationManager nm = (NotificationManager)
                context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "账号提醒", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("AI Pro 每账号定时提醒");
        nm.createNotificationChannel(channel);

        Intent open = new Intent(Intent.ACTION_VIEW,
                Uri.parse("aipro://account/"
                        + Uri.encode(accountId == null ? "" : accountId)));
        open.setPackage(context.getPackageName());
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(context,
                accountId == null ? 0 : accountId.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification n = new Notification.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("AI Pro 提醒")
                .setContentText("该去看看「" + (accountName == null ? "账号" : accountName) + "」了")
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        try {
            int nid = accountId == null ? 1 : accountId.hashCode();
            nm.notify(nid == 0 ? 1 : nid, n);
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS not granted (Android 13+).
        }
    }
}
