# 叠号（multi-agent-account-manager）vs AI Pro 对比与取舍

参考项目：[ldjx7/multi-agent-account-manager](https://github.com/ldjx7/multi-agent-account-manager)
（叠号，Apache-2.0，Tauri）。本文只借鉴其公开说明中的产品思路与做法，
AI Pro 的实现为独立编写，未复制其代码；归属说明见根目录 `NOTICE`。

## 对比表

| 维度 | 叠号（参考） | AI Pro 1.6.0 | 决策 |
|---|---|---|---|
| 平台 | Muse / Hark / Cue / 小豆 / ChatGPT Dot 等多平台 | Muse + Hark + 自定义站点，平台注册表可扩展 | 采用注册表；Cue/Dot/小豆延期 |
| 隔离 | 每账号独立会话/存储 | 桌面每账号独立 Electron partition；安卓每账号独立 WebView profile（不支持时明确提示） | 已有，保留 |
| 登录方式 | 系统浏览器 PKCE+回环 OAuth 写 Cookie；Cookie 导入绕过 Google OAuth；邮箱登录 | 页面内登录 + Cookie 导入（桌面/安卓，只写隔离分区/profile，不落配置）；Hark 建议邮箱登录 | 采用 Cookie 导入；系统浏览器 PKCE 回环延期（需逐平台验证 OAuth 回调与 Cookie 写入细节） |
| 原生协议 | Hark 原生端点、同步/发送等协议层能力 | 只用官方网页，不逆向私有协议 | 明确不做（合规与维护风险） |
| 代理 | 每账号代理、代理池/订阅解析 | 桌面每账号 HTTP/SOCKS5 代理 + 测速（已有）；安卓 WebView 无可靠的 per-profile 代理 API，文档说明用系统 VPN/代理 | 采用桌面单代理；代理池/订阅延期 |
| 保活/限流 | 后台保活、闲置回收等控制 | 桌面：保活上限可调（1/2/4/6/8/12）、只保活当前账号、自动休眠、置顶防休眠；安卓最多 2 个活 WebView | 采用 |
| 额度显示 | 平台额度/用量展示 | 无可靠公开端点时不抓私有接口 | 延期，理由见 ROADMAP |
| 群聊/剧场 | 多账号群聊编排 | 双 Muse 互动剧场（已有）；Hark/自定义自动禁用 | 保留剧场；通用群聊编排延期 |
| 技能/MCP | 平台能力同步 | 桌面技能/MCP 共享中心（仅 Muse）；安卓清单导入导出 | 已有，Hark 明确跳过 |
| 同步/备份 | E2E 同步（LAN/Cloudflare/WebDAV 等） | 加密配置导出（AES-256-GCM+scrypt）；完整环境 zip 仍明文并强警告 | 采用加密导出；E2E 同步延期 |
| 更新 | GitHub Releases + SHA-256 校验 | 桌面 electron-updater（latest.yml 校验）；安卓应用内检查 GitHub Release、下载 APK、SHA-256 校验（Release 提供时）、系统安装器 | 采用 |
| 移动端 | 以桌面为主 | 安卓版（多账号、Hark、Cookie 导入、应用内更新） | 本项目优势，保留 |
| 浏览器扩展/外部渠道 | 有扩展与外部接入 | 无 | 延期 |

## 1.6.0 已实施（高价值子集）

1. 平台抽象：`muse / hark / custom` 注册表（桌面 `PLATFORM_REGISTRY`、安卓平台数组），
   旧账号默认 Muse 迁移；账号列表平台徽标 + 平台筛选。
2. Hark 多账号：https://hark.com 独立分区/profile；形象同步、剧场、技能/MCP
   等 Muse 专属功能对 Hark/自定义自动跳过或禁用并给出 UI 状态。
3. Cookie 导入登录：桌面账号弹窗、安卓长按菜单；只写该账号隔离存储，
   不写入配置、不导出、不打日志；界面明确警告 Cookie 等同凭证。
4. 每账号代理：桌面已有 HTTP/SOCKS5 + 测速；安卓文档说明限制。
5. 保活控制：桌面保活上限设置 + 只保活当前账号；闲置自动休眠已有。
6. 加密备份：桌面配置加密导出/导入（AES-256-GCM + scrypt，密码 ≥8 位）；
   明文导出保留但需确认警告；完整环境 zip 标注明文风险。
7. 更新完整性：安卓校验 Release 的 `.sha256` 资产或说明中的校验和；
   桌面靠 electron-updater + `latest.yml`。
8. UX：平台分组筛选、备注字段（已有）、Ctrl/Cmd+1..9 切号（已有）。

## 明确不做 / 延期

见 `docs/ROADMAP.md`。其中原生协议逆向（Noise/Protobuf、私有端点抓取额度）
本轮明确不做：接口未公开、易随服务端变更失效，且可能违反平台条款。
