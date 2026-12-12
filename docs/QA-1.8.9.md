# AI Pro 1.8.9 完整性 QA 清单（三端 + NAS + CI）

本轮范围：NAS fpk 服务端审计与修复（`nas/` 内）、同步信封跨端格式核对、
三端更新路径核对、CI 发布完整性核对。桌面/Android 代码由其他审计负责，
本轮只读核对、发现的问题在文末「跨端问题（未在本轮修复）」列出。
**未做**：push、打 tag、版本号提升（当前全仓仍为 1.8.8，见下）。

标注：`[x]` 已验证（注明方法）｜`[ ]` 未验证（需真机/真实环境）｜
`[!]` 已知问题待处理。

## 版本现状（1.8.9 发布前必须对齐）

- [x] 当前版本五处一致均为 1.8.8：`desktop/package.json`、
  `android/app/build.gradle` versionName（versionCode 10808）、
  `nas/fpk/manifest`、`nas/fpk/app/server.py` 默认值、`nas/fpk/cmd/main`
  回退值（grep 核对）。
- [!] 发布 1.8.9 时需同步提升：desktop package.json、Android
  versionName+versionCode、NAS manifest/server.py/cmd/main（或靠 CI
  `VERSION=<tag>` 对齐 NAS 三处——本轮已实现并实测 `VERSION=v1.8.9`
  构建后 verify 校验三处一致；但仓库内源文件仍建议随 bump 提交更新）。
- [!] 桌面 CI（windows/macos）没有 tag 与 package.json 版本一致性校验
  （Android 有、NAS 靠构建对齐）：若 tag 与 package.json 不一致，
  会发布旧版本号安装包并导致更新提示循环。建议补校验（跨端问题 1）。

## NAS fpk 服务端（本轮修复，全部在 `nas/` 内）

### 鉴权与状态页

- [x] `/sync`、`/sync/meta`、`/proxy/*` 需 Bearer/X-AI-Pro-Token 令牌，
  常量时间比较；非 ASCII 令牌头返回 401 不再抛异常断连（新增单测）。
- [x] `GET /` 状态页免令牌、不回显已有令牌/代理密钥，代理状态经鉴权接口
  加载，令牌只存 sessionStorage；CSP/no-store/nosniff/no-referrer 齐全
  （单测 + 代码走查）。
- [x] 首次设置令牌 `POST /setup/token`：仅未设置时、仅局域网、需自定义头
  + 同源 Origin，保存 0600 且不回显，二次设置 409（单测）。
- [x] 修复：局域网判定改显式网段（RFC1918/回环/链路本地/ULA + Tailscale
  100.64.0.0/10 + IPv4-mapped），TEST-NET 等伪私有段不再算局域网；
  经反向代理时以 X-Forwarded-For 首地址判定，公网客户端不能借代理的
  局域网身份首次设令牌，直连公网伪造 XFF 也无效（新增单测）。
- [x] 修复：浏览器跨站请求（Origin 不符 / Sec-Fetch-Site: cross-site）
  对 `PUT /sync`、`/proxy/*` 写接口一律 403。此前未设令牌期间，局域网
  浏览器打开恶意网站即可驱动覆盖同步文件、改代理甚至填 core_path；
  原生客户端不带 Origin 不受影响。同步取消 `Access-Control-Allow-Origin: *`
  （原生客户端与同源状态页都不需要），JSON/同步响应加 `Cache-Control: no-store`
  （新增单测）。
- [x] 向导令牌至少 8 位现在真正校验（install/config/upgrade callback，
  不足时写 TRIM_TEMP_LOGFILE 并 exit 1）；install/config 向导文案区分
  「留空=稍后状态页首次设置」与「留空=不修改现有令牌」（本地模拟实测）。
- [ ] 真机 fnOS：向导短令牌被拒时的前端表现（是否回滚安装）未验证。

### 同步文件与 ETag

- [x] PUT/GET /sync、/sync/meta、.bak 上一版、原子写（唯一 tmp 名 +
  fsync + 目录 fsync）、10 MiB 上限（单测，含并发同路径原子写）。
- [x] 修复：GET 返回的 ETag 与实际发送字节严格对应（此前 meta 与读文件
  之间被并发 PUT 替换会配错 etag，导致客户端下次上传假 412）；
  blob_meta 用同一 inode 的 fstat+hash，size/mtime/etag 不再跨版本拼接。
- [x] ETag 条件请求支持列表形式与弱 etag（If-None-Match 弱比较、
  If-Match 强比较、`*`），此前只认整串相等（新增单测）。
- [x] 明确例外并写进 README：NAS 无文件时带具体 etag 的 If-Match 仍允许
  创建（NAS 清空后持旧 etag 的客户端重传不陷入 412 循环）；
  `If-Match: *` 无文件时 412。
- [x] 修复：信封形状校验（version 整数、kdf 非空、salt/iv/data 为合理
  长度 base64），垃圾上传不能覆盖好文件；version/kdf 不设上限，
  新版客户端可经旧 NAS 同步（新增单测）。
- [x] 修复：畸形/负数/超限 Content-Length 返回 413 并关连接（此前负数会
  读到 EOF 挂死、非数字直接抛异常断连）；支持 chunked 上传；鉴权失败等
  早期拒绝关连接，未读 body 不再污染 keep-alive 下一请求（新增单测）。
- [x] 请求处理异常兜底返回 500 JSON 并只记一行日志（此前 traceback
  落 info.log 且连接直接断）；handler 60 秒 socket 超时防慢连接挂死线程。

### 代理（仅本应用）

- [x] SOCKS5/HTTP CONNECT 真出站（含鉴权）、订阅解析（Clash YAML/
  sing-box JSON/base64 ss·vmess·trojan·vless）、状态接口脱敏、
  proxy.json 0600（单测，含本地假代理真出站）。
- [x] 修复：HTTP CONNECT 响应头逐字节读，不再吞掉同段到达的隧道首字节
  （如 TLS ServerHello，此前 bulk recv 会间歇性弄坏隧道；新增回归单测）。
- [x] 修复：订阅拉取只接受 http(s)（此前 `file:///etc/passwd` 可被
  urllib 读取）；保存代理配置时校验 scheme 与模式匹配、订阅 http(s)、
  core_path 绝对路径；已保存的代理/订阅密钥可显式清除（传 null，
  状态页加勾选框，此前只能保留不能删）（新增单测）。
- [x] 修复：sing-box 核心启停加锁并按配置指纹重启（并发检测不再拉起
  多个核心抢 18788；节点/配置变更后旧核心不再继续用旧节点）；
  sing-box.log 收紧 0600；ss:// IPv6 节点解析；Clash 非数字端口不再抛错。
- [x] 修复：服务收 SIGTERM/SIGINT 时先停 sing-box 核心再退出
  （此前 cmd/main stop 后核心成孤儿进程占 18788，重启后新核心起不来或
  检测误连旧核心）。本地用假核心实测：SIGTERM 后核心与服务端口均释放。
- [ ] 真机：真实 sing-box 二进制 + 真实机场节点走流量未验证；
  Clash YAML 嵌套选项（ws-opts 等）仍忽略，复杂节点需 sing-box JSON 订阅。
- [ ] 订阅拉取本身不走已配置代理（直连拉取）；订阅站被墙时需先有
  SOCKS5/HTTP 代理或手动处理，未做成可选项。

### 生命周期与 manifest

- [x] cmd/main start/stop/status 本地模拟 fnOS 环境实测：启动等端口
  真正绑上才报成功（此前固定 sleep 1，慢启动/端口占用会误报）；
  status/stop 校验 /proc cmdline 确为 server.py，pid 被复用时不误报、
  不误杀无关进程；环境变量缺失明确报错；info.log 0600。
- [x] uninstall 选「删除全部数据」时清同步文件/.bak/proxy/sing-box
  配置与日志/tmp/令牌/info.log/app.pid（此前残留日志与 pid）；
  默认保留数据不变。upgrade 不动 var/etc，数据与令牌跨升级保留
  （代码走查 + 本地模拟）。
- [x] manifest：appname/version/platform=all/source=thirdparty/
  service_port=18787/checkport/ctl_stop/desktop 入口/python312 依赖齐全；
  privilege 为 package 模式且用户/组名与 appname 一致；
  verify 脚本现逐项校验以上全部字段 + 全部 cmd 脚本存在/可执行/
  shebang/bash 语法 + wizard 字段 + 内外图标尺寸 + 包内无
  token/proxy.json/同步文件/字节码 + manifest 与 server.py/cmd/main
  三处版本一致 + sha256 侧车。
- [x] 构建：官方 fnpack 路径实测成功（本机下载 fnpack 1.2.3 构建 +
  verify 通过）；手工 tar.gz 回退路径同样构建+verify 通过；
  `VERSION=v1.8.9` 对齐构建实测通过后已恢复默认 1.8.8 构建，
  `nas/dist/AI-Pro-Sync.fpk`（62K）+ .sha256 为当前源文件产物。
  构建前清除包内可能残留的运行时状态文件。
- [!] fnpack 下载无官方校验和可钉：已支持 `FNPACK_SHA256` 环境变量
  强制校验、未设置时大声警告，但 CI 未设置（跨端问题 2）。
- [ ] 真机 fnOS 未验证：手动安装流程、python312 依赖自动安装、
  platform=all 在目标机型/系统版本是否接受、桌面图标打开状态页、
  config 向导改令牌触发 callback、resource={} 是否零警告、
  手工回退包能否被安装器接受（正式发布走 CI fnpack 路径）。

### NAS 测试

- [x] `python3 -m unittest discover -s nas/tests`：25 项全过
  （原 14 项 + 本轮新增 11 项：跨站拒绝、无 CORS/no-store、ETag 形式、
  信封校验、畸形 Content-Length/chunked、非 ASCII 令牌、局域网判定、
  代理校验与清除、并发原子写、订阅 scheme/坏端口/IPv6、
  HTTP 代理不吞隧道字节）。

## 同步信封跨端格式（桌面 / Android / NAS）

- [x] 信封三端一致（代码走查）：`{format:"mh-encrypted-backup",version:1,
  kdf:"pbkdf2-sha256-120k",salt:b64(16B),iv:b64(12B),
  data:b64(AES-256-GCM 密文‖16B tag)}`，密钥 PBKDF2-HMAC-SHA256
  （同步密码，salt，120000，32B）。桌面 `electron/configCrypto.ts`
  与 Android `encryptBackup/decryptBackup` 参数逐项相同；NAS 只存密文
  并做形状校验。桌面 sync+configCrypto 单测 20 项实测全过。
- [x] 明文载荷 syncVersion=1、accounts/prompts/notebook/settings/sessions
  结构对齐；桌面解析兼容 Android 旧形态（url=''、逗号 tags、字符串
  notebook、无 id prompts）；登录态 sessions 逐账号 opt-in、同信封加密、
  按 updatedAt 新者胜、过期/非法域 cookie 双端过滤（代码走查）。
- [x] 传输双通道：WebDAV（ai-pro-sync.enc.json，旧桌面文件回退读）与
  NAS 服务（/health、PUT/GET /sync、Bearer 令牌、If-Match 乐观并发、
  412 合并重试）桌面与 Android 均实现；重试只对瞬时失败
  （网络/408/429/5xx），鉴权与冲突不重试（代码走查）。
- [ ] 真机三端往返未验证：Android 上传 → Windows/macOS 下载合并 →
  反向上传，含登录态 sessions 打开即登录、412 竞态合并、WebDAV
  5005/5006 真实 fnOS。
- [!] 非 ASCII 同步密码跨端一致性未验证：桌面 Node 按 UTF-8 派生，
  Android PBEKeySpec 的字符编码实现相关；建议三端统一提示或做
  跨端测试向量（跨端问题 3）。
- [!] 客户端解密不校验信封 version/kdf（写死 120k）：未来改 KDF 时
  旧端会 GCM 失败且报错不指向版本问题（跨端问题 4）。

## 更新路径

- [x] Android：应用内查 GitHub latest release、比对 versionName、
  下载 AI-Pro-Android.apk、优先用同名 .sha256 资产校验（不用发布
  说明里的任意 64 位十六进制）、系统安装器覆盖安装；CI 钉死签名
  证书指纹、tag 构建缺签名密钥直接失败（代码走查）。
- [x] 桌面：electron-updater 钉死本仓库 GitHub feed、禁止降级/预发布；
  portable 版不自动安装；macOS ad-hoc 签名校验失败时给出手动下载
  dmg 的兜底文案（代码走查）。
- [x] NAS：无自更新，靠 fnOS 应用中心手动装新 fpk 升级，数据/令牌保留；
  状态页不查新版本（设计如此，发布说明需提醒用户同步升级 fpk）。
- [ ] 真机未验证：Android 从 1.8.8 应用内覆盖更新到 1.8.9 全流程；
  Windows NSIS 自动更新下载+重启安装；macOS ShipIt 自动更新；
  fnOS 上 fpk 覆盖升级后服务自启与数据保留。

## CI 与发布完整性

- [x] 四条 workflow（android/windows/macos/nas）均在 v* tag 时构建并
  把资产附加到同一 GitHub Release，`fail_on_unmatched_files: true`；
  NAS workflow 无 paths 过滤、tag 必出 fpk，并校验 fpk 与 sha256
  资产存在（代码走查）。
- [x] Android CI：图标回归检查、签名密钥与证书指纹校验、tag 与
  versionName 一致性校验、APK 资产存在性校验（代码走查）。
- [!] android/windows/macos workflow 的 push 触发带 paths 过滤：
  若 tag 所指提交没碰对应目录，该端 workflow 不跑、资产静默缺失
  （NAS 已特意去掉 paths，另三条没有）。版本 bump 提交通常同时碰
  android+desktop 可掩盖此问题，但单端修复打 tag 就会缺资产
  （跨端问题 1）。
- [!] Windows CI 只跑 typecheck 不跑桌面单测（macOS 跑 typecheck+test）；
  桌面 tag 版本一致性校验缺失（见版本现状）。
- [!] Actions 均为可变 tag 引用（checkout@v5 等）未钉 commit SHA；
  fnpack 下载未钉校验和（见 NAS 节）。
- [ ] 发布后必须人工核对 Release 资产齐全再发链接（历史教训）：
  AI-Pro-Android.apk + .sha256、AI-Pro-Setup-<ver>.exe、
  AI-Pro-Portable-<ver>.exe、latest.yml + blockmap、
  macOS dmg + zip + latest-mac.yml、AI-Pro-Sync.fpk + .sha256；
  并核对包内版本与 tag 一致、APK 签名指纹不变。本轮未发布，
  此项待 1.8.9 发布时执行。

## 三端功能完整性（本轮只读核对，非全量回归）

- [x] 账号隔离多开、平台覆盖、微信式 IA、头像/名称登录后自动获取、
  额度副标题、消息提醒、群聊、保活、缓存清理等既有功能在代码中均有
  实现入口（结合既有 docs 与本轮同步/更新走查）；细节回归由桌面/
  Android 审计负责，本清单不重复宣称。
- [ ] 真机未验证（沿用既有未验证项）：各平台登录后头像抓取命中率、
  额度真实数值与重置时间、通知/深链/截图入相册、后台保活强度、
  群聊移动端手感、Windows/macOS 窗口与托盘细节。

## 跨端问题（未在本轮修复，交对应审计/发布负责人）

1. CI：android/windows/macos 去掉 tag 触发的 paths 过滤（或确保每个
   tag 提交都碰三端目录）；桌面补 tag==package.json 校验；
   Windows CI 补跑桌面单测；NAS CI 可传 `EXPECT_VERSION=<tag>` 给
   verify-fpk.sh 做发布前版本断言（脚本已支持）。
2. 供应链：Actions 钉 commit SHA；为 fnpack 下载在 CI 设置
   FNPACK_SHA256（需先从官方渠道确认各平台资产哈希）。
3. 同步密码非 ASCII 跨端派生一致性需测试向量验证，必要时三端统一
   限制或统一编码。
4. 客户端解密应校验信封 version/kdf 并给出「同步文件版本过新，
   请升级应用」的明确报错。
5. Android 同步 etag 仅存内存：进程重启后手动上传不带 If-Match、
   且上传前不先 GET，可能覆盖竞态中的他端上传（桌面每次上传先 GET）；
   GET 404 时应清除已存 etag（服务端已做兼容，但客户端仍应修）。
6. 载荷有损/不对称：Android 的 phrases、customName 桌面不解析不回传，
   桌面上传会把它们从同步文件抹掉（新设备下载即丢）；settings 键三端
   几乎不重叠（仅 theme 真正跨端）；桌面结构化 notebook 到 Android
   被拼成纯文本、回传后桌面多出一条 android-notebook 合并笔记；
   Android prompts 按标题合并、只增不改，桌面改模板不传播到手机；
   账号/笔记删除三端均不传播（合并语义，需产品确认是否接受）。
7. 桌面 syncHttp 丢弃错误响应体，401/412 只显示 HTTP 状态码，
   NAS 返回的中文指引（如令牌填写说明）到不了用户。
