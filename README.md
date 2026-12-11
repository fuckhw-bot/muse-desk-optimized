# MuseDesk Optimized（桌面优化版 + 安卓版）

Muse 多账号工作台的优化分支：桌面端在原版基础上做性能、稳定性、安全与 UI 优化，并新增安卓 MVP。

> 原项目：[Uki1206/muse-desk](https://github.com/Uki1206/muse-desk)（MIT License）。本仓库保留其 Warm Folio 暖纸视觉与多账号隔离设计，优化与安卓实现为新增工作。非官方项目，与 Meta 无关。

## 目录

| 目录 | 内容 |
|---|---|
| `desktop/` | 优化后的 Electron 桌面端（Windows） |
| `android/` | 安卓 MVP（原生 Java + WebView 多 profile 隔离） |
| `docs/AUDIT.md` | 原版优化审计（问题、优先级、文件引用） |
| `docs/OPTIMIZATIONS.md` | 桌面端已实施优化与验证情况 |
| `dist/` | 预构建安卓调试包 |

## 安卓版（先行交付）

- 多账号、独立 WebView profile 隔离（设备不支持时界面明确提示）、最多 2 个活 WebView 的 LRU 休眠、技能/MCP 清单导入导出。
- 安装：把 `dist/MuseDesk-Android-debug.apk` 传到手机，允许「安装未知应用」后安装。调试签名，仅供自用测试。
- 构建与隔离细节见 [`android/README.md`](android/README.md)。

## 桌面版优化要点

- 预热按内存自适应、活跃账号上限 6、定时器降频、快照 IPC 合并、下载进度节流
- 渲染进程崩溃自动恢复、配置损坏留档、备份恢复校验与回滚
- 删除账号清登录态、权限默认拒绝、URL scheme 白名单
- 账号搜索、焦点环、减少动态效果、小窗口适配

详见 [`docs/OPTIMIZATIONS.md`](docs/OPTIMIZATIONS.md)。

## 构建

桌面（Windows）：

```powershell
cd desktop
npm install
npm run dist   # 产出 release/ 下的安装版与便携版 exe
```

安卓：

```bash
cd android
./gradlew assembleDebug
```

GitHub Actions 已配置：`android.yml` 构建 APK，`windows.yml` 在 windows-latest 构建安装版+便携版；推送 `v*` tag 时两者都会把产物附到 Release。

## 安全说明

- 登录只发生在 muse.ai 页面内，本项目不读取、不保存账号密码。
- 桌面端「完整环境备份」包含全部账号登录态且未加密，请妥善保管备份文件。
- 安卓版 `allowBackup=false`；调试包为 debug 签名，正式分发请换发布签名。

## License

MIT，见 [LICENSE](LICENSE)。原作者 Uki1206。
