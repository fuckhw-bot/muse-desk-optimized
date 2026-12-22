# QA 2.5.6

叠号 v0.9.8–v0.9.11（v0.9.11 于 2026-12-21T17:34:13Z 发布，
main `fb02e6b`，自 v0.9.7 水位起 8 commit）对标，小版：
稳定性修复抄入（同步覆盖、空闲轮询、焦点抖动、Markdown
防护、媒体保存、安卓下载分类与 Cookie 域）。

注：compare patch 中 `src/main.ts`（+1724/-178）与
`website/guide.js` 只有文件头、无 patch 正文（GitHub compare
截断大文件），前端渲染细节以 Rust/Android 段与 styles.css
类名推断，未臆测其内容。

## 上游 diff 分类

- **额度协议零触及**：全 diff grep `quota` 命中仅 README
  改写与本地 MCP 工具只读暴露既有 `quota_text/quota_percent`
  字段；`subscription` 命中为代理订阅节点（sing-box），与
  Muse/Hark 订阅额度无关。protocol_muse.rs 改动在 Noise
  直聊回复恢复/settle。**不宣称老账号额度已修；本轮未触及
  额度协议。安卓启动器图标本轮未触及，仍未真机验证。**
- 值得抄：登录后同步不覆盖、空闲轮询退避、焦点抖动去重、
  Markdown 死循环防护、群聊拒绝/报错 settle、媒体保存到
  下载、拖放附件暂存上限与过期清理、安卓视频进相册、
  Cookie 父域导出去重与 `__Host-` 修正。
- 已有等价实现、不重复造：窗口尺寸/最大化记忆（桌面
  main.ts 已存 bounds+isMaximized 并钳制到连接显示器）、
  云同步异步加密+失败退避（桌面 encryptSyncJsonAsync +
  1m→15m 退避、安卓同）、安卓账号页深色主题（MainActivity
  isDark 全套 + WebView algorithmic darkening）、后台休眠
  （keepAlive 分级 backgroundThrottling + 自动休眠）、
  代理探测/出口 IP（v2.5.5 已抄）、一键群发（BroadcastModal
  已有）、认证轮询退避（profile poll 已 30s）。
- 不抄：welfare/赞助横幅/抽奖/绑邮箱/遥测、社群二维码、
  iOS 全套、sing-box 内核/代理池/节点目标测试（无节点池
  UI，出口 IP 测试已覆盖）、本地 MCP 服务与画布工作流
  （diehao_* 工具/studio canvas，AI Pro 无画布与本地 MCP
  地基，硬做即假入口）、Pro 授权 UI、Tauri/WebView2 焦点
  与恢复机制（只抄思想）、`AcceptAllCertsVerifier` 跳过
  证书校验的代理探测（不安全，明确不抄）、官网 guide
  重写、Noise 直聊协议细节（无 protocol 地基）。

## 抄入并优化

- **同步不覆盖新登录**（桌面 `src/lib/syncPayload.ts`
  planAutoSync + 安卓 `SessionSync.planAutoSync` 五参版 +
  MainActivity nasAutoSync）：首次同步原为远端直接下载
  覆盖；若本地登录 session 收集时间晚于远端文件，改为
  merge-upload 合并，刚登录的账号不再被旧同步文件冲掉。
  其余计划不变（starter 账号仍不覆盖已建立的同步文件）。
- **空闲轮询退避**（桌面 `src/lib/autoApprove.ts` + 安卓
  `AutoApprove.java` 孪生）：自动批准 watcher 的 1.2s
  interval 降为兜底，空扫退避 1.2→2.4→6→12s（跳 tick，
  不新增定时器链）；MutationObserver 仍在 DOM 变化后
  250ms 扫描并重置退避，授权弹窗响应不劣化。
- **焦点抖动去重**（`src/lib/keepAlive.ts` shouldWakeTab +
  `electron/viewManager.ts` wakeTab）：同一 tab 400ms 内
  重复 wake（激活/关弹窗/窗口聚焦/加载完成叠加）不再
  重复派发 resize/visibility/focus；新请求键盘焦点仍放行。
- **Markdown 防护**（`src/lib/features.ts` markdownToHtml）：
  备忘录预览输入上限 100k 字符（截断并标注，存储不动），
  单行超 20k 跳过 inline 正则格式化，防粘贴大文本卡死
  渲染进程。
- **群聊 settle**（`src/lib/groupRound.ts`）：回复已拒绝/
  报错、问用户选择、或含 widget 占位符时，即使带异步
  媒体承诺词也不再延长到 180/420s 等待（原创词表）。
- **桌面媒体保存**（`electron/menu.ts`）：账号页右键新增
  「视频另存为…/音频另存为…」+复制地址，走同 session
  下载（Cookie/代理/下载条），此前只有图片能保存。
- **附件暂存上限**（`src/lib/attachmentFiles.ts`
  selectAttachmentBatch + BroadcastModal）：群聊附件
  最多 10 个且总量 100MB（此前单文件 50MB、总量可达
  500MB 进渲染进程），超限明确提示未添加个数。
- **安卓下载分类**（`DownloadFiles.java` galleryKind +
  MainActivity saveBlobDownload）：blob 下载图片→
  Pictures/AI Pro、视频→Movies/AI Pro、音频→Music/AI Pro
  （上游只做视频，音频为优化扩展），相册插入失败回退
  Downloads 不丢文件；normalizeMime/extensionForMime
  补视频/音频扩展名（mp4/mov/mkv/3gp/avi、mp3/wav/ogg/
  m4a/flac/aac），octet-stream 的视频/音频也能正确路由。
  http 下载仍走 DownloadManager 到下载目录，未改。
- **安卓 Cookie 域修正**（`SessionSync.java` +
  MainActivity collectSessions）：导出按父域优先排序，
  父域 Cookie 在子域查询重复出现时去重；`__Host-`
  Cookie 导出为精确 host（无前导点）；导入
  cookieSetString 对 `__Host-` 去掉 Domain 属性并强制
  Secure+Path=/，`__Secure-` 强制 Secure——此前带
  Domain 的 `__Host-` 会被 Chromium 拒绝、登录态静默
  写不进去。桌面同修（`cookieWriteShape`，同步应用与
  导入两条写入路径）。
- **安卓暂存过期清理**（MainActivity onCreate 后台线程）：
  blob 下载中断遗留的 cache/blob-downloads .part 文件
  超过 24h 自动删除。

## 验证

- 桌面 `npm test` 288/288 通过（新增同步计划/Cookie
  形状、群聊拒绝 settle、wake 去重、Markdown 上限、
  自动批准空闲退避、附件批次上限用例），
  `npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest 493 项 ALL PASS
  （新增 21 项），`check-icons.sh` OK（34 icons）。
- NAS `python3 -m unittest discover -s nas/tests` 36 项 OK。
- 入口回归：「从叠号导入」桌面 Sidebar/SettingsModal、
  安卓 MainActivity 入口仍在且显眼。
- 全渠道 2.5.6 / Android versionCode 20506；grep 旧
  版本号只剩 docs/QA-2.5.5.md 历史记录。package-lock
  只改顶部两处 version。

## 未真机验证

老账号额度、安卓启动器图标、名称自动刷新、双向导入
免重登、叠号导入入口（以上为既有未验证项，本轮未触及
额度/图标）；本轮新增：首次同步新登录合并的真实
WebDAV/NAS 往返、自动批准退避下后台授权弹窗响应
时延、wake 去重后账号切换焦点手感、右键保存视频/
音频实机下载、安卓视频进 Movies/音频进 Music 相册
可见性与回退、__Host- Cookie 同步后登录保持、附件
总量超限提示。资产齐全不等于以上已修好。
