# QA 1.9.4

- 安卓闪屏：去掉 WebView 容器 alpha/位移动画；打开账号不再重复 applyWebViewTheme/injectDarkCss/identity/reply 脚本（创建与 onPageFinished 仍应用）；隐藏视图不再 clearCache；showAccount/onResume 不再 requestApplyInsets；wakeWebView 不再 invalidate。
- Muse 底部导航栏隐藏：仅 muse 平台 + muse.ai 主机名；固定贴底、全宽、36-96px、>=4 图标按钮、无输入框才隐藏；MutationObserver 300ms 节流再隐藏；输入框/作曲区不受影响。
- 版本全渠道 1.9.4 / Android 10904。
- 真机未验证：用户 OEM 上闪屏是否完全消失、Muse 底部栏实际 DOM 是否命中选择器（未命中时不误伤其他元素）。
