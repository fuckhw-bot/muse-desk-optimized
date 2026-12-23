# QA 2.5.7

叠号 v0.9.12（4 commit：Windows 代理/卡顿、协议审批与群聊
视频接力、设置重构与英文 i18n；代理加载超时竞态、Muse
空间预览、Noise 握手重试与 Android 16 闪退；弹窗图片
防抖/布局/标签）对标，小版：稳定性与接力/审批安全抄入。

注：compare patch 中 `src/main.ts`（+2376/-1703）只有文件头、
无 patch 正文（GitHub compare 截断大文件），前端设置重构/
弹窗图片防抖/标签切换细节无法核实，未臆测其内容。

## 上游 diff 分类

- **额度**：本轮上游有协议层额度刷新（direct_chat.rs
  refresh_web_accounts_quota_via_api，经 Noise/协议 cookie
  调各平台 status API、apply_quota_only 占位符不覆盖真实
  值）。AI Pro 无 Noise/协议直聊地基，未抄该路径；其
  「占位符不覆盖」思想 AI Pro 额度合并已有等价守卫。
  **不宣称老账号额度已修；本轮未触及额度协议。安卓启动器
  图标本轮未触及，仍未真机验证。**
- 值得抄：群聊接力产出文件标注、vault/Stripe 审批危险词、
  account_email 归一化、代理加载超时竞态守卫、Android 16
  WebView 崩溃防护（safeSend/safeEval、渲染优先级、
  saved-state 层级移除、内存 trim 提前）。
- 已有等价实现、不重复造：安卓 onRenderProcessGone 恢复、
  destroyWebViewSafely、附件批次上限（10 个/100MB，上游
  webview 二进制总量 64MB 为其协议上传路径，AI Pro 群聊
  只提取文档文本、总量上限已存在）、桌面磁盘/媒体缓存
  上限与清缓存（main.ts disk-cache-size 64MB/media 32MB +
  存储分析，上游 Windows EBWebView 缓存扫描为 Tauri 路径）、
  同步不覆盖新登录（2.5.6 已抄）、Cookie 父域/`__Host-`
  （2.5.6 已抄）。
- 不抄：英文 i18n 全量、设置重构（main.ts 无正文且为其
  UI 结构）、welfare/赞助/社群二维码/遥测、Muse Space
  预览与 musespace 协议、Noise 握手重试/daemon 协议/
  协议审批决策、本地网关 media/min-interval/error-cooldown
  配置（AI Pro 无本地网关）、Windows 延迟 Cookie 导入与
  WebView2 浏览器参数（Tauri/WebView2 专属，Electron
  session 模型不同）、open_muse_network_url（Tauri 命令，
  AI Pro 账号页可直接打开链接）、sing-box/代理池细节。

## 抄入并优化

- **群聊接力产出文件标注**（桌面 `src/lib/groupRound.ts`
  relayMediaNames/relayMediaNote + BroadcastModal 接力
  prompt）：上一位回复里提到的产出媒体文件名（mp4/png/
  mp3 等，去重、上限 8）以
  `[上一位已产出文件（未随文本传递）: …]` 附到接力文本，
  下一位不再误以为视频/图片本身已随文本传过来（上游为
  真实媒体附件接力，AI Pro 群聊只传文本，故诚实标注未
  传递）。
- **自动批准危险词扩充**（桌面 `src/lib/autoApprove.ts` +
  安卓 `AutoApprove.java` 孪生）：DANGER 新增保险库/金库/
  钱包/vault/stripe/link checkout——上游 v0.9.12 协议
  审批新增 vault_preapproval 与
  stripe_link_checkout_approval 两类，AI Pro 的页面
  watcher 对同类弹窗一律不自动点。
- **账号邮箱归一化**（桌面 `src/lib/accountEmail.ts` +
  types.accountEmail + syncPayload 导出/解析/合并/旧格式
  转换）：同步/导入载荷的 accountEmail/account_email/
  邮箱形 alias 经严格校验（≤120、无空白、单 @、域名含
  点）后才存入账号并随同步传递，非法值直接丢弃、不冒充
  邮箱展示；旧载荷无此字段时保留本地值。
- **代理加载超时竞态守卫**（桌面 `src/lib/loadWatchdog.ts`
  + electron/viewManager did-start/did-stop-loading）：
  每次加载递增 generation 并武装看门狗——直连 30s、走
  代理（账号或全局）60s；仅当 generation 与 URL 仍为
  武装时那次且仍在加载才报「页面加载超时」，旧导航的
  定时器不再误杀新导航/已完成页面；迟到的加载完成会
  清除自己那次看门狗错误（不清除真实 did-fail-load 错误）。
- **安卓 Android 16 崩溃防护**（MainActivity）：账号页
  WebViewClient 回调内 10 处 evaluateJavascript 改走
  safeEval（渲染进程已死时不抛异常）；WebView 创建时设
  RENDERER_PRIORITY_IMPORTANT；onSaveInstanceState 移除
  `android:viewHierarchyState`（层级状态可致崩溃/包过大，
  本应用用自有字段恢复）；onTrimMemory 提前到
  RUNNING_MODERATE 清图片缓存。

## 验证

- 桌面 `npm test` 292/292 通过（新增 v0912Sync 4 项：
  接力媒体标注、邮箱归一化、看门狗竞态、vault/stripe
  危险词），`npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest 493 项 ALL PASS，
  `check-icons.sh` OK（34 icons）。
- NAS `python3 -m unittest discover -s nas/tests` 36 项 OK。
- 入口回归：「从叠号导入」桌面 Sidebar/SettingsModal、
  安卓 MainActivity 入口仍在且显眼。
- 全渠道 2.5.7 / Android versionCode 20507；grep 旧
  版本号只剩 docs/QA 历史记录。package-lock 只改顶部
  两处 version。

## 未真机验证

老账号额度、安卓启动器图标、名称自动刷新、双向导入
免重登、叠号导入入口（以上为既有未验证项，本轮未触及
额度/图标）；本轮新增：接力媒体标注的真实群聊效果、
vault/Stripe 类弹窗不被自动批准、accountEmail 跨端
同步往返、代理慢加载看门狗提示与迟到完成清除、安卓
Android 16 真机 WebView 稳定性。资产齐全不等于以上
已修好。
