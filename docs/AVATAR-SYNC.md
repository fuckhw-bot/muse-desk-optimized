# 头像/名称同步：登录后才获取（AVATAR-SYNC）

用户反馈：「自动获取头像有问题，应该在账号登陆以后再获取」。

旧逻辑的错误：只要 URL 不是登录页就抓头像。多数平台在未登录时也把游客聊天/
营销页放在与登录后相同的 URL（带输入框 + 「登录」按钮），于是抓到 logo、
占位图、别人的头像，或把失败当结果反复重试。

新规则：**先显式判定登录态，确认已登录后才抓头像/名称。** 桌面与安卓
共用同一套判定与状态机（`desktop/src/lib/loginState.ts` 与
`android/.../LoginState.java` 镜像，改一处必须改另一处）。

## 状态机

```
unknown → checking → not_logged_in
                   → logged_in_syncing → synced
                                       → sync_failed
```

- 抓取只允许在 `logged_in_syncing`（`canFetchProfile` / `LoginState.canFetch`）。
- `not_logged_in`：列表显示「未登录」，取消待抓取，清空页面内 hook 收集的
  身份，**保留已缓存头像/名称**（不覆盖成首字母占位），**不记为同步失败**，
  不进入重试循环；等登录跳转触发下一次检查。
- `unknown`（页面还在渲染/信号含糊）：只重试「检查」（退避
  1.5s/4s/9s/20s/45s），不抓取；预算用完回到 `unknown`，不记失败。
- `sync_failed`：已确认登录但提取重试耗尽；保留原形象，周期/手动可再试。
- 抓取中掉线/跳转：应用结果前再探一次登录态，不是已登录就丢弃结果；
  安卓头像下载中掉线同样丢弃。

## 触发时机

| 触发 | 行为 |
|---|---|
| 登录页 → 应用页跳转（含 SPA `did-navigate-in-page` / `doUpdateVisitedHistory`） | 检查 → 已登录则同步 |
| 打开账号 / 切标签 | 检查 → 已登录且不新鲜则同步 |
| 手动「同步形象」 | 检查 → 已登录才抓；未登录提示「未登录」；force 只覆盖自定义名称/头像保护，**不绕过登录门** |
| 周期刷新（桌面可见账号 30s 轮询、安卓 60s） | 仅对已确认登录的账号；`synced` 最多 10 分钟刷新一次，`sync_failed` 退避后重试，`not_logged_in` 跳过 |

## 判定规则（URL + DOM 信号，全部可见性检查）

按顺序，命中即定：

1. Auth 域名或登录路径 → `not_logged_in`
2. 可见密码框 + 登录表单/登录按钮 → `not_logged_in`（含登录弹窗）
3. 可见「登录/立即登录/登录/注册/Sign in/Log in」按钮且无用户菜单 →
   `not_logged_in`（游客模式的决定性信号；输入框存在也不算登录）
4. 平台专属已登录选择器 / 用户菜单（account/profile/个人中心等
   aria-label、testid）/ Muse「已连接」状态 → `logged_in`
5. 顶栏/侧栏/按钮内的账号头像 + 输入框 → `logged_in`
   （聊天流里的助手头像不算：位置/容器受限）
6. 应用 URL 上的输入框 + 无登录按钮 + 无密码框 → `logged_in`
7. 其余 → `unknown`（营销页、只有头像、输入框不在应用 URL 等）

探针只收集布尔信号，不读身份；分类在纯逻辑层完成并有单测覆盖。

## 提取策略（不变，但全部在登录门之后）

- API JSON hook（document-start 注入，桌面 `profileHookPreload.ts`、
  安卓 `IDENTITY_HOOK_SCRIPT`）：只**收集** `avatar_url`/`display_name`
  等到页面内存并打时间戳。应用条件：已确认登录，且收集时间不早于
  最近一次 `not_logged_in` 判定（登录前/上一个账号的残留身份永不应用）；
  判定未登录时主动清空 hook 值。
- DOM 策略：Muse 资料卡（状态锚定）、窄屏顶栏头像、通用评分
  （圆形/头像语义/顶栏侧栏容器，logo 过滤）、嵌入 JSON、performance
  资源、og:image（安卓）。桌面顺序 DOM → hook → 通用评分。

## 各平台登录信号

通用信号（登录按钮文案、密码框、用户菜单 aria、输入框）对全部平台生效；
下表是平台专属补充。选择器为公开 DOM 的尽力而为观察，失效时由通用规则
兜底；真机/真实账号逐平台验证仍待做（见文末）。

| 平台 | Auth 域名 / 登录路径 | 应用 URL | 专属已登录信号 | 输入框 |
|---|---|---|---|---|
| Muse | `/login` 等通用 | `/`、`/chat` | 「已连接」状态、profile testid | 通用 |
| Hark | 通用 | `/`、`/chat` | profile testid、account aria | 通用 |
| ChatGPT | `auth.openai.com` | `/`、`/c/`、`/g/` | `accounts-profile-button` testid | `#prompt-textarea` |
| Claude | `/login` | `/new`、`/chat/` | `user-menu-button` testid | 通用 |
| Gemini | `accounts.google.com` | `/app` | Google Account 头像/退出链接 | `rich-textarea .ql-editor` |
| Grok | `accounts.x.ai`、`/sign-in` | `/`、`/chat` | account aria、profile testid | 通用 |
| Perplexity | 通用 | `/`、`/search` | user testid、account aria | 通用 |
| Copilot | `login.microsoftonline.com` 等 | `/`、`/chats` | account manager aria、`#mectrl_main_trigger` | `#userInput` |
| Poe | `/login` | `/`、`/chat/` | `UserMenu` class、profile aria | 通用 |
| Meta AI | `facebook.com`、`instagram.com` | `/`、`/chat` | account/profile aria | 通用 |
| DeepSeek | `/sign_in`、`/sign_up` | `/` | avatar class 图片、个人 aria | `#chat-input` |
| 豆包 | 登录弹窗（密码框/登录按钮） | `/chat`、`/` | avatar class 图片、个人中心 aria | 通用 |
| Kimi | 登录弹窗 | `/`、`/chat` | avatar class 图片、个人 aria | 通用 |
| 通义千问 | `passport.aliyun.com` | `/`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 文心一言 | `passport.baidu.com` | `/`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 智谱清言 | 登录弹窗 | `/`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 腾讯元宝 | `open.weixin.qq.com`、QQ 登录 | `/chat`、`/` | avatar class 图片、个人中心 aria | 通用 |
| 讯飞星火 | `passport.xfyun.cn` | `/desk`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 海螺 MiniMax | 通用 | `/`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 跃问 StepFun | 通用 | `/chats`、`/chat` | avatar class 图片、个人中心 aria | 通用 |
| 自定义站点 | 通用规则可判定 | `/` | 通用 | 通用（同步仍禁用，沿用旧产品策略） |

国内平台多为「游客可看、点登录出弹窗」：规则 2/3（密码框、登录按钮）
是主要防线；登录后登录按钮消失、头像出现，规则 4/5/6 命中。

## 未验证

- 20 个平台未逐一用真实账号在真机/桌面实测登录前后判定；选择器与
  应用 URL 为尽力而为，靠通用规则兜底。重点复核：豆包/Kimi/智谱的
  登录弹窗形态、Gemini/Claude 的用户菜单选择器、Meta AI 的登录入口。
- 桌面 document-start hook 预载（`profileHookPreload.js`）需打包后
  确认随 `dist-electron/` 分发且不影响各平台登录流程。


## 1.8.3 候选校验（附件图标/会话标题污染修复）

- 头像候选硬拒绝：文件/附件图标（MD/PDF/DOC/XLS/PPT/ZIP 等）、占位/默认头像、logo/SVG 字形、过小或强非方形图片、消息内容/附件区/会话列表内图片、og:image 兜底。
- 名称只接受资料信号（API 用户对象 display_name、用户菜单、资料卡、页眉名字元素）；会话标题/标题标签/页面标题/就近文本一律拒绝，并做长度与句读健全性检查。
- 头像与名称独立做可信度评分并持久化；弱候选永不覆盖已有形象，保留缓存并标记同步不确定/待确认。旧缓存无可信度记录时按高保护处理，真实资料候选仍可修复已被污染的缓存。
- API hook 只收集用户对象（user/profile/account/me），对话/消息/附件/author 分支不进入身份候选。
