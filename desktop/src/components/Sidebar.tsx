import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  MessageCircle,
  Moon,
  MoonStar,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  SunMoon,
  UserPlus,
  Users,
  VolumeX,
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

type ListView = 'messages' | 'contacts';
const GROUP_ORDER: AccountPlatform[] = ['muse', 'hark', 'custom'];
const GROUP_LABEL: Record<AccountPlatform, string> = {
  muse: 'Muse 好友',
  hark: 'Hark 好友',
  custom: '自定义好友',
};

export const Sidebar: React.FC<SidebarProps> = ({
  accounts, runtime, activeAccountId, split, collapsed, theme,
  totalMemoryMB, hasUpdateAvailable,
  onSelectAccount, onOpenInSplit, onReorderAccounts, onAddAccount,
  onHibernateInactive, onSetTheme, onOpenSettings, onOpenTasks, onOpenExtensions,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | AccountPlatform>('all');
  const [view, setView] = useState<ListView>('messages');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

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

  const visibleAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (platformFilter !== 'all' && accountPlatform(a) !== platformFilter) return false;
      if (!q) return true;
      return [a.name, a.note, extractHost(a.url), PLATFORM_LABEL[accountPlatform(a)]]
        .join(' ').toLowerCase().includes(q);
    });
  }, [accounts, query, platformFilter]);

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
    // Quiet by default; only anomalies get loud treatment (research §6.2 P1-9)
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
    const subtitle = anomaly ?? `${statusText} · ${preview}`;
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
          {isSelected && (
            <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[var(--wf-primary)]" aria-hidden="true" />
          )}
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
            {rt?.hasUnread && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--wf-flag)] ring-2 ring-[var(--wf-list)]" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-medium leading-snug text-[var(--wf-ink)] truncate">
                {displayName}
              </span>
              {acct.pinned && <Star className="w-3.5 h-3.5 shrink-0 fill-[#E0A526] text-[#E0A526]" aria-label="置顶星标朋友" />}
              {acct.muted && <VolumeX className="w-3.5 h-3.5 shrink-0 text-[var(--wf-tertiary)]" />}
            </div>
            <div className={`mt-0.5 flex items-center gap-1 text-[12.5px] leading-snug truncate ${anomaly ? 'text-[#B96A1B]' : 'text-[var(--wf-secondary)]'}`}>
              {anomaly && (cooling
                ? <Clock className="w-3 h-3 shrink-0" />
                : <AlertTriangle className="w-3 h-3 shrink-0" />)}
              <span className="truncate">{subtitle}</span>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-end gap-1.5 group-hover:invisible">
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none"
              style={{ color: badge.fg, backgroundColor: badge.bg }}>
              {PLATFORM_LABEL[platform]}
            </span>
            <span className="text-[11px] tabular-nums text-[var(--wf-tertiary)]">
              {isPrimary && split.enabled ? '左屏'
                : isSecondary ? '右屏'
                : rt?.memoryMB ? `${rt.memoryMB} MB` : statusText}
            </span>
          </div>

          {/* Hover-only row actions, max 2 */}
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
        {/* WeChat hairline, inset to start after the avatar */}
        <div className="ml-[72px] h-px bg-[var(--wf-hairline)]/70" aria-hidden="true" />
      </div>
    );
  };

  const renderGroup = (key: string, label: string, list: Account[], showOnline = true) => {
    if (list.length === 0) return null;
    const isCollapsedGroup = collapsedGroups[key];
    const online = list.filter(isOnline).length;
    return (
      <div key={key}>
        <button type="button"
          onClick={() => setCollapsedGroups((s) => ({ ...s, [key]: !s[key] }))}
          className="w-full flex items-center gap-1.5 px-4 pt-4 pb-2 text-left text-[12px] font-medium text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
          {isCollapsedGroup ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{label}</span>
          <span className="tabular-nums text-[var(--wf-tertiary)]">
            {showOnline ? `${online}/${list.length} 在线` : list.length}
          </span>
        </button>
        {!isCollapsedGroup && list.map(renderRow)}
      </div>
    );
  };

  const railButton = (
    label: string, Icon: typeof Users, active: boolean, onClick: () => void, badgeDot = false,
  ) => (
    <button key={label} type="button" onClick={onClick} title={label}
      className={`relative w-11 flex flex-col items-center gap-1 py-2 rounded-[12px] text-[10.5px] transition-colors ${
        active ? 'bg-white/15 text-[var(--wf-rail-ink)] font-medium' : 'text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-white/10'
      }`}>
      {active && <span className="absolute -left-[10px] top-2 bottom-2 w-[3px] rounded-full bg-[var(--wf-wechat)]" aria-hidden="true" />}
      <Icon className="w-5 h-5" />
      <span>{label}</span>
      {badgeDot && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-[var(--wf-wechat)]" />}
    </button>
  );

  const rail = (
    <div className={`shrink-0 flex flex-col items-center py-4 rounded-[16px] bg-[var(--wf-rail)] ${collapsed ? 'w-[76px]' : 'w-16'}`}>
      <div className="w-10 h-10 rounded-[10px] bg-[var(--wf-wechat)] text-white font-editorial text-[18px] flex items-center justify-center" title="MH 多开">
        M
      </div>
      <nav className="mt-6 flex flex-col items-center gap-2" aria-label="主导航">
        {railButton('消息', MessageCircle, !collapsed && view === 'messages', () => setView('messages'))}
        {railButton('联系人', Users, !collapsed && view === 'contacts', () => setView('contacts'))}
        {onOpenExtensions && railButton('技能', Blocks, false, onOpenExtensions)}
        {onOpenTasks && railButton('日程', CalendarClock, false, onOpenTasks)}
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
        {railButton('我的', Settings, false, onOpenSettings, hasUpdateAvailable)}
      </div>
    </div>
  );

  if (collapsed) {
    return <aside className="shrink-0 flex transition-[width] duration-200 ease-out">{rail}</aside>;
  }

  return (
    <aside className="shrink-0 flex gap-3 transition-[width] duration-200 ease-out">
      {rail}

      {/* Friend / conversation list column */}
      <div className="w-[288px] shrink-0 flex flex-col min-h-0 rounded-[16px] bg-[var(--wf-list)] border border-[var(--wf-hairline)] overflow-hidden">
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <h1 className="font-editorial text-[20px] leading-tight text-[var(--wf-ink)]">
                {view === 'messages' ? '消息' : '联系人'}
              </h1>
              <p className="mt-0.5 text-[12px] tabular-nums text-[var(--wf-secondary)]">
                {activeCount}/{accounts.length} 位朋友在线
              </p>
            </div>
            <button type="button" onClick={onAddAccount} title="添加朋友（Muse / Hark / 自定义）"
              className="wf-press w-9 h-9 shrink-0 rounded-full flex items-center justify-center bg-[var(--wf-well)] text-[var(--wf-ink)] hover:bg-[var(--wf-well-hover)]">
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <label className="mt-3 flex items-center gap-2 h-10 px-3 rounded-[10px] bg-[var(--wf-well)]/80 text-[var(--wf-tertiary)] focus-within:ring-2 focus-within:ring-[var(--wf-primary)]/40">
            <Search className="w-4 h-4 shrink-0" />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索朋友" aria-label="搜索朋友"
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
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pb-2">
          {visibleAccounts.length === 0 ? (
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
              {renderGroup('pinned', '置顶星标朋友', pinned)}
              {GROUP_ORDER.map((p) =>
                renderGroup(p, GROUP_LABEL[p], unpinned.filter((a) => accountPlatform(a) === p)))}
            </>
          ) : (
            <>
              {pinned.length > 0 && (
                <>
                  <div className="px-4 pt-3 pb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--wf-secondary)]">
                    <Pin className="w-3.5 h-3.5" /> 置顶
                  </div>
                  {pinned.map(renderRow)}
                </>
              )}
              {unpinned.map(renderRow)}
            </>
          )}
        </div>

        {/* Bottom dock: one primary + one quiet icon row */}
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
      </div>
    </aside>
  );
};
