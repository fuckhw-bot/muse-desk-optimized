# QA 2.1.1

版本全渠道 2.1.1 / Android versionCode 20101。未 push/tag。

## 添加账号弹窗与平台图标（Android）
- 根因：图标靠联网抓 favicon，失败时灰色 CHIP ImageView 盖住字母占位 → 空白灰块；AlertDialog 系统标题/按钮面板 → 灰色方角顶底栏。
- 21 个平台图标打包进 `assets/platform-icons/`（18 个原站图标 + 千/文/自品牌字母贴），`platformIcon()` 优先读打包资源；无位图时只显示品牌字母贴，永不空白灰块。透明图标白底描边，深浅色均可读。
- 弹窗改自定义 Dialog：20dp 圆角容器、PAGE 底、自有标题/取消行、透明窗体，深浅色一致。
- `check-icons.sh` 新增守卫：每个平台必须有 ≥96px 非空白打包图标；手动构建脚本加 `-A assets`。

## 额度按叠号方案复刻
详见 `docs/diehao-quota-diff.md`（含实施状态与有意偏离）。要点：桌面代理桥接（移植 proxy_bridge.rs，Apache-2.0 署名于 NOTICE）、Android 每账号代理隧道且 fail-closed 不直连、Cookie 按叠号移动/桌面形态全量组装、action-id 发现含叠号原算法与转义 chunk、subscription 层字段全搬运、Hark meters 主形态补齐、触发（启动/15 分钟/打开/登录/导入/同步/手动）、失败保留旧值、15s 超时、线缆头收敛。

## 验证
- Android check-icons OK；手动构建统一签名 APK，内含 21 个打包图标，badging 2.1.1/20101。
- 桌面 typecheck + 全量测试通过；Android PureLogicTest ALL PASS；NAS 测试与 fpk verify。
- 真机未验证：弹窗实际渲染、真实账号额度出数、真实代理上游。需用户设备确认，不宣称已修复。
