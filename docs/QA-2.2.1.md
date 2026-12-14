# QA 2.2.1

- 仅升版重发：2.2.0 macOS 打包长时间排队未完成，Release 停在草稿
  （8 项资产），故全渠道升 2.2.1 重新打包；无功能改动，
  2.2.0 的额度 Turbopack / 浏览器全量 Cookie 导入修复原样带入。
- 版本全渠道 2.2.1 / Android 20201：桌面 package.json、Android
  Manifest/Gradle/MainActivity/UpdateManager、NAS fpk manifest/
  server.py/cmd/main、README。
- lockfile 只改顶层两处 version（第 3、9 行）；依赖中真实的
  2.2.0（clean-stack、tar-stream、env-paths 范围等）未动，
  禁止全局替换 lockfile。
- 未 push/tag。
