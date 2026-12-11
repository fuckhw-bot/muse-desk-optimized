# AI Pro UI 调研报告：主流 App 交互与界面

> 调研日期：2026-12-12。用户偏好：**以微信为主要参考**（尤其安卓端），桌面端借鉴 Linear/Arc/Raycast/Notion/Discord/Slack 的侧栏与键盘模式。
> 背景：用户抱怨当前界面“都挤到一起了”。本报告给出带具体数值的依据，最后一节是对 AI Pro的优先建议。
> 说明：微信等闭源 App 的像素值来自公开拆解与复刻项目，为近似值；Material 3 / iOS HIG 数值为规范值。

## 0. 结论先行：为什么微信不挤

微信的“不挤”不是靠大留白，而是靠**克制**：

1. **首屏只做一件事**：底部四 Tab（微信/通讯录/发现/我）十年不变，首屏只留会话列表，公域功能收进“发现”，小程序用下拉浮层“用完即走”，不占常驻像素。[^wechat]
2. **品牌色退场**：微信绿 `#07C160` 只出现在关键转化节点，底色是浅暖灰 `#EDEDED` 而非纯白，内容块白色形成天然轮廓，长时间看不累。[^wechat]
3. **徽标分级降压**：强红点带数字只给私聊/未免打扰群；弱红点不带数字给朋友圈/订阅号；免打扰只留灰色占位。不是满屏红数字逼点击。[^wechat]
4. **行结构恒定**：头像（40–48dp）+ 名称 + 预览 + 右侧时间/角标，每行信息位置固定，扫读成本低；系统提示用 12sp 浅灰居中，不抢层级。[^wechat]
5. **操作收拢**：右上角一个“+”收纳发起类操作，长按出行级菜单，朋友圈操作藏进“··”胶囊——界面上看不到一排按钮。[^wechat]

这正是 AI Pro当前的问题反面：顶栏堆按钮、徽标/状态/操作全挤在一行、分割线与色块同时用。

## 1. 即时通讯类：会话/账号列表

### 1.1 微信（主参考）

| 元素 | 规格（近似） | 说明 |
|---|---|---|
| 底部 Tab | 4 个：微信/通讯录/发现/我 | 图标+文字，未读数字角标在 Tab 图标右上角 |
| 会话行高 | 约 64–72dp（桌面复刻为 266×70px）[^wechatpc] | 头像 48px、名称/预览上下两行、时间右上 |
| 头像 | 40–48dp，微圆角（约 4–6dp）而非纯圆 | 聊天内 40dp 左右；列表更大 |
| 名称 | 约 16–17sp，常规/中等字重，黑色 | 单行省略 |
| 预览（副标题） | 约 13–14sp，灰色 | 单行省略；免打扰/草稿等状态前缀变色 |
| 时间 | 约 11–12sp，浅灰，右对齐 | 与名称同基线行 |
| 未读角标 | 红色胶囊/圆点，数字白色 11sp 左右 | 强弱分级见上 |
| 搜索 | 列表顶部通栏搜索框，浅灰底、圆角约 6–8dp | 下拉或常驻；不与按钮同行 |
| 右上角“+” | 唯一发起入口，下拉菜单：发起群聊/添加朋友/扫一扫/收付款 | 低频操作全部收进菜单 |
| 长按菜单 | 深色小菜单：置顶/标为未读/删除等 | 行内不放操作按钮 |
| 分割线 | 浅灰 1px，且**从头像右侧文字区开始**（不通栏） | 这是微信列表显“轻”的关键细节 |
| 底色 | 浅灰 `#EDEDED` + 白色列表面 | 品牌绿只点缀 |

桌面微信三栏：左导航窄栏（头像 46px + 图标 26–32px）/ 中会话列表约 266px / 右内容区，列表项 70px 高、头像 48px。[^wechatpc] 这与 AI Pro桌面三栏天然对应。

### 1.2 Telegram

- 移动端：抽屉/侧滑菜单切换多账号（早期支持 3 个账号，菜单内切换，各账号通知可独立设置）。[^tg1][^tg2]
- 桌面端同样支持多账号切换，聊天列表带媒体缩略图、长按预览。[^tg3]
- 借鉴点：**当前账号头像常驻入口**（菜单顶部大头像+名称），切换账号是“换身份”而非“开新页”；文件夹（Chat Folders）做列表分组，顶部横向 Tab 分组而不是把分组塞进列表。
- 不借鉴：Telegram 信息密度偏高、设置项极多，MH 不需要。

### 1.3 Discord / Slack

- Discord 桌面是**两级导航**：最左服务器图标竖轨（图标+未读药丸+提及角标，选中态指示条），旁边的频道列表分组展示，当前频道高亮。[^discord1][^discord2]
- Discord 移动端从抽屉改**底部 Tabs + 面板手势**：因为抽屉与系统返回手势冲突、核心功能难发现；只保留一个主导航组件。[^discord3]
- Slack 曾主动**删掉侧栏图标**：共享频道图标越来越多造成视觉噪音，改为悬停才显示说明；红色角标改为低饱和版本“可以发现也可以忽略”；右键菜单分组整理。[^slack]
- 借鉴点：①平台/账号图标轨 + 列表的二级结构适合桌面多账号；②**图标不是越多越好**，状态信息悬停/长按再露；③角标降饱和、分级。

## 2. 效率工具桌面端

### 2.1 Linear

- 键盘优先：`Cmd+K` 命令面板是全应用入口（导航/创建/搜索/执行），每个动作有快捷键，`?` 打开快捷键表，菜单项旁显示快捷键提示教学用户。[^linear1][^linear2]
- 高密度但不乱：行高 28–32px、正文 13px、侧栏 240px、区块内边距 24px；靠 4px 间距网格、40–60% 不透明度的弱化文字、悬停才露行内操作实现“密而不挤”。[^linear1][^linear3]
- 状态用彩色圆点做主信号；头像用首字母+确定性配色，不用通用图标。[^linear1]
- 借鉴点：命令面板、快捷键提示、悬停露操作、状态圆点。**不借鉴其极端密度**：MH 账号数少（个位数到十几个），应比 Linear 疏朗一档。

### 2.2 Arc 浏览器

- 垂直侧栏约 200px，内容区带边距的圆角“房间”而非贴边面板；`Cmd+T` 命令栏替代地址栏；标签自动归档。[^arc]
- 借鉴点：侧栏即画布、内容区圆角留边距显高级；Space（空间）切换类似平台分组。Arc 已停止大版本迭代，不宜照搬其激进交互。

### 2.3 Raycast

- 浮动窗口约 750×475px，单列列表行高 36px、水平内边距 16px、主文字 14px/次要 11px、图标 18px 彩色圆角方块、快捷键右对齐浅灰显示。[^arc]
- 借鉴点：命令面板的排版规格（行高/字号/快捷键右对齐）可直接用于 MH 桌面命令面板与账号快速切换器。

### 2.4 Notion

- 暖白底 `#FFFFFF` + 象牙色面 `#F7F6F3` + 暖黑文字 `#37352F` + 弱化文字 `#787774` + 浅边框 `#E9E9E7`；可折叠侧栏、系统字体、极少装饰色。[^arc]
- 借鉴点：这套暖色令牌与 MH 的 Warm Folio 方向一致，可作为桌面浅色主题基准；设置页用左侧分类+右侧表单、分组标题弱化。

## 3. 平台规范要点（Material 3 / iOS HIG）

| 项目 | Material 3（Android） | iOS HIG |
|---|---|---|
| 触控目标 | ≥48×48dp，相邻目标间隔 ≥8dp；图标可 24dp 但热区 48dp [^m3a][^m3b] | ≥44×44pt，列表行 ≥44pt [^hig1] |
| 底部导航 | 3–5 个顶层目的地，图标+文字 [^m3a] | Tab Bar 2–5 个，49pt+安全区 [^hig2] |
| 顶栏 | 小顶栏 56dp（手机），操作图标 0–3 个，其余进溢出菜单 [^m3a] | 导航栏 44pt，大标题 34pt 粗体可折叠 [^hig3] |
| FAB | 56dp（迷你 40dp），距边缘 16dp，每屏至多一个主操作 [^m3a] | 无 FAB 概念，主操作放导航栏/工具栏 |
| 排版 | Title Large 22sp / Title Medium 16sp / Body Large 16sp / Body Medium 14sp / Label 14·12·11sp [^m3a] | Large Title 34pt / Title1 28pt / 正文 17pt 量级 |
| 间距 | 4dp 网格、8dp 步进（8/16/24）[^m3b] | 8/16/24pt 步进，页边距 16–20pt [^hig2] |
| 圆角阶梯 | 4/8/12/16/20/28/32/48/全圆，卡片常用 12–16dp，底部表单 28dp [^shape] | 连续圆角，卡片约 12–16pt |
| 对比度 | 正文 ≥4.5:1，大字/图标 ≥3:1 [^m3b] | 同左 |
| 底部表单 | ModalBottomSheet 承载行级操作菜单 | Sheet + detents |
| 主操作位置 | 拇指热区在屏幕下三分之一：导航与 FAB 在底部 [^m3b] | 同左（Tab Bar 在底部） |

要点：**文字用 sp 不用 dp**（跟随系统字号，Android 14 起可放大到 200%，布局要能换行不截断）；边缘到边缘显示（Android 15 强制）需处理系统栏内边距，不要写死顶部/底部常量。[^m3b]

## 4. 多账号切换类工具

- **叠号（参考项目）**：移动端微信/QQ 风三栏底部导航（消息/联系人/我的），联系人按平台可折叠分组（Muse/Hark/Cue…）+ 即时搜索，右上角“+”快捷菜单，设置/同步/检查更新收进“我的”。这本身就是微信范式的应用。
- **Telegram 多账号**：菜单顶部当前账号大头像，下方账号列表切换，通知按账号独立。[^tg1]
- **浏览器多 Profile（Chrome）**：工具栏头像入口 → 浮层列出 Profile（头像+名称+邮箱），当前项打勾；窗口标题/任务栏图标带 Profile 色标，防串号靠**持续可见的身份标识**。
- **Discord 服务器轨**：图标轨+选中指示条+未读药丸，是“多空间切换”的桌面范式。[^discord1]

共同规律：
1. **当前身份必须持续可见**（头像/名称/色标常驻），这是防串号的第一道防线，比任何警告弹窗有效。
2. 切换入口一处收拢（头像菜单/图标轨/底部 Tab），不在每行放切换按钮。
3. 平台区分靠小徽标/色点/分组标题，不靠整行染色；状态（在线/隔离/掉线）用圆点+弱文字，详情进长按/悬停。
4. 账号行 = 头像 + 名称 + 副标题（邮箱/平台/状态）+ 右侧时间或角标，与微信会话行同构，用户零学习成本。

## 5. 2025–2026 趋势：跟与不跟

**值得跟（适合本产品）：**
- **大圆角卡片/底部表单**：M3 圆角阶梯 16–28dp 用于卡片与 Sheet，柔和且符合双平台新规范。[^shape]
- **底部导航**：微信与 M3/HIG 共识，拇指热区；MH 安卓应从“顶栏堆按钮”改为底部三 Tab。
- **暖色中性底**：微信浅暖灰、Notion 象牙色证明暖中性色耐看；MH 的暖纸方向正确，关键是降低强调色面积。
- **M3 Expressive 的“主操作更突出”**：Google 46 项研究、1.8 万人测试显示关键元素被发现速度最高快 4 倍——做法是主按钮更大更圆、相关操作做成分段胶囊，而非全屏花哨。[^trend1][^trend2]
- **命令面板（桌面）**：Linear/Raycast/VS Code 共识，账号多了以后 `Ctrl+K` 搜账号/执行动作是最快路径。[^linear1]

**噱头，不要跟：**
- **Liquid Glass 毛玻璃满屏**：Apple 明确玻璃只用于导航/控件层、不用于内容层；低端安卓 backdrop-blur 卡顿，文字压在复杂背景上可读性差。最多顶栏/底栏轻微半透明。[^trend1][^trend2]
- **动态取色（壁纸取色）全盘接管品牌色**：MH 有平台色识别需求（Muse 珊瑚/Hark 青蓝），动态取色会破坏防串号色标；可做可选主题，不做默认。
- **Bento 网格、3D 斑点、紫蓝渐变、发光描边**：营销页语言，进工具型 App 只会显廉价且更挤。[^trend2]
- **形状变形动画/弹簧动效滥用**：只用于按压反馈与 Sheet 进出，150–250ms；列表滚动与切号要快不要弹。[^trend1]

## 6. 对 AI Pro的具体建议

### 6.1 安卓端（微信主导，优先级排序）

**P0 结构改造（治“挤”的根本）：**
1. **底部三 Tab**：`账号` / `群聊·剧场`（或并入账号）/ `我的`。检查更新、技能/MCP、设置、关于全部收进“我的”，顶栏不再堆按钮。参照微信四 Tab 与叠号三栏。
2. **顶栏极简**：左标题“AI Pro”（或当前 Tab 名），右仅搜索图标 + “+”；“+”下拉菜单：添加 Muse 账号 / 添加 Hark 账号 / 添加自定义站点 / 导入 Cookie。参照微信右上角“+”与 M3 顶栏 0–3 个操作。[^m3a]
3. **搜索独立一行**：账号列表顶部通栏浅灰搜索框（高约 36–40dp、圆角 8dp），不与任何按钮同行。
4. **账号行微信同构**：行高 68–72dp；头像 48dp 微圆角（6dp）；名称 16sp 单行；副标题 13sp 灰色（邮箱或备注）；右侧上行时间/状态、下行角标位；**分割线从文字区开始**，浅灰 1px。
5. **长按菜单**：底部表单（圆角 28dp 顶角）承载重命名/备注/导入 Cookie/代理/删除，删除红色置底并二次确认；行内零操作按钮。

**P1 偏离微信之处（MH 特有，必须做）：**
6. **平台徽标**：名称右侧或头像右下角小徽标 `Muse`（珊瑚浅底深字）/`Hark`（青蓝浅底深字），字号 10–11sp、胶囊圆角；或按平台分组标题（Muse / Hark / 自定义）可折叠——账号 ≥6 时分组，少时混排+徽标。
7. **隔离/登录状态**：头像右下角状态圆点（绿=已登录隔离生效、灰=未登录、橙=隔离不支持/掉线）；顶部隔离警告条只在异常时出现，正常时不占像素（学微信徽标分级）。
8. **当前账号持续可见**：进入账号 WebView 后顶栏显示小头像+名称+平台徽标，防串号；返回手势先 WebView 后退、再回列表。

**P2 细节：**
9. 底色浅暖灰（约 `#F2EFE9` 量级）+ 白色列表面；深绿主色只用于主按钮/选中 Tab/关键徽标；页边距 16dp，卡片圆角 16dp（若用卡片式则行间 8–12dp 间隔，不要卡片+分割线叠加）。
10. 空状态：图标+一句话+“添加账号”主按钮；触控目标全 ≥48dp；文字 sp；处理 edge-to-edge 内边距。

### 6.2 桌面端（三栏 + 效率工具模式）

**P0：**
1. **三栏定宽**：左图标轨 64–72px（平台/功能切换，Discord 式选中指示条）/ 账号列表 280–320px 可拖拽可折叠 / 内容区自适应。参照微信桌面 266px 列表与 Linear 240px 侧栏，MH 账号行信息更多，取 288px 起步。[^wechatpc][^linear1]
2. **账号行疏朗一档**：行高 60–64px（不要学 Linear 28–32px 极端密度），头像 40px，名称 14–15px 中等字重，副标题 12–13px 弱化（邮箱/备注/额度），右侧平台徽标+状态圆点；悬停才露行内操作（重命名/更多），平时零按钮。[^linear1][^slack]
3. **工具栏减负**：列表头只留搜索框（独立一行）+ 添加按钮；筛选 chips（全部/Muse/Hark）一行横排；其余进溢出菜单或设置。
4. **命令面板 `Ctrl/Cmd+K`**：搜账号、切号、添加账号、检查更新；行高 36px、主文字 14px、快捷键右对齐浅灰（Raycast 规格）。[^arc]
5. **快捷键**：`Ctrl/Cmd+1..9` 切号、`Ctrl+K` 面板、`Esc` 关浮层；菜单与 tooltip 显示快捷键教学。[^linear1]

**P1：**
6. 当前账号身份常驻内容区顶栏（头像+名称+平台色标），多窗口/分屏时每格带身份条，防串号。
7. 设置页：左分类（常规/账号/网络代理/更新/关于）+ 右表单，标签在上、字段间距 16px、分组标题弱化（Notion 式）。
8. 内容区圆角留边距（Arc 式“房间”）：WebView 区四周 8–12px 边距+12–16px 圆角，侧栏与内容以底色区分而非重边框。
9. 状态信号克制：掉线/隔离异常用橙色圆点+弱文字，正常状态不刷屏；角标低饱和（Slack 教训）。[^slack]

**P2：**
10. 设计令牌统一：间距 4/8/12/16/24/32、圆角 8/12/16、字号 12/13/14/16/20、弱化文字 60%/45% 两档；深色模式用深灰绿底而非纯黑，强调色提亮一档，阴影改描边。

### 6.3 一句话总结

安卓学微信的**结构**（底 Tab + 会话行 + “+”菜单 + 长按 + 克制徽标），桌面学微信的**三栏**再叠 Linear/Raycast 的**键盘与命令面板**；MH 的偏离只做三件：平台徽标、隔离状态圆点、当前身份常驻。先做 P0，界面立刻不挤。

## 来源

[^wechat]: 微信 UI/UX 深度拆解：https://yunhaikong.github.io/posts/wechat-ui-ux-design-philosophy-teardown/
[^wechatpc]: 微信桌面三栏布局复刻分析：https://deepwiki.com/evilbinary/wechat-pc/2.2-layout-system
[^tg1]: Telegram 多账号（Android 菜单切换）：https://www.phonearena.com/news/Telegram-receives-major-update-that-adds-multiple-accounts-support-themes-quick-replies_id101191
[^tg2]: Telegram 多账号与主题：https://gadgetstouse.com/blog/2018/01/03/telegram-themes-multi-account/
[^tg3]: Telegram 桌面多账号：https://www.xda-developers.com/telegram-chat-list-thumbnails-2gb-file-sharing-multiple-accounts-desktop/
[^discord1]: Discord 两级导航（服务器轨+频道列表）：https://vp0.com/blogs/discord-server-sidebar-ui-react-native
[^discord2]: Discord 客户端结构：https://completefrontend.com/system-design/problems/discord
[^discord3]: Discord 安卓底部 Tabs 改造：https://discord.com/blog/how-discord-made-android-in-app-navigation-easier
[^slack]: Slack 侧栏简化（删图标、角标降饱和）：https://slack.com/blog/news/simpler-streamlined-sidebar
[^linear1]: Linear 组件与交互拆解：https://github.com/madebyaris/design-rules-ai/blob/HEAD/.mba-template/design-systems/linear/components.md
[^linear2]: Linear 设计分析：https://blakecrosley.com/guides/design/linear
[^linear3]: Linear 密度与间距分析：https://www.925studios.co/blog/linear-design-breakdown-saas-ui-2026
[^arc]: Arc/Raycast/Notion/Linear 规格调研汇总：https://github.com/michielmanalytics/lifeos/blob/HEAD/design-research-inspiration.md
[^m3a]: Material Design 规范要点汇总：https://github.com/awesome-skills/mobile-app-design/blob/HEAD/references/android-guidelines.md
[^m3b]: Android 设计规范简版（2026）：https://appmama.app/blog/android-app-design
[^hig1]: iOS HIG 触控目标汇总：https://github.com/creepyblues/toonnotes/blob/HEAD/.claude/skills/ios-design/SKILL.md
[^hig2]: iOS 布局与组件间距汇总：https://github.com/payhon/appkernia/blob/HEAD/.agents/skills/ios-hig-design/SKILL.md
[^hig3]: iOS 26 导航栏/Tab Bar 指标：https://github.com/apupsis/saglitzdesign-mcp/blob/HEAD/knowledge/design-languages/ios-app-design.md
[^shape]: Material 3 圆角阶梯：https://appinstitute.com/app-style-guide/
[^trend1]: 2026 UI 趋势（Liquid Glass/M3 Expressive 等）：https://www.gleamstudio.design/blog-post/ui-design-trends-2026
[^trend2]: 2026 App 设计趋势（iOS/Android）：https://appinstitute.com/app-design-trends/
