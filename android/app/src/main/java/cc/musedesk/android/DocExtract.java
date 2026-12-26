package cc.musedesk.android;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.Inflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Local document -> text extraction for group chat attachments.
 *
 * Adapted from ldjx7/multi-agent-account-manager v0.9.0
 * src-tauri/src/doc_extract.rs (Apache License 2.0; see NOTICE):
 * same caps (36k chars/doc, 60k total, 50MB read), same
 * "[附件文档内容: name]" block shape and scanned-PDF notice.
 * Reimplemented dependency-free (java.util.zip + regex) and extended
 * with pptx/ods, GB18030 plain-text fallback and zip-bomb guards.
 * Pure java.* only so PureLogicTest can cover it on the JVM.
 * Desktop twin: desktop/src/lib/docExtract.ts — keep caps in sync.
 */
public final class DocExtract {
    public static final int MAX_BYTES = 50 * 1024 * 1024;
    public static final int MAX_CHARS_PER_DOC = 36_000;
    public static final int MAX_CHARS_TOTAL = 60_000;
    private static final int MAX_ENTRY_BYTES = 24 * 1024 * 1024;
    private static final int MAX_SHEETS = 20;
    private static final int MAX_SHEET_ROWS = 400;
    private static final int MAX_SHEET_COLS = 40;

    private DocExtract() { }

    public static final class Doc {
        public final String name;
        public final String text; // null = nothing readable
        public Doc(String name, String text) { this.name = name; this.text = text; }
    }

    public static String ext(String name) {
        if (name == null) return "";
        int i = name.lastIndexOf('.');
        return i < 0 ? "" : name.substring(i + 1).trim().toLowerCase(java.util.Locale.ROOT);
    }

    public static boolean isDocument(String name, String mime) {
        String m = mime == null ? "" : mime.trim().toLowerCase(java.util.Locale.ROOT);
        if (m.startsWith("text/") || m.equals("application/pdf")
                || m.equals("image/svg+xml")
                || m.equals("application/json") || m.equals("application/xml")
                || m.contains("wordprocessingml") || m.contains("spreadsheetml")
                || m.contains("presentationml") || m.contains("opendocument")) {
            return true;
        }
        switch (ext(name)) {
            case "pdf": case "docx": case "pptx": case "xlsx": case "ods":
            case "csv": case "tsv": case "txt": case "md": case "markdown":
            case "json": case "xml": case "yaml": case "yml": case "log":
            case "html": case "htm": case "svg":
                return true;
            default:
                return false;
        }
    }

    public static String clipWithNotice(String text, int maxChars) {
        String trimmed = text.trim();
        int count = trimmed.codePointCount(0, trimmed.length());
        if (count <= maxChars) return trimmed;
        int end = trimmed.offsetByCodePoints(0, maxChars);
        return trimmed.substring(0, end)
                + "\n...（内容过长已截断，共 " + count + " 字符）";
    }

    /** Extract text, or null when nothing readable / unsupported / oversize. */
    public static String extract(String name, String mime, byte[] bytes) {
        if (bytes == null || bytes.length == 0 || bytes.length > MAX_BYTES) return null;
        String e = ext(name);
        String m = mime == null ? "" : mime.trim().toLowerCase(java.util.Locale.ROOT);
        String raw;
        try {
            // Route by sniffed bytes first （叠号 v0.9.15
            // doc_extract): renamed/octet-stream docs extract,
            // fake PDFs that are really text extract as text,
            // real media/generic ZIPs are not forced through a
            // document parser. Declaration is the fallback.
            // Desktop parity: docExtract.ts extractDocumentText.
            String sniffed = DownloadFiles.sniffAttachmentKind(bytes);
            if (sniffed.equals("image") || sniffed.equals("audio")
                    || sniffed.equals("video")
                    || sniffed.equals("zip")) {
                return null;
            } else if (sniffed.equals("docx")) raw = extractDocx(bytes);
            else if (sniffed.equals("xlsx")) raw = extractXlsx(bytes);
            else if (sniffed.equals("pptx")) raw = extractPptx(bytes);
            else if (sniffed.equals("ods")) raw = extractOds(bytes);
            else if (sniffed.equals("pdf")) raw = extractPdf(bytes);
            else if (sniffed.equals("text") || sniffed.equals("svg")) {
                String plain = decodePlain(bytes);
                raw = (sniffed.equals("svg") || e.equals("html")
                        || e.equals("htm") || m.equals("text/html"))
                        ? htmlToText(plain) : plain;
            } else if (e.equals("docx") || m.contains("wordprocessingml")) raw = extractDocx(bytes);
            else if (e.equals("xlsx") || m.contains("spreadsheetml")) raw = extractXlsx(bytes);
            else if (e.equals("pptx") || m.contains("presentationml")) raw = extractPptx(bytes);
            else if (e.equals("ods") || m.contains("opendocument.spreadsheet")) raw = extractOds(bytes);
            else if (e.equals("pdf") || m.equals("application/pdf")) raw = extractPdf(bytes);
            else if (isDocument(name, mime)) {
                String plain = decodePlain(bytes);
                raw = (e.equals("html") || e.equals("htm") || m.equals("text/html"))
                        ? htmlToText(plain) : plain;
            } else {
                return null;
            }
        } catch (Exception ex) {
            return null;
        }
        if (raw == null || raw.trim().isEmpty()) return null;
        return clipWithNotice(raw, MAX_CHARS_PER_DOC);
    }

    /** One prompt block for all attachments, capped at MAX_CHARS_TOTAL. */
    public static String formatBlock(List<Doc> docs) {
        StringBuilder out = new StringBuilder();
        int remaining = MAX_CHARS_TOTAL;
        for (Doc doc : docs) {
            if (remaining <= 0) break;
            if (out.length() > 0) out.append("\n\n");
            if (doc.text != null && !doc.text.trim().isEmpty()) {
                String clipped = clipWithNotice(doc.text,
                        Math.min(remaining, MAX_CHARS_PER_DOC));
                remaining -= clipped.codePointCount(0, clipped.length());
                out.append("[附件文档内容: ").append(doc.name).append("]\n").append(clipped);
            } else if (ext(doc.name).equals("pdf")) {
                out.append("[附件文档: ").append(doc.name)
                        .append("]\n（未能提取到可选中文本，可能为扫描图片版 PDF 或受密码保护）");
            } else {
                out.append("[附件文档: ").append(doc.name).append("]\n（未能提取到文本内容）");
            }
        }
        return out.length() == 0 ? null : out.toString();
    }

    public static String promptWithDocuments(String prompt, List<Doc> docs) {
        String block = docs == null || docs.isEmpty() ? null : formatBlock(docs);
        String head = prompt == null ? "" : prompt.trim();
        if (block == null) return head;
        return head.isEmpty() ? block : head + "\n\n" + block;
    }

    // ------------------------------------------------------------ zip

    private interface NameFilter { boolean test(String name); }

    private static Map<String, String> readZipTexts(byte[] bytes, NameFilter wanted) {
        Map<String, String> out = new HashMap<>();
        long total = 0;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            int count = 0;
            while ((entry = zip.getNextEntry()) != null) {
                if (++count > 2000) break;
                if (!wanted.test(entry.getName())) continue;
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int n;
                boolean oversize = false;
                while ((n = zip.read(chunk)) > 0) {
                    if (buf.size() + n > MAX_ENTRY_BYTES) { oversize = true; break; }
                    buf.write(chunk, 0, n);
                }
                if (oversize) continue;
                total += buf.size();
                if (total > (long) MAX_ENTRY_BYTES * 2) break;
                out.put(entry.getName(), new String(buf.toByteArray(), StandardCharsets.UTF_8));
            }
        } catch (IOException ignored) {
            // Corrupt container: whatever was read stands; caller null-checks.
        }
        return out;
    }

    // ------------------------------------------------------------ xml

    static String decodeEntities(String s) {
        String out = s.replaceAll("(?s)<!\\[CDATA\\[(.*?)\\]\\]>", "$1");
        Matcher hex = Pattern.compile("&#x([0-9a-fA-F]+);").matcher(out);
        StringBuffer sb = new StringBuffer();
        while (hex.find()) {
            hex.appendReplacement(sb, Matcher.quoteReplacement(
                    safeCodePoint(Integer.parseInt(hex.group(1), 16))));
        }
        hex.appendTail(sb);
        Matcher dec = Pattern.compile("&#(\\d+);").matcher(sb.toString());
        sb = new StringBuffer();
        while (dec.find()) {
            dec.appendReplacement(sb, Matcher.quoteReplacement(
                    safeCodePoint(Integer.parseInt(dec.group(1)))));
        }
        dec.appendTail(sb);
        return sb.toString()
                .replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&apos;", "'")
                .replace("&amp;", "&");
    }

    private static String safeCodePoint(int cp) {
        try { return new String(Character.toChars(cp)); }
        catch (Exception e) { return ""; }
    }

    private static List<String> xmlTextRuns(String xml, String localName) {
        List<String> runs = new ArrayList<>();
        Matcher m = Pattern.compile(
                "<(?:[A-Za-z0-9_]+:)?" + localName + "(?:\\s[^>]*)?>(.*?)</(?:[A-Za-z0-9_]+:)?"
                        + localName + ">", Pattern.DOTALL).matcher(xml);
        while (m.find()) runs.add(decodeEntities(m.group(1)));
        return runs;
    }

    // ------------------------------------------------------------ docx

    private static String docxPartText(String xml) {
        Pattern tokenRe = Pattern.compile(
                "<(/?)(?:[A-Za-z0-9_]+:)?(tbl|tr|tc|p|t|br|cr|tab)(?:\\s[^>]*)?(/?)>");
        StringBuilder out = new StringBuilder();
        StringBuilder cell = new StringBuilder();
        List<String> rowCells = new ArrayList<>();
        int inTable = 0;
        boolean inRow = false, inCell = false, inText = false;
        Matcher m = tokenRe.matcher(xml);
        int last = 0;
        while (m.find()) {
            if (inText && m.start() > last) {
                String text = decodeEntities(xml.substring(last, m.start()));
                if (inCell) cell.append(text); else out.append(text);
            }
            last = m.end();
            boolean closing = "/".equals(m.group(1));
            boolean selfClose = "/".equals(m.group(3));
            String tag = m.group(2);
            if (tag.equals("br") || tag.equals("cr") || tag.equals("tab")) {
                char ch = tag.equals("tab") ? '\t' : '\n';
                if (inCell) cell.append(ch == '\n' ? ' ' : ch); else out.append(ch);
                continue;
            }
            if (!closing) {
                if (tag.equals("tbl")) inTable++;
                else if (tag.equals("tr") && inTable > 0) { inRow = true; rowCells.clear(); }
                else if (tag.equals("tc") && inRow) { inCell = true; cell.setLength(0); }
                else if (tag.equals("t") && !selfClose) inText = true;
            } else {
                if (tag.equals("tbl")) inTable = Math.max(0, inTable - 1);
                else if (tag.equals("t")) inText = false;
                else if (tag.equals("p")) {
                    if (inCell) {
                        if (cell.length() > 0 && cell.charAt(cell.length() - 1) != ' ') cell.append(' ');
                    } else if (out.length() > 0 && out.charAt(out.length() - 1) != '\n') {
                        out.append('\n');
                    }
                } else if (tag.equals("tc") && inRow) {
                    inCell = false;
                    rowCells.add(cell.toString().trim().replace("|", "\\|"));
                    cell.setLength(0);
                } else if (tag.equals("tr") && inTable > 0) {
                    inRow = false;
                    boolean any = false;
                    for (String c : rowCells) if (!c.isEmpty()) { any = true; break; }
                    if (any) {
                        out.append("| ");
                        out.append(String.join(" | ", rowCells));
                        out.append(" |\n");
                    }
                    rowCells.clear();
                }
            }
        }
        if (inText && last < xml.length()) {
            String text = decodeEntities(xml.substring(last));
            if (inCell) cell.append(text); else out.append(text);
        }
        return out.toString();
    }

    private static String extractDocx(byte[] bytes) {
        Map<String, String> parts = readZipTexts(bytes, n ->
                n.equals("word/document.xml")
                        || n.matches("word/(header|footer)\\d*\\.xml")
                        || n.equals("word/footnotes.xml")
                        || n.equals("word/endnotes.xml"));
        String main = parts.get("word/document.xml");
        if (main == null) return null;
        StringBuilder out = new StringBuilder(docxPartText(main));
        List<String> names = new ArrayList<>(parts.keySet());
        Collections.sort(names);
        for (String name : names) {
            if (name.equals("word/document.xml")) continue;
            String text = docxPartText(parts.get(name)).trim();
            if (!text.isEmpty()) out.append('\n').append(text);
        }
        String joined = out.toString().trim();
        return joined.isEmpty() ? null : joined;
    }

    // ------------------------------------------------------------ xlsx / ods

    private static List<String> sharedStrings(String xml) {
        List<String> items = new ArrayList<>();
        if (xml == null) return items;
        Matcher m = Pattern.compile("<si(?:\\s[^>]*)?>(.*?)</si>", Pattern.DOTALL).matcher(xml);
        while (m.find()) items.add(String.join("", xmlTextRuns(m.group(1), "t")));
        return items;
    }

    private static String sheetText(String xml, List<String> shared) {
        List<String> lines = new ArrayList<>();
        Matcher rows = Pattern.compile("<row(?:\\s[^>]*)?>(.*?)</row>", Pattern.DOTALL).matcher(xml);
        Pattern cellRe = Pattern.compile("<c(?:\\s([^>]*))?>(.*?)</c>|<c(?:\\s[^>]*)?/>", Pattern.DOTALL);
        while (rows.find() && lines.size() < MAX_SHEET_ROWS) {
            List<String> cells = new ArrayList<>();
            Matcher cm = cellRe.matcher(rows.group(1));
            while (cm.find() && cells.size() < MAX_SHEET_COLS) {
                String attrs = cm.group(1) == null ? "" : cm.group(1);
                String inner = cm.group(2) == null ? "" : cm.group(2);
                Matcher tm = Pattern.compile("\\bt=\"([^\"]*)\"").matcher(attrs);
                String type = tm.find() ? tm.group(1) : "";
                String value;
                if (type.equals("inlineStr")) {
                    value = String.join("", xmlTextRuns(inner, "t"));
                } else {
                    Matcher vm = Pattern.compile("<v(?:\\s[^>]*)?>(.*?)</v>", Pattern.DOTALL).matcher(inner);
                    String raw = vm.find() ? decodeEntities(vm.group(1)).trim() : "";
                    if (type.equals("s")) {
                        int idx;
                        try { idx = Integer.parseInt(raw); } catch (NumberFormatException e) { idx = -1; }
                        value = idx >= 0 && idx < shared.size() ? shared.get(idx) : "";
                    } else if (type.equals("b")) {
                        value = raw.equals("1") ? "TRUE" : "FALSE";
                    } else {
                        value = raw;
                    }
                }
                cells.add(value.replace("|", "\\|").replaceAll("\\s*\\n\\s*", " "));
            }
            while (!cells.isEmpty() && cells.get(cells.size() - 1).isEmpty()) {
                cells.remove(cells.size() - 1);
            }
            boolean any = false;
            for (String c : cells) if (!c.isEmpty()) { any = true; break; }
            if (any) lines.add("| " + String.join(" | ", cells) + " |");
        }
        return String.join("\n", lines);
    }

    private static int trailingNumber(String name) {
        Matcher m = Pattern.compile("(\\d+)").matcher(name);
        int value = 0;
        while (m.find()) value = Integer.parseInt(m.group(1));
        return value;
    }

    private static String extractXlsx(byte[] bytes) {
        Map<String, String> parts = readZipTexts(bytes, n ->
                n.equals("xl/workbook.xml")
                        || n.equals("xl/_rels/workbook.xml.rels")
                        || n.equals("xl/sharedStrings.xml")
                        || n.matches("xl/worksheets/sheet\\d+\\.xml"));
        List<String> shared = sharedStrings(parts.get("xl/sharedStrings.xml"));
        Map<String, String> relTargets = new HashMap<>();
        String rels = parts.getOrDefault("xl/_rels/workbook.xml.rels", "");
        Matcher rm = Pattern.compile("<Relationship\\b([^>]*)/>").matcher(rels);
        while (rm.find()) {
            Matcher id = Pattern.compile("\\bId=\"([^\"]*)\"").matcher(rm.group(1));
            Matcher target = Pattern.compile("\\bTarget=\"([^\"]*)\"").matcher(rm.group(1));
            if (id.find() && target.find()) {
                String t = target.group(1);
                relTargets.put(id.group(1),
                        t.startsWith("/") ? t.substring(1) : "xl/" + t.replaceFirst("^\\./", ""));
            }
        }
        Map<String, String> sheetNames = new HashMap<>();
        String workbook = parts.getOrDefault("xl/workbook.xml", "");
        Matcher sm = Pattern.compile("<sheet\\b([^>]*)/>").matcher(workbook);
        while (sm.find()) {
            Matcher name = Pattern.compile("\\bname=\"([^\"]*)\"").matcher(sm.group(1));
            Matcher rid = Pattern.compile("\\br:id=\"([^\"]*)\"").matcher(sm.group(1));
            if (name.find() && rid.find()) {
                String path = relTargets.get(rid.group(1));
                if (path != null) sheetNames.put(path, decodeEntities(name.group(1)));
            }
        }
        List<String> paths = new ArrayList<>();
        for (String n : parts.keySet()) {
            if (n.matches("xl/worksheets/sheet\\d+\\.xml")) paths.add(n);
        }
        paths.sort(Comparator.comparingInt(DocExtract::trailingNumber));
        List<String> sections = new ArrayList<>();
        for (String path : paths.subList(0, Math.min(MAX_SHEETS, paths.size()))) {
            String body = sheetText(parts.get(path), shared);
            if (body.isEmpty()) continue;
            String title = sheetNames.get(path);
            sections.add(title != null ? "### Sheet: " + title + "\n" + body : body);
        }
        String joined = String.join("\n\n", sections).trim();
        return joined.isEmpty() ? null : joined;
    }

    private static String extractOds(byte[] bytes) {
        Map<String, String> parts = readZipTexts(bytes, n -> n.equals("content.xml"));
        String xml = parts.get("content.xml");
        if (xml == null) return null;
        List<String> lines = new ArrayList<>();
        Matcher rows = Pattern.compile(
                "<(?:[A-Za-z0-9_]+:)?table-row(?:\\s[^>]*)?>(.*?)</(?:[A-Za-z0-9_]+:)?table-row>",
                Pattern.DOTALL).matcher(xml);
        Pattern cellRe = Pattern.compile(
                "<(?:[A-Za-z0-9_]+:)?table-cell(?:\\s[^>]*)?>(.*?)</(?:[A-Za-z0-9_]+:)?table-cell>",
                Pattern.DOTALL);
        while (rows.find() && lines.size() < MAX_SHEET_ROWS) {
            List<String> cells = new ArrayList<>();
            Matcher cm = cellRe.matcher(rows.group(1));
            while (cm.find() && cells.size() < MAX_SHEET_COLS) {
                List<String> paras = new ArrayList<>();
                for (String p : xmlTextRuns(cm.group(1), "p")) {
                    paras.add(decodeEntities(p.replaceAll("<[^>]+>", "")).trim());
                }
                cells.add(String.join(" ", paras).trim().replace("|", "\\|"));
            }
            while (!cells.isEmpty() && cells.get(cells.size() - 1).isEmpty()) {
                cells.remove(cells.size() - 1);
            }
            boolean any = false;
            for (String c : cells) if (!c.isEmpty()) { any = true; break; }
            if (any) lines.add("| " + String.join(" | ", cells) + " |");
        }
        String joined = String.join("\n", lines).trim();
        return joined.isEmpty() ? null : joined;
    }

    // ------------------------------------------------------------ pptx

    private static String extractPptx(byte[] bytes) {
        Map<String, String> parts = readZipTexts(bytes,
                n -> n.matches("ppt/slides/slide\\d+\\.xml"));
        List<String> paths = new ArrayList<>(parts.keySet());
        paths.sort(Comparator.comparingInt(DocExtract::trailingNumber));
        List<String> sections = new ArrayList<>();
        int limit = Math.min(100, paths.size());
        for (int i = 0; i < limit; i++) {
            String xml = parts.get(paths.get(i));
            List<String> paras = new ArrayList<>();
            Matcher pm = Pattern.compile(
                    "<(?:[A-Za-z0-9_]+:)?p(?:\\s[^>]*)?>(.*?)</(?:[A-Za-z0-9_]+:)?p>",
                    Pattern.DOTALL).matcher(xml);
            while (pm.find()) {
                String text = String.join("", xmlTextRuns(pm.group(1), "t")).trim();
                if (!text.isEmpty()) paras.add(text);
            }
            if (!paras.isEmpty()) {
                sections.add("### 第 " + (i + 1) + " 页\n" + String.join("\n", paras));
            }
        }
        String joined = String.join("\n\n", sections).trim();
        return joined.isEmpty() ? null : joined;
    }

    // ------------------------------------------------------------ pdf

    private static int findBytes(byte[] haystack, String needle, int from) {
        outer:
        for (int i = from; i + needle.length() <= haystack.length; i++) {
            for (int j = 0; j < needle.length(); j++) {
                if (haystack[i + j] != (byte) needle.charAt(j)) continue outer;
            }
            return i;
        }
        return -1;
    }

    private static byte[] inflate(byte[] data, boolean nowrap) {
        Inflater inflater = new Inflater(nowrap);
        try {
            inflater.setInput(data);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            while (!inflater.finished()) {
                int n = inflater.inflate(chunk);
                if (n == 0) break;
                if (out.size() + n > MAX_ENTRY_BYTES) return null;
                out.write(chunk, 0, n);
            }
            return out.size() == 0 ? null : out.toByteArray();
        } catch (Exception e) {
            return null;
        } finally {
            inflater.end();
        }
    }

    private static String latin1(byte[] bytes, int off, int len) {
        StringBuilder sb = new StringBuilder(len);
        for (int i = off; i < off + len; i++) sb.append((char) (bytes[i] & 0xff));
        return sb.toString();
    }

    private static String decodePdfLiteral(String raw) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch != '\\') { out.append(ch); continue; }
            if (++i >= raw.length()) break;
            char next = raw.charAt(i);
            if (next == 'n') out.append('\n');
            else if (next == 'r') out.append('\r');
            else if (next == 't') out.append('\t');
            else if (next == '(' || next == ')' || next == '\\') out.append(next);
            else if (next >= '0' && next <= '7') {
                StringBuilder oct = new StringBuilder().append(next);
                while (oct.length() < 3 && i + 1 < raw.length()
                        && raw.charAt(i + 1) >= '0' && raw.charAt(i + 1) <= '7') {
                    oct.append(raw.charAt(++i));
                }
                out.append((char) Integer.parseInt(oct.toString(), 8));
            } else if (next != '\n' && next != '\r') out.append(next);
        }
        return out.toString();
    }

    private static String decodePdfHex(String hex) {
        String clean = hex.replaceAll("\\s+", "");
        byte[] bytes = new byte[clean.length() / 2];
        for (int i = 0; i < bytes.length; i++) {
            bytes[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        if (bytes.length >= 2 && (bytes[0] & 0xff) == 0xfe && (bytes[1] & 0xff) == 0xff) {
            return new String(bytes, 2, bytes.length - 2, Charset.forName("UTF-16BE"));
        }
        if (bytes.length >= 4 && bytes[0] == 0 && bytes[2] == 0) {
            return new String(bytes, Charset.forName("UTF-16BE"));
        }
        return latin1(bytes, 0, bytes.length);
    }

    private static String pdfStreamText(String content) {
        StringBuilder out = new StringBuilder();
        List<String> pending = new ArrayList<>();
        Matcher m = Pattern.compile(
                "\\((?:\\\\.|[^\\\\()])*\\)|<([0-9a-fA-F\\s]{4,})>|\\b(Tj|TJ|'|\")\\b|\\b(Td|TD|T\\*)\\b")
                .matcher(content);
        while (m.find()) {
            if (m.group(2) != null) {
                if (!pending.isEmpty()) out.append(String.join("", pending));
                pending.clear();
                if (m.group(2).equals("'") || m.group(2).equals("\"")) out.append('\n');
            } else if (m.group(3) != null) {
                out.append('\n');
            } else if (m.group(1) != null) {
                pending.add(decodePdfHex(m.group(1)));
            } else {
                String token = m.group();
                pending.add(decodePdfLiteral(token.substring(1, token.length() - 1)));
            }
        }
        return out.toString().replaceAll("[ \\t]+\\n", "\n").replaceAll("\\n{3,}", "\n\n");
    }

    private static String extractPdf(byte[] bytes) {
        List<String> chunks = new ArrayList<>();
        int pos = 0;
        while (pos < bytes.length) {
            int start = findBytes(bytes, "stream", pos);
            if (start < 0) break;
            if (start >= 3 && latin1(bytes, start - 3, 3).equals("end")) {
                pos = start + 6;
                continue;
            }
            int dataStart = start + 6;
            if (dataStart < bytes.length && bytes[dataStart] == '\r') dataStart++;
            if (dataStart < bytes.length && bytes[dataStart] == '\n') dataStart++;
            int end = findBytes(bytes, "endstream", dataStart);
            if (end < 0) break;
            int dataEnd = end;
            if (dataEnd > dataStart && bytes[dataEnd - 1] == '\n') dataEnd--;
            if (dataEnd > dataStart && bytes[dataEnd - 1] == '\r') dataEnd--;
            pos = end + 9;
            String content = latin1(bytes, dataStart, dataEnd - dataStart);
            if (!Pattern.compile("\\b(Tj|TJ)\\b").matcher(content).find()) {
                byte[] raw = new byte[dataEnd - dataStart];
                System.arraycopy(bytes, dataStart, raw, 0, raw.length);
                byte[] inflated = inflate(raw, false);
                if (inflated == null) inflated = inflate(raw, true);
                if (inflated == null) continue;
                content = latin1(inflated, 0, inflated.length);
            }
            if (Pattern.compile("\\b(Tj|TJ)\\b").matcher(content).find()) {
                String text = pdfStreamText(content).trim();
                if (!text.isEmpty()) chunks.add(text);
            }
            if (String.join("\n", chunks).length() > MAX_CHARS_PER_DOC * 2) break;
        }
        String joined = String.join("\n", chunks).trim();
        if (joined.isEmpty()) return null;
        int printable = 0;
        for (int i = 0; i < joined.length(); i++) {
            char c = joined.charAt(i);
            if (c >= ' ' || c == '\n' || c == '\t') printable++;
        }
        if ((double) printable / joined.length() < 0.85) return null;
        return joined;
    }

    // ------------------------------------------------------------ plain

    private static String decodePlain(byte[] bytes) {
        // UTF-16 with BOM (sniffAttachmentKind routes it as text).
        if (bytes.length >= 2 && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xFE) {
            return new String(bytes, Charset.forName("UTF-16LE"));
        }
        if (bytes.length >= 2 && (bytes[0] & 0xFF) == 0xFE
                && (bytes[1] & 0xFF) == 0xFF) {
            return new String(bytes, Charset.forName("UTF-16BE"));
        }
        String utf8 = new String(bytes, StandardCharsets.UTF_8);
        int replacements = 0;
        for (int i = 0; i < utf8.length(); i++) if (utf8.charAt(i) == '�') replacements++;
        if (replacements > Math.max(4, utf8.length() * 0.01)) {
            try {
                String gb = new String(bytes, Charset.forName("GB18030"));
                int gbReplacements = 0;
                for (int i = 0; i < gb.length(); i++) if (gb.charAt(i) == '�') gbReplacements++;
                if (gbReplacements < replacements) return gb;
            } catch (Exception ignored) { }
        }
        return utf8;
    }

    private static String htmlToText(String html) {
        String text = html
                .replaceAll("(?is)<script.*?</script>", " ")
                .replaceAll("(?is)<style.*?</style>", " ")
                .replaceAll("(?i)</(p|div|li|tr|h[1-6]|blockquote)>", "\n")
                .replaceAll("(?i)<br\\s*/?>", "\n")
                .replaceAll("<[^>]+>", " ");
        return decodeEntities(text)
                .replaceAll("[ \\t]+", " ")
                .replaceAll("\\n\\s*\\n+", "\n\n");
    }
}
