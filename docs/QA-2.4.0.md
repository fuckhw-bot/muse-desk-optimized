# QA 2.4.0

叠号 v0.9.0 对标（2026-12-16 发布，main `d3a228e`；上次对标 v0.8.0）。
Release 说明：doc extraction、protocol/group chat fixes、Pro extension hooks。

## 抄入并优化

- **群聊附件文档提取**（桌面+安卓）：群聊弹窗新增「附件文档」，支持
  docx/xlsx/pptx/ods/pdf/txt/md/csv/tsv/json/xml/yaml/log/html，本机提取
  文本后以 `[附件文档内容: 文件名]` 块随问题发给每个选中账号，不上传原文件。
  上限同叠号（单文件 50MB、单文档 36000 字、合计 60000 字、截断明示）；
  扫描版/加密 PDF 明示未提取。优化点：叠号未实现的 pptx 已实现、GB18030
  纯文本回退、zip-bomb 上限（条目数/解压后大小）、docx 页眉页脚脚注、
  xlsx sheet 名。旧版 doc/xls/xlsb 不支持，添加时明示格式不支持。
  实现：`desktop/src/lib/docExtract.ts`、`android/.../DocExtract.java`
  （零新依赖）；NOTICE 已署名（Apache-2.0）。
- **Android CI 签名方案校验**：apksigner verify --min-sdk-version 26
  --verbose，要求 v2+v3 scheme 为 true（叠号 d3a228e 同类校验）；build.gradle 同步启用
  enableV2/V3Signing（同证书，覆盖升级不受影响），v1/v4 关闭。

## 未抄（及原因）

- Pro 扩展钩子（远程控制/群任务卡/接力模板/本地网关/官方同步/云账号设备）：
  实现不在开源仓，OSS 仅 stub，抄来是空壳。
- 翻译：用户此前明确删翻译/总结类功能，不加回。
- 协议直聊/旁聊/串话隔离、导入前清旧 Cookie、同步防覆盖：登录态/协议
  高风险面，老账号额度未真机验证前不叠加，留待后续轮次（见 DIEHAO-MATRIX）。
- 本轮叠号 diff 无额度/图标修复；**不宣称额度/图标已修**，仍待真机验证。

## 验证

- 桌面 `npm test` 228/228（新增 docExtract 6 项：docx 段落+表格、xlsx
  sheet 名+共享字符串、pptx 页序、PDF flate Tj+扫描版诚实失败、纯文本/
  HTML/截断/总量上限、格式门控），`npm run typecheck` 通过。
- 安卓 PureLogicTest ALL PASS（新增 DocExtract 9 项），全源码 javac 通过，
  `check-icons.sh` OK（34 图标）。
- NAS `python3 -m unittest discover -s nas/tests` 36 tests OK。
- 入口回归：从叠号导入入口桌面 Sidebar 4 处/Settings 3 处、安卓 8 处仍在；
  群聊入口未动。
- 全渠道 2.4.0 / Android versionCode 20400（桌面 package.json、lockfile
  仅顶层两处、安卓 gradle/Manifest/APP_VERSION/UpdateManager、NAS
  manifest/server.py/cmd/main、README）。

## 未真机验证

群聊附件文档在真机/真账号网页输入框的注入效果（长文本注入各平台表现）、
老账号额度、安卓启动器图标、名称自动刷新、双向导入免重登、叠号导入入口。
