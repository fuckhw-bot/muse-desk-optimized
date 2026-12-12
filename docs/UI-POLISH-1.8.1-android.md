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
