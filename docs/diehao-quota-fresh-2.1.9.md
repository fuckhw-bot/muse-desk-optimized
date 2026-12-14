# 叠号额度 fresh 克隆逐行分析（2026-12-14）

来源：`ldjx7/multi-agent-account-manager` 浅克隆只读文本。额度相关文件：
`protocol_muse.rs`（fetch_account_status L490-534、auth_check L142-175、
muse_headers L98-140、post_muse_sub_action L459-488、discover L412-457、
extract L398-410、parse L383-396）、`protocol_client.rs`（CHROME_UA、
build_protocol_http_client）、`session_manager/direct_chat.rs`
（read_protocol_cookie_header_for_key、refresh_lightweight_account_status）、
`session_manager/mod.rs`（resolve_account_effective_proxy）、
`webview_lifecycle.rs`（apply_detected_metadata_locked）、Cargo.toml（reqwest 特性）。

## 叠号到底怎么做（没有别的魔法）

1. **纯原生协议，没有页内探针、没有 Turbopack/webpack、没有 router state 头。**
   先 `POST /api/auth/check {}`，再 `POST https://muse.ai/`，
   头 `next-action: <id>` + `Accept: text/x-component` +
   `Content-Type: text/plain;charset=UTF-8`，body `[{"includeAgreement":true}]`。
   和我们原生路径逐项相同（端点/body/头集/UA Chrome136 macOS/sec-ch-ua）。
2. **action id 先试写死默认值** `40e0249e…`（与我们相同），失败才发现：
   GET 首页取前 **12** 个 `/_next/static/*.js` 串行下载，
   `fetchSubscriptionAction` 前 220 字符窗口里最后一个
   `createServerReference` 之后逆序找 32-64 hex。发现到的 id
   **先写进程缓存再验证**；发现 id == 已试 id 就放弃，额度为空但整体 Ok。
   我们扫 48 个 chunk + 严格绑定第二遍，比它更全——真机诊断
   48 个 chunk 全 200 仍「未找到订阅 action」，说明该 action
   不在首页 chunk 里（懒加载 settings chunk），叠号的发现同样找不到。
3. **传输**：reqwest 0.13，桌面 native-tls（系统 TLS），http2，
   system-proxy，gzip/deflate；UA 固定 macOS Chrome/136；
   每账号生效代理（代理池 > relay 链 > 单代理模板）经本地桥，
   代理池不可用 fail-closed 报错阻止直连。无代理时仍吃系统/环境代理。
4. **Cookie**：桌面按入口 URL 读 WebView profile（macOS 手工
   domain/path/过期匹配、Windows WebView2 按 URL 读 + 5 分钟缓存），
   即浏览器打开 muse.ai/ 会发的那组；移动端全量导出 allowed_hosts
   全部域 join。**不硬编码 Cookie 名。** 与我们 entry 匹配同形。
5. **失败保留旧值且持久化**：`apply_detected_metadata_locked` 只在
   quota_text 为 Some 时覆盖；None 时旧额度原样保留并落盘。
   所以叠号列表里显示的百分比**可能是上次成功时的缓存**，
   不是本次请求新鲜结果——它没有「额度未知」这种诚实状态来暴露失败。
6. 触发：启动/周期/手动/登录导入的轻量状态刷新；无页面依赖。

## 为什么叠号看起来能用、我们 409

- 请求形状已逐项对齐，剩余差异只有三类，叠号都占便宜：
  a. **出口 IP/代理**：叠号账号普遍绑每账号代理/代理池（用户截图可见
     每账号代理+时区），请求从与账号登录一致的地区出口发出；
     我们原生登录账号若无每账号代理，走系统/直连出口，
     Next server action 按部署/地区路由时 action id 不匹配 → 409。
  b. **Cookie 完整度**：叠号导入的是真实浏览器全量 Cookie
     （含部署亲和类 Cookie），我们原生 partition 只有登录后
     muse.ai 域内种下的那组；auth/check 200 只证明会话有效，
     不证明 action 路由亲和齐全。
  c. **缓存假象**：叠号失败不清空旧额度（见上 5），
     截图的百分比无法证明它当下请求成功；我们失败显示未知，
     看起来像只有我们坏。
- 结论：照搬协议本体已经完成且无更多可抄；409 不是少了某个头
  （叠号也没有 router 头，我们加了反而 500）。
  真正的增量路径是页内调用页面自己的 action 引用
  （callServer 自带路由状态），而真机诊断 `turbopack:no-runtime`
  证明 muse.ai 页面没有 `globalThis.TURBOPACK`——是 webpack 构建
  （`self.webpackChunk_N_E`）或运行时尚未就绪。

## 2.1.9 落地

- 页内运行时发现：TURBOPACK + webpackChunk_N_E + 任意 webpackChunk*，
  等待运行时就绪最长 5 秒（探针可能跑在 hydration 前）。
- webpack 路径：push 带 runtime 回调的 chunk 捕获
  `__webpack_require__`，适配 tp.i/tp.A/tp.c；collect 合并
  webpack 注册条目与 require.m 全量工厂（含已 drain 的 chunk）。
- 诊断指纹：no-runtime/no-ctx 附带命中的全局名、readyState、
  script 数，下次诊断直接定位页面形态。
- Android QuotaHook.java 孪生脚本同步。
- 原生路径维持叠号形状不变（不再加 router 头以外的猜测；
  router 重试保留作兜底，诊断已证明其 500）。
