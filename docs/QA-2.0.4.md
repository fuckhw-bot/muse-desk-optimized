# QA 2.0.4 — 闪退/不稳定深查

用户确认 2.0.3 闪退；视频：Muse 聊天打字中页面突然黑屏、键盘收起、重载（renderer 死亡）。

## 根因与修复（安卓）
- IME 逐帧 padding 每帧缩放 WebView 视口（GPU 表面重分配+SPA reflow 约60次/动画）→ renderer OOM 死亡。改为 40dp 步进量化，onEnd 精确落位。
- 隐藏保活 WebView 用 INVISIBLE 保留全屏 GPU 表面（多账号叠加）→ 改 GONE，定时器照跑，显示时唤醒；活跃 renderer 不可回收，隐藏可回收。
- 弹窗 WebView 无 onRenderProcessGone，默认杀整个进程 → 补齐，关弹窗保应用。
- 主 renderer 死亡自动有界恢复（60s 内≤2 次自动重开，超限回列表防循环），事件记入崩溃日志。
- WebView 创建/profile 失败降级提示不闪退；销毁统一安全路径（去 about:blank 竞态、去 JS 桥/客户端）。
- 群聊同步创建全部选中 WebView（27 个）→ 逐个顺序处理，常驻≤4。
- 额度 sweep 后台线程改共享集合+无兜底 → 并发集合+Throwable 兜底记录。
- 保活心跳/启动 catch Throwable 并记录；崩溃处理器在 Application 进程启动即装（服务/广播崩溃也捕获）；日志追加写防并发损坏。
- 「我 → 崩溃日志」可查看/复制/清除；「我」页行右侧小字全删，只留标签+箭头，总览去平台副标题。
- onTrimMemory 不再保留非观看中的活跃账号表面；IME 动画中断复位。

## 版本
全渠道 2.0.4 / Android 20004。

## 验证
- check-icons OK；统一签名 APK 328K，badging 2.0.4/20004；PureLogicTest ALL PASS。
- 桌面 npm test 144/144、typecheck、build 通过；NAS 36 测试、fpk verify 2.0.4。
- 真机未验证：打字 renderer 是否还死、键盘步进手感、群聊顺序发送耗时。若再闪退，「我 → 崩溃日志」复制发回定位。

## muse-switcher 调研（lucaisgrowing/muse-switcher, MIT, e479666）
- Warm pool：同 IP 热账号上限默认 2（本应用保活上限默认 2 一致）、LRU 淘汰保目标/活跃/忙碌成员、后台 quiet 挂起（__museSetBgSuspended）、冷账号短命隐藏视图同步。已应用：隐藏 warm 视图 onPause 静默、活跃 onResume（NOTICE 致谢，未抄代码）。
- 容器隔离：每账号 UUID WKWebsiteDataStore；本应用 AndroidX Profile 同理。
- 额度：subscription.usage percentUsed/quotaStatus/resetsAt + topup 附加额度 plan/extra 分层、85% 低额度、耗尽判定、未知排健康账号后。本应用 NativeQuota 已有同形状解析（percent/topup/reset），结论一致无需改解析。
- Relay：LAN/Tailscale 直连 + Cloudflare Worker AES-256-GCM E2EE 中继、二维码配对。本应用已有 NAS 四端同步中枢，未引入新中继（避免新攻击面）。
