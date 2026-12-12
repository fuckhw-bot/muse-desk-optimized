# AI Pro 同步服务（飞牛 fnOS .fpk）

三端同步的 NAS 端：只保存**客户端加密后**的同步文件 `ai-pro-sync.enc.json`
（信封 `{format:"mh-encrypted-backup",version:1,kdf:"pbkdf2-sha256-120k",salt,iv,data}`，
AES-256-GCM + PBKDF2 在 AI Pro 客户端完成）。服务器看不到明文、同步密码与账号凭据，
日志不记录文件内容/令牌/订阅链接。WebDAV 同步方式保持不变，本服务是并行可选通道。

## 安装（fnOS）

1. 从 GitHub Release 下载 `AI-Pro-Sync.fpk`（或本地 `bash nas/build-fpk.sh` 生成 `nas/dist/AI-Pro-Sync.fpk`）。
2. fnOS 应用中心 → 手动安装 → 选择该 .fpk。依赖 `python312` 运行时会按 manifest 自动安装。
3. 安装向导里设置**访问令牌**（至少 8 位、向导会校验，三端填同一令牌；留空也没关系，
   之后可在状态页首次设置里生成并保存）。
4. 桌面出现「AI Pro 同步」图标，点击打开状态/设置页 `http://<nas>:18787/`
   （免令牌打开，不会显示已有令牌）。未设置令牌时页面会引导生成并保存令牌
   （仅限局域网、仅未设置时可保存一次，保存后不再显示，请复制到密码管理器）；
   页面上有三端填写说明（AI Pro「设置 → NAS同步」填本页地址 + 同一令牌）。
   管理代理设置时在页面填入令牌即可（只存本标签页 sessionStorage）。
5. 修改令牌：系统设置 → 应用设置 → AI Pro 同步（留空=不修改）；网页不能查看或覆盖已有令牌。

数据位置：应用 `var/data/`（`ai-pro-sync.enc.json` + `.bak` 上一版 + `proxy.json`），
卸载默认保留，卸载向导可选删除。令牌存应用 `etc/token`（0600）。

## 客户端对接规格（Android / Windows / macOS）

- Base URL：`http://<nas>:18787`（局域网 IP 或域名，如 `http://yuanyiwei.top:18787`；
  本服务是明文 HTTP，**不要把 18787 映射到公网**，外网请走 VPN/FN Connect/反向代理 HTTPS。
  密文本身即使被截获也解不开，但令牌与元数据需要保护。）
- 鉴权头：`Authorization: Bearer <令牌>`（或 `X-AI-Pro-Token: <令牌>`）；未设令牌时可不带。
- 上传：`PUT /sync`，body 为加密信封 JSON，上限 10 MiB。成功返回 `{ok,size,updated,etag}`。
  建议带 `If-Match: <上次 GET 的 etag>` 做乐观并发：NAS 上已有更新版本时返回 `412`，
  客户端应提示用户先下载合并，避免覆盖。服务端原子写并保留上一版 `.bak`。
  信封会做形状校验（version 为整数、salt/iv/data 为合理长度的 base64），
  垃圾上传不会覆盖好文件；version/kdf 本身不限制，新版客户端可经旧 NAS 同步。
  例外：NAS 上尚无文件时带具体 etag 的 `If-Match` 仍允许创建（NAS 被清空后
  持旧 etag 的客户端重传不应陷入 412 循环），`If-Match: *` 则返回 `412`。
  浏览器跨站请求（Origin 与 Host 不一致 / Sec-Fetch-Site: cross-site）对
  `PUT /sync` 与 `/proxy/*` 写接口一律 `403`，防止局域网浏览器里的恶意网站
  在未设令牌期间驱动覆盖；原生客户端不带 Origin，不受影响。服务不发 CORS
  授权头。
- 下载：`GET /sync` 返回信封 JSON，响应头 `ETag` / `X-AI-Pro-Updated`；
  带 `If-None-Match` 未变化返回 `304`；尚无文件返回 `404`。
- 元信息：`GET /sync/meta` → `{exists,size,updated,etag,version}`（先查再决定上传/下载）。
- 健康检查：`GET /health`（免鉴权，仅 `{ok,service,version}`）。
- 状态/设置页：`GET /`（免鉴权 HTML：健康、版本、同步文件存在与否、令牌是否已设置、
  三端填写说明、代理设置表单；永不显示已有令牌，代理状态经令牌鉴权接口加载）。
- 首次设置令牌：`POST /setup/token` JSON `{"token":"…"}`（16–256 位），
  仅当尚无令牌且请求来自局域网（RFC1918/回环/链路本地/ULA，含 Tailscale
  100.64.0.0/10；经反向代理时以 X-Forwarded-For 首个地址判定，公网客户端
  不借代理的局域网身份）、带 `X-AI-Pro-Setup: 1` 头时接受，
  写入令牌文件（0600）且不回显令牌；已有令牌时返回 `409`，非局域网/跨站返回 `403`。
- 错误：`400` 信封格式不对 / `401` 令牌错误 / `412` etag 冲突 / `413` 超过 10 MiB。

## 本应用代理（仅本应用）

代理只影响**本服务自己的出站请求**（连通性检测等），不改 NAS 系统代理、
不影响其他应用与国内流量。设置在状态页表单（令牌保护；无令牌时仅局域网可改），
存数据目录 `proxy.json`（0600），密钥不回显、不进日志/仓库。

| 模式 | 无核心时 | 说明 |
|---|---|---|
| 直连 `none` | ✅ | 默认 |
| SOCKS5 `socks5://[user:pass@]host:port` | ✅ 真出站 | 本服务用标准库实现 SOCKS5 隧道（含账号密码鉴权） |
| HTTP `http://[user:pass@]host:port` | ✅ 真出站 | 本服务实现 HTTP CONNECT 隧道（含 Basic 鉴权） |
| 机场订阅 `subscription` | ⚠️ 只解析 | 解析 Clash YAML / sing-box JSON / base64 的 ss·vmess·trojan·vless 链接并列出节点；**真正走流量需要 sing-box 核心** |

订阅 + 核心：把 sing-box 二进制放到 NAS 上，在状态页填其绝对路径（`core_path`）并选节点，
本服务会生成 sing-box 配置（0600）、以本地 SOCKS5 `127.0.0.1:18788` 拉起它，
本应用出站经它走所选节点；改设置/停服务时自动停核心。未填核心路径时检测会明确报错，
不会假装成功。本包**不内置** sing-box（体积/架构/来源 unverified，需用户自备对应架构二进制）。

代理接口（均需令牌，状态页表单同源调用）：

- `GET /proxy/status` → 模式、脱敏后的代理/订阅地址、节点列表（不含密码）、核心运行状态、上次检测
- `POST /proxy/config` JSON `{mode,proxy_url,subscription_url,core_path,selected_node}`
  （`proxy_url`/`subscription_url` 留空=保留原值，传 `null`=清除已保存值，
  状态页有对应勾选框；保存时校验代理 scheme 与模式匹配、订阅为 http(s)、
  core_path 为绝对路径。订阅拉取也只接受 http(s)，不读本地文件）
- `POST /proxy/subscription/refresh` JSON `{subscription_url?}` → 拉取并解析订阅
- `POST /proxy/check` JSON `{target?}`（默认 `https://www.google.com/generate_204`）
  → `{ok,http_status,latency_ms,via,at,error?}`，结果同时显示在状态页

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
python3 -m unittest discover -s nas/tests -v   # 25 项：同步/鉴权/etag/.bak、根页面免令牌+首次设置令牌、跨站拒绝、畸形 Content-Length/chunked、信封校验、订阅解析、SOCKS5+HTTP 真出站
bash nas/build-fpk.sh                          # 优先官方 fnpack，缺失时自动下载，仍失败用手工 tar.gz 回退
bash nas/verify-fpk.sh nas/dist/AI-Pro-Sync.fpk
VERSION=v1.8.9 bash nas/build-fpk.sh           # 按 tag 对齐 manifest+server.py+cmd/main 版本（verify 校验三处一致）
```

CI：`.github/workflows/nas.yml`，`v*` tag 构建并把 `AI-Pro-Sync.fpk` + `.sha256`
附加到 GitHub Release（softprops，与现有 android/windows/macos workflow 同款）。

## 未在真机 fnOS 验证（unverified）

- 未在真实 fnOS（yuanyiwei.top）上安装：手动安装流程、python312 依赖自动安装、
  `platform=all` 在该机型/系统版本是否接受、桌面图标与状态页打开方式。
- wizard password 字段留空、config 向导改令牌后 callback 是否按预期触发（服务每次请求
  现读令牌文件，改完即生效，不依赖重启）。
- `config/resource` 为 `{}` 时应用中心是否完全无警告（fnpack 构建接受 ≠ 安装器接受）。
- sing-box 核心联动（生成配置/拉起/停）只做了配置生成单测，未用真实 sing-box 二进制与
  真实机场节点验证；Clash YAML 只解析顶层 `proxies:` 的标量字段（ws-opts 等嵌套选项忽略，
  复杂节点可能需 sing-box JSON 订阅）。
- 手工 tar.gz 回退包与 fnpack 包布局一致且通过同一 verify，但未用 fnOS 安装器验证；
  正式发布走 CI 的 fnpack 路径。
