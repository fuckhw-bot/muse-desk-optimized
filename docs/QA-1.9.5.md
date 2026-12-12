# QA 1.9.5

- 版本全渠道 1.9.5 / Android 10905（package.json、gradle、Manifest、APP_VERSION、UpdateManager、fpk manifest/server/cmd、README、CHANGELOG、安卓内嵌更新日志）。

## 图标（用户截图：显示不全/错误）
- 根因：圆弧习语 `M cx,cy m -r,0 a r,r` 中 cy 写成圆底而非圆心，圆超 24 视口被裁。受害：ic_search（y11..25）、ic_plus_circle / ic_minus_circle / ic_info（y12..30）、ic_tab_discover_outline（y8.5..29.5）。采样全部 35 图标几何边界确认，仅此 5 个超视口。
- 风格统一（查已装设计技能 icon_packs / lucide / design_aesthetics）：Lucide 式描边——24 网格、1.8 线宽、圆头圆角、纯轮廓。删除 4 个实心 Material 底栏图标，底栏选中/未选中同字形只变色；通讯录/我/发现轮廓重绘光学边界对齐（约 3.5..20.5）；相机镜头、铃铛舌、存储、群聊边界修正；描边色/线宽全集归一。
- check-icons.sh 新增视口边界守卫（采样路径+半线宽），旧坏图标 fixture 验证可拦截。
- 渲染总览目视：34 图标完整、风格一致。图标在 20/24/28/48dp 容器均为 CENTER_INSIDE/等比，视口内留白 ≥2.5 单位，不裁切。

## 底栏点击动画（用户要求取消）
- 去掉 tab 按压背景、页面 160ms 淡入、选中字重变化；切换即时，选中仅颜色区分。

## 叠号导入入口（手机端）
- 发现页新增「从叠号导入（.maam）」cell，一点直达 promptMaamImport；原 NAS 高级菜单里的重复入口移除（一处一入口）。

## 额度（深挖叠号源码对照）
- 对照 ldjx7/multi-agent-account-manager protocol_muse.rs / protocol_hark.rs / protocol_client.rs 逐项：
  - UA：叠号协议客户端固定桌面 Chrome 136 UA；我们安卓传 WebView 手机 UA、桌面传 Windows Chrome UA，却配硬编码 macOS Chrome 136 sec-ch-ua，矛盾被 WAF 拒（auth/check 403 → 页面探针无信号 → 额度未知）。三端原生请求统一桌面 Chrome 136 UA。
  - 触发：叠号后台对所有账号做轻量协议状态刷新；我们只在打开账号时检测，列表副标题长期「额度未知」。安卓启动 4s 后+回消息页、桌面启动 5s 后+每 15 分钟，后台全账号原生检测（15 分钟节流、顺序执行、未登录无 Cookie 跳过）。
  - 解析：usage state 存在但无百分比/标签时叠号显示「额度充足」，我们返回空。已补；topupRowValueLabel 补齐；Hark meters.harkTokens 形状加回归测试。
  - 诊断：原生详情含 Cookie 个数 + 已试接口:状态码（我→额度检测诊断）。
- 请求头/端点/action id/Cookie 跨域合并与叠号一致（1.9.3 已对齐，本轮复核无差异）。

## 验证
- 安卓 check-icons OK（35，含边界守卫）；PureLogicTest 259 项 ALL PASS（新增额度充足/meters/UA 3 项）；build-manual 统一签名 APK badging 1.9.5/10905，327,454B。
- 桌面 npm test 127/127、tsc --noEmit 通过。
- NAS unittest 25 OK，fpk 构建+verify OK（1.9.5）。

## 真机未验证
- 图标真机观感、底栏无动画手感、发现页导入入口真文件导入。
- 额度真机：后台全检后列表副标题是否出数；若仍未知，我→额度检测诊断看 Cookie 个数与接口状态码（403=WAF/登录失效，401=未登录，200 无信号=解析形状）。
