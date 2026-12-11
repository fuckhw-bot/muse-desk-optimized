import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  Blocks,
  CalendarClock,
  ChevronRight,
  Clock,
  Columns2,
  Compass,
  MessageCircle,
  Moon,
  MoonStar,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star,
  Sun,
  SunMoon,
  Tag,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { DESIGN_TOKENS } from '../theme/tokens';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import type {
  Account,
  AccountPlatform,
  AccountRuntimeState,
  SplitState,
  ThemeMode,
} from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface SidebarProps {
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  activeAccountId: string | null;
  split: SplitState;
  collapsed: boolean;
  theme: ThemeMode;
  totalMemoryMB: number;
  hasUpdateAvailable: boolean;
  onSelectAccount: (id: string) => void;
  onOpenInSplit: (id: string) => void;
  onReorderAccounts: (orderedIds: string[]) => void;
  onAddAccount: () => void;
  onHibernateInactive: () => void;
  onSetTheme: (mode: ThemeMode) => void;
  onOpenSettings: () => void;
  onOpenTasks?: () => void;
  onOpenExtensions?: () => void;
  onOpenCommandPalette?: () => void;
  onCheckUpdates?: () => void;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** WeChat conversation-list time: HH:mm today / 昨天 / 周X within a week / M月D日. */
export function wechatTimeLabel(ts: number, now = Date.now()): string {
  if (!ts) return '';
  const d = new Date(ts);
  const startOfDay = (t: number) => {
    const x = new Date(t);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
  };
  const dayDiff = Math.round((startOfDay(now) - startOfDay(ts)) / 86400000);
  if (dayDiff <= 0) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  if (dayDiff === 1) return '昨天';
  if (dayDiff < 7) return `周${'日一二三四五六'[d.getDay()]}`;
  if (d.getFullYear() === new Date(now).getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

type ListView = 'messages' | 'contacts' | 'discover' | 'me';
const GROUP_ORDER: AccountPlatform[] = ['muse', 'hark', 'custom'];
const GROUP_LABEL: Record<AccountPlatform, string> = {
  muse: 'Muse 好友',
  hark: 'Hark 好友',
  custom: '自定义好友',
};
const GROUP_INDEX: Record<string, string> = { pinned: '★', muse: 'M', hark: 'H', custom: '自' };

export const Sidebar: React.FC<SidebarProps> = ({
  accounts, runtime, activeAccountId, split, collapsed, theme,
  totalMemoryMB, hasUpdateAvailable,
  onSelectAccount, onOpenInSplit, onReorderAccounts, onAddAccount,
  onHibernateInactive, onSetTheme, onOpenSettings, onOpenTasks, onOpenExtensions,
  onOpenCommandPalette, onCheckUpdates,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | AccountPlatform>('all');
  const [view, setView] = useState<ListView>('messages');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const hasCooldown = accounts.some((a) => typeof a.cooldownUntil === 'number' && a.cooldownUntil > now);
  useEffect(() => {
    if (!hasCooldown) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasCooldown]);

  const isOnline = (a: Account) => {
    const st = runtime[a.id]?.status;
    return st === 'active' || st === 'loading';
  };
  const activeCount = accounts.filter(isOnline).length;
  const activeAccount = accounts.find((a) => a.id === activeAccountId) ?? null;

  const visibleAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (platformFilter !== 'all' && accountPlatform(a) !== platformFilter) return false;
      if (!q) return true;
      return [a.name, a.note, extractHost(a.url), PLATFORM_LABEL[accountPlatform(a)]]
        .join(' ').toLowerCase().includes(q);
    });
  }, [accounts, query, platformFilter]);

  // WeChat message order: pinned first, then most recently active.
  const messageOrder = useMemo(() => {
    return [...visibleAccounts].sort((x, y) => {
      if (x.pinned !== y.pinned) return x.pinned ? -1 : 1;
      const lx = runtime[x.id]?.lastActiveAt ?? 0;
      const ly = runtime[y.id]?.lastActiveAt ?? 0;
      if (lx !== ly) return ly - lx;
      return accounts.indexOf(x) - accounts.indexOf(y);
    });
  }, [visibleAccounts, runtime, accounts]);

  const pinned = visibleAccounts.filter((a) => a.pinned);
  const unpinned = visibleAccounts.filter((a) => !a.pinned);

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const ids = accounts.map((a) => a.id);
    const fromIdx = ids.indexOf(dragId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, dragId);
      onReorderAccounts(ids);
    }
    setDragId(null); setDragOverId(null);
  };

  const cycleTheme = () =>
    onSetTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light');
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : SunMoon;

  const scrollToGroup = (key: string) => {
    const el = groupRefs.current[key];
    const scroller = listScrollRef.current;
    if (el && scroller) {
      scroller.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
    }
  };

  const renderRow = (acct: Account) => {
    const index = accounts.indexOf(acct);
    const rt = runtime[acct.id];
    const platform = accountPlatform(acct);
    const badge = DESIGN_TOKENS.platformBadge[platform];
    const isPrimary = split.enabled ? split.primaryId === acct.id : activeAccountId === acct.id;
    const isSecondary = split.enabled && split.secondaryId === acct.id;
    const isSelected = isPrimary || isSecondary;
    const displayName = acct.note?.trim() ? acct.note : acct.name;
    const cooling = acct.cooldownUntil && acct.cooldownUntil > now;
    const anomaly = rt?.authExpired
      ? '登录已过期，需重新登录'
      : rt?.status === 'error'
        ? '连接异常'
        : cooling
          ? `冷却中 ${formatRemaining(acct.cooldownUntil! - now)}`
          : null;
    const statusText = isOnline(acct) ? '在线' : '待机';
    const preview = acct.note?.trim()
      ? `${acct.name} · ${extractHost(rt?.currentUrl || acct.url)}`
      : extractHost(rt?.currentUrl || acct.url);
    const subtitle = anomaly ?? (rt?.profileSyncing && !acct.avatarUrl ? '正在同步形象…' : `${statusText} · ${preview}`);
    const statusColor =
      rt?.status === 'active' ? 'var(--wf-wechat)'
      : rt?.status === 'loading' ? '#C8641E'
      : rt?.status === 'error' || rt?.authExpired ? '#E08A2E'
      : '#B9B2A2';

    return (
      <div key={acct.id}>
        <div
          draggable
          onDragStart={() => setDragId(acct.id)}
          onDragOver={(e) => { e.preventDefault(); if (dragOverId !== acct.id) setDragOverId(acct.id); }}
          onDragLeave={() => { if (dragOverId === acct.id) setDragOverId(null); }}
          onDrop={() => handleDrop(acct.id)}
          onDragEnd={() => { setDragId(null); setDragOverId(null); }}
          onClick={() => onSelectAccount(acct.id)}
          onContextMenu={(e) => { e.preventDefault(); window.museDesk.showAccountContextMenu(acct.id); }}
          title={`${displayName}${index < 9 ? ` (Ctrl+${index + 1})` : ''} · 右键：备注 / 置顶 / 更多`}
          className={`group relative flex items-center gap-3 min-h-[64px] px-4 py-3 cursor-pointer transition-colors duration-150 ${
            isSelected
              ? 'bg-[var(--wf-list-selected)]'
              : acct.pinned
                ? 'bg-[var(--wf-pinned)] hover:bg-[var(--wf-list-hover)]'
                : 'hover:bg-[var(--wf-list-hover)]'
          } ${dragOverId === acct.id ? 'ring-2 ring-inset ring-[var(--wf-accent)]/50' : ''}`}
        >
          <div className="relative shrink-0">
            {acct.avatarUrl ? (
              <img src={acct.avatarUrl} alt={displayName}
                className="w-11 h-11 rounded-[8px] object-cover bg-[var(--wf-well)]" />
            ) : (
              <DefaultMuseAvatar color={acct.color} size={44} className="rounded-[8px]" />
            )}
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[var(--wf-list)] ${rt?.status === 'loading' ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: statusColor }}
              title={anomaly ?? statusText}
            />
            {rt?.hasUnread && !acct.muted && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--wf-flag)] ring-2 ring-[var(--wf-list)]" title="有新消息" />
            )}
            {rt?.hasUnread && acct.muted && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--wf-tertiary)] ring-2 ring-[var(--wf-list)]" title="免打扰 · 有新消息" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-medium leading-snug text-[var(--wf-ink)] truncate">
                {displayName}
              </span>
              {acct.pinned && <Star className="w-3.5 h-3.5 shrink-0 fill-[#E0A526] text-[#E0A526]" aria-label="置顶星标朋友" />}
            </div>
            <div className={`mt-0.5 flex items-center gap-1 text-[12.5px] leading-snug truncate ${anomaly ? 'text-[#B96A1B]' : 'text-[var(--wf-secondary)]'}`}>
              {anomaly && (cooling
                ? <Clock className="w-3 h-3 shrink-0" />
                : <AlertTriangle className="w-3 h-3 shrink-0" />)}
              <span className="truncate">{subtitle}</span>
            </div>
          </div>

          {/* WeChat right column: time on top, badge / mute below */}
          <div className="shrink-0 flex flex-col items-end gap-1.5 group-hover:invisible">
            <span className="text-[11px] tabular-nums text-[var(--wf-tertiary)]">
              {wechatTimeLabel(rt?.lastActiveAt ?? 0, now) ||
                (isPrimary && split.enabled ? '左屏' : isSecondary ? '右屏' : '')}
            </span>
            <span className="flex items-center gap-1">
              {acct.muted && <BellOff className="w-3.5 h-3.5 text-[var(--wf-tertiary)]" aria-label="消息免打扰" />}
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none"
                style={{ color: badge.fg, backgroundColor: badge.bg }}>
                {PLATFORM_LABEL[platform]}
              </span>
            </span>
          </div>

          <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-1">
            {accounts.length > 1 && !isSecondary && (
              <button type="button" title="在右侧分屏打开"
                onClick={(e) => { e.stopPropagation(); onOpenInSplit(acct.id); }}
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-accent)]">
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" title="更多操作（备注 / 置顶 / 删除）"
              onClick={(e) => { e.stopPropagation(); window.museDesk.showAccountContextMenu(acct.id); }}
              className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="ml-[72px] h-px bg-[var(--wf-hairline)]/70" aria-hidden="true" />
      </div>
    );
  };

  const renderGroup = (key: string, label: string, list: Account[], showOnline = true) => {
    if (list.length === 0) return null;
    const isCollapsedGroup = collapsedGroups[key];
    const online = list.filter(isOnline).length;
    return (
      <div key={key} ref={(el) => { groupRefs.current[key] = el; }}>
        <button type="button"
          onClick={() => setCollapsedGroups((s) => ({ ...s, [key]: !s[key] }))}
          className="w-full flex items-center gap-1.5 px-4 pt-4 pb-2 text-left text-[12px] font-medium text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
          <span className="text-[var(--wf-tertiary)]">{GROUP_INDEX[key] ?? ''}</span>
          <span>{label}</span>
          <span className="tabular-nums text-[var(--wf-tertiary)]">
            {showOnline ? `${online}/${list.length} 在线` : list.length}
          </span>
          <ChevronRight className={`ml-auto w-3.5 h-3.5 text-[var(--wf-tertiary)] transition-transform duration-150 ${isCollapsedGroup ? '' : 'rotate-90'}`} />
        </button>
        {!isCollapsedGroup && list.map(renderRow)}
      </div>
    );
  };

  /** WeChat contacts entry row: colored rounded-square icon + label. */
  const entryRow = (label: string, Icon: typeof Users, color: string, onClick: () => void, value?: string) => (
    <button key={label} type="button" onClick={onClick}
      className="w-full flex items-center gap-3 min-h-[56px] px-4 text-left hover:bg-[var(--wf-list-hover)] transition-colors">
      <span className="w-10 h-10 shrink-0 rounded-[8px] flex items-center justify-center text-white" style={{ backgroundColor: color }}>
        <Icon className="w-5 h-5" />
      </span>
      <span className="flex-1 min-w-0 text-[15px] text-[var(--wf-ink)] truncate">{label}</span>
      {value && <span className="text-[12px] tabular-nums text-[var(--wf-tertiary)]">{value}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wf-tertiary)]" />
    </button>
  );

  const cellRow = (label: string, Icon: typeof Users, color: string, onClick: () => void, value?: string) => (
    <button key={label} type="button" onClick={onClick}
      className="w-full flex items-center gap-3 min-h-[56px] px-4 text-left bg-[var(--wf-list)] hover:bg-[var(--wf-list-hover)] transition-colors">
      <Icon className="w-6 h-6 shrink-0" style={{ color }} />
      <span className="flex-1 min-w-0 text-[15px] text-[var(--wf-ink)] truncate">{label}</span>
      {value && <span className="text-[12.5px] tabular-nums text-[var(--wf-tertiary)]">{value}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wf-tertiary)]" />
    </button>
  );

  const railButton = (
    label: string, Icon: typeof Users, active: boolean, onClick: () => void, badgeDot = false,
  ) => (
    <button key={label} type="button" onClick={onClick} title={label}
      className={`relative w-11 flex flex-col items-center gap-1 py-2 rounded-[12px] text-[10.5px] transition-colors ${
        active ? 'bg-white/15 text-[var(--wf-rail-ink)] font-medium' : 'text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-white/10'
      }`}>
      {active && <span className="absolute -left-[10px] top-2 bottom-2 w-[3px] rounded-full bg-[var(--wf-wechat)]" aria-hidden="true" />}
      <Icon className="w-5 h-5" style={active ? { color: 'var(--wf-wechat)' } : undefined} />
      <span>{label}</span>
      {badgeDot && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-[var(--wf-flag)]" />}
    </button>
  );

  const rail = (
    <div className={`shrink-0 flex flex-col items-center py-4 rounded-[16px] bg-[var(--wf-rail)] ${collapsed ? 'w-[76px]' : 'w-16'}`}>
      <div className="w-10 h-10 rounded-[10px] bg-[var(--wf-wechat)] text-white font-editorial text-[18px] flex items-center justify-center" title="MH 多开">
        M
      </div>
      <nav className="mt-6 flex flex-col items-center gap-2" aria-label="主导航">
        {railButton('消息', MessageCircle, !collapsed && view === 'messages', () => setView('messages'))}
        {railButton('通讯录', Users, !collapsed && view === 'contacts', () => setView('contacts'))}
        {railButton('发现', Compass, !collapsed && view === 'discover', () => setView('discover'))}
        {railButton('我的', User, !collapsed && view === 'me', () => setView('me'), hasUpdateAvailable)}
      </nav>

      {collapsed && (
        <div className="mt-4 flex-1 min-h-0 w-full overflow-y-auto flex flex-col items-center gap-2 px-2">
          {accounts.map((acct) => {
            const selected = activeAccountId === acct.id || (split.enabled && (split.primaryId === acct.id || split.secondaryId === acct.id));
            return (
              <button key={acct.id} type="button" onClick={() => onSelectAccount(acct.id)}
                onContextMenu={(e) => { e.preventDefault(); window.museDesk.showAccountContextMenu(acct.id); }}
                title={acct.note?.trim() || acct.name}
                className={`relative shrink-0 rounded-[10px] p-0.5 ${selected ? 'ring-2 ring-[var(--wf-wechat)]' : ''}`}>
                {acct.avatarUrl
                  ? <img src={acct.avatarUrl} alt={acct.name} className="w-11 h-11 rounded-[8px] object-cover" />
                  : <DefaultMuseAvatar color={acct.color} size={44} className="rounded-[8px]" />}
                {runtime[acct.id]?.hasUnread && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--wf-flag)]" />
                )}
              </button>
            );
          })}
          <button type="button" onClick={onAddAccount} title="添加朋友"
            className="shrink-0 w-11 h-11 rounded-[10px] flex items-center justify-center text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-white/10">
            <Plus className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className={`${collapsed ? '' : 'mt-auto'} flex flex-col items-center gap-2 pt-4`}>
        <button type="button" onClick={cycleTheme}
          title={theme === 'light' ? '浅色（点击切换）' : theme === 'dark' ? '深色（点击切换）' : '跟随系统（点击切换）'}
          className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-white/10">
          <ThemeIcon className="w-5 h-5" />
        </button>
        {railButton('设置', Settings, false, onOpenSettings, hasUpdateAvailable)}
      </div>
    </div>
  );

  if (collapsed) {
    return <aside className="shrink-0 flex transition-[width] duration-200 ease-out">{rail}</aside>;
  }

  const viewTitle = view === 'messages' ? '消息' : view === 'contacts' ? '通讯录' : view === 'discover' ? '发现' : '我的';

  const plusMenuItems: { label: string; Icon: typeof Users; action: () => void }[] = [
    {
      label: '双账号分屏', Icon: Columns2,
      action: () => {
        const other = accounts.find((a) => a.id !== activeAccountId);
        if (other) onOpenInSplit(other.id);
      },
    },
    { label: '添加朋友', Icon: UserPlus, action: onAddAccount },
    ...(onOpenCommandPalette
      ? [{ label: '搜一搜', Icon: Search, action: onOpenCommandPalette }]
      : []),
    ...(onCheckUpdates
      ? [{ label: '检查更新', Icon: RefreshCw, action: onCheckUpdates }]
      : []),
  ];

  const discoverGrid: { label: string; Icon: typeof Users; color: string; action: () => void }[] = [
    ...(onOpenExtensions ? [{ label: '技能 · MCP', Icon: Blocks, color: '#2AB7A9', action: onOpenExtensions }] : []),
    ...(onOpenTasks ? [{ label: '日程任务', Icon: CalendarClock, color: '#E07856', action: onOpenTasks }] : []),
    ...(onOpenCommandPalette ? [{ label: '搜一搜', Icon: Search, color: '#4C8DFF', action: onOpenCommandPalette }] : []),
    { label: '添加朋友', Icon: UserPlus, color: '#F5A623', action: onAddAccount },
  ];

  return (
    <aside className="shrink-0 flex gap-3 transition-[width] duration-200 ease-out">
      {rail}

      <div className="relative w-[288px] shrink-0 flex flex-col min-h-0 rounded-[16px] bg-[var(--wf-list)] border border-[var(--wf-hairline)] overflow-hidden">
        {/* WeChat top bar: centered title, search + ⊕ at right */}
        <div className="relative px-4 pt-4 pb-3">
          <div className="flex items-center justify-between min-h-[36px]">
            <span className="w-[72px] text-[12px] tabular-nums text-[var(--wf-secondary)]">
              {view === 'messages' || view === 'contacts' ? `${activeCount}/${accounts.length} 在线` : ''}
            </span>
            <h1 className="absolute left-1/2 -translate-x-1/2 font-editorial text-[18px] leading-tight text-[var(--wf-ink)]">
              {viewTitle}
            </h1>
            <span className="w-[72px] flex items-center justify-end gap-1">
              {(view === 'messages' || view === 'contacts') && (
                <button type="button" title="搜索朋友"
                  onClick={() => document.getElementById('mh-friend-search')?.focus()}
                  className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                  <Search className="w-5 h-5" />
                </button>
              )}
              <span className="relative">
                <button type="button" onClick={() => setPlusOpen((v) => !v)}
                  title="更多" aria-haspopup="menu" aria-expanded={plusOpen}
                  className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                  <Plus className="w-5 h-5" />
                </button>
                {plusOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setPlusOpen(false)} />
                    <div role="menu"
                      className="wf-menu-pop absolute right-0 top-11 z-50 w-[168px] rounded-[10px] bg-[#3A3A3A] text-white shadow-[0_8px_28px_rgba(0,0,0,0.35)] py-1.5">
                      <span className="absolute -top-[5px] right-4 w-2.5 h-2.5 rotate-45 bg-[#3A3A3A]" aria-hidden="true" />
                      {plusMenuItems.map((item, i) => (
                        <div key={item.label}>
                          {i > 0 && <div className="ml-[52px] h-px bg-white/10" aria-hidden="true" />}
                          <button type="button" role="menuitem"
                            onClick={() => { setPlusOpen(false); item.action(); }}
                            className="w-full h-[52px] px-4 flex items-center gap-3 text-[15px] text-left hover:bg-white/10 transition-colors">
                            <item.Icon className="w-5 h-5 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </span>
            </span>
          </div>

          {(view === 'messages' || view === 'contacts') && (
            <>
              <label className="mt-3 flex items-center gap-2 h-10 px-3 rounded-[10px] bg-[var(--wf-well)]/80 text-[var(--wf-tertiary)] focus-within:ring-2 focus-within:ring-[var(--wf-primary)]/40">
                <Search className="w-4 h-4 shrink-0" />
                <input id="mh-friend-search" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索" aria-label="搜索朋友"
                  className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
              </label>
              {accounts.length > 1 && (
                <div className="mt-3 grid grid-cols-4 gap-0.5 p-0.5 rounded-full bg-[var(--wf-well)]">
                  {([
                    { id: 'all', label: '全部' },
                    { id: 'muse', label: 'Muse' },
                    { id: 'hark', label: 'Hark' },
                    { id: 'custom', label: '自定义' },
                  ] as const).map((item) => (
                    <button key={item.id} type="button" onClick={() => setPlatformFilter(item.id)}
                      className={`h-8 rounded-full text-[12px] font-medium transition-colors ${
                        platformFilter === item.id
                          ? 'bg-[var(--wf-list)] text-[var(--wf-ink)] shadow-2xs'
                          : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                      }`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div key={view} className="wf-view-enter flex-1 min-h-0 overflow-y-auto pb-2 relative" ref={listScrollRef}>
          {view === 'discover' && (
            <div className="pb-4">
              <div className="mx-4 grid grid-cols-4 gap-2">
                {discoverGrid.map((item) => (
                  <button key={item.label} type="button" onClick={item.action}
                    className="flex flex-col items-center gap-2 py-3 rounded-[14px] bg-[var(--wf-well)]/60 hover:bg-[var(--wf-well)] transition-colors">
                    <span className="w-11 h-11 rounded-[12px] flex items-center justify-center text-white" style={{ backgroundColor: item.color }}>
                      <item.Icon className="w-5 h-5" />
                    </span>
                    <span className="text-[11.5px] text-[var(--wf-ink)]">{item.label}</span>
                  </button>
                ))}
              </div>
              <div className="mt-4">
                {onOpenExtensions && cellRow('技能 · MCP 共享中心', Blocks, '#2AB7A9', onOpenExtensions)}
                {onOpenTasks && cellRow('多号日程任务', CalendarClock, '#E07856', onOpenTasks)}
                {cellRow('双账号分屏剧场', Columns2, '#1677FF', () => {
                  const other = accounts.find((a) => a.id !== activeAccountId);
                  if (other) onOpenInSplit(other.id);
                })}
                {cellRow('添加朋友', UserPlus, '#F5A623', onAddAccount)}
              </div>
              <p className="px-4 pt-4 text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                发现页收纳低频工具，消息与通讯录保持干净——和微信把公域功能收进「发现」一个道理。
              </p>
            </div>
          )}

          {view === 'me' && (
            <div className="pb-4">
              {/* WeChat profile header: avatar + name + ID + status pill */}
              <div className="px-5 pt-2 pb-5 flex items-start gap-4">
                {activeAccount?.avatarUrl ? (
                  <img src={activeAccount.avatarUrl} alt={activeAccount.name}
                    className="w-16 h-16 rounded-[10px] object-cover bg-[var(--wf-well)]" />
                ) : activeAccount ? (
                  <DefaultMuseAvatar color={activeAccount.color} size={64} className="rounded-[10px]" />
                ) : (
                  <span className="w-16 h-16 rounded-[10px] bg-[var(--wf-wechat)] text-white font-editorial text-[28px] flex items-center justify-center">M</span>
                )}
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-[20px] font-medium leading-tight text-[var(--wf-ink)] truncate">
                    {activeAccount ? (activeAccount.note?.trim() || activeAccount.name) : 'MH 多开'}
                  </p>
                  <p className="mt-1.5 text-[13px] text-[var(--wf-secondary)] truncate">
                    {activeAccount
                      ? `${PLATFORM_LABEL[accountPlatform(activeAccount)]} · ${extractHost(activeAccount.url)}`
                      : 'Muse / Hark 多账号'}
                  </p>
                  <span className="mt-2.5 inline-flex items-center gap-1 h-7 px-3 rounded-full border border-[var(--wf-border-strong)] text-[12px] text-[var(--wf-secondary)]">
                    <Plus className="w-3.5 h-3.5" />
                    {activeCount > 0 ? `${activeCount} 位朋友在线` : '状态'}
                  </span>
                </div>
                <ChevronRight className="w-5 h-5 mt-6 shrink-0 text-[var(--wf-tertiary)]" />
              </div>

              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('检查更新', RefreshCw, '#1677FF', () => (onCheckUpdates ?? onOpenSettings)(),
                hasUpdateAvailable ? '有新版本' : undefined)}
              {onOpenExtensions && cellRow('技能 · MCP', Blocks, '#2AB7A9', onOpenExtensions)}
              {cellRow('添加朋友', UserPlus, '#F5A623', onAddAccount)}

              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('休眠后台账号', MoonStar, '#8E7CC3', onHibernateInactive,
                totalMemoryMB > 0 ? `${totalMemoryMB} MB` : undefined)}
              {cellRow(theme === 'dark' ? '深色模式' : theme === 'light' ? '浅色模式' : '跟随系统',
                ThemeIcon, '#4C8DFF', cycleTheme)}

              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('设置', Settings, '#4C8DFF', onOpenSettings)}
            </div>
          )}

          {(view === 'messages' || view === 'contacts') && (
            visibleAccounts.length === 0 ? (
              <div className="px-6 py-12 flex flex-col items-center text-center">
                <span className="w-12 h-12 rounded-full bg-[var(--wf-well)] flex items-center justify-center text-[var(--wf-tertiary)]">
                  <Users className="w-6 h-6" />
                </span>
                <p className="mt-4 text-[14px] font-medium text-[var(--wf-ink)]">
                  {accounts.length === 0 ? '还没有朋友' : '没有匹配的朋友'}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--wf-secondary)]">
                  {accounts.length === 0 ? '添加 Muse 或 Hark 账号，像加好友一样开始聊天。' : '换个关键词试试。'}
                </p>
                {accounts.length === 0 && (
                  <button type="button" onClick={onAddAccount}
                    className="wf-press mt-5 h-10 px-5 rounded-full inline-flex items-center gap-2 text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]">
                    <UserPlus className="w-4 h-4" /> 添加朋友
                  </button>
                )}
              </div>
            ) : view === 'contacts' && platformFilter === 'all' ? (
              <>
                {/* WeChat contacts entry rows */}
                {entryRow('新的朋友', UserPlus, '#F5A623', onAddAccount)}
                {entryRow('群聊 · 双账号剧场', Users, '#1677FF', () => {
                  const other = accounts.find((a) => a.id !== activeAccountId);
                  if (other) onOpenInSplit(other.id);
                })}
                {entryRow('标签 · 平台筛选', Tag, '#4C8DFF', () => {
                  const order: ('all' | AccountPlatform)[] = ['all', 'muse', 'hark', 'custom'];
                  setPlatformFilter(order[(order.indexOf(platformFilter) + 1) % order.length]);
                }, platformFilter === 'all' ? '全部' : PLATFORM_LABEL[platformFilter])}
                {onOpenExtensions && entryRow('技能 · MCP', Blocks, '#2AB7A9', onOpenExtensions)}
                {renderGroup('pinned', '星标朋友', pinned)}
                {GROUP_ORDER.map((p) =>
                  renderGroup(p, GROUP_LABEL[p], unpinned.filter((a) => accountPlatform(a) === p)))}
              </>
            ) : (
              <>
                {messageOrder.map(renderRow)}
              </>
            )
          )}
        </div>

        {/* Contacts index rail (WeChat alphabet rail, platform edition) */}
        {view === 'contacts' && platformFilter === 'all' && visibleAccounts.length > 0 && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-1 py-2">
            {['pinned', ...GROUP_ORDER].map((key) => (
              <button key={key} type="button" onClick={() => scrollToGroup(key)}
                title={key === 'pinned' ? '星标朋友' : GROUP_LABEL[key as AccountPlatform]}
                className="w-5 h-5 rounded-full text-[10px] font-medium text-[var(--wf-tertiary)] hover:text-white hover:bg-[var(--wf-wechat)] transition-colors flex items-center justify-center">
                {GROUP_INDEX[key]}
              </button>
            ))}
          </div>
        )}

        {/* Bottom dock: one primary + one quiet icon row (messages/contacts only) */}
        {(view === 'messages' || view === 'contacts') && (
          <div className="px-4 pt-3 pb-4 border-t border-[var(--wf-hairline)]">
            <button type="button" onClick={onAddAccount}
              title="添加朋友：选择 Muse / Hark 后登录 (Ctrl+N)"
              className="wf-press w-full h-11 rounded-[12px] flex items-center justify-center gap-2 text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]">
              <UserPlus className="w-4.5 h-4.5" />
              <span>添加朋友</span>
            </button>
            <div className="mt-2 flex items-center justify-between">
              <button type="button" onClick={cycleTheme} title="切换主题（浅色 / 深色 / 跟随系统）"
                className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                <ThemeIcon className="w-4.5 h-4.5" />
              </button>
              <button type="button" onClick={onHibernateInactive}
                title={`休眠后台账号${totalMemoryMB > 0 ? `（当前占用 ${totalMemoryMB} MB）` : ''}`}
                className="wf-press h-9 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11.5px] tabular-nums text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                <MoonStar className="w-4 h-4 text-[var(--wf-accent)]" />
                <span>{totalMemoryMB > 0 ? `${totalMemoryMB} MB` : '休眠后台'}</span>
              </button>
              <button type="button" onClick={onOpenSettings}
                title={hasUpdateAvailable ? '发现新版本，点击前往设置更新 (Ctrl+,)' : '设置 (Ctrl+,)'}
                className="wf-press relative w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                <Settings className="w-4.5 h-4.5" />
                {hasUpdateAvailable && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--wf-wechat)] ring-2 ring-[var(--wf-list)]" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
