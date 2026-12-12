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
