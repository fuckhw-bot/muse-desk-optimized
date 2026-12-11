# MuseDesk 优化审计（v1.5.3）

> 对象：[Uki1206/muse-desk](https://github.com/Uki1206/muse-desk)（MIT License），Electron 33 + React 19，约 9,820 行 TS/TSX。
> 方法：静态代码审查（未在 Windows 真机运行）。每条标注 ****（代码里可直接确认）或 ****（推断/经验，未实测）。
> 优先级：P0 = 建议尽快做；P1 = 明显收益；P2 = 长期改善。

---

## 先说做得好的地方（已核实）

- 主窗口与账号 WebContentsView 都是 `contextIsolation: true, nodeIntegration: false, sandbox: true`（`electron/main.ts:173-175`、`electron/viewManager.ts:385-393`），弹窗继承账号 partition 且同样沙箱化（`viewManager.ts:340-380`）。
- 每个账号独立 `persist:muse-acct-<id>` partition（`viewManager.ts:160-162`），Cookie/LocalStorage 天然隔离，这是整个产品成立的地基。
- PIN 用 scrypt + 随机盐 + `timingSafeEqual`（`electron/privacy.ts:21-40`），实现正确。
- 配置落盘是「写 tmp + rename」的原子写（`electron/store.ts:145-155`），不会写一半损坏。
- 已有自动休眠（默认 30 分钟）、手动休眠、内存指标展示、后台预热上限 3 个账号——说明作者已经意识到多 WebContentsView 的内存问题，优化是在这个基础上再往前走。

---

## P0：安全与隐私

### 1. 删除账号不清 partition 数据

`deleteAccount()`（`viewManager.ts:1332-1344`）只休眠视图、删配置，**没有** `clearStorageData()`，也没有删 `userData/Partitions/muse-acct-<id>` 目录。后果：用户以为删掉的账号，其 Cookie（含登录态）仍完整留在磁盘上，且随「完整环境备份」被一并导出；账号越多，孤儿分区越占盘。

**改法**：删除时先确认对话框，然后对该 partition `clearStorageData()+clearCache()` 并删除分区目录；或提供「删除账号 / 删除账号并清除登录数据」两个选项。`clearAccountSession()`（`viewManager.ts:1257-1272`）已有现成实现可复用。
**收益**：消除最实际的隐私残留 + 磁盘回收。

### 2. 环境备份是明文 zip，且包含全部登录态

`backupEnvironment()`（`privacy.ts:66-111`）把 `musedesk-config.json`（含 PIN 哈希、代理地址）和整个 `Partitions/`（所有账号 Cookie）打成**无加密** zip。谁拿到这个 zip，谁就能恢复出全部账号登录态。UI 标题有提示「含账号配置与登录状态」，但没有密码保护选项。

**改法**：导出时可选设置备份密码，用 scrypt 派生密钥 + AES-256-GCM 加密（Node `crypto` 内置，不加依赖）；最低限度也要在导出前弹强警告并默认排除已删除账号的孤儿分区（见第 1 条）。
**收益**：备份从「万能钥匙」降级为可安全存放的文件。

### 3. 恢复备份的 zip 解压无路径穿越防护

`restoreEnvironment()`（`privacy.ts:113-175`）用 PowerShell `Expand-Archive` 解压用户选的 zip，再把 `Partitions/` 覆盖进 userData。若 zip 内含 `../` 路径条目，`Expand-Archive` 的行为依赖版本，可能写到临时目录之外；恢复后直接 `app.relaunch()` 加载这些会话数据，等于执行导入方的完整环境。

**改法**：解压后校验每个条目的规范化路径都在临时目录内；校验 config 的 schema/版本；恢复前先备份当前环境以便回滚。
**收益**：堵住恶意备份包的写文件面。

### 4. 没有权限请求处理

全仓没有 `setPermissionRequestHandler` / `setPermissionCheckHandler`。Electron 默认对 `media`、`geolocation`、`notifications` 等权限的处理是放行或走默认策略，账号页（muse.ai 及其跳转的第三方 OAuth 页）请求摄像头/麦克风/定位时没有应用层拦截与提示。

**改法**：给每个账号 session 装权限处理器，默认拒绝 media/geolocation，notifications 按账号设置放行，并记录日志。
**收益**：多账号场景下权限面可控，也避免某个账号页静默拿到设备权限。

### 5. 更新包无代码签名时，自动更新的信任链只剩 GitHub

`electron/updater.ts` 用 electron-updater 从 GitHub Releases 拉更新，`autoInstallOnAppQuit=true`；`package.json` 的 build 配置里没有 Windows 代码签名证书配置，CI（`.github/workflows/release.yml`）也未见签名步骤。未签名 + 静默安装意味着：发布账号或 Release 资产一旦被替换，用户端无签名校验可拦。

**改法**：至少在 Release 资产旁发布 SHA-256 并在应用内校验；有条件时上代码签名（OV/EV 或 Azure Trusted Signing）。`autoInstallOnAppQuit` 可改为「下载后提示、用户确认再装」作为默认。
**收益**：供应链风险显著下降。

---

## P1：性能与内存（多 WebContentsView 是核心成本）

### 6. 预热默认开启且不可见视图不节流到加载完成

`preloadAccounts` 默认 `true`（`store.ts:25-40`），启动后预热最多 3 个非活跃账号（`viewManager.ts:563-583`），且新建视图 `setBackgroundThrottling(false)` 直到 `did-stop-loading`（`viewManager.ts:408-410, 470-478`）。每个预热账号 = 一个完整 Chromium 渲染进程 + muse.ai 全量 JS。账号多、机器内存小时，启动即多吃数百 MB 到 1GB+。

**改法**：
- 预热数量按系统内存自适应（如 `os.totalmem()` 分档：8GB→0、16GB→2、32GB→3），或只预热置顶账号；
- 预热改为「先加载到登录态确认就停」或延迟到主窗口空闲（`requestIdleCallback` 等价物：主进程用 `powerMonitor`/空闲计时）；
- 给设置项加文案说明内存代价。
**收益**：低配机器启动内存与 CPU 峰值明显下降，秒切体验在高配上保留。

### 7. 常驻定时器偏多且与可见性耦合不完全

ViewManager 构造器里 4 个常驻 interval：休眠检查 60s、内存指标 5s、冷却检查 15s、资料轮询 4s（`viewManager.ts:138-141`），main 另有闲置锁定 30s（`main.ts:204-209`）。内存指标与资料轮询已做窗口可见性检查（好评），但休眠/冷却检查在窗口隐藏到托盘时仍全速跑；4s 资料轮询对可见账号反复 `executeJavaScript` 抓头像/名字（`viewManager.ts:600-610` + `profileSync.ts:387`），登录后其实很少变化。

**改法**：资料同步改为事件驱动（导航完成 + 手动刷新），轮询降到 60s 或仅在名字仍是占位符时；托盘隐藏时把休眠/冷却检查降频到 5 分钟。
**收益**：后台 CPU 与页面注入次数下降，笔记本续航友好。

### 8. 快照全量推送、调用点 36 处

`emitSnapshot()` 在 viewManager 中被调用 36 次，每次把完整 AppSnapshot（全部账号+运行时状态）经 IPC 推给渲染层，React 侧 `setSnapshot` 触发整树重渲染（`src/App.tsx:29`）。导航、加载、内存指标（5s 一次）都会触发。账号和标签越多，序列化与重渲染越贵，且内存数字每 5 秒变化必然让侧边栏重绘。

**改法**：快照做增量 diff 或拆分通道（账号列表 / 运行时指标 / 布局分开）；渲染层对 Sidebar/TitleBar 做 `React.memo` + 选择器订阅；内存指标推送降到 10-15s 或仅在侧边栏展开时。
**收益**：主进程 IPC 与渲染层重绘双降，账号越多收益越大。

### 9. 休眠即销毁视图，切回要全量重载

`hibernateAccount()` 直接 `webContents.close()`（`viewManager.ts:1113-1152`），省内存彻底，但切回时页面从零加载、滚动位置与未发送输入丢失。可以做分级休眠：先 `setBackgroundThrottling(true)` + 冻结（Electron 的 `webContents` 无官方 freeze，但可用 Page Lifecycle 注入或 `setVisible(false)` 后降级），超时再真销毁；或休眠前保存 URL+滚动位置，恢复时还原。

**收益**：在「省内存」和「切回即用」之间多一档，误休眠的代价变小。

### 10. 下载进度 IPC 无节流

`will-download` 的 `updated` 事件直接逐条 IPC 推送（`viewManager.ts:253-283`），大文件下载时每秒可达数十条。加 250ms 节流合并即可。

---

## P1：代码结构

### 11. viewManager.ts 是 1562 行的上帝类

一个类同时管：标签生命周期、布局/分屏、弹窗路由、快捷键、代理、下载、资料同步、剧场、扩展同步、休眠、内存指标、冷却通知、账号 CRUD。任何改动都要在这个文件里找位置，合并冲突和回归风险高。

**改法**（渐进拆分，不必一次到位）：
- `TabRegistry`（accountTabs/runtime 状态与查询）
- `LayoutEngine`（syncLayout/分屏/迷你窗 bounds）
- `SessionPolicy`（partition、代理、下载、权限——顺带落地第 4 条）
- `ProfileSyncService`、`HibernatePolicy`（定时器集中管理）
- 剧场与扩展同步已在 `theater.ts`/`extensions.ts`，把 viewManager 里的转发层再薄一点。
**收益**：可测试性（见第 13 条）与并行开发空间。

### 12. App.tsx 636 行、状态集中

14 个 `useState` 挤在根组件，模态框开关、快照、下载、查找、剧场状态全在 App 里向下传 props。拆成几个 context 或轻量 store（如 zustand，或自写 `useSyncExternalStore` 分片）后，配合第 8 条的增量快照，重渲染范围能真正收窄。

### 13. 零自动化测试

仓库无 test/spec 文件，CI 只跑 typecheck + build。最值得先补的纯逻辑：`store.ts` 的 import/export 与损坏配置回退、`privacy.ts` 的 PIN 哈希/校验、`extensions.ts` 的回复解析、`normalizeUrl`。这些都不依赖 Electron 运行时，vitest 即可。

### 14. 配置损坏时静默重置为初始账号

`ConfigStore.load()` 解析失败直接落到 starter 状态并覆盖写回（`store.ts:92-145`）。用户视角是「账号全没了」且无提示、无坏文件留档。改法：把损坏文件改名备份（`musedesk-config.json.corrupt-<ts>`）再重置，并在 UI 提示可从备份恢复。

### 15. importConfig 校验偏薄

`store.ts:377-435` 导入时对账号字段做映射但缺少类型/长度/URL scheme 校验；`normalizeUrl` 对任意 scheme 直接放行（`viewManager.ts:61-69`，如 `file:`、`javascript:` 形式的字符串会被当 URL 加载）。账号 URL 应限制为 http/https，导入的 extensions 内容在同步时会作为提示词注入其他账号（`extensions.ts:128-173`），应在 UI 上明确标注「导入内容将发送给 Muse」。

---

## P2：体验与长期

- **Electron 版本**：33.x 已落后多个大版本，升级可拿到 Chromium 安全修复与内存改进，但要回归测试 WebContentsView 行为。
- **代理测速的临时 partition 不清理**：`proxyTest.ts:5-6` 每次测速建一个新 partition 且不清除，长期使用积累孤儿目录；测完 `clearStorageData` 或复用固定 partition。
- **剧场靠 DOM 抓取**（`theater.ts` 多处 `executeJavaScript` + 固定延时 25-430ms）：muse.ai 改版即失效。建议给每个选择器加多级回退与失败遥测（本地日志），延时改等条件满足（MutationObserver/轮询谓词）。
- **资料抓取同样依赖页面结构**（`profileSync.ts:377-410`），建议与剧场共用一层「页面适配器」并版本化。
- **无崩溃恢复**：渲染进程崩溃（`render-process-gone`）未见处理，账号页崩了只会白屏；加监听后自动重建该标签并提示。
- **i18n**：界面文案硬编码中文，README 已有英文版，抽字符串表后可覆盖英文用户。

---

## 优先级汇总

| 顺序 | 事项 | 类型 | 预期收益 |
|---|---|---|---|
| 1 | 删除账号清 partition（#1） | 隐私 | 高 |
| 2 | 备份加密/强警告（#2）+ 恢复校验（#3） | 安全 | 高 |
| 3 | 权限处理器（#4） | 安全 | 中高 |
| 4 | 预热自适应（#6）+ 定时器降频（#7） | 性能 | 高（低配机器） |
| 5 | 快照增量 + memo（#8/#12） | 性能 | 中高 |
| 6 | 更新签名/校验（#5） | 安全 | 中高 |
| 7 | viewManager 拆分（#11）+ 补测试（#13） | 结构 | 长期 |
| 8 | 分级休眠（#9）、下载节流（#10）、配置损坏留档（#14） | 可靠性 | 中 |

*审计基于 v1.5.3 源码静态阅读，未在 Windows 真机运行验证；性能收益为定性判断。原项目 MIT License，作者 Uki1206。*
