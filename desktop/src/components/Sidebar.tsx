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
  Gauge,
  Heart,
  MessageCircle,
  MessageSquareQuote,
  MessagesSquare,
  Moon,
  MoreHorizontal,
  Plus,
  PlusCircle,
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
  Lock,
  Archive,
  Info,
  Layers,
  LayoutGrid,
  NotebookPen,
  Shuffle,
  Share2,
  ShieldCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { PlatformIcon } from './PlatformIcon';
import { DESIGN_TOKENS } from '../theme/tokens';
import { accountPlatform, PLATFORM_LABEL, PLATFORM_REGISTRY, platformDefinition } from '../types';
import type {
  Account,
  AccountPlatform,
  AccountRuntimeState,
  SplitState,
  ThemeMode,
} from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { AVATAR_FRAMES, t, type AvatarFrame, type UiLang } from '../lib/features';
import { loadShellPrefs, PREFS_EVENT } from '../lib/prefs';
import type { ToolboxTab } from './ToolboxModal';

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
  onSetTheme: (mode: ThemeMode) => void;
  onOpenSettings: (section?: string) => void;
  onOpenTasks?: () => void;
  onOpenExtensions?: () => void;
  onOpenCommandPalette?: () => void;
  onSmartSwitch?: () => void;
  onOpenOverview?: () => void;
  onOpenNotes?: () => void;
  onOpenBroadcast?: () => void;
  onOpenToolbox?: (tab: ToolboxTab) => void;
  onExpandSidebar?: () => void;
  hideDiscoverTheater?: boolean;
  hideDiscoverSkills?: boolean;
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
  if (dayDiff === 2) return '前天';
  if (dayDiff < 7) return `周${'日一二三四五六'[d.getDay()]}`;
  if (d.getFullYear() === new Date(now).getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

type ListView = 'messages' | 'contacts' | 'discover' | 'me';
const GROUP_ORDER: AccountPlatform[] = PLATFORM_REGISTRY.map((d) => d.id);
const GROUP_LABEL = Object.fromEntries(PLATFORM_REGISTRY.map((d) => [d.id, `${d.label} 好友`])) as Record<AccountPlatform, string>;


export const Sidebar: React.FC<SidebarProps> = ({
  accounts, runtime, activeAccountId, split, collapsed, theme,
  totalMemoryMB, hasUpdateAvailable,
  onSelectAccount, onOpenInSplit, onReorderAccounts, onAddAccount,
  onSetTheme, onOpenSettings, onOpenTasks, onOpenExtensions,
  onOpenCommandPalette, onSmartSwitch, onOpenOverview, onOpenNotes,
  onOpenBroadcast, onOpenToolbox, onExpandSidebar, hideDiscoverTheater, hideDiscoverSkills,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'intl' | 'cn' | 'custom'>('all');
  const [view, setView] = useState<ListView>('messages');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [lang, setLang] = useState<UiLang>(() => loadShellPrefs().lang);
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>(() => loadShellPrefs().avatarFrame);
  useEffect(() => {
    const onPrefs = () => {
      const p = loadShellPrefs();
      setLang(p.lang);
      setAvatarFrame(p.avatarFrame);
    };
    window.addEventListener(PREFS_EVENT, onPrefs);
    return () => window.removeEventListener(PREFS_EVENT, onPrefs);
  }, []);
  const frameStyle = AVATAR_FRAMES[avatarFrame].style as React.CSSProperties;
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
      if (platformFilter !== 'all' && platformDefinition(accountPlatform(a)).region !== platformFilter) return false;
      if (!q) return true;
      return [a.name, a.note, extractHost(a.url), PLATFORM_LABEL[accountPlatform(a)],
        a.group ?? '', a.memo ?? '', ...(a.tags ?? [])]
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

  const renderRow = (acct: Account, contactsStyle = false) => {
    const index = accounts.indexOf(acct);
    const rt = runtime[acct.id];
    const platform = accountPlatform(acct);
    const badge = platform === 'muse' || platform === 'hark' || platform === 'custom'
      ? DESIGN_TOKENS.platformBadge[platform]
      : { fg: platformDefinition(platform).color, bg: 'var(--wf-well)' };
    const isPrimary = split.enabled ? split.primaryId === acct.id : activeAccountId === acct.id;
    const isSecondary = split.enabled && split.secondaryId === acct.id;
    const isSelected = isPrimary || isSecondary;
    const displayName = acct.note?.trim() ? acct.note : acct.name;
    const cooling = acct.cooldownUntil && acct.cooldownUntil > now;
    const anomaly = rt?.profileSyncState === 'not_logged_in'
      ? '未登录'
      : rt?.needsLogin
      ? '待登录'
      : rt?.authExpired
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
    const subtitle = anomaly ?? (rt?.profileSyncState === 'sync_failed' && !acct.avatarUrl
      ? '形象同步失败，登录后自动重试'
      : rt?.profileSyncState === 'sync_uncertain' && !acct.avatarUrl
      ? '形象待确认，登录后自动重试'
      : rt?.profileSyncing && !acct.avatarUrl ? '正在同步形象…' : `${statusText} · ${preview}`);
    const statusColor =
      rt?.status === 'active' ? 'var(--wf-wechat)'
      : rt?.status === 'loading' ? 'var(--wf-warning)'
      : rt?.status === 'error' || rt?.authExpired || rt?.needsLogin ? 'var(--wf-flag)'
      : 'var(--wf-tertiary)';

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
          className={`group relative flex items-center gap-3 ${contactsStyle ? 'min-h-[60px] py-2' : 'min-h-[70px] py-2.5'} px-4 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--wf-accent)] ${
            isSelected
              ? 'bg-[var(--wf-list-selected)]'
              : acct.pinned
                ? 'bg-[var(--wf-pinned)] hover:bg-[var(--wf-list-hover)]'
                : 'hover:bg-[var(--wf-list-hover)]'
          } ${dragOverId === acct.id ? 'ring-2 ring-inset ring-[var(--wf-accent)]/50' : ''}`}
        >
          <button type="button" onClick={() => onSelectAccount(acct.id)}
            aria-current={isSelected || undefined}
            aria-label={`${displayName} · ${PLATFORM_LABEL[platform]} · ${anomaly ?? statusText}`}
            className="flex flex-1 min-w-0 items-center gap-3 text-left rounded-[8px]">
          <span className="relative shrink-0 block">
            {acct.avatarUrl ? (
              <img src={acct.avatarUrl} alt={displayName} style={frameStyle}
                className={`${contactsStyle ? 'w-10 h-10' : 'w-12 h-12'} rounded-[6px] object-cover bg-[var(--wf-well)]`} />
            ) : (
              <span className="block rounded-[6px]" style={frameStyle}>
                <DefaultMuseAvatar color={acct.color} size={contactsStyle ? 40 : 48} className="rounded-[6px]" />
              </span>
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
          </span>

          <span className="flex-1 min-w-0 block">
            <span className="flex items-center gap-1.5">
              <span className={`text-[16px] leading-snug text-[var(--wf-ink)] truncate ${isSelected ? 'font-medium' : ''}`}>
                {displayName}
              </span>
              {(acct.tags ?? []).slice(0, 2).map((tag) => (
                <span key={tag} className="shrink-0 px-1.5 py-px rounded-full text-[11px] leading-none bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
                  {tag}
                </span>
              ))}
            </span>
            {!contactsStyle && (
            <span className={`mt-0.5 flex items-center gap-1 text-[13px] leading-snug truncate ${anomaly ? 'text-[var(--wf-warning)]' : 'text-[var(--wf-secondary)]'}`}>
              {anomaly && (cooling
                ? <Clock className="w-3 h-3 shrink-0" />
                : <AlertTriangle className="w-3 h-3 shrink-0" />)}
              <span className="truncate">{subtitle}</span>
            </span>
            )}
          </span>
          </button>

          {/* WeChat right column: time on top, badge / mute below */}
          <div className="shrink-0 flex flex-col items-end gap-1.5 group-hover:invisible">
            {!contactsStyle && (
            <span className="text-[12px] tabular-nums text-[var(--wf-tertiary)]">
              {wechatTimeLabel(rt?.lastActiveAt ?? 0, now) ||
                (isPrimary && split.enabled ? '左屏' : isSecondary ? '右屏' : '')}
            </span>
            )}
            <span className="flex items-center gap-1">
              {acct.muted && <BellOff className="w-3.5 h-3.5 text-[var(--wf-tertiary)]" aria-label="消息免打扰" />}
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium leading-none text-[var(--wf-secondary)]"
                style={{ backgroundColor: badge.bg }}>
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: badge.fg }} aria-hidden="true" />
                {PLATFORM_LABEL[platform]}
              </span>
            </span>
          </div>

          <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden group-hover:flex group-focus-within:flex items-center gap-1">
            {accounts.length > 1 && !isSecondary && (
              <button type="button" title="在右侧分屏打开" aria-label={`在右侧分屏打开 ${displayName}`}
                onClick={(e) => { e.stopPropagation(); onOpenInSplit(acct.id); }}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-accent)]">
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" title="更多操作（备注 / 置顶 / 删除）" aria-label={`${displayName} 更多操作`}
              onClick={(e) => { e.stopPropagation(); window.museDesk.showAccountContextMenu(acct.id); }}
              className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className={`${contactsStyle ? 'ml-[68px]' : 'ml-[76px]'} h-px bg-[var(--wf-hairline)]`} aria-hidden="true" />
      </div>
    );
  };

  const renderGroup = (key: string, label: string, list: Account[], showOnline = true) => {
    if (list.length === 0) return null;
    const isCollapsedGroup = collapsedGroups[key];
    const online = list.filter(isOnline).length;
    return (
      <div key={key} ref={(el) => { groupRefs.current[key] = el; }}>
        <button type="button" aria-expanded={!isCollapsedGroup}
          onClick={() => setCollapsedGroups((s) => ({ ...s, [key]: !s[key] }))}
          className="sticky top-0 z-10 w-full flex items-center gap-1.5 h-8 px-4 bg-[var(--wf-canvas)] text-left text-[13px] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
          <span>{label}</span>
          <span className="text-[12px] tabular-nums text-[var(--wf-tertiary)]">
            {showOnline ? `${online}/${list.length} 在线` : list.length}
          </span>
          <ChevronRight className={`ml-auto w-3.5 h-3.5 text-[var(--wf-tertiary)] transition-transform duration-150 ${isCollapsedGroup ? '' : 'rotate-90'}`} />
        </button>
        {!isCollapsedGroup && list.map((a) => renderRow(a, true))}
      </div>
    );
  };

  /** WeChat contacts entry row: colored rounded-square icon + label. */
  const entryRow = (label: string, Icon: typeof Users, color: string, onClick: () => void, value?: string, disabled = false) => (
    <div key={label}>
    <button type="button" onClick={onClick} disabled={disabled}
      className="w-full flex items-center gap-3 min-h-[60px] px-4 text-left hover:bg-[var(--wf-list-hover)] active:bg-[var(--wf-list-selected)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--wf-accent)] disabled:opacity-45 disabled:pointer-events-none">
      <span className="w-10 h-10 shrink-0 rounded-[8px] flex items-center justify-center text-white" style={{ backgroundColor: color }}>
        <Icon className="w-5 h-5" />
      </span>
      <span className="flex-1 min-w-0 text-[15px] text-[var(--wf-ink)] truncate">{label}</span>
      {value && <span className="text-[12px] tabular-nums text-[var(--wf-tertiary)]">{value}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wf-tertiary)]" />
    </button>
    <div className="ml-[68px] h-px bg-[var(--wf-hairline)]" aria-hidden="true" />
    </div>
  );

  const cellRow = (label: string, Icon: typeof Users, color: string, onClick: () => void, value?: string, disabled = false) => (
    <div key={label}>
    <button type="button" onClick={onClick} disabled={disabled}
      className="w-full flex items-center gap-3 min-h-[56px] px-4 text-left bg-[var(--wf-list)] hover:bg-[var(--wf-list-hover)] active:bg-[var(--wf-list-selected)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--wf-accent)] disabled:opacity-45 disabled:pointer-events-none">
      <Icon className="w-6 h-6 shrink-0" style={{ color }} />
      <span className="flex-1 min-w-0 text-[15px] text-[var(--wf-ink)] truncate">{label}</span>
      {value && <span className="text-[14px] tabular-nums text-[var(--wf-tertiary)]">{value}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wf-tertiary)]" />
    </button>
    <div className="ml-[52px] h-px bg-[var(--wf-hairline)]" aria-hidden="true" />
    </div>
  );

  const railButton = (
    label: string, Icon: typeof Users, active: boolean, onClick: () => void, badgeDot = false,
  ) => (
    <button key={label} type="button" onClick={onClick} title={label} aria-label={label}
      aria-current={active || undefined}
      className={`wf-press relative w-11 h-11 flex items-center justify-center rounded-[8px] transition-colors ${
        active ? 'text-[var(--wf-wechat)]' : 'text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-[var(--wf-well-hover)]/60'
      }`}>
      <Icon className="w-[26px] h-[26px]" strokeWidth={active ? 2.2 : 1.9} />
      {badgeDot && <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[var(--wf-flag)]" />}
    </button>
  );

  const rail = (
    <div className="shrink-0 flex flex-col items-center py-4 w-16 bg-[var(--wf-rail)] border-r border-[var(--wf-hairline)]">
      <button type="button" title={activeAccount ? (activeAccount.note?.trim() || activeAccount.name) : 'AI Pro'}
        aria-label="我的" onClick={() => { setView('me'); if (collapsed) onExpandSidebar?.(); }} className="shrink-0 rounded-[6px]">
        {activeAccount?.avatarUrl
          ? <img src={activeAccount.avatarUrl} alt="" className="w-11 h-11 rounded-[6px] object-cover" />
          : activeAccount
            ? <DefaultMuseAvatar color={activeAccount.color} size={44} className="rounded-[6px]" />
            : <span className="w-11 h-11 rounded-[6px] bg-[var(--wf-wechat)] text-white flex items-center justify-center"><Layers className="w-5 h-5" aria-hidden="true" /></span>}
      </button>
      <nav className="mt-6 flex flex-col items-center gap-2" aria-label="主导航">
        {railButton(t(lang, 'messages'), MessageCircle, !collapsed && view === 'messages', () => { setView('messages'); if (collapsed) onExpandSidebar?.(); })}
        {railButton(t(lang, 'contacts'), Users, !collapsed && view === 'contacts', () => { setView('contacts'); if (collapsed) onExpandSidebar?.(); })}
        {railButton(t(lang, 'discover'), Compass, !collapsed && view === 'discover', () => { setView('discover'); if (collapsed) onExpandSidebar?.(); })}
        {railButton(t(lang, 'me'), User, !collapsed && view === 'me', () => { setView('me'); if (collapsed) onExpandSidebar?.(); })}
      </nav>

      {collapsed && (
        <div className="mt-4 flex-1 min-h-0 w-full overflow-y-auto flex flex-col items-center gap-2 px-2">
          {accounts.map((acct) => {
            const selected = activeAccountId === acct.id || (split.enabled && (split.primaryId === acct.id || split.secondaryId === acct.id));
            return (
              <button key={acct.id} type="button" onClick={() => onSelectAccount(acct.id)}
                onContextMenu={(e) => { e.preventDefault(); window.museDesk.showAccountContextMenu(acct.id); }}
                title={acct.note?.trim() || acct.name} aria-label={acct.note?.trim() || acct.name}
                aria-current={selected || undefined}
                className={`relative shrink-0 rounded-[8px] p-0.5 ${selected ? 'ring-2 ring-[var(--wf-wechat)]' : ''}`}>
                {acct.avatarUrl
                  ? <img src={acct.avatarUrl} alt={acct.name} className="w-12 h-12 rounded-[6px] object-cover" />
                  : <DefaultMuseAvatar color={acct.color} size={48} className="rounded-[6px]" />}
                {runtime[acct.id]?.hasUnread && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--wf-flag)]" />
                )}
              </button>
            );
          })}
          <button type="button" onClick={onAddAccount} title="添加朋友" aria-label="添加朋友"
            className="shrink-0 w-11 h-11 rounded-[8px] flex items-center justify-center text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-[var(--wf-list-hover)]">
            <Plus className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className={`${collapsed ? '' : 'mt-auto'} flex flex-col items-center gap-2 pt-4`}>
        <button type="button" onClick={cycleTheme}
          title={theme === 'light' ? '浅色（点击切换）' : theme === 'dark' ? '深色（点击切换）' : '跟随系统（点击切换）'}
          className="wf-press w-11 h-11 rounded-[8px] flex items-center justify-center text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-[var(--wf-well-hover)]/60" aria-label="切换主题">
          <ThemeIcon className="w-[26px] h-[26px]" />
        </button>
        {railButton(t(lang, 'settings'), Settings, false, () => onOpenSettings(), hasUpdateAvailable)}
      </div>
    </div>
  );

  if (collapsed) {
    return <aside className="shrink-0 flex transition-[width] duration-200 ease-out">{rail}</aside>;
  }

  const viewTitle = view === 'messages' ? t(lang, 'messages') : view === 'contacts' ? t(lang, 'contacts') : view === 'discover' ? t(lang, 'discover') : t(lang, 'me');

  const plusMenuItems: { label: string; Icon: typeof Users; action: () => void }[] = [
    ...(onOpenBroadcast
      ? [{ label: '群聊编排', Icon: Users, action: onOpenBroadcast }]
      : []),
    { label: '添加朋友', Icon: UserPlus, action: onAddAccount },

    ...(onOpenCommandPalette
      ? [{ label: '搜一搜', Icon: Search, action: onOpenCommandPalette }]
      : []),
  ];

  const discoverGrid: { label: string; Icon: typeof Users; color: string; action: () => void }[] = [
    ...(!hideDiscoverSkills && onOpenExtensions ? [{ label: '技能 · MCP', Icon: Blocks, color: '#2AB7A9', action: onOpenExtensions }] : []),
    ...(onOpenTasks ? [{ label: '日程任务', Icon: CalendarClock, color: '#E07856', action: onOpenTasks }] : []),
    ...(onOpenNotes ? [{ label: '笔记本', Icon: NotebookPen, color: '#E0A526', action: onOpenNotes }] : []),
    ...(onOpenBroadcast ? [{ label: '群聊编排', Icon: MessagesSquare, color: '#1677FF', action: onOpenBroadcast }] : []),
    ...(onOpenOverview ? [{ label: '账号总览', Icon: LayoutGrid, color: '#4C8DFF', action: onOpenOverview }] : []),
  ];

  return (
    <aside className="shrink-0 flex transition-[width] duration-200 ease-out">
      {rail}

      <div className="relative w-[300px] shrink-0 flex flex-col min-h-0 bg-[var(--wf-list)] border-r border-[var(--wf-hairline)] overflow-hidden">
        {/* WeChat top bar: centered title, search + ⊕ at right */}
        <div className="relative px-4 pt-4 pb-3">
          <div className="flex items-center justify-between min-h-[36px]">
            <span className="w-[72px]" aria-hidden="true" />
            <h1 className="absolute left-1/2 -translate-x-1/2 text-[17px] font-medium leading-tight text-[var(--wf-ink)]">
              {viewTitle}
            </h1>
            <span className="w-[72px] flex items-center justify-end gap-1">
              <span className="relative">
                <button type="button" onClick={() => setPlusOpen((v) => !v)}
                  title="更多" aria-label="更多" aria-haspopup="menu" aria-expanded={plusOpen}
                  onKeyDown={(e) => { if (e.key === 'Escape') setPlusOpen(false); }}
                  className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-ink)] hover:bg-[var(--wf-well)]">
                  <PlusCircle className="w-6 h-6" />
                </button>
                {plusOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setPlusOpen(false)} />
                    <div role="menu"
                      className="wf-menu-pop absolute right-0 top-11 z-50 w-[184px] rounded-[8px] bg-[#3A3A3A] text-white shadow-[0_8px_28px_rgba(0,0,0,0.35)] py-1">
                      <span className="absolute -top-[5px] right-4 w-2.5 h-2.5 rotate-45 bg-[#3A3A3A]" aria-hidden="true" />
                      {plusMenuItems.map((item, i) => (
                        <div key={item.label}>
                          {i > 0 && <div className="ml-[54px] h-px bg-white/10" aria-hidden="true" />}
                          <button type="button" role="menuitem"
                            onClick={() => { setPlusOpen(false); item.action(); }}
                            className="w-full h-[54px] px-4 flex items-center gap-3 text-[16px] text-left hover:bg-white/10 active:bg-white/15 transition-colors focus-visible:outline-white">
                            <item.Icon className="w-[22px] h-[22px] shrink-0" />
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
              <label className="mt-3 flex items-center gap-2 h-9 px-3 rounded-md bg-[var(--wf-well)]/80 text-[var(--wf-tertiary)] focus-within:ring-2 focus-within:ring-[var(--wf-primary)]/40">
                <Search className="w-4 h-4 shrink-0" />
                <input id="friend-search" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(lang, 'search')} aria-label="搜索朋友"
                  onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}
                  className="flex-1 min-w-0 bg-transparent text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] [&::placeholder]:text-center [&::placeholder]:pr-6 outline-none select-text" />
                {query && (
                  <button type="button" aria-label="清除搜索" onClick={() => setQuery('')}
                    className="wf-press shrink-0 w-6 h-6 -mr-1 rounded-full flex items-center justify-center bg-[var(--wf-border-strong)]/60 text-[var(--wf-page)] hover:bg-[var(--wf-tertiary)]">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </label>
            </>
          )}
        </div>

        {(view === 'messages' || view === 'contacts') && platformFilter !== 'all' && (
          <button type="button" onClick={() => setPlatformFilter('all')}
            className="mx-4 mb-1 text-left text-[12px] text-[var(--wf-accent)]">
            平台筛选：{platformFilter === 'intl' ? '国际 AI' : platformFilter === 'cn' ? '国内 AI' : '自定义'}（点击清除）
          </button>
        )}
        <div key={view} className="wf-view-enter wf-scroll flex-1 min-h-0 overflow-y-auto pb-2 relative" ref={listScrollRef}>
          {view === 'discover' && (
            <div className="pb-4">
              {/* WeChat 发现: grouped cells + 8px gray grooves, no grid cards */}
              {discoverGrid.map((item) => cellRow(item.label, item.Icon, item.color, item.action))}
              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {!hideDiscoverTheater && cellRow('双账号分屏剧场', Columns2, '#1677FF', () => {
                const other = accounts.find((a) => a.id !== activeAccountId);
                if (other) onOpenInSplit(other.id);
              }, accounts.length < 2 ? '需 2 个账号' : undefined, accounts.length < 2)}
              {onSmartSwitch && cellRow('智能切换', Shuffle, '#2AB7A9', onSmartSwitch)}
              {onOpenToolbox && (
                <>
                  <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
                  {cellRow(t(lang, 'prompts'), MessageSquareQuote, '#1677FF', () => onOpenToolbox('prompts'))}
                  {cellRow(t(lang, 'favorites'), Heart, '#E07856', () => onOpenToolbox('favorites'))}
                  {cellRow(t(lang, 'exportShare'), Share2, '#2AB7A9', () => onOpenToolbox('export'))}
                  {cellRow(t(lang, 'accountTools'), Users, '#4C8DFF', () => onOpenToolbox('accounts'))}
                  {cellRow(t(lang, 'efficiency'), Zap, '#E0A526', () => onOpenToolbox('efficiency'))}
                  {cellRow(t(lang, 'systemTools'), Wrench, '#8E7CC3', () => onOpenToolbox('system'))}
                </>
              )}
            </div>
          )}

          {view === 'me' && (
            <div className="pb-4">
              {/* WeChat profile header: avatar + name + ID + status pill */}
              <button type="button" onClick={() => onOpenSettings('general')} aria-label="打开通用设置"
                className="w-full px-5 pt-2 pb-5 flex items-start gap-4 text-left hover:bg-[var(--wf-list-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--wf-accent)]">
                {activeAccount?.avatarUrl ? (
                  <img src={activeAccount.avatarUrl} alt={activeAccount.name}
                    className="w-16 h-16 rounded-[8px] object-cover bg-[var(--wf-well)]" />
                ) : activeAccount ? (
                  <DefaultMuseAvatar color={activeAccount.color} size={64} className="rounded-[8px]" />
                ) : (
                  <span className="w-16 h-16 rounded-[8px] bg-[var(--wf-wechat)] text-white flex items-center justify-center"><User className="w-8 h-8" aria-hidden="true" /></span>
                )}
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-[20px] font-medium leading-tight text-[var(--wf-ink)] truncate">
                    {activeAccount ? (activeAccount.note?.trim() || activeAccount.name) : 'AI Pro'}
                  </p>
                  <p className="mt-1.5 text-[14px] text-[var(--wf-secondary)] truncate">
                    {activeAccount
                      ? `${PLATFORM_LABEL[accountPlatform(activeAccount)]} · ${extractHost(activeAccount.url)}`
                      : '20+ AI 平台多账号'}
                  </p>
                  <span className="mt-2.5 inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-[var(--wf-border-strong)] text-[12px] text-[var(--wf-secondary)]">
                    <span className={`w-2 h-2 rounded-full ${activeCount > 0 ? 'bg-[var(--wf-wechat)]' : 'bg-[var(--wf-tertiary)]'}`} aria-hidden="true" />
                    {activeCount > 0 ? `${activeCount} 位朋友在线` : '暂无朋友在线'}
                  </span>
                </div>
                <ChevronRight className="w-5 h-5 mt-6 shrink-0 text-[var(--wf-tertiary)]" />
              </button>

              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('账号与安全', Lock, '#1677FF', () => onOpenSettings('security'))}
              {cellRow('通用', Settings, '#4C8DFF', () => onOpenSettings('general'))}
              {cellRow('外观', ThemeIcon, '#2AB7A9', () => onOpenSettings('appearance'))}
              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('性能与存储', Gauge, '#8E7CC3', () => onOpenSettings('performance'),
                totalMemoryMB > 0 ? `${totalMemoryMB} MB` : undefined)}
              {cellRow('更新', RefreshCw, '#1677FF', () => onOpenSettings('update'),
                hasUpdateAvailable ? '有新版本' : undefined)}
              {cellRow('备份与迁移', Archive, '#E07856', () => onOpenSettings('backup'))}
              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('检查全部登录状态', ShieldCheck, '#2AB7A9', () => { void window.museDesk.checkAllLoginStatus(); })}
              {cellRow('关于 AI Pro', Info, '#8A9BB3', () => onOpenSettings('about'))}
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
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--wf-secondary)]">
                  {accounts.length === 0 ? '添加 20+ AI 平台账号，像加好友一样开始聊天。' : '换个关键词试试。'}
                </p>
                {accounts.length === 0 && (
                  <button type="button" onClick={onAddAccount}
                    className="wf-press mt-5 h-10 px-5 rounded-[8px] inline-flex items-center gap-2 text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]">
                    <UserPlus className="w-4 h-4" /> 添加朋友
                  </button>
                )}
              </div>
            ) : view === 'contacts' ? (
              <>
                {/* WeChat contacts entry rows */}
                {entryRow('新的朋友', UserPlus, '#F5A623', onAddAccount)}
                {entryRow('群聊 · 双账号剧场', MessagesSquare, '#1677FF', () => {
                  const other = accounts.find((a) => a.id !== activeAccountId);
                  if (other) onOpenInSplit(other.id);
                }, accounts.length < 2 ? '需 2 个账号' : undefined, accounts.length < 2)}
                {entryRow('标签 · 平台筛选', Tag, '#4C8DFF', () => {
                  const order: ('all' | 'intl' | 'cn' | 'custom')[] = ['all', 'intl', 'cn', 'custom'];
                  setPlatformFilter(order[(order.indexOf(platformFilter) + 1) % order.length]);
                }, platformFilter === 'all' ? '全部' : platformFilter === 'intl' ? '国际 AI' : platformFilter === 'cn' ? '国内 AI' : '自定义')}
                {renderGroup('pinned', '星标朋友', pinned)}
                {GROUP_ORDER.map((p) =>
                  renderGroup(p, GROUP_LABEL[p], unpinned.filter((a) => accountPlatform(a) === p)))}
              </>
            ) : (
              <>
                {messageOrder.map((a) => renderRow(a))}
              </>
            )
          )}
        </div>

        {/* Contacts index rail (WeChat alphabet rail, platform edition) */}
        {view === 'contacts' && visibleAccounts.length > 0 && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-1 py-2 px-0.5 rounded-full bg-[var(--wf-list)]/80 backdrop-blur-sm">
            {[...(pinned.length > 0 ? ['pinned'] : []), ...GROUP_ORDER.filter((p) => visibleAccounts.some((a) => accountPlatform(a) === p))].map((key) => (
              <button key={key} type="button" onClick={() => scrollToGroup(key)}
                title={key === 'pinned' ? '星标朋友' : GROUP_LABEL[key as AccountPlatform]}
                aria-label={`跳到${key === 'pinned' ? '星标朋友' : GROUP_LABEL[key as AccountPlatform]}`}
                className="w-6 h-6 text-[11px] text-[var(--wf-tertiary)] hover:text-[var(--wf-wechat)] transition-colors flex items-center justify-center rounded-full">
                {key === 'pinned'
                  ? <Star className="w-3 h-3" aria-hidden="true" />
                  : <PlatformIcon platform={key as AccountPlatform} className="w-3 h-3" />}
              </button>
            ))}
          </div>
        )}

      </div>
    </aside>
  );
};
