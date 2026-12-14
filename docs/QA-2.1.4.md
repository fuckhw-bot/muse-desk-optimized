# QA 2.1.4

- 版本全渠道 2.1.4 / Android 20104（未 push/tag，待父级发布）。

## macOS/Windows CI npm ci 失败根因（2.1.3，2.1.2 同因）

- 日志（run 49276045934 macOS v2.1.3，job 151606394444）：`npm ci` 三次尝试均
  `E404 Not Found - GET https://registry.npmjs.org/safer-buffer/-/safer-buffer-2.1.3.tgz`。
  Windows v2.1.3（run 49276045906）同样 failure；macOS v2.1.2 亦 failure。
  Android/NAS v2.1.3 success。
- 根因不是网络：此前版本 bump 对 `desktop/package-lock.json` 做了全局
  `2.1.2 -> 2.1.3` 替换，把 5 个真实版本为 2.1.2 的依赖一并改成不存在的
  2.1.3（phantom version），integrity 仍是 2.1.2 的：
  `@npmcli/fs`、`detect-libc`、`minipass-fetch`、`minizlib`、`safer-buffer`。
  逐一核 registry：5 个 2.1.2 的 dist.integrity 与 lockfile 完全一致；
  `ms@2.1.3` 为真实版本，未动。全 lockfile 547 个 resolved tarball HEAD
  检查，仅这 5 个 404，其余 542 个 200。
- 修复：5 个依赖 version/resolved 还原 2.1.2；被改的依赖范围还原
  （`safer-buffer >=2.1.2 <3.0.0` ×2、`minizlib ^2.1.2`）。
  lockfile 顶层 version 仅改两处到 2.1.4，**禁止再对 lockfile 全局 sed 版本号**。

## 安装步骤加固（macos.yml + windows.yml 同步）

- `npm ci --prefer-offline --no-audit --no-fund`，复用 setup-node `cache:npm`
  恢复的 ~/.npm 缓存。
- `NPM_CONFIG_FETCH_RETRIES=5`（10s–60s 退避）：单 tarball 抓取先自重试。
- 整步最多 4 次尝试，间隔 20/40/60s；每次失败先 `rm -rf node_modules`
  （半解压的树会让下一次 ci 连带失败），第 2 次失败后 `npm cache verify`。
- 最终失败的 error 信息写明 phantom version 排查方向。

## 验证

- 干净目录仅 package.json+package-lock.json 实测
  `npm ci --prefer-offline --no-audit --no-fund --ignore-scripts`：
  成功 added 516 packages，safer-buffer/@npmcli/fs 均为 2.1.2。
  （本地 /tmp 有少量 TAR_ENTRY_ERROR EPERM 警告，为本机文件系统限制，
  CI runner 无此问题；不影响 lockfile 可解析性结论。）
- 两 workflow YAML 解析通过。
- 未验证：GitHub CI 上 macOS/Windows 实际跑通（需 push/tag 后看 run），
  不宣称已修复到发布完成。
