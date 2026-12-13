# AI Pro（桌面版 + 安卓版）

20+ 主流 AI 多账号工作台（原 MH 多开）：国际 Muse、Hark、ChatGPT、Claude、Gemini、Grok、Perplexity、Copilot、Poe、Meta AI，国内 DeepSeek、豆包、Kimi、通义千问、文心一言、智谱清言、腾讯元宝、讯飞星火、海螺 MiniMax、跃问 StepFun，另可自定义站点。每位账号像好友一样独立隔离。安卓 + Windows + macOS + 飞牛 NAS 四端。当前版本 **2.0.6**，通过 GitHub Releases 更新。

> 原项目：[Uki1206/muse-desk](https://github.com/Uki1206/muse-desk)（MIT License）。本仓库全面对标微信的信息架构与交互（蓝色系身份），多账号隔离设计源自原项目。功能完整性对标 [叠号 multi-agent-account-manager](https://github.com/ldjx7/multi-agent-account-manager)（Apache-2.0，未复制代码，见 `NOTICE` 与 [`docs/DIEHAO-MATRIX.md`](docs/DIEHAO-MATRIX.md)）。非官方项目，与各 AI 平台厂商无关；平台名仅用于标识账号归属，不含其商标素材。

## 目录

| 目录 | 内容 |
|---|---|
| `desktop/` | Electron 桌面端（Windows + macOS） |
| `android/` | 安卓版（原生 Java + WebView 多 profile 隔离） |
| `docs/AUDIT.md` | 原版优化审计 |
| `docs/OPTIMIZATIONS.md` | 桌面端已实施优化与验证情况 |
| `docs/COMPARISON.md` | 与叠号的对比与采用/延期决策 |
| `docs/ROADMAP.md` | 分期路线图 |
| `docs/WECHAT-DEEP.md` | 微信模式深研与 1.6.2 落地映射表 |
| `docs/UI-CRITIQUE-1.7.2.md` | 1.7.2 UI 设计评审（技能依据/发现/修复/延期） |
| `dist/` | 预构建安卓包（统一发布签名） |

## 多平台账号（1.7.0 扩展至 20+）

- 添加朋友时从可搜索的平台选择器选平台（国际/国内分组，字形+色徽标，不抄 logo）；旧账号自动按 Muse 迁移。各平台官方网址已核对公开清单，见平台注册表（desktop/src/types.ts、安卓 MainActivity）。
- 每账号独立隔离：桌面独立 Electron partition，安卓独立 WebView profile（设备不支持时界面明确提示，不假装隔离）。账号列表有平台徽标与平台筛选。
- 形象/名称同步对所有平台 best-effort（API JSON 钩子+DOM 多策略，失败可在账号详情看原因）；双账号剧场、技能/MCP 同步仅 Muse，其他平台自动跳过。
- **登录提示**：Google/Apple/微信扫码等第三方登录在内嵌窗口中可能被拦截（Gemini、Meta AI 等尤甚），**邮箱/手机号登录是可靠路径**；国内平台多为手机号/微信，扫码被拦时改用短信验证码；也可使用 Cookie 导入登录（桌面账号弹窗 / 安卓长按账号），Cookie 只写入该账号隔离存储，不保存到配置、不导出。Cookie 等同登录凭证，只从你自己的浏览器复制，不要分享。
- 桌面每账号可设 HTTP/SOCKS5 代理并测速；安卓 WebView 没有可靠的 per-profile 代理 API，请用系统 VPN/代理（全机生效）。

## 通过 GitHub 更新

仓库：[fuckhw-bot/muse-desk-optimized](https://github.com/fuckhw-bot/muse-desk-optimized)

- **桌面安装版（NSIS）**：应用内自动检查 GitHub Releases（启动检查可在设置关闭，也可手动检查），发现新版后下载并在重启/退出时静默安装。依赖 Release 中的 `latest.yml` 与 `*.blockmap`，工作流会自动附带。
- **桌面便携版（Portable）**：无法原地自更新；应用内检查到新版后打开 GitHub Release 页，请手动下载新版便携 exe 替换。
- **安卓版**：「我的」页「检查更新」查询 GitHub 最新 Release，比较版本后展示更新说明，下载 `AI-Pro-Android.apk` 并校验 SHA-256（Release 提供 `.sha256` 时），再打开系统安装器；Android 8+ 需按提示允许「安装未知应用」。
- **安卓签名与一次性迁移（1.6.3）**：此前本地手动构建与 GitHub Actions 使用了不同的 debug 签名，互相覆盖安装会报签名冲突，在线升级因此失败。1.6.3 起本地与 CI 统一使用同一把发布签名密钥。**装过旧 debug 签名包的用户需先卸载旧版、再安装 1.6.3 一次**（卸载会清掉本机账号与登录态，请先备份/记好账号）；此后所有在线更新都是同签名，可直接覆盖升级。发布密钥（keystore）必须妥善备份：**一旦丢失，将永远无法再发布可覆盖升级的安卓包**，只能让所有用户再次卸载重装。密钥文件不进仓库（`.signing/` 已 gitignore），CI 通过 GitHub Actions secrets 注入。

### 如何发布新版本

1. 同步 bump 版本号：`desktop/package.json`（及 lockfile）、`android/app/build.gradle` 与 `AndroidManifest.xml` 的 `versionName/versionCode`，更新 `desktop/CHANGELOG.md`。
2. 推送代码后打标签 `vX.Y.Z`（如 `v1.6.0`）并推送标签。
3. GitHub Actions 自动构建并把资产附到该标签的 Release：
   - Windows：`AI-Pro-Setup-X.Y.Z.exe`、`AI-Pro-Portable-X.Y.Z.exe`、`latest.yml`、`*.blockmap`
   - Android：`AI-Pro-Android.apk`、`AI-Pro-Android.apk.sha256`
   - macOS：`AI-Pro-X.Y.Z-universal.dmg`、`.zip`、`latest-mac.yml`（未签名，首次打开需右键→打开）
4. 已安装的桌面安装版与安卓版即可通过应用内更新拿到新版。

## 安卓版

- 20+ AI 平台多账号、独立 WebView profile 隔离、保活上限可调的 LRU 休眠、技能/MCP 清单导入导出、Cookie 导入登录、应用内 GitHub 更新。
- 安装：把 `dist/AI-Pro-Android.apk` 传到手机，允许「安装未知应用」后安装。1.6.3 起为统一发布签名；旧 debug 签名包需先卸载再装（见上「一次性迁移」）。
- 构建与隔离细节见 [`android/README.md`](android/README.md)。

## 桌面版优化要点

- 预热按内存自适应、保活上限可调/只保活当前账号、定时器降频、快照 IPC 合并、下载进度节流
- 渲染进程崩溃自动恢复、配置损坏留档、备份恢复校验与回滚
- 删除账号清登录态、权限默认拒绝、URL scheme 白名单
- 账号搜索与平台筛选、焦点环、减少动态效果、小窗口适配
- 配置加密导出/导入（AES-256-GCM + scrypt）；明文导出需确认警告

详见 [`docs/OPTIMIZATIONS.md`](docs/OPTIMIZATIONS.md)。

## 构建

桌面（Windows）：

```powershell
cd desktop
npm install
npm run dist   # 产出 release/ 下的安装版、便携版、latest.yml 与 blockmap
```

安卓：

```bash
cd android
./gradlew assembleDebug   # 本地调试（debug 签名，不可发布）
# 发布构建需注入统一签名环境变量 MH_KEYSTORE_PATH / MH_KEYSTORE_PASSWORD /
# MH_KEY_ALIAS / MH_KEY_PASSWORD 后执行 ./gradlew assembleRelease；
# CI 打 tag 时若缺签名 secrets 会直接失败，拒绝发布异签名包。
```

## 安全说明

- 本项目不读取、不保存账号密码；登录发生在平台页面内，或由用户粘贴 Cookie 写入隔离存储。
- 桌面端「完整环境备份」.zip 包含全部账号登录态且**未加密**，等同账号凭证，请妥善保管；日常迁移优先用加密配置导出。
- 安卓版 `allowBackup=false`。

## License

MIT，见 [LICENSE](LICENSE)。原作者 Uki1206。参考项目归属见 [NOTICE](NOTICE)。
