# AI Pro 1.9.0 QA（Google 登录拦截 + 额度诊断）

- 版本：1.9.0 / Android 10900 全渠道统一（desktop、Android、NAS fpk、README、CHANGELOG）。
- Google 拦截：桌面/安卓检测 accounts.google 拦截页，横幅/弹窗给出邮箱密码、系统浏览器+Cookie 导入、Cookie 导入；Hark 默认邮箱登录页；openExternal 仅 https。
- 额度：平台端点扩充（Muse action/ChatGPT/Claude/Grok 等）、重试、诊断（设置内逐账号：原因/时间/已试接口）、副标题精确原因，不编造。
- 验证：桌面 typecheck、test 110/110、build；安卓 check-icons、统一签名 APK badging 1.9.0/10900、证书 54c6a5e3…a5319；NAS 25 tests、fpk verify OK。release-gate 不变。
- 未验证真机：Hark 真登录、Google 拦截触发、各平台额度端点真实响应（靠诊断确认）。
