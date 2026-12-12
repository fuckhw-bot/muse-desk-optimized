# MuseDesk Changelog

## 1.9.4（安卓闪屏修复 + 隐藏 Muse 底部导航栏）

- 安卓闪屏根因与修复：打开账号时对 WebView 容器做 alpha/位移动画（硬件加速表面闪黑）、每次打开重复套用 force-dark 主题与注入脚本（整页重绘）、对隐藏视图 clearCache、重复 requestApplyInsets 导致 WebView 尺寸变化、wake 时 invalidate 强制重绘。全部去掉：直接显示、主题/脚本只在创建与页面加载时应用、insets 只应用一次。
- Muse 页面底部自带导航图标栏在应用内隐藏（仅 muse.ai、精确匹配贴底全宽图标栏、绝不误伤输入框），SPA 重渲染时自动再隐藏。

## 1.9.3（安卓底栏/抖动 + 额度对齐叠号 + 桌面输入焦点）

- 安卓：导航栏 inset 多通道取最大值（systemBars/tappableElement/systemOverlays/ignoringVisibility）+ OEM 手势条不报 inset 时 24dp 兜底，聊天底栏与 tab 栏不再被黑条/手势丸遮挡；IME 动画 deferring（终态 insets 延后到动画结束、动画帧不覆写 nav 值），点输入框不再先跳后弹；wakeWebView 瘦身（删合成 resize/focus/visibilitychange、body transform、二次唤醒、requestFocus）；聊天中 refreshAll 不再重建隐藏列表；padding 未变短路跳过 relayout。
- 额度（桌面+安卓）：认真对照叠号源码（protocol_muse.rs/protocol_hark.rs）——已知 fetchSubscriptionAction id 优先、发现为兜底且用叠号的 220 字符前窗提取；Muse 先 POST /api/auth/check 验登录；全请求带 Origin/Referer/sec-* 头；Cookie 跨 muse.ai/www/meta.com/meta.ai（Hark 跨 app.hark.com/hark.com）合并；解析补 UNLIMITED/DEPLETED/LOW/usageRowValueLabel/topupBalance+topupTotal，无百分比也不再显示未知。
- 桌面：弹窗打开时把键盘焦点从隐藏的账号 WebContentsView 交还界面渲染进程（设置备份密码等输入框无法打字根因）；wakeVisible 在弹窗期间不再抢焦点；群聊剧场纳入 overlay 判定；Ctrl/Cmd 快捷键在输入框编辑时不拦截；所有输入框 user-select:text + no-drag；备份密码框加标签并统一 wf-field。

## 1.9.2（叠号导入修复 + 安卓启动崩溃防护）

- 修复叠号导入报「配置文件中缺少 accounts 数组」：根因是 .maam 文件被「导入配置 JSON」（通用覆盖导入）处理而非叠号增量合并。现在通用导入（桌面「导入配置 JSON」/加密导入、安卓「导入加密备份」）自动识别叠号 .maam 信封与明文载荷并路由到增量合并（密码框即叠号同步口令），确认文案按合并而非覆盖；选错按钮不再报错。
- 导入形状容错（桌面+安卓一致）：嵌套包装 {data|payload|bundle|content|result|value:{...}}、字符串化 JSON、根数组=账号列表、snake_case 键（account_cookies/group_chats/proxy_pools/custom_providers/prompt_templates/provider_id 等）、accounts 对象表、嵌套信封、base64url、信封替代字段名（salt/iv/data）。AI Pro 自有配置与加密备份（format 标记）不会被误认。错误文案引导用「从叠号导入」并填同步口令。
- 安卓启动崩溃防护：未捕获异常写入 files/crash.log；启动未完成标记（同步提交）+ 上次崩溃标记使下次启动进入安全模式（跳过会话恢复/保活/自动同步/深链/引导，展示并可复制崩溃日志），打破闪退循环；onCreate 失败有安全模式兜底界面（清除启动状态重试，不删账号数据）；非必要启动步骤逐个隔离；启动路径 prefs 类型安全读取（旧版/同步写坏类型不再 ClassCastException 闪退）；WebView 能力探测与恢复创建加防护；保活服务 onStartCommand 先无条件进入前台再处理停止/关闭，避免 ForegroundServiceDidNotStartInTimeException 强杀；BootReceiver 加防护。

## 1.9.1（额度原生直连 + Hark Cookie 导入引导）

- 额度改原生协议直连优先：主进程用账号隔离分区的 Cookie 直连平台用量接口——Muse（首页取前 12 个 /_next/static/*.js、提取 fetchSubscriptionAction 的 createServerReference id、POST next-action 解析 RSC subscription.usage）、Hark（app.hark.com/api/auth/get-session + /api/billing/summary 每日/额度池）、ChatGPT（/api/auth/session + backend-api 候选）；页面探针降为兜底。诊断显示来源（原生接口/页面探针）与已试接口路径，账号未打开也可手动重新检测。安卓同理（CookieManager + HttpURLConnection，Muse/Hark）。
- Hark 登录：Google 被拦截时首选「从真实浏览器导入 Cookie」引导入口（Chrome 登录 app.hark.com → 导出扩展/开发者工具复制 → 粘贴，自动定位到 Cookie 输入框），邮箱密码登录保留；添加/编辑 Hark 账号时同样说明。
- 借鉴 ldjx7/multi-agent-account-manager（叠号，Apache-2.0）的公开行为（真实浏览器捕获 Cookie + 协议直连、不用 WebView 做 Google 登录），clean-room 原创实现，NOTICE 已署名。

## 1.9.0（Google 登录拦截处理 + 额度诊断）

- Google 登录被拦截（“此浏览器或应用可能不安全”）时明确提示并给出三条出路：邮箱密码登录、系统浏览器登录后 Cookie 导入、Cookie 导入；Hark 默认走邮箱登录页。
- 额度探针增强（Muse/ChatGPT/Claude/Grok 平台端点、重试）+ 设置内额度诊断，副标题显示未知确切原因。

## 1.8.9（全量 QA：稳定、同步、更新）

- 未读角标对标微信（#FA5151、16px、99+、免打扰灰点）；深色模式内嵌网页区全黑无白闪；编辑朋友备注名/独立代理对齐；安卓底栏 insets 修复，不再被系统导航栏遮挡。
- Hark Cloudflare 验证兼容（干净 Chrome UA、client hints 对齐、popup 修复）；Windows 通行密钥自动弹窗抑制，密码登录顺畅。
- 三端同步简化：NAS 地址+令牌+同步密码，保存即测试并同步，自动同步默认开，状态大白话；登录状态自动同步硬化（触发/重试/冲突合并/ETag）。
- 叠号 .maam 加密备份与明文导出导入（账号/代理/群聊/Cookie/模板/笔记）。
- 性能防冻结：启动扫描异步化、配置合并写、探针节流、视图上限、弹窗懒加载、安卓列表增量刷新。
- 应用内更新可靠性：Release 四端资产齐全才发布（草稿+gate），mac ad-hoc 签名 DR 固定；Mac 从 ≤1.8.8 升级需手动下载 dmg 装一次，之后可自动更新。安卓新增相机/麦克风运行时权限（网页语音/视频时申请）。

## 1.8.8（UI 细节全面打磨）

- 三端对话框/页面细节统一：间距对齐、字阶（标题 17/分区 15/标签 13/辅助 12）、输入框 40px 圆角 10-12、按钮 40px 胶囊、分割线与页边距统一；微信中性灰阶+蓝色强调，对比度 AA。
- 编辑朋友表单重排：标签与说明分层不再挤压换行、备注/代理两列对齐、色板加大、Cookie 说明上移、置顶/同步登录改开关样式、底栏粘性。
- 安卓：对话框新主题（12dp 圆角、按钮主次分明、不全大写）、未读角标红加深达 AA、消息/通讯录/发现/我/聊天页边距与对齐统一、输入框焦点描边。
- 额度做实：Muse 额度不在聊天页而在设置→通用→用量（周限额 % + 重置时间 + 附加 tokens），探针在已登录页内发现并调用 fetchSubscriptionAction、扫描存储与用量接口，副标题显示「剩余 X%（已用 Y%）· M月D日 周X HH:MM 重置」并缓存时间戳；其他平台同探针。无信号才显示额度未知，绝不编造。
- NAS 服务根路径免令牌友好状态/设置页（此前打开 18787 只见 JSON unauthorized）；API 仍令牌鉴权，首次运行可生成并设置令牌。
- macOS 自动更新签名修复：ad-hoc 签名（identity "-"）+ CI codesign 校验，ShipIt 不再报「代码对象根本未签名」；旧未签名版签名错误时给出手动下载 dmg 的明确引导。菜单栏/托盘图标改标准尺寸（mac 22pt @2x / Win 16px @2x，此前 64px 过大）。
- 安卓更新 SHA-256 校验修复：根因是旧版先从 Release 说明里取第一个 64 位十六进制（签名证书指纹等）与 APK 比对，必失败。改为校验和资产优先、说明只认含 APK 文件名的行、下载失败自动重试一次、CI 增加 sha256sum -c。旧版（≤1.8.7）更新器本身有此 bug，需从 GitHub 手动下载 1.8.8 APK 覆盖安装一次。

## 1.8.7（核心精简 + NAS 三端同步）

- 精简：删除智能切换、提示音、总结/解释填入、右键翻译；通知只保留真实新回复（无通知中心、身份同步静默）；发现页/设置分类合并入口。聊天底部无提示条（核查无此组件）。
- 新回复：页面 DOM 观察 + 标题变化检测后台新回复，未读数字徽标，窗口未聚焦/后台账号弹系统通知，点击打开账号，打开即清。
- 切换即时渲染：已有视图先显示再唤醒（取消后台节流、派发 resize/visibility/focus），窗口聚焦/恢复同样唤醒。
- 极简缓存默认开：磁盘缓存上限、切换/休眠/退出清 HTTP+代码缓存（保留登录），设置可关并注明代价。
- NAS 三端同步：WebDAV（预设 yuanyiwei.top:5005，5006 HTTPS，路径可配，附 fnOS 开启指引）与 AI Pro NAS 服务（预设 http://yuanyiwei.top:18787，/health + /sync，可选 Bearer）二选一；文件 ai-pro-sync.enc.json，信封与安卓一致（mh-encrypted-backup / PBKDF2-SHA256 120k / AES-256-GCM），明文含账号配置（无 Cookie）、提示词、笔记本、安全设置；按 id 合并，冲突先确认，自动同步可选；密码/令牌只存 safeStorage；旧 ai-pro-config.encrypted.json 可回退读取。
- 「我」与设置头改为全账号总览（总数/平台/已登录/隔离空间）；账号列表头蓝色「+」直达添加账号。
- 身份只在首次登录后自动获取一次，手动刷新保留自定义覆盖；副标题额度/重置只取页面明确信号，无信号显示「额度未知」。
- Gemini：裸域名直达 /app、会话级干净 Chrome UA 与语言、.google.com Cookie 域名、登录弹窗同分区。
- 群聊编排：后台账号唤醒后发送、输入框迟到重试一次。

## 1.8.6（CI APK 修复 + 缓存治理）

- 修复安卓 CI 图标检查路径错误（working-directory 已是 android，步骤多写一层 android/），v1.8.4/v1.8.5 的 APK 因此没附到 Release；检查脚本重写并加 APK 资产存在性校验。
- 缓存治理：安卓启动自动删更新包与过期拍摄/截图临时文件，网页缓存超 300MB 自动清理（不清登录态），存储分析分项显示；桌面缓存超 500MB 启动自动清理。缓存大是因为每账号独立 WebView/Electron 分区，各 AI 站点 JS/HTTP 缓存逐账号重复叠加。

## 1.8.5（桌面收藏夹删除）

- 桌面收藏夹全删（工具箱页签、发现页入口、命令面板、存储与代码），与安卓一致；工具箱收敛为四页签：提示词库、对话导出、账号工具、系统工具。旧收藏数据启动时自动清除。

## 1.8.4（功能精简）

- 移除花哨/重复/半成品功能：头像框、提示音主题（保留设置里的提示音开关）、阅读模式、剪贴板历史（明文落盘且与系统剪贴板重复，旧记录启动时清除）、分享卡片图、分享码/二维码/aipro:// 深链、使用统计、账号定时提醒（与日程任务重复）、最近文件、半成品中英双语外壳、按时段深浅色（与跟随系统重复）、翻译选中（改由 AI 本身完成）、账号健康评分看板与账号总览（与侧栏状态重复）、工具箱内全局搜索（与命令面板重复）、工具箱内更新日志与快捷键搜索、效率工具页签（缩放/字号等与设置及快捷键重复）。
- 工具箱收敛为五页签：提示词库、收藏夹、对话导出（含总结/解释填入）、账号工具（标签/分组/备忘录/批量操作/登录检查）、系统工具（网络诊断只探测自己账号的主机、存储分析、开机自启、自动备份、反馈诊断、快捷键列表）。
- 旧配置键自动忽略，账号与登录态不受影响。

## v1.8.0

- 发现页新增工具箱（41 项新功能，详见仓库 docs/features-desktop-1.8.md）：提示词库/快捷短语/剪贴板历史、收藏夹与置顶、对话导出 MD/TXT、聊天截图、分享卡片、分享码与二维码、aipro:// 深链
- 账号工具：标签/分组/Markdown 备忘录、全局搜索、批量操作、健康看板、使用统计、定时提醒
- 效率与系统：阅读模式、逐账号缩放、翻译/总结/解释、查找历史、命令面板扩展、网络诊断、存储分析与逐账号清缓存、开机自启、自动备份、最近文件、更新日志、反馈诊断、新手引导、中英双语外壳、按时段深浅色、精细字号、提示音主题、头像框、快捷键列表

## v1.7.3

- 头像/名称同步改为登录后获取：逐平台登录态判定（URL+DOM 信号），未登录显示「未登录」且不覆盖缓存、不记失败；登录跳转后自动触发。
- 全面对标微信复查：39 项偏差修复（⊕三角指针、搜索行、Tab 描边/填充、字重、通讯录微信式行、「我」去顶栏、ActionSheet 长按菜单、桌面三栏收敛等），蓝色系为唯一有意偏离。

## v1.7.2
- UI 设计评审修复（依据 impeccable/MD3/HIG/make-interfaces-feel-better 等技能，详见 docs/UI-CRITIQUE-1.7.2.md）：三级文字/主按钮/角标对比度达 WCAG AA（主按钮改 #0F66E0，#1677FF 保留品牌 accent；深色 accent #4D9FFF）
- 安卓：全站按压态 state layer、顶栏图标恢复 24dp 字形 + 48dp 触控、搜索框 48dp、Tab/徽标字号下限、sheet 动效 ≤200ms、分割线/角标对齐、token 文件与代码同步
- 桌面：字阶整数化（清半档字号）、transition-all 清零、小图标按钮命中区抬到 32px（触屏 40px）、弹窗圆角统一 16px + 进入动效、滚动条/描边/tabular 数字细节、tokens.ts 与 CSS 对齐、预览图重绘

## v1.7.1
- 界面校准：深色主色去微信绿改蓝 #1677FF；浅/深中性色面（画布 #ededed / #111111、页与列表 #191919），蓝色只作强调；去编辑衬线字体；浮动圆角卡改微信桌面扁平三栏（轨 64px、列表 288px、行高 70px、头像 48px、分割线内缩 76px、搜索框 h-9），移除平台筛选胶囊条（改走通讯录「标签」），单字图标清零改 lucide，MH 多开残留与 Muse/Hark 副标题改 AI Pro / 20+ AI
- 设置补齐（叠号功能微信式收纳、无重复入口）：存储占用+清理缓存（保留登录态）、界面字号三档、新消息提示音、发现页入口管理（隐藏剧场/技能）、WebDAV 加密同步（同步密码不保存，云端只有密文）、代理池（多行粘贴/Clash 订阅拉取解析、全部测速、轮流分配；vmess 等不支持协议计数跳过）
- 智能切换（按钮+Ctrl+Shift+S 切同平台最久未用账号）、Ctrl/Cmd+↑/↓ 循环账号、账号总览（发现页）
- Cookie 导入支持请求头 / Netscape cookies.txt / JSON 数组，按平台域名过滤（含 Muse 的 .meta.com），跳过条数有反馈
- 全局笔记本（发现页）：增删改、标签、置顶、导出 .md、填入当前账号输入框
- 群聊编排（发现页，网页自动化版）：多账号并行/接力发送、轮询回收回复、结论存笔记本；Muse 选择器精确、其他平台尽力而为，界面已明示
- 登录健康检查（我的页）：检查全部在线视图，停在登录页的账号标「待登录」
- 稳定性：React 错误边界、主窗口渲染进程崩溃自动恢复（限次）、配置损坏判定+隔离恢复、防御性空值处理、核心纯逻辑单元测试（含 300 账号/2000 代理行/1000 Cookie 压力用例）

## v1.7.0
- 改名 **AI Pro**（原 MH 多开）：界面/产物名/图标 A 字全面更新；包名、appId、数据目录、签名不变，可直接覆盖升级
- 平台扩展至 20+ 主流 AI：国际 Muse/Hark/ChatGPT/Claude/Gemini/Grok/Perplexity/Copilot/Poe/Meta AI + 国内 DeepSeek/豆包/Kimi/通义千问/文心一言/智谱清言/腾讯元宝/讯飞星火/海螺/跃问，可搜索分组选择器
- 新增 macOS 版（universal dmg+zip，交通灯/菜单/Cmd 快捷键适配，未签名）
- 100+ 项优化清单 docs/OPTIMIZATIONS-100.md（116 完成/8 延期有因）
- 聊天上传、头像同步诊断、设置中心、全面去重（1.6.4 工作并入本版）

## v1.6.4
- 聊天「＋」面板改为微信式上传：相册/拍摄/文件（线性图标），打通 WebView 文件选择（多选、图片选择器、相机拍摄），页面附件按钮兜底
- 头像自动同步重做：API JSON 钩子 + DOM 多策略 + 长重试，长按「同步形象」手动重试，账号详情显示同步结果/失败原因
- 全面去重 IA：每功能只有一个主归属；「我」改为设置中心（账号与安全/通用/外观/通知/存储/更新/关于），桌面设置中心左侧分类导航
- 单字图标磁贴清零，统一线性图标；主题/字体/保活/存储/加密备份均为真功能
- 新增纯逻辑单元测试（版本比较、时间格式、加密备份往返）与 docs/QA-1.6.4.md 清单

## v1.6.3
- 修复安卓在线升级签名冲突：本地手动构建与 GitHub Actions 此前使用不同 debug 签名，覆盖安装被系统拒绝。1.6.3 起统一使用同一把发布签名密钥（本地 `.signing/` 不入仓，CI 经 Actions secrets 注入；tag 构建缺签名直接失败）
- 一次性迁移：装过旧 debug 签名包的用户需先卸载再安装 1.6.3，之后在线更新同签名直接覆盖升级

## v1.6.2
- 全面深入采用微信模式（蓝色系身份：主蓝 #1677FF、深海军蓝品牌面；布局交互学微信，颜色图标自己的）：消息/通讯录/发现/我四 Tab、⊕ 深灰下拉菜单、通讯录入口行（新的朋友/群聊/标签）+平台索引轨、发现宫格、我页资料头+状态 pill、聊天 ⊕ 宫格、微信式时间格式与红点分级、深色蓝调校准、动效克制
- 头像自动同步：登录后自动获取每个 Muse/Hark 账号自己的头像与名字（桌面 profileSync 刷新节流+同步中状态；安卓新增 DOM 提取+本地缓存），好友列表/聊天顶栏显示各自形象；清除登录/删除账号时清缓存
- 图标再简化：单符号白气泡+负空间 M，蓝白两色，16px 可辨
- 调研文档 docs/WECHAT-DEEP.md（含微信模式→MH 实现映射表）

## v1.6.1
- UI 按微信/QQ 模式重做：账号即好友——桌面三栏（图标轨+好友列表+内容区）、消息/联系人分组（Muse 好友/Hark 好友，可折叠带在线计数）、置顶星标、备注优先显示
- 安卓底部三 Tab（消息/联系人/我的）、好友会话列表、顶部搜索+「+」添加朋友、长按底部菜单、我的页分组设置
- 治拥挤：行高/头像/字号放大、工具栏减负（溢出菜单）、徽标只报异常、分割线内缩、设计令牌统一（间距/字号/圆角/平台色）

## v1.6.0
- 新增 Hark 多账号支持：账号可选 Muse / Hark / 自定义站点，独立分区隔离、平台徽标与筛选；形象同步、剧场、技能/MCP 同步对 Hark 自动跳过/禁用
- 新增 Cookie 导入登录（绕过 Google/Apple 内嵌登录拦截），只写账号隔离存储
- 更新改走 GitHub Releases（fuckhw-bot/muse-desk-optimized）：桌面安装版应用内自动更新，便携版打开 Release 页手动下载；安卓应用内检查更新、SHA-256 校验与系统安装
- 保活控制：后台保活上限可调、只保活当前账号
- 配置加密导出/导入（AES-256-GCM + scrypt），明文导出增加警告
- 修复安卓 CI Gradle 构建（补齐 AndroidX 配置等）
- 应用更名为「AI Pro」（安装包 AI-Pro-Setup/AI-Pro-Portable、安卓 AI-Pro-Android.apk；数据目录与包名不变，旧账号无缝保留）
- 全新叠卡图标（桌面/托盘/安卓自适应图标）

## v1.5.3
- 修复本地 / stdio 类型的 VM 内置 MCP（如 `chrome-devtools-mcp`、`codebase-memory-mcp`、`lightpanda` 等无远程 URL 的工具）无法单项或一键批量同步的问题

## v1.5.2
- 「技能 & MCP 共享中心」新增「一键全量导入」按钮，可将筛选出的全部未安装 Skill 与 MCP 一次性合并发送给指定 Muse 账号，不再需要逐条点击同步

## v1.5.1
- 新增英文版仓库说明文档（`README.en.md`）及中/英文切换入口
- 新增 `CHANGELOG.md` 并在 GitHub Actions 发版时自动提取版本更新说明同步至 GitHub Releases
- 增强应用内检查更新弹窗（设置 → 软件更新）：检查后直观展示对应版本的更新内容卡片，并支持查看发布页链接
- English documentation (`README.en.md`), structured release notes in GitHub Releases, and detailed in-app changelog display after checking for updates

## v1.5.0
- 按 `muse.ai` 真实页面结构重写「双 Muse 互动剧场」，采用精准选择器与原生真点击，解决「开启旁聊」无反应与抓取回复失败问题
- 新增「技能 & MCP 共享中心」：盘点并收录各账号自定义 Skill（`SKILL.md`）与远程 MCP Connector，一键同步到其他 Muse 账号
- 开启应用内更新静默安装（从本版本升级至后续版本起不再弹出 NSIS 安装向导）

## v1.4.1
- 优化互动剧场窄屏提取与一键直传体验

## v1.4.0
- 新增「双 Muse 互动剧场」（支持原生旁聊、防记忆污染声明、单步转发与 2/3/5 轮自动接龙）
- 新增「桌面迷你伴侣小窗 (`Ctrl+M`)」置顶窄窗模式
- 新增「随 Muse 头像自动适配配色」与「多号预定任务聚合看板」
