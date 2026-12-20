package cc.musedesk.android;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Download / image-file pure logic (upstream v0.9.5 lessons,
 * clean-room): blob/data downloads saved through a JS bridge,
 * gallery routing for images, HEIC detection, stepped avatar
 * downscale. No Android imports so PureLogicTest covers it.
 */
final class DownloadFiles {
    private DownloadFiles() { }

    /** Hard cap for one blob/data download (upstream used 256MB;
     *  64MB keeps a hostile page from filling the phone). */
    static final long MAX_BLOB_BYTES = 64L * 1024 * 1024;
    static final int MAX_FILENAME_CHARS = 120;

    static String cleanMime(String mime) {
        String m = mime == null ? "" : mime.trim().toLowerCase(Locale.ROOT);
        int semi = m.indexOf(';');
        return semi >= 0 ? m.substring(0, semi).trim() : m;
    }

    /** Images that belong in the gallery (not svg/icons). */
    static boolean isGalleryImageMime(String mime) {
        String m = cleanMime(mime);
        return m.startsWith("image/")
                && !m.equals("image/svg+xml")
                && !m.equals("image/x-icon")
                && !m.equals("image/vnd.microsoft.icon");
    }

    static boolean isHeic(String name, String mime) {
        String m = cleanMime(mime);
        if (m.equals("image/heic") || m.equals("image/heif")
                || m.equals("image/heic-sequence")
                || m.equals("image/heif-sequence")) return true;
        String n = name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
        return n.endsWith(".heic") || n.endsWith(".heif");
    }

    static String extensionForMime(String mime) {
        switch (cleanMime(mime)) {
            case "image/png": return "png";
            case "image/jpeg": return "jpg";
            case "image/webp": return "webp";
            case "image/gif": return "gif";
            case "image/heic": return "heic";
            case "image/heif": return "heif";
            case "application/pdf": return "pdf";
            case "text/plain": return "txt";
            case "application/json": return "json";
            case "application/zip": return "zip";
            default: return "bin";
        }
    }

    /**
     * Safe display filename: strip directories/control chars and
     * path separators, cap length keeping the extension, fall back
     * to download.<ext> from the MIME type.
     */
    static String sanitizeFilename(String hint, String mime) {
        String name = hint == null ? "" : hint.trim();
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) name = name.substring(slash + 1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c < 0x20 || c == 0x7f || "/\\:*?\"<>|".indexOf(c) >= 0) {
                sb.append('_');
            } else {
                sb.append(c);
            }
        }
        name = sb.toString().trim();
        while (name.startsWith(".")) name = name.substring(1);
        if (name.isEmpty() || name.equals(".") || name.equals("..")) {
            return "download." + extensionForMime(mime);
        }
        if (!name.contains(".")) {
            name = name + "." + extensionForMime(mime);
        }
        if (name.length() > MAX_FILENAME_CHARS) {
            int dot = name.lastIndexOf('.');
            String ext = dot > 0 ? name.substring(dot) : "";
            if (ext.length() > 16) ext = "";
            name = name.substring(0, MAX_FILENAME_CHARS - ext.length())
                    + ext;
        }
        return name;
    }

    /** Stepped halving sizes from side down to target (inclusive). */
    static List<Integer> steppedSizes(int side, int target) {
        List<Integer> out = new ArrayList<>();
        if (target <= 0) target = 1;
        if (side <= target) {
            out.add(target);
            return out;
        }
        int cur = side;
        while (cur > target * 2) {
            cur = Math.max(target, cur / 2);
            out.add(cur);
        }
        out.add(target);
        return out;
    }
}
