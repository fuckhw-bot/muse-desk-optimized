package cc.musedesk.android;

import java.util.Calendar;

public class PureLogicTest {
    static int failures = 0;
    static void check(String name, Object actual, Object expected) {
        if (!String.valueOf(actual).equals(String.valueOf(expected))) {
            failures++;
            System.out.println("FAIL " + name + ": got " + actual + " want " + expected);
        } else {
            System.out.println("ok " + name);
        }
    }
    public static void main(String[] args) {
        check("ver newer", Integer.signum(VersionCompare.compare("1.6.4", "1.6.3")), 1);
        check("ver older", Integer.signum(VersionCompare.compare("1.6.3", "1.6.4")), -1);
        check("ver equal v-prefix", VersionCompare.compare("v1.6.4", "1.6.4"), 0);
        check("ver prerelease", VersionCompare.compare("1.6.4-beta", "1.6.4"), 0);
        check("ver length", Integer.signum(VersionCompare.compare("1.7", "1.6.9")), 1);
        check("ver junk", VersionCompare.compare("", "0.0.0"), 0);
        Calendar now = Calendar.getInstance();
        now.set(2026, Calendar.DECEMBER, 12, 15, 30, 0);
        long nowMs = now.getTimeInMillis();
        Calendar t = (Calendar) now.clone(); t.set(Calendar.HOUR_OF_DAY, 9); t.set(Calendar.MINUTE, 5);
        check("time today", TimeFormat.label(t.getTimeInMillis(), nowMs), "09:05");
        t.add(Calendar.DAY_OF_MONTH, -1);
        check("time yesterday", TimeFormat.label(t.getTimeInMillis(), nowMs), "昨天");
        t.add(Calendar.DAY_OF_MONTH, -2); // 2026-12-09 Wednesday
        check("time weekday", TimeFormat.label(t.getTimeInMillis(), nowMs), "周三");
        t.set(2026, Calendar.OCTOBER, 28);
        check("time date", TimeFormat.label(t.getTimeInMillis(), nowMs), "10月28日");
        t.set(2025, Calendar.OCTOBER, 28);
        check("time year", TimeFormat.label(t.getTimeInMillis(), nowMs), "2025年10月28日");
        check("time zero", TimeFormat.label(0, nowMs), "");
        if (failures > 0) { System.out.println(failures + " FAILURES"); System.exit(1); }
        System.out.println("ALL PASS");
    }
}
