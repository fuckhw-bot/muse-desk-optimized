# AI Pro 1.8.8 UI 细节打磨

用户反馈：桌面「编辑朋友」对话框等 UI 细节都要优化。本轮三端全量审计（间距/对齐/字阶/颜色/对比度/按钮/输入框/标签），微信模式、蓝色系。

## 统一规格
- 字阶：对话框标题 17 semibold / 分区 15 semibold / 正文 14 / 标签 13 medium / 辅助 12 tertiary leading-relaxed；11px 仅徽标/kbd。
- 表单：输入框高 40、圆角 10-12、浅灰底+hairline 边框、聚焦蓝边+浅蓝光晕、placeholder tertiary。
- 按钮：标准 40px 胶囊，主按钮蓝底白字、次按钮透明灰字；紧凑 chip 32-36。
- 间距：对话框页眉 px-6/7 py-5、正文 space-y-5、页边距 16dp（安卓）。

## 编辑朋友（截图重点）
标签与括号说明分层（说明降为 12px 灰字同行/下行，不再挤压换行）；备注/代理两列标签单行对齐；网址预设 chip 定高 24；色板 28→32、选中环改蓝色；头像与名称输入顶对齐；Cookie 说明上移、警告 12px；置顶防休眠/同步登录状态改 iOS 式开关；底栏粘性、保存按钮 40px 胶囊；对话框加宽 520→560。

## 桌面其余
Settings/Toolbox/Broadcast/Notes/Extensions/Tasks/CommandPalette/Sidebar/TitleBar/TabStrip/FindBar/DownloadBar/LockScreen/StagePlaceholder/TheaterBar/SplitBar 全部按规格统一（详见 CHANGELOG）。

## 安卓
对话框主题（浅/深）：12dp 圆角、标题 18sp、正文 15sp、列表 17sp/56dp、按钮 16sp/48dp 主蓝次灰不全大写；未读角标 #D92D20 白字 AA；分割线 0.5dp 统一、顶/底栏补线；消息搜索与取消贴 16dp 页边、好友行时间顶对齐；通讯录/发现/我右距与值-箭头间距统一；聊天标题间距、＋面板顶部圆角；添加朋友搜索框统一 44dp；NAS 表单标签/复选框统一；输入框焦点蓝描边。

## 未验证
真机/桌面截图视觉确认（对话框新主题观感、开关手感）。

## 额度（1.8.8 追加）
Muse 额度位于设置→通用→用量，经 fetchSubscriptionAction 返回 percentUsed/resetsAt/topupLabel。三端探针在已登录页内：可见文本+相邻行、进度条、local/sessionStorage、用量类接口、muse.ai 动作发现与调用；解析剩余%/已用%/重置时间/附加额度，缓存+时间戳，5 分钟节流。

## NAS 根页面（1.8.8 追加）
GET / 免令牌状态/设置页；/sync 与 /proxy/* 仍令牌鉴权；首次运行生成令牌引导。
