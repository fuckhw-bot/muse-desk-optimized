# AI Pro（飞牛 fnOS .fpk）：完整多账号网页端 + 四端同步中枢

fnOS 上的 AI Pro 不再只是同步服务，而是与手机/桌面同级的**第四端**：
打开桌面「AI Pro」图标（`http://<nas>:18787/`）就是完整多账号客户端——
微信式蓝白界面（消息 / 平台 / 发现 / 我），账号像联系人一样排列，
点开即聊天，副标题显示剩余额度与重置时间。

两条数据面刻意分开，不要混淆：

| 数据面 | 内容 | NAS 能看到什么 |
|---|---|---|
| 四端同步中枢 | Android / Windows / macOS 三端同步的 `ai-pro-sync.enc.json`（信封 `{format:"mh-encrypted-backup",version:1,kdf:"pbkdf2-sha256-120k",salt,iv,data}`，AES-256-GCM + PBKDF2 在客户端完成） | 只有密文与大小/更新时间；看不到明文、同步密码，也分不清是哪一端最后上传 |
| NAS 网页端账号 | 本页添加的账号存 `accounts.json`（0600） | 导入的 Cookie 是**登录凭据**，由本服务持有，用于代理聊天与查额度；永不回显浏览器、永不进日志/导出。**不会自动并入三端加密同步文件**（NAS 解不开它）；迁移用「平台 → 导出清单」（不含 Cookie）再逐个导入 Cookie |

包名仍为 `ai-pro-sync`（保证升级与数据目录延续），显示名改为「AI Pro」。
WebDAV 同步方式保持不变，本服务是并行可选通道。

## 功能

- **账号**：Muse（muse.ai）、Hark（hark.com）、ChatGPT、Claude、Gemini、
  Grok、DeepSeek、Kimi、通义千问、豆包、Perplexity、Copilot 与自定义站点；
  同一平台可加多个。添加/改名/备注/删除、搜索与筛选（有提醒/未导入/额度低）、
  清单导入导出（不含 Cookie）。
- **Cookie 导入**：Cookie 头字符串、导出 JSON 数组（EditThisCookie 风格）、
  JSON 对象、Netscape `cookies.txt`；域名与平台不符的条目拒绝（防把凭据
  发给仿冒站）。替换或合并，清除亦可。
- **聊天（反向代理）**：`/chat/<账号id>/…` 与 `/chat/<账号id>/__host/<域名>/…`。
  直连 `http://<nas>:18787` 时，每个账号的聊天 iframe 使用**独立端口
  origin**（18800–18879 按需监听，`POST /api/accounts/<id>/chat-session`
  分配）：该 origin 上只有本账号的 `/chat` 路径，平台 JS 读不到本页
  token/父页面，也调不到管理 API 与其他账号（跨源 + Origin 校验拦截）；
  会话 Cookie 因忽略端口仍可达。经 HTTPS/反向代理访问或端口不通时回退
  同源 `/chat` 并在界面提示（隔离较弱）。
  服务端注入该账号 Cookie，上游 `Set-Cookie` 被截获存回该账号 jar、
  **不下发浏览器**，账号间 Cookie 隔离；剥离 CSP / X-Frame-Options / HSTS，
  改写绝对与根相对 URL、重定向，注入脚本把 fetch/XHR/WebSocket/EventSource/
  sendBeacon/history/链接拉回代理路径，并按账号命名空间隔离
  localStorage/sessionStorage/IndexedDB/document.cookie。支持 SSE 流式、
  WebSocket 升级中继、上传（请求体上限 32 MiB，非流式上传）。
  出站经本应用代理/机场；代理配置坏掉时明确报错，**不偷偷直连**。
  也可「官网打开」——那是浏览器自身登录，不隔离，界面上有标注。
- **额度**：叠号同款方法——服务端用存储的 Cookie 直连平台 API（经本应用
  代理），不是 iframe 抓取。ChatGPT 走 `/backend-api/wham/usage` +
  `/backend-api/me`，Claude 走 `/api/organizations/{id}/usage`
  （5 小时/7 天窗口）；Muse、Hark 等**没有已确认的公开额度接口**，
  探候选身份/用量路径，无信号就明说「额度接口无信号」，不编数字。
  首次探到身份时自动给账号命名（用户改过的名字不覆盖）。
  结果缓存并显示剩余 %、重置时间、套餐。
- **额度/登录提醒**：「发现」页汇总 + 消息页提醒条 + 导航徽标。额度剩余
  低于阈值（默认 20%，「我 → 提醒设置」可调）、登录失效/被风控、Cookie
  过期、额度数据过期都会提醒并给出处理入口。浏览器通知可选开启，
  **仅本页打开时**在刷新额度后弹出，NAS 不做后台推送。
- **健康检查**：「发现」页检查服务、令牌、同步文件（含多久没更新）、
  账号与提醒、代理模式、存储空间；「深度检测」额外经代理真实出站一次。
- **登录修复**：每个账号可诊断（Cookie 缺失/过期、上次探测 401/403、
  无信号原因），在线诊断真实请求平台与额度接口；修复动作：重新导入
  Cookie、打开聊天试登、官网确认、清除 Cookie 重来、刷新额度。
- **数据总览**：账号数、已导入 Cookie 数、额度正常数、提醒数、同步文件、
  四端状态、各账号额度条。
- **设置**：访问令牌（首次生成/验证/锁定）、提醒阈值、本应用代理/机场、
  安全与能力边界说明。「我」页是设置中心，不重复功能入口。

## 诚实的能力边界（重要）

- **登录**：可靠方式是浏览器登录后导入 Cookie。代理页里邮箱/密码登录
  可能成功（登录态会存回 NAS）；**通行密钥（Passkey）与 OAuth 弹窗登录
  大概率不行**（origin 不是平台域名）。平台对 NAS/代理出口 IP 的风控
  （403、验证码、Cloudflare）无法绕过，只能换节点或重新导入 Cookie。
- **SPA 兼容**：路径前缀反代是尽力而为。写死绝对 API 域名（不在平台
  允许列表内）、Service Worker（已主动禁用，防跨账号缓存）、DRM、
  某些 WebSocket/推送通道、超大文本资源（>8 MiB 不改写）可能使个别
  平台页面功能不全。此时「官网打开」或手机/桌面端仍可用。
- **存储隔离**：独立端口 origin 下各账号浏览器存储天然隔离，注入脚本
  再做一层命名空间；同源回退模式下只靠命名空间，绕过脚本的页面代码
  可能读到同 origin 数据。fnOS 是否放行 18800–18879 端口未真机验证，
  不通时自动回退同源并提示。
- **额度接口**：Muse/Hark/Gemini/Grok 等平台额度未确认，显示无信号是
  真实状态，不是 bug 掩盖；接口变更时 ChatGPT/Claude 也可能暂时无信号。
- **Cookie 安全**：`accounts.json` 是 0600 明文 JSON（与 `proxy.json`
  里订阅密钥同一模型）。拿到应用数据目录的人就能冒用这些账号——
  务必设置访问令牌、不要把 18787 映射公网、卸载选删除时 Cookie 一并删。
- **同步**：NAS 网页端账号与三端加密同步不自动合并（见上表）。
  健康检查里的同步状态只能看到密文文件元信息。
- 本服务是局域网明文 HTTP：外网请走 VPN / FN Connect / 反向代理 HTTPS。

## 安装（fnOS）

1. 从 GitHub Release 下载 `AI-Pro-Sync.fpk`（或本地 `bash nas/build-fpk.sh`
   生成 `nas/dist/AI-Pro-Sync.fpk`；文件名保留旧名以兼容更新通道）。
2. fnOS 应用中心 → 手动安装 → 选择该 .fpk。依赖 `python312` 按 manifest
   自动安装。
3. 安装向导里设置**访问令牌**（至少 8 位；它同时保护同步文件与网页端
   账号；留空也可以，之后在「我」页首次设置里生成）。
4. 桌面出现「AI Pro」图标，点击打开 `http://<nas>:18787/`：输入令牌进入
   （令牌只存本标签页 sessionStorage，并换 HttpOnly 会话 Cookie 供聊天
   iframe 使用）。未设置令牌时页面引导生成；未设置期间账号功能仅限局域网。
5. 修改令牌：系统设置 → 应用设置 → AI Pro（留空=不修改）；网页不能查看
   或覆盖已有令牌。

数据位置：应用 `var/data/`（`ai-pro-sync.enc.json` + `.bak`、
`accounts.json`、`settings.json`、`proxy.json`），卸载默认保留，
卸载向导可选删除（含 Cookie）。令牌存应用 `etc/token`（0600）。

## 接口规格

鉴权：`Authorization: Bearer <令牌>`；网页端另可 `POST /api/session`
`{"token":"…"}` 换 HttpOnly 会话 Cookie（12 小时，SameSite=Lax），
聊天 iframe 与 `/api/*` 接受会话 Cookie。未设令牌时：同步/代理沿用旧
规则，**账号/聊天/设置接口仅限局域网**。跨站写请求（Origin 不符 /
`Sec-Fetch-Site: cross-site`）一律 403；不发 CORS 授权头。

同步（不变）：

- `PUT /sync` 上传加密信封（上限 10 MiB，`If-Match` 乐观并发，412 冲突，
  原子写 + `.bak`，信封形状校验）；`GET /sync` 下载（ETag/304/404）；
  `GET /sync/meta` 元信息；`GET /health` 免鉴权健康（`{ok,service,version,token_set}`）。
- `POST /setup/token` 首次设置令牌（仅未设置、仅局域网、`X-AI-Pro-Setup: 1`，
  不回显；已有令牌 409）。
- 错误：400 格式 / 401 令牌 / 403 跨站或非局域网 / 412 etag / 413 过大。

网页端账号与运营：

- `GET /` 完整网页端外壳（免令牌打开，不含账号数据、不含已有令牌）。
- `GET /api/overview` 总览（账号、提醒、设置、健康、四端、同步与代理状态）；
  `GET /api/platforms` 平台列表；`GET /api/alerts` 提醒；
  `GET|POST /api/health-check`（POST `{"deep":true}` 含代理真实出站）。
- `GET|POST /api/accounts` 列表/添加 `{platform,name,note,custom_url,cookies?}`；
  `PATCH|DELETE /api/accounts/<id>`；`POST|DELETE /api/accounts/<id>/cookies`
  `{cookies,mode:"replace"|"merge"}`；`POST /api/accounts/<id>/quota` 刷新额度；
  `GET|POST /api/accounts/<id>/diagnose`（POST `{"live":true}` 在线诊断）；
  `POST /api/accounts/<id>/repair` `{action:"clear_cookies"|"clear_quota"|"clear_both"}`；
  `POST /api/quota/refresh-all` 逐个刷新；
  `POST /api/accounts/<id>/chat-session` 分配独立聊天 origin 端口。
- `GET /api/accounts/export` 清单导出（**不含 Cookie**）；
  `POST /api/accounts/import` 清单导入。
- `GET|PUT /api/settings` 提醒阈值 `{quota_alert_remaining_percent,quota_stale_hours}`。
- `GET|POST|PUT|PATCH|DELETE /chat/<id>/…` 聊天反向代理（见上）；
  目标域名必须在该账号平台允许列表内，直连时校验解析 IP 为公网
  （防 SSRF 探测内网；经代理时由代理解析，靠域名允许列表约束）。
  本地测试可用环境变量 `AI_PRO_ALLOW_PRIVATE_UPSTREAM=1` 放行回环假上游，
  fpk 的 `cmd/main` 不会设置它。

## 本应用代理（仅本应用）

代理影响**本服务自己的全部出站**（聊天代理、额度、连通性检测），不改
NAS 系统代理、不影响其他应用。设置在「我 → 本应用代理/机场」（令牌保护），
存 `proxy.json`（0600），密钥不回显、不进日志/仓库。

| 模式 | 无核心时 | 说明 |
|---|---|---|
| 直连 `none` | ✅ | 默认 |
| SOCKS5 `socks5://[user:pass@]host:port` | ✅ 真出站 | 标准库实现 SOCKS5 隧道（含鉴权） |
| HTTP `http://[user:pass@]host:port` | ✅ 真出站 | HTTP CONNECT 隧道（含 Basic 鉴权） |
| 机场订阅 `subscription` | ⚠️ 只解析 | 解析 Clash YAML / sing-box JSON / base64 的 ss·vmess·trojan·vless 并列出节点；**真正走流量需要 sing-box 核心** |

订阅 + 核心：把 sing-box 二进制放到 NAS 上，在设置里填绝对路径
（`core_path`）并选节点，本服务生成配置（0600）、以本地 SOCKS5
`127.0.0.1:18788` 拉起它，聊天与额度经它走所选节点；改设置/停服务时
自动停核心。未填核心路径时聊天/额度会明确报错，不会假装直连。
本包**不内置** sing-box（体积/架构/来源 unverified，需自备对应架构二进制）。

代理接口（令牌保护）：`GET /proxy/status`、`POST /proxy/config`、
`POST /proxy/subscription/refresh`、`POST /proxy/check`，语义与此前一致
（密钥留空=保留、传 `null`=清除、保存时校验格式）。

## 界面设计（所用已装技能）

方向：「蓝白微信式操作台」——60% 中性底色、蓝色只用于主按钮/选中/关键
徽标；令牌化间距（4 阶梯）、圆角（8/12/16/999 同心）、字阶
（12/13/14/16/20/28）、等宽数字、44px 触控、按压 scale .96、
150–220ms ease-out、尊重 `prefers-reduced-motion`、深色非纯黑、
统一描边 SVG 图标、无渐变发光与 emoji 图标。
性能：无重动画——仅 120–200ms 的 opacity/颜色/小位移过渡与加载 spinner，
无 backdrop-filter/模糊/视差/无限动画（spinner 除外），尊重
`prefers-reduced-motion`；零外部资源（单文件内联 CSS/JS/SVG），
长账号列表用 `content-visibility` 跳过屏外行，搜索防抖，
隐藏 Tab 不渲染，聊天 iframe 仅打开时加载。桌面消息页双栏
（列表 + 账号详情），移动端底部导航。

实际使用的已装设计技能：`design_aesthetics`（配色/令牌/去模板感）、
`ui_layout_typography`（间距/层级/三栏与列表密度）、`impeccable`
（评审顺序：层级→间距→排版→配色→组件→状态→动效）、
`make_interfaces_feel_better`（同心圆角、按压反馈、tabular-nums、
图标描边、动效克制）、`material_design_3_ui`（语义色彩角色与组件状态）。
`frontend_design` 在本机是截断桩，未作为依据。

## fpk 格式调研结论（来源见下）

- `.fpk` 本质是**双层 tar.gz**：外层含 `app.tgz`、`cmd/`、`config/`、`wizard/`、
  `manifest`、`ICON.PNG`(64×64)、`ICON_256.PNG`(256×256)；`app.tgz` 是开发目录
  `app/` 内容（安装后即 `/var/apps/<appname>/target`，`TRIM_APPDEST`），fnpack 还会
  把 `config/` 副本与空 `server/`、`www/` 一并打入。`manifest` 的 `checksum` = `md5(app.tgz)`，
  由 `fnpack build` 自动写入（本机用官方 fnpack 1.2.3 实测生成并解包核对）。
- `manifest`（无扩展名，`key = value`）：必填 `appname/version/display_name/desc/source=thirdparty`；
  `platform=x86|arm|all`（纯 Python 用 `all`）；`service_port` + `checkport=true` 声明端口并做占用检查；
  `ctl_stop=true` 显示启停；`desktop_uidir=ui` + `desktop_applaunchname=<appname>.Application`；
  `install_dep_apps=python312` 声明运行时依赖（另有 nodejs_v22 等），运行时在
  `/var/apps/python312/target/bin/`。
- `cmd/main`：`start|stop|status`，status 运行中 `exit 0`、未运行 `exit 3`；
  另有 `install_init/install_callback/uninstall_*/upgrade_*/config_*` 生命周期脚本。
  环境变量：`TRIM_APPDEST/TRIM_PKGETC/TRIM_PKGVAR/TRIM_PKGTMP/TRIM_PKGHOME`、
  `TRIM_SERVICE_PORT/TRIM_APPVER`、出错写 `TRIM_TEMP_LOGFILE` 后 `exit 1` 前端弹 Dialog。
  卸载默认删 target/tmp/home/etc、保留 var 与 shares。
- `config/privilege`：JSON，`{"defaults":{"run-as":"package"},"username":…,"groupname":…}`
  （root 模式仅官方合作开发者，第三方用 package）。`config/resource`：JSON 声明
  data-share / docker-project / usr-local-linker 等，本服务不需要，填 `{}`（fnpack 接受）。
- `wizard/install|config|uninstall|upgrade`：JSON 数组（stepTitle + items，
  类型 text/password/radio/checkbox/select/switch/tips）；字段名直接作环境变量
  （如 `$wizard_token`）传给对应 callback 脚本。
- 桌面入口 `app/ui/config`：`{".url":{"<appname>.Application":{title,icon:"images/icon_{0}.png",
  type:"url",protocol:"http",port:"18787",url:"/",allUsers:false}}}`，图标在 `app/ui/images/`。
- 官方打包：`fnpack create <appname>` 生成骨架，`fnpack build` 生成 .fpk；
  下载 `https://static2.fnnas.com/fnpack/fnpack-1.2.3-{linux,darwin}-{amd64,arm64}`。

来源：

- 飞牛应用开放平台（官方）：https://developer.fnnas.com/docs/examples/docker/
- 官方文档整理版（conversun/fnos-apps，源自 developer.fnnas.com）：
  https://github.com/conversun/fnos-apps/blob/HEAD/docs/fnos-developer-guide.md
- fnpack 1.2.3 官方二进制本机实测：`fnpack create` 骨架 + `fnpack build` 产物解包
  （外层/app.tgz 结构、checksum 写入、空 resource 与 platform=all 均被接受）。

## 构建与测试

```bash
python3 -m unittest discover -s nas/tests -v   # 同步/鉴权/etag、账号 CRUD 与 Cookie 导入、会话、额度解析（ChatGPT/Claude/无信号/401）、提醒/健康/诊断修复、聊天反代隔离/改写/SSE/WebSocket、订阅解析、SOCKS5+HTTP 真出站
bash nas/build-fpk.sh                          # 优先官方 fnpack，缺失时自动下载，仍失败用手工 tar.gz 回退
bash nas/verify-fpk.sh nas/dist/AI-Pro-Sync.fpk
VERSION=vX.Y.Z bash nas/build-fpk.sh           # 按 tag 对齐 manifest+server.py+cmd/main 版本（verify 校验三处一致）
```

CI：`.github/workflows/nas.yml`，`v*` tag 构建并把 `AI-Pro-Sync.fpk` + `.sha256`
附加到 GitHub Release。

## 未在真机 fnOS 验证（unverified）

- 未在真实 fnOS 上安装本版：手动安装/升级流程、python312 依赖、
  `platform=all`、桌面图标打开方式（新标签还是 fnOS 内嵌窗口；
  若内嵌跨源 iframe，根页 `frame-ancestors 'none'` 可能拦截，需真机确认）。
- 真实平台聊天反代未验证：Muse/Hark/ChatGPT 等 SPA 在路径前缀代理下的
  实际可用程度、登录流程、风控拦截情况，都需真机 + 真账号验证；
  本地只用假上游测了隔离/改写/流式/WebSocket 机制。
- Muse/Hark 等额度接口为候选探测，未用真实账号验证有无信号；
  ChatGPT/Claude 接口形状按已知网页端接口实现，未用真实 Cookie 验证。
- wizard 改令牌后 callback 触发、卸载删除含 accounts.json 的实际效果。
- sing-box 核心联动只做配置生成单测，未用真实二进制与节点验证；
  Clash YAML 只解析顶层 `proxies:` 标量字段。
- 手工 tar.gz 回退包与 fnpack 包布局一致且通过同一 verify，
  未用 fnOS 安装器验证；正式发布走 CI 的 fnpack 路径。
- 界面未做浏览器截图 QA（本机无可用浏览器渲染环境），只做了 JS 语法与
  接口级验证；桌面/移动实际观感需真机确认。
