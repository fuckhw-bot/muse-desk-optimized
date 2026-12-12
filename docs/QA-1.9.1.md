# AI Pro 1.9.1 QA（额度原生直连 + Hark Cookie 导入引导）

- 版本：1.9.1 / Android 10901 全渠道统一（desktop package.json、Android
  build.gradle + AndroidManifest、APP_VERSION、NAS fpk manifest、README、
  CHANGELOG）。
- 背景：借鉴 ldjx7/multi-agent-account-manager（叠号，Apache-2.0）的公开
  行为——不用 WebView 做 Google 登录，真实浏览器捕获 Cookie 后协议
  HTTP 直连；clean-room 原创实现，NOTICE 已署名，无源码复制。
- 桌面额度（原生优先，页面探针兜底）：主进程
  `session.fromPartition(...).cookies.get({url})` 取账号分区 Cookie →
  会话 fetch（保留每账号代理）：
  - Muse：GET muse.ai/ HTML → 前 12 个 /_next/static/*.js → 提取
    fetchSubscriptionAction 的 createServerReference id → POST muse.ai/
    （next-action、accept: text/x-component、
    `[{"includeAgreement":true}]`）→ 解析 RSC subscription.usage
    percentUsed/resetsAt/topup。
  - Hark：GET app.hark.com/api/auth/get-session →
    GET /api/billing/summary（daily/pool used/limit、
    dailyResetsAt/poolResetsAt，紧的一窗在前）。
  - ChatGPT：GET /api/auth/session 取 accessToken → backend-api
    accounts/check、subscriptions、conversation/init、me 候选。
  - 诊断（设置→额度检测诊断 + 快照 + refresh-quota IPC 返回值）含来源
    （原生接口/页面探针）、已试接口路径:状态、action 是否找到；Cookie
    值/token 永不进诊断。手动重新检测在账号未打开/登录页也可走原生。
- 安卓额度：CookieManager.getCookie（账号 profile，Hark 合并
  app.hark.com+hark.com）+ HttpURLConnection 后台线程，Muse/Hark 同
  流程；失败回退页面探针，诊断合并原生已试接口。
- Hark 登录：Google 被拦截时首选「从真实浏览器导入 Cookie（推荐）」
  引导（Chrome 登录 app.hark.com → 导出扩展/开发者工具复制 → 粘贴；
  桌面自动定位 Cookie 输入框，安卓导入弹窗含步骤），邮箱密码登录保留，
  系统浏览器入口打开 app.hark.com。添加/编辑 Hark 账号文案同步。
- 验证：桌面 typecheck、test 120/120（新增 nativeQuota 10 项：Cookie
  头合并、chunk 截取、action id 提取/不乱猜、RSC 解析、Hark
  billing、Muse/Hark/ChatGPT fake-fetch 全流程、未登录、无 Cookie
  短路）、build（renderer+electron）；安卓 check-icons OK（39）、
  PureLogicTest 227 项 ALL PASS（新增 native 14 项）、统一发布签名
  APK badging 1.9.1/10901、apksigner v2+v3、证书
  54c6a5e3…a5319；NAS 25 tests OK、fpk build+verify OK（1.9.1）。
- 未验证（需真机/真实账号）：Muse/Hark/ChatGPT 原生接口对真实登录
  Cookie 的实际返回（本机无可用账号会话，未做真实请求）；Hark
  billing/summary 字段形状按调研结论 + 容错解析（嵌套/扁平/信封）。
- 本轮未 push、未打 tag、未发布 Release。
