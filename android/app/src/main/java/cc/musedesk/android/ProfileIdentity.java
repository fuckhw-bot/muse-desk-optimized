package cc.musedesk.android;

import java.util.Collection;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Validation + confidence scoring for auto-synced avatar/name candidates.
 * Pure logic (no Android APIs) so PureLogicTest can cover it.
 *
 * Why this exists (regression): extraction used to scan the whole page for
 * any roughly-square image and take the nearest text below it as the name,
 * then overwrite the cached avatar/name unconditionally. A Markdown
 * attachment icon ("MD") inside a chat message plus the conversation title
 * below it therefore replaced a previously correct avatar/name.
 *
 * Rules now:
 *  - Hard-reject file/attachment icons, placeholders/default avatars,
 *    logos, tiny or strongly non-square images, and anything inside
 *    message content / attachments / the conversation list.
 *  - Prefer explicit identity signals: API user objects, user-menu /
 *    profile-card / header account avatars. Generic page media scores low.
 *  - Names only from profile/display-name signals (API user object,
 *    user-menu aria-label, profile-card / header name element). Nearby
 *    text, headings, page titles and conversation titles are rejected.
 *  - A candidate never overwrites an existing avatar/name unless its
 *    confidence is at least the stored confidence of the existing one.
 *    Legacy caches (synced before confidence was persisted, stored = 0)
 *    are assumed moderately good ({@link #LEGACY_CONFIDENCE}): weak
 *    candidates cannot clobber them, but a strong identity signal
 *    (API user object / user menu / header avatar, all > 70) still can,
 *    which is also how an already-corrupted legacy cache (e.g. an "MD"
 *    file icon saved by the old code) gets repaired on the next sync.
 *    We cannot detect a corrupted legacy cache from the file alone
 *    (it is just {@code <accountId>.jpg}), so it is kept until a strong
 *    candidate arrives rather than being deleted on suspicion.
 */
public final class ProfileIdentity {
    private ProfileIdentity() { }

    /** Minimum confidence for a candidate to be used at all. */
    public static final int MIN_ACCEPT = 55;
    /** Assumed confidence of a pre-confidence-tracking cached avatar/name. */
    public static final int LEGACY_CONFIDENCE = 70;

    /** One avatar (and optionally paired name) candidate from the page. */
    public static final class Candidate {
        public String source = "";      // api-user | embedded-user | dom | performance | og-image
        public String avatarUrl = "";   // original URL (may be blob:/data:)
        public String imageData = "";   // captured data: URL, if any
        public String name = "";        // paired display name, if any
        public String nameKind = "";    // display | username | ""
        public String alt = "";
        public String ariaLabel = "";
        public String className = "";
        public String context = "";     // ancestor tag/id/class/aria signature
        public int width;               // rendered px, 0 = unknown
        public int height;
        public int naturalWidth;        // intrinsic px, 0 = unknown
        public int naturalHeight;
        public boolean circular;
        public boolean inHeader;
        public boolean inUserMenu;
        public boolean inProfileCard;
        public boolean inMessage;
        public boolean inAttachment;
        public boolean inConversationList;
        public boolean pairedIdentity;  // API object also had name/email/username
    }

    /** One display-name candidate from the page. */
    public static final class NameCandidate {
        public String name = "";
        public String source = ""; // api-user | embedded-user | dom-user-menu |
                                   // dom-profile-card | dom-header-name | status-card
        public String nameKind = ""; // display | username | ""
        public boolean pairedIdentity;
    }

    public static final class Verdict {
        public final int score;       // 0..98; 0 when hard-rejected
        public final boolean accepted;
        public final String reason;   // short Chinese explanation for logs/UI

        Verdict(int score, String reason) {
            this.score = score;
            this.accepted = score >= MIN_ACCEPT;
            this.reason = reason;
        }
    }

    private static Verdict reject(String reason) { return new Verdict(0, reason); }

    // ------------------------------------------------------------ patterns

    private static final Pattern FILE_EXT = Pattern.compile(
            "\\.(md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz|bz2|xz|txt|csv|tsv"
                    + "|rtf|odt|ods|odp|mp3|mp4|mov|avi|mkv|wav|flac|apk|exe|dmg|iso|epub)"
                    + "(\\?|#|$|[^a-z0-9])");
    private static final Pattern FILE_ICON = Pattern.compile(
            "(file|doc|document|attachment|mime|ext)[-_ ]?(icon|type|card|preview|thumb)"
                    + "|(md|pdf|docx?|xlsx?|pptx?|zip|txt|csv)[-_ ]?icon"
                    + "|icon[-_ ]?(md|pdf|docx?|xlsx?|pptx?|zip|txt|csv)"
                    + "|markdown|attachment|uploaded[-_ ]?file|file[-_ ]?card"
                    + "|附件|文件图标|文档图标");
    private static final Pattern FILE_ALT = Pattern.compile(
            "^(md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|csv|mp3|mp4|文件|附件|文档)$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern PLACEHOLDER = Pattern.compile(
            "default[-_ ]?(avatar|profile|user|image|picture)"
                    + "|(avatar|profile)[-_ ]?(default|placeholder|blank|empty|fallback)"
                    + "|placeholder|guest[-_ ]?avatar|anonymous|generic[-_ ]?(user|avatar|profile)"
                    + "|no[-_ ]?avatar|blank[-_ ]?avatar|empty[-_ ]?avatar"
                    + "|ui-avatars\\.com|dicebear|robohash|placehold"
                    + "|gravatar[^ ]*[?&]d=(mp|identicon|monsterid|wavatar|retro|blank)"
                    + "|默认头像|占位头像|游客头像");
    private static final Pattern LOGO_ETC = Pattern.compile(
            "favicon|brand[-_ ]?logo|site[-_ ]?logo|wordmark|qr[-_ ]?code|qrcode"
                    + "|emoji|sticker|sprite|平台标志|二维码");
    private static final Pattern AVATAR_SIGNAL = Pattern.compile(
            "avatar|profile|portrait|headshot|user[-_ ]?pic|头像|个人中心|我的账号");
    private static final Pattern GENERIC_ICON = Pattern.compile(
            "(^|[-_ /])icon($|[-_ /])|\\.svg(\\?|#|$)");

    private static String nz(String s) { return s == null ? "" : s; }

    private static String lower(String s) { return nz(s).toLowerCase(Locale.ROOT); }

    // -------------------------------------------------------------- avatar

    public static Verdict evaluateAvatar(Candidate c) {
        if (c == null) return reject("无候选");
        String url = nz(c.avatarUrl).trim();
        String data = nz(c.imageData).trim();
        if (url.isEmpty() && data.isEmpty()) return reject("头像地址为空");
        if (lower(url).startsWith("data:image/svg")
                || lower(data).startsWith("data:image/svg")) {
            return reject("SVG 图标不是头像");
        }
        // Only fetchable image schemes; blob: needs captured data,
        // javascript:/file:/content: must never reach the downloader.
        String lu = lower(url);
        if (!url.isEmpty() && !lu.startsWith("https://")
                && !lu.startsWith("http://")
                && !lu.startsWith("data:image/")) {
            if (!(lu.startsWith("blob:") && !data.isEmpty())) {
                return reject("头像地址协议不可信");
            }
        }
        if (!data.isEmpty() && !lower(data).startsWith("data:image/")) {
            return reject("头像数据协议不可信");
        }
        // Context hard rejects: message content / attachments / chat list
        // are where file icons and other people's images live. This wins
        // even over header/profile flags (a message can sit under a header).
        if (c.inAttachment) return reject("位于附件区域");
        if (c.inMessage) return reject("位于消息内容中");
        if (c.inConversationList) return reject("位于对话列表中");

        String sig = lower(c.alt + " " + c.ariaLabel + " " + c.className
                + " " + c.context + " " + url);
        if (FILE_ALT.matcher(nz(c.alt).trim()).matches()
                || FILE_ALT.matcher(nz(c.ariaLabel).trim()).matches()) {
            return reject("文件类型图标（" + nz(c.alt).trim() + "）");
        }
        if (FILE_ICON.matcher(sig).find()) return reject("文件/附件图标");
        // Extension check on the URL path and on alt/aria filename text.
        // (Query strings are stripped so ?format=png style URLs stay safe,
        // and a real avatar URL ending in .jpg/.png/.webp never matches.)
        String urlPath = lower(url).split("[?#]")[0];
        if (FILE_EXT.matcher(urlPath).find()
                || FILE_EXT.matcher(lower(c.alt)).find()
                || FILE_EXT.matcher(lower(c.ariaLabel)).find()) {
            return reject("文件扩展名图标");
        }
        // Icon files named after the type they depict: /md.png, /pdf.jpg…
        if (urlPath.matches(".*/(md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|csv)"
                + "\\.(png|jpe?g|webp|gif|svg)$")) {
            return reject("文件类型图标文件");
        }
        if (PLACEHOLDER.matcher(sig).find()) return reject("默认/占位头像");
        if (LOGO_ETC.matcher(sig).find()) return reject("标志/二维码/表情图");
        boolean avatarSignal = AVATAR_SIGNAL.matcher(sig).find();
        if (!avatarSignal && GENERIC_ICON.matcher(sig).find()) {
            return reject("通用图标（无头像信号）");
        }
        if ("og-image".equals(c.source)) {
            return reject("og:image 是站点分享图，不是账号头像");
        }

        // Size sanity. Rendered size is what the user sees as an avatar;
        // intrinsic size catches tiny icons scaled up by CSS.
        if (c.width > 0 && c.height > 0) {
            if (Math.min(c.width, c.height) < 20) return reject("图片太小（渲染）");
            double ratio = (double) c.width / c.height;
            if (ratio < 0.8 || ratio > 1.25) return reject("图片非方形（渲染）");
        }
        if (c.naturalWidth > 0 && c.naturalHeight > 0) {
            if (Math.min(c.naturalWidth, c.naturalHeight) < 32) {
                return reject("图片太小（原始）");
            }
            double ratio = (double) c.naturalWidth / c.naturalHeight;
            if (ratio < 0.67 || ratio > 1.5) return reject("图片强非方形（原始）");
        }

        int score;
        switch (nz(c.source)) {
            case "api-user": score = 78; break;
            case "embedded-user": score = 72; break;
            case "performance": score = 46; break;
            case "dom": score = 42; break;
            default: return reject("未知头像来源：" + c.source);
        }
        if (c.pairedIdentity) score += 8;
        int place = 0;
        if (c.inUserMenu) place = Math.max(place, 22);
        if (c.inProfileCard) place = Math.max(place, 20);
        if (c.inHeader) place = Math.max(place, 14);
        score += place;
        if (avatarSignal) score += 12;
        if (c.circular) score += 6;
        if (c.width >= 24 && c.width <= 128 && c.height >= 24 && c.height <= 128) {
            score += 4;
        } else if (c.width > 160 || c.height > 160) {
            score -= 8;
        }
        if (c.naturalWidth > 0 && c.naturalHeight > 0) {
            double ratio = (double) c.naturalWidth / c.naturalHeight;
            if (ratio >= 0.9 && ratio <= 1.11) score += 3;
        }
        score = Math.max(0, Math.min(98, score));
        if (score < MIN_ACCEPT) {
            return new Verdict(score, "可信度不足（" + score + "，无明确账号头像信号）");
        }
        return new Verdict(score, "可信度 " + score + "（" + c.source + "）");
    }

    /**
     * Final gate on the decoded bitmap before it may replace the cache.
     * Catches API/performance URLs whose real image is a banner, a tiny
     * icon, etc. Returns null when OK, else a rejection reason.
     * Captured DOM avatars are pre-cropped square, so they pass trivially;
     * their intrinsic size was already checked in evaluateAvatar.
     */
    public static String bitmapRejectReason(int width, int height) {
        if (width < 32 || height < 32) return "头像图片太小（" + width + "×" + height + "）";
        double ratio = (double) width / height;
        if (ratio < 0.72 || ratio > 1.39) {
            return "头像图片强非方形（" + width + "×" + height + "）";
        }
        return null;
    }

    // ---------------------------------------------------------------- name

    private static final Pattern GENERIC_NAME = Pattern.compile(
            "^(muse|hark|chatgpt|claude|gemini|grok|perplexity|copilot|poe|meta ai"
                    + "|deepseek|doubao|kimi|home|settings|login|sign in|sign up|welcome"
                    + "|chat|new chat|account|profile|user|guest|anonymous"
                    + "|已连接|连接中|在线|离线|聊天|新对话|新建对话|对话|会话|登录|注册|首页|设置"
                    + "|我的|个人中心|账号设置|账号|用户|游客|欢迎|历史记录|搜索|发现|通讯录|消息)$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern SENTENCE_PUNCT = Pattern.compile("[。！？；!?;，,、：:]");
    private static final Pattern EMAIL_OR_URL = Pattern.compile(
            "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$|^(https?://|www\\.)", Pattern.CASE_INSENSITIVE);

    /**
     * @param rejectTitles page title / headings / conversation titles seen
     *                     on the page; a candidate equal to any of them is
     *                     a title, not a display name.
     */
    public static Verdict evaluateName(NameCandidate c, Collection<String> rejectTitles) {
        if (c == null) return reject("无名字候选");
        String name = nz(c.name).replaceAll("\\s+", " ").trim();
        if (name.isEmpty()) return reject("名字为空");

        int score;
        switch (nz(c.source)) {
            case "api-user": score = 82; break;
            case "embedded-user": score = 76; break;
            case "dom-user-menu": score = 86; break;
            case "dom-profile-card": case "status-card": score = 82; break;
            case "dom-header-name": score = 72; break;
            default:
                // dom-nearby / heading / title / conversation / unknown:
                // exactly how a chat title used to become the account name.
                return reject("名字来源不可信（" + c.source + "）");
        }
        if (c.pairedIdentity) score += 8;
        if ("username".equals(c.nameKind)) score -= 10;

        int len = name.codePointCount(0, name.length());
        if (len > 40) return reject("名字过长");
        if (name.split(" ").length > 6) return reject("名字像一句话");
        if (SENTENCE_PUNCT.matcher(name).find()) return reject("名字含句读标点");
        if (EMAIL_OR_URL.matcher(name).find()) return reject("名字是邮箱/网址");
        if (FILE_EXT.matcher(lower(name)).find()) return reject("名字是文件名");
        if (name.matches(".*[<>{}\\[\\]#*`].*")) return reject("名字含标记字符");
        // Control / bidi-override chars can spoof the shown identity.
        for (int i = 0; i < name.length(); i++) {
            char ch = name.charAt(i);
            if (ch < 0x20 || ch == 0x7f
                    || (ch >= 0x202a && ch <= 0x202e)
                    || (ch >= 0x2066 && ch <= 0x2069)) {
                return reject("名字含控制字符");
            }
        }
        if (GENERIC_NAME.matcher(name).matches()) return reject("名字是通用词");
        if (name.matches("^(聊天|对话|会话|新对话).{0,24}$")) {
            return reject("名字像对话标题");
        }
        if (rejectTitles != null) {
            for (String t : rejectTitles) {
                String title = nz(t).replaceAll("\\s+", " ").trim();
                if (!title.isEmpty() && title.equalsIgnoreCase(name)) {
                    return reject("名字与页面/对话标题相同");
                }
            }
        }
        score = Math.max(0, Math.min(98, score));
        if (score < MIN_ACCEPT) return new Verdict(score, "名字可信度不足（" + score + "）");
        return new Verdict(score, "可信度 " + score + "（" + c.source + "）");
    }

    // --------------------------------------------------------- overwrite rule

    /** Confidence to defend an existing cached value with. */
    public static int effectiveExistingConfidence(boolean exists, int stored) {
        if (!exists) return 0;
        return stored > 0 ? Math.min(stored, 98) : LEGACY_CONFIDENCE;
    }

    /**
     * The one overwrite gate: an accepted candidate may replace an
     * existing avatar/name only if it is at least as confident as what
     * is already cached. Equal confidence may refresh (same source,
     * user changed their avatar); anything weaker is kept out and the
     * sync is reported as uncertain instead.
     */
    public static boolean canReplace(boolean exists, int storedConfidence, Verdict v) {
        if (v == null || !v.accepted) return false;
        if (!exists) return true;
        return v.score >= effectiveExistingConfidence(true, storedConfidence);
    }
}
