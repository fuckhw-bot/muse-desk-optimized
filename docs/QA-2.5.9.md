# QA 2.5.9

注：v2.5.8 标签的 macOS CI 排队后被取消（草稿 8 资产，
未发布），按发版铁律升小版本 2.5.9 重打标签，代码内容
与 2.5.8 相同（仅版本号）。

叠号 v0.9.13（单提交 c34fa71，47 文件 +5124/-725：前端增量
热更与最低版本校验、macOS 13 兼容、群聊媒体互传、小豆多媒体
同步、前置代理直连与 vless 支持、WebDAV 导入修复）对标，
小版：代理三态、WebDAV 重定向、媒体嗅探抄入。

## 上游 diff 分类

- **额度**：本轮上游无额度协议改动（protocol_muse/xiaodou
  改动为媒体拉取/同步）。**不宣称老账号额度已修；本轮未触及
  额度协议（安卓额度请求仅新增可选前置代理链路，默认行为
  不变）。安卓启动器图标本轮未触及，仍未真机验证。**
- 值得抄：账号级前置代理+直连落地（proxy_bridge/
  accounts_proxy/storage）、WebDAV 手动重定向修复
  （sync_bundle）、媒体魔数嗅探与 URL 分类（media_cache/
  protocol_client）、群聊接力媒体 kind 标注（group_chat）、
  批量 Cookie 多段 JSON 解析（main.ts）。
- 已有等价/不适用：群文件弹窗+媒体转发到输入框——AI Pro
  群聊为文本提取接力、无媒体缓存/附件转发地基，硬抄等于
  半成品入口，未抄（仅 kind 标注）；移动滑 tab/账号行防
  挤压/底栏溢出为其移动 Web UI，AI Pro 安卓为原生 UI，
  不适用；同步包大媒体剥离——AI Pro 同步载荷不含群聊
  历史/data: 媒体（头像仅 https），无此病灶；WebDAV 结果
  就近显示——AI Pro 同步结果已在设置页就近反馈。
- 不抄：前端增量热更整套（hot_update.rs+vite hotdist
  loader，Tauri 自定义协议+官方服务器，AI Pro 整包更新、
  NAS 服务端发页面）；最低版本强制/宽限（个人自用强弹
  锁死自己无意义，且上游无公钥时接受未签名策略）；macOS
  13 WKWebView 降级（Electron Chromium partition 不涉及）；
  Turnstile/福利/赞助/二维码/遥测；英文 i18n；Liquid
  Glass 透镜缩放（无此 UI）；Muse Noise/daemon 大媒体与
  小豆私有协议多媒体（无协议直聊层，WebView 路线）；vless/
  vmess/ss/hy2 节点作前置（需 sing-box 内核，AI Pro 无，
  仅 socks/http 两跳；节点链接在 UI 明示需本地客户端转
  端口，导入时计数跳过）；NSIS WebView2（Electron 自带
  Chromium）；128MB 整包响应上限（OOM 风险）。

## 抄入并优化

- **账号级前置代理 + 直连落地**（桌面
  `electron/proxyBridge.ts` ProxyBridgeOptions/缓存键三维/
  链式握手 + `types.ts` proxyRelayUrl/proxySkipSystemProxy +
  AccountModal 前置输入/直连勾选/测速同路 + viewManager
  应用与变更重应用 + store 互斥清洗 + maamImport
  proxyRelayUrl/proxy_relay_url 导入；安卓 Account 字段
  本地存取/同步往返/叠号导入 + NativeQuota 额度请求链式
  前置）：链路 前置→落地→目标，仅 socks/http(s)；与直连
  二选一、互斥清洗；前置不通/格式不支持/vless 链接一律
  显式报错 fail-closed（上游静默丢弃坏前置，我们不学）。
  桌面代理字段仍不进同步载荷（含凭据）；安卓沿用既有
  proxyUrl 同步行为一并带 relay/skip（加密信封内）。
- **WebDAV 导入修复**（桌面 `electron/main.ts` syncHttp +
  安卓 `MainActivity.webdavOnce`）：手动跟随重定向（GET/
  HEAD 及保 body 的 307/308，上游 PUT 不跟随我们补上），
  最多 5 跳、相对 Location 解析、拒 https→http 降级、
  跨 origin 剥 Authorization；GET/PUT/POST 超时 20s→180s
  （元数据 30s）；桌面响应流式封顶 32MB（不再整包缓冲）。
- **媒体魔数嗅探**（桌面 `src/lib/mediaSniff.ts` +
  BroadcastModal 附件 octet-stream 时嗅探定型；安卓
  `DownloadFiles.sniffMime` + blob 下载保存前嗅探进相册）：
  png/jpg/gif/webp/heic/avif/mp4/webm/mp3/wav/pdf 文件头
  识别，仅填补缺失/泛型声明，不覆盖可信 MIME。
- **媒体 URL 分类**（mediaSniff.classifyMediaUrl +
  downloadUrl）：`.image` 后缀、`mime_type=video/image/
  audio` 提示、字节系 CDN 路径标记识别为媒体下载。
- **群聊接力媒体 kind 标注**（groupRound.relayMediaSummary）：
  接力注记从文件名升级为 `cat.mp4 (video)` 形式。
- **批量 Cookie 多段解析**（parsers.parseCookies）：
  `别名----...----{JSON}` 取最后一段 JSON，别名/密码段
  丢弃。

## 验证

- 桌面 `npm test` 299/299 通过（新增 v0913Sync 7 项：
  魔数嗅探、URL 分类、kind 标注、批量 Cookie、桥缓存键、
  前置链路真隧道 relay→landing→target、直连跳过系统
  代理解析），`npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest 497 项 ALL PASS
  （新增 sniff 4 项），`check-icons.sh` OK（34 icons）。
- NAS `python3 -m unittest discover -s nas/tests` 36 项 OK。
- 入口回归：「从叠号导入」桌面 Sidebar/SettingsModal、
  安卓 MainActivity 入口仍在且显眼。
- 全渠道 2.5.9 / Android versionCode 20509；grep 旧
  版本号只剩 docs/QA 历史记录。package-lock 只改顶部
  两处 version。

## 未真机验证

老账号额度、安卓启动器图标、名称自动刷新、双向导入
免重登、叠号导入入口（以上为既有未验证项，本轮未触及
额度/图标）；本轮新增：前置代理链路与直连落地在真实
Clash/落地组合下的出口、WebDAV 重定向型服务器（如补
尾斜杠/反代）导入导出、octet-stream 媒体嗅探进相册、
安卓额度经前置代理。资产齐全不等于以上已修好。
