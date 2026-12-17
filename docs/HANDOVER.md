# AI Pro 工作交接文档（HANDOVER）

> 交接日期：2026-12-15（Asia/Shanghai）凌晨。交接人：上一任 AI（用户称呼为「5」）。
> 接力者请先通读本文，再动手。**本文不含任何密码/令牌/Cookie/密钥内容**，只写凭据存放位置。
> 用户原话（2026-12-15 01:31）：「干完这次以后，你把工作交接一下，包括你安装的所有 skill，我发给你参考的项目以及网站，我交给另一台 ai 接力来做。」
> 此前用户已明确（2026-12-14 23:24）：「其他的所有的任务你都可以不用做，你的任务就是全心全意做好这款 app」。

---

## 0. 一分钟速览

- **项目**：AI Pro —— 20+ AI 平台多账号工作台，四端：Android / Windows / macOS / 飞牛 NAS（fnOS fpk）。
- **仓库（公开）**：https://github.com/fuckhw-bot/muse-desk-optimized （仓库名沿用旧名，未改）
- **最新已发布版本**：**v2.3.2**（2026-12-15 01:2x 发布，Release 非草稿、11 个上传资产已核验）。链接：https://github.com/fuckhw-bot/muse-desk-optimized/releases/tag/v2.3.2
- **本地代码**：`~/workspace/projects/muse-desk-monorepo/`（`desktop/` Electron、`android/` 原生 Java+WebView、`nas/` fnOS 服务/fpk、`docs/` 全部 QA/审计文档、`dist/` 本地产物不推送、`.signing/` 签名密钥不推送）
- **核心未决问题**：Muse **老账号**额度检测（新账号 2026-12-15 00:11 用户实测正常：剩余 100%、重置时间、订阅 action 已找到）；Android 桌面图标 2.1.8 改名后仍未获用户确认；名称自动刷新未确认。**不要宣称这些已修复**，等用户真机截图/诊断为准。
- **用户工作方式**：中文短指令、截图/视频即验收标准；要 GitHub 链接不要安装包；不要催版、不要半拉子；发版前全面检查；同类问题举一反三。

---

## 1. 用户与沟通规范（非常重要）

- 用户用简短中文下指令，常一句话/一个链接/一张截图，期望自主执行、给具体结果，不爱讨论。
- 时区 Asia/Shanghai。用户邮箱（Solare/GitHub 相关）：`fuckhw@gmail.com`。GitHub 账号：`fuckhw-bot`。
- **听完再做**：用户口述需求清单时（「听我说完一次性做完」），只回「记下了」，不抢跑、不提问，等他说完。
- **最新指令覆盖旧指令**：规格多次修订（如缓存从「不要留」改成「保留一些保稳定」），以最后一次为准，不要抱着旧规格。
- **截图/视频是裁决**：功能计数、资产齐全都不算数，用户设备上对才算对。看截图先仔细看，不要猜错图标/元素（曾把启动器图标认错被用户当场纠正：「你瞎啊，现在是第三个图标」）。
- **认错要直白**：根因+修法，简洁具体；用户发火时冷静、不说教、不表演式道歉。
- 反复强调的原话（务必记住）：
  - 「推完 GitHub 以后直接给我 github 链接」（不要发安装包）
  - 「你不要着急一直出新版，我希望你这一次认真仔细的调研 打磨 优化 改进」「这么快，我觉得你没有认真做」
  - 「你能不能一次性做完，不要弄这种半拉子工程」
  - 「发出来之前你先全面的检查一遍」「下一版本 一定要完美 一次做完所有客户端 不要出现任何bug 并且一定要保证后续直接在应用点击更新就能自动更新」
  - 「对于我提出来的这些问题 你要举一反三 并且要主动思考交互」
  - 「额度显示一直确保正常了再发」「你完全按照叠号的方案来做」「你能不能认真的去分析一下叠号的处理方式，然后直接原封不动的抄过来」
  - 「叠号又发布了新版本 你去看一下 把他的好的功能抄过来 并且进行优化 并且每次它更新完以后你都要去抄过来」
  - 「其他的所有的任务你都可以不用做，你的任务就是全心全意做好这款app」
  - 偶尔也会说「加快进度出一版」——速度与验证要平衡，正确性优先。
- 用户保留否决权：花钱、绑卡、建机、身份验证、删功能等要先确认（主要涉及 Solare/Oracle 副线，见 §11）。

---

## 2. 项目沿革与定位

- 起源：`Uki1206/muse-desk`（MuseDesk，Windows Electron/React 多账号 Muse 工作台，MIT，用户 2026-12-12 发来；当时最新 v1.5.3）。
- 改名链：MuseDesk → MH 多开 → **AI Pro**（2026-12-12 定名，现行名）。
- 定位：**全面深入对标微信/QQ 模式**——每个账号像一个好友/联系人；微信是绿色系，**我们用蓝色系**；图标极简（参考 QQ，用户从 5 个候选里选了第 1 个：扁平蓝底+白色气泡+星）。
- 平台范围：Muse、Hark（hark.com 的 Hark Pro，不是 Hark Agent Mobile）多账号登录，并扩展到主流中美 AI 平台共 20+：ChatGPT、Claude、Gemini、Grok、Perplexity、Copilot、Poe、Meta AI；DeepSeek、豆包、Kimi、通义千问、文心一言、智谱清言、腾讯元宝、讯飞星火、海螺 MiniMax、跃问 StepFun；+ 自定义站点。2.3.0 起另加社交平台指纹隔离（TikTok/WhatsApp/Telegram/Instagram/Facebook/X/自定义）。
- 四端同步：Windows 登录后手机/Mac 自动同步账号不用再登录；飞牛版是**功能与手机/电脑一样、只是在飞牛系统里运行的完整客户端**（用户 2026-12-13 05:47 纠正过定位，不是同步服务附属品），要 fpk 安装包；NAS 上只有 AI Pro 走机场代理翻墙，其他应用保持国内网络（per-app 代理，不改全局）。
- 方向演变：早期要「≥100 项优化、功能全加」；2026-12-13 起**精简到核心**：「有一些功能还是要去掉，比如说摇一摇。我觉得花里胡哨的功能没有必要，只要做好主体功能的稳定，交互科学，ui 精美就可以了」。稳定性/流畅/精美 > 包体积（允许安装包加大到 100M 以内）> 功能数量。动画必须流畅（「一定要流畅啊」）；保留适量缓存保切换快。

### 结构性 UI 规格（2026-12-13 口述，仍然有效）

- 通讯录与消息**合并为一个界面**；底部三 tab：通讯录（合并）/发现/我。
- 右上角「+」只在合并后的通讯录界面保留，其他界面不要；底部「+」去掉；聊天页底部提示条去掉。
- 群聊移到合并后的通讯录界面；手机端群聊必须能用。
- 账号列表**只显示额度**（副标题=剩余额度+重置时间），**不显示聊天记录/最近使用**；新消息用数字角标（对标微信角标样式）。
- 分组标签不要带「好友」二字（如不要「hark 好友」）。
- 右侧字母/平台索引（M/H）**整个删掉**。
- 搜索栏不要提示语；顶部不要重复头像+名称。
- 添加好友/账号弹窗优化、取消其搜索框；平台图标不能是灰色空白。
- 「我」页是设置中心+顶部数据总览卡（账号总数/已登录/额度预警），不是单个账号；**右侧小字全部去掉，点开才能看**（含缓存与数据）；关于/开源许可/更新日志入口去掉（个人使用）；无意义设置项直接删；发现/我功能精简合并去重，每功能只有一个家。
- 底部 tab 图标不要点击变化动画；所有图标一种风格（现行 Lucide 线性风格，2.1.8 后启动器资源改名 `aipro_launcher*`，见 §8）。
- 字体/字号/圆角/图标/对话框细节精雕细琢；UI 要特别精美不能毛坯。
- 深色模式下网页区也要黑色。
- 打开账号必须立即显示消息（曾有「点输入框才出现」的 bug）。
- 聊天页「+」= 上传文件/图片。
- 头像/名称：登录后**自动获取该账号自己的形象/名称，只在首次登录完成时取一次**，不要经常刷新；支持自定义且自定义不被覆盖；**只有 Muse 账号刷新形象，其他平台不刷新**（没有形象可取），其他平台默认显示其原 app 图标；叠号导入账号也要自动获取形象，且**不显示「叠号导入」字样**。
- 后台保活每端都要强；消息提醒必须有。

### 已删/不要加回的功能（花里胡哨）

摇一摇、智能切号（用户明说没用）、收藏、剪贴板历史、通知中心、最近文件、使用统计、阅读模式、翻译/总结、头像框、无痕、音效/震动、半成品双语、分享码/二维码、健康中心/评分、安卓剧场、网络诊断、通讯录页原四入口、右侧索引栏、许可/更新日志 UI 等。朋友圈/扫一扫/小程序等假入口不要做。

---

## 3. 用户发来的参考项目与网站（完整清单）

### 3.1 核心参考项目（代码级对标）

| 项目 | 地址 | 许可 | 用户指令与用途 |
|---|---|---|---|
| MuseDesk（原项目） | https://github.com/Uki1206/muse-desk | MIT | AI Pro 的底座 fork。作者 Uki1206。 |
| 叠号 multi-agent-account-manager | https://github.com/ldjx7/multi-agent-account-manager | Apache-2.0 | 「他的所有功能都加进来，但是保持我们的对标微信不动摇」；额度方案「完全按照叠号的方案来做」「原封不动抄过来」；**每次叠号更新都要把好功能抄过来并优化**（已建每日检查定时任务 `diehao-update-watch`，见 §10）。作者 ldjx7。抄入需在 `NOTICE` 署名。最新已对标 **v0.8.0**（2026-12-14 发布：Liquid Glass、SQLite、扩展浮层、协议改动）。 |
| muse-switcher | https://github.com/lucaisgrowing/muse-switcher | MIT | 用户 2026-12-13 17:32「参考调研学习一下」。原生 macOS Swift/WKWebView + Windows Tauri/WebView2，约 3.4MB，容器隔离、warm-pool 上限默认 2、实时额度、群聊、E2EE relay、WebDAV 同步。其**页内 hook 抓额度**方案在 2.0.6 采纳；warm-pool 静默 onPause/onResume 经验在 2.0.4 采纳。Relay 未采纳（已有 NAS hub）。作者 lucaisgrowing。 |
| Hark Agent Mobile | （用户提及「hark」时澄清） | CC BY-NC-SA 4.0 | 用户说的 hark 是 hark.com 的 Hark Pro 多账号登录；Hark Agent Mobile 的许可会阻止直接并入 MIT 仓库，**不要抄其代码**。 |
| free-oracle-arm-skill | https://github.com/gokuscraper/free-oracle-arm-skill | MIT | 副线：抢甲骨文免费 ARM（见 §11）。已克隆到 `~/workspace/tools/free-oracle-arm-skill` 并适配为 skill。 |

### 3.2 用户发来的帖子/清单/素材

- X 帖 https://x.com/wuyi_ai/status/2131981943734722731 （五一同学 @wuyi_ai，2026-12-13）：12 个 OpenAI skills，「装上这些，重构 ui 动画 动效 布局」。已装（见 §5.4）。帖内无专门 UI 动画 skill。
- X 帖 https://x.com/nikosolenne/status/2132251194533822661 （niko. @nikosolenne，2026-12-14）：14 个动画库，「把这些装上 然后用于优化ui」。已装（见 §5.5），2.1.3 起用于动效。
- `install-list-latest.md`（用户文件，X 书签工具清单 @yyw2026）：「你把这些装上，并且充分利用里面的 ui 设计」。已装 377 个 skill（见 §5.3）。
- `skills-mcp-inventory-2026-12-12.json`（用户文件，1,938 项）：1,928 skills + 10 MCP 清单，已导入为 stub（见 §5.1）。
- 微信截图一组（消息列表、「+」菜单、通讯录、「我的」）：UI 布局对标基准。
- 图标设计网站若干（用户发过）：「至于图标的风格，你可以充分调研，我发给你的关于图标的设计网站」——结论选 Lucide 线性风格。具体 URL 未在交接材料中逐一留存，如需复核请问用户重发，不要编造。
- 叠号功能截图多张（2026-12-14 09:40 与 2026-12-15 00:17–00:19 两批）：额度全账号正常显示、添加账号备注留空自动邮箱、每账号代理/时区、Cookie 导入、社交平台指纹隔离、智能与保活设置、一键轻量模式、扩展与通道、一键刷新所有账号额度、账号总览、自动允许（本地网络连接授权弹窗截图）、状态栏图标不好看要改。已在 2.3.0/2.3.1 落地（见 §6）。
- 用户自己的飞牛 NAS：`yuanyiwei.top:5667`（fnOS，HTTPS 可达；5005 端口 WebDAV Basic auth 应答）。**凭据不在本文**（见 §9）。

### 3.3 平台站点（账号登录目标，非参考）

Muse（muse.ai）、Hark（app.hark.com）及 §2 所列 20+ 平台官网；登录限制：Google/Apple/微信扫码/Cloudflare 在 WebView 内可能被拦，邮箱/手机号/Cookie 导入是可靠路径。

---

## 4. 仓库与代码结构

- 公开仓库：`fuckhw-bot/muse-desk-optimized`；本地 monorepo：`~/workspace/projects/muse-desk-monorepo/`
  - `desktop/` Electron fork（React+TS，`npm test` / `npm run typecheck`）
  - `android/` 原生 Java + WebView 多 profile，包名 `cc.musedesk.android`（未改）；`android/check-icons.sh` 是 CI 图标守卫
  - `nas/` fnOS 服务 + fpk 打包（`build-fpk.sh`/`verify-fpk.sh`，说明见 `nas/README.md`）
  - `docs/` 审计/QA 全集：`AUDIT.md`、`COMPARISON.md`、`DIEHAO-MATRIX.md`、`WECHAT-DEEP.md`、`diehao-quota-diff.md`、`diehao-quota-fresh-2.1.9.md`、`QA-<版本>.md`（1.6.4→2.3.2 每版一份）、图标预览图等。**改额度前必读两份 diehao-quota 文档。**
  - `.github/workflows/`：`android.yml`、`windows.yml`、`macos.yml`、`nas.yml`、`release-gate.yml`（资产不齐时 Release 保持草稿）
  - `dist/` 本地产物（推送时排除）、`.signing/` 签名密钥（gitignore，永不推送/打印）
- 其他本地目录：`~/workspace/projects/muse-desk`（原项目克隆）、`muse-desk-android`、`muse-desk-optimized`（历史目录，以 monorepo 为准）。
- 真机验收清单在 `~/workspace/goals/musedesk/files/`（如 `ai-pro-v2.0.6-额度验证.md`、`ai-pro-v2.0.9-真机验证.md` 等）。
- 桌面 appId/userData 钉住旧 `MuseDesk` 目录（升级不丢数据，不要改）。
- 许可证：本仓库 MIT；叠号 Apache-2.0 抄入内容在 `NOTICE` 署名；muse-switcher MIT。

### 当前功能面（2.3.2）

多账号隔离（桌面独立 partition/安卓独立 WebView profile）、微信式蓝 UI、聊天上传、登录后形象一次获取+自定义（仅 Muse 刷新）、Cookie 导入（含浏览器全量 Cookie JSON/文件导入，2.2.0）、叠号 `.maam` 导入（2.3.2 恢复显眼入口：桌面通讯录/发现/我三处+设置备份页专用卡片，安卓通讯录顶部+添加账号弹窗顶部按钮+发现页行）、加密备份/导出含登录态双向导入免重登（2.2.5/2.3.0）、代理池/每账号代理（桌面代理桥抄叠号 `proxy_bridge.rs` 思路：socks5/带认证 http/https 本地桥 fail-closed；安卓每账号代理隧道 fail-closed）、群发/手机群聊、提示词库/快捷短语、笔记本、全局搜索、标签/分组/批量（保留项）、设置中心/账号总览、一键刷新全部额度、社交平台指纹隔离（桌面每账号独立分区+UA 预设/自定义 UA/语言/时区，请求头与 JS 一致；安卓指纹字段不应用——诚实边界）、智能与保活设置（自动审批默认关、协议直连开关、同代理仅保活当前、保活上限预设 4/10/16/24、空闲回收、一键轻量模式、额度间隔预设）、扩展与通道（Chrome bridge 本地 127.0.0.1 服务+配对密钥；微信 iLink/QQ 仅存配置）、自动允许（自动点 Muse/Hark 工具授权「本次允许」，默认关；永不点「始终允许」，删除/支付/密码等高危词不批，只限已知 AI 平台域名）、液态玻璃（安卓浮动胶囊底栏+底部浮层假玻璃无模糊；桌面弹窗/菜单真模糊）、托盘图标重渲染、在线更新、NAS 同步/登录同步+完整 NAS 网页客户端、保活、缓存治理、额度诊断/hook、崩溃日志、release-gate。

诚实边界（已写进 QA，不要假装已实现）：笔记本 AI 读写只有开关（协议未接入）；微信/QQ 只存配置（消息协议未接入，UI 明示未连接）；扩展 bridge chat/agent 未接入（明确报错）；NAS 网页端无社交/指纹 UI；指纹不对齐 Canvas/WebGL 深层项；SQLite 迁移、叠号扩展浮层、叠号协议上传未抄（无收益/无对应系统）。

延期项：PKCE 系统浏览器登录全自动、微信 iLink/QQ 通道协议、浏览器扩展完整版、iOS、GeckoView 引擎选项、mac 公证（现 ad-hoc 签名）、安卓 per-profile 代理限制、未读数准确度依赖 DOM/title。

---

## 5. 已安装的全部 Skill（交接重点）

存放：`~/workspace/custom-skills/<slug>/SKILL.md` + `skill.yaml`（多为 `include_in_prompt: false`，可搜索）。交接时目录共 **2,255** 个条目。系统 skill 在 `/opt/muse/skills/`（只读）。清单文件：`~/workspace/imported-skills-mcp-manifest-2026-12-12.json`、`~/workspace/installed-ui-skills-2026-12-12.json`。

> 注意：其中 1,928 个是**截断 stub**（源内容 ≤约 400 字符，中位 302），可搜索但不是完整原文；只有下面几批是完整版。替换 stub 需用户提供完整源文件/仓库，不要凭空补。

### 5.1 导入清单 stub（2026-12-12）

用户 `skills-mcp-inventory-2026-12-12.json`（1,938 项）：导入 1,928 skills 为 stub（155 个名字清洗、22 个 slug 冲突加后缀、系统 `forget` 冲突改名 `_imported`）。10 个 MCP/custom-connector 文档 stub 在 `~/workspace/custom-connectors/`：`custom.mail-mcp-qq-mail`、`custom.xiaohongshu-mcp`、`custom.codebase-memory-mcp`、`custom.wechat-writer-mcp`、`custom.wenyan-mcp`、`custom.wechat-publisher-mcp`、`custom.cloudflare`、`custom.github`（后替换为可用连接器，见 §9）、`custom.legacy-openrouter-api`、`custom.x_thread`。除 GitHub 外其余仍是文档 stub，未装本地二进制/凭据前不可运行。

### 5.2 完整版：App 开发与 UI 设计（2026-12-12 亲手写/充实）

`android_apk_dev`（Android APK 开发）、`ui_layout_typography`（UI 布局与排版）、`design_aesthetics`（设计审美）、`electron_desktop_ui`（Electron 桌面应用）、`material_design_3_ui`、`impeccable`。

### 5.3 install-list 批量安装（2026-12-12，377 个完整版）

来源用户 `install-list-latest.md`，54 个仓库，只拷 markdown、未跑任何仓库安装脚本。UI/设计 195 个（含 impeccable、refero_design 免费版、awesome_design_md、design_taste_frontend、hallmark、make_interfaces_feel_better、apple_design、material_design_3_ui、huashu_design、stitch 16 个、ui-ux-pro-max 7 个、emilkowalski 22 个、jakubkrehel 17 个、anthropics 17 个、vercel-labs 9 个、vibe-building 40 个、remotion 14 个等）；通用 182 个（含 superpowers 15 个、mattpocock 40 个、karpathy-guidelines、addyosmani 26 个、humanizer、caveman 22 个、ponytail 7 个、marketingskills 20 个、ljg-skills 26 个、dyz-gongwen 22 个等）。按清单规则跳过：付费（Refero Pro、Stringers 完整版）、需账号/API key（微信读书、OpenClaw 微信、Firecrawl/X API、Postiz）、高风险（OSINT/逆向/代理/接码）、闲鱼/小红书运营、iPhone-use、VPS、命理类、B 节软件、C/D 节网站。安装脚本留档：`~/workspace/tools/install_ui_skills.py`，源在 `~/workspace/tools/skill-sources/`。

AI Pro 实际在用的约 20 个（用户要求「安装 20 个优秀 skill 用于软件整体制作」「主动安装相关的 skill」）：impeccable、interaction_physics、animation_performance、lucide、icon_packs、make_interfaces_feel_better、refero_design、macos_design、ui_ux_pro_max、android_apk_dev、electron_desktop_ui、ui_layout_typography、design_aesthetics、material_design_3_ui 等。

### 5.4 OpenAI 12 个（2026-12-13，源 openai/skills + openai/plugins 浅克隆）

`imagegen`、`game-studio`、`hatch-pet`、`playwright`、`jupyter-notebook`、`screenshot`、`define-goal`、`openai-docs`、`skill-creator`、`chatgpt-apps`、`security-threat-model`、`security-best-practices`。均带 Muse 适配说明，未跑付费/API 脚本。

### 5.5 动画 14 个（2026-12-14）

`affectui`、`motion`、`anime_js_v4`、`remotion_skills`、`lottie_web_anim`、`manim_anim`、`motion_canvas`、`konva`、`two_js`、`gifenc`、`shifty`、`lume`、`tweenjs`、`ola`。2.1.3 起用于桌面 spring 缓动/弹窗菜单 pop/按钮按压、安卓弹窗 fade-scale。

### 5.6 其他关键 skill

- **`verify_release_deliverable`**（`~/workspace/custom-skills/verify_release_deliverable/SKILL.md`）：从本项目血泪教训沉淀——**宣称任何版本完成/发链接前必读**。要点：交付矩阵+回归台账；以「宣称修复项」为门禁而非资产齐全；同一缺陷反复回来就停发猜测版、向用户要那一个诊断；对照参考项目机制忠实 diff；核验已发布资产/内部版本/签名；诚实报告已验证 vs 未验证。
- `free_oracle_arm`（`~/workspace/custom-skills/free_oracle_arm/`，含 `scripts/grab_arm.sh`）：甲骨文免费 ARM 抢机，副线（§11）。

---

## 6. 版本历史（只记要点，细节看 docs/QA-*.md）

「已发布」= 发版时核验过 Release 非草稿且 11 个上传资产齐全（GitHub 网页显示 13 是含源码 zip/tar.gz，不要「纠正」计数）。除注明外均**未经用户真机确认修复**。

### 1.6–1.9（2026-12-12/13）

- v1.6.0 MH 多开首发；1.6.1 微信/QQ 好友式 UI+极简图标；1.6.2 深微信蓝 UI+头像同步；1.6.3 统一发布签名（见 §8）。
- v1.7.0 改名 AI Pro，20+ 平台（用户嫌赶工；审计发现 CI 安卓 versionName 实际 1.6.4 导致更新死循环）；1.7.1 审计修复+叠号对齐；1.7.2 设计 skill 评审修复；1.7.3 头像仅登录确认后取、39 处微信偏差修复。
- v1.8.0 +83 功能；1.8.1 UI 打磨；1.8.2 发现 19 个图标误用 SVG `d=` 而非 `android:pathData` 渲染空白，修复+`check-icons.sh` 守卫（头像同步获用户截图确认）；1.8.3 头像回归修复；1.8.4 精简花哨功能；1.8.5 删桌面收藏。**1.8.4/1.8.5 的 APK 曾未传上 GitHub**（workflow 工作目录 bug），上一任曾误报完成——教训见 §7。
- v1.8.6 缓存治理+CI 路径修复；1.8.7 一次性清单（精简、提醒、打开空白修复、NAS 同步、我总览、形象一次/自定义、手机群聊、Gemini 兼容、新图标、保活、fpk 代理）；1.8.8（macOS CI 失败无 dmg，用户指出「没更新Mac端」）；1.8.9 全面 QA 11 资产（微信角标、深色网页黑、同步简化自动、mac 签名、release-gate 草稿门禁、叠号 .maam 导入）。
- v1.9.0 Hark/Google 登录路径+额度诊断；**1.9.1 原生额度仿叠号**（用户截图：ChatGPT 额度正常，Muse/Grok/Hark 无信号；.maam 导入报错；安卓打开闪退）；1.9.2 .maam+闪退守卫；1.9.3 insets/抖动/输入焦点；1.9.4 闪烁修复（草稿 9 资产，从未发布）；1.9.5 图标统一/额度 UA/手机 .maam 入口（用户：安全模式自动弹窗、额度没解决）；1.9.6 安全模式+额度 Cookie 线程。1.9.7/1.9.8 仅本地，折入 2.0.0。

### 2.0（2026-12-13/14）

- v2.0.0 四端大轮次（合并通讯录等结构规格落地、NAS 完整客户端），安卓 CI 失败、草稿 9 资产，未发布。
- v2.0.1 发布。用户实测：额度不行、列表显示聊天预览、文字不居中、缓存直接显示。
- v2.0.2 额度根因审计（失败新鲜度、占位覆盖、Cookie 合并覆盖、action-id 毒缓存、缺触发、403 误判等），加长按刷新/复制诊断、页内同源 fetch 兜底；副标题只显示额度。
- v2.0.3 IME 逐帧/白屏修复——引入渲染进程 OOM（打字黑屏重载、闪退）；2.0.4 修 IME 量化步进、隐藏页 GONE 释放 surface、warm-pool 静默、崩溃日志、我页小字去掉。
- v2.0.5 底栏图标深色变黑修复、副标题白名单严格化、右 M/H 索引删除、额度后台提前检测。用户仍报额度没好。
- **v2.0.6 采纳 muse-switcher 页内 hook 抓额度**（`QuotaHook.java`/`quotaHook.ts`：document-start 注入 muse.ai/hark.com，wrap fetch/XHR 克隆含 percentUsed/quotaStatus/subscription.usage 的响应，localStorage `__muse_cached_quota__`，`__aiproTriggerQuota()` 重放 fetchSubscriptionAction / Hark `/api/billing/summary`，原生兜底保留）。限制：账号页需打开过一次并加载完。
- v2.0.7/2.0.8 安卓图标修复尝试，桌面 CI npm ci 失败，草稿未发布；2.0.9 修 lockfile（`node-releases` 钉了不存在的 2.0.89）后发布——用户次日反馈：额度不行、名称不能自动刷新、安卓图标没变化。

### 2.1（2026-12-14，额度攻坚日）

- v2.1.0 桌面额度 hook 桥接修复（此前桌面 bridge 未定义）、叠号协议 diff 落地（代理 fail-closed、Cookie 组装长路径优先、`credentials:omit`、403 自愈、备注留空自动邮箱、每账号代理/时区）、形象每字段完整性、安卓图标恢复蓝气泡。用户：添加账号弹窗平台图标灰、额度没解决、「完全按照叠号方案」。
- v2.1.1 添加账号弹窗 21 个平台图标打包、自定义圆角弹窗；额度「完全叠号方案」（代理桥、Cookie 浏览器匹配、action-id 算法、Hark `meters.harkTokens`、触发时机全套、失败保留旧值）。
- v2.1.2 Windows 右键「立即刷新额度/复制额度诊断」（草稿 8 资产未发布，mac 队列取消）；2.1.3 动画 skill 应用（草稿 4 资产未发布，CI 失败——根因见 §7 lockfile 全局替换）；2.1.4 修 lockfile+CI 安装加固后发布。用户粘贴首份完整诊断：探针无信号、订阅 action 未找到、`next-action:409`。
- v2.1.5 409 分析+Turbopack 注册表扫描（草稿 8 资产未发布）；2.1.6 发布，用户诊断仍 409/router 500；2.1.7 阶段诊断+手动刷新等 hook 10s+后台唤醒账号页（未单独发布，折入 2.1.8）；**2.1.8 安卓启动器资源改名 `aipro_launcher*`、删全部 `ic_launcher*` 与 monochrome 层、CI 守卫**（白卡图标不在仓库内，判断为启动器按旧资源名缓存；已告知用户删桌面快捷方式重加。**显示效果仍未获确认**）。
- v2.1.9 叠号逐行复读（`docs/diehao-quota-fresh-2.1.9.md`）：叠号纯原生协议、端点/头/UA/默认 action id 与我们一致、只扫前 12 chunk；其能跑靠每账号代理出口与登录地区一致、导入浏览器全量 Cookie（含 deployment affinity）、失败保留旧额度永不清空（截图百分比可能是缓存，它没有「未知」状态暴露失败）。本版加 webpack runtime 发现。用户诊断：`turbopack:no-runtime-TURBOPACK+__next_f+__webpack_hash__/complete/275s`——TURBOPACK 全局存在、页面 complete、275 脚本。

### 2.2（2026-12-14 晚–12-15 凌晨）

- v2.2.0 Turbopack 真根因：运行时加载后 `globalThis.TURBOPACK = {push: registerChunk}`（对象、队列已排空），旧代码只认数组，加载完的页面被误判 no-runtime；工厂在 `ctx.M`。修复识别 `{push}`、captureCtx 注册探针模块、合并 `ctx.M` 扫描；安卓孪生脚本同步。另加浏览器全量 Cookie 导入（JSON 全字段 sameSite/hostOnly/session/path/expiry、文件选择器）。草稿 8 资产未发布（mac 取消）。
- v2.2.1 仅升版重打标签（推送完成，未单独发布，被 2.2.2 取代）。
- **v2.2.2 叠号 v0.8.0 对标**：Liquid Glass、代理桥可靠性（死桥检测重建、瞬时错误容忍、安卓额度总时限）、自动审批权限请求（默认关）。发布 11 资产。用户诊断进展：`turbopack:no-subs-3241m1p`（运行时抓到 3241 工厂、1 preload，无订阅模块）。
- v2.2.3 扫描全部 `createServerReference` 绑定名作候选、preload 任意导出+`.A` loader、轮询重扫、诊断带绑定名样本。发布。用户诊断：`invoke-empty-3170m1p-csr7-preY-updateUserPreferencesAction,fetchHatchNameRequirementAction,startSurveyAction,markHatchInviteCodeRevealed`——只有 hatch 类 action，订阅在未加载的 settings lazy chunk。
- v2.2.4（本地，未单独发布）：页内拉 Next chunk 清单（app-build-manifest/build-manifest）、扫描未加载 chunk 注入加载、UI 预取兜底、诊断 mf/inj/ui 段。
- v2.2.5（本地，未单独发布，折入 2.3.0）：老账号修复——账号菜单「修复此账号（清缓存分区）」+ Muse 409 时自动清 stale deployment-affinity Cookie（`__vdpl`/`__vercel`/deployment/skew 类，auth/session/token 类永不删）重试一次（每账号节流约 15 分钟）；加密导出含全部账号 Cookie/session、双向导入恢复登录态免重登（明文导出仍不含 Cookie）。
- **关键实测（2026-12-15 00:11，用户）**：新登录账号额度正常——「剩余 100%（已用 0%）· 12月22日重置 · 附加剩余 40000000/40000000，来源页面探针，订阅 action 已找到，`turbopack-action:200`」。**老账号退出重登仍不行**——判断为旧分区缓存/deployment 状态问题，修复入口已在 2.3.x 内，待用户验证。

### 2.3（2026-12-15 凌晨，用户三项指令）

用户指令：①叠号功能全加且确保能用无 bug（认真看代码）②手机↔电脑导出导入全部数据不用挨个登录 ③老账号额度一次性解决；另加状态栏图标改、一键刷新所有额度、账号总览。

- v2.3.0 大轮次（社交指纹、智能保活、一键轻量、扩展通道、总览+一键刷新、托盘图标、免重登导入、老账号修复）：安卓 CI 版本校验失败（versionCode 写成 20230，CI 期望 major*10000+minor*100+patch=20300），草稿 9 资产未发布。
- v2.3.1 修 versionCode 20301 发布 11 资产。用户问：怎么没有从叠号导入的功能了（入口藏太深）。
- **v2.3.2（当前最新，已发布 11 资产）**：恢复显眼「从叠号导入 .maam」入口（桌面三处+专用卡片，安卓通讯录顶部+添加弹窗按钮）。versionCode 20302。

### 未发布草稿（不要宣称已交付）

v1.9.4（9 资产）、v2.0.0（9）、v2.0.7（4）、v2.0.8（4）、v2.1.2（8）、v2.1.3（4）、v2.1.5（8）、v2.2.0（8）、v2.3.0（9）。

---

## 7. 发布流程与血泪教训（务必遵守）

1. **先读 skill**：`verify_release_deliverable`（§5.6）。
2. **版本号全渠道同步 bump**：`desktop/package.json`、安卓 `versionName`+`versionCode`（**versionCode = major*10000+minor*100+patch**，如 2.3.2→20302；写错 CI 直接挂，2.3.0 教训）、NAS fpk manifest/server、README。安卓另有 Manifest/APP_VERSION/UpdateManager 等多处，改完 grep 全仓旧版本号。
3. **绝对不要全局 sed `package-lock.json`**：只改顶部两处 version 字段。曾把 2.1.2→2.1.3 全局替换，腐蚀 5 个真实 2.1.2 依赖（`@npmcli/fs`、`detect-libc`、`minipass-fetch`、`minizlib`、`safer-buffer`）成不存在版本，`npm ci` E404 三端挂。注意 lockfile 里有真实的 2.2.0 依赖（clean-stack/tar-stream/env-paths）等，不要误伤。
4. **不要在有 node_modules 的目录重生成 lockfile**（跨平台 optional 包会被剪掉）；干净目录生成。
5. **推送**：用 GitHub 连接器 helper（见 §9）`push-dir` 推 monorepo，排除 `dist` 与 `.signing`。推送慢（约 3–8 分钟，会转后台），**等推送完成回执再打标签**；并行推送会 non-fast-forward 冲突，先查 main 最新 commit 再重试，不要盲目重推。
6. **打标签** `vX.Y.Z` 指向推送返回的 commit；GitHub Actions 四工作流构建并附资产，release-gate 在资产齐（11 个上传资产，含 APK+fpk+mac dmg+Windows）前保持草稿。
7. **macOS CI 队列经常取消**（2.1.2/2.1.3/2.1.5/2.2.0 均因此成草稿）：若 mac 取消，升小版本重打标签，不要发布不完整版。
8. **发布前核验**：Release 非草稿 + 11 资产逐个在（尤其 APK/fpk/dmg/Windows exe），再给用户 GitHub 链接。资产齐全 ≠ bug 修好；报告里分清已验证/未验证。
9. **同一缺陷反复回来**（额度、图标、列表显示聊天、底栏黑白、动画卡、闪退都曾多次「修好」又回来）：停发猜测版，向用户要那一个诊断（右键/长按「复制额度诊断」），对照叠号机制忠实 diff 后再改。用户原话：「额度显示一直确保正常了再发」。
10. 安卓 ≤1.8.7 的应用内更新有 SHA bug（取了 release notes 里第一个 64 位十六进制——证书指纹——当 APK 校验和），从 1.8.7 在线更新必失败，需手动装一次。Mac ≤1.8.8 需手动装 dmg 一次，之后 ShipIt 自动更新。

---

## 8. 签名（关键，丢了无法覆盖升级）

- 安卓统一发布签名（1.6.3 起）：RSA 2048，alias `mh`，有效期 10000 天。keystore 在本地 `~/workspace/projects/muse-desk-monorepo/.signing/`（gitignore，chmod 600，**永不推送、永不打印密码**）；CI 通过 GitHub Actions secrets 注入（secret 名：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`——只有名字可写，值不要索要/记录）。
- 证书 SHA-256 指纹（公开信息，可核验）：`54c6a5e3e5e92b8a2cf260abc6af289af72f61995fd1f284d6c5905d8d3a5319`
- CI 标签构建缺签名 secrets 会直接失败；有版本/标签/证书校验。
- 旧 debug 签名包用户需卸载一次再装统一签名版，之后覆盖升级。**keystore 丢失 = 永远无法再发可覆盖升级的安卓包**，已建议用户离线备份（是否已备份未确认，接力后可提醒一次）。
- macOS 为 ad-hoc 签名（未公证），首次打开需右键→打开；identifier DR 已钉，Mac 旧版手动装一次后自动更新。

---

## 9. 凭据存放位置（无秘密内容）

| 凭据 | 存放 | 规则 |
|---|---|---|
| GitHub 令牌 | Secure Vault；连接器 `custom.github`（`~/workspace/custom-connectors/custom.github/`，helper `bin/gh.py`，用前读其 `CONNECTOR.md`） | 仅注册主机 `api.github.com`；helper 支持 whoami/repo/create-repo/create-release/push-dir/runs/jobs 等；不能直传 Release 资产（`uploads.github.com` 未注册）、不能 git 协议推送，靠 API push-dir + Actions 附资产。**用户 2026-12-12 曾在聊天粘贴过一个 GitHub PAT——永不复现/使用/保存**，已警告吊销，是否已吊销/轮换未确认，如再提起请提醒。 |
| 安卓签名 keystore+密码 | 本地 `.signing/` + GitHub Actions secrets（名字见 §8） | 永不进仓库/聊天/记忆。 |
| NAS 账号密码 | 用户 2026-12-13 曾在聊天发过——**永不写入代码/GitHub/记忆/本文**（仓库公开） | 只由用户在 app 的 NAS 同步设置里输入、本地加密存储；已建议改密码，问过一次无答复，**不要再催**。 |
| Hark 等平台密码 | 用户截图曾露出过——同上永不记录 | 只在 app 内登录。 |
| Solare 账号密码 | Secure Vault（`solare.cc` 保存登录） | 用户名 `hw5solare`；密码不进记忆/文件。 |
| 机场订阅/NAS 代理凭据 | 只存用户 NAS 本地 | 不进代码/仓库。 |
| 账号 Cookie/session | 只存各账号隔离分区；加密导出文件内（PBKDF2 信封） | 明文导出不含 Cookie；不要让用户在聊天发 Cookie。 |

---

## 10. 定时任务与跟踪项

- **`diehao-update-watch`**（每日，Asia/Shanghai 上午窗口，下次约 2026-12-15 11:28）：查 ldjx7/multi-agent-account-manager 新 Release/commits；无更新不打扰用户；有更新则分析好功能、抄入 AI Pro 并优化（Apache-2.0 署名）、升版、推送、打标签、核验 11 资产、发链接；不宣称额度/图标已修（需真机）。这是用户明确指令（§1），接力后继续执行。
- `solare-daily-sun-claim`（每日约 22:38）：副线，见 §11。用户已说其他任务可不做、全心做 app——但 Solare 是既有承诺，除非用户明确叫停，不要擅自删；如冲突优先 app。
- 跟踪项：AI Pro/MuseDesk（slug `musedesk`）、Solare（`solare-sun`）、Oracle ARM（`arm`）。

---

## 11. 副线任务（用户已降优先级，了解即可）

- **Solare 免费机**：账号 `hw5solare`（密码在 Secure Vault），目标攒 100 Sun 换洛杉矶 KVM 免费机。截至 2026-12-14 23:07：余额 **22/100 Sun**、连签 4 天、Ember 4/6。约束：不买 Sun、不绑卡、不实名、不花 Sun、到 100 先问用户再建机；免费机无独立 IP 可能被回收，不存重要数据。每日定时任务自动领免费 Sun+玩 Ember 约 15 分钟并简报；登录失败/验证码/风控则停下报告。
- **Oracle 甲骨文免费 ARM**：用户尚无 Oracle 账号，已选大阪 Home Region `ap-osaka-1`（不可改）。等用户自行注册（真信息、与卡一致、建议 Cloud Account Name `hw5osaka`、不升 PAYG、只回报名不发密码/卡/验证码）后，再配 OCI API、抢 Always Free Ampere A1（2 OCPU/12 GB），不超免费额度。skill 见 §5.6。
- 导入 skill stub 替换：仅在用户提供完整源时做（§5.1）。

---

## 12. 开放问题 / 待用户真机验证（不要宣称已修复）

1. **老账号额度**：新账号已实测正常（§6 末）；老账号退出重登仍无信号。2.3.x 内有「修复此账号（清缓存分区）」入口+409 自动清 deployment Cookie。请用户对老账号点一次修复、重新登录后看额度；若仍未知，要「复制额度诊断」全文（新诊断含 turbopack 阶段/mf/inj/ui 段），不要再盲发猜测版。
2. **Android 启动器图标**：2.1.8 改名 `aipro_launcher*` 后显示效果未确认；若仍白卡，让用户删桌面旧快捷方式重加、确认所装版本；看截图仔细分辨，不要猜。
3. **名称自动刷新**：2.1.0 修后未确认。
4. **双向导入免重登**：桌面导出→手机导入、手机→桌面均未真机验证（加密导出含 Cookie，导入合并恢复登录态）。
5. **叠号导入入口**：2.3.2 已恢复显眼入口，待用户确认能找到且导入可用（.maam 解析有桌面测试覆盖）。
6. 其他未验证面：各平台登录/头像/额度命中率、添加账号弹窗图标（2.1.1 后）、Gemini/Google/Hark 验证、上传/群发注入、覆盖升级、NAS WebDAV/18787 真连与四端传输、fpk 真升级/根页面/代理聊天、sing-box+真实机场节点、国产 ROM 保活、Win/mac 托盘通知、深色网页注入、角标/insets/闪烁/键盘手感、打字渲染进程死亡（2.0.4 后）、底栏手感、平台图标质量、导入账号形象后台抓取命中率、浏览器 Cookie 导出导入真实流程、社交平台登录、24 保活内存。
7. 延期/诚实边界见 §4 末。

---

## 13. 接力者上手清单

1. 读本文 + `docs/diehao-quota-fresh-2.1.9.md` + `docs/QA-2.3.2.md` + skill `verify_release_deliverable`。
2. 确认本地 monorepo 版本 2.3.2、桌面 `npm test`（2.3.0 时 222/222）与 typecheck、安卓 `check-icons.sh` 通过。
3. 等用户反馈 2.3.2：老账号修复、导入免重登、叠号导入入口、图标。按 §12 逐项核对，截图为准。
4. 叠号每日检查继续（§10）；有新版按用户指令抄入优化。
5. 任何发版严格走 §7；给用户 GitHub 链接，分清已验证/未验证；不要催版、不要半拉子、举一反三。
6. 凭据红线见 §9；仓库公开，任何秘密不进代码/文档/聊天。

---

*本文由上一任 AI 于交接时整理，事实依据：2026-12-12 至 12-15 的对话、docs/QA-*.md、各版发布核验记录与用户截图/诊断。未核实项已明确标注。*
