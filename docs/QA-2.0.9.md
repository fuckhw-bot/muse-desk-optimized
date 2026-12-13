# QA 2.0.9 — 桌面 CI npm ci 真根因修复

- v2.0.8 Windows（run 49152565548）/macOS（run 49152565520）job 日志经 GitHub API 取得：均失败于 Install dependencies，三次重试同错 `npm error code E404 ... GET https://registry.npmjs.org/node-releases/-/node-releases-2.0.89.tgz - Not found`。不是瞬时网络、不是 Electron/Node 版本。
- 根因：旧 package-lock.json 中 node-releases 锁定 2.0.89、browserslist 依赖范围记为 ^2.0.84，与公开 registry 不一致（registry latest 为 2.0.69，browserslist 4.29.6 实际要求 ^2.0.64）。lockfile 在数据不一致的环境生成，CI 永远 404，重试无用。
- 修复：在干净目录（无 node_modules）重新生成 package-lock.json，node-releases 回到可下载的 2.0.69（integrity 与旧条目相同），rollup 4.70.2→4.71.0、caniuse-lite 微升，其余不变，包数仍 627（含 win/darwin 可选平台包）。注意：勿在已有 node_modules 的目录重生 lockfile，会剪掉跨平台可选包。
- 验证：干净目录 `npm ci --ignore-scripts` 成功（516 packages）；桌面 typecheck 通过、npm test 149/149。
- 全渠道 bump 2.0.9 / Android 20009。未 push/tag，等 parent 推 GitHub 并核实 Release 资产。
