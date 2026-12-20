# QA 2.5.3

叠号 v0.9.5（2026-12-19 发布，main `118c4b7`，单 commit 41 文件
+5442/-1267）对标，小版：.maam gzip v2 兼容、群聊粘贴/拖拽附件、
HEIC 头像、安卓 blob/data 下载、头像阶梯缩放。

## 上游 diff 分类

- **额度协议**：`protocol_muse.rs` 大改（+1728/-546）经逐项核对
  是直聊/群聊的审批可靠性（pending approval 抓取、可靠决策、
  Noise 重连刷新凭据、history 同步、pre-send 瞬态错误重试），
  **不涉及额度/subscription 协议**（diff 内无 quota/subscription
  变更）。AI Pro 无 Noise 直聊协议层（群聊为网页自动化），
  无对应移植点；**不宣称老账号额度已修**。
- 值得抄：同步包 gzip v2、粘贴/拖拽附件、HEIC、安卓下载桥、
  头像阶梯缩放+WebP、订阅占位节点过滤、自动审批 focus。
- 不抄：iOS 全套（AI Pro 无 iOS 端）、Tauri/WebView2/Windows
  软件渲染恢复（Electron 无对应物）、社交分屏全屏切换（AI Pro
  无社交分屏工作区，属花哨布局）、sing-box 订阅转换细节
  （ws headers/hy2 端口跳跃，AI Pro 无 sing-box 内核）、
  proxy pool failover（AI Pro 桌面无代理池运行时）、
  cloud_sync 登录态合并细则（AI Pro 同步模型不同，已有
  过期 Cookie 丢弃与域名白名单）、OAuth callback activity
  （AI Pro 安卓无自定义 scheme 回调）、React Flow/dagre 依赖
  （上游新 UI 框架，AI Pro 不引入）、APNG 头像尺寸提升
  （动态头像此前已明确不抄）。

## 抄入并优化

- **.maam gzip v2 兼容**（桌面 `electron/maamImport.ts`、安卓
  `MaamImport.java`）：上游 v0.9.5 大备份（>8MB）先 gzip 再
  AES-GCM 加密、envelope version=2，同步体上限 16MB→128MB。
  不跟进则新版叠号导出的大 .maam 在 AI Pro 直接报「不支持的
  备份版本」。现桌面/安卓均接受 v1+v2，按 gzip 魔数解压，
  解压上限 256MB 防 zip-bomb；文本上限同步 128MB。
- **桌面群聊粘贴/拖拽附件**（`BroadcastModal.tsx` +
  `lib/attachmentFiles.ts`）：问题框可 Ctrl+V 粘贴、拖入文档，
  与文件选择同一提取管线；剪贴板无名/无扩展名文件按 MIME
  补名；空占位文件丢弃；HEIC 图片明确提示群聊只提取文档
  文本（不假装能发图）。拖入时高亮边框。
- **桌面自定义头像 HEIC + 阶梯缩放**（`AccountModal.tsx`）：
  accept 增加 heic/heif，平台可解码时（macOS）转 WebP/JPEG，
  不可解码给出明确报错而非静默失败；上限 5MB→20MB（HEIC
  原图常超 5MB）；阶梯减半缩放保清晰。
- **头像抠图阶梯缩放**（`lib/avatarCutout.ts`）：工作尺寸
  72→96，中心方裁改为阶梯减半 + high 平滑，输出仍 WebP。
- **安卓 blob/data 下载**（`MainActivity.java` +
  `DownloadFiles.java`）：此前 blob/data 链接只能提示「请在
  页面内保存」。现页面脚本拦截 download 属性的 blob/data
  锚点（含程序化 click），分块 base64 经桥传 Java，文件名
  清洗（去路径/控制字符/限长），单文件上限 64MB（上游
  256MB，此处收紧防页面填满手机），同时最多 4 个；图片
  （非 svg/图标）存相册 Pictures/AI Pro，其余存系统下载
  目录（MediaStore IS_PENDING 发布，失败删除半成品）；
  1.5 秒同链接去重。普通 http(s) 下载文件名清洗同步复用。
- **安卓自定义头像**：阶梯减半缩放至 256；HEIC 无法解码时
  明确提示转 JPG/PNG（系统可解码的设备直接可用）。
- **订阅占位节点过滤**（桌面 `lib/parsers.ts`）：剩余流量/
  套餐到期/官网地址等假节点不再被分配给账号。优化差异：
  上游连 loopback 节点一并丢弃，AI Pro 用户会粘贴本地
  Clash 代理（127.0.0.1:7890），故只按信息名过滤。
- **自动审批 focus**（桌面 `lib/autoApprove.ts`、安卓
  `AutoApprove.java`）：点击「本次允许」前先 focus
  （preventScroll），部分页面无焦点时 click 无效。既有
  安全边界不变（仅本次允许、auth 路径永不点、每钮≤2 次）。

## 未抄（及原因）

见上「上游 diff 分类」。另：上游桌面原生剪贴板图片读取/
HEIC 系统转换（sips/PowerShell）未抄——Electron 渲染进程
粘贴已覆盖文档场景，头像走浏览器解码，不引入 shell 调用。
安卓 OAuth 回调去重/pending 持久化未抄——AI Pro 无对应
回调通道。桌面社交分屏、iOS 下载/相册、sing-box 均无
对应物。本轮 diff 无额度/图标修复；
**不宣称额度/图标已修**。

## 验证

- 桌面 `npm test` 255/255 通过（新增 attachmentFiles 5 项、
  maam gzip v2 1 项），`npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest 454 项 ALL PASS
  （新增 maam gzip/DownloadFiles 13 项），`check-icons.sh` OK。
- 入口回归：「从叠号导入」桌面（侧栏+设置）/安卓入口仍在。
- 全渠道 2.5.3 / Android versionCode 20503。

## 未真机验证

大体积 .maam（gzip v2）真机导入、群聊粘贴/拖拽真机手感、
HEIC 头像在 Windows/macOS/安卓各机型的解码情况、安卓
blob/data 下载与相册保存、老账号额度、安卓启动器图标、
名称自动刷新、双向导入免重登、叠号导入入口。
