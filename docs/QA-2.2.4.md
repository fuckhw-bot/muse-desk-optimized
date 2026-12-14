# QA 2.2.4

诊断 `turbopack:invoke-empty-3170m1p-csr7-preY-updateUserPreferencesAction,fetchHatchNameRequirementAction,startSurveyAction,markHatchInviteCodeRevealed`：运行时+preload 正常，但只有 hatch 类 action 注册，订阅 action 在未加载的 settings lazy chunk 里。

修复：
- 页内拉 Next chunk 清单（app-build-manifest.json / build-manifest.json，buildId 来自 __NEXT_DATA__ 或 _buildManifest script），扫描未加载 chunk（settings/usage/subscription 优先，上限 96 个、并发 8），命中 fetchSubscriptionAction 或 percentUsed+createServerReference 的 chunk 注入 script 加载使其工厂注册进 ctx.M，重扫调用；同时从 chunk 文本提取 action id 供 callServer 兜底。
- 清单失败时触发设置 UI：优先 settings/usage/billing 链接 hover/focus 预取（不导航），无链接才点设置/用量按钮并 Escape 关闭。
- 诊断新增 -mf<候选数>-inj<注入数>[-aid] 与 -ui-prefetch/-ui-click/-ui0，下次可定位卡在哪步。
- Android QuotaHook 孪生脚本同步（生成器提取比对）。

验证：桌面 quotaHook 测试新增 manifest 注入用例（hatch-only 注册表 -> 清单 -> 注入 settings chunk -> 剩余 85%）；全量测试/typecheck 见报告。真机未验证。
版本全渠道 2.2.4 / Android 20204，lockfile 只改顶层两处。未 push/tag。
