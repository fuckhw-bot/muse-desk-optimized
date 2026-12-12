package cc.musedesk.android;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** WeChat-style relative time label (unit-tested). */
final class TimeFormat {
    private TimeFormat() { }

    static String label(long ts, long now) {
        if (ts <= 0) return "";
        Calendar then = Calendar.getInstance();
        then.setTimeInMillis(ts);
        Calendar startNow = Calendar.getInstance();
        startNow.setTimeInMillis(now);
        startNow.set(Calendar.HOUR_OF_DAY, 0);
        startNow.set(Calendar.MINUTE, 0);
        startNow.set(Calendar.SECOND, 0);
        startNow.set(Calendar.MILLISECOND, 0);
        Calendar startThen = (Calendar) then.clone();
        startThen.set(Calendar.HOUR_OF_DAY, 0);
        startThen.set(Calendar.MINUTE, 0);
        startThen.set(Calendar.SECOND, 0);
        startThen.set(Calendar.MILLISECOND, 0);
        long dayMs = 24L * 60 * 60 * 1000;
        // Round, not truncate: DST days are 23/25h, so truncation
        // labelled yesterday as today (spring) / 前天 as 昨天 (autumn).
        long diffDays = Math.round(
                (startNow.getTimeInMillis() - startThen.getTimeInMillis())
                        / (double) dayMs);
        if (diffDays <= 0) return new SimpleDateFormat("HH:mm", Locale.CHINA).format(new Date(ts));
        if (diffDays == 1) return "昨天";
        if (diffDays == 2) return "前天";
        if (diffDays < 7) {
            String[] week = {"周日", "周一", "周二", "周三", "周四", "周五", "周六"};
            return week[then.get(Calendar.DAY_OF_WEEK) - 1];
        }
        if (then.get(Calendar.YEAR) == startNow.get(Calendar.YEAR)) {
            return (then.get(Calendar.MONTH) + 1) + "月" + then.get(Calendar.DAY_OF_MONTH) + "日";
        }
        return then.get(Calendar.YEAR) + "年" + (then.get(Calendar.MONTH) + 1)
                + "月" + then.get(Calendar.DAY_OF_MONTH) + "日";
    }
}
