# UI 设计评审与修复 · 1.7.2

> 日期：2026-12-12。范围：安卓（原生 Java 程序化 UI）+ 桌面（Electron/React/Tailwind）。
> 约束不变：微信模型（消息/通讯录/发现/我-设置中心）、蓝色系 `#1677FF`、不删功能、不回退去重。
> 本轮未 push、未打 tag。

## 参考技能（已读并应用）

| 技能 | 本轮取用 |
|---|---|
| impeccable | Operate 模式评审：可扫描性/一致性优先，refinement 保留既有身份 |
| make_interfaces_feel_better | 按压缩放、最小命中区、图标描边与字重匹配、tabular 数字、禁止 `transition: all`、弹窗不从 scale(0) 出现 |
| apple_design（HIG） | 44pt 触控下限、语义色阶、克制动效 |
| material_design_3_ui | 48dp 触控、state layer（pressed/focused）、type scale、AA 对比 |
| jakub_better_typography / better_layout | 更少字号档位、整数阶梯、共享边对齐、分组靠留白 |
| jakub_better_motion / emil_design_eng | ≤200ms、ease-out、只动 transform/opacity、高频操作少动效 |
| vercel_web_design_guidelines | focus-visible、语义控件、命中区 |
| hallmark / design_taste_frontend / unslop / interface_design / ui_ux_pro_max | 反模板化检查：本产品是 Operate 型工具，结论是保留微信秩序而非换皮；一屏一个主行动 |
| docs/WECHAT-DEEP.md + QA-1.6.4 | 微信数值基准：行高 72、头像 48/圆角 6、分割线内缩 76、角标压头像右上 |

## 评审发现（按严重度）

### HIGH
1. **三级文字对比度全面不达标**：安卓浅色 tertiary `#B2B2B2`/白 = 2.12:1、深色 `#4D4D4D`/`#191919` = 2.08:1（时间、chevron、提示、索引轨几乎不可读）；桌面浅色 `#999` = 2.85:1、深色 `#6E6E6E` = 3.45:1、rail-muted 3.44:1、bar-muted 1.75:1。WCAG AA 小字需 4.5:1。
2. **安卓顶栏图标被 padding 挤没**：`iconView(24dp)` + `setPadding(8dp)`，实际字形只剩约 8dp，触控区也只有 24dp。聊天页「＋」同样 42dp 盒 + padding。
3. **安卓全站无按压态**：好友行、入口行、设置 cell、Tab、菜单行点击零反馈（无 ripple/state layer），不符合 MD3/HIG 的即时反馈。
4. **主按钮白字对比不足**：白/`#1677FF` = 4.10:1；未读角标白/`#FA5151` = 3.30:1。

### MEDIUM
5. 触控目标 <48dp：安卓搜索清除键 36×38、搜索框高 36；桌面多处图标按钮 20–28px（DownloadBar 20px、FindBar/TheaterBar 24px、TabStrip 26px 等）。
6. 桌面字阶失控：18 种字号（含 9/10/10.5/11.5/12.5/13.5/15.5 半档），与 tokens 声明的 12/13/14/16/20 不符。
7. `transition-all` 共 7 处（AccountModal 输入框、SplitBar、TabStrip、Settings 进度条/分段控件）。
8. 动效超标：安卓底部 sheet 进入 240ms；Tab 淡入无插值器（线性）。
9. 弹窗无进入动效且圆角三套并存（rounded-lg / 22px）；桌面滚动条是旧暖灰 `rgba(154,148,136)` 残留，与中性灰阶冲突；focus-visible 强行 `border-radius:6px` 会把胶囊按钮描边变形。
10. Token 漂移：`colors.xml` 与 `initColors()` 实际值不一致（旧蓝灰调）；桌面 `tokens.ts` 仍是 Warm Folio 暖纸色板、radius 阶梯与 CSS 不符——后来者改错地方。
11. 安卓分割线 holder 固定白底，置顶行下方出现白缝；未读红点与头像角齐平（微信为跨角）；Tab 标签 10sp、平台徽标 10sp 低于可读下限。

### LOW
12. Lucide 默认描边 2 在 14–16px 下相对 medium 中文过重；时间/计数非 tabular，数字跳动；异常状态色 `#B96A1B` 在列表底 3.81:1；状态点离线色 `#B9B2A2` 暖灰残留；预览图仍是旧海军蓝 mock +「MH 多开」字样。

### 评审后保留（considered & rejected）
- 微信式浅灰时间字（30% 黑）：与 AA 冲突，取 AA，微信秩序不靠不可读实现。
- 通讯录平台索引轨逐项 48dp：21 个平台不可能，与 iOS 索引轨同理作例外，仅加宽命中区。
- 桌面标题栏 32px 按钮：桌面指针场景可接受，触屏设备由 `pointer: coarse` 媒体查询统一抬到 40px。

## 已修复

### 安卓
- 对比：浅色 secondary `#595959`（7.0:1）、tertiary `#767676`（4.54:1）；深色 ink `#EDEDED`、secondary `#A6A6A6`（7.22:1）、tertiary `#8A8A8A`（5.09:1）、hairline `#2E2E2E`。`colors.xml`/`dimens.xml` 与代码同步。
- 新增 `pressedBg()` state layer（pressed = 底色向 ink 混 8%，浅/深自动适配；focused = accent 描边），应用到好友行、入口行、分组头、设置 cell、Tab、＋菜单行、chip/空状态按钮、顶栏与聊天栏图标按钮、索引轨。
- 触控：顶栏搜索/＋ 改 48dp 盒 + 12dp padding（字形恢复 24dp）；聊天「＋」48dp；搜索框高 48dp/圆角 10、清除键 48×48；Tab 项高 56dp、标签 11sp；平台徽标 11sp。
- 细节：顶栏标题/好友名加粗（medium 层级）、全站 tabular 数字、头像圆角 5→6dp、状态点 12dp、未读红点跨角偏移 -3dp、分割线 holder 透明 + 列表白底（置顶行连续）、6 处 ScrollView 隐藏常驻滚动条、chevron 18sp/secondary。
- 动效：sheet 进入 240→200ms、退出 200→160ms；Tab 淡入 160ms + DecelerateInterpolator（ease-out）。

### 桌面
- 对比 token：浅 tertiary `#767676`、rail-muted `#5F5F5F`、bar-muted `#767676`、flag `#D93A3E`（白字 4.54:1）；深 secondary `#A6A6A6`、tertiary `#8A8A8A`、accent `#4D9FFF`（深底文字 6.46:1）；主按钮改 `--wf-primary #0F66E0`（白字 5.25:1），`#1677FF` 保留为 accent/品牌色。
- 字阶整数化：9→10、10/10.5→11、11.5→12、12.5→13、13.5→14、15.5→16（全仓 tsx）。
- `transition-all` 清零 → `transition-colors duration-150 ease-out`，进度条 `transition-[width]`；wf-press 缓动统一 ease-out 并补 color 过渡。
- 命中区：DownloadBar/FindBar/TheaterBar/SplitBar/Extensions/TabStrip/Sidebar 小图标按钮统一抬到 32px；`@media (pointer: coarse)` 按钮最小高 40px。
- 弹窗：8 个弹窗统一圆角 16px + `wf-modal-pop` 进入动效（180ms ease-out，scale 0.98→1，不从 0 出现）。
- 细节：滚动条改中性灰（深色单独适配）、focus-visible 不再改圆角、Lucide 描边 1.75、全局 tabular-nums、selection/caret 用 accent 色、异常文字 `#9A5B13`、离线状态点改 tertiary token；`tokens.ts` 色板/radius 与 CSS 对齐。
- 预览图 `dist/ui-preview-{android,desktop}.png` 按当前 token 重绘（旧图为海军蓝 + MH 多开残留）。

### 版本
1.7.2 全渠道：安卓 versionName 1.7.2 / versionCode 10702（build.gradle + Manifest + APP_VERSION + UpdateManager）、桌面 package.json/package-lock/App.tsx 初始版本、README、CHANGELOG、安卓更新日志弹窗。

## 验证
- 桌面：`npm run typecheck` ✅、`npm run build`（renderer+electron）✅、`npm test` 17/17 ✅。
- 安卓：`build-manual.sh` 统一发布签名构建 ✅；`apksigner verify` v2+v3 通过、1 signer ✅；`aapt2 dump badging` versionCode 10702 / versionName 1.7.2 ✅；PureLogicTest ALL PASS ✅。

## 延期 / 未验证
- 真机目视未验证：按压态深浅、48dp 搜索框手感、顶栏图标实际大小、深色模式各屏、Tab 淡入——需真机确认（沿用 QA-1.6.4 未验证项）。
- 通讯录索引轨逐项仍 <48dp（平台数决定，见上）；桌面标题栏按钮 32px（触屏靠媒体查询）。
- 平台徽标品牌色在浅色软底上个别对比约 3.5–4.5:1（徽标为辅助标识且有平台名文字，暂保留品牌色）。
- 桌面弹窗退出动效未做（React 条件卸载，需 AnimatePresence 式改造，收益低）。
