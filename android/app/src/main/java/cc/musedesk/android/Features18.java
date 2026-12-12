package cc.musedesk.android;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

/**
 * Pure logic for the retained feature set. No Android dependencies so it can be
 * unit-tested on the JVM (android/test/.../PureLogicTest.java).
 */
final class Features18 {
    private Features18() { }

    // ------------------------------------------------------------ tags
    /** Parse "工作, 重要，工作" into deduped trimmed tags (comma variants). */
    static List<String> parseTags(String raw) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        if (raw != null) {
            for (String part : raw.split("[,，、;；\\s]+")) {
                String t = part.trim();
                if (!t.isEmpty() && t.length() <= 24) out.add(t);
                if (out.size() >= 8) break;
            }
        }
        return new ArrayList<>(out);
    }

    static String joinTags(List<String> tags) {
        if (tags == null) return "";
        List<String> clean = new ArrayList<>();
        for (String t : tags) {
            if (t != null && !t.trim().isEmpty()) clean.add(t.trim());
        }
        return String.join(",", clean);
    }

    static boolean hasTag(String rawTags, String tag) {
        if (tag == null || tag.isEmpty()) return true;
        return parseTags(rawTags).contains(tag);
    }

    // ------------------------------------------------------- templates
    /** Variable names inside {{...}} placeholders, in first-seen order. */
    static List<String> templateVars(String body) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        if (body != null) {
            java.util.regex.Matcher m =
                    java.util.regex.Pattern.compile("\\{\\{\\s*([^{}]+?)\\s*}}").matcher(body);
            while (m.find()) {
                String v = m.group(1).trim();
                if (!v.isEmpty()) out.add(v);
            }
        }
        return new ArrayList<>(out);
    }

    /** Replace {{var}} with values; unknown vars are left untouched. */
    static String fillTemplate(String body, java.util.Map<String, String> values) {
        if (body == null) return "";
        String out = body;
        for (String var : templateVars(body)) {
            String v = values == null ? null : values.get(var);
            if (v != null) {
                out = out.replaceAll("\\{\\{\\s*" + java.util.regex.Pattern.quote(var)
                        + "\\s*}}", java.util.regex.Matcher.quoteReplacement(v));
            }
        }
        return out;
    }

    // --------------------------------------------------------- sorting
    // sortMode: 0 recent, 1 name, 2 platform then name, 3 most opened.
    // Pinned always first regardless of mode.
    static int compareAccounts(int sortMode,
                               boolean pinA, long lastA, String nameA, String platA, int openA,
                               boolean pinB, long lastB, String nameB, String platB, int openB) {
        if (pinA != pinB) return pinA ? -1 : 1;
        nameA = nameA == null ? "" : nameA;
        nameB = nameB == null ? "" : nameB;
        platA = platA == null ? "" : platA;
        platB = platB == null ? "" : platB;
        int c;
        switch (sortMode) {
            case 1:
                c = nameA.compareToIgnoreCase(nameB);
                break;
            case 2:
                c = platA.compareToIgnoreCase(platB);
                if (c == 0) c = nameA.compareToIgnoreCase(nameB);
                break;
            case 3:
                c = Integer.compare(openB, openA);
                if (c == 0) c = Long.compare(lastB, lastA);
                break;
            default:
                c = Long.compare(lastB, lastA);
                break;
        }
        if (c == 0) c = nameA.compareToIgnoreCase(nameB);
        return c;
    }

    // -------------------------------------------------------- reminders
    /** Next occurrence of hour:minute strictly after {@code nowMs}. */
    static long nextAtTime(long nowMs, int hour, int minute) {
        hour = Math.max(0, Math.min(23, hour));
        minute = Math.max(0, Math.min(59, minute));
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(nowMs);
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, minute);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (c.getTimeInMillis() <= nowMs) c.add(Calendar.DAY_OF_MONTH, 1);
        return c.getTimeInMillis();
    }

    // ------------------------------------------------------------- zoom
    static final int[] ZOOM_STEPS = {75, 90, 100, 110, 125, 150, 200};

    static int zoomStep(int current, int dir) {
        // Out-of-range stored zoom (corrupt/synced prefs) must step
        // toward the range, never jump past 100% or move backwards.
        if (current < ZOOM_STEPS[0]) return ZOOM_STEPS[0];
        if (current > ZOOM_STEPS[ZOOM_STEPS.length - 1]) {
            return ZOOM_STEPS[ZOOM_STEPS.length - 1];
        }
        int idx = 0;
        for (int i = 0; i < ZOOM_STEPS.length; i++) {
            if (ZOOM_STEPS[i] <= current) idx = i;
        }
        // Between steps: up goes to the next step, down to the step
        // at-or-below only when exactly on it (95% -> 90%, not 75%).
        if (dir > 0) idx = Math.min(ZOOM_STEPS.length - 1, idx + 1);
        else if (ZOOM_STEPS[idx] == current) idx = Math.max(0, idx - 1);
        return ZOOM_STEPS[idx];
    }

    // -------------------------------------------------------- deep link
    /** aipro://account/<id> -> id, anything else -> null. */
    static String deepLinkAccountId(String uri) {
        if (uri == null) return null;
        String prefix = "aipro://account/";
        if (!uri.toLowerCase(Locale.ROOT).startsWith(prefix)) return null;
        String id = uri.substring(prefix.length());
        int cut = id.length();
        for (char sep : new char[]{'/', '?', '#'}) {
            int i = id.indexOf(sep);
            if (i >= 0 && i < cut) cut = i;
        }
        id = id.substring(0, cut).trim();
        return id.isEmpty() ? null : id;
    }

    /** aipro://tab/<0-3> -> tab index, anything else -> -1. */
    static int deepLinkTab(String uri) {
        if (uri == null
                || !uri.toLowerCase(Locale.ROOT).startsWith("aipro://tab/")) return -1;
        try {
            String rest = uri.substring("aipro://tab/".length()).trim();
            int cut = rest.length();
            for (char sep : new char[]{'/', '?', '#'}) {
                int i = rest.indexOf(sep);
                if (i >= 0 && i < cut) cut = i;
            }
            int t = Integer.parseInt(rest.substring(0, cut).trim());
            return (t >= 0 && t <= 3) ? t : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    // ----------------------------------------------------------- search
    /** 0 = no match; higher = better (exact > prefix > contains). */
    static int searchScore(String query, String... fields) {
        if (query == null || query.trim().isEmpty()) return 1;
        String q = query.trim().toLowerCase(Locale.ROOT);
        int best = 0;
        for (String f : fields) {
            if (f == null) continue;
            String v = f.toLowerCase(Locale.ROOT);
            if (v.equals(q)) best = Math.max(best, 100);
            else if (v.startsWith(q)) best = Math.max(best, 60);
            else if (v.contains(q)) best = Math.max(best, 30);
        }
        return best;
    }

    // ------------------------------------------------------------- misc
    static String truncate(String s, int max) {
        if (s == null) return "";
        if (max <= 0) return "";
        String t = s.replaceAll("\\s+", " ").trim();
        if (t.length() <= max) return t;
        int end = max;
        // Never split a surrogate pair (emoji names/labels).
        if (end > 0 && Character.isHighSurrogate(t.charAt(end - 1))) end--;
        return t.substring(0, end) + "…";
    }

    /** Whole days between two timestamps (for backup-reminder age). */
    static long daysBetween(long fromMs, long toMs) {
        if (fromMs <= 0 || toMs <= fromMs) return 0;
        return (toMs - fromMs) / 86_400_000L;
    }

    static int percentOf(long part, long total) {
        if (total <= 0 || part <= 0) return 0;
        return (int) Math.max(0, Math.min(100,
                Math.round(part * 100.0 / total)));
    }
}
