# QA 1.9.7

- 版本全渠道 1.9.7 / Android 10907（package.json、gradle、Manifest、APP_VERSION、UpdateManager、fpk manifest/server/cmd、README、CHANGELOG、安卓内嵌更新日志）。

## 1. 聊天底部加号
- 用户多次反馈底部加号不好：buildWebScreen 删除底部栏（整条只剩 ＋），
  webBottomBar 改指聊天屏本身吸收 nav inset，composer 不被手势条盖。
- 上传/工具入口并入顶栏 …：聊天中 accountMenu 先出
  「上传与工具（相册/拍摄/文件）/ 账号管理…」，原账号菜单不变。

## 2. 叠号导入自动形象
- 安卓 applyMaamPayload 使用 payload avatarUrl（此前忽略，桌面已用）：
  https 且无自定义/已有头像时 saveAvatar 缓存（source=maam-import）。
- 无形象导入账号 queueImportedIdentity：后台逐个 obtainWebView 隐藏
  加载主页，走既有登录门控 scheduleProfileSync，每 20s 下一个；
  启动 6s 后对 maam-* 且无形象账号同样补抓（覆盖此前已导入的）。
- 自定义形象不被覆盖；未登录不抓（既有门控）。

## 3. 不显示「叠号导入」
- 安卓：新导入不设 tags、fallback 名为平台名+序号、readAccountExtras
  与副标题 stripMaamTag 清理存量标签。
- 桌面：maamImport 账号/笔记/模板不再打该标签/分类，store 读取过滤存量。

## 4. 平台默认头像 = 原应用图标
- 安卓 avatarView 无自定义/同步头像时用 platformIcon：平台 host 的
  apple-touch-icon.png → favicon.ico，128px 落盘 avatars/platform-*.png，
  启动预取在用平台；失败回退字母。
- 桌面 AccountAvatar 新增 platform prop（Sidebar/SplitBar/StagePlaceholder
  传入），无头像时加载同图标，失败回退 DefaultMuseAvatar。

真机未验证：底部栏消失后 composer 位置、导入账号后台抓形象命中率、
各平台图标实际返回（apple-touch-icon 缺失时 favicon 质量）。
