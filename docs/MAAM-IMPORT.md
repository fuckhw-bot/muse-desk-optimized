# 从叠号导入（.maam / 明文 JSON）

入口：桌面 设置中心 → 备份与同步 →「从叠号导入」；安卓 我 → NAS 同步与备份 →「从叠号导入（.maam）」。
选错入口也没关系（1.9.2）：桌面「导入配置 JSON」/加密导入、安卓「导入加密备份」选到叠号文件会自动识别并增量合并（密码框填叠号同步口令），不再报「配置文件中缺少 accounts 数组」。

## 格式（调研自 ldjx7/multi-agent-account-manager 公开仓库，Apache-2.0；格式重新实现，未复制其代码）

`.maam` 是 JSON 信封：`{magic:"MAAM_SYNC", version:1, kdf:"pbkdf2-sha256",
iterations:120000, cipher:"aes-256-gcm", saltB64(16B), nonceB64(12B),
ciphertextB64(密文‖16B GCM tag), createdAtMs, sourcePlatform, accountCount}`。
密钥 = PBKDF2-HMAC-SHA256（去首尾空格的同步口令，salt, iterations, 32B），
AES-256-GCM 解密后是 SyncBundlePayload JSON：`accounts[]`
（providerId/uuid/alias/proxyUrl/proxyPoolId/timezone/avatarUrl/quotaText…）、
`accountCookies`（键 `"<providerId>:<uuid>"`，含 domain/path/secure/httpOnly/
sameSite/maxAgeSecs）、`groupChats`、`proxyPools`、`customProviders`、
`promptTemplates`、`notes`、`externalAgents`、`dotOAuthCredentials`。

明文导出同样支持：解密后的 payload JSON，或叠号 accounts.json 存储形态
（无 Cookie）。

## 映射（增量合并，不删除本地数据；确定性 id `maam-<provider>-<uuid>`，重复导入更新不重复）

| 叠号 | AI Pro |
|---|---|
| muse / hark / grok | 同平台账号 |
| xiaodou | 豆包 |
| dot | ChatGPT（chatgpt.com/dots） |
| cue / instinct | 自定义站点（cue.im / app.instinct.com），协议专属功能不迁移 |
| custom-* | 自定义站点（customProviders.entryUrl） |
| api / cli 外部智能体 | 不导入（含 API Key/命令一律不迁移） |
| alias / avatarUrl / quotaText / timezone | 名称 / 头像（桌面）/ 额度标签 / 备注时区 |
| proxyUrl / proxyPoolId | 桌面：每账号代理（池取首个 http/https/socks 节点，含订阅节点 outbound）；安卓无每账号代理，仅计数提示 |
| accountCookies | 按平台域名过滤后写入该账号隔离分区/Profile（含 sameSite、maxAge→过期） |
| groupChats | 笔记本 Markdown（成员/角色/共享上下文/最近 200 条消息）；AI Pro 群聊为临时群发，无持久群实体 |
| notes / promptTemplates | 笔记本 / 模板库（安卓按标题去重、笔记按 marker 去重） |
| dotOAuthCredentials | 不导入，Dot 账号需重新登录 |

vmess/vless/ss/trojan 等代理节点 Electron 无法直连，计数跳过（需本地客户端转 http/socks 后再导入）。
本地自定义名称/头像/置顶/标签在重复导入时保留。文件上限 16MB，账号上限 500，每账号 Cookie 上限 400。

## 形状容错（1.9.2）

除规范形态外，以下变体均可导入（桌面 `maamImport.ts` 与安卓 `MaamImport.java` 同步实现，夹具测试覆盖）：

- 嵌套包装：`{data|payload|bundle|content|result|value: {...}}`（可多层，信封或明文均可）；
- 字符串化 JSON：包装值或结构字段（accounts/accountCookies/groupChats 等）为 JSON 字符串；
- 根数组 = 账号列表；`accounts` 为对象表（键为 uuid 或 `"<provider>:<uuid>"`）；
- snake_case 键：`account_cookies`、`group_chats`、`proxy_pools`、`custom_providers`、`prompt_templates`、`provider_id`、`proxy_url`、`entry_url`、`http_only`、`same_site`、`max_age_secs` 等递归转 camelCase（Cookie 映射键 verbatim 保留）；
- 信封变体：嵌套信封、base64url（可无 padding）、替代字段名 `{salt, iv, data}`（缺 magic/version/cipher/kdf 时按 PBKDF2-SHA256 120k + AES-256-GCM 解，GCM 校验兜底）；
- 解密后明文本身被包装/snake_case 同样归一化。

防误认：AI Pro 自有配置（账号为 platform/id、无 providerId）与自有加密备份（`{format:"mh-encrypted-backup"|"musedesk-encrypted-config", salt, iv, data}`）不会被当作叠号文件。无法识别时错误文案引导用「从叠号导入」并填同步口令。
