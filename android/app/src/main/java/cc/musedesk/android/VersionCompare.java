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
        try {
            return Integer.parseInt(s.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }
}
