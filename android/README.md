# MuseDesk for Android（MVP）

Muse 多账号工作台的安卓版，源自桌面版 [Uki1206/muse-desk](https://github.com/Uki1206/muse-desk)（MIT License）的产品思路与 Warm Folio 暖纸视觉。

## 功能（MVP）

- 多账号列表：新增、长按重命名/清除登录状态/删除账号
- 每账号独立打开 https://muse.ai，底部账号条一键切换
- 账号隔离：使用 AndroidX WebKit 多配置（ProfileStore / `WebViewCompat.setProfile`），每个账号独立 Cookie 与站点存储
- 内存控制：最多同时保留 2 个活 WebView（LRU），其余销毁休眠，登录态保留在各自 profile 中，切回自动恢复
- OAuth 弹窗在同账号 profile 内打开，不串号
- 技能 & MCP 共享中心：导入/导出桌面版盘点 JSON
  `[{"kind":"skill","name":…,"description":…,"skillContent":…},{"kind":"mcp","name":…,"mcpUrl":…,"mcpTransport":…,"mcpCommand":…,"mcpAuth":…}]`
  支持文件导入、文件导出、粘贴校验保存、复制到剪贴板；内容只存本机
- 返回键优先在 WebView 内后退；暖纸配色与桌面版一致

## 架构与隔离说明（重要）

- 原生 Java 单 Activity + 系统 WebView，零第三方 UI 框架，APK 仅约 73KB。
- 隔离依赖设备 WebView 的 `MULTI_PROFILE` 特性（较新的 Android System WebView 支持）。App 启动时会检测并在顶部状态行明确提示：
  - 支持：每账号独立 profile，Cookie/LocalStorage/IndexedDB 互不串号，删除账号会删除其 profile。
  - 不支持：所有账号共享同一 profile，登录状态会互相覆盖——此时请升级 Android System WebView，或只用一个账号。App 不会假装已隔离。
- 登录只发生在 muse.ai 页面内，App 不读取、不保存任何账号密码或 Cookie 内容。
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
# 产物：dist/MuseDesk-Android-debug.apk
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

- 未在真机验证 muse.ai 登录、OAuth 跳转与多 profile 隔离的实际效果（构建机无真机/模拟器）。
- 不同厂商 WebView 版本对 MULTI_PROFILE 的支持情况以顶部状态提示为准。
