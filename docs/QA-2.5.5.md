# QA 2.5.5

叠号 v0.9.6（2026-12-20 发布）+ v0.9.7（2026-12-21 发布，main
`8cf641e`，4 commit）对标，小版：代理探测分类/出口 IP 竞速/
SOCKS5 系统前置、下载 MIME 与文件名、弹窗文件链接、群聊 settle。

## 上游 diff 分类

- **额度协议零触及**：全 diff grep `quota` 零命中；
  `subscription` 仅 widget kind 名、抽奖奖品 payload、sing-box
  节点函数改名。protocol_muse.rs 改动全在 Noise 直聊回复
  完整性（widget 替换、媒体推断、followup watcher）。
  **不宣称老账号额度已修。**
- v0.9.7 仅 1 行：welfare 共享 HTTP 客户端改走平台统一
  builder，修 v0.9.6 自身引入的安卓闪退。AI Pro 不抄 welfare，
  与我们无关。
- 值得抄：代理探测错误分类+桥错误上浮、出口 IP 竞速、
  SOCKS5 经系统前置代理、安卓下载 MIME 规范化、文件名
  字节级截断/保留名/query 文件名、弹窗文件链接分类、
  群聊 settle 判定思想、占位符清理。
- 不抄：welfare 全部（赞助/抽奖/绑邮箱/遥测）、社群二维码、
  iOS 全套、sing-box 内核/代理池/中转、可信 CDN 白名单与
  导航 Deny 改道（架构不同）、Noise widget 结构化解析与
  followup watcher（无 protocol 地基）、液态玻璃 morph
  （无 morph 动画）、modal/zoom 推断守卫（Tauri 特有）、
  控电脑徽章移除（无此功能）、同步 seq 缺口（事件流模型，
  AI Pro 快照合并已等价覆盖）。

## 抄入并优化

- **桌面代理探测分类**（`src/lib/proxyProbe.ts` +
  `electron/proxyBridge.ts` + `proxyTest.ts`）：桥错误留痕
  （按代理 key、15s 消费式、噪声过滤、剥凭据），不再静默
  吞错；探测错误映射中文（407 认证、隧道失败、拒绝连接、
  建连/响应超时、DNS、证书、节点立即断开）。出口 IP 改
  ipwho.is+ipify+Cloudflare trace 三源并发竞速、12s 预算，
  修非 2xx/success:false 不走 fallback 的现存 bug，IP
  合法性校验；不抄 ip-api 明文兜底。
- **SOCKS5 经系统前置代理**（`proxyBridge.ts` +
  `main.ts` resolver）：公网 SOCKS5 上游先经系统代理
  （Electron `session.resolveProxy`，覆盖系统设置/PAC/
  注册表，免手写解析）再连落地，防环、私网直连、前置
  失败 fail-closed 不回退直连，路由标签展示。CONNECT
  超时 10→12s。parsers 补 socks5h。
- **桌面弹窗文件链接**（`src/lib/downloadUrl.ts` +
  `viewManager.ts`）：window.open 指向文件（收窄扩展名表，
  不含可执行/svg/txt/json）或 disposition 提示时改走同
  session 下载，不再留空白弹窗；站内导航不受影响。
- **群聊 settle**（`src/lib/groupRound.ts` +
  `BroadcastModal.tsx` + `theater.ts`）：回复承诺异步生成
  媒体时延长等待（视频约 420s、图片/音频/未指明约 180s，
  强承诺词才算、「请稍等」不算），问用户选择立即结束，
  超时文案改实际秒数；提取文本剥 `[[hatch_widget:...]]`
  裸占位符。
- **安卓下载**（`DownloadFiles.java` + `MainActivity.java`）：
  MIME 规范化（image/jpg 纠正、octet-stream/空按扩展名
  反推，blob 与 http 两路共用，修 v2.5.3 相册路由漏网）；
  文件名 120 字符/200 字节双限截断不切代理对、尾部
  点空格修剪、Windows 保留名前缀；签名 URL query 文件名
  提取（filename/download_name/内嵌 disposition，解码
  一次、净化在后）。DownloadManager 目的地未改，图片
  进相册仍为 blob 路径独有。

## 验证

- 桌面 `npm test` 280/280 通过（新增 proxyProbe/
  downloadUrl/groupReplySettle/proxyBridge 用例），
  `npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest 472 项 ALL PASS
  （新增 18 项），`check-icons.sh` OK（34 icons）。
- 入口回归：「从叠号导入」桌面 Sidebar/SettingsModal、
  安卓 MainActivity 入口仍在。
- 全渠道 2.5.5 / Android versionCode 20505。

## 未真机验证

系统代理/PAC 下 SOCKS5 前置链与 resolveProxy 返回格式、
带认证系统代理、出口 IP 竞速真实响应、弹窗文件链接实机
下载、群聊生视频长等待、安卓 octet-stream 图片进相册、
签名 URL 文件名、老账号额度、安卓启动器图标、名称自动
刷新、双向导入免重登、叠号导入入口。

## v2.5.4 草稿说明

v2.5.4 标签构建中 Windows/macOS 在 `npm test` 失败：新增
proxyProbe 测试的 delay 帮手用了 `.unref()`，CI 上测试文件
进程无其他句柄保活事件循环，定时器未触发、pickExitIp 的
Promise 被 cancelledByParent（本地因并行文件保活未暴露）。
v2.5.4 仅草稿 4 资产、未发布；v2.5.5 去掉 unref 后重打，
功能与 2.5.4 相同。
