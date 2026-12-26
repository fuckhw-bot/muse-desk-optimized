package cc.musedesk.android;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Calendar;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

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

    static byte[] zipOf(String[][] entries) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bos)) {
            for (String[] e : entries) {
                zip.putNextEntry(new ZipEntry(e[0]));
                zip.write(e[1].getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return bos.toByteArray();
    }
    public static void main(String[] args) throws Exception {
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
        t.add(Calendar.DAY_OF_MONTH, -1);
        check("time day before yesterday", TimeFormat.label(t.getTimeInMillis(), nowMs), "前天");
        t.add(Calendar.DAY_OF_MONTH, -1); // 2026-12-09 Wednesday
        check("time weekday", TimeFormat.label(t.getTimeInMillis(), nowMs), "周三");
        t.set(2026, Calendar.OCTOBER, 28);
        check("time date", TimeFormat.label(t.getTimeInMillis(), nowMs), "10月28日");
        t.set(2025, Calendar.OCTOBER, 28);
        check("time year", TimeFormat.label(t.getTimeInMillis(), nowMs), "2025年10月28日");
        check("time zero", TimeFormat.label(0, nowMs), "");

        // Login-gated avatar sync (LoginState)
        LoginState.Signals guest = new LoginState.Signals();
        guest.hasComposer = true; guest.hasLoginCta = true;
        check("guest chat not logged in",
                LoginState.classify("doubao", "https://www.doubao.com/chat", guest),
                LoginState.Verdict.NOT_LOGGED_IN);
        check("guest chatgpt not logged in",
                LoginState.classify("chatgpt", "https://chatgpt.com/", guest),
                LoginState.Verdict.NOT_LOGGED_IN);
        LoginState.Signals composer = new LoginState.Signals();
        composer.hasComposer = true;
        check("composer app url logged in",
                LoginState.classify("deepseek", "https://chat.deepseek.com/", composer),
                LoginState.Verdict.LOGGED_IN);
        check("composer marketing unknown",
                LoginState.classify("claude", "https://claude.ai/pricing", composer),
                LoginState.Verdict.UNKNOWN);
        check("auth host not logged in",
                LoginState.classify("gemini", "https://accounts.google.com/signin", composer),
                LoginState.Verdict.NOT_LOGGED_IN);
        check("login path not logged in",
                LoginState.classify("deepseek", "https://chat.deepseek.com/sign_in", composer),
                LoginState.Verdict.NOT_LOGGED_IN);
        LoginState.Signals menu = new LoginState.Signals();
        menu.hasUserMenu = true; menu.hasLoginCta = true;
        check("user menu logged in",
                LoginState.classify("kimi", "https://kimi.moonshot.cn/chat", menu),
                LoginState.Verdict.LOGGED_IN);
        LoginState.Signals pwd = new LoginState.Signals();
        pwd.hasPasswordField = true; pwd.hasLoginForm = true; pwd.hasComposer = true;
        check("password form not logged in",
                LoginState.classify("doubao", "https://www.doubao.com/chat", pwd),
                LoginState.Verdict.NOT_LOGGED_IN);
        check("no signals unknown",
                LoginState.classify("muse", "https://muse.ai/", new LoginState.Signals()),
                LoginState.Verdict.UNKNOWN);
        // State machine
        LoginState.State st = LoginState.State.UNKNOWN;
        st = LoginState.next(st, LoginState.Event.CHECK_STARTED);
        check("unknown->checking", st, LoginState.State.CHECKING);
        st = LoginState.next(st, LoginState.Event.NOT_LOGGED_IN);
        check("checking->not_logged_in", st, LoginState.State.NOT_LOGGED_IN);
        check("cannot fetch when not logged in", LoginState.canFetch(st), false);
        st = LoginState.next(st, LoginState.Event.CHECK_STARTED);
        st = LoginState.next(st, LoginState.Event.LOGIN_DETECTED);
        check("login transition->syncing", st, LoginState.State.LOGGED_IN_SYNCING);
        check("can fetch only syncing", LoginState.canFetch(st), true);
        st = LoginState.next(st, LoginState.Event.SYNC_SUCCEEDED);
        check("syncing->synced", st, LoginState.State.SYNCED);
        check("logout from synced",
                LoginState.next(st, LoginState.Event.NOT_LOGGED_IN),
                LoginState.State.NOT_LOGGED_IN);
        check("unknown verdict not failed",
                LoginState.next(LoginState.State.CHECKING, LoginState.Event.VERDICT_UNKNOWN),
                LoginState.State.UNKNOWN);
        check("no fetch jump without checking",
                LoginState.next(LoginState.State.NOT_LOGGED_IN, LoginState.Event.LOGIN_DETECTED),
                LoginState.State.NOT_LOGGED_IN);
        check("retry backoff capped",
                LoginState.retryDelayMs(99), LoginState.retryDelayMs(4));
        check("hook stale pre-login", LoginState.isHookValueFresh(1000, 2000), false);
        check("hook fresh post-login", LoginState.isHookValueFresh(3000, 2000), true);
        check("not logged in label", LoginState.label(LoginState.State.NOT_LOGGED_IN), "未登录");
        check("probe script mentions selectors",
                LoginState.probeScript("chatgpt").contains("prompt-textarea"), true);
        // ---- Features18 pure logic (retained features) ----
        check("tags parse dedupe", Features18.parseTags("工作, 重要，工作、学习").toString(),
                "[工作, 重要, 学习]");
        check("tags join", Features18.joinTags(Features18.parseTags("a,b")), "a,b");
        check("hasTag yes", Features18.hasTag("工作,重要", "重要"), true);
        check("hasTag no", Features18.hasTag("工作,重要", "生活"), false);
        check("hasTag empty filter", Features18.hasTag("工作", ""), true);
        check("template vars", Features18.templateVars("把{{原文}}译成{{ 目标语言 }}，再{{原文}}").toString(),
                "[原文, 目标语言]");
        java.util.Map<String, String> vals = new java.util.HashMap<>();
        vals.put("原文", "hello"); vals.put("目标语言", "中文");
        check("template fill", Features18.fillTemplate("把{{原文}}译成{{目标语言}}", vals),
                "把hello译成中文");
        check("template unknown kept", Features18.fillTemplate("{{x}}", vals), "{{x}}");
        check("sort pinned first", Integer.signum(Features18.compareAccounts(0,
                true, 1, "b", "Muse", 0, false, 999, "a", "Muse", 9)), -1);
        check("sort recent", Integer.signum(Features18.compareAccounts(0,
                false, 200, "b", "Muse", 0, false, 100, "a", "Muse", 0)), -1);
        check("sort name", Integer.signum(Features18.compareAccounts(1,
                false, 200, "alice", "Muse", 0, false, 100, "bob", "Muse", 0)), -1);
        check("sort platform", Integer.signum(Features18.compareAccounts(2,
                false, 0, "z", "ChatGPT", 0, false, 0, "a", "Muse", 0)), -1);
        check("sort opens", Integer.signum(Features18.compareAccounts(3,
                false, 0, "b", "Muse", 5, false, 0, "a", "Muse", 2)), -1);
        Calendar rc = Calendar.getInstance();
        rc.set(2026, Calendar.DECEMBER, 12, 21, 0, 0);
        long next9 = Features18.nextAtTime(rc.getTimeInMillis(), 9, 0);
        Calendar rc2 = Calendar.getInstance(); rc2.setTimeInMillis(next9);
        check("reminder next 9am day", rc2.get(Calendar.DAY_OF_MONTH), 13);
        check("reminder next 9am hour", rc2.get(Calendar.HOUR_OF_DAY), 9);
        rc.set(Calendar.HOUR_OF_DAY, 8);
        long sameDay = Features18.nextAtTime(rc.getTimeInMillis(), 20, 0);
        Calendar rc3 = Calendar.getInstance(); rc3.setTimeInMillis(sameDay);
        check("reminder tonight same day", rc3.get(Calendar.DAY_OF_MONTH), 12);
        check("zoom up", Features18.zoomStep(100, 1), 110);
        check("zoom down", Features18.zoomStep(100, -1), 90);
        check("zoom cap", Features18.zoomStep(200, 1), 200);
        check("zoom floor", Features18.zoomStep(75, -1), 75);
        check("deep link account", Features18.deepLinkAccountId("aipro://account/abc-123"), "abc-123");
        check("deep link account query", Features18.deepLinkAccountId("aipro://account/abc?x=1"), "abc");
        check("deep link wrong", Features18.deepLinkAccountId("https://example.com"), null);
        check("deep link tab", Features18.deepLinkTab("aipro://tab/2"), 2);
        check("deep link tab invalid", Features18.deepLinkTab("aipro://tab/9"), -1);
        check("search exact", Features18.searchScore("工作", "工作", "x"), 100);
        check("search prefix", Features18.searchScore("工", "工作号"), 60);
        check("search contains", Features18.searchScore("作号", "工作号"), 30);
        check("search none", Features18.searchScore("zzz", "工作号"), 0);
        check("truncate", Features18.truncate("a  b   c", 10), "a b c");
        check("days between", Features18.daysBetween(0, 8L * 86400000L), 0);
        check("days between 2", Features18.daysBetween(86400000L, 3L * 86400000L), 2);
        check("percent", Features18.percentOf(1, 4), 25);
        check("percent zero total", Features18.percentOf(1, 0), 0);

        // ---- ProfileIdentity: avatar/name validation regression ----
        // Screenshot regression: MD attachment icon + chat title overwrote
        // a previously correct Muse avatar/name.
        ProfileIdentity.Candidate md = new ProfileIdentity.Candidate();
        md.source = "dom"; md.avatarUrl = "https://muse.ai/assets/file-icon-md.png";
        md.alt = "MD"; md.width = 40; md.height = 40;
        md.naturalWidth = 96; md.naturalHeight = 96; md.circular = true;
        md.inMessage = true; md.inAttachment = true;
        md.context = "div.markdown div.attachment img";
        check("MD attachment icon rejected",
                ProfileIdentity.evaluateAvatar(md).accepted, false);
        ProfileIdentity.Candidate md2 = new ProfileIdentity.Candidate();
        md2.source = "dom"; md2.avatarUrl = "https://cdn.example.com/icons/md.svg";
        md2.alt = "MD"; md2.width = 48; md2.height = 48; md2.inHeader = true;
        check("MD icon rejected even in header",
                ProfileIdentity.evaluateAvatar(md2).accepted, false);
        ProfileIdentity.Candidate pdf = new ProfileIdentity.Candidate();
        pdf.source = "api-user"; pdf.avatarUrl = "https://x/report.pdf";
        pdf.pairedIdentity = true;
        check("PDF url rejected from api", ProfileIdentity.evaluateAvatar(pdf).accepted, false);
        ProfileIdentity.Candidate zip = new ProfileIdentity.Candidate();
        zip.source = "dom"; zip.avatarUrl = "https://x/a.zip?dl=1";
        zip.alt = "archive.zip"; zip.width = 40; zip.height = 40;
        check("ZIP rejected", ProfileIdentity.evaluateAvatar(zip).accepted, false);

        // Real avatar: header, circular, avatar signal.
        ProfileIdentity.Candidate real = new ProfileIdentity.Candidate();
        real.source = "dom"; real.avatarUrl = "https://muse.ai/avatars/u1.png";
        real.alt = "avatar"; real.className = "user-avatar";
        real.width = 32; real.height = 32;
        real.naturalWidth = 128; real.naturalHeight = 128;
        real.circular = true; real.inHeader = true;
        ProfileIdentity.Verdict realV = ProfileIdentity.evaluateAvatar(real);
        check("real header avatar accepted", realV.accepted, true);
        check("real header avatar beats legacy", realV.score > ProfileIdentity.LEGACY_CONFIDENCE, true);
        // API user object, paired.
        ProfileIdentity.Candidate api = new ProfileIdentity.Candidate();
        api.source = "api-user"; api.avatarUrl = "https://x/ava.jpg";
        api.pairedIdentity = true; api.name = "5";
        ProfileIdentity.Verdict apiV = ProfileIdentity.evaluateAvatar(api);
        check("api user avatar accepted", apiV.accepted, true);
        check("api avatar high confidence", apiV.score >= 85, true);

        // Weak-after-good: generic avatar-class image in page body.
        ProfileIdentity.Candidate weak = new ProfileIdentity.Candidate();
        weak.source = "dom"; weak.avatarUrl = "https://x/some-avatar.png";
        weak.className = "avatar"; weak.width = 40; weak.height = 40;
        weak.circular = true;
        ProfileIdentity.Verdict weakV = ProfileIdentity.evaluateAvatar(weak);
        check("weak generic avatar accepted alone", weakV.accepted, true);
        check("weak cannot replace good api avatar",
                ProfileIdentity.canReplace(true, apiV.score, weakV), false);
        check("weak cannot replace legacy cache",
                ProfileIdentity.canReplace(true, 0, weakV), false);
        check("strong repairs legacy cache",
                ProfileIdentity.canReplace(true, 0, realV), true);
        check("equal confidence may refresh",
                ProfileIdentity.canReplace(true, apiV.score, apiV), true);
        check("any accepted fills empty cache",
                ProfileIdentity.canReplace(false, 0, weakV), true);
        check("legacy effective confidence",
                ProfileIdentity.effectiveExistingConfidence(true, 0),
                ProfileIdentity.LEGACY_CONFIDENCE);

        // Placeholder / tiny / non-square / message / conversation list.
        ProfileIdentity.Candidate ph = new ProfileIdentity.Candidate();
        ph.source = "dom"; ph.avatarUrl = "https://x/default-avatar.png";
        ph.width = 40; ph.height = 40; ph.inHeader = true; ph.circular = true;
        check("placeholder rejected", ProfileIdentity.evaluateAvatar(ph).accepted, false);
        ProfileIdentity.Candidate tiny = new ProfileIdentity.Candidate();
        tiny.source = "dom"; tiny.avatarUrl = "https://x/avatar.png";
        tiny.alt = "avatar"; tiny.width = 12; tiny.height = 12; tiny.inHeader = true;
        check("tiny rejected", ProfileIdentity.evaluateAvatar(tiny).accepted, false);
        ProfileIdentity.Candidate tinyNat = new ProfileIdentity.Candidate();
        tinyNat.source = "api-user"; tinyNat.avatarUrl = "https://x/avatar.png";
        tinyNat.naturalWidth = 16; tinyNat.naturalHeight = 16; tinyNat.pairedIdentity = true;
        check("tiny natural rejected", ProfileIdentity.evaluateAvatar(tinyNat).accepted, false);
        ProfileIdentity.Candidate wide = new ProfileIdentity.Candidate();
        wide.source = "dom"; wide.avatarUrl = "https://x/avatar-banner.png";
        wide.alt = "avatar"; wide.width = 160; wide.height = 40; wide.inHeader = true;
        check("non-square rejected", ProfileIdentity.evaluateAvatar(wide).accepted, false);
        ProfileIdentity.Candidate inMsg = new ProfileIdentity.Candidate();
        inMsg.source = "dom"; inMsg.avatarUrl = "https://x/avatar.png";
        inMsg.alt = "avatar"; inMsg.width = 40; inMsg.height = 40;
        inMsg.circular = true; inMsg.inMessage = true;
        check("message-content image rejected",
                ProfileIdentity.evaluateAvatar(inMsg).accepted, false);
        ProfileIdentity.Candidate inConv = new ProfileIdentity.Candidate();
        inConv.source = "dom"; inConv.avatarUrl = "https://x/avatar.png";
        inConv.alt = "avatar"; inConv.width = 40; inConv.height = 40;
        inConv.inConversationList = true;
        check("conversation-list image rejected",
                ProfileIdentity.evaluateAvatar(inConv).accepted, false);
        ProfileIdentity.Candidate og = new ProfileIdentity.Candidate();
        og.source = "og-image"; og.avatarUrl = "https://x/share.png";
        check("og-image rejected", ProfileIdentity.evaluateAvatar(og).accepted, false);
        ProfileIdentity.Candidate perf = new ProfileIdentity.Candidate();
        perf.source = "performance"; perf.avatarUrl = "https://x/user-avatar.png";
        ProfileIdentity.Verdict perfV = ProfileIdentity.evaluateAvatar(perf);
        check("performance avatar low-confidence accepted", perfV.accepted, true);
        check("performance cannot replace legacy",
                ProfileIdentity.canReplace(true, 0, perfV), false);
        check("bitmap tiny rejected", ProfileIdentity.bitmapRejectReason(16, 16) != null, true);
        check("bitmap banner rejected", ProfileIdentity.bitmapRejectReason(400, 100) != null, true);
        check("bitmap square ok", ProfileIdentity.bitmapRejectReason(128, 128), null);

        // Names: chat title must never become the account name.
        java.util.List<String> titles = java.util.Arrays.asList(
                "聊天页加载反馈", "Muse", "新对话");
        ProfileIdentity.NameCandidate chatTitle = new ProfileIdentity.NameCandidate();
        chatTitle.name = "聊天页加载反馈"; chatTitle.source = "dom-nearby";
        check("chat title nearby-text rejected",
                ProfileIdentity.evaluateName(chatTitle, titles).accepted, false);
        ProfileIdentity.NameCandidate titleAsCard = new ProfileIdentity.NameCandidate();
        titleAsCard.name = "聊天页加载反馈"; titleAsCard.source = "status-card";
        check("chat title rejected vs page titles",
                ProfileIdentity.evaluateName(titleAsCard, titles).accepted, false);
        ProfileIdentity.NameCandidate heading = new ProfileIdentity.NameCandidate();
        heading.name = "如何学习英语"; heading.source = "heading";
        check("heading name rejected",
                ProfileIdentity.evaluateName(heading, titles).accepted, false);
        ProfileIdentity.NameCandidate realName = new ProfileIdentity.NameCandidate();
        realName.name = "5"; realName.source = "api-user";
        realName.pairedIdentity = true; realName.nameKind = "display";
        ProfileIdentity.Verdict realNameV = ProfileIdentity.evaluateName(realName, titles);
        check("real api name accepted", realNameV.accepted, true);
        check("real name repairs legacy chat title",
                ProfileIdentity.canReplace(true, 0, realNameV), true);
        ProfileIdentity.NameCandidate headerName = new ProfileIdentity.NameCandidate();
        headerName.name = "小明"; headerName.source = "dom-header-name";
        check("header name beats legacy",
                ProfileIdentity.canReplace(true, 0,
                        ProfileIdentity.evaluateName(headerName, titles)), true);
        ProfileIdentity.NameCandidate weakName = new ProfileIdentity.NameCandidate();
        weakName.name = "alice_01"; weakName.source = "api-user";
        weakName.nameKind = "username";
        check("username cannot replace good display name",
                ProfileIdentity.canReplace(true, realNameV.score,
                        ProfileIdentity.evaluateName(weakName, titles)), false);
        ProfileIdentity.NameCandidate emailName = new ProfileIdentity.NameCandidate();
        emailName.name = "a@example.com"; emailName.source = "api-user";
        check("email name rejected",
                ProfileIdentity.evaluateName(emailName, titles).accepted, false);
        ProfileIdentity.NameCandidate genericName = new ProfileIdentity.NameCandidate();
        genericName.name = "设置"; genericName.source = "dom-profile-card";
        check("generic name rejected",
                ProfileIdentity.evaluateName(genericName, titles).accepted, false);
        ProfileIdentity.NameCandidate sentenceName = new ProfileIdentity.NameCandidate();
        sentenceName.name = "请帮我写一首诗，谢谢。"; sentenceName.source = "api-user";
        check("sentence name rejected",
                ProfileIdentity.evaluateName(sentenceName, titles).accepted, false);
        ProfileIdentity.NameCandidate fileName = new ProfileIdentity.NameCandidate();
        fileName.name = "报告.md"; fileName.source = "api-user";
        check("filename name rejected",
                ProfileIdentity.evaluateName(fileName, titles).accepted, false);

        // Login-state sync (SessionSync)
        check("session first apply", SessionSync.shouldApply(0, 100), true);
        check("session newer wins", SessionSync.shouldApply(100, 200), true);
        check("session older skipped", SessionSync.shouldApply(200, 100), false);
        check("session equal skipped", SessionSync.shouldApply(200, 200), false);
        check("session zero remote skipped", SessionSync.shouldApply(0, 0), false);
        java.util.Map<String, String> pairs =
                SessionSync.parseCookiePairs("SID=abc; HSID=x=y; empty=; =bad; NID=123");
        check("cookie pairs size", pairs.size(), 3);
        check("cookie pair eq in value", pairs.get("HSID"), "x=y");
        check("cookie pairs null", SessionSync.parseCookiePairs(null).size(), 0);
        java.util.List<String> allowed = java.util.Arrays.asList(
                ".gemini.google.com", ".google.com");
        check("domain subdomain ok",
                SessionSync.domainAllowed(".accounts.google.com", allowed), true);
        check("domain exact ok",
                SessionSync.domainAllowed("google.com", allowed), true);
        check("domain evil rejected",
                SessionSync.domainAllowed(".evilgoogle.com", allowed), false);
        check("domain path rejected",
                SessionSync.domainAllowed("google.com/x", allowed), false);
        check("extra domains gemini",
                SessionSync.extraDomains("gemini").contains(".google.com"), true);
        String setStr = SessionSync.cookieSetString("SID", "v", ".google.com",
                "/", 1893456000L, true, true, "lax");
        check("set-cookie attrs", setStr.contains("Domain=.google.com")
                && setStr.contains("Secure") && setStr.contains("HttpOnly")
                && setStr.contains("SameSite=Lax")
                && setStr.contains("Expires="), true);
        check("samesite none needs secure", SessionSync.cookieSetString(
                "a", "b", ".x.com", "/", 0, false, false, "no_restriction")
                .contains("SameSite"), false);
        java.util.List<String[]> c1 = java.util.Arrays.asList(
                new String[]{"b", "2", ".x.com", "/"},
                new String[]{"a", "1", ".x.com", "/"});
        java.util.List<String[]> c2 = java.util.Arrays.asList(
                new String[]{"a", "1", ".x.com", "/"},
                new String[]{"b", "2", ".x.com", "/"});
        check("canonical order-free",
                SessionSync.canonical(c1), SessionSync.canonical(c2));
        check("hash changes with value",
                SessionSync.sha256Hex(SessionSync.canonical(c1)).equals(
                        SessionSync.sha256Hex("other")), false);

        // Window insets (InsetMath): IME inset already spans the nav
        // bar, so clearance is max(nav, ime), never nav+ime.
        check("inset gesture nav only", InsetMath.bottomBarExtra(48, 0), 48);
        check("inset keyboard covers nav", InsetMath.bottomBarExtra(48, 900), 0);
        check("inset ime below nav", InsetMath.bottomBarExtra(144, 100), 44);
        check("inset none", InsetMath.bottomBarExtra(0, 0), 0);
        check("inset negative clamped", InsetMath.bottomBarExtra(-5, -1), 0);
        check("sheet nav padding", InsetMath.sheetBottomPadding(72, 144, 0), 216);
        check("sheet ime padding", InsetMath.sheetBottomPadding(72, 144, 900), 972);
        check("sheet no inset", InsetMath.sheetBottomPadding(0, 0, 0), 0);
        // Floating capsule nav clearance: capsule + gap + extra + breath.
        check("capsule clearance gesture",
                InsetMath.capsuleClearance(192, 30, 72, 48), 342);
        check("capsule clearance keyboard",
                InsetMath.capsuleClearance(192, 30, 0, 48), 270);
        check("capsule clearance clamped",
                InsetMath.capsuleClearance(-1, -1, -1, -1), 0);
        // IME animation translation: layout keeps start padding, the
        // screen rides the keyboard by translation only (no per-frame
        // WebView resize); settled state is translation 0.
        check("ime open mid", InsetMath.imeTranslationY(0, 450), -450);
        check("ime open done", InsetMath.imeTranslationY(0, 900), -900);
        check("ime close mid", InsetMath.imeTranslationY(900, 450), 450);
        check("ime close done", InsetMath.imeTranslationY(900, 0), 900);
        check("ime settled", InsetMath.imeTranslationY(900, 900), 0);
        check("ime negative clamped", InsetMath.imeTranslationY(-5, -1), 0);

        // WebView identity consistency (WebCompat)
        String wvUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) "
                + "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 "
                + "Chrome/131.0.6778.39 Mobile Safari/537.36";
        check("mobile ua strips wv+Version", WebCompat.mobileUa(wvUa, "14"),
                "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A) "
                + "AppleWebKit/537.36 (KHTML, like Gecko) "
                + "Chrome/131.0.6778.39 Mobile Safari/537.36");
        check("desktop ua uses real chrome version", WebCompat.desktopUa(wvUa),
                "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                + "(KHTML, like Gecko) Chrome/131.0.6778.39 Safari/537.36");
        check("chrome major", WebCompat.chromeMajor(wvUa), "131");
        check("chrome version fallback", WebCompat.chromeVersion("junk"),
                "126.0.0.0");
        check("verification host cf",
                WebCompat.isVerificationHost("challenges.cloudflare.com"), true);
        check("verification host hcaptcha sub",
                WebCompat.isVerificationHost("newassets.hcaptcha.com"), true);
        check("verification host hark no",
                WebCompat.isVerificationHost("hark.com"), false);

        // ---- 1.9.0 clean-UA audit + Google block + quota probe ----
        String oemUa = "Mozilla/5.0 (Linux; Android 13; SM-S918B Build/TP1A; wv; "
                + "cc.musedesk.android) AppleWebKit/537.36 (KHTML, like Gecko) "
                + "Version/4.0 Chrome/120.0.6099.43 Mobile Safari/537.36 "
                + "AiPro/1.9.0";
        check("oem ua rebuilt clean", WebCompat.mobileUa(oemUa, "13"),
                "Mozilla/5.0 (Linux; Android 13; SM-S918B Build/TP1A) "
                + "AppleWebKit/537.36 (KHTML, like Gecko) "
                + "Chrome/120.0.6099.43 Mobile Safari/537.36");
        check("clean ua has no markers",
                WebCompat.hasEmbeddedMarkers(WebCompat.mobileUa(oemUa, "13")),
                false);
        check("desktop ua has no markers",
                WebCompat.hasEmbeddedMarkers(WebCompat.desktopUa(oemUa)), false);
        check("wv ua flagged", WebCompat.hasEmbeddedMarkers(oemUa), true);
        check("app token flagged", WebCompat.hasEmbeddedMarkers(
                WebCompat.mobileUa(wvUa, "14") + " SomeApp/2.0"), true);
        check("brands include google chrome",
                WebCompat.brands(wvUa)[1][0], "Google Chrome");
        check("brands version matches ua",
                WebCompat.brands(wvUa)[1][2], "131.0.6778.39");
        check("platform version shape", WebCompat.platformVersion("14"),
                "14.0.0");
        check("platform version dotted", WebCompat.platformVersion("14.1"),
                "14.1.0");
        check("google auth host",
                WebCompat.isGoogleAuthHost("accounts.google.com"), true);
        check("google auth host jp",
                WebCompat.isGoogleAuthHost("accounts.google.co.jp"), true);
        check("gemini host not auth",
                WebCompat.isGoogleAuthHost("gemini.google.com"), false);
        check("google block zh",
                WebCompat.googleBlockReason(
                        "https://accounts.google.com/v3/signin/identifier",
                        "登录", "此浏览器或应用可能不安全，请尝试使用其他浏览器"),
                "google_block_page");
        check("google block disallowed url",
                WebCompat.googleBlockReason(
                        "https://accounts.google.com/signin/oauth/error"
                                + "?authError=disallowed_useragent",
                        "", ""),
                "disallowed_useragent");
        check("normal google login no block",
                WebCompat.googleBlockReason(
                        "https://accounts.google.com/v3/signin/identifier",
                        "登录 - Google 账号", "使用您的 Google 账号登录 邮箱或电话号码"),
                null);
        check("block phrase off google host no block",
                WebCompat.googleBlockReason("https://hark.com/login",
                        "", "此浏览器或应用可能不安全"),
                null);
        check("quota subtitle never",
                QuotaProbe.subtitle("", "", "", 0, 1000),
                "额度未知 · 正在后台检测");
        check("quota subtitle not logged in",
                QuotaProbe.subtitle("", "", QuotaProbe.NOT_LOGGED_IN, 5, 1000),
                "额度未知 · 未登录，登录后检测");
        check("quota subtitle no signal",
                QuotaProbe.subtitle("", "", QuotaProbe.NO_SIGNAL, 5, 1000),
                "额度未知 · 页面未提供额度数据");
        check("quota subtitle probe error",
                QuotaProbe.subtitle("", "", QuotaProbe.PROBE_ERROR, 5, 1000),
                "额度未知 · 检测失败，后台重试中");
        check("quota subtitle label+reset",
                QuotaProbe.subtitle("剩余 40%", "1月1日 周四 09:00 重置",
                        QuotaProbe.OK, 1000, 2000),
                "剩余 40% · 1月1日 周四 09:00 重置");
        check("quota subtitle stale",
                QuotaProbe.subtitle("剩余 40%", "", QuotaProbe.OK,
                        1, QuotaProbe.STALE_MS + 2).contains("已过期"), true);
        check("quota retry no_signal", QuotaProbe.shouldRetry(
                QuotaProbe.NO_SIGNAL, 0), true);
        check("quota retry bounded", QuotaProbe.shouldRetry(
                QuotaProbe.NO_SIGNAL, QuotaProbe.MAX_ATTEMPTS - 1), false);
        check("quota no retry when ok",
                QuotaProbe.shouldRetry(QuotaProbe.OK, 0), false);
        check("quota warning low percent",
                QuotaProbe.isWarning("剩余 12%（已用 88%）"), true);
        check("quota warning boundary 20",
                QuotaProbe.isWarning("今日剩余 20%"), true);
        check("quota warning healthy",
                QuotaProbe.isWarning("剩余 63%（已用 38%）"), false);
        check("quota warning exhausted",
                QuotaProbe.isWarning("已用尽"), true);
        check("quota warning unknown not guessed",
                QuotaProbe.isWarning("") || QuotaProbe.isWarning(null)
                        || QuotaProbe.isWarning("额度充足"), false);
        check("quota endpoints chatgpt platform first",
                QuotaProbe.endpointsFor("chatgpt")[0], "/backend-api/me");
        check("quota endpoints include desktop generic",
                java.util.Arrays.asList(QuotaProbe.endpointsFor("claude"))
                        .contains("/api/usage"), true);
        check("quota endpoints gemini none",
                QuotaProbe.endpointsFor("gemini").length, 0);
        // Social platforms (2.3.0): no quota probe/endpoints, ever.
        for (String social : new String[]{"tiktok", "whatsapp",
                "telegram", "instagram", "facebook", "x"}) {
            check("social platform " + social,
                    QuotaProbe.isSocialPlatform(social), true);
            check("social no quota endpoints " + social,
                    QuotaProbe.endpointsFor(social).length, 0);
        }
        check("ai not social",
                QuotaProbe.isSocialPlatform("muse")
                        || QuotaProbe.isSocialPlatform("chatgpt")
                        || QuotaProbe.isSocialPlatform("custom")
                        || QuotaProbe.isSocialPlatform(null), false);
        // Social cookie domains: cross-domain login + web.* parents.
        check("whatsapp parent cookie domain",
                SessionSync.extraDomains("whatsapp")
                        .contains(".whatsapp.com"), true);
        check("telegram parent + t.me cookie domains",
                SessionSync.extraDomains("telegram")
                        .contains(".telegram.org")
                        && SessionSync.extraDomains("telegram")
                                .contains(".t.me"), true);
        check("facebook messenger/meta cookie domains",
                SessionSync.extraDomains("facebook")
                        .contains(".messenger.com")
                        && SessionSync.extraDomains("facebook")
                                .contains(".meta.com"), true);
        check("instagram meta cookie domain",
                SessionSync.extraDomains("instagram")
                        .contains(".meta.com"), true);
        check("x twitter cookie domain",
                SessionSync.extraDomains("x")
                        .contains(".twitter.com"), true);
        check("quota label hark windows accepted",
                QuotaProbe.isQuotaLabel(
                        "额度池剩余 20%（已用 80/100） · 今日剩余 70%（已用 3/10）"),
                true);
        check("quota label hook muse accepted",
                QuotaProbe.isQuotaLabel(
                        "剩余 37%（已用 63%） · 12月20日 周日 00:00 重置 · 附加 剩余 5%"),
                true);
        check("quota label chat preview still rejected",
                QuotaProbe.isQuotaLabel("11:23 用户消息：额度还是不行"),
                false);
        check("quota hook supports muse/hark only",
                QuotaHook.supports("muse") && QuotaHook.supports("hark")
                        && !QuotaHook.supports("gemini"), true);
        check("quota hook script shape",
                QuotaHook.SCRIPT.contains("__muse_cached_quota__")
                        && QuotaHook.SCRIPT.contains("percentUsed")
                        && QuotaHook.SCRIPT.contains("__aiproTriggerQuota")
                        && QuotaHook.SCRIPT.contains("AiProBridge.quotaResult"),
                true);
        check("quota script reports diag",
                QuotaProbe.probeScript("muse").contains("AiProBridge.quotaResult")
                        && QuotaProbe.probeScript("muse")
                                .contains("fetchSubscriptionAction"), true);
        check("quota diagnostics no signal",
                QuotaProbe.diagnosticsLine("", "", QuotaProbe.NO_SIGNAL,
                        "", "尝试接口 10 个", "12-13 03:00"),
                "未检出（页面未提供额度数据） · 尝试接口 10 个 · 检测于 12-13 03:00");
        check("quota diagnostics ok source",
                QuotaProbe.diagnosticsLine("剩余 40%", "",
                        QuotaProbe.OK, "subscription", "", ""),
                "剩余 40%（来源：订阅用量接口）");

        // ---- 1.9.1 native quota (Cookie-direct HTTP) ----
        check("native supports muse/hark only",
                NativeQuota.supports("muse") && NativeQuota.supports("hark")
                        && !NativeQuota.supports("chatgpt"), true);
        check("native cookie merge dedupe",
                NativeQuota.mergeCookieHeaders("a=1; b=2", "b=3; c=4"),
                "a=1; b=2; c=4");
        check("native cookie merge junk",
                NativeQuota.mergeCookieHeaders(null, "nope; =x; d="), "");
        check("native cookie count",
                NativeQuota.cookieCount("a=1; b=2"), 2);
        StringBuilder html = new StringBuilder();
        for (int i = 0; i < 20; i++) {
            html.append("<script src=\"/_next/static/chunks/c")
                    .append(i).append(".js\"></script>");
        }
        check("native chunks first 12",
                NativeQuota.extractNextStaticChunks(
                        html.toString(), "https://muse.ai", 12).size(),
                12);
        String actionId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        String otherId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        StringBuilder chunk = new StringBuilder(
                "createServerReference(\"" + otherId + "\",callServer)");
        for (int i = 0; i < 3000; i++) chunk.append('x');
        chunk.append("fetchSubscriptionAction=createServerReference(\"")
                .append(actionId).append("\",callServer)");
        check("native action id near name",
                NativeQuota.extractFetchSubscriptionActionId(
                        java.util.Collections.singletonList(chunk.toString())),
                actionId);
        check("native action id never guesses",
                NativeQuota.extractFetchSubscriptionActionId(
                        java.util.Collections.singletonList(
                                "createServerReference(\"" + otherId
                                        + "\",callServer)")),
                null);
        String museLabel = NativeQuota.parseMuseSubscriptionRsc(
                "1:{\"subscription\":{\"usage\":{\"percentUsed\":37.5,"
                        + "\"resetsAt\":\"2026-12-20T00:00:00Z\","
                        + "\"topup\":{\"label\":\"$5.00\"}}}}");
        check("native muse rsc label",
                museLabel.startsWith("剩余 63%（已用 38%）")
                        && museLabel.contains("重置")
                        && museLabel.contains("附加 $5.00"), true);
        check("native muse rsc empty",
                NativeQuota.parseMuseSubscriptionRsc("0:{\"hello\":1}"), "");
        String harkLabel = NativeQuota.parseHarkBillingSummary(
                "{\"daily\":{\"used\":20,\"limit\":100},"
                        + "\"pool\":{\"used\":900,\"limit\":1000},"
                        + "\"dailyResetsAt\":\"2026-12-14T00:00:00Z\","
                        + "\"poolResetsAt\":\"2027-01-01T00:00:00Z\"}");
        check("native hark billing tighter first",
                harkLabel.startsWith("额度池剩余 10%（已用 900/1000）")
                        && harkLabel.contains("今日剩余 80%（已用 20/100）")
                        && harkLabel.contains("重置"), true);
        check("native hark flat envelope",
                NativeQuota.parseHarkBillingSummary(
                        "{\"data\":{\"dailyUsed\":5,\"dailyLimit\":50}}")
                        .startsWith("今日剩余 90%"), true);
        check("native hark plan only no label",
                NativeQuota.parseHarkBillingSummary("{\"plan\":\"pro\"}"), "");
        // 1.9.3 叠号 alignment: known action id, headers, no-percent
        check("native default action id",
                NativeQuota.DEFAULT_MUSE_SUB_ACTION_ID.length(), 42);
        check("native muse headers origin",
                NativeQuota.museHeaders().get("Origin"),
                "https://muse.ai");
        check("native hark headers origin",
                NativeQuota.harkHeaders().get("Origin"),
                "https://app.hark.com");
        String diehaoChunk = "createServerReference(\""
                + actionId + "\",callServer);export{fetchSubscriptionAction}";
        check("native action id diehao shape",
                NativeQuota.extractFetchSubscriptionActionId(
                        java.util.Collections.singletonList(diehaoChunk)),
                actionId);
        check("native muse unlimited",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"state\":\"UNLIMITED\"}}}"),
                "无限额度");
        check("native muse depleted",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"quotaStatus\":\"DEPLETED\"}}}"),
                "已用尽");
        String topupLabel = NativeQuota.parseMuseSubscriptionRsc(
                "1:{\"subscription\":{\"usage\":{\"state\":\"ACTIVE\","
                        + "\"percentUsed\":42.4,\"quotaStatus\":\"NORMAL\"},"
                        + "\"topupBalance\":30,\"topupTotal\":100}}");
        check("native muse topup numeric",
                topupLabel.startsWith("剩余 58%")
                        && topupLabel.contains("附加 剩余 30/100"), true);
        // 1.9.5: healthy usage state, diehao meters shape, desktop UA
        check("native muse active no percent",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"state\":\"ACTIVE\","
                                + "\"quotaStatus\":\"NORMAL\"}}}"),
                "额度充足");
        check("native hark meters shape",
                NativeQuota.parseHarkBillingSummary(
                        "{\"meters\":{\"harkTokens\":{\"dailyUsed\":25,"
                                + "\"dailyLimit\":100,\"poolUsed\":100,"
                                + "\"poolLimit\":1000,"
                                + "\"dailyResetsAt\":\"2026-12-14T00:00:00Z\"}}}") 
                        .startsWith("今日剩余 75%（已用 25/100）"),
                true);
        check("native chrome ua desktop",
                NativeQuota.CHROME_UA.contains("Macintosh")
                        && NativeQuota.CHROME_UA.contains("Chrome/136")
                        && !NativeQuota.CHROME_UA.contains("Android"), true);
        check("native quota source label",
                QuotaProbe.diagnosticsLine("剩余 40%", "",
                        QuotaProbe.OK, "native", "", ""),
                "剩余 40%（来源：原生接口（Cookie 直连））");
        check("native hark page fallback endpoint",
                QuotaProbe.endpointsFor("hark")[0], "/api/billing/summary");

        // ---- quota P1 fixes: freshness / placeholder / scope ----
        check("placeholder detected",
                QuotaProbe.isPlaceholder("额度充足")
                        && !QuotaProbe.isPlaceholder("剩余 40%"), true);
        check("real percent detected",
                QuotaProbe.hasRealPercent("剩余 40%（已用 60%）")
                        && !QuotaProbe.hasRealPercent("额度充足"), true);
        check("placeholder never overwrites real percent",
                QuotaProbe.placeholderWouldOverwrite(
                        "剩余 40%", "额度充足"), true);
        check("placeholder may replace placeholder",
                QuotaProbe.placeholderWouldOverwrite(
                        "额度充足", "额度充足"), false);
        check("remote empty never wipes local",
                QuotaProbe.remoteShouldApply("剩余 40%", 1000,
                        "", 2000, 3000), false);
        check("remote placeholder never overwrites real",
                QuotaProbe.remoteShouldApply("剩余 40%", 1000,
                        "额度充足", 2000, 3000), false);
        check("remote newer real applies",
                QuotaProbe.remoteShouldApply("剩余 40%", 1000,
                        "剩余 30%", 2000, 3000), true);
        check("remote older dropped",
                QuotaProbe.remoteShouldApply("剩余 40%", 2000,
                        "剩余 30%", 1000, 3000), false);
        check("remote future dropped",
                QuotaProbe.remoteShouldApply("", 0,
                        "剩余 30%", 3000 + 11 * 60_000L, 3000), false);
        check("subtitle unchecked label expired",
                QuotaProbe.subtitle("剩余 40%", "", QuotaProbe.OK,
                        0, 5000).contains("已过期"), true);
        check("subtitle quota only despite login reason",
                QuotaProbe.subtitle("剩余 40%", "",
                        QuotaProbe.NOT_LOGGED_IN, 4000, 5000),
                "剩余 40%");
        check("cookie merge entry domain wins",
                NativeQuota.mergeCookieHeaders(
                        "session=entry; a=1", "session=meta; b=2"),
                "session=entry; a=1; b=2");
        check("cookie names no values",
                NativeQuota.cookieNames("session=secret; a=1")
                        .toString(), "[session, a]");
        check("muse allowed auth domains",
                SessionSync.extraDomains("muse").contains(".meta.ai")
                        && SessionSync.extraDomains("muse")
                                .contains(".facebook.com")
                        && SessionSync.extraDomains("muse")
                                .contains(".apple.com")
                        && SessionSync.extraDomains("metaai")
                                .contains(".meta.ai"), true);
        check("muse parse usage scope only percent outside ignored",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"percentUsed\":99,"
                                + "\"usage\":{\"state\":\"ACTIVE\"}}}")
                        , "额度充足");
        check("muse parse no usage no label",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"percentUsed\":10}}"),
                "");
        check("muse parse state outside usage ignored",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"state\":\"UNLIMITED\",\"subscription\":"
                                + "{\"usage\":{\"percentUsed\":25}}}"),
                "剩余 75%（已用 25%）");
        check("muse parse percent clamp over 100",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"percentUsed\":137}}}"),
                "剩余 0%（已用 100%）");
        String topupRow = NativeQuota.parseMuseSubscriptionRsc(
                "1:{\"subscription\":{\"usage\":{\"percentUsed\":50},"
                        + "\"topupRowValueLabel\":\"$3.00 left\"}}");
        check("muse topupRowValueLabel",
                topupRow.startsWith("剩余 50%")
                        && topupRow.contains("附加 $3.00 left"), true);
        check("auth ok strict true",
                NativeQuota.museAuthOk("{\"ok\":true}"), true);
        check("auth ok strict nested false",
                NativeQuota.museAuthOk(
                        "{\"ok\":false,\"x\":{\"ok\":true}}"), false);
        check("auth ok strict quoted text",
                NativeQuota.museAuthOk(
                        "{\"msg\":\"\\\"ok\\\":true\"}"), false);
        check("hark session strict user",
                NativeQuota.harkSessionLoggedIn(
                        "{\"user\":{\"id\":\"1\"}}"), true);
        check("hark session strict null user",
                NativeQuota.harkSessionLoggedIn("{\"user\":null}"),
                false);
        check("hark session strict nested only",
                NativeQuota.harkSessionLoggedIn(
                        "{\"data\":{\"user\":{\"id\":\"1\"}}}"),
                false);
        check("redirect strip cookie cross host",
                NativeQuota.stripCookieOnRedirect(
                        "https://muse.ai/", "https://meta.com/"),
                true);
        check("redirect keep cookie same host",
                NativeQuota.stripCookieOnRedirect(
                        "https://muse.ai/a", "https://muse.ai/b"),
                false);
        check("redirect strip cookie downgrade",
                NativeQuota.stripCookieOnRedirect(
                        "https://muse.ai/", "http://muse.ai/"),
                true);
        check("redirect statuses",
                NativeQuota.isRedirectStatus(302)
                        && NativeQuota.isRedirectStatus(307)
                        && !NativeQuota.isRedirectStatus(403), true);
        NativeQuota.clearCachedActionId();
        NativeQuota.noteActionResult("discovered-id", "");
        check("action id not cached on failure",
                NativeQuota.cachedActionId(), null);
        NativeQuota.noteActionResult("discovered-id", "剩余 40%");
        check("action id cached after verified success",
                NativeQuota.cachedActionId(), "discovered-id");
        NativeQuota.noteActionResult("other-id", "");
        check("action id other failure keeps cache",
                NativeQuota.cachedActionId(), "discovered-id");
        NativeQuota.noteActionResult("discovered-id", "");
        check("action id invalidated on failure",
                NativeQuota.cachedActionId(), null);
        NativeQuota.noteActionResult(
                NativeQuota.DEFAULT_MUSE_SUB_ACTION_ID, "剩余 40%");
        check("default action id never cached",
                NativeQuota.cachedActionId(), null);
        String probe = QuotaProbe.probeScript("muse");
        check("probe always muse action post root",
                probe.contains("fetch('/',{method:'POST'")
                        && probe.contains("includeAgreement")
                        && !probe.contains("payloads.length===0")
                        && probe.contains(
                                "delete window.__aiproQuotaActionId")
                        && probe.contains("topupRowValueLabel"), true);

        // ---- 1.8.9 QA regressions ----
        check("zoom below range steps in", Features18.zoomStep(0, 1), 75);
        check("zoom below range down stays", Features18.zoomStep(60, -1), 75);
        check("zoom above range steps in", Features18.zoomStep(999, -1), 200);
        check("zoom between up", Features18.zoomStep(95, 1), 100);
        check("zoom between down", Features18.zoomStep(95, -1), 90);
        check("compare null names", Integer.signum(Features18.compareAccounts(1,
                false, 0, null, null, 0, false, 0, "a", "Muse", 0)), -1);
        check("deep link tab query", Features18.deepLinkTab("aipro://tab/2?x=1"), 2);
        check("deep link tab case", Features18.deepLinkTab("AIPRO://TAB/1"), 1);
        check("deep link account case scheme",
                Features18.deepLinkAccountId("AIPRO://account/abc"), "abc");
        check("truncate surrogate", Features18.truncate("a\uD83D\uDE00b", 2), "a…");
        check("truncate zero", Features18.truncate("abc", 0), "");
        check("percent clamp", Features18.percentOf(10, 4), 100);
        check("percent negative", Features18.percentOf(-1, 4), 0);
        check("join tags null", Features18.joinTags(null), "");
        check("template empty var", Features18.templateVars("{{}} {{x}}").toString(), "[x]");
        check("version overflow component",
                Integer.signum(VersionCompare.compare("1.9999999999.0", "1.8.8")), 1);
        check("login next null state",
                LoginState.next(null, LoginState.Event.CHECK_STARTED),
                LoginState.State.CHECKING);
        check("login next null event",
                LoginState.next(LoginState.State.SYNCED, null),
                LoginState.State.SYNCED);
        check("login url uppercase scheme",
                LoginState.isLoginUrl("chatgpt", "HTTPS://auth.openai.com/login"), true);
        check("verification host trailing dot",
                WebCompat.isVerificationHost("challenges.cloudflare.com."), true);
        check("domain allowed null list",
                SessionSync.domainAllowed(".google.com", null), false);
        check("canonical null", SessionSync.canonical(null), "");
        java.util.List<String[]> shortRow = new java.util.ArrayList<>();
        shortRow.add(new String[]{"a"});
        check("canonical short row", SessionSync.canonical(shortRow), "");
        String injected = SessionSync.cookieSetString("SID", "v; Domain=.evil.com",
                ".google.com", "/; Domain=.evil.com", 1893456000L, true, true, "lax");
        check("cookie value injection stripped",
                injected.contains("; Domain=.evil.com"), false);
        check("cookie bad domain dropped",
                SessionSync.cookieSetString("a", "b", "evil.com/x", "/", 0,
                        true, false, "").contains("Domain="), false);
        check("sanitize cookie field",
                SessionSync.sanitizeCookieField(" a;b\r\nc "), "abc");
        ProfileIdentity.Candidate jsUrl = new ProfileIdentity.Candidate();
        jsUrl.source = "api-user"; jsUrl.avatarUrl = "javascript:alert(1)";
        jsUrl.pairedIdentity = true;
        check("javascript avatar rejected",
                ProfileIdentity.evaluateAvatar(jsUrl).accepted, false);
        ProfileIdentity.Candidate blobUrl = new ProfileIdentity.Candidate();
        blobUrl.source = "dom"; blobUrl.avatarUrl = "blob:https://x/1";
        blobUrl.alt = "avatar"; blobUrl.width = 40; blobUrl.height = 40;
        blobUrl.inHeader = true; blobUrl.circular = true;
        check("blob avatar without data rejected",
                ProfileIdentity.evaluateAvatar(blobUrl).accepted, false);
        ProfileIdentity.NameCandidate bidi = new ProfileIdentity.NameCandidate();
        bidi.name = "abc\u202Edef"; bidi.source = "api-user";
        check("bidi name rejected",
                ProfileIdentity.evaluateName(bidi, titles).accepted, false);
        // DST: 2026-03-08 spring forward in America/New_York; label uses
        // the default zone, so only assert no crash + sane label here.
        check("time future", TimeFormat.label(nowMs + 3600_000L, nowMs).length() > 0, true);

        // ---- MaamImport （叠号 .maam) ----
        // Cross-implementation fixture: envelope fields generated with
        // Node crypto straight from the upstream spec (PBKDF2-HMAC-SHA256
        // 120k, AES-256-GCM, salt/nonce fixed), passphrase "pass1234".
        String maamPlain = MaamImport.decrypt(
                "MDEyMzQ1Njc4OWFiY2RlZg==", "MDEyMzQ1Njc4OWFi",
                "WCRVBa7tJKiMjqDvWkGzvMV3xGuvsrDW/BRx5+uBmYZdsm7H76oKn4g6d0QAgTjFFYyoxYOSRXzgrNWJi7e5N1OuyhXobImia4W8YzshhDDVL1ZQpURVmV2QkcEoDSBG1s0P+tNie/r5OIMcUtILROs=",
                120_000, "  pass1234  ");
        check("maam spec fixture decrypts",
                maamPlain.contains("fixture@example.com"), true);
        boolean maamWrongThrew = false;
        try {
            MaamImport.decrypt("MDEyMzQ1Njc4OWFiY2RlZg==", "MDEyMzQ1Njc4OWFi",
                    "WCRVBa7tJKiMjqDvWkGzvMV3xGuvsrDW/BRx5+uBmYZdsm7H76oKn4g6d0QAgTjFFYyoxYOSRXzgrNWJi7e5N1OuyhXobImia4W8YzshhDDVL1ZQpURVmV2QkcEoDSBG1s0P+tNie/r5OIMcUtILROs=",
                    120_000, "wrong999");
        } catch (IllegalArgumentException e) { maamWrongThrew = true; }
        check("maam wrong passphrase rejected", maamWrongThrew, true);
        try {
            String[] env = MaamImport.encryptForFixture(
                    "{\"accounts\":[]}", "correct horse");
            check("maam encrypt/decrypt roundtrip",
                    MaamImport.decrypt(env[0], env[1], env[2], 120_000,
                            "correct horse"),
                    "{\"accounts\":[]}");
        } catch (Exception e) {
            check("maam encrypt/decrypt roundtrip", "threw " + e, "ok");
        }
        check("maam account id deterministic",
                MaamImport.accountId("muse", "11111111-1111-4111-8111-111111111111"),
                "maam-muse-11111111-1111-4111-8111-111111111111");
        check("maam xiaodou maps to doubao",
                MaamImport.platformFor("xiaodou", "")[0], "doubao");
        check("maam dot maps to chatgpt dots",
                MaamImport.platformFor("dot", "")[1],
                "https://chatgpt.com/dots");
        check("maam cue maps to custom site",
                MaamImport.platformFor("cue", "")[0], "custom");
        check("maam custom provider entry",
                MaamImport.platformFor("custom-mytool",
                        "https://mytool.example.com/chat")[1],
                "https://mytool.example.com/chat");
        check("maam custom provider bad entry skipped",
                MaamImport.platformFor("custom-mytool", "javascript:x"), null);
        check("maam api provider skipped",
                MaamImport.platformFor("api", ""), null);
        check("maam usable proxy http",
                MaamImport.isUsableProxy("http://127.0.0.1:8080"), true);
        check("maam vmess proxy unusable",
                MaamImport.isUsableProxy("vmess://node"), false);


        // ---- 1.9.2 maam tolerant shapes ----
        String snake = "{\"schema_version\":1,\"accounts\":["
                + "{\"provider_id\":\"muse\",\"uuid\":\"u-9\","
                + "\"alias\":\"A\",\"proxy_url\":\"http://127.0.0.1:8080\"}],"
                + "\"account_cookies\":{\"muse:u-9\":[{\"name\":\"sid\","
                + "\"value\":\"v\",\"domain\":\".muse.ai\","
                + "\"http_only\":true,\"same_site\":\"lax\","
                + "\"max_age_secs\":60}]},"
                + "\"group_chats\":[{\"id\":\"g1\",\"name\":\"G\","
                + "\"shared_context\":\"ctx\"}],"
                + "\"prompt_templates\":[{\"id\":\"p1\",\"title\":\"T\","
                + "\"content\":\"C\"}]}";
        check("maam snake looksLike", MaamImport.looksLikeMaam(snake), true);
        String snakeOut = MaamImport.resolvePayloadJson(snake, "");
        check("maam snake providerId",
                snakeOut.contains("\"providerId\":\"muse\""), true);
        check("maam snake cookies camel",
                snakeOut.contains("\"accountCookies\"")
                        && snakeOut.contains("\"httpOnly\":true")
                        && snakeOut.contains("\"maxAgeSecs\":60"), true);
        check("maam snake groups/prompts camel",
                snakeOut.contains("\"groupChats\"")
                        && snakeOut.contains("\"promptTemplates\""), true);
        for (String key : new String[]{"data", "payload", "bundle",
                "content", "result", "value"}) {
            String wrapped = "{\"" + key + "\":" + snake + "}";
            check("maam wrapper " + key,
                    MaamImport.resolvePayloadJson(wrapped, "")
                            .contains("\"providerId\":\"muse\""), true);
        }
        String stringified = "{\"data\":\""
                + snake.replace("\\", "\\\\").replace("\"", "\\\"")
                + "\"}";
        check("maam stringified payload",
                MaamImport.resolvePayloadJson(stringified, "")
                        .contains("\"providerId\":\"muse\""), true);
        String rootArray = "[{\"providerId\":\"muse\",\"uuid\":\"u-1\"},"
                + "{\"provider_id\":\"hark\",\"uuid\":\"u-2\"}]";
        check("maam root array",
                MaamImport.resolvePayloadJson(rootArray, "")
                        .contains("\"providerId\":\"hark\""), true);
        String mapShape = "{\"accounts\":{\"muse:u-1\":{\"alias\":\"A\"},"
                + "\"u-2\":{\"providerId\":\"hark\",\"alias\":\"B\"}}}";
        String mapOut = MaamImport.resolvePayloadJson(mapShape, "");
        check("maam accounts map",
                mapOut.contains("\"providerId\":\"muse\"")
                        && mapOut.contains("\"uuid\":\"u-1\"")
                        && mapOut.contains("\"uuid\":\"u-2\""), true);
        // AI Pro own shapes must not be claimed as maam.
        check("maam ai-pro config not claimed",
                MaamImport.looksLikeMaam("{\"accounts\":[{\"id\":\"a1\","
                        + "\"platform\":\"muse\",\"name\":\"M\"}]}"), false);
        check("maam ai-pro encrypted backup not claimed",
                MaamImport.looksLikeMaam("{\"format\":\"mh-encrypted-"
                        + "backup\",\"salt\":\"AAAA\",\"iv\":\"BBBB\","
                        + "\"data\":\"CCCC\"}"), false);
        // Envelope variants: nested + alternate names + base64url.
        try {
            String[] f = MaamImport.encryptForFixture(
                    "{\"accounts\":[{\"provider_id\":\"muse\","
                            + "\"uuid\":\"u-7\"}]}", "pass1234");
            String urlSalt = f[0].replace('+', '-').replace('/', '_')
                    .replace("=", "");
            String urlNonce = f[1].replace('+', '-').replace('/', '_')
                    .replace("=", "");
            String urlData = f[2].replace('+', '-').replace('/', '_')
                    .replace("=", "");
            String altEnv = "{\"data\":{\"salt\":\"" + urlSalt
                    + "\",\"iv\":\"" + urlNonce + "\",\"data\":\""
                    + urlData + "\",\"iterations\":120000,"
                    + "\"accountCount\":1}}";
            check("maam nested alt envelope base64url",
                    MaamImport.resolvePayloadJson(altEnv, "pass1234")
                            .contains("\"providerId\":\"muse\""), true);
            String magicEnv = "{\"magic\":\"MAAM_SYNC\",\"version\":1,"
                    + "\"kdf\":\"pbkdf2-sha256\",\"iterations\":120000,"
                    + "\"cipher\":\"aes-256-gcm\",\"saltB64\":\"" + f[0]
                    + "\",\"nonceB64\":\"" + f[1]
                    + "\",\"ciphertextB64\":\"" + f[2] + "\"}";
            check("maam canonical envelope resolve",
                    MaamImport.resolvePayloadJson(
                            "{\"payload\":" + magicEnv + "}", "pass1234")
                            .contains("\"uuid\":\"u-7\""), true);
        } catch (Exception e) {
            check("maam envelope variants", "threw " + e, "ok");
        }
        boolean maamGuideThrew = false;
        try {
            MaamImport.resolvePayloadJson("{\"nope\":1}", "");
        } catch (IllegalArgumentException e) {
            maamGuideThrew = e.getMessage() != null
                    && e.getMessage().contains("从叠号导入");
        }
        check("maam error guides to import entry", maamGuideThrew, true);

        // ---- CrashGuard pure logic (1.9.6: repeated only) ----
        check("crash single incomplete no safe mode",
                CrashGuard.shouldEnterSafeMode(true, false, 1), false);
        check("crash single crashed no safe mode",
                CrashGuard.shouldEnterSafeMode(false, true, 1), false);
        check("crash repeated incomplete safe mode",
                CrashGuard.shouldEnterSafeMode(true, false, 2), true);
        check("crash repeated crashed safe mode",
                CrashGuard.shouldEnterSafeMode(false, true, 3), true);
        check("crash clean never safe mode",
                CrashGuard.shouldEnterSafeMode(false, false, 5), false);
        check("crash streak increments on failure",
                CrashGuard.nextFailStreak(1, true), 2);
        check("crash streak resets on clean",
                CrashGuard.nextFailStreak(3, false), 0);
        String crashText = CrashGuard.formatCrash("onCreate", "main",
                new IllegalStateException("boom-test"), "1.9.2", 34,
                1700000000000L);
        check("crash format header+trace",
                crashText.contains("AI Pro 1.9.2")
                        && crashText.contains("where=onCreate")
                        && crashText.contains("boom-test"), true);

        check("quota label preview rejected", QuotaProbe.isQuotaLabel("3:41 用户消息： hark依旧不行 依旧不现实额度"), false);
        check("quota label percent ok", QuotaProbe.isQuotaLabel("已使用 2%"), true);
        check("quota label reset ok", QuotaProbe.isQuotaLabel("剩余 40% · 12月14日重置"), true);
        check("quota label preview with reset rejected",
                QuotaProbe.isQuotaLabel("用户消息：3天后重置一下密码"), false);
        check("quota label preview remaining rejected",
                QuotaProbe.isQuotaLabel("剩余 3 条消息没回"), false);
        check("quota label remaining count ok",
                QuotaProbe.isQuotaLabel("剩余 3 条"), true);
        check("quota subtitle preview never shown",
                QuotaProbe.subtitle("11:23 用户消息： 额度还是不行", "",
                        QuotaProbe.OK, 1000, 2000).contains("用户消息"), false);
        // Regression: visible-text scan captured a chat preview
        // mentioning 额度 (number = message timestamp) as the label.
        check("quota label chat timestamp rejected",
                QuotaProbe.isQuotaLabel(
                        "9:37 用户消息：第一 额度还是不行 第二不能自动刷新名称"),
                false);
        check("quota label timestamp prefix rejected",
                QuotaProbe.isQuotaLabel("9:37 额度还是不行"), false);
        check("quota label sentence rejected",
                QuotaProbe.isQuotaLabel("我的额度还剩多少啊，帮我看看。"),
                false);
        check("quota label count units ok",
                QuotaProbe.isQuotaLabel("剩余 12 次")
                        && QuotaProbe.isQuotaLabel("剩余 120 credits")
                        && QuotaProbe.isQuotaLabel("用量 80%")
                        && QuotaProbe.isQuotaLabel("Weekly limit 40% used"),
                true);
        check("quota label topup currency ok",
                QuotaProbe.isQuotaLabel(
                        "剩余 63%（已用 38%） · 附加 $5.00"), true);
        check("quota label approx reset ok",
                QuotaProbe.isQuotaLabel("剩余 40% · 约 3 天后重置"), true);
        check("quota diagnostics chat label never shown",
                QuotaProbe.diagnosticsLine(
                        "9:37 用户消息：第一 额度还是不行", "",
                        QuotaProbe.OK, "page_text", "", "")
                        .contains("用户消息"), false);
        check("quota diagnostics bad reset tail dropped",
                QuotaProbe.diagnosticsLine("剩余 40%",
                        "9:37 用户消息：额度还是不行",
                        QuotaProbe.OK, "", "", "").contains("用户消息"),
                false);
        check("quota subtitle bad reset tail dropped",
                QuotaProbe.subtitle("剩余 40%",
                        "9:37 用户消息：额度还是不行",
                        QuotaProbe.OK, 1000, 2000).contains("用户消息"),
                false);
        check("quota probe script chat line guard",
                QuotaProbe.probeScript("muse").contains("用户消息")
                        && QuotaProbe.probeScript("muse")
                                .contains("isQuotaLine"), true);
        // ---- diehao quota replication (Task B) ----
        check("cookie merge-all keeps duplicates, drops exact dup",
                NativeQuota.mergeCookieHeadersAll(
                        "session=deep; a=1", "session=root; a=1; b="),
                "session=deep; a=1; session=root; b=");
        check("cookie hosts muse diehao allowed_hosts",
                NativeQuota.cookieHosts("muse").length, 15);
        check("cookie hosts hark diehao allowed_hosts",
                java.util.Arrays.toString(NativeQuota.cookieHosts("hark")),
                "[app.hark.com, hark.com, appleid.apple.com, "
                        + "idmsa.apple.com]");
        check("chunk escaped paths",
                NativeQuota.extractNextStaticChunks(
                        "{\"c\":[\"\\/_next\\/static\\/chunks\\/a.js\","
                                + "\"\\u002f_next\\u002fstatic"
                                + "\\u002fchunks\\u002fb.js\"]}",
                        "https://muse.ai", 12).toString(),
                "[https://muse.ai/_next/static/chunks/a.js, "
                        + "https://muse.ai/_next/static/chunks/b.js]");
        check("muse subscription-layer row label",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{"
                                + "\"usageRowValueLabel\":\"剩余 12 次\","
                                + "\"usage\":{\"state\":\"ACTIVE\"}}}"),
                "剩余 12 次");
        check("muse state depleted",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"state\":\"DEPLETED\"}}}"),
                "已用尽");
        check("muse topup balance only",
                NativeQuota.parseMuseSubscriptionRsc(
                        "1:{\"subscription\":{\"usage\":"
                                + "{\"percentUsed\":10},"
                                + "\"topupBalance\":7}}")
                        .contains("附加 剩余 7"), true);
        check("hark fallback remaining total",
                NativeQuota.parseHarkBillingSummary(
                        "{\"usage\":{\"remaining\":30,\"total\":100}}"),
                "剩余 30%（已用 70/100）");
        check("proxy parse socks5 auth",
                NativeQuota.parseProxy(
                        "socks5://user:p%40ss@h.example:1080").password,
                "p@ss");
        check("proxy parse unsupported null",
                NativeQuota.parseProxy("ftp://x:21"), null);
        NativeQuota.Result badProxy = NativeQuota.fetch(
                "muse", "s=1", null, "ftp://x:21");
        check("proxy fail-closed no direct",
                badProxy.proxyFailed && badProxy.label.isEmpty()
                        && badProxy.endpoints.isEmpty(), true);
        // ---- Muse quota 409: Turbopack )( binding, 48 chunks,
        // router-state retry headers (desktop parity) ----
        check("native max home chunks 48",
                NativeQuota.MAX_HOME_CHUNKS, 48);
        StringBuilder manyChunks = new StringBuilder();
        for (int i = 0; i < 60; i++) {
            manyChunks.append("<script src=\"/_next/static/chunks/c")
                    .append(i).append(".js\"></script>");
        }
        check("native chunks capped at 48",
                NativeQuota.extractNextStaticChunks(manyChunks.toString(),
                        "https://muse.ai",
                        NativeQuota.MAX_HOME_CHUNKS).size(),
                48);
        String shortActionId = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
        String otherActionId = "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5";
        StringBuilder tpChunk = new StringBuilder(
                "import{fetchSubscriptionAction}from\"./x\";");
        for (int i = 0; i < 1000; i++) tpChunk.append('x');
        tpChunk.append("var other=(0,z.createServerReference)(\"")
                .append(otherActionId)
                .append("\",callServer,void 0,f,\"otherAction\");")
                .append("var fetchSubscriptionAction="
                        + "(0,z.createServerReference)(\"")
                .append(shortActionId)
                .append("\",callServer,void 0,findSourceMapURL,"
                        + "\"fetchSubscriptionAction\");");
        check("native action id exact turbopack )( binding",
                NativeQuota.extractFetchSubscriptionActionId(
                        java.util.Collections.singletonList(
                                tpChunk.toString())),
                shortActionId);
        check("native action id other )( binding never guessed",
                NativeQuota.extractFetchSubscriptionActionId(
                        java.util.Collections.singletonList(
                                "(0,z.createServerReference)(\""
                                        + otherActionId
                                        + "\",callServer,void 0,f,"
                                        + "\"otherAction\");"
                                        + "fetchSubscriptionAction")),
                null);
        check("native action headers plain has no router state",
                NativeQuota.museActionHeaders(shortActionId, false)
                        .containsKey("Next-Router-State-Tree"),
                false);
        check("native action headers router variant",
                NativeQuota.museActionHeaders(shortActionId, true)
                        .get("Next-Router-State-Tree"),
                NativeQuota.NEXT_ROUTER_STATE_TREE);
        check("native action headers router RSC",
                NativeQuota.museActionHeaders(shortActionId, true)
                        .get("RSC"),
                "1");
        check("native router tree decodes to root page state",
                java.net.URLDecoder.decode(
                        NativeQuota.NEXT_ROUTER_STATE_TREE,
                        java.nio.charset.StandardCharsets.UTF_8),
                "[\"\",{\"children\":[\"__PAGE__\",{}]},null,null,true]");
        java.util.List<String> diag = new java.util.ArrayList<>(
                java.util.Arrays.asList("/api/auth/check:200",
                        "next-action:409", "/:200",
                        "/_next/static/*.js:200",
                        "/_next/static/*.js:200",
                        "/_next/static/*.js:200",
                        "next-action-router:200"));
        NativeQuota.compressEndpoints(diag);
        check("native diag chunk entries collapse",
                diag.toString(),
                "[/api/auth/check:200, next-action:409, /:200, "
                        + "/_next/static/*.js:200x3, "
                        + "next-action-router:200]");
        // Proxy head total deadline (diehao v0.8.0 proxy_bridge:
        // read_http_head wrapped in CONNECT_TIMEOUT). A slow-drip
        // peer must time out on the total budget, not hang on a
        // per-read SoTimeout that each byte resets.
        try {
            // ::1 first: some sandboxes route 127.0.0.1 off-box.
            java.net.InetAddress loop;
            java.net.ServerSocket dripServer;
            try {
                loop = java.net.InetAddress.getByName("::1");
                dripServer = new java.net.ServerSocket(0, 1, loop);
            } catch (Exception e) {
                loop = java.net.InetAddress.getLoopbackAddress();
                dripServer = new java.net.ServerSocket(0, 1, loop);
            }
            final java.net.ServerSocket dripSrv = dripServer;
            Thread drip = new Thread(() -> {
                try (java.net.Socket s = dripSrv.accept()) {
                    for (int i = 0; i < 50; i++) {
                        s.getOutputStream().write('X');
                        s.getOutputStream().flush();
                        Thread.sleep(100);
                    }
                } catch (Exception ignored) { }
            });
            drip.setDaemon(true);
            drip.start();
            long t0 = System.currentTimeMillis();
            String outcome;
            try (java.net.Socket client = new java.net.Socket(
                    loop, dripServer.getLocalPort())) {
                NativeQuota.readHttpHead(client, t0 + 350);
                outcome = "no-throw";
            } catch (Exception e) {
                outcome = String.valueOf(e.getMessage());
            }
            long elapsed = System.currentTimeMillis() - t0;
            check("proxy head slow-drip times out",
                    outcome.contains("超时") && elapsed < 3000, true);
            dripServer.close();

            java.net.ServerSocket okServer =
                    new java.net.ServerSocket(0, 1, loop);
            Thread ok = new Thread(() -> {
                try (java.net.Socket s = okServer.accept()) {
                    s.getOutputStream().write(
                            "HTTP/1.1 200 OK\r\n\r\n"
                                    .getBytes("ISO-8859-1"));
                    s.getOutputStream().flush();
                    Thread.sleep(200);
                } catch (Exception ignored) { }
            });
            ok.setDaemon(true);
            ok.start();
            String head;
            try (java.net.Socket client = new java.net.Socket(
                    loop, okServer.getLocalPort())) {
                head = NativeQuota.readHttpHead(client,
                        System.currentTimeMillis() + 5000);
                check("proxy head restores body SoTimeout",
                        client.getSoTimeout(), 15000);
            }
            check("proxy head ok", head.startsWith("HTTP/1.1 200"), true);
            okServer.close();
        } catch (Exception e) {
            check("proxy head deadline harness", e.toString(), "ok");
        }
        // Auto-approve watcher (叠号 autoApprove): shape + safety gates.
        // Behaviour is covered by desktop test/autoApprove.test.mjs
        // (identical script); here pin the Android copy's contract.
        check("autoApprove pref key", AutoApprove.PREF_KEY, "autoApprove");
        check("autoApprove script on",
                AutoApprove.script(true).startsWith(
                        "window.__aiproAutoApprove=true;"), true);
        check("autoApprove script off",
                AutoApprove.script(false).startsWith(
                        "window.__aiproAutoApprove=false;"), true);
        check("autoApprove setScript scans",
                AutoApprove.setScript(true).contains("__aiproScanAutoApprove"),
                true);
        check("autoApprove host+dangergates",
                AutoApprove.script(true).contains("muse.ai")
                        && AutoApprove.script(true).contains("hark.com")
                        && AutoApprove.script(true).contains("始终")
                        && AutoApprove.script(true).contains("password")
                        && AutoApprove.script(true).contains("MAX_CLICKS=20"),
                true);

        // ---- 2.2.5 Muse 409 deployment-affinity auto-repair ----
        check("affinity __vdpl",
                NativeQuota.isDeploymentAffinityCookie("__vdpl"), true);
        check("affinity __vdpl suffix",
                NativeQuota.isDeploymentAffinityCookie("__vdpl_abc123"), true);
        check("affinity __vercel deployment",
                NativeQuota.isDeploymentAffinityCookie(
                        "__vercel_deployment"), true);
        check("affinity deployment name",
                NativeQuota.isDeploymentAffinityCookie(
                        "x-deployment-id"), true);
        check("affinity skew name",
                NativeQuota.isDeploymentAffinityCookie(
                        "skew-protection"), true);
        check("affinity never vercel auth",
                NativeQuota.isDeploymentAffinityCookie("__vercel_auth"),
                false);
        check("affinity never deployment session",
                NativeQuota.isDeploymentAffinityCookie(
                        "deployment_session"), false);
        check("affinity never session token",
                NativeQuota.isDeploymentAffinityCookie(
                        "__Secure-session-token"), false);
        check("affinity never authjs session",
                NativeQuota.isDeploymentAffinityCookie(
                        "authjs.session-token"), false);
        check("affinity never vercel jwt",
                NativeQuota.isDeploymentAffinityCookie("_vercel_jwt"),
                false);
        check("affinity normal cookie untouched",
                NativeQuota.isDeploymentAffinityCookie("theme")
                        || NativeQuota.isDeploymentAffinityCookie(null)
                        || NativeQuota.isDeploymentAffinityCookie(""),
                false);
        check("affinity names from header deduped, no values",
                NativeQuota.deploymentAffinityCookieNames(
                        "__vdpl=secret1; session=secret2; "
                                + "__vdpl=secret3; skew_id=x; theme=dark")
                        .toString(),
                "[__vdpl, skew_id]");
        check("affinity expired value domain variant",
                NativeQuota.expiredCookieValue("__vdpl", ".muse.ai"),
                "__vdpl=; Path=/; Max-Age=0; "
                        + "Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; "
                        + "Domain=.muse.ai");
        check("affinity expired value host-only",
                NativeQuota.expiredCookieValue("__vdpl", "")
                        .contains("Domain="), false);
        check("affinity expired value refuses auth cookie",
                NativeQuota.expiredCookieValue("session", ".muse.ai"),
                "");
        check("affinity expired value refuses bad domain",
                NativeQuota.expiredCookieValue("__vdpl", ".muse.ai/x"),
                "");
        NativeQuota.Result r409 = new NativeQuota.Result();
        r409.actionStatus = 409;
        check("409 no label muse eligible",
                NativeQuota.isMuseAction409NoLabel("muse", r409), true);
        check("409 hark not eligible",
                NativeQuota.isMuseAction409NoLabel("hark", r409), false);
        r409.label = "剩余 40%";
        check("409 with label not eligible",
                NativeQuota.isMuseAction409NoLabel("muse", r409), false);
        r409.label = "";
        r409.unauthenticated = true;
        check("409 unauthenticated not eligible",
                NativeQuota.isMuseAction409NoLabel("muse", r409), false);
        r409.unauthenticated = false;
        r409.proxyFailed = true;
        check("409 proxy-failed stays fail-closed",
                NativeQuota.isMuseAction409NoLabel("muse", r409), false);
        r409.proxyFailed = false;
        r409.actionStatus = 200;
        check("200 no label not 409 repair",
                NativeQuota.isMuseAction409NoLabel("muse", r409), false);
        check("409 null result safe",
                NativeQuota.isMuseAction409NoLabel("muse", null), false);


        // DocExtract (diehao v0.9.0 doc extraction, adapted)
        String docxXml = "<w:document xmlns:w=\"x\"><w:body>"
                + "<w:p><w:r><w:t>第一段正文</w:t></w:r></w:p>"
                + "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>字段A</w:t></w:r></w:p></w:tc>"
                + "<w:tc><w:p><w:r><w:t>数值B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"
                + "</w:body></w:document>";
        String docxText = DocExtract.extract("demo.docx", "",
                zipOf(new String[][]{{"word/document.xml", docxXml}}));
        check("docx paragraph", docxText != null && docxText.contains("第一段正文"), true);
        check("docx table row", docxText != null && docxText.contains("| 字段A | 数值B |"), true);
        String xlsxText = DocExtract.extract("sales.xlsx", "", zipOf(new String[][]{
                {"xl/workbook.xml", "<workbook xmlns:r=\"x\"><sheets><sheet name=\"销售表\" r:id=\"rId1\"/></sheets></workbook>"},
                {"xl/_rels/workbook.xml.rels", "<Relationships><Relationship Id=\"rId1\" Target=\"worksheets/sheet1.xml\"/></Relationships>"},
                {"xl/sharedStrings.xml", "<sst><si><t>产品</t></si><si><t>销量</t></si></sst>"},
                {"xl/worksheets/sheet1.xml", "<worksheet><sheetData>"
                        + "<row><c t=\"s\"><v>0</v></c><c t=\"s\"><v>1</v></c></row>"
                        + "<row><c t=\"inlineStr\"><is><t>叠号</t></is></c><c><v>42</v></c></row>"
                        + "</sheetData></worksheet>"}}));
        check("xlsx sheet title", xlsxText != null && xlsxText.contains("### Sheet: 销售表"), true);
        check("xlsx cells", xlsxText != null && xlsxText.contains("| 叠号 | 42 |"), true);
        byte[] pdfContent = "BT (Hello PDF) Tj ET".getBytes(StandardCharsets.UTF_8);
        Deflater deflater = new Deflater();
        deflater.setInput(pdfContent);
        deflater.finish();
        byte[] compressed = new byte[256];
        int compressedLen = deflater.deflate(compressed);
        deflater.end();
        ByteArrayOutputStream pdfBos = new ByteArrayOutputStream();
        pdfBos.write("%PDF-1.4\n1 0 obj<</Filter/FlateDecode>>stream\n".getBytes(StandardCharsets.UTF_8));
        pdfBos.write(compressed, 0, compressedLen);
        pdfBos.write("\nendstream endobj".getBytes(StandardCharsets.UTF_8));
        String pdfText = DocExtract.extract("a.pdf", "application/pdf", pdfBos.toByteArray());
        check("pdf Tj text", pdfText != null && pdfText.contains("Hello PDF"), true);
        check("scanned pdf null", DocExtract.extract("scan.pdf", "",
                "%PDF-1.4 no streams".getBytes(StandardCharsets.UTF_8)), null);
        check("scanned pdf notice", DocExtract.formatBlock(Arrays.asList(
                new DocExtract.Doc("scan.pdf", null))).contains("扫描图片版 PDF"), true);
        check("doc gate png", DocExtract.isDocument("a.png", "image/png"), false);
        check("doc prompt block", DocExtract.promptWithDocuments("总结",
                Arrays.asList(new DocExtract.Doc("a.txt", "正文"))),
                "总结\n\n[附件文档内容: a.txt]\n正文");

        // CrashGuard.redact (diagnostics redaction)
        check("redact email", CrashGuard.redact("user alice@example.com failed"),
                "user [REDACTED-EMAIL] failed");
        check("redact phone", CrashGuard.redact("tel 13812345678 end"),
                "tel [REDACTED-PHONE] end");
        check("redact phone +86 grouped",
                CrashGuard.redact("tel +86 138-1234-5678 end"),
                "tel [REDACTED-PHONE] end");
        check("redact bearer",
                CrashGuard.redact("Authorization: Bearer abcDEF123._-xyz"),
                "Authorization: Bearer [REDACTED]");
        check("redact token kv",
                CrashGuard.redact("url?access_token=sekrit123&next=/chat"),
                "url?access_token=[REDACTED]&next=/chat");
        check("redact api_key quoted",
                CrashGuard.redact("api_key: \"sk-live-123456\""),
                "api_key: [REDACTED]");
        check("redact cookie header",
                CrashGuard.redact("Cookie: session=abc; theme=dark\nnext line"),
                "Cookie: [REDACTED]\nnext line");
        check("redact jwt",
                CrashGuard.redact("jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig_part-1 end"),
                "jwt [REDACTED-JWT] end");
        check("redact home unix",
                CrashGuard.redact("at /home/alice/app/Main.java:42"),
                "at /home/[REDACTED-USER]/app/Main.java:42");
        check("redact home mac",
                CrashGuard.redact("at /Users/bob/Library/x.log"),
                "at /Users/[REDACTED-USER]/Library/x.log");
        check("redact keeps plain trace",
                CrashGuard.redact("java.lang.NullPointerException at Foo.bar(Foo.java:7) sdk=34"),
                "java.lang.NullPointerException at Foo.bar(Foo.java:7) sdk=34");
        check("redact null/empty", CrashGuard.redact("") + "|" + CrashGuard.redact(null),
                "|null");

        // AutoApprove guards stay in sync with desktop script
        String aaScript = AutoApprove.script(true);
        check("autoapprove auth-path guard", aaScript.contains("AUTHPATH"), true);
        check("autoapprove ambiguous-label guard",
                aaScript.contains("AMBIG") && aaScript.contains("CONTEXT"), true);
        check("autoapprove description guard", aaScript.contains("describe(txt,boxBtns)"), true);

        // LegacyCookieVault pure logic (叠号 v0.9.4 fallback)
        check("vault normalize", LegacyCookieVault.normalizeHostUrl(
                "https://WWW.Muse.AI/chat?x=1"), "https://www.muse.ai/");
        check("vault normalize junk",
                LegacyCookieVault.normalizeHostUrl("javascript:alert(1)"), null);
        check("vault overlap same platform", LegacyCookieVault.domainsOverlap(
                Arrays.asList(".muse.ai", ".meta.com"),
                Arrays.asList(".muse.ai")), true);
        check("vault overlap disjoint", LegacyCookieVault.domainsOverlap(
                Arrays.asList(".muse.ai"), Arrays.asList(".hark.com")), false);
        check("vault overlap subdomain", LegacyCookieVault.domainsOverlap(
                Arrays.asList(".example.com"),
                Arrays.asList(".app.example.com")), true);
        java.util.Map<String, java.util.Map<String, String>> vaultAcct =
                new java.util.LinkedHashMap<>();
        LegacyCookieVault.mergeSnapshot(vaultAcct, "https://muse.ai/",
                "session=aaa; theme=dark");
        check("vault header after snapshot", LegacyCookieVault.headerFor(
                vaultAcct, "https://www.muse.ai/chat"),
                "session=aaa; theme=dark");
        // Imported full Set-Cookie attributes survive a snapshot
        // when name=value is unchanged; a changed value replaces it.
        vaultAcct.get("https://muse.ai/").put("session",
                "session=aaa; Domain=.muse.ai; Path=/; Secure; HttpOnly");
        LegacyCookieVault.mergeSnapshot(vaultAcct, "https://muse.ai/",
                "session=aaa; theme=dark");
        check("vault preserves attrs", vaultAcct.get("https://muse.ai/")
                .get("session").contains("HttpOnly"), true);
        LegacyCookieVault.mergeSnapshot(vaultAcct, "https://muse.ai/",
                "session=bbb");
        check("vault changed value drops stale attrs",
                vaultAcct.get("https://muse.ai/").get("session"),
                "session=bbb; Path=/; Secure");
        check("vault deleted cookie gone", LegacyCookieVault.headerFor(
                vaultAcct, "https://muse.ai/"), "session=bbb");
        LegacyCookieVault.mergeSnapshot(vaultAcct, "https://muse.ai/", "");
        check("vault logout clears host", vaultAcct.isEmpty(), true);
        check("vault header other domain empty", LegacyCookieVault.headerFor(
                vaultAcct, "https://hark.com/"), "");
        check("vault expire variants", LegacyCookieVault.expireVariants(
                "session", "www.muse.ai", true).size(), 3);
        check("vault expire __Host- host-only", LegacyCookieVault
                .expireVariants("__Host-session", "muse.ai", true).size(), 1);
        check("vault domain attr", LegacyCookieVault.domainAttr(
                "a=1; Domain=.Muse.AI; Path=/"), "muse.ai");

        if (failures > 0) { System.out.println(failures + " FAILURES"); System.exit(1); }

        // ---- v0.9.5 sync: maam gzip v2 + DownloadFiles ----
        try {
            String[] genv = MaamImport.encryptForFixture(
                    "{\"accounts\":[{\"providerId\":\"muse\"}]}",
                    "correct horse", true);
            check("maam gzip v2 decrypts",
                    MaamImport.decrypt(genv[0], genv[1], genv[2],
                            120_000, "correct horse"),
                    "{\"accounts\":[{\"providerId\":\"muse\"}]}");
        } catch (Exception e) {
            check("maam gzip v2 decrypts", "threw " + e, "ok");
        }
        check("download sanitize strips path",
                DownloadFiles.sanitizeFilename("../../etc/passwd", ""),
                "passwd.bin");
        check("download sanitize keeps name",
                DownloadFiles.sanitizeFilename("报告.pdf", "application/pdf"),
                "报告.pdf");
        check("download sanitize fallback",
                DownloadFiles.sanitizeFilename("", "image/png"),
                "download.png");
        check("download sanitize control chars",
                DownloadFiles.sanitizeFilename("a/b:c*.png", "image/png"),
                "b_c_.png");
        check("gallery image mime",
                DownloadFiles.isGalleryImageMime("image/jpeg"), true);
        check("gallery excludes svg",
                DownloadFiles.isGalleryImageMime("image/svg+xml"), false);
        check("gallery excludes pdf",
                DownloadFiles.isGalleryImageMime("application/pdf"), false);
        check("heic by mime", DownloadFiles.isHeic("a.jpg", "image/heic"), true);
        check("heic by name", DownloadFiles.isHeic("IMG.HEIC", ""), true);
        check("not heic", DownloadFiles.isHeic("a.jpg", "image/jpeg"), false);
        check("stepped sizes",
                DownloadFiles.steppedSizes(4000, 256).toString(),
                "[2000, 1000, 500, 256]");
        check("stepped sizes small",
                DownloadFiles.steppedSizes(100, 256).toString(), "[256]");

        // ---- download MIME normalization + filename hardening ----
        check("normalize octet-stream png",
                DownloadFiles.normalizeMime("a.png",
                        "application/octet-stream"), "image/png");
        check("normalize image/jpg",
                DownloadFiles.normalizeMime("a.jpg", "image/jpg"),
                "image/jpeg");
        check("normalize empty mime png",
                DownloadFiles.normalizeMime("a.png", ""), "image/png");
        check("normalize unknown ext",
                DownloadFiles.normalizeMime("a.bin", ""),
                "application/octet-stream");
        check("normalize declared mime wins",
                DownloadFiles.normalizeMime("a.png", "image/webp"),
                "image/webp");
        check("normalize uppercase ext with params",
                DownloadFiles.normalizeMime("a.PNG",
                        "application/octet-stream;charset=binary"),
                "image/png");
        String longCjk = DownloadFiles.sanitizeFilename(
                "汉".repeat(130) + ".png", "image/png");
        check("sanitize cjk byte cap",
                longCjk.getBytes(StandardCharsets.UTF_8).length <= 200,
                true);
        check("sanitize cjk keeps extension",
                longCjk.endsWith(".png"), true);
        check("sanitize emoji no split surrogate",
                DownloadFiles.sanitizeFilename(
                        "😀".repeat(80) + ".png", "image/png"),
                "😀".repeat(49) + ".png");
        check("sanitize windows reserved",
                DownloadFiles.sanitizeFilename("CON.png", "image/png"),
                "_CON.png");
        check("sanitize trailing dots and spaces",
                DownloadFiles.sanitizeFilename("报告 . .pdf",
                        "application/pdf"), "报告.pdf");
        check("sanitize trailing dots no ext",
                DownloadFiles.sanitizeFilename("name...   ", ""),
                "name.bin");
        check("query filename signed url",
                DownloadFiles.filenameFromUrlQuery(
                        "https://cdn.example.com/f?X-Amz-Signature=abc"
                                + "&filename=%E6%8A%A5%E5%91%8A%20v2.pdf"
                                + "&expires=1"),
                "报告 v2.pdf");
        check("query disposition rfc5987",
                DownloadFiles.filenameFromUrlQuery(
                        "https://x.example/dl?response-content-disposition="
                                + "attachment%3B%20filename%2A%3DUTF-8%27%27"
                                + "%E6%8A%A5%E5%91%8A.pdf"),
                "报告.pdf");
        check("query filename traversal sanitized",
                DownloadFiles.sanitizeFilename(
                        DownloadFiles.filenameFromUrlQuery(
                                "https://x.example/dl?filename=../../x.png"),
                        "image/png"),
                "x.png");
        check("query decode only once",
                DownloadFiles.filenameFromUrlQuery(
                        "https://x.example/dl?filename=a%2520b.png"),
                "a%20b.png");
        check("query illegal percent kept",
                DownloadFiles.filenameFromUrlQuery(
                        "https://x.example/dl?filename=100%zz.png"),
                "100%zz.png");
        check("query path name not trusted",
                DownloadFiles.filenameFromUrlQuery(
                        "https://x.example/a.png?token=1"), null);

        // ---- v0.9.8-v0.9.11 sync: gallery kinds, cookie domain,
        // first-sync fresh login ----
        check("gallery image", DownloadFiles.galleryKind("image/png"),
                DownloadFiles.GALLERY_IMAGE);
        check("gallery svg none",
                DownloadFiles.galleryKind("image/svg+xml"),
                DownloadFiles.GALLERY_NONE);
        check("gallery video", DownloadFiles.galleryKind("video/mp4"),
                DownloadFiles.GALLERY_VIDEO);
        check("gallery audio", DownloadFiles.galleryKind("audio/mpeg"),
                DownloadFiles.GALLERY_AUDIO);
        check("gallery pdf none",
                DownloadFiles.galleryKind("application/pdf"),
                DownloadFiles.GALLERY_NONE);
        check("normalize mp4 octet",
                DownloadFiles.normalizeMime("clip.mp4",
                        "application/octet-stream"), "video/mp4");
        check("normalize mkv octet",
                DownloadFiles.normalizeMime("clip.mkv", ""),
                "video/x-matroska");
        check("normalize mp3 octet",
                DownloadFiles.normalizeMime("song.mp3", ""),
                "audio/mpeg");
        check("normalize m4a octet",
                DownloadFiles.normalizeMime("voice.m4a", ""),
                "audio/mp4");
        check("ext for video mime",
                DownloadFiles.extensionForMime("video/quicktime"), "mov");
        check("host cookie export exact host",
                SessionSync.exportDomain("__Host-session", ".muse.ai",
                        "www.muse.ai"), "www.muse.ai");
        check("plain cookie export assumed",
                SessionSync.exportDomain("SID", ".google.com",
                        "accounts.google.com"), ".google.com");
        java.util.Set<String> exported = new java.util.HashSet<>();
        exported.add("SID=v@.google.com");
        check("parent dup at subdomain",
                SessionSync.isParentDomainDuplicate(exported, "SID", "v",
                        ".accounts.google.com"), true);
        check("parent dup different value",
                SessionSync.isParentDomainDuplicate(exported, "SID", "w",
                        ".accounts.google.com"), false);
        check("parent dup other domain",
                SessionSync.isParentDomainDuplicate(exported, "SID", "v",
                        ".facebook.com"), false);
        String hostSet = SessionSync.cookieSetString("__Host-s", "v",
                ".muse.ai", "/chat", 0, false, false, "");
        check("host cookie no domain attr",
                hostSet.contains("Domain="), false);
        check("host cookie path root secure",
                hostSet.contains("Path=/") && hostSet.contains("Secure"),
                true);
        String secureSet = SessionSync.cookieSetString("__Secure-t",
                "v", ".muse.ai", "/", 0, false, false, "");
        check("secure cookie forces secure",
                secureSet.contains("Secure"), true);
        check("plan first sync download",
                SessionSync.planAutoSync(true, 200, 0, true, false),
                SessionSync.PLAN_DOWNLOAD);
        check("plan first sync fresh login merges",
                SessionSync.planAutoSync(true, 200, 0, true, true),
                SessionSync.PLAN_MERGE_UPLOAD);
        check("plan remote newer local dirty merges",
                SessionSync.planAutoSync(true, 200, 100, true, false),
                SessionSync.PLAN_MERGE_UPLOAD);

        // 叠号 v0.9.13 media magic sniff
        check("sniff png", DownloadFiles.sniffMime(new byte[]{
                (byte) 0x89, 'P', 'N', 'G', 13, 10}), "image/png");
        check("sniff mp4", DownloadFiles.sniffMime(new byte[]{
                0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'}),
                "video/mp4");
        check("sniff pdf", DownloadFiles.sniffMime(
                "%PDF-1.7".getBytes(java.nio.charset.StandardCharsets.US_ASCII)),
                "application/pdf");
        check("sniff unknown", DownloadFiles.sniffMime(
                new byte[]{1, 2, 3, 4}), null);
        check("sniff mp3 id3", DownloadFiles.sniffMime(
                "ID3....".getBytes(StandardCharsets.US_ASCII)),
                "audio/mpeg");

        // 叠号 v0.9.15 WAF/proxy HTML error classification
        check("waf 403 doctype", NativeQuota.isProxyOrWafHtmlError(
                403, "<!DOCTYPE html><html><title>Just a moment..."
                        + "</title></html>"), true);
        check("waf 403 html tag", NativeQuota.isProxyOrWafHtmlError(
                403, "  <html>blocked</html>"), true);
        check("waf 403 cloudflare text",
                NativeQuota.isProxyOrWafHtmlError(
                        403, "Attention Required! | Cloudflare"), true);
        check("waf 403 json not waf", NativeQuota.isProxyOrWafHtmlError(
                403, "{\"error\":\"unauthorized\"}"), false);
        check("waf 403 json cloudflare word not waf",
                NativeQuota.isProxyOrWafHtmlError(
                        403, "{\"error\":\"cloudflare\"}"), false);
        check("waf 403 empty not waf",
                NativeQuota.isProxyOrWafHtmlError(403, ""), false);
        check("waf 401 html not waf", NativeQuota.isProxyOrWafHtmlError(
                401, "<html>login</html>"), false);
        check("waf 407 proxy auth", NativeQuota.isProxyOrWafHtmlError(
                407, ""), true);
        check("waf 200 html not waf", NativeQuota.isProxyOrWafHtmlError(
                200, "<html>ok</html>"), false);

        // Auto-approve review prompt words （需要审核 / needs review;
        // bare "preview" must not count as review)
        String approveScript = AutoApprove.script(true);
        check("autoapprove needs-review zh",
                approveScript.contains("需要审核"), true);
        check("autoapprove needs review en",
                approveScript.contains("needs\\s+review"), true);
        check("autoapprove preview not review",
                approveScript.contains("preview"), false);

        // 叠号 v0.9.14/15 WebDAV ancestor MKCOL chain
        check("webdav ancestors dav root skipped",
                SessionSync.webdavAncestorDirs(
                        "http://nas:5005/dav/home/ai-pro/"
                                + "ai-pro-sync.enc.json").toString(),
                "[http://nas:5005/dav/home/, "
                        + "http://nas:5005/dav/home/ai-pro/]");
        check("webdav ancestors webdav root skipped",
                SessionSync.webdavAncestorDirs(
                        "https://nas:5006/webdav/a/b/file.json")
                        .toString(),
                "[https://nas:5006/webdav/a/, "
                        + "https://nas:5006/webdav/a/b/]");
        check("webdav ancestors plain",
                SessionSync.webdavAncestorDirs(
                        "http://nas/ai-pro/file.json").toString(),
                "[http://nas/ai-pro/]");
        check("webdav ancestors root file",
                SessionSync.webdavAncestorDirs(
                        "http://nas/file.json").toString(), "[]");
        check("webdav ancestors encoded kept",
                SessionSync.webdavAncestorDirs(
                        "http://nas/dav/%E5%90%8C%E6%AD%A5/x/file.json")
                        .toString(),
                "[http://nas/dav/%E5%90%8C%E6%AD%A5/, "
                        + "http://nas/dav/%E5%90%8C%E6%AD%A5/x/]");

        // 叠号 v0.9.15 attachment byte sniffing + DocExtract routing
        check("attach kind png", DownloadFiles.sniffAttachmentKind(
                new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10}),
                "image");
        check("attach kind mp3", DownloadFiles.sniffAttachmentKind(
                "ID3....".getBytes(StandardCharsets.US_ASCII)),
                "audio");
        check("attach kind mp4", DownloadFiles.sniffAttachmentKind(
                new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p',
                        'i', 's', 'o', 'm'}), "video");
        check("attach kind generic zip",
                DownloadFiles.sniffAttachmentKind(zipOf(
                        new String[][]{{"a.txt", "hi"}})), "zip");
        check("attach kind docx", DownloadFiles.sniffAttachmentKind(
                zipOf(new String[][]{
                        {"word/document.xml", docxXml}})), "docx");
        check("attach kind pptx", DownloadFiles.sniffAttachmentKind(
                zipOf(new String[][]{{"ppt/presentation.xml",
                        "<p:presentation/>"}})), "pptx");
        check("attach kind ods", DownloadFiles.sniffAttachmentKind(
                zipOf(new String[][]{
                        {"mimetype", "application/vnd.oasis."
                                + "opendocument.spreadsheet"},
                        {"content.xml", "<x/>"}})), "ods");
        check("attach kind text", DownloadFiles.sniffAttachmentKind(
                "# 标题\n正文".getBytes(StandardCharsets.UTF_8)),
                "text");
        check("attach kind svg", DownloadFiles.sniffAttachmentKind(
                "<svg xmlns=\"x\"><text>hi</text></svg>"
                        .getBytes(StandardCharsets.UTF_8)), "svg");
        check("attach kind binary unknown",
                DownloadFiles.sniffAttachmentKind(
                        new byte[]{1, 2, 0, 4, 5}), "unknown");
        String renamedDocx = DocExtract.extract("download.bin",
                "application/octet-stream",
                zipOf(new String[][]{{"word/document.xml", docxXml}}));
        check("doc renamed docx extracts",
                renamedDocx != null
                        && renamedDocx.contains("第一段正文"), true);
        check("doc fake pdf is text", DocExtract.extract("a.pdf",
                "application/pdf",
                "# 真标题\n正文内容".getBytes(StandardCharsets.UTF_8)),
                "# 真标题\n正文内容");
        check("doc png named pdf null", DocExtract.extract("a.pdf",
                "application/pdf",
                new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10,
                        26, 10, 0, 0, 0, 13}), null);
        check("doc generic zip named docx null",
                DocExtract.extract("a.docx", "", zipOf(
                        new String[][]{{"a.txt", "hi"}})), null);
        String svgText = DocExtract.extract("a.svg", "image/svg+xml",
                "<svg xmlns=\"x\"><text>你好世界</text></svg>"
                        .getBytes(StandardCharsets.UTF_8));
        check("doc svg extracts",
                svgText != null && svgText.contains("你好世界"), true);
        String pptxText = DocExtract.extract("slides.bin",
                "application/octet-stream", zipOf(new String[][]{
                        {"ppt/presentation.xml", "<p:presentation/>"},
                        {"ppt/slides/slide1.xml",
                                "<p:sld><a:p><a:r><a:t>第一页标题</a:t>"
                                        + "</a:r></a:p></p:sld>"}}));
        check("doc renamed pptx extracts",
                pptxText != null && pptxText.contains("第一页标题"),
                true);
        String odsText = DocExtract.extract("sheet.bin",
                "application/octet-stream", zipOf(new String[][]{
                        {"mimetype", "application/vnd.oasis."
                                + "opendocument.spreadsheet"},
                        {"content.xml", "<table-row><table-cell>"
                                + "<p>甲</p></table-cell><table-cell>"
                                + "<p>乙</p></table-cell></table-row>"}}));
        check("doc renamed ods extracts",
                odsText != null && odsText.contains("| 甲 | 乙 |"),
                true);

        System.out.println("ALL PASS");
    }
}
