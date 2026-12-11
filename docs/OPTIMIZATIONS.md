# 优化说明（基于 MuseDesk v1.5.3，MIT，作者 Uki1206）

本 fork 在原版基础上做性能、稳定性、安全与 UI 优化，不改产品定位与 Warm Folio 视觉。审计背景见 `docs/AUDIT.md`。

## 已实施

### 性能 / 内存
- **预热自适应**（`electron/viewManager.ts` schedulePrewarm）：按系统内存分档——≤8GB 不预热、≤16GB 预热 2 个、更大预热 3 个；置顶账号优先；错峰间隔 0.5s → 2.5s，避免启动瞬间多进程齐发。原版默认无条件预热 3 个。
- **活跃账号上限**（enforceLiveCap）：同时存活的账号视图上限 6 个，超限时按最久未用顺序休眠非可见、非置顶账号。防止账号越开越多、内存无上限增长。
- **定时器降频**：内存指标 5s→10s、冷却检查 15s→30s、资料轮询 4s→30s 且仅在名字仍是占位符或缺头像时才抓取（原版对可见账号每 4 秒注入 JS）。
- **快照推送合并**：emitSnapshot 增加 40ms 合并窗口，导航/加载/指标的突发调用只推一次 IPC，原版 36 处调用点逐条全量推送。
- **下载进度节流**：will-download 的 updated 事件 250ms 节流，原版逐条 IPC。

### 稳定性
- **渲染进程崩溃恢复**：监听 `render-process-gone`，标记错误状态并自动重载（最多 2 次）；`unresponsive` 时给出提示。原版无处理，白屏无提示。
- **配置损坏留档**：`musedesk-config.json` 解析失败时先改名为 `.corrupt-<时间戳>` 再重置，原版静默覆盖为初始账号。
- **恢复备份校验**：恢复环境备份前校验 config schema，覆盖前自动备份当前配置为 `.pre-restore-<时间戳>`，可回滚。
- **代理测速分区复用**：固定 partition 名，原版每次测速新建分区且不清理，积累孤儿目录。

### 安全 / 隐私
- **删除账号清登录态**：deleteAccount 现在清除该 partition 的 storage 与 cache。原版只删配置，Cookie 残留磁盘并随环境备份导出。
- **权限默认拒绝**：每个账号 session 装权限处理器，仅放行 notifications，拒绝摄像头/麦克风/定位等。原版无权限处理。
- **URL scheme 白名单**：normalizeUrl 只放行 http/https，其他 scheme（如 file:）回退到 muse.ai。原版任意 scheme 直接加载。

### 功能 / UI
- **账号搜索**：账号数 >4 且侧边栏展开时显示搜索框，按名称/备注/域名过滤，空结果有提示。
- **无障碍**：全局 `:focus-visible` 焦点环；`prefers-reduced-motion` 时关闭动画过渡。
- **小窗口适配**：≤1100px 时根字号降为 14px，布局更紧凑。

## 验证情况
- `npm run typecheck` 通过；`npm run build`（renderer + electron 主进程打包）通过。
- 未在 Windows 真机运行验证：多账号切换、休眠/预热实际内存、崩溃恢复、删除清分区效果均需真机回归。
- 本机为 Linux VM 且无 Wine，Windows 安装包由 GitHub Actions 的 windows-latest 构建（见 `.github/workflows/windows.yml`）。

## 未做（审计中列出、留待后续）
- 环境备份加密（当前仍明文 zip，含登录态，导出时请妥善保管）。
- 更新包代码签名 / 哈希校验。
- viewManager.ts（1562 行）拆分与自动化测试。
- 分级休眠（冻结而非销毁）、快照增量 diff、Electron 大版本升级。
