# QA 2.0.8 — 桌面 CI npm ci 失败修复
- v2.0.7 Windows/macOS 均失败于 Install dependencies (npm ci)，非版本/图标问题；Android/NAS 成功，release-gate 拦截草稿。
- package.json/package-lock 版本与依赖一致，判断为 registry/Electron 下载瞬时失败。
- windows.yml/macos.yml: npm ci 失败自动重试两次（20s/40s 间隔）。
- 全渠道 bump 2.0.8 / Android 20008。
