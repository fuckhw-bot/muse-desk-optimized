# AI Pro 1.8.2 完整性审计（双端逐屏）

用户反馈「有些图标缺失」「不要半拉子工程，一次性做完」后执行的完整性审计：
每一屏/行/cell/菜单/弹窗查缺图标、死按钮、占位文案、缩进对齐、不一致状态、未完成入口，
全部修复后才发版。两轮迭代（审计修复 → 复跑构建/测试/图标回归检查）。

## 图标缺失根因

安卓 19 个旧矢量图标 XML 用了 SVG 语法 `d="..."` 而非 Android 的
`android:pathData="..."`，aapt2 不报错、运行时渲染为空：
ic_person / ic_shield / ic_folder / ic_refresh（截图中设置中心第一组+保活上限）、
ic_camera / ic_file / ic_filter / ic_group / ic_image / ic_info / ic_mic /
ic_person_add / ic_plus_circle / ic_puzzle / ic_search / ic_smile / ic_tag /
ic_theater / ic_update。全部修正，并新增 `android/check-icons.sh` 回归检查接入 CI，
同类错误再出现 CI 直接失败。头像同步经用户真机截图确认正常（Muse 5 头像已显示）。

## 逐屏清单

- 安卓：[COMPLETENESS-AUDIT-ANDROID.md](COMPLETENESS-AUDIT-ANDROID.md)
- 桌面/mac：[COMPLETENESS-AUDIT-DESKTOP.md](COMPLETENESS-AUDIT-DESKTOP.md)

## 代表性修复（审计新发现，非用户报告项）

安卓：双账号剧场占位入口→真接力；账号管理假入口→真列表；备份提醒与加密备份重复→独立设置；
清除登录无确认→危险色+确认；搜索图标死按钮→弹键盘；群发成功假 toast→JS 回调计数；
笔记本未保存静默丢稿→确认；对比度多处不达 AA→全修；emoji/单字图标清零。

桌面：设置反馈只在通用页可见→全局反馈条；外观页默认网址无保存按钮；完整环境备份 macOS
写死 powershell 必挂→分平台；折叠图标轨死按钮；弹窗开着快捷键穿透；10 个弹窗无
Esc/焦点陷阱→统一 useModalA11y；21 平台图标撞车→各异；旧品牌残留清零。

## 验证

- 安卓：check-icons OK、统一发布签名构建、badging 1.8.2/10802、apksigner v2+v3、PureLogicTest 全过
- 桌面：typecheck、test 46/46、build 全过
- 未验证（真机）：剧场接力/输入框聚焦/弹键盘/VPN 跳转、mac ditto 备份/菜单、Win Mica/托盘、深色逐屏观感
