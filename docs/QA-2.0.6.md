# QA 2.0.6 — 额度页内网络钩子（muse-switcher 方案）

用户：额度还没好，去调研他们的方案。原生 Cookie 直连在真机失败，改走
muse-switcher（MIT，clean-room，NOTICE 致谢）的页内捕获：页面自己的请求
能成功，就钩住页面自己的响应。

## 实现（安卓 + 桌面同脚本）
- 新增 QuotaHook.java / desktop/src/lib/quotaHook.ts（双胞胎脚本，保持同步）：
  document-start（安卓 addDocumentStartJavaScript + onPageStarted 兜底，
  含弹窗 WebView；桌面 preload webFrame）注入，仅 muse.ai/hark.com 自门控。
- wrap fetch/XHR：只克隆额度相关响应（subscription/usage/billing/quota/
  account/session 等 URL、Next-Action POST、RSC），event-stream 跳过，
  ≤600KB；递归找 subscription.usage（percentUsed/quotaStatus/state/
  resetsAt/topup），Flight 非 JSON 文本按 subscription>usage 作用域正则提取；
  Hark 解析 billing daily/pool 窗口 + 通用 remainingCredits。
- 结果缓存 localStorage __muse_cached_quota__ + window.__aiproCachedQuota，
  安卓经 AiProBridge.quotaResult 桥回原生（source=hook），桌面探针读缓存。
- __aiproTriggerQuota()：重放页面自己的 fetchSubscriptionAction
  （已知 action id，成功后缓存）/ Hark /api/billing/summary；缓存过期
  （>15 分钟）时打开页面 3.5s 后自动触发一次，extractQuota 时强制触发。
  原生直连与页内探针保留为兜底；失败判定不再覆盖 15 分钟内的新鲜成功。
- 顺带修真 bug：Hark 标签「额度池剩余 20%（已用 80/100）」此前被
  isQuotaLabel 白名单拒绝，Hark 额度永远进不了副标题（安卓+桌面同修）。

## 版本
全渠道 2.0.6 / Android 20006。未 push/tag。

## 验证
- 钩子脚本 Node vm 实测：Muse Flight、嵌套 JSON、Hark 双窗口、
  Next-Action fetch 捕获、缓存写入、非目标域名不安装、无假阳性。
- 安卓 check-icons OK；统一签名 APK 构建成功，badging 2.0.6/20006；
  PureLogicTest ALL PASS（含 Hark 标签/钩子形状新用例）。
- 桌面 npm test 149/149（新增 quotaHook 5 用例）、typecheck、build 通过。
- NAS 36 测试 OK、fpk verify 2.0.6。
- 真机未验证：原生账号额度是否出数（依赖页面响应形状与登录态）；
  若仍未知，长按账号「复制额度诊断」看来源是否为页面网络钩子。
