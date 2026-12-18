# QA 2.5.0

叠号 v0.9.1（2026-12-17 发布）+ v0.9.2（2026-12-18 发布，main
`92bad62`；上次对标 v0.9.0）对标。v0.9.1 主体是 Gemini 原生协议，
v0.9.2 是稳定性版（启动兜底、本地诊断、状态防乱序、协议重试）。

## 抄入并优化

- **防休眠显式开关**（桌面，v0.9.1 preventSleep）：设置→后台保活
  下新增「防止系统休眠」，默认关、仅本机（不进同步包，已核
  syncPayload 白名单双重拦截）。开时 powerSaveBlocker 切
  `prevent-display-sleep`，关时回强保活的
  `prevent-app-suspension`；类型变化先停旧再启新。
- **WebView bounds/zoom 去重**（桌面，v0.9.1）：layout 三处
  setBounds 与五处 setZoomFactor 加实例级缓存，几何/倍率相同跳过
  原生调用，减少切号/拖拽分屏闪烁；不改布局计算。
- **安卓本地网络权限**（v0.9.1）：Manifest 声明
  ACCESS_LOCAL_NETWORK；SDK≥37 时在打开 NAS 同步入口才运行时
  请求、只问一次（优化：不在冷启动弹）。
- **启动兜底 boot shell**（桌面，v0.9.2）：index.html 内联深/浅
  加载提示+watchdog，12 秒未挂载显示捕获错误+「重新加载」，
  不再白屏无提示；React 挂载后自动替换。
- **快照单调序号防乱序**（桌面，v0.9.2）：主进程 getSnapshot
  递增 stateSeq，渲染层两条快照路径（invoke+推送）都过
  snapshotGuard，旧序号丢弃，防异步竞态回滚界面。
- **自动批准收紧三条**（桌面+安卓同步，v0.9.2）：认证路径
  （login/oauth/2fa/verify 等）不点、空审批记录面板不点、
  「批准/确认」等歧义短文案须有明确权限语境才点；「本次允许」
  维持原行为。只减少点击，默认关/白名单/危险词不变。
- **安卓崩溃日志脱敏**（v0.9.2 observability 规则）：CrashGuard
  写入与读出（显示/复制）双过脱敏——邮箱、手机号、Bearer、
  token/api_key 等键值、Cookie 头、JWT、家目录用户名。
  NOTICE 已署名（Apache-2.0）。

## 未抄（及原因）

- Gemini 原生协议+浏览器扩展自动吸 Google Cookie、Muse/Dot/Cue
  协议修复、协议重试/TLS 迁移：私有协议逆向+登录态高风险，
  老账号额度未真机验证前不叠加（延续既定立场）；AI Pro 已有
  Gemini 网页账号。
- 匿名遥测+诊断一键上报：默认开启上报第三方服务器，个人自用
  不抄；只抄本地脱敏。
- 桌面控制队列/macOS AX、社交分屏模式、特别感谢页/交流群：
  无宿主功能/依赖闭源扩展/用户已删 About 类入口。
- 同步「全量配置」二档开关：涉及同步包内容面，留待单独一轮
  做净化子集（永不含密钥/本地命令）。
- 本轮叠号 diff 无额度/图标修复；**不宣称额度/图标已修**，
  仍待真机验证。

## 验证

- 桌面 `npm test` 237/237（新增 snapshotGuard、powerBlockerType、
  autoApprove 三守卫用例），`npm run typecheck` 通过。
- 安卓全源码 javac 通过，aapt2 link 通过且 dump permissions
  确认 ACCESS_LOCAL_NETWORK 入包，PureLogicTest 427 项 ALL PASS
  （新增 redact 12 项+自动批准守卫 3 项），`check-icons.sh` OK
  （34 图标）。
- NAS `python3 -m unittest discover -s nas/tests` 36 tests OK。
- 入口回归：「从叠号导入」桌面+安卓共 15 处仍在；群聊入口未动。
- 全渠道 2.5.0 / Android versionCode 20500（桌面 package.json、
  lockfile 仅顶层两处、安卓 gradle/Manifest/APP_VERSION/
  UpdateManager、NAS manifest/server.py/cmd/main、README）。

## 未真机验证

防休眠实际阻止系统休眠、bounds/zoom 去重无视觉回归、boot shell
在真机冷启动的表现、Android 16+ 本地网络权限授予、自动批准在
真实页面表现、老账号额度、安卓启动器图标、名称自动刷新、
双向导入免重登、叠号导入入口。
