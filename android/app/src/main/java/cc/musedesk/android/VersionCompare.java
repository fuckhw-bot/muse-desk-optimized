package cc.musedesk.android;

/** Pure version comparison for in-app update checks (unit-tested). */
final class VersionCompare {
    private VersionCompare() { }

    static String normalize(String v) {
        if (v == null) return "";
        return v.trim().replaceFirst("^[vV]", "").split("[-+]")[0];
    }

    static int compare(String a, String b) {
        String[] pa = normalize(a).split("\\.");
        String[] pb = normalize(b).split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? parseInt(pa[i]) : 0;
            int vb = i < pb.length ? parseInt(pb[i]) : 0;
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private static int parseInt(String s) {
        String digits = s == null ? "" : s.replaceAll("[^0-9]", "");
        if (digits.isEmpty()) return 0;
        // Cap absurd components instead of overflowing to 0, which
        // would make a huge remote version look older than current.
        if (digits.length() > 9) return Integer.MAX_VALUE;
        try {
            return Integer.parseInt(digits);
        } catch (Exception e) {
            return Integer.MAX_VALUE;
        }
    }
}
