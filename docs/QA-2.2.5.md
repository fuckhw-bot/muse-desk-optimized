# QA 2.2.5

背景：新账号额度正常，旧账号退出重登仍失败（next-action 409）；桌面导出到手机导入后每账号都要重登。

修复：
- 桌面+安卓账号菜单新增「修复此账号（清缓存分区）」：销毁旧页面后清该账号分区 Cookie/站点存储/缓存并重置额度状态，确认框警告需重登、只影响此账号（安卓共享 profile 设备另有警告）。桌面保留分屏/当前账号，可见账号以首页 fresh reopen。
- Muse native 额度 409 无信号时自动清理 stale deployment-affinity Cookie（__vdpl/__vercel/deployment/skew 等，auth/session/token 类永不删）+ 缓存，native 只重试一次，每账号节流约 15 分钟，诊断带修复标记。
- 加密导出含全部账号 Cookie/session（现有 mh-encrypted-backup PBKDF2 信封 + sync payload，绕过 NAS 同步 opt-in 仅限显式导出/导入，域名过滤保留）；桌面与安卓导入均合并账号并 force 恢复登录态，已有账号也应用。明文导出仍不含 Cookie；legacy 加密/明文配置与叠号 .maam 导入保持可用。
- localStorage 沿用现有 session 模型（live tab/platform origin 时采集与应用）；Cookie 覆盖全部账号。

验证：桌面 npm test 210 pass / 0 fail，typecheck 通过；安卓全源码 javac 通过，PureLogicTest 385 checks ALL PASS。真机未验证：旧账号修复后额度、跨设备导入免重登。
版本全渠道 2.2.5 / Android 20205，lockfile 只改顶层两处。未 push/tag。
