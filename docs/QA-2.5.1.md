# QA 2.5.1

叠号 v0.9.3（2026-12-18 发布，main `d785cbc`）对标，小版：
移动端群聊本轮状态条折叠汇总 + macOS 红绿灯标题栏修复。

## 抄入并优化

- **群聊本轮状态汇总**：桌面群聊弹窗结果区顶部新增可折叠汇总条
  「本轮 done/total · N 进行中 · N 受阻」（纯函数
  `lib/groupRound.ts`，单测覆盖），点按折叠/展开逐账号行；
  安卓群聊结果标题同口径汇总，另分「待手动发送」与「受阻」。
  NOTICE 已署名（Apache-2.0）。

## 未抄（及原因）

- macOS 红绿灯标题栏 frame 修复：Tauri 原生层专属，Electron
  hiddenInset 由系统处理，无对应物。
- 本轮 diff 无额度/图标修复；**不宣称额度/图标已修**。

## 验证

- 桌面 `npm test` 全过（新增 groupRound 用例），
  `npm run typecheck` 通过。
- 安卓全源码 javac 通过，PureLogicTest ALL PASS，
  `check-icons.sh` OK。
- 入口回归：「从叠号导入」入口仍在，群聊入口未动。
- 全渠道 2.5.1 / Android versionCode 20501。

## 未真机验证

群聊汇总条真机观感、老账号额度、安卓启动器图标、名称自动
刷新、双向导入免重登、叠号导入入口。
