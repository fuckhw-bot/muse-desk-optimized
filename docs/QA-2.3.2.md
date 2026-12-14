# QA 2.3.2

叠号导入入口恢复显眼位置（解析器本就在，桌面藏在设置备份的通用导入里、安卓只在发现页）：
- 桌面：通讯录入口行「从叠号导入 .maam」、发现页行、我页行，均直达设置备份页顶部新增的「从叠号导入」卡片（专用 .maam 文件选择 + 同步口令字段 + 增量合并确认，走 importMaamConfig）。
- 安卓：通讯录顶部入口行（群聊下方）、添加账号弹窗顶部蓝色按钮，保留发现页行；均走 promptMaamImport。

验证：桌面 npm test 222/222（含 maamImport.test.mjs 解析用例）、typecheck 通过；安卓 check-icons OK。真机未验证。
全渠道 2.3.2 / Android 20302，lockfile 只改顶层两处。未 push/tag。
