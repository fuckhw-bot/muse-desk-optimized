import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks, CalendarClock, Camera, Columns2, Download,
  ExternalLink, Heart, LayoutGrid, Lock, MessageSquareQuote, Minimize2,
  MoonStar, NotebookPen, Pin, Plus, RefreshCw, Search, Settings,
  Share2, Sparkles, SunMoon, Users, Wrench, Zap,
} from 'lucide-react';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import type { Account, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import type { ToolboxTab } from './ToolboxModal';
import { useModalA11y } from '../lib/useModalA11y';

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
  icon?: React.ReactNode;
  avatarUrl?: string;
  avatarColor?: Account['color'];
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  accounts: Account[];
  split: SplitState;
  hasFocusedAccount: boolean;
  hasPin: boolean;
  isAlwaysOnTop: boolean;
  onClose: () => void;
  onSelectAccount: (id: string) => void;
  onOpenInSplit: (id: string) => void;
  onAddAccount: () => void;
  onCreateTab: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleMiniMode: () => void;
  onOpenTasks: () => void;
  onOpenExtensions: () => void;
  onPopOutFocused: () => void;
  onLockApp: () => void;
  onHibernateInactive: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  onCheckUpdates: () => void;
  onOpenToolbox?: (tab: ToolboxTab) => void;
  onOpenNotes?: () => void;
  onOpenBroadcast?: () => void;
  onOpenOverview?: () => void;
  onExportConversation?: () => void;
  onScreenshot?: () => void;
  onSummarizePage?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  accounts,
  split,
  hasFocusedAccount,
  hasPin,
  isAlwaysOnTop,
  onClose,
  onSelectAccount,
  onOpenInSplit,
  onAddAccount,
  onCreateTab,
  onToggleAlwaysOnTop,
  onToggleMiniMode,
  onOpenTasks,
  onOpenExtensions,
  onPopOutFocused,
  onLockApp,
  onHibernateInactive,
  onCycleTheme,
  onOpenSettings,
  onCheckUpdates,
  onOpenToolbox,
  onOpenNotes,
  onOpenBroadcast,
  onOpenOverview,
  onExportConversation,
  onScreenshot,
  onSummarizePage,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
    const accountItems: CommandItem[] = accounts.map((acct, i) => ({
      id: `switch-${acct.id}`,
      label: `切换到 ${acct.note?.trim() || acct.name}`,
      sublabel: `${PLATFORM_LABEL[accountPlatform(acct)]} · ${acct.url}`,
      badge: i < 9 ? `${mod}${i + 1}` : undefined,
      avatarUrl: acct.avatarUrl,
      avatarColor: acct.color,
      run: () => onSelectAccount(acct.id),
    }));

    const splitItems: CommandItem[] =
      accounts.length > 1
        ? accounts.map((acct) => ({
            id: `split-${acct.id}`,
            label: `在右侧分屏打开 ${acct.note?.trim() || acct.name}`,
            sublabel: split.enabled ? '替换当前右侧分屏账号' : '与当前账号并排对比',
            icon: <Columns2 className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
            run: () => onOpenInSplit(acct.id),
          }))
        : [];

    const actions: CommandItem[] = [
      ...(hasFocusedAccount
        ? [
            {
              id: 'action-new-tab',
              label: '为当前账号新建子标签页',
              badge: `${mod}T`,
              icon: <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
              run: onCreateTab,
            },
            {
              id: 'action-popout',
              label: '在独立窗口中弹出当前账号（副屏）',
              icon: <ExternalLink className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
              run: onPopOutFocused,
            },
          ]
        : []),
      {
        id: 'action-add',
        label: '添加朋友',
        badge: `${mod}N`,
        icon: <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onAddAccount,
      },
      {
        id: 'action-mini',
        label: '切换桌面迷你伴侣小窗',
        badge: `${mod}M`,
        icon: <Minimize2 className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onToggleMiniMode,
      },
      {
        id: 'action-tasks',
        label: '查看多号预定任务看板',
        icon: <CalendarClock className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onOpenTasks,
      },
      {
        id: 'action-extensions',
        label: '打开技能 & MCP 共享中心',
        icon: <Blocks className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onOpenExtensions,
      },
      {
        id: 'action-top',
        label: isAlwaysOnTop ? '取消窗口置顶' : '将 AI Pro 窗口置顶',
        icon: <Pin className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onToggleAlwaysOnTop,
      },
      ...(hasPin
        ? [
            {
              id: 'action-lock',
              label: '立即锁定应用',
              badge: `${mod}L`,
              icon: <Lock className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
              run: onLockApp,
            },
          ]
        : []),
      {
        id: 'action-hibernate',
        label: '休眠所有后台账号（释放内存）',
        icon: <MoonStar className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onHibernateInactive,
      },
      {
        id: 'action-theme',
        label: '切换浅色纸感 / 深色浓缩 / 跟随系统主题',
        icon: <SunMoon className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onCycleTheme,
      },
      {
        id: 'action-settings',
        label: '打开 AI Pro 设置',
        badge: `${mod},`,
        icon: <Settings className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onOpenSettings,
      },
      {
        id: 'action-check-updates',
        label: '检查软件更新',
        sublabel: '从 GitHub Releases 检查 AI Pro 新版本',
        icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onCheckUpdates,
      },
      ...(onOpenToolbox
        ? [
            { id: 'tb-prompts', label: '提示词库 / 快捷短语 / 剪贴板历史', sublabel: '工具箱', icon: <MessageSquareQuote className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('prompts') },
            { id: 'tb-favorites', label: '收藏夹 / 置顶收藏', sublabel: '工具箱', icon: <Heart className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('favorites') },
            { id: 'tb-export', label: '导出对话 / 截图 / 分享卡片 / 二维码', sublabel: '工具箱', icon: <Share2 className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('export') },
            { id: 'tb-accounts', label: '账号标签分组 / 批量操作 / 健康看板 / 使用统计 / 定时提醒', sublabel: '工具箱', icon: <Users className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('accounts') },
            { id: 'tb-efficiency', label: '阅读模式 / 缩放 / 翻译 / 语言 / 提示音 / 头像框', sublabel: '工具箱', icon: <Zap className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('efficiency') },
            { id: 'tb-system', label: '网络诊断（平台可达性）/ 存储分析 / 自动备份 / 更新日志', sublabel: '工具箱', icon: <Wrench className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: () => onOpenToolbox('system') },
          ]
        : []),
      ...(onOpenNotes
        ? [{ id: 'action-notes', label: '打开笔记本', icon: <NotebookPen className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onOpenNotes }]
        : []),
      ...(onOpenBroadcast
        ? [{ id: 'action-broadcast', label: '群聊编排（多账号并行/接力）', icon: <Users className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onOpenBroadcast }]
        : []),
      ...(onOpenOverview
        ? [{ id: 'action-overview', label: '账号总览', icon: <LayoutGrid className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onOpenOverview }]
        : []),
      ...(hasFocusedAccount && onExportConversation
        ? [{ id: 'action-export-md', label: '导出当前对话为 Markdown', icon: <Download className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onExportConversation }]
        : []),
      ...(hasFocusedAccount && onScreenshot
        ? [{ id: 'action-screenshot', label: '保存当前聊天截图 PNG', icon: <Camera className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onScreenshot }]
        : []),
      ...(hasFocusedAccount && onSummarizePage
        ? [{ id: 'action-summarize', label: '总结当前页面（填入输入框）', icon: <Sparkles className="w-3.5 h-3.5 text-[var(--wf-accent)]" />, run: onSummarizePage }]
        : []),
    ];

    const all = [...accountItems, ...actions, ...splitItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [
    accounts,
    split.enabled,
    query,
    onSelectAccount,
    onOpenInSplit,
    onAddAccount,
    hasFocusedAccount,
    hasPin,
    isAlwaysOnTop,
    onCreateTab,
    onToggleAlwaysOnTop,
    onToggleMiniMode,
    onOpenTasks,
    onOpenExtensions,
    onPopOutFocused,
    onLockApp,
    onHibernateInactive,
    onCycleTheme,
    onOpenSettings,
    onCheckUpdates,
    onOpenToolbox,
    onOpenNotes,
    onOpenBroadcast,
    onOpenOverview,
    onExportConversation,
    onScreenshot,
    onSummarizePage,
  ]);

  if (!open) return null;

  const clampedIdx = Math.min(selectedIndex, Math.max(0, items.length - 1));

  const executeItem = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="命令面板" tabIndex={-1} className="w-full max-w-[520px] rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-4 h-14 border-b border-[var(--wf-hairline)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[var(--wf-tertiary)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  items.length ? (prev - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(items[clampedIdx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="搜索朋友、切号或执行操作…" aria-label="搜索朋友、切号或执行操作" role="combobox" aria-expanded="true" aria-controls="command-listbox" aria-activedescendant={items[clampedIdx] ? `cmd-${items[clampedIdx].id}` : undefined}
            className="flex-1 bg-transparent text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
          />
          <kbd className="rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-well)] px-1.5 py-0.5 font-sans text-[11px] text-[var(--wf-secondary)]">
            ESC
          </kbd>
        </div>

        <div ref={listRef} id="command-listbox" role="listbox" aria-label="命令" className="wf-scroll max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 flex flex-col items-center text-center">
              <Search className="w-6 h-6 text-[var(--wf-tertiary)]" />
              <p className="mt-3 text-[13px] text-[var(--wf-secondary)]">没有匹配的命令或朋友</p>
              <p className="mt-1 text-[12px] text-[var(--wf-tertiary)]">换个关键词，或按 Esc 关闭</p>
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id} id={`cmd-${item.id}`}
                type="button" tabIndex={-1}
                role="option" aria-selected={idx === clampedIdx}
                ref={idx === clampedIdx ? (el) => { el?.scrollIntoView({ block: 'nearest' }); } : undefined}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => executeItem(item)}
                className={`w-full min-h-[52px] px-3 py-2 rounded-[8px] flex items-center justify-between gap-2 text-left transition-colors ${
                  idx === clampedIdx
                    ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-ink)]'
                    : 'text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-[8px] bg-[var(--wf-well)] flex items-center justify-center shrink-0 overflow-hidden">
                    {item.avatarUrl ? (
                      <img src={item.avatarUrl} alt="" className="w-8 h-8 object-cover" />
                    ) : item.avatarColor ? (
                      <DefaultMuseAvatar color={item.avatarColor} size={32} className="rounded-[8px]" />
                    ) : (
                      item.icon
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[var(--wf-ink)] truncate">
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="text-[12px] text-[var(--wf-tertiary)] truncate">
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                </div>

                {item.badge && (
                  <kbd className="shrink-0 ml-auto rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-well)] px-1.5 py-0.5 font-sans text-[11px] tabular-nums text-[var(--wf-secondary)]">
                    {item.badge}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
        <div className="px-4 py-2 border-t border-[var(--wf-hairline)] flex items-center gap-4 text-[11px] text-[var(--wf-tertiary)]">
          <span>↑↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span>
          <span className="ml-auto tabular-nums">{items.length} 项</span>
        </div>
      </div>
    </div>
  );
};
