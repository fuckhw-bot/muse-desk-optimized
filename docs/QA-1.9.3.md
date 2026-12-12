# QA 1.9.3（安卓底栏/抖动 + 额度对齐叠号 + 桌面输入焦点）

## 用户反馈
- 安卓聊天页底部仍被裁（黑条+手势丸，+ 栏不可见）；点按画面抖动不流畅；额度不显示。
- 桌面设置备份密码输入框无法打字。
- 要求认真研究叠号额度实现端到端对照；安卓包可变大保稳定（本轮未需新增库，原生实现已够）。

## 根因与修复
### 安卓底栏被裁
几何数学本身正确，单点故障是 `navInsetBottom` 运行时为 0：
1. 只读 `systemBars`，部分 OEM 手势条走 tappableElement/systemOverlays 通道或不报 inset → 改多通道取最大值（systemBars/tappableElement/systemOverlays/ignoringVisibility navigationBars），全为 0 时 24dp 兜底；sheet 同步。
2. IME 动画帧 `systemBars.bottom=0` 覆写 nav 值且无收尾恢复 → deferring 模式，动画帧不碰 nav，onEnd 应用终态 + requestApplyInsets。
3. 全程无主动 requestApplyInsets → setContentView/showAccount/onResume 各请求一次。

### 点按抖动
1. IME 动画顺序：终态 insets 先到、onProgress 从起始态回卷，旧代码全量应用两次 → 底栏先跳键盘全高再弹回再跟随。deferring 修复。
2. wakeWebView 合成 resize/focus/visibilitychange ×2 + 永不移除的 body transform（为 fixed 后代建 containing block，页面底工具栏重锚）+ requestFocus → 瘦身为 resume+invalidate 一次。
3. 聊天中 refreshAll 重建隐藏列表抢帧 → inWebView 时跳过列表重建；padding 未变短路。

### 额度（对照叠号 protocol_muse.rs / protocol_hark.rs 源码）
差异逐项修复（桌面+安卓）：
- 已知 fetchSubscriptionAction id 优先（叠号 DEFAULT_MUSE_SUB_ACTION_ID），发现为兜底；提取用叠号 220 字符前窗 createServerReference 形状优先。
- Muse 先 POST /api/auth/check {} 验 {ok:true}。
- 全请求带 Origin/Referer/Accept/sec-ch-ua/sec-fetch-*（Hark 带 Origin/Referer/Accept）；旧版只有 UA+Cookie。
- Cookie 跨域名合并：muse.ai/www.muse.ai/meta.com/www.meta.com/meta.ai；app.hark.com/hark.com。
- Hark get-session 必须含 user/session 对象才算登录。
- 解析补 UNLIMITED/DEPLETED/LOW/usageRowValueLabel/topupBalance+topupTotal；无数字标签（无限额度/已用尽/额度偏低）不再被丢弃。
- 安卓页内探针兜底修复：旧 action-id 正则 `[^a-zA-Z0-9]{0,120}` 对 Next 标准绑定（名字与 id 间隔 createServerReference/callServer 字母）必然匹配失败；改叠号 220 前窗提取 + ±1200 窗口兜底 + 已知 id 兜底，chunk 24→48，POST body 改 `[{"includeAgreement":true}]` 并带 Accept: text/x-component。
- 安卓节流/重试：重试也重跑原生（旧版 attempt>0 只跑页内探针）；尝试只占 2 分钟冷却、成功才占满 15 分钟（旧版一次瞬时失败锁死 15 分钟）。

### 桌面备份密码无法输入
隐藏 WebContentsView 不交出键盘焦点：弹窗打开后点击有效、打字进隐藏页面。setOverlayVisible(true) 时显式 mainWindow.webContents.focus()；wakeVisible 弹窗期间不抢焦点；theaterOpen 纳入 overlay 判定；Ctrl/Cmd 快捷键在可编辑元素中不拦截；所有输入框 user-select:text + no-drag；备份密码框加 label + wf-field。

## 验证
- 桌面：npm test 127/127，typecheck 通过，npm run build 通过。
- 安卓：check-icons OK（39），PureLogicTest 256 项 ALL PASS，build-manual 签名 APK badging versionCode 10903 / versionName 1.9.3，统一发布密钥签名。
- NAS：unittest 25 OK，fpk 构建+校验 OK（version 1.9.3）。

## 真机未验证
- OEM 手势条 inset 实际通道（若全通道为 0 已有 24dp 兜底）；键盘动画跟随手感；额度真实账号返回；桌面弹窗输入焦点（Windows/macOS）。
- 用户手机若仍在 1.8.7，更新器本身有 bug，需手动装一次新 APK。
