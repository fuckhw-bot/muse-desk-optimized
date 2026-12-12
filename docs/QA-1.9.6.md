# QA 1.9.6

- 版本全渠道 1.9.6 / Android 10906（package.json、gradle、Manifest、APP_VERSION、UpdateManager、fpk manifest/server/cmd、README、CHANGELOG、安卓内嵌更新日志）。

## 1. 开屏安全模式自动弹

- 截图堆栈：onCreate → onCreateInternal:479 → setupEdgeToEdge:1110
  `window.getInsetsController()` 在用户 OEM 上抛异常，整页安全模式 UI。
- 修复：setupEdgeToEdge 每个 API 块独立 try/catch 记录日志，调用处再
  guardStartup 包一层；窗口装饰失败只降级默认状态栏，永不崩 onCreate。
- CrashGuard 改为连续失败计数：单次启动未完成/崩溃（6s 标记窗内划掉、
  一次性 OEM 异常、升级中断）不再进安全模式；连续两次失败才进，
  且不再自动弹窗（静默安全模式，日志仍可复制）。启动完成标记窗
  6s → 2s，减少误判。

## 2. 额度：导入账号有 %、原生 Muse 5/6 未知

- 诊断：导入账号的「已使用 x%」是 .maam 文件带过来的 quotaText 快照
  （applyMaamPayload 直接写入），不是实时检测成功的证据。
- 原生账号根因：1.9.5 列表后台全检 refreshAllNativeQuota 在后台线程
  里读 CookieManager/ProfileStore。Profile 的 CookieManager 是
  UI 线程对象，子线程读取抛异常/返回空 → header 为空直接跳过，
  副标题停留在「页面未提供额度数据」。打开账号路径
  extractQuotaNative 在 UI 线程收集，所以行为不一致。
  导入 Cookie 与 WebView 登录 Cookie 在同一个每账号 profile store，
  差别只在读取线程。
- 修复：nativeCookieHeader(a) 在 UI 线程统一收集（flush + 多域名
  合并），列表全检先在 UI 线程收集全部 header、后台只跑 HTTP；
  extractQuotaNative 复用同一收集器。列表检测失败后 125s 自动重试
  一次（对齐 2 分钟尝试冷却），不再等用户切 tab。

## 验证

- 安卓 check-icons OK（35）；PureLogicTest 263 项 ALL PASS（新增
  CrashGuard 连续失败判定 7 项）；build-manual 统一签名 APK
  badging 1.9.6/10906。
- 桌面 npm test fail 0；NAS 25 tests OK，fpk 构建+verify OK（1.9.6）。

## 真机未验证（明说）

- 用户 OEM 上 getInsetsController 异常是否只此一处（已逐块容错）；
- 原生 Muse 5/6 列表额度是否出数——若仍未知，设置→额度检测诊断
  的 Cookie 个数+状态码可定位（401/403=登录态问题，200 无信号=
  接口形状问题）。
