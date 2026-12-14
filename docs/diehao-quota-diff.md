# 叠号 protocol_muse.rs vs AI Pro 原生额度 — 精确 Diff

日期：2026-12-14。叠号来源：`ldjx7/multi-agent-account-manager` 浅克隆到 `/tmp/diehao2`（只读文本比对，未运行其代码）。
AI Pro 来源：`desktop/src/lib/nativeQuota.ts`、`desktop/src/lib/quota.ts`、`desktop/src/lib/userAgent.ts`、
`desktop/electron/viewManager.ts`（`fetchNativeQuotaForAccount` / `applyProxyForAccount` / `ensureDownloadListener`）、
`android/.../NativeQuota.java`、`android/.../MainActivity.java`（`nativeCookieHeader` / `refreshAllNativeQuota`）。
叠号侧除 `src-tauri/src/protocol_muse.rs` 外，Cookie/代理/客户端在 `session_manager.rs`、`protocol_client.rs`、`proxy_bridge.rs`、`providers.rs`、`platform.rs`。

## 结论先行

**协议本体已经一致**：端点、方法、body、显式请求头、UA、默认 action id、发现流程骨架、RSC 解析字段，AI Pro 桌面与 Android 都是照叠号抄的（代码注释也写明了）。
真正还存在差异的是四处外围，且都是可能让额度在真机上失败、而单测看不出来的地方：

1. **Cookie 组装**：叠号桌面端原样发送浏览器会发给 `https://muse.ai/` 的全部 Cookie（同名重复保留、长路径在前）；AI Pro 桌面端去重且 `path=/` 优先（与叠号/浏览器顺序相反）；AI Pro Android 反过来把 www/meta.com/meta.ai 的 Cookie 也合并发给 muse.ai（叠号桌面端不会，叠号移动端会）。
2. **代理**：叠号每账号代理（含代理池/中继/socks5/带认证 http）经本地桥接后强制走协议客户端，代理不可用时报错、不直连；AI Pro 桌面端把原始 `proxyUrl` 字符串塞给 Electron `proxyRules`、失败被吞掉后照常请求；AI Pro Android 原生额度**完全不走每账号代理**，`HttpURLConnection` 直连（仅系统代理）。
3. **桌面端实际发出的请求头 ≠ 代码里写的请求头**：`ses.fetch` 是 Chromium 网络栈，会自动加 `Accept-Language`（session 设的是 `zh-CN,zh,en-US,en`）等头，显式 `Cookie` 头与 session Cookie 的叠加/覆盖关系也未经真机验证；叠号 reqwest 只发显式头 + UA。这一条是推断、未实测，见下方改动 4 的验证方法。
4. **鉴权判定分叉**：桌面端 `auth/check` 返回 403 就判未登录并停止，不再试 action；Android 对 403 继续试（WAF 场景下桌面端会误杀）。叠号对 401/403 都判未登录。

其余差异（action id 缓存策略、解析细节、超时）AI Pro 多数比叠号更严谨，不建议为了"一致"而回退，逐条标注在表里。

## Diff 表

| # | 维度 | 叠号 protocol_muse.rs（+调用方） | AI Pro 桌面 | AI Pro Android | 判定 |
|---|---|---|---|---|---|
| 1 | 鉴权端点 | `POST https://muse.ai/api/auth/check`，body `{}`（reqwest `.json()`），先于额度请求；无 Cookie 直接 `NeedsAuth` 不发请求（`auth_check` L137-169） | 同：`POST /api/auth/check` body `{}`（`fetchMuseQuota`）；无 Cookie 在 `fetchNativeQuota` 入口直接返回 unauthenticated | 同（`fetchMuse`） | ✅ 一致 |
| 2 | 额度端点/方法/body | `POST https://muse.ai/`，body 字面量 `[{"includeAgreement":true}]`（`post_muse_sub_action` L454-483） | 完全相同 | 完全相同 | ✅ 一致 |
| 3 | 基础请求头 `muse_headers` | `Cookie`（整串原样）、`Origin: https://muse.ai`、`Referer: https://muse.ai/`、`Accept: application/json`、`sec-ch-ua: "Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"`、`sec-ch-ua-mobile: ?0`、`sec-ch-ua-platform: "macOS"`、`sec-fetch-site: same-origin`、`sec-fetch-mode: cors`、`sec-fetch-dest: empty`（L93-135） | `museHeaders()` 逐项相同，Cookie 由 `request()` 注入 | `museHeaders()` 逐项相同 | ✅ 一致 |
| 4 | action 请求头增量 | `Accept` 覆盖为 `text/x-component`，加 `Content-Type: text/plain;charset=UTF-8`、`next-action: <id>`（小写名） | 相同（另加标记头 `x-aipro-quota: 1`，靠 session 的 `onBeforeSendHeaders` 钩子剥掉，见 #6） | 相同，无标记头 | ✅ 一致（桌面多一个内部标记头） |
| 5 | 鉴权请求头增量 | `.json({})` → `Content-Type: application/json`（无 charset），`Accept: application/json` | 显式 `Content-Type: application/json` | 显式 `Content-Type: application/json` | ✅ 一致 |
| 6 | User-Agent / 实际线缆头 | 客户端级 `CHROME_UA` = macOS Chrome/136.0.0.0（`protocol_client.rs` L8,50）；reqwest 另自动加 `Host`、`Content-Length`、`Accept-Encoding: gzip, deflate`（Cargo features），**不加** `Accept-Language`、不加额外 client hints | `NATIVE_QUOTA_UA` 字符串与叠号相同；但经 `ses.fetch`（Chromium 栈）发出，Chromium 会自动补 `Accept-Language: zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7` 一类头（`ensureDownloadListener` 里 `ses.setUserAgent(cleanUa, 'zh-CN,zh,en-US,en')`），且可能补 `sec-ch-ua-full-version-list` 等；显式 `Cookie` 头与该 partition session Cookie 是否叠加/谁覆盖谁，未实测。`x-aipro-quota` 标记头仅在钩子成功注册时被剥掉（`onBeforeSendHeaders` 注册包在 try/catch 里，失败则标记头直达服务器） | `CHROME_UA` 相同；`HttpURLConnection` 自动加 `Accept-Encoding: gzip`、`Connection` 等，无 `Accept-Language` | ⚠️ 桌面端实际头集合与叠号不同且未验证；Android 基本一致 |
| 7 | Cookie 来源（桌面） | 账号 WebView profile 的 Cookie 库，按入口 URL `https://muse.ai/`（`providers.rs` muse `entry_url`）查询：macOS `read_macos_cookies_for_url` 手工做 domain/path/过期匹配；Windows 经 WebView2 按 URL 读（另有 5 分钟缓存，非 warm pool 时）。即"浏览器打开 muse.ai/ 时会发的那一组" | 账号 partition `ses.cookies.get({url})` 查 5 个 URL：muse.ai、www.muse.ai、meta.com、www.meta.com、meta.ai，再经 `buildCookieHeader(..., targetHost='muse.ai')` 域名过滤 | — | ⚠️ 查询面更宽，但过滤后与叠号接近；www/meta 的 host-only Cookie 被过滤掉，等于白查（见 #9） |
| 8 | Cookie 来源（移动） | `export_profile_cookies(cookie_hosts=allowed_hosts, urls=collect_provider_cookie_urls)`：allowed_hosts 含 muse.ai、metaaivm.com、meta.com、meta.ai、facebook.com 等 14 个域，全部导出后 `name=value` 直接 join，**无域名过滤、无去重**（`session_manager.rs` L13152-13167） | — | `CookieManager.getCookie` 查 muse.ai、www.muse.ai、meta.com、www.meta.com、meta.ai、www.meta.ai 六个 URL 后合并 | ⚠️ Android 与叠号**移动端**形状接近（都发跨域 Cookie），但与叠号桌面端不同；六个域 vs 十四个域 |
| 9 | Cookie 名称 | **不硬编码任何 Cookie 名**，整串透传（protocol_muse.rs 内无 session cookie 名单） | 同样不硬编码名字；但 `buildCookieHeader` 丢弃空值、过期、名字含空格/`;=`、值含换行的条目 | 同样不硬编码；`mergeCookieHeaders` 丢弃空名/空值/非法名 | ✅ 名字策略一致；空值 Cookie 叠号会发、AI Pro 丢弃（影响极小） |
| 10 | 同名 Cookie 去重/顺序 | **不去重**：macOS 把全部匹配 Cookie 按 **path 长度降序**（长路径在前）join，同名多份都发，与浏览器顺序一致（`platform.rs` L1549-1551）；移动端按导出顺序全发 | **去重**，每名只留一份，优先级：精确域 > 父域、`path=/` > 深路径、域名长、路径长（`buildCookieHeader` rank）——`path=/` 优先与叠号/浏览器的长路径优先**正好相反** | **去重、first-wins**，入口域 muse.ai 先入故优先于 meta 同名 Cookie；同域同名不同 path 时 `getCookie` 返回顺序决定，无 path 概念 | ❌ 桌面端去重优先级与叠号相反；若服务端取第一个同名值且深路径那份才是有效会话，桌面端会发错的那份 |
| 11 | 代理选择 | 每账号生效代理：代理池（`resolve_pool_http_proxy`，含 pinned/dynamic rotating）> relay 中继链式代理 > 单代理模板展开（`resolve_account_effective_proxy`）；无代理则 `None`，reqwest 带 `system-proxy` feature（环境变量代理仍可能生效） | `account.proxyUrl \|\| globalProxyUrl`，有则 `ses.setProxy({proxyRules: 原始字符串})`，无则 `{mode:'system'}`（系统代理） | **无每账号代理**：`NativeQuota.request` 用 `new URL(...).openConnection()`，只吃系统 `ProxySelector`；导入的 `proxyUrl` 被忽略（MainActivity L108-109 注释明说 Android 不提供每账号代理） | ❌ Android 与叠号差距最大；桌面端无全局代理概念对应（叠号无 globalProxyUrl，但有系统/环境代理，近似） |
| 12 | 代理协议处理 | `Proxy::all(resolve_local_http_proxy(upstream))`：socks5/socks5h/https/带认证的 http 先桥接到本地 `127.0.0.1:<随机端口>` http 代理再交给 reqwest；无认证 http 直用（`proxy_bridge.rs` `needs_local_bridge`） | 原始字符串直接作 Electron `proxyRules`：`socks5://user:pass@host:port` 这类写法 Electron 不支持内嵌认证（需 `login` 事件应答，代码里无 proxy auth 处理），格式不对时 `setProxy` 失败或静默不生效 | 不适用（不走代理） | ❌ 桌面端 socks5/带认证代理大概率不通，且无桥接层 |
| 13 | 代理失败行为 | **Fail-closed**：代理池无可用节点报错"已阻止直连"；解析/桥接失败向上抛错，本次刷新失败，不直连 | **Fail-open**：`applyProxyForAccount` 失败被 `.catch(() => undefined)` 吞掉，照常发请求（可能直连或用旧代理）；且 `appliedProxies` 在 `setProxy` 成功**之前**就写入缓存，失败后同字符串永不重试 | Fail-open 到直连（根本不尝试） | ❌ 与叠号相反；既是可用性问题（直连被 WAF/地区拦）也是隐私问题（账号 IP 暴露） |
| 14 | 客户端/连接复用 | reqwest Client 按（生效代理, 超时）缓存复用，pool idle 30s、每 host 4、tcp keepalive 30s；dynamic rotating 代理则每次新建且 `pool_max_idle_per_host(0)`；connect 超时 10s、总超时 15s（额度两请求各 15s） | `ses.fetch` 复用 session 连接池与 HTTP 缓存；每请求 10s AbortController + 外层 12s race | 每请求新建 `HttpURLConnection`，connect 8s / read 10s，`disconnect()` 不复用 | ⚠️ 不影响正确性；Android 发现流程逐个 chunk 串行请求时最坏耗时远大于叠号 |
| 15 | 重定向 | reqwest 默认跟随（上限 10 跳），跨 host 时剥敏感头 | `redirect:'follow'`，以最终 URL 判登录页（`isLoginRedirectUrl`） | 手工跟随上限 3 跳，跨 host 或 https→http 剥 `Cookie`+`next-action`，301/302/303 转 GET | ✅ 效果近似，Android 更显式 |
| 16 | 默认 action id | `DEFAULT_MUSE_SUB_ACTION_ID = 40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63`（L23），先试缓存 id、无缓存试默认 | 同一字面量（`quota.ts` L31-32，经 nativeQuota 转出），先试已验证缓存、无缓存试默认 | 同一字面量，先试缓存、无缓存试默认 | ✅ 一致 |
| 17 | action id 发现：首页与 chunk | `GET https://muse.ai/`（带 muse_headers，含 Cookie，`Accept: application/json`）；在 HTML 里找**任意位置**的 `/_next/static/` 子串，截到引号为止，`.js` 结尾、去重、取前 **12** 个；**串行**逐个 GET chunk（同样带 Cookie 头），第一个提取成功即返回（L407-452） | 首页 GET 相同；chunk 提取用正则，要求路径前有 `["'(=\s]`、允许 query、同源校验、去重前 12；**并行** 6 个一批，批内有结果即停 | 首页 GET 相同；正则 `/_next/static/[^\s"'<>\\]+\.js(\?...)?` 任意位置匹配、相对 base 拼 URL（绝对跨域 URL 的路径部分会被改写成本源）、前 12、**串行**逐个 GET、首个成功即停 | ⚠️ 桌面端正则更严：RSC 转义形态 `\u002f_next\u002fstatic\u002f...` 或 `\/_next\/static\/` 两种实现都抓不到；桌面端还要求路径前是特定字符，叠号/Android 无此要求 |
| 18 | action id 提取算法 | 只看 `fetchSubscriptionAction` **第一次出现**，取其前 220 字符窗口，窗口内最后一个 `createServerReference` 之后按 `"` 切分、逆序找第一个 **32-64 位 hex** 段（单引号包裹的 id 抓不到；id 在名字之后也抓不到）（L393-405） | 严格版：`createServerReference("<40-64 hex>", ...)` 正则 + 名字参数/赋值绑定/600 字符窗口打分，最多看 16 处出现；32-39 位 id 被拒 | 先跑叠号原算法（220 窗口、按 `"` 切、32-64 hex）逐字复刻，失败再跑 ±1200 窗口最近 `createServerReference`（40-64）或裸 hex 兜底 | ⚠️ 桌面端缺叠号原算法这一路：若新 id 是 32-39 位或绑定形态超出其打分规则，桌面发现失败而叠号/Android 成功。Android 是三者最全的 |
| 19 | action id 缓存 | 进程级缓存；发现到新 id 后**先写入缓存再发请求验证**，验证失败也留着，下次先试这个可能已死的 id；仅当新 id == 旧 id 时不重试 | 仅**验证成功**（拿到额度 label）才缓存；失败即失效缓存；缓存 id 失败后还会依次试新发现 id、再试默认 id | 仅验证成功才缓存、失败失效（`noteActionResult`）；但缓存 id 失败后若发现结果与缓存 id 相同或发现失败，**不再回试默认 id** | ✅ AI Pro 策略优于叠号，不要回退；⚠️ Android 少桌面端"回试默认 id"一环 |
| 20 | 鉴权判定 | 401/403 → `NeedsAuth`；body 能解析为 JSON 且 `ok==true` → 通过，**其余一切 JSON（含 500 的错误 JSON）→ `NeedsAuth`**；body 非 JSON → `FallbackWebView`。`fetch_account_status` 收到 NeedsAuth/Fallback 直接返回，**不试 action**（L485-493） | 401/403、重定向到登录页、或 2xx 且 `ok==false` → unauthenticated 停止；**500/非 JSON/未知形态则继续试 action** | 仅 401、或 2xx 且顶层 `ok!=true` → unauthenticated；**403 继续试 action**（注释：403 是 WAF 不是登出） | ⚠️ 三方各不同：桌面 403 误杀风险（auth/check 被 WAF 403 但 action 可能通）；AI Pro 对 500 继续试比叠号更合理，保留 |
| 21 | action 失败处理 | 非 2xx 或解析不出 → 触发发现流程；发现 id 与已试 id 相同则放弃，结果额度为空但整体 `Ok`（不报未登录） | 非 2xx/无 label → 发现流程；action 返回 401/403/登录重定向 → unauthenticated 立即停止（不再发现） | action 401 → unauthenticated 停止；403/404/405 → 继续发现流程 | ⚠️ 桌面 action 403 直接判未登录，与 Android/叠号（403 走发现）不同；stale id 返回 403 时桌面端不会自愈 |
| 22 | 响应解析：定位 | 逐行：取行内第一个 `{`/`[` 到行尾做 JSON 解析，递归深度 ≤4 找 `subscription.usage`（或节点自身 `usage`），且 usage 必须含 `state/percentUsed/percent_used/quotaStatus/quota_status` 之一才认（L351-391, 200-213） | RSC 行按 `:` 切 payload（容忍 `1:I[...]` 标签），JSON 解析后深度 ≤8 深找 subscription/usage（触发条件更宽：`percentUsed/topupLabel/usageRowValueLabel/UNLIMITED/quotaStatus` 任一）；全失败再对**整段原文**跑 `parseQuotaPayload` 正则兜底 | 正则作用域解析：先定位 `"subscription":{...}` 平衡括号、再在其内定位 `"usage":{...}`（无 subscription 时找顶层 usage），字段只在作用域内匹配；转义引号形态重试一次；**无整段兜底** | ⚠️ 桌面整段正则兜底有误报风险（其他行的 percentUsed）；Android 作用域最严；叠号居中。深度上限差异实际无影响 |
| 23 | 解析字段 | subscription 层：`subscriptionType`、`tier.name`、`usageRowLabel`、`usageRowValueLabel`、`statusSubtitle`/`usageRowFooter`、`topupRowLabel`、`topupRowValueLabel`、`topupBalance`、`topupTotal`；usage 层：`state`、`quotaStatus`、`percentUsed`、`resetsAt`（均含 snake_case 变体）。行标签/副标题在 **subscription 层**读 | 深找时把 subscription 层的 `topupBalance/topupTotal/topupRowValueLabel` 搬进 usage 对象，但 **`usageRowValueLabel`/`statusSubtitle` 不搬**，之后只在 usage 对象上找；`parseQuotaPayload` 另认 `usedPercent/percentRemaining/usedRatio/utilization/limits_progress` 等叠号没有的形态 | `usageRowValueLabel` 只在 **usage 作用域**内找（subscription 层同名字段找不到），topup 在 subscription 作用域找；`state` 只认 `UNLIMITED\|ACTIVE` | ❌ 若服务端把 `usageRowValueLabel` 放在 subscription 层（叠号就是这么读的），AI Pro 两端都读不到该标签——有 percentUsed 时靠自算 label 掩盖，无 percent 时直接无信号 |
| 24 | label 生成 | `quota_text` = `usageRowValueLabel`，否则 `已使用 X%`（X=round(percentUsed) clamp 0-100）/ `无限额度` / `已用尽`（quotaStatus=DEPLETED 且无 percent）/ `额度偏低`（LOW）/ `额度充足`；**重置时间和 topup 不进 quota_text**，只进 `QuotaDetail` 的 subtext/extra；另给 `quota_percent`=剩余百分比 | `剩余 L%（已用 X%）· M月D日 周X HH:mm 重置 · 附加 剩余 bal/total` 一行拼完（L=round(100-used)）；DEPLETED 优先于 percent；topup 只有 balance 无 total 也显示 | 与桌面同格式；但 topup 必须 balance+total 齐全才显示；`state=DEPLETED`（无 quotaStatus）不识别，最终可能落到"附加额度"或空 | ⚠️ 格式差异是产品选择，不必对齐；但 Android topup 单 balance、state=DEPLETED 两处与桌面/叠号不一致，应补齐 |
| 25 | 重置时间 | 只认 usage 层数字型 `resetsAt`（epoch 秒/毫秒，>1e9 才认），格式化为相对时间"约 X 分钟/小时/天后重置"；优先用 `statusSubtitle`/`usageRowFooter` 原文 | `resetsAt/resetAt/...` 数字或 ISO 字符串，格式化为绝对时间"M月D日 周X HH:mm 重置" | 同桌面（ISO 多种格式 + epoch） | ✅ AI Pro 更全；叠号的 footer 原文优先 AI Pro 没有（见 #23 一并处理） |
| 26 | 无信号/失败的对外语义 | 额度为空但 `Ok`（上层保留旧值）；NeedsAuth 触发登出态；FallbackWebView 触发 WebView 兜底 | label 为 null + diagnostics（endpointsTried/status/reason），上层走页面探针兜底；unauthenticated 单独标记 | label 空 + detail/endpoints，上层有活页面则页面探针兜底，否则记 NO_SIGNAL/NOT_LOGGED_IN | ✅ 形状不同但语义等价 |

## 需要改的代码（按优先级）

### P0 — 大概率直接影响真机额度成功率

1. **Android 原生额度走每账号代理（或 fail-closed）**
   `NativeQuota.request(...)` 目前 `openConnection()` 无代理参数，`MainActivity.nativeCookieHeader` 一路的调用方也不传代理。
   改法：`NativeQuota.fetch(platform, cookieHeader, userAgent)` 增加代理参数（账号 `proxyUrl`，含导入账号），`request` 内用 `new URL(url).openConnection(proxy)`，http 代理带认证时设 `Proxy-Authorization`（注意 Android 上 `Authenticator.setDefault` 是进程级、会串账号，不要用），socks5 用 `Proxy.Type.SOCKS`（认证 socks 在 Android 上基本不可用，需明确报错）；账号配了代理但代理不可用/不支持时返回明确失败（detail 写"代理不可用"），**不要直连**。对齐叠号 #11/#13。

2. **桌面代理 fail-closed + 缓存写入时机**
   `viewManager.applyProxyForAccount`：`appliedProxies.set` 移到 `await ses.setProxy` 成功之后；`fetchNativeQuotaForAccount` 里 `applyProxyForAccount(...).catch(() => undefined)` 改为失败即返回带 detail 的失败结果、不发请求（账号配了代理时）。同时把 `proxyUrl` 规范化为 Electron `proxyRules` 能吃的形态（`socks5://host:port`、`http://host:port`；带认证的需实现 session `login` 事件应答 proxy auth，或像叠号 `resolve_local_http_proxy` 那样起本地桥接——前者改动小）。对齐 #12/#13。

3. **桌面 Cookie 同名优先级与叠号对齐**
   `nativeQuota.ts: buildCookieHeader` 现在去重且 `path=/` 胜出，与叠号"同名全发、长路径在前"相反（#10）。
   改法（二选一，推荐前者）：保留同名多份、按 path 长度降序输出（域名精确度作次序），与浏览器/叠号线缆形态一致；或至少把 rank 里 path 一项反转为长路径优先。注意 `cookieCount` 语义随之变化，diagnostics 与测试 `nativeQuota.test.mjs` 同步更新。

4. **验证桌面端实际线缆头，并据结果收敛**
   这是推断项，先验证再改：本地起一个 echo 服务（或用 `onBeforeSendHeaders` 临时记录 header **名字**清单，绝不记录 Cookie 值），让 `fetchNativeQuotaForAccount` 的 `ses.fetch` 打过去，确认：(a) 是否多了 `Accept-Language: zh-CN...` / `sec-ch-ua-full-version-list`；(b) 显式 `Cookie` 头与 session Cookie 是叠加、覆盖还是合并去重；(c) `x-aipro-quota` 是否确实被剥掉。
   若 (a)/(b) 与叠号 reqwest 形态有实质差异，改法：额度请求改走 `net.request({session: ses, useSessionCookies: false})` 手工组头（仍走 session 代理），或为额度单独建 partition 并设 `acceptLanguages: 'en-US,en'`。对齐 #6。

5. **桌面 403 不再一票否决**
   `nativeQuota.ts: fetchMuseQuota`：`auth/check` 403 时不要直接 unauthenticated，学 Android 继续试 action；`postMuseSubAction` 返回 403 时走发现流程而不是判未登录（stale action id 自愈）。只有 401、登录重定向、2xx 且 `ok==false` 才判未登录。对齐 #20/#21，并与 Android 行为统一。

### P1 — 发现/解析健壮性

6. **桌面 action id 提取补叠号原算法一路**
   `extractFetchSubscriptionActionId` 前加 Android 已有的第一遍：`fetchSubscriptionAction` 前 220 字符窗口、最后一个 `createServerReference` 后按 `"` 切分、逆序取 32-64 位 hex。现有严格打分作第二遍。同步放宽 `ACTION_ID_RE` 下限或仅在第一遍用 32。对齐 #18。

7. **chunk 提取容忍转义形态**
   桌面 `extractNextStaticChunks` 与 Android `CHUNK_RE` 都抓不到 `\/_next\/static\/` / `\u002f_next\u002fstatic\u002f`。首页 HTML 若以 RSC 转义形态内嵌 chunk 路径，两端发现都会空手。改法：匹配前先对 HTML 做一次 `\\/` → `/`、`\u002f` → `/` 的轻量反转义（仅用于 chunk 提取），或正则里容忍可选反斜杠。对齐 #17。

8. **subscription 层字段搬运补齐**
   桌面 `deepFindSubscriptionUsage` 把 `usageRowValueLabel`、`statusSubtitle`、`usageRowFooter`、`usageRowLabel` 一并从 subscription 层搬进返回对象；Android `parsePercentScope` 的 rowValue 搜索范围扩到 subscription 作用域（topup 已是如此）。对齐 #23/#25——这是"无 percentUsed 时额度未知"的潜在根因之一。

9. **Android 补齐三处小不一致**
   (a) 缓存 id 失败且发现无新 id 时回试默认 id（移植桌面 candidates 逻辑，#19）；
   (b) topup 只有 `topupBalance` 无 total 时也显示 `剩余 bal`（#24）；
   (c) `state=DEPLETED` 识别为已用尽（`USAGE_STATE_RE` 扩到 DEPLETED 并在 parsePercentScope 处理，#24）。

10. **桌面整段正则兜底收窄**
    `parseMuseSubscriptionRsc` 最后 `return parseQuotaPayload(text)` 对整段 RSC 跑正则，可能把其他行的 percentUsed 误认成额度。改法：兜底只对含 `subscription` 或 `usage` 的行跑，或直接去掉（结构化解析已覆盖叠号形态）。对齐 #22。改前先看现有测试是否依赖这一兜底。

### P2 — 一致性/清理

11. **Cookie 查询面清理与 A/B 诊断**
    桌面查 www/meta 五个 URL 后又被域名过滤掉大半（#7），Android 则把 www/meta Cookie 真发出去（#8）。建议：两端统一为"先只发 muse.ai 入口域 Cookie，401 时再试合并版"（或反之），并在 diagnostics 里记录每来源的 Cookie **名字**清单（不记值），真机失败时能定位是哪组 Cookie 的问题。长期看与叠号桌面端（只发入口域）对齐更干净。

12. **超时与串行发现**
    Android chunk 发现串行 12 个 ×（connect 8s+read 10s）最坏数分钟，且在 3-worker 池里占位。改并行分批（学桌面 6 一批）或给发现流程设总时限。桌面 10s abort vs 叠号 15s 总超时，在慢代理下桌面更容易超时，可提到 15s 与叠号一致。#14。

## 不建议改的（AI Pro 已优于叠号）

- action id 仅验证成功才缓存、失败失效（叠号先缓存后验证，会毒化缓存）——#19。
- 鉴权 500/非 JSON 时继续试 action（叠号直接判未登录/Fallback）——#20。
- 结构化/作用域解析 + DEPLETED 优先 + 绝对重置时间 + topup 并入 label——#22/#24/#25。
- Android 手工重定向剥 Cookie、桌面登录重定向检测——#15。
- diagnostics 记录 endpointsTried/status（叠号额度失败时上层只拿到空值，无诊断）——#26。

## 未验证事项

- 桌面 `ses.fetch` 实际线缆头与 Cookie 叠加行为（#6 / 改动 4）：代码推断，未真机/echo 实测。
- 叠号 Windows 端 Cookie 读取的同名排序细节（只确认了 macOS 长路径优先；Windows 经 WebView2 按 URL 读，未逐行核对排序）。
- 叠号移动端 `export_profile_cookies` 是否去重（调用方 join 时未去重，导出层内部未核对）。
- 本 diff 只比对 Muse 额度路径；Hark（叠号 `protocol_hark.rs`）与 ChatGPT（叠号无对应原生额度、桌面端独有）不在本次范围。

## 实施状态（2026-12-14，Task B）

P0/P1/P2 已全部实施（未升版本、未推送）：

- Android 原生额度走每账号代理：`Account.proxyUrl`（叠号导入/四端同步/本地持久化），
  `NativeQuota` 手写隧道传输（http/https 代理 CONNECT+Basic、SOCKS5 认证+域名目标、
  SOCKS4a、{rand} 逐连接展开、TLS SNI+主机名校验、chunked/gzip/deflate 解析），
  代理不可用 fail-closed 且不回退直连页内探针/hook。
- 桌面代理桥接：`desktop/electron/proxyBridge.ts` 移植叠号 `proxy_bridge.rs`
  （needs_local_bridge = http+auth/https/socks5/socks5h，本地 127.0.0.1 HTTP 桥，
  LRU 48，{rand} 展开）；`applyProxyForAccount`/`proxyTest` 共用，失败抛错不直连，
  applied 缓存成功后才写。代理变更（账号/全局）触发额度重检。
- 桌面 Cookie：入口 URL 浏览器匹配、同名全发、长路径优先（此前已落地，本轮复核）。
  Android Cookie：叠号移动端全量导出——entry + allowed_hosts 全部 15/4 域
  （+www 变体补 host-only），同名保留、空值保留、精确重复对去重。
- 桌面线缆头：`net.request` credentials omit + 手工 Cookie；quota marker 请求剥
  Accept-Language/多余 client hints/Priority，Accept-Encoding 钉 gzip, deflate（reqwest 形态）。
- 403：Muse auth/action 403 继续发现（P0-5，与叠号不同、与 Android 一致）；
  Hark session/billing 403 按叠号判未登录（Android 本轮对齐桌面/叠号）。
- action id：桌面补叠号原算法第一遍（220 窗口/32-64 hex），严格绑定第二遍；
  chunk 提取容忍 `\/` 与 `\u002f` 转义、任意位置（host 延续除外）、`.js.map` 拒绝；
  Android 发现并行 6 一批、缓存 id 失败回试默认 id。
- 解析：subscription 层 usageRowValueLabel/statusSubtitle/usageRowFooter/topup 全搬运
  （桌面+Android）；Android topup 单 balance、state=DEPLETED/LOW；桌面整段兜底收窄到
  subscription/usage 行且深找需佐证字段；Hark 桌面补 `meters.harkTokens` 主形态
  （此前桌面缺失、Android 有）+ 两端补 remaining/total 兜底形态。
- 触发/缓存：启动全量（桌面 5s/Android 2s）、15 分钟周期（叠号 silent_sync 默认值；
  Android 本轮新增自重排周期）、打开账号、登录/导入/同步后强制、手动刷新；
  失败保留旧值、成功才推进 freshness、额度持久化、额度充足占位不覆盖真实百分比
  （桌面本轮补齐，Android 已有）。
- 超时：每请求 15s（叠号 protocol client），连接 10s。

有意偏离叠号（保留 AI Pro 更严谨处，见上文「不建议改的」）：action id 仅验证成功才缓存；
Muse 403/500/非 JSON 继续试 action；严格 session 判定（`{"user":null}` 不算登录，
叠号 `is_some` 会放行）；label 格式（剩余%/绝对重置时间/topup 并入）；
Android 精确重复 Cookie 对去重（CookieManager 按域重复返回，叠号导出每条一次）；
socks4 桌面走 Chromium 直连规则（叠号桥不支持 socks4）、Android 隧道支持 SOCKS4a；
代理池/中继链未移植（导入时计数提示）。NOTICE 已更新 Apache-2.0 署名与改动说明。
