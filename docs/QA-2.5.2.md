# QA 2.5.2

叠号 v0.9.4（2026-12-18 发布，main `04372a1`）对标，小版：
安卓无 MULTI_PROFILE 时的 Cookie 隔离回退 + Muse 头像黑底抠图。

## 抄入并优化

- **安卓 LegacyCookieVault**（`LegacyCookieVault.java`）：本机
  WebView 不支持多配置隔离时，切换账号前把当前账号 Cookie
  快照进各自的加密 Cookie 库（AndroidKeyStore AES-GCM，上游为
  明文 prefs，此处优化为加密且密钥不可用时不落明文），按域名
  过期共享存储中两账号的 Cookie 后恢复目标账号的（上游为
  removeAllCookies + 清 WebStorage，此处域名级处理，其他平台
  Cookie 与 localStorage 不受影响）。导入/同步/叠号导入对非
  当前账号的 Cookie 只写其 Cookie 库，不污染共享存储；非当前
  账号额度检测与备份收集改读其 Cookie 库；删除/修复后台账号
  不再退出当前账号；同域名后台 WebView 延迟加载，避免用当前
  账号会话抓身份/额度。诚实边界：localStorage/IndexedDB 在
  此类设备上仍共享，只隔离登录 Cookie。
- **桌面 Muse 头像黑底抠图**（`lib/avatarCutout.ts`）：边框
  多数近黑才从边框 flood-fill 抠除连通暗背景并按内容包围盒
  居中，仅处理本地 data URL 头像（远程 URL 不碰，避免 CORS
  污染），缓存上限 64，失败回退原图。NOTICE 已署名
  （Apache-2.0）。

## 未抄（及原因）

- 动态 APNG 头像捕获：花哨且重，与「去花哨、核心稳定」方向
  不符；静态抠图已覆盖黑底头像问题。
- telemetry flush 触发点：AI Pro 无遥测/远程上报，不引入。
- Tauri/Rust 构建 profile、consumer ProGuard 规则：AI Pro
  安卓 minify 关闭、桌面为 Electron，无对应物。
- 同步弹窗关闭钮：AI Pro 各弹窗已有统一关闭钮。
- 本轮 diff 无额度/图标修复；**不宣称额度/图标已修**。

## 验证

- 安卓全源码 javac（build-manual）通过，PureLogicTest 441 项
  ALL PASS（新增 Vault 纯逻辑 14 项），`check-icons.sh` OK。
- 桌面 `npm test` 249/249 通过（新增 avatarCutout 10 项），
  `npm run typecheck` 通过。
- 入口回归：「从叠号导入」桌面/安卓入口仍在。
- 全渠道 2.5.2 / Android versionCode 20502。

## 未真机验证

无 MULTI_PROFILE 设备上的 Cookie 隔离切换/额度/导入恢复、
头像抠图真机观感、老账号额度、安卓启动器图标、名称自动
刷新、双向导入免重登、叠号导入入口。
