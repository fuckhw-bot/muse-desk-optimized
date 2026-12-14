# QA 2.2.0

- 额度 Turbopack 根因（诊断 turbopack:no-runtime-TURBOPACK+__next_f+
  __webpack_hash__/complete/275s）：运行时加载后 globalThis.TURBOPACK
  被替换为 {push: registerChunk} 对象（队列已 drain），旧代码只认
  数组，误判 no-runtime，captureCtx 从未执行。公开 Next/Turbopack
  运行时 chunk 核实：chunksToRegister 后 TURBOPACK={push:registerChunk}，
  工厂在 ctx.M（moduleFactories Map），ctx.c 仅 dev。
- 修复：runtimePresent 认 {push}；captureCtx 用字符串 chunkPath
  registerChunk([path,id,factory]) + ([path,{otherChunks,runtimeModuleIds}])
  实例化探针模块，裸对象 push 与 script 元素形状兜底；collect(tp)
  合并 ctx.M 工厂扫描 fetchSubscriptionAction/preload；诊断指纹附
  TURBOPACK 形状 array/obj-push。Android QuotaHook 孪生同步。
- 浏览器全量 Cookie 导入（叠号式）：JSON 导出全字段保真
  sameSite/hostOnly/session/路径/过期（含 {cookies}/{data} 包裹），
  写入隔离分区不改写属性（no_restriction 强制 secure 除外）；
  请求头粘贴归属账号自身域名（不再误落 .meta.com）；账号弹窗
  增加 Chrome/Edge + Cookie-Editor/EditThisCookie Export JSON
  引导与 .json/.txt 文件选择导入。额度组装沿用 entry 全量
  Cookie 头（同名保留、长路径优先）。
- 版本全渠道 2.2.0 / Android 20200；lockfile 只改顶层两处。
- 验证：桌面 quotaHook 19/19（含 drained {push}+ctx.M 用例）、
  parsers 13/13（含全字段保真）；全量测试与 typecheck 见报告。
- 真机未验证：Windows 额度出数、真实浏览器导出导入。
- 未 push/tag。
