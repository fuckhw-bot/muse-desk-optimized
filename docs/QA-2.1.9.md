# QA 2.1.9

- 额度：页内运行时发现扩到 webpack（webpackChunk_N_E/webpackChunk*），
  等待运行时 5 秒，webpack require 捕获适配 tp.i/A/c，
  collect 合并 require.m；no-runtime/no-ctx 诊断附全局指纹。
  Android 孪生脚本同步。叠号 fresh 分析见 diehao-quota-fresh-2.1.9.md。
- 版本全渠道 2.1.9 / Android 20109；lockfile 只改顶层两处 version。
- 验证：桌面测试 188/188（含新增 webpack 运行时用例）、typecheck 通过。
- 真机未验证：Windows 额度出数与否；若仍未知，诊断将显示
  turbopack:no-runtime-<全局指纹> 或 webpack 路径阶段。
- 未 push/tag。
