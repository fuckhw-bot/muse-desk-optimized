# QA 2.2.3

诊断 `turbopack:no-subs-3241m1p`：运行时捕获成功（3241 工厂、1 preload），但无模块匹配精确名 fetchSubscriptionAction。

修复：
- scan 扫描全部 createServerReference 绑定名，subscription/quota/billing/usage/settings/hatch 形状均作候选，捕获 action id；percentUsed/quotaStatus+createServerReference 模块亦候选。
- invoke 尝试任意 subscription/quota/billing 导出函数。
- preload 调用任意 preload/hatch/settings 导出、.A loader 全部尝试，轮询重扫约 600ms 等 settings chunk 注册。
- callServer 扩展：tp.c 为空时实例化含 callServer+createServerReference 的模块搜导出。
- 诊断新增 csr 计数、preload 是否调用、绑定名样本：no-subs-<m>m<p>p-csr<n>-pre<Y|N>-<names>。
- Android QuotaHook 孪生脚本同步。

验证：桌面 quotaHook 测试含改名 action 用例；全量测试见报告。真机未验证。
版本全渠道 2.2.3 / Android 20203，lockfile 只改顶层两处。未 push/tag。
