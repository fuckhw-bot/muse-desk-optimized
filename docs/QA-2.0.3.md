# QA 2.0.3 — 动效/布局重构 + 稳定性

用户视频诊断（抽帧确认）：点账号先白屏约 2s、内容弹出时缩放一下；键盘弹出页面多次缩放/跳动、composer 最后掉一截；「现在很不稳定」。

## 根因与修复（安卓为主）
- 键盘两段跳：旧机制动画期整屏 translationY 平移、结束时一次性 resize（视口骤缩约键盘高）+ nav 高度差掉落 + 二次 inset 结算。改为逐帧 padding（Chrome/微信 adjustResize 模式），一次连续 reflow，删 deferred/watchdog/平移。
- 白屏：先藏列表后建 WebView、冷加载 progress=0 无进度条、loadUrl 时未 attach（0×0 布局后全屏重排缩放）、隐藏 view 用 GONE 回收表面。改为 attach 全尺寸后再 loadUrl、隐藏 INVISIBLE 保表面、progress<100 显示进度条、打开路径重活（saveAccounts/shortcuts/列表重建）延到首帧后。
- 稳定性：onDestroy 清空 Handler 队列（旧 Activity 延迟任务造 WebView 泄漏）；evict 永不回收正在看的账号；群聊 WebView 上限 4；启动配额 sweep 4s→15s 错峰；onTrimMemory 清图片缓存+回收隐藏 renderer；隐藏 renderer WAIVED 优先级；destroy 前 detach+about:blank。
- 副标题白名单：quotaText 无额度标记或超长一律不显示，聊天预览永不进副标题。

## 版本
全渠道 2.0.3 / Android 20003（desktop/package-lock、gradle、Manifest、APP_VERSION、UpdateManager、NAS fpk、README）。

## 验证
- check-icons OK（35）；统一签名 APK 构建成功；PureLogicTest ALL PASS。
- 桌面 npm test 全过、build 通过；NAS 36 测试 OK、fpk verify 2.0.3。
- 真机未验证：键盘跟随手感、冷账号白屏时长、低内存机稳定性。
