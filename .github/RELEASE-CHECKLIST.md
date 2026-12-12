# AI Pro 发布清单（每次发版逐项核对，全部打勾才算发布完成）

> 原则：慢一点，不要再有 bug。**构建成功 ≠ 发布完成**；必须核对 Release 实际资产、
> 版本号与签名，并真机验证应用内点击更新。任何一项不通过，不要发 GitHub 链接给用户。

## 1. 版本号（bump 到 x.y.z 时全部同步）

- [ ] `desktop/package.json` version
- [ ] `android/app/build.gradle` versionName + versionCode（x.y.z → x*10000+y*100+z，如 1.8.9 → 10809）
- [ ] `android/app/src/main/AndroidManifest.xml` versionCode/versionName
- [ ] `android/.../MainActivity.java` APP_VERSION + 内嵌更新日志首行
- [ ] `android/.../UpdateManager.java` 兜底版本字符串
- [ ] `nas/fpk/manifest`、`nas/fpk/app/server.py`、`nas/fpk/cmd/main` 默认版本
- [ ] 根目录 `README.md` 当前版本、`desktop/CHANGELOG.md` 新增条目
- [ ] 代码里不写死当前版本（渲染层初始值留空，等 IPC 返回真实版本）

## 2. 本地验证（打 tag 前）

- [ ] desktop：`npm run typecheck`、`npm test`、`npm run build` 全绿
- [ ] Android：单元测试/构建通过；NAS：`python3 -m unittest discover -s nas/tests`
- [ ] 注入页面的脚本（identity hook / passkey guard / quota）是纯 JS，有 vm 回归测试覆盖
- [ ] 默认配置里没有任何个人 NAS 域名/令牌预设（grep 自己的域名应为 0）

## 3. CI 与 Release 资产（tag 推送后）

四个平台 workflow 把资产挂到 **草稿** Release；`release-gate.yml` 在四端构建全成功
且资产齐全后才发布。用户永远看不到半成品 Release。

- [ ] Android APK workflow 成功：`AI-Pro-Android.apk` + `.apk.sha256` 在 Release 中，
      sha256 校验通过，签名证书指纹与固定值一致，versionCode 已递增
- [ ] Windows workflow 成功：`AI-Pro-Setup-x.y.z.exe`、`AI-Pro-Portable-x.y.z.exe`、
      `latest.yml`、`.blockmap` 齐全；latest.yml 的 version 与 tag 一致、含 sha512、
      引用的 exe 就是 Release 里那个文件
- [ ] macOS workflow 成功：`AI-Pro-x.y.z-universal.dmg`、`.zip`、`latest-mac.yml` 齐全；
      latest-mac.yml version 一致、含 sha512、引用 universal zip；
      `codesign --verify --deep` 通过且 designated requirement 是
      `identifier "com.musedesk.app"`（不是 cdhash，否则下个版本 ShipIt 拒更新）
- [ ] NAS workflow 成功：`AI-Pro-Sync.fpk` + `.fpk.sha256` 齐全，sha256 校验通过，
      fpk 内 manifest 版本与 tag 一致
- [ ] release-gate 已把草稿发布（Release 不是 draft，`releases/latest` 指向新版本）
- [ ] 若 gate 未发布：看 gate 日志缺哪个 workflow/资产，修复后重跑对应 workflow
      或手动 dispatch release-gate（填 tag）；**不要手动把不完整的草稿改成发布**

## 4. 应用内点击更新验证（发版后、通知用户前，逐端真机）

- [ ] Android（旧版真机）：设置/关于 → 检查更新 → 显示新版本 → 下载并安装 →
      SHA-256 校验通过 → 系统安装器覆盖安装成功 → 打开后版本号为新版、账号数据保留
- [ ] Windows（旧版 Setup 安装版）：设置 → 更新 → 检查更新 → 立即下载更新 →
      进度走完 → 立即重启并安装 → 重启后版本号为新版、账号保留
- [ ] Windows Portable：检查更新能发现新版并打开发布页（Portable 不做自动安装，属预期）
- [ ] macOS（旧版真机）：设置 → 更新 → 检查更新 → 下载 → 重启安装 →
      版本号为新版、账号保留
      - 注意：从 cdhash 签名旧版（≤1.8.8）升到第一个 identifier-DR 版本时，
        ShipIt 会拒绝自动更新，应用会提示手动下载 dmg 装一次；这是预期的一次性过渡，
        装完之后后续版本必须能自动更新——验证时要确认这一点并在发布说明里写明
- [ ] 三端在新版里再点一次「检查更新」，应显示「已是最新版本」（不无限提示更新）
- [ ] 更新失败路径：断网点检查更新应给出可读错误（不是原始堆栈/无限转圈）

## 5. 发布说明与收尾

- [ ] Release notes 写清：新功能、修复、已知限制、是否需要手动装一次
- [ ] 把 GitHub Release 链接发给用户（不发安装包文件本身）
- [ ] 明确写出哪些是真机已验证、哪些未验证，不夸大「已完成」
