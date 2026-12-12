# AI Pro 1.8.1 UI 深度打磨

依据：impeccable / apple_design / material_design_3_ui / make_interfaces_feel_better / design_taste_frontend / hallmark + 微信基准（WECHAT-BENCHMARK-1.7.3）。蓝色系、微信模式不动摇、去重。

# AI Pro Android UI 深打磨 · 1.8.1（未 bump 版本，未 push）

> 日期：2026-12-12。范围：仅 `android/` + 本文档。基准：微信模型（消息/
> 通讯录/发现/我=设置中心）、蓝色系 `#1677FF`、一功能一归属不变。
> 参考：`docs/WECHAT-BENCHMARK-1.7.3.md`、`docs/UI-CRITIQUE-1.7.2.md`、
> impeccable（Operate 精修）、make_interfaces_feel_better（图标字重/光学
> 对齐/≤200ms）、apple_design（语义色/44pt）、material_design_3_ui
> （48dp/state layer/AA）。逐屏审计：消息列表、通讯录、发现（42 功能后
> 密度）、我（设置中心）、聊天壳 + 16 项＋面板、底部 sheet/菜单/弹窗/
> 表单、搜索、空/加载/错误态、徽标、分隔线、Tab 栏、长按 ActionSheet。

## 主要发现 → 修复

### 发现页（1.8.0 后最拥挤的一屏）
- 16 个工具分组 4/3/4/5 无规律，图标重复：`ic_file`×4、`ic_info`×3、
  `ic_refresh`×3，且语义错位（剪贴板=文件夹、通知=刷新、网络=筛选）。
- 修复：按任务重组 **4×4**（创作：模板/短语/收藏/笔记本；账号：群发/
  切号/总览/健康；记录：全局搜索/剪贴板/通知/最近文件；系统：统计/
  网络/剧场/技能），每项独立语义图标；模板/短语/收藏/剪贴板/最近文件/
  账号总览右侧显示**实时计数**，通知中心改红色数字 pill（原红色文字
  「N 条未读」）。密度结论：56dp cell + 8dp 灰沟本身不挤，问题在
  可扫描性；重组后一屏可见约 12 项、其余滚动，与微信发现一致。

### 图标系统（新增 28 个矢量图标，描边 1.8 与既有集一致）
- 聊天＋面板 16 项原有 5 组撞图标：缩小=放大（同为 `ic_filter`）、
  截图=拍摄、导出=文件、翻译=收藏、返回=群组。全部换独立图标
  （minus/plus-circle、screenshot、share、translate、star、list、
  template、book、summary 等）；瓷砖 60→56dp、行距 20→16、加拖拽
  把手，面板总高约 -44dp。
- 「我」页语义错位：深色模式/同步提醒/保持常亮同为笑脸、字体/语言/
  诊断同为 info、发现页管理=标签、代理=筛选。换 moon/text-size/
  bell/sun/globe/health/overview/route 等，全页图标不再重复。
- 字形按钮 ‹ / ··· / › 与矢量集光学大小不一致：聊天返回/溢出、技能页
  返回、cell 与资料头 chevron 全部改矢量（`ic_back`/`ic_more`/
  `ic_chevron_right`），48dp 触控、24/20dp 字形。

### 弹窗与表单（系统性问题）
- **所有 AlertDialog 跟随系统主题而非应用主题**：应用强制深色、系统
  浅色时弹窗全是浅色（反之亦然）。新增 `DialogLight/DialogDark` 主题
  与 `dialog()` 助手，MainActivity 35 处 + UpdateManager（含
  ProgressDialog）全部切换；`colorAccent` 同步。
- 表单字段是裸 EditText（系统下划线、固定 16sp 不随字体设置、hint/
  文字色随系统）：统一 `formInput()`（CHIP 填充、圆角 8、AA hint、
  16sp×fontScale、最小高 52）+ `dialogForm()` 24dp 边距，覆盖备注/
  模板变量/页内查找/备份密码/Cookie/笔记本/群发/添加朋友搜索。

### 对比度与颜色 token
- 主按钮白字/`#1677FF` 仅 4.10:1：新增 `PRIMARY #0F66E0`（5.25:1，
  深浅通用）用于空状态按钮、盘点保存；新增 `ACCENT_TEXT`（浅
  `#0F66E0`/深 `#5EA8FF`）用于搜索「取消」、盘点摘要、隔离 pill
  （原 `#1677FF`/`#EDEDED` 约 3.9:1）。
- 平台徽标品牌色在软底上多处约 3:1（11sp）：`badgeTextColor()` 向
  黑/白混 30%/35% 后再上色，列表与聊天顶栏统一；徽标内边距统一 8/2。
- 静态 token 默认值仍是旧蓝灰（`#EEF2F7` 等）与 `initColors()` 漂移：
  同步为实际浅色值；`colors.xml` 补 primary/accent_text/tab_bg/
  search_bg/badge_red，`dimens.xml` 补分隔线内缩/宫格/图标尺寸。

### 列表、搜索、Tab、状态
- 消息行：名称固定 maxWidth 200dp，窄屏会把平台徽标（防串号）挤出
  屏幕 → 名称改权重收缩先省略；副标题 ★/⏰ emoji 改文字「收藏 · /
  有提醒」；时间与名称基线对齐（+2dp）。
- 通讯录：入口行文字边 70→68 与分隔线/好友行统一；分组头展开态补
  ⌄ 指示 + contentDescription；**同步异常（未登录/同步失败/同步中）
  在通讯录行显示第二行**（WARN 色），其余保持微信式只有名字——形象
  同步问题在管账号的地方可见。
- 头像：首字母字号按尺寸缩放（64dp 头像原与 48dp 同为 20sp）；
  状态点描边色随所在表面（置顶行/聊天顶栏不再有白晕）。
- 搜索：「取消」触控约 36×40 → 48dp 高/最小宽 48 + 按压态；输入框
  字号随 fontScale；图标 18→20。
- Tab 栏：发现 Tab 加未读红点（通知中心有未读时，微信式）；选中
  标签改 medium 字重。
- 聊天页：**新增顶部 2dp 加载进度条**（原加载中是白屏）与主框架
  加载失败 toast（指引＋→刷新）；底部提示条原是假输入框无反馈 →
  单行省略 + 按压态 + 点按说明；顶栏标题改 medium。
- 添加朋友：行无按压态 → pressedBg；字形圆角 10→8、分隔线内缩
  76→72 对齐文字边；搜索无结果加空状态；列表高上限 60% 屏高
  （小屏不再溢出）；搜索框圆角与主搜索行统一 6。
- 「我」：9 个分组含 2 个单 cell 组 → 合并为 7 组（同步提醒并入
  外观组、缓存并入数据组）；资料头 pill 去掉误导的「＋」、改软底
  + AA 文字、最小高 32；名字单行省略；cell 标题 17 medium→regular
  （微信规格）、单行省略、contentDescription 含右侧值。
- 动效：聊天推入 240→200ms（其余 sheet 200/160、Tab 淡入 160 不变，
  均 ease-out）。
- 盘点页：chip 按钮外边距导致首尾不对齐 → 间距由容器统一 8dp、
  齐边；保存按钮 PRIMARY + 按压态；JSON 输入框文字/hint 色与字号
  随主题/fontScale。chipButton 全站字号随 fontScale。
- 无障碍：入口行/cell（含值）/分组头/添加朋友行/提示条/取消键补
  contentDescription；触控目标核查：顶栏/聊天栏 48、cell 56、
  宫格项 >56、搜索取消 48（通讯录索引轨逐项 <48 为既有例外）。

## 预览图
仓库内无现成预览生成器（`dist/ui-preview-android.png` 为 1.7.3 手绘
mock，且本轮范围不含 `dist/`）。新增 `android/tools/ui_preview.py`：
按当前 token/尺寸/矢量图标渲染发现（深）/我（浅）/聊天＋面板（深）
三屏近似预览（非真机截图；其自带路径解析器对整圆弧线渲染不准，
⊕/笑脸/搜索圆圈在预览中变形，安卓矢量本身为既有标准写法）。
两遍迭代：第一遍发现 `ic_book` 形似方框、通知 pill 与实际不符 →
重绘 book 图标、修正预览后第二遍确认密度/图标区分/对齐无误。

## 验证
- `android/build-manual.sh` 统一发布签名构建 ✅（未打印任何密钥）。
- `apksigner verify`：v2+v3 通过 ✅；`aapt2 dump badging`：
  versionCode 10800 / versionName 1.8.0（未 bump，父级处理）✅。
- 纯逻辑测试 `android/test/.../PureLogicTest`：ALL PASS ✅。
- 未 push、未打 tag、未改 `desktop/`、未改版本号。

## 未验证（需真机）
- 新图标在真机上的光学大小/描边粗细（尤其 translate/text-size/
  health 等细节多的图标在 26dp 下的清晰度）。
- DialogLight/Dark 在强制深/浅与系统不一致时的实际呈现、单选
  radio 颜色。
- 加载进度条与 SPA 页面（progress 不到 100 的站点）行为；失败 toast
  频率。
- 发现页计数在模板/短语未 seed 时的首次显示（`templates()` 会 seed
  默认值，计数为预置条数）。
- 深色各屏、按压态深浅、Tab 红点位置沿用既有未验证项。

---

# 桌面 / mac UI 深度打磨 · 1.8.1

> 日期：2026-12-12。范围：仅 `desktop/`（含 `electron/main.ts` 两处窗口级修正）
> 与本文档；未动 `android/`，未 bump 版本，未 push/tag。
> 基准：`WECHAT-BENCHMARK-1.7.3.md`、`UI-CRITIQUE-1.7.2.md`，蓝色系
> `#1677FF` / 主按钮 `#0F66E0`、微信三栏、去重结论全部保留。
> 方法：用 Electron + fixture 数据真实渲染截图（消息/发现/工具箱/设置/
> 命令面板/通讯录/我/添加朋友/笔记/总览/技能/群聊/任务/深色），
> 两轮「截图 → 修 → 再截图」迭代，而非只读代码猜测。

## 发现的真 bug（截图实证）

1. **从图标轨齿轮打开设置中心是空白页**：`Sidebar` 把 `onOpenSettings`
   直接当 rail 按钮的 onClick，React 点击事件被当作 `section` 传入，
   `setSettingsSection(event)` 后所有 section 都 `hidden`，右侧整片空白
   且导航无选中态。修复：`() => onOpenSettings()`，且 `App` 侧加
   `typeof section === 'string'` 防御。
2. **macOS 红绿灯与标题栏按钮重叠 + 重复窗口按钮**：主进程
   `hiddenInset` 红绿灯在 (14,14)，渲染层标题栏左起 16px 排按钮，
   且右侧仍渲染 Windows 最小/最大/关闭。修复：渲染层检测 mac 后
   左内边距 84px（迷你窗 76px）、隐藏自绘窗口按钮与分隔线、
   `Ctrl K` 显示为 `⌘K`；红绿灯位置改 (16,22) 在 56px 标题栏内垂直居中。
3. **窗口启动闪旧暖纸色**：`backgroundColor` 仍是 Warm Folio
   `#F5EFE1/#150E07`，与现中性灰阶冲突。改 `#EDEDED/#111111`。
4. **命令面板键盘选中项滚出可视区**：↑↓ 只改 index 不滚动，
   选中项可停在折叠区外。修复：选中项 `scrollIntoView({block:'nearest'})`，
   并补 `listbox/option/aria-selected`。
5. **好友行不可键盘到达**：行是裸 `div onClick`。补
   `role=button/tabIndex/Enter/Space/aria-label/aria-current` 与内嵌焦点环。
6. **列表宽 288 与 token 声明 300 不一致**，带标签时名字被截断
   （「Muse 主账…」）。改 300px。

## 全局系统（index.css / tokens.ts）

- 新增 token：`--wf-scrim`（浅 35% / 深 55% 黑）、`--wf-warning`
  （浅 `#9A5B13` / 深 `#E0A458`，双主题 AA）、`--wf-danger-solid`
  （`#D93A3E`，深色下白字危险按钮不再用 `#FA5151` 的 3.3:1）；
  `tokens.ts` 同步镜像，并修正其深色 hairline 漂移（`#2C2C2C→#262626`）。
- 所有弹窗遮罩统一为 scrim + `backdrop-blur-[2px]`（此前
  black/25、black/30、有/无 blur 三种并存：工具箱/笔记/总览/群聊无 blur）。
- 圆角收敛：散落的 `rounded-[10px]` 控件统一 8px，锁屏 22→16 与
  全站弹窗一致；`text-[19px]` 标题统一 17 medium。
- 滚动条：10px 命中槽 + 内嵌 4px 药丸 thumb（此前 5px 细条难抓）；
  新增 `.wf-scroll`——好友列表/工具箱/设置/命令面板滚动条仅悬停出现
  （微信式），`scrollbar-gutter: stable` 防布局跳动。
- 焦点环 offset 1→2px；输入框不再叠加全局 outline（已有 ring）。
- `prefers-reduced-motion`：补 `animation-iteration-count:1` 与
  `scroll-behavior:auto`；loading spinner 保留但放慢到 2.4s（状态指示）。
- `color-scheme: light/dark`（原生控件/滚动条随主题）；
  checkbox/radio 统一 18px + `accent-color: primary`。

## 各界面

### 图标轨 / 好友列表 / 通讯录 / 发现 / 我
- 轨按钮：悬停底色、按压缩放、`aria-current`；未选中描边 1.75→1.9
  （26px 下过淡）；主题按钮补 `aria-label`。
- 选中行名字 medium（选中灰与置顶灰接近时靠字重辨认，不动微信底色阶梯）；
  状态点颜色改 token（loading 此前是棕色 `#B85A42` 易误读为异常，
  现 warning；异常 flag）；异常预览字改 warning token（深色可读）；
  标签 10→11px；平台徽标 semibold→medium、内边距收紧给预览让宽。
- 搜索框：有内容时出现清除按钮；placeholder 居中光学补偿
  （`pr-6` 抵消左侧搜索图标偏移）。
- 通讯录分组头 `sticky top-0`（长列表滚动时平台归属常驻）；
  索引轨加半透明毛玻璃药丸底，不再压行字。
- 发现/我 cell：补 `active:` 按压态，右侧值 13→14px。
  发现 13 个 cell 保持微信 cell 秩序未改宫格；密度靠滚动条隐藏缓解。

### 标题栏 / 聊天壳
- 身份 pill 改绝对居中（此前左右控件不等宽，pill 明显偏左），
  宽 `min(480px,38vw)`；溢出菜单补 `wf-menu-pop` 进入动效、
  圆角 12、菜单图标统一 secondary、按压态；窗口按钮补 `aria-label`；
  关闭悬停改 danger-solid。
- TabStrip/SplitBar/FindBar 此前贴边全宽无边距：统一 `mx-3 mt-2`、
  高度 32→36/40；标签关闭键 16→20px 且键盘聚焦可见；
  分屏徽标 semibold→medium。
- 舞台空/错/加载：主按钮胶囊→圆角 8（与全站一致），欢迎标题
  24→20 medium，错误标题 20→17 medium、说明 12 tertiary→13 secondary，
  加载名 17→15 medium、副行改 secondary。

### 工具箱（发现 → 6 组，41 功能）
- 左导航选中态由整行灰改内嵌药丸 `accent-soft` + 图标 accent，
  与设置导航同一语言；导航宽 172→176、内边距对齐 8/12 网格。
- 顶栏重构层级：页签标题 17 medium + 当前账号 12 tertiary 副行
  （此前只有一行灰字账号信息）；反馈改 accent-soft 药丸 `role=status`；
  内容区 `px-6 py-5` 与顶栏左缘对齐。
- 按钮 h-8→h-9（命中区），卡片圆角 8→12；首节标题去重
  （「提示词库」→「我的模板」、「收藏夹」→「已收藏」，避免与顶栏页签同名）。

### 设置中心
- 弹窗固定 `h-[86vh]`（此前 `max-h` 随 section 内容高矮跳变），
  宽 820→860；内容卡 `flex-1` 填满高度（短 section 不再悬空半屏灰）。
- 分类导航加 18px 图标（锁/滑杆/网络/调色板/仪表/刷新/归档/信息），
  选中态 accent-soft 药丸与工具箱统一，行高 40→44。
- 标题 20→17 medium、副题 13→12 tertiary、头内边距 28/20→24/16
  与内容网格对齐；section 卡圆角 12、节标题 12 灰→13 medium ink。

### 命令面板 / 其余弹窗
- 行高 min-36→52，图标统一 32px well 圆角底（账号色点也入底），
  快捷键改 `kbd` 边框样式，ESC 同；空状态加图标+双行说明；
  新增页脚 `↑↓ 选择 · Enter 打开 · Esc 关闭 · N 项`。
- 添加朋友/技能/任务/设置关闭键补 `aria-label="关闭"`，32→36px。
- 剧场条标题 12 semibold→13 medium；群聊停止按钮改 danger-solid。

## 预览图

此前 `dist/ui-preview-desktop.png` 是手绘 mock（轨图标是空心圆、
无标题栏/徽标）。新增真实渲染生成器
`desktop/scripts/generate-ui-preview.mjs`（+ `scripts/ui-preview/`
fixture），已重生成 1280×800 真实界面截图（舞台区为原生 WebView
占位，截图中为空白，属预期）。

## 验证

- `cd desktop && npm run typecheck` ✅（renderer + electron）
- `npm test` ✅ 46/46
- `npm run build` ✅（renderer + electron）
- 两轮 Electron 真实渲染截图复查（见上界面清单，含深色）✅

## 未验证 / 延期

- macOS 真机：红绿灯实际位置、⌘K 显示、迷你窗内边距需真机确认
  （本机为 Linux，靠 `navigator.platform` 分支 + 坐标推算）。
- Windows 真机手感、触屏 `pointer: coarse` 命中区未复测。
- 发现页 13 cell 仍需滚动（微信秩序优先，未改宫格）；若用户觉得
  工具箱 6 入口与发现上半区重复感强，可再议合并。
- 弹窗退出动效仍未做（沿用 1.7.2 结论）。
- 平台徽标品牌色个别对比 3.5–4.5:1（沿用 1.7.2 保留结论）。
