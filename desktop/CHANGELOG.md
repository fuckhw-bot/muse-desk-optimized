# MuseDesk Changelog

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
- 应用更名为「MH 多开」（安装包 MH-Setup/MH-Portable、安卓 MH-Android.apk；数据目录与包名不变，旧账号无缝保留）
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
