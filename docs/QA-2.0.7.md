# QA 2.0.7 — 安卓启动图标
- 前景气泡缩小居中进 adaptive safe zone，圆形/方形裁切不切尾巴。
- 新增 ic_launcher_round（Manifest roundIcon）+ monochrome 主题图标层。
- 旧版 mipmap PNG 全密度重绘：圆角透明边、4x 超采样抗锯齿。
- check-icons OK，统一签名 APK 构建成功 2.0.7/20007。
- 真机未验证：各启动器实际显示。
