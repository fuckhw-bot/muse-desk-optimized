# 桌面端完整性审计（1.8.2，未发布）

范围：`desktop/` 全部界面——Sidebar（消息/通讯录/发现/我 + 图标轨 + 折叠态）、TitleBar（含迷你小窗、溢出菜单）、TabStrip、SplitBar、TheaterBar、SettingsModal 全部 8 个分区、ToolboxModal 全部 6 个页签 + 新手引导、CommandPalette、Account/Broadcast/Extensions/Notes/Overview/Tasks/FindBar/DownloadBar/LockScreen/StagePlaceholder/ErrorBoundary、账号右键菜单、网页右键菜单、托盘菜单、macOS 应用菜单。
方法：逐文件通读 + 自动扫描（lucide 未用/重复导入、无 handler 按钮、单字图标、旧品牌残留、对比度计算、图标按钮 aria-label、输入框标签）。
结论：基线 typecheck/test 本来就绿，但界面层问题不少，其中 5 个是真功能缺陷（见下 ★）。全部已修，未推 GitHub、未打 tag、未动 `android/` 与版本号。

## ★ 真缺陷（功能性）

1. **设置反馈只在「通用」页渲染**：安全/备份/代理池/性能页的所有成功/失败提示用户根本看不到。→ 反馈条移到设置中心头部，全分区可见。
2. **「外观」页改默认网址没保存按钮**：改了切走就丢，还以为保存了。→ 加显式保存按钮（未改动时禁用）。
3. **完整环境备份/恢复在 macOS 必挂**：写死 `powershell.exe`。→ Windows PowerShell / macOS `ditto` / Linux `zip`·`unzip` 分平台实现。
4. **侧边栏折叠时图标轨导航是死按钮**：点消息/通讯录/发现/我只改内部状态，界面毫无反应。→ 点击同时展开侧边栏（App 新增 `onExpandSidebar`）。
5. **弹窗打开时全局快捷键穿透**：设置/工具箱开着按 Ctrl+1/Ctrl+T 照样切号开标签。→ 弹窗期间只放行命令面板开关与锁定。
6. 群聊编排「保存结论到笔记本」会把失败/超时占位文本当结论存进去。→ 只存 `done` 回复，无成功回复时按钮禁用。
7. 笔记标签输入框受控 `join+parse` 每键重排，逗号/空格打不进去、光标跳。→ 草稿态，失焦才解析保存。
8. 设置草稿（快捷键/代理/默认网址/PIN）只在首次挂载初始化，改完关掉再开还是旧值。→ 每次打开重同步。
9. 提示词变量值跨模板共享，同名变量串值。→ 按模板隔离。
10. 备忘录 Markdown 预览看的是旧内容（textarea 非受控）。→ 实时草稿预览 + 字数。

## 全局

- **所有弹窗**（设置/工具箱/添加朋友/群聊/技能/笔记/总览/任务/命令面板/新手引导）：此前无 Esc 关闭、无焦点陷阱、无 `role=dialog`、焦点不还原。→ 新增 `src/lib/useModalA11y.ts` 统一处理（Esc 关、Tab 陷阱、打开聚焦、关闭还原），逐个弹窗接入；群聊运行中 Esc 不关（防误关丢结果），新手引导 Esc=跳过。
- **键盘焦点不可见**：全局 CSS 把 input/textarea/select 的 focus outline 关了，而大量输入框没有替代 ring。→ `:focus-visible` 统一双环。
- **对比度不达 AA**（实测计算）：浅色 accent 小字 4.10:1、accent-soft 上 3.51:1、tertiary 在 well 上 3.67:1、平台徽标彩色字最低 2.15:1（腾讯元宝）、珊瑚徽标 3.98:1、深色 tertiary 在 well 上 4.05:1、白字压 accent 4.10:1。→ accent `#1677ff→#0f66e0`、accent-soft 提亮、tertiary 浅 `#666`/深 `#949494`、珊瑚加深、平台徽标改中性字+彩色圆点、主按钮统一 `primary` 底白字（5.25:1）。tokens.ts 同步镜像。
- **旧品牌残留**：锁屏「MuseDesk 已锁定」、托盘「显示/退出 MuseDesk」、弹出窗口标题、环境恢复对话框、代理/更新 UA。→ 全部 AI Pro（`userData` 目录名与配置文件名是数据兼容，故意保留）。
- **单字图标死数据**：平台注册表 `glyph`（M/H/豆/✦/∞…）无人使用。→ 删除字段与数据。
- **平台图标撞车**：Sparkles/Brain/MessageSquare 各被 3 个平台共用，通讯录索引轨和添加朋友网格分不清。→ 21 个平台各一个不同 lucide 图标（Feather/Star/Fish/Bean/Shell/Gem/Flame 等）。
- lucide 导入：Sidebar/CommandPalette 各有两段 import，命令面板还有手写 SVG `UsersIcon` 与 lucide 重复。→ 合并，手写 SVG 删除。自动扫描确认无未用/无效导入。
- 复选框被全局 CSS 强制 18px，覆盖各处 `w-3.5` 等尺寸。→ 取消强制尺寸；禁用按钮统一 `cursor:not-allowed`。
- 显示名不一致：多处只显示 `name` 不显示备注名（SplitBar/TheaterBar/Tasks/Extensions/DownloadBar/Stage/托盘/右键删除确认/弹出窗口）。→ 统一 `note || name`。
- App：启动白屏无指示→加 spinner；命令面板导出/截图/总结失败静默→系统通知反馈；托盘/面板「检查更新」打开设置却停在旧分区→直达更新分区。

## 逐屏清单

### Sidebar 消息
- [x] 账号行 `role=button` 嵌套真按钮（无效嵌套交互）→ 头像+文字改为真按钮，悬停操作按钮为兄弟节点。
- [x] 悬停才出现的分屏/更多按钮键盘够不着（`display:none`）→ `group-focus-within:flex` + aria-label。
- [x] 平台徽标对比度（见全局）；搜索清除按钮用旋转 Plus 冒充 ×→换 X 图标；搜索框 Esc 清空；平台筛选提示条在通讯录设的筛选切到消息才看得见→两页都显示。
- [x] 空状态、置顶底色、未读点、冷却倒计时、拖拽排序、右键菜单：检查无死入口。

### Sidebar 通讯录
- [x] 索引轨「星标朋友」无置顶时也显示、点了没反应→无置顶不显示；按钮 20px→24px + aria-label。
- [x] 「群聊·双账号剧场」不足 2 账号时点击无反应→禁用 +「需 2 个账号」；分组头补 `aria-expanded`；入口行补 focus 环与禁用态。

### Sidebar 发现
- [x] 「双账号分屏剧场」同上死按钮→禁用态；群聊编排与账号工具同用 Users 图标→群聊改 MessagesSquare。
- [x] 技能/任务/笔记/总览/智能切换/工具箱 6 入口逐个核对 handler 均有效；发现页隐藏开关（设置-外观）有效。

### Sidebar 我
- [x] 资料头整块像按钮其实点不动（假 chevron）→ 整块改为真按钮直达通用设置；状态胶囊带 Plus 图标像可点→改状态圆点+文案。
- [x] 「性能与存储」用 MoonStar 图标语义错→Gauge；更新红点在「我」和设置齿轮重复→只留设置齿轮。

### 图标轨/折叠态
- [x] 折叠导航死按钮（★4）；折叠账号头像补 aria-label/`aria-current`；添加朋友补 aria-label；主题/设置按钮状态与红点正常。

### TitleBar
- [x] 全部图标按钮只有 title 无 aria-label（后退/前进/刷新/新建/查找/分屏/更多/缩放/侧栏）→ 补齐；查找/分屏补 `aria-pressed`，侧栏补 `aria-expanded`。
- [x] 中央账号胶囊是 div onClick，键盘够不着且嵌套 Ctrl+K 按钮→身份区改真按钮，无账号时禁用。
- [x] 快捷键文案写死 Ctrl，macOS 全错→按平台显示 ⌘/Ctrl+（含溢出菜单、迷你小窗）。
- [x] 溢出菜单 Esc 不关→补；下载列表禁用时不说明→文案「下载列表（暂无下载）」；迷你小窗无账号时空白→占位文案，账号钮补 `aria-current`。

### TabStrip / SplitBar / TheaterBar
- [x] 标签是 div onClick 无键盘→`role=tab`+tabIndex+Enter/空格+`aria-selected`，容器 `tablist`。
- [x] SplitBar：头像圆角与全站 6px 方圆不一致→统一；`py-0.2` 非标准类→`py-px`；窗格钮补 `aria-pressed`/label；剧场禁用原因已有 title，保留。
- [x] TheaterBar：模式钮补 `aria-pressed`；关闭钮/话题框/轮数选择补 label；状态行加 `aria-live`+title（截断可看全）；账号名用备注名。

### SettingsModal（8 分区）
- [x] ★1 反馈不可见、★2 默认网址无保存、★8 草稿不重同步。
- [x] 主题三段钮无图标无 `aria-pressed`（字号段却有）→补 Sun/Moon/SunMoon + pressed；分区标题 13px 比行文字还小→15px；分类顺序与「我」页对齐。
- [x] Mica 开关在 macOS 照常可拨但永不生效→非 Windows 禁用并说明。
- [x] PIN 可设 1 位、清除无确认→新 PIN 至少 4 位，清除需确认；导入配置覆盖无确认→加确认；恢复环境成功无反馈→补；存储统计失败永远「正在统计…」→失败态文案；休眠按钮无反馈无忙碌态→补。
- [x] 多个输入/下拉无标签（快捷键/代理/PIN/备份密码/休眠/保活/自动锁定）→补 aria-label；关于页 `window.open` 在 Electron 里行为含糊→走 `openExternal`。

### ToolboxModal（6 页签 + 引导）
- [x] 收藏夹页签图标 Star 与发现页 Heart 不一致→统一 Heart；反馈胶囊截断看不全→title；错误与成功同色→文字改 ink。
- [x] 无账号时分享区全是死按钮（复制空分享码/空深链/保存空白二维码）→禁用 + 提示。
- [x] 全局搜索点笔记/提示词/收藏只复制标题，像没做完→复制全文/正文/链接，提示文案说清。
- [x] 删除无确认（模板/收藏/提醒/使用统计重置/自动备份恢复）→加确认；批量操作 0 选中也可点→禁用；全选后删除确认态不重置→重置。
- [x] 提醒可设过去时间→拦截；效率页无账号时静默 return→提示；按时段深浅色关闭时小时输入仍可改→禁用；存储分析未加载与无数据分不清→区分。
- [x] 置顶图标钮无 label/pressed；十余处开关型按钮无 `aria-pressed`→补齐；硬编码 `#1677FF` 散落十余处→`var(--wf-accent)`；收藏导出 Markdown 里的 📌 emoji→「（置顶）」。
- [x] 新手引导无 Esc→Esc=跳过（hook）；更新日志 1.8.2 条目只有安卓内容→补桌面审计一行（未动版本号）。

### CommandPalette
- [x] 重复入口：「账号定时提醒」与账号工具同页签、「网络诊断」与系统工具同页签→删重复，关键词并入保留项标题保证可搜。
- [x] 账号项只有色点无头像、副标题不带平台→头像/默认头像 + 平台·网址；徽标 Ctrl 写死→平台感知；「AI Pro窗口/设置/新版本」缺空格→修；输入框补 combobox 语义与 `aria-activedescendant`，选项 `tabIndex=-1` 防 Tab 串台。

### AccountModal
- [x] 平台搜索无结果时一片空白→空状态文案；非 Muse 平台登录拦截提示只对 Hark 显示→所有非 Muse 显示。
- [x] 头像上传失败静默吞掉、保存失败无提示（未捕获 rejection）→表单错误区；色板钮只有 title→aria-label+pressed；各输入补 label。
- [x] 「备注/邮箱」标签与占位符对不上、且没说备注会覆盖显示名→改文案；Cookie 导入成功提示用红色→中性色。
- [x] 自定义站点预填 `example.com` 占位冒充真地址（URL 预设里还有一个重复的「自定义」）→选自定义清空网址并校验必填，删重复预设。

### Broadcast / Extensions / Notes / Overview / Tasks
- [x] BroadcastModal 整文件零缩进→重排；加全选/清空；开始按钮禁用原因 title；停止有反馈；状态色区分完成/失败；问题框 label 关联。
- [x] Extensions：①② 圈号读屏差→「第 1 步/第 2 步」；Skill 内容为空也能保存同步空规则→校验；删除无确认→加；错误状态与成功同为 accent 色→错误红色；表单/筛选/类型钮补 label 与 pressed；标题斜体 em 去掉。
- [x] Notes：★7 标签输入；删除无确认→加；切换笔记反馈不清除→清；补「自动保存」提示；列表补 `aria-current`。
- [x] Overview：状态缺「未登录」→补；警告色硬编码且对比度 4.09→`--wf-warning`；卡片补 aria-current/label；窄窗三列挤压→两列起步；未读提示补上。
- [x] Tasks：标题斜体 em 去掉；账号名用备注名；`py-0.2`→`py-px`。

### FindBar / DownloadBar / LockScreen / Stage
- [x] FindBar：上一个/下一个空查询也可点（死按钮）→禁用；图标钮补 label；历史模式下输入框卸载、Esc 无效→容器级 Esc；匹配计数 `role=status`。
- [x] DownloadBar：只能打开文件夹不能打开文件→加打开文件按钮；只显示 5 个却报总数→文案说明；「清空已完成」实际连已中断一起清→文案改准；进行中无进度条→加 progressbar；关闭钮补 label。
- [x] LockScreen：旧品牌（见全局）；PIN 框补 label/autocomplete；错误加 `role=alert`；锁图标/按钮白字压 accent 对比度→primary。
- [x] StagePlaceholder：分屏拖拽条纯鼠标→`role=slider`+方向键调比例；账号名用备注名。ErrorBoundary 检查无问题。

### Electron 菜单/托盘/mac
- [x] 托盘：旧品牌、账号名不用备注、无添加朋友/设置入口、1 个账号时「休眠后台」可点无意义→全部修，入口走既有 `context:action` 通道。
- [x] 账号右键：无备注时「复制备注/账号信息」直接禁用→改为复制名称+网址；休眠时同步形象禁用不解释→文案「先唤醒账号」；删除确认没说清登录态→补。
- [x] 网页右键：选中文本只有复制→加翻译选中文本。
- [x] macOS 应用菜单只有关于/隐藏/退出+编辑+窗口，无设置/添加朋友/检查更新→补全并中文化 role 标签；Mica 回退底色还是旧暖纸色 `#F5EFE1/#150E07` 与现画布不一致→对齐 `#EDEDED/#111111`。

## 保留未改（有意）

- 群聊编排/工具箱等在发现页、＋菜单、命令面板多入口：跨屏入口而非同屏重复，保留。
- 设置三档字号与工具箱精细字号滑杆控制同一设置：粗/细两种粒度，保留。
- `userData` 目录名、配置文件名、UA 清理正则里的 MuseDesk：数据兼容，保留。
- 平台品牌色作图标底色时白图标对比度约 3.1:1：大图标图形元素，3:1 达标，保留品牌色。

## 验证

- `npm run typecheck` ✅（renderer + electron 两套 tsconfig）
- `npm test` ✅ 46/46
- `npm run build` ✅（renderer + electron；chunk >500kB 警告为既有问题，本次未处理）

## 无法验证（需真机/真窗口）

- 本环境无 GUI：所有视觉对齐、hover/pressed 手感、焦点陷阱实际 Tab 顺序、弹窗 Esc 与原生 WebContentsView 的焦点关系，均只做了代码级核对，未实机点验。
- macOS：`ditto` 环境备份/恢复、应用菜单、交通灯与标题栏间距、托盘点击行为，未在真 Mac 验证（ditto 无 `--keepParent` 时归档根目录为内容本身，属文档行为，但请真机确认一次恢复）。
- Windows：Mica 实际材质、托盘、NSIS 包内图标，未验证。
- 深色模式逐屏观感、动态强调色（头像取色）下的对比度，未逐组合实测；token 层已按 AA 计算。
- 群聊编排/剧场/技能同步对各平台网页 DOM 的实际抓取成功率，不在本次界面审计可验证范围。
