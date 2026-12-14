# QA 2.3.0

背景：叠号社交平台 + 指纹隔离整合轮（桌面端为主），保活上限与额度刷新间隔真正生效。

本轮整合：
- 社交平台 6 个（TikTok / WhatsApp / Telegram / Instagram / Facebook / X）接入桌面全链路：注册表共 27（20 AI + 6 社交 + 自定义）；PlatformIcon 各有独立 Lucide 图标；loginState 每平台登录规格（游客流 + 登录 CTA = 未登录，WhatsApp/Telegram 扫码页无信号 = unknown，绝不误判已登录）；Cookie 域名过滤含跨域登录（FB↔Messenger/Meta、X↔twitter.com、Telegram↔t.me）；syncPayload 首页回退表补齐 6 个，社交账号同步/导出不再降级为自定义。
- 指纹：AccountModal 新增 UA 预设（自动/Windows/macOS/Linux Chrome，仅换系统段、Chrome 版本保持真实）+ 账号语言（预设/自由填）+ 自定义 UA（覆盖预设，拒绝 Electron/AIPro 等内嵌标识）；viewManager 按账号分区 session 应用 UA + Accept-Language，请求头 hook 读当前应用值，弹窗/分屏/原生额度请求同 UA；preload 同步 navigator.language(s)，与请求头一致；改指纹即时重应用并重开该账号页面（与时区同待遇）。指纹三字段随同步载荷四端传递，清空（auto/空）可传播，旧载荷保留本地，非法值丢弃。
- AccountModal 平台分组改为 国际 AI / 国内 AI / 社交 / 其他，社交有专属说明（扫码配对、游客浏览、不显示额度、名称手动）；Sidebar 通讯录社交单独成段、筛选新增「社交」，社交行副标题显示平台名（不再「额度未知」、不显示聊天内容）。
- 安卓社交平台接入（同轮补齐）：MainActivity 注册表 21→27（20 AI + TikTok/WhatsApp/Telegram/Instagram/Facebook/X + 自定义，id/名称/登录首页/品牌色与桌面 types.ts 一致：tiktok.com、web.whatsapp.com、web.telegram.org、instagram.com、facebook.com、x.com）；添加账号网格新增「社交」分组（附扫码配对/不显示额度说明）；6 个 128px 品牌色字母瓷砖图标打包进 assets/platform-icons/（T/W/Tg/Ig/f/X，非官方 logo 素材，check-icons 强制每平台必有打包图标）；通讯录按平台分组、平台徽标、同步/备份导入的 isKnownPlatform 识别随注册表自动生效，桌面同步来的社交账号不再回退成 Muse。社交行副标题显示平台名（QuotaProbe.isSocialPlatform 门控），不显示额度未知/旧额度标签/聊天内容；打开社交账号不跑额度探针（extractQuotaAttempt/manualRefreshQuota/endpointsFor 全门控），额度预警/待检测/诊断计数均排除社交。Cookie 域名补跨域登录（FB↔Messenger/Meta、IG↔Meta、X↔twitter.com、Telegram↔t.me）及 web.whatsapp.com/web.telegram.org 的父域，Cookie 导入/登录同步不丢会话。
- 保活上限：viewManager 三处 clamp 由 12 抬到 24（clampKeepAliveCap，预设 16/24 真正生效），活标签上限同步抬到 48。
- 额度后台刷新：主进程 sweep 改为每分钟 tick + 按用户「额度刷新间隔 / 协议直连」偏好判定是否到期（偏好镜像进 AppSettings，设置页双写、启动自动对齐，轻量模式/恢复同步）；删除渲染层重复定时器，避免双刷；间隔 0 或关协议直连 = 主进程不刷（手动一键刷新、打开账号检测不受影响）；新鲜度窗口随间隔缩放（5 分钟间隔不会被 15 分钟新鲜度挡住）。

验证：桌面 npm test 222 pass / 0 fail（注册表 27、社交登录判定、社交+指纹同步往返/清空/旧载荷、cap 24、sweep 间隔、指纹 UA/语言校验均有单测），typecheck 通过；安卓 check-icons OK（34 图标，含 27 平台打包图标校验），全源码 javac 通过（22 源文件，aapt2 badging versionCode 20230 / versionName 2.3.0，aapt2 link 后 APK assets 内含 6 个社交图标），PureLogicTest 403 checks ALL PASS（新增社交平台判定/无额度端点/社交 Cookie 域名 18 项）；NAS fpk 本地构建（手动 tar 回退，未用 fnpack）+ verify-fpk EXPECT_VERSION=2.3.0 通过，nas/tests 36 tests OK。
版本全渠道 2.3.0 / Android 20230（桌面 package.json、安卓 gradle+Manifest+APP_VERSION+UpdateManager 回退、NAS manifest/server.py/cmd/main、README），lockfile 只改顶层两处。未 push/tag。

诚实边界（未接入 / 未验证）：
- 笔记本 AI 读写：只有设置开关（默认关），协议通道读写未接入，打开开关 AI 也还不能读写笔记本。
- IM 通道（微信 iLink / QQ 机器人）：只有配置保存与状态显示，消息收发协议未接入，不会收发消息。
- 浏览器扩展 bridge：仅配对、心跳、账号列表；网页对话/自动操作（chat/agent 任务）未接入，调用会明确报错。
- 安卓社交图标为自绘品牌色字母瓷砖，不是各平台官方 logo；指纹字段（UA/语言）安卓仍不应用（桌面端应用）。安卓社交登录态判定走通用 LoginState（游客流+登录 CTA=未登录、扫码页无信号=unknown），未做各社交平台专属选择器。
- NAS 网页端未做社交分组/指纹 UI（同步载荷透传不受影响）。
- 指纹只对齐 UA 系统段 + 语言 + 时区 + 代理出口；不伪造 Canvas/WebGL/字体等深层指纹，平台风控仍可能识别内嵌窗口，WhatsApp/Telegram 扫码与各平台验证需用户本人完成。
- 真机未验证：6 个社交平台实际登录、指纹改后页面表现、24 保活内存占用、额度间隔改后主进程实际节奏。旧账号额度问题不在本轮范围，状态不变。
