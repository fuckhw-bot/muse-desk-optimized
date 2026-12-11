# MH 多开 for Android

Muse / Hark / 自定义站点多账号工作台的安卓版（1.6.1），源自桌面版 [Uki1206/muse-desk](https://github.com/Uki1206/muse-desk)（MIT License）的产品思路与 Warm Folio 暖纸视觉。

## 功能

- 微信/QQ 模式三 Tab（消息 / 联系人 / 我的）：每个账号像一位好友——消息页按置顶与最近使用排序、可搜索；联系人页按 Muse 好友 / Hark 好友 / 自定义站点分组折叠并显示在线数；点好友进入对话式 WebView，长按底部菜单可备注、置顶、Cookie 登录导入、清除登录状态、删除好友
- 右上角「＋」添加朋友时选择平台（Muse https://muse.ai / Hark https://hark.com / 自定义站点）；平台筛选、检查更新、技能·MCP、隔离状态在「我的」页；每账号独立 WebView profile
- Hark 提示：Google/Apple 登录在内嵌 WebView 中可能被拦截，邮箱登录更可靠，也可长按账号用 Cookie 导入登录（只写该账号 profile，不保存/不导出）
- 应用内更新：「我的」页「检查更新」查 GitHub Releases，下载 APK、校验 SHA-256（Release 提供时）并打开系统安装器
- 每账号代理：安卓 WebView 无可靠的 per-profile 代理 API，本版不提供；请用系统 VPN/代理（全机生效）
- 账号隔离：使用 AndroidX WebKit 多配置（ProfileStore / `WebViewCompat.setProfile`），每个账号独立 Cookie 与站点存储
- 内存控制：最多同时保留 2 个活 WebView（LRU），其余销毁休眠，登录态保留在各自 profile 中，切回自动恢复
- OAuth 弹窗在同账号 profile 内打开，不串号
- 技能 & MCP 共享中心：导入/导出桌面版盘点 JSON
  `[{"kind":"skill","name":…,"description":…,"skillContent":…},{"kind":"mcp","name":…,"mcpUrl":…,"mcpTransport":…,"mcpCommand":…,"mcpAuth":…}]`
  支持文件导入、文件导出、粘贴校验保存、复制到剪贴板；内容只存本机
- 返回键优先在 WebView 内后退、再回消息列表；浅暖灰底 + 白色列表面，深绿与微信绿点缀

## 架构与隔离说明（重要）

- 原生 Java 单 Activity + 系统 WebView，零第三方 UI 框架，APK 仅约 73KB。
- 隔离依赖设备 WebView 的 `MULTI_PROFILE` 特性（较新的 Android System WebView 支持）。App 启动时会检测并在顶部状态行明确提示：
  - 支持：每账号独立 profile，Cookie/LocalStorage/IndexedDB 互不串号，删除账号会删除其 profile。
  - 不支持：所有账号共享同一 profile，登录状态会互相覆盖——此时请升级 Android System WebView，或只用一个账号。App 不会假装已隔离。
- App 不读取、不保存账号密码；用户粘贴的 Cookie 只写入该账号 profile，不写入账号文件、不导出。
- `allowBackup=false`，避免登录态随系统备份外泄。

## 安装调试包

1. 把 `MuseDesk-Android-debug.apk` 传到手机。
2. 点击安装，按系统提示允许「安装未知应用」（不同品牌入口在设置→应用→特殊权限）。
3. 打开后默认有 Muse 1 / Muse 2 两个账号位，点账号在页面内登录即可；长按账号可管理。

调试包使用 Android debug 签名，仅供自用测试；正式分发需换自己的发布签名。

## 从源码构建

标准方式（需要 JDK 17 + Android SDK 34）：

```bash
cd android
./gradlew assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

受限网络环境下的手动构建（本仓库的调试包即由此产出，依赖 aapt2/javac/d8/apksigner）：

```bash
cd android
./build-manual.sh   # 需要 toolchain/ 下的 JDK、SDK 与 webkit.aar，见脚本注释
# 产物：dist/MH-Android-debug.apk
```

GitHub Actions 的 `android.yml` 会在云端用标准方式构建并上传 APK artifact，打 tag 时附到 Release。

## 后续完整版计划

- 双账号分屏与互动剧场（桌面版招牌功能）
- PIN 应用锁 + 生物识别
- 头像/名称自动同步、随头像动态配色
- 账号拖拽排序、置顶、冷却倒计时通知
- 技能/MCP 清单的结构化浏览与一键同步到账号（需桌面端配合）
- 正式签名与应用商店上架材料

## 未验证事项

- 未在真机验证 Muse/Hark 登录、OAuth 跳转、多 profile 隔离与应用内更新安装的实际效果（构建机无真机/模拟器）。
- 不同厂商 WebView 版本对 MULTI_PROFILE 的支持情况以顶部状态提示为准。
