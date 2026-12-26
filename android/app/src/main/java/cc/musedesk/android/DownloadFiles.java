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
    /** UTF-8 byte cap too: 120 CJK chars would be 360 bytes,
     *  over many filesystems' 255-byte component limit. */
    static final int MAX_FILENAME_BYTES = 200;

    static String cleanMime(String mime) {
        String m = mime == null ? "" : mime.trim().toLowerCase(Locale.ROOT);
        int semi = m.indexOf(';');
        return semi >= 0 ? m.substring(0, semi).trim() : m;
    }

    /** Where a blob download belongs (upstream v0.9.8 video
     *  gallery lesson, extended to audio): images to Pictures,
     *  video to Movies, audio to Music, everything else Downloads.
     *  Values match MainActivity routing. */
    static final int GALLERY_NONE = 0;
    static final int GALLERY_IMAGE = 1;
    static final int GALLERY_VIDEO = 2;
    static final int GALLERY_AUDIO = 3;

    static int galleryKind(String mime) {
        String m = cleanMime(mime);
        if (isGalleryImageMime(m)) return GALLERY_IMAGE;
        if (m.startsWith("video/")) return GALLERY_VIDEO;
        if (m.startsWith("audio/")) return GALLERY_AUDIO;
        return GALLERY_NONE;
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
            case "image/jpeg":
            case "image/jpg": return "jpg";
            case "image/webp": return "webp";
            case "image/gif": return "gif";
            case "image/heic": return "heic";
            case "image/heif": return "heif";
            case "image/bmp": return "bmp";
            case "video/mp4": return "mp4";
            case "video/quicktime": return "mov";
            case "video/webm": return "webm";
            case "video/x-matroska": return "mkv";
            case "audio/mpeg": return "mp3";
            case "audio/wav":
            case "audio/x-wav": return "wav";
            case "audio/ogg": return "ogg";
            case "audio/mp4":
            case "audio/x-m4a": return "m4a";
            case "audio/flac": return "flac";
            case "application/pdf": return "pdf";
            case "text/plain": return "txt";
            case "application/json": return "json";
            case "application/zip": return "zip";
            default: return "bin";
        }
    }

    /**
     * Canonical MIME for a download: a declared type wins
     * (image/jpg folded to image/jpeg), but an absent or generic
     * octet-stream declaration is re-derived from the filename
     * extension — blob types and signed-URL responses often carry
     * octet-stream for what is plainly a PNG, which would route
     * the image out of the gallery and confuse other apps.
     */
    /** Magic-number MIME sniff (叠号 v0.9.13 media_cache.rs):
     *  CDNs serve generated media as octet-stream / no type.
     *  Returns null when unrecognized. */
    static String sniffMime(byte[] b) {
        if (b == null || b.length < 4) return null;
        if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N'
                && b[3] == 'G') return "image/png";
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8
                && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        String head4 = new String(b, 0, 4, java.nio.charset.StandardCharsets.US_ASCII);
        if ("GIF8".equals(head4)) return "image/gif";
        if ("%PDF".equals(head4)) return "application/pdf";
        if (head4.startsWith("ID3")
                || ((b[0] & 0xFF) == 0xFF
                        && ((b[1] & 0xFF) == 0xFB
                                || (b[1] & 0xFF) == 0xF3
                                || (b[1] & 0xFF) == 0xF2))) {
            return "audio/mpeg";
        }
        if (b.length >= 12 && "RIFF".equals(head4)) {
            String form = new String(b, 8, 4,
                    java.nio.charset.StandardCharsets.US_ASCII);
            if ("WEBP".equals(form)) return "image/webp";
            if ("WAVE".equals(form)) return "audio/wav";
        }
        if (b.length >= 12 && "ftyp".equals(new String(b, 4, 4,
                java.nio.charset.StandardCharsets.US_ASCII))) {
            String brand = new String(b, 8, 4,
                    java.nio.charset.StandardCharsets.US_ASCII)
                    .toLowerCase(Locale.ROOT);
            if (brand.startsWith("heic") || brand.startsWith("heix")
                    || brand.startsWith("hevc")
                    || brand.startsWith("mif1")
                    || brand.startsWith("msf1")) {
                return "image/heic";
            }
            if (brand.startsWith("avif") || brand.startsWith("avis")) {
                return "image/avif";
            }
            if (brand.startsWith("m4a") || brand.startsWith("m4b")) {
                return "audio/mp4";
            }
            return "video/mp4";
        }
        if ((b[0] & 0xFF) == 0x1A && (b[1] & 0xFF) == 0x45
                && (b[2] & 0xFF) == 0xDF && (b[3] & 0xFF) == 0xA3) {
            return "video/webm";
        }
        return null;
    }

    /**
     * Attachment kind from bytes alone （叠号 v0.9.15 doc_extract
     * sniff_mime_from_bytes, rewritten + pptx which upstream
     * missed): a renamed or octet-stream document still routes
     * correctly, and a fake ".pdf" that is really Markdown
     * extracts as text instead of failing PDF parsing.
     * Declaration is only a fallback. Desktop parity:
     * mediaSniff.ts sniffAttachmentKind.
     * Returns docx/xlsx/pptx/ods/pdf/image/audio/video/zip/
     * text/svg/unknown.
     */
    static String sniffAttachmentKind(byte[] b) {
        if (b == null || b.length == 0) return "unknown";
        String media = sniffMime(b);
        if ("application/pdf".equals(media)) return "pdf";
        if (media != null && media.startsWith("image/")) return "image";
        if (media != null && media.startsWith("audio/")) return "audio";
        if (media != null && media.startsWith("video/")) return "video";
        if (b.length >= 4 && b[0] == 0x50 && b[1] == 0x4B
                && b[2] == 0x03 && b[3] == 0x04) {
            // ZIP container: OOXML/ODF member names (and the ODF
            // mimetype content) sit in local headers.
            String head = new String(b, 0,
                    Math.min(b.length, 262144),
                    java.nio.charset.StandardCharsets.US_ASCII);
            if (head.contains("word/document.xml")) return "docx";
            if (head.contains("xl/workbook.xml")) return "xlsx";
            if (head.contains("ppt/presentation.xml")) return "pptx";
            if (head.contains("application/vnd.oasis.opendocument")
                    || (head.contains("mimetype")
                            && head.contains("content.xml"))) {
                return "ods";
            }
            return "zip";
        }
        // UTF-16 text with BOM.
        if (b.length >= 2 && (((b[0] & 0xFF) == 0xFF
                        && (b[1] & 0xFF) == 0xFE)
                || ((b[0] & 0xFF) == 0xFE
                        && (b[1] & 0xFF) == 0xFF))) {
            return "text";
        }
        int sample = Math.min(b.length, 4096);
        int control = 0;
        for (int i = 0; i < sample; i++) {
            int v = b[i] & 0xFF;
            if (v == 0) return "unknown";
            if (v < 0x09 || (v > 0x0D && v < 0x20)) control++;
        }
        if ((double) control / sample > 0.05) return "unknown";
        String headText = new String(b, 0, sample,
                java.nio.charset.StandardCharsets.UTF_8)
                .trim().toLowerCase(Locale.ROOT);
        if (headText.startsWith("\uFEFF")) {
            headText = headText.substring(1).trim();
        }
        if (headText.startsWith("<svg")
                || (headText.startsWith("<?xml")
                        && headText.contains("<svg"))) {
            return "svg";
        }
        return "text";
    }

    static String normalizeMime(String filename, String mime) {
        String m = cleanMime(mime);
        if (m.equals("image/jpg")) return "image/jpeg";
        if (!m.isEmpty() && !m.equals("application/octet-stream")) {
            return m;
        }
        String name = filename == null ? "" : filename.trim();
        int dot = name.lastIndexOf('.');
        if (dot >= 0 && dot < name.length() - 1) {
            switch (name.substring(dot + 1)
                    .toLowerCase(Locale.ROOT)) {
                case "png": return "image/png";
                case "jpg":
                case "jpeg": return "image/jpeg";
                case "webp": return "image/webp";
                case "gif": return "image/gif";
                case "heic": return "image/heic";
                case "heif": return "image/heif";
                case "bmp": return "image/bmp";
                case "mp4":
                case "m4v": return "video/mp4";
                case "mov": return "video/quicktime";
                case "webm": return "video/webm";
                case "mkv": return "video/x-matroska";
                case "3gp": return "video/3gpp";
                case "avi": return "video/x-msvideo";
                case "mp3": return "audio/mpeg";
                case "wav": return "audio/wav";
                case "ogg":
                case "opus": return "audio/ogg";
                case "m4a": return "audio/mp4";
                case "flac": return "audio/flac";
                case "aac": return "audio/aac";
                case "pdf": return "application/pdf";
                case "zip": return "application/zip";
                case "txt": return "text/plain";
                case "json": return "application/json";
                default: break;
            }
        }
        return "application/octet-stream";
    }

    /**
     * Filename hinted by a signed URL's query, or null. Only the
     * filename / download_name parameters and an embedded
     * (response-)content-disposition value are trusted — the path
     * of a signed URL is usually an opaque id. Percent-decoding
     * happens exactly once; a stray '%' is kept verbatim.
     */
    static String filenameFromUrlQuery(String url) {
        if (url == null) return null;
        int q = url.indexOf('?');
        if (q < 0 || q == url.length() - 1) return null;
        String query = url.substring(q + 1);
        int hash = query.indexOf('#');
        if (hash >= 0) query = query.substring(0, hash);
        String direct = null;
        String alternate = null;
        String disposition = null;
        for (String pair : query.split("&", -1)) {
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            String key = percentDecodeOnce(pair.substring(0, eq))
                    .trim().toLowerCase(Locale.ROOT);
            String value = percentDecodeOnce(pair.substring(eq + 1));
            if (value.trim().isEmpty()) continue;
            switch (key) {
                case "filename":
                    if (direct == null) direct = value;
                    break;
                case "download_name":
                    if (alternate == null) alternate = value;
                    break;
                case "response-content-disposition":
                case "content-disposition":
                    if (disposition == null) {
                        disposition = filenameFromDisposition(value);
                    }
                    break;
                default:
                    break;
            }
        }
        if (direct != null) return direct;
        if (alternate != null) return alternate;
        return disposition;
    }

    /** filename*= (RFC 5987) preferred over filename= in a
     *  disposition value that is already percent-decoded once. */
    private static String filenameFromDisposition(String value) {
        String lower = value.toLowerCase(Locale.ROOT);
        int star = dispositionParamAt(lower, "filename*=");
        if (star >= 0) {
            String raw = dispositionValue(value, star + 10);
            // charset'lang'actual-name
            int firstQuote = raw.indexOf('\'');
            if (firstQuote >= 0) {
                int secondQuote = raw.indexOf('\'', firstQuote + 1);
                if (secondQuote >= 0) {
                    raw = raw.substring(secondQuote + 1);
                }
            }
            return raw.trim().isEmpty() ? null : raw.trim();
        }
        int plain = dispositionParamAt(lower, "filename=");
        if (plain >= 0) {
            String raw = dispositionValue(value, plain + 9).trim();
            return raw.isEmpty() ? null : raw;
        }
        return null;
    }

    /** Index of a disposition parameter at a parameter boundary
     *  (start, ';' or whitespace), so xfilename= never matches. */
    private static int dispositionParamAt(String lower, String param) {
        int from = 0;
        while (true) {
            int at = lower.indexOf(param, from);
            if (at < 0) return -1;
            if (at == 0 || lower.charAt(at - 1) == ';'
                    || Character.isWhitespace(lower.charAt(at - 1))) {
                return at;
            }
            from = at + 1;
        }
    }

    private static String dispositionValue(String value, int start) {
        if (start >= value.length()) return "";
        if (value.charAt(start) == '"') {
            int close = value.indexOf('"', start + 1);
            return close >= 0 ? value.substring(start + 1, close)
                    : value.substring(start + 1);
        }
        int semi = value.indexOf(';', start);
        return semi >= 0 ? value.substring(start, semi)
                : value.substring(start);
    }

    /** One round of %XX decoding as UTF-8; malformed '%' kept. */
    private static String percentDecodeOnce(String s) {
        java.io.ByteArrayOutputStream bytes =
                new java.io.ByteArrayOutputStream(s.length());
        int i = 0;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == '%' && i + 2 < s.length()
                    && hexValue(s.charAt(i + 1)) >= 0
                    && hexValue(s.charAt(i + 2)) >= 0) {
                bytes.write(hexValue(s.charAt(i + 1)) * 16
                        + hexValue(s.charAt(i + 2)));
                i += 3;
            } else {
                int cp = s.codePointAt(i);
                byte[] encoded = new String(Character.toChars(cp))
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8);
                bytes.write(encoded, 0, encoded.length);
                i += Character.charCount(cp);
            }
        }
        return new String(bytes.toByteArray(),
                java.nio.charset.StandardCharsets.UTF_8);
    }

    private static int hexValue(char c) {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    }

    /**
     * Safe display filename: strip directories/control chars and
     * path separators, cap at 120 code points and 200 UTF-8 bytes
     * keeping a short extension, fall back to download.<ext> from
     * the MIME type. Truncation walks code points so a surrogate
     * pair (emoji) is never split; trailing dots/spaces on the
     * stem and Windows reserved device names are neutralized so
     * the name also survives a later copy to a Windows machine.
     */
    static String sanitizeFilename(String hint, String mime) {
        String name = hint == null ? "" : hint.trim();
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) name = name.substring(slash + 1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < name.length();) {
            int cp = name.codePointAt(i);
            i += Character.charCount(cp);
            if (cp < 0x20 || cp == 0x7f
                    || (cp >= 0xd800 && cp <= 0xdfff)
                    || "/\\:*?\"<>|".indexOf(cp) >= 0) {
                sb.append('_');
            } else {
                sb.appendCodePoint(cp);
            }
        }
        name = sb.toString().trim();
        while (name.startsWith(".")) name = name.substring(1).trim();
        if (name.isEmpty()) {
            return "download." + extensionForMime(mime);
        }
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        if (ext.length() < 2) { // no extension, or a bare trailing dot
            stem = trimTrailingDotsAndSpaces(name);
            ext = "";
        } else {
            stem = trimTrailingDotsAndSpaces(stem);
        }
        if (stem.isEmpty()) {
            return "download." + (ext.length() >= 2 && ext.length() <= 16
                    ? ext.substring(1) : extensionForMime(mime));
        }
        if (ext.isEmpty()) ext = "." + extensionForMime(mime);
        // A long "extension" is really part of the name: it is
        // truncated with the stem instead of being preserved.
        String keptExt = ext.length() <= 16 ? ext : "";
        String body = keptExt.isEmpty() ? stem + ext : stem;
        // Prefix before truncating so the '_' stays in budget.
        if (isWindowsReserved(body)) body = "_" + body;
        body = truncate(body,
                MAX_FILENAME_CHARS - keptExt.codePointCount(
                        0, keptExt.length()),
                MAX_FILENAME_BYTES - utf8Length(keptExt));
        body = trimTrailingDotsAndSpaces(body);
        if (body.isEmpty()) {
            return "download." + (keptExt.length() >= 2
                    ? keptExt.substring(1) : extensionForMime(mime));
        }
        return body + keptExt;
    }

    private static String trimTrailingDotsAndSpaces(String s) {
        int end = s.length();
        while (end > 0 && (s.charAt(end - 1) == '.'
                || s.charAt(end - 1) == ' ')) {
            end--;
        }
        return s.substring(0, end);
    }

    /** CON/PRN/AUX/NUL/COM1-9/LPT1-9 as the segment before the
     *  first dot (Windows reserves CON.txt and CON.tar.gz alike). */
    private static boolean isWindowsReserved(String body) {
        int dot = body.indexOf('.');
        String head = trimTrailingDotsAndSpaces(
                dot >= 0 ? body.substring(0, dot) : body)
                .toUpperCase(Locale.ROOT);
        switch (head) {
            case "CON": case "PRN": case "AUX": case "NUL":
                return true;
            default:
                return head.length() == 4
                        && (head.startsWith("COM")
                                || head.startsWith("LPT"))
                        && head.charAt(3) >= '1'
                        && head.charAt(3) <= '9';
        }
    }

    /** Longest prefix within both budgets, by code point. */
    private static String truncate(String s, int maxCodePoints,
                                   int maxBytes) {
        StringBuilder out = new StringBuilder();
        int points = 0;
        int bytes = 0;
        for (int i = 0; i < s.length();) {
            int cp = s.codePointAt(i);
            int width = cp < 0x80 ? 1 : cp < 0x800 ? 2
                    : cp < 0x10000 ? 3 : 4;
            if (points + 1 > maxCodePoints
                    || bytes + width > maxBytes) break;
            out.appendCodePoint(cp);
            points++;
            bytes += width;
            i += Character.charCount(cp);
        }
        return out.toString();
    }

    private static int utf8Length(String s) {
        int bytes = 0;
        for (int i = 0; i < s.length();) {
            int cp = s.codePointAt(i);
            bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2
                    : cp < 0x10000 ? 3 : 4;
            i += Character.charCount(cp);
        }
        return bytes;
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
