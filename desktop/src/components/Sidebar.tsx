import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  Blocks,
  CalendarClock,
  ChevronRight,
  Columns2,
  Compass,
  Gauge,
  MessageCircle,
  MessagesSquare,
  Moon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  SunMoon,
  Tag,
  Upload,
  User,
  UserPlus,
  Users,
  Lock,
  Archive,
  Network,
  NotebookPen,
  X,
} from 'lucide-react';
import { PlatformIcon } from './PlatformIcon';
import { accountPlatform, isSocialPlatform, PLATFORM_LABEL, PLATFORM_REGISTRY, platformDefinition, SOCIAL_PLATFORM_IDS } from '../types';
import type {
  Account,
  AccountPlatform,
  AccountRuntimeState,
  SplitState,
  ThemeMode,
} from '../types';
import { AccountAvatar } from './AccountAvatar';
import { isQuotaLabel, quotaAlertLevel, quotaReasonLabel, quotaUnknownText } from '../lib/quota';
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
  onOpenNotes?: () => void;
  onOpenBroadcast?: () => void;
  onOpenToolbox?: (tab: ToolboxTab) => void;
  onExpandSidebar?: () => void;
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

/** Group-name normalization (same rule as ToolboxModal): trim,
 *  collapse inner whitespace, cap 32 chars. Empty = 未分组. */
function normalizeGroupName(raw: string | undefined): string {
  return Array.from((raw ?? '').trim().replace(/\s+/g, ' ')).slice(0, 32).join('');
}

/** Proxy-configuration bucket key for the shared-proxy warning:
 *  empty = 系统/全局； otherwise scheme+host lowercased, trailing
 *  slashes stripped (credentials/path keep their case). The key may
 *  contain proxy credentials — comparison only, never displayed. */
function normalizeProxyConfig(raw: string | undefined): string {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const u = new URL(value);
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}`
      + `${u.username || u.password ? `|${u.username}:${u.password}` : ''}`
      + `${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return value.toLowerCase();
  }
}

type ListView = 'messages' | 'contacts' | 'discover' | 'me';
const GROUP_ORDER: AccountPlatform[] = PLATFORM_REGISTRY.map((d) => d.id);
const GROUP_LABEL = Object.fromEntries(PLATFORM_REGISTRY.map((d) => [d.id, d.label])) as Record<AccountPlatform, string>;


export const Sidebar: React.FC<SidebarProps> = ({
  accounts, runtime, activeAccountId, split, collapsed, theme,
  hasUpdateAvailable,
  onSelectAccount, onOpenInSplit, onReorderAccounts, onAddAccount,
  onSetTheme, onOpenSettings, onOpenTasks, onOpenExtensions,
  onOpenNotes,
  onOpenBroadcast, onOpenToolbox, onExpandSidebar,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'intl' | 'cn' | 'social' | 'custom'>('all');
  // Account-group pill filter: 'all' | '' （未分组） | group name.
  const [groupFilter, setGroupFilter] = useState<string>('all');
  // Settings are not a prop; read the warning toggle from snapshots
  // (default on until a snapshot says otherwise).
  const [sharedIpWarningEnabled, setSharedIpWarningEnabled] = useState(true);
  useEffect(() => {
    let alive = true;
    const apply = (enabled: boolean | undefined) => {
      if (alive) setSharedIpWarningEnabled(enabled !== false);
    };
    void window.museDesk.getInitialSnapshot()
      .then((snap) => apply(snap.settings.sharedIpWarningEnabled))
      .catch(() => { /* keep default on */ });
    const off = window.museDesk.onSnapshot(
      (snap) => apply(snap.settings.sharedIpWarningEnabled));
    return () => { alive = false; off(); };
  }, []);
  const [view, setView] = useState<ListView>('messages');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  const hasCooldown = accounts.some((a) => typeof a.cooldownUntil === 'number' && a.cooldownUntil > now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), hasCooldown ? 1000 : 60_000);
    return () => clearInterval(id);
  }, [hasCooldown]);

  const isOnline = (a: Account) => {
    const st = runtime[a.id]?.status;
    return st === 'active' || st === 'loading';
  };
  const activeCount = accounts.filter(isOnline).length;
  const totalUnread = accounts.reduce(
    (sum, a) => sum + (a.muted ? 0 : (runtime[a.id]?.unreadCount ?? (runtime[a.id]?.hasUnread ? 1 : 0))), 0
  );
  const platformCount = new Set(accounts.map((a) => accountPlatform(a))).size;
  const loggedInCount = accounts.filter((a) => {
    const rt = runtime[a.id];
    return rt && !rt.needsLogin && rt.profileSyncState &&
      ['synced', 'logged_in_syncing', 'sync_uncertain', 'sync_failed'].includes(rt.profileSyncState);
  }).length;

  const accountGroups = useMemo(
    () => [...new Set(accounts.map((a) => normalizeGroupName(a.group)).filter(Boolean))],
    [accounts]
  );
  const ungroupedCount = accounts.filter((a) => !normalizeGroupName(a.group)).length;
  // A dissolved/renamed-away group must not leave a dead filter.
  useEffect(() => {
    if (groupFilter !== 'all' && groupFilter !== ''
        && !accountGroups.includes(groupFilter)) {
      setGroupFilter('all');
    }
  }, [accountGroups, groupFilter]);

  // 同代理配置多号告警： count per 平台 + 归一化 proxyUrl
  // (empty = 系统/全局）; warn on the largest bucket at >=4.
  // Wording says 共用同一代理配置 only — same config does not
  // prove the same exit IP, so never claim 同 IP.
  const sharedProxyWarning = useMemo(() => {
    if (!sharedIpWarningEnabled) return null;
    const buckets = new Map<string, { platform: AccountPlatform; system: boolean; count: number }>();
    for (const a of accounts) {
      const platform = accountPlatform(a);
      const proxy = normalizeProxyConfig(a.proxyUrl);
      const key = `${platform}\n${proxy}`;
      const bucket = buckets.get(key)
        ?? { platform, system: proxy === '', count: 0 };
      bucket.count += 1;
      buckets.set(key, bucket);
    }
    const worst = [...buckets.values()]
      .filter((b) => b.count >= 4)
      .sort((x, y) => y.count - x.count)[0];
    if (!worst) return null;
    const tier = worst.count >= 10
      ? { label: '高度', color: 'var(--wf-flag)' }
      : worst.count >= 7
        ? { label: '中度', color: 'var(--wf-warning)' }
        : { label: '轻度', color: 'var(--wf-accent)' };
    return { ...worst, ...tier };
  }, [accounts, sharedIpWarningEnabled]);

  const visibleAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (groupFilter !== 'all'
          && normalizeGroupName(a.group) !== groupFilter) return false;
      if (platformFilter === 'social') {
        if (!isSocialPlatform(accountPlatform(a))) return false;
      } else if (platformFilter !== 'all'
          && (platformDefinition(accountPlatform(a)).region !== platformFilter
            || isSocialPlatform(accountPlatform(a)))) return false;
      if (!q) return true;
      return [a.name, a.note, extractHost(a.url), PLATFORM_LABEL[accountPlatform(a)],
        a.group ?? '', a.memo ?? '', ...(a.tags ?? [])]
        .join(' ').toLowerCase().includes(q);
    });
  }, [accounts, query, platformFilter, groupFilter]);

  // WeChat message order: pinned first, then most recently active.
  const messageOrder = useMemo(() => {
    const order = new Map(accounts.map((a, i) => [a.id, i]));
    return [...visibleAccounts].sort((x, y) => {
      if (x.pinned !== y.pinned) return x.pinned ? -1 : 1;
      const lx = runtime[x.id]?.lastActiveAt ?? 0;
      const ly = runtime[y.id]?.lastActiveAt ?? 0;
      if (lx !== ly) return ly - lx;
      return (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0);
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

  const renderRow = (acct: Account, contactsStyle = false) => {
    const index = accounts.indexOf(acct);
    const rt = runtime[acct.id];
    const platform = accountPlatform(acct);
    const platformColor = platformDefinition(platform).color;
    const isPrimary = split.enabled ? split.primaryId === acct.id : activeAccountId === acct.id;
    const isSecondary = split.enabled && split.secondaryId === acct.id;
    const isSelected = isPrimary || isSecondary;
    const displayName = acct.note?.trim() ? acct.note : acct.name;
    const cooling = acct.cooldownUntil && acct.cooldownUntil > now;
    const anomaly = rt?.googleLoginBlocked
      ? 'Google 登录被拦截，点开处理'
      : rt?.profileSyncState === 'not_logged_in'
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
    const rawQuotaLabel = rt?.quotaLabel ?? acct.quotaLabel;
    const quotaLabel = isQuotaLabel(rawQuotaLabel) ? rawQuotaLabel : undefined;
    const quotaCheckedAt = rt?.quotaCheckedAt ?? acct.quotaCheckedAt;
    const quotaStale = Boolean(quotaLabel && quotaCheckedAt
      && now - quotaCheckedAt > 24 * 3600 * 1000);
    const quotaDiag = rt?.quotaDiag;
    const quotaReason = quotaDiag?.reason ?? acct.quotaUnknownReason;
    // Precise unknown reason (额度未知·未登录 / ·探针无信号 / …) from
    // the last probe diagnostics instead of a bare 额度未知.
    // List subtitle is quota ONLY — no chat preview, host, 在线/待机，
    // and no anomaly text either: Google block / cooldown / expired
    // live on the status dot, tooltip and aria-label below.
    const quotaText = quotaLabel && !quotaStale
      ? quotaLabel
      : quotaStale ? '额度未知·上次检测已过期，后台更新中'
      : quotaReason && quotaReason !== 'ok' ? quotaUnknownText(quotaReason)
      : quotaUnknownText(undefined);
    // Social accounts have no quota: subtitle is the platform name
    // (never 额度未知， never chat content).
    const subtitle = isSocialPlatform(platform)
      ? PLATFORM_LABEL[platform] : quotaText;
    const quotaTooltip = quotaDiag
      ? `额度探针：${quotaLabel && !quotaStale ? quotaLabel : quotaReasonLabel(quotaDiag.reason)}` +
        (quotaDiag.at ? ` · ${new Date(quotaDiag.at).toLocaleString('zh-CN')}` : '') +
        ` · payload ${quotaDiag.payloadCount} / 文本行 ${quotaDiag.lineCount}` +
        (quotaDiag.endpointsTried.length
          ? ` · 已试 ${quotaDiag.endpointsTried.slice(0, 4).join(', ')}`
          : '')
      : quotaLabel
        ? `额度：${quotaLabel}`
        : '';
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
          title={`${displayName}${index < 9 ? ` (Ctrl+${index + 1})` : ''}${anomaly ? `\n${anomaly}` : ''}${quotaTooltip ? `\n${quotaTooltip}` : ''} · 右键：备注 / 置顶 / 更多`}
          className={`group relative flex items-center gap-3 ${contactsStyle ? 'min-h-[60px] py-2' : 'min-h-[64px] py-2'} px-4 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--wf-accent)] ${
            isSelected
              ? 'bg-[var(--wf-list-selected)] shadow-[inset_3px_0_0_var(--wf-primary)]'
              : acct.pinned
                ? 'bg-[var(--wf-pinned)] hover:bg-[var(--wf-list-hover)]'
                : 'hover:bg-[var(--wf-list-hover)]'
          } ${dragOverId === acct.id ? 'ring-2 ring-inset ring-[var(--wf-accent)]/50' : ''}`}
        >
          <button type="button"
            aria-current={isSelected || undefined}
            aria-label={`${displayName} · ${PLATFORM_LABEL[platform]} · ${subtitle}${anomaly ? ` · ${anomaly}` : ''}${rt?.hasUnread ? ` · ${rt.unreadCount ?? 1} 条未读${acct.muted ? '（免打扰）' : ''}` : ''}`}
            className="flex flex-1 min-w-0 items-center gap-3 text-left rounded-[8px]">
          <span className="relative shrink-0 block">
            <AccountAvatar platform={acct.platform} avatarUrl={acct.avatarUrl} color={acct.color}
              size={contactsStyle ? 40 : 44} alt={displayName} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[var(--wf-list)] ${rt?.status === 'loading' ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: statusColor }}
              title={anomaly ?? statusText}
            />
            {rt?.hasUnread && (acct.muted ? (
              /* WeChat 免打扰: gray dot only, no number */
              <span
                className="wf-unread-dot -top-1 -right-1"
                title="免打扰 · 有新消息"
                aria-label={`${rt.unreadCount ?? 1} 条新回复（免打扰）`}
              />
            ) : (
              <span
                className="wf-unread-badge -top-1.5 -right-1.5"
                title="有新回复"
                aria-label={`${rt.unreadCount ?? 1} 条新回复`}
              >
                {(rt.unreadCount ?? 1) > 99 ? '99+' : (rt.unreadCount ?? 1)}
              </span>
            ))}
          </span>

          <span className="flex-1 min-w-0 block">
            <span className="flex items-center gap-1.5">
              <span className={`min-w-0 text-[15px] leading-snug text-[var(--wf-ink)] truncate ${isSelected ? 'font-medium' : ''}`}>
                {displayName}
              </span>
              {(acct.tags ?? []).slice(0, 2).map((tag) => (
                <span key={tag} className="shrink-0 px-1.5 py-px rounded-full text-[11px] leading-none bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
                  {tag}
                </span>
              ))}
            </span>
            <span className={`mt-0.5 flex items-center gap-1 text-[13px] leading-snug ${quotaAlertLevel(quotaLabel) && !quotaStale ? 'text-[var(--wf-warning)]' : 'text-[var(--wf-secondary)]'}`}>
              <span className="min-w-0 truncate tabular-nums">{subtitle}</span>
            </span>
          </span>
          </button>

          <div className="shrink-0 flex items-center gap-1.5 group-hover:invisible">
            {acct.muted && <BellOff className="w-3.5 h-3.5 text-[var(--wf-tertiary)]" aria-label="消息免打扰" />}
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium leading-none text-[var(--wf-secondary)] bg-[var(--wf-well)]/70">
              <span className="inline-flex shrink-0" style={{ color: platformColor }} aria-hidden="true">
                <PlatformIcon platform={platform} className="w-3 h-3" />
              </span>
              {PLATFORM_LABEL[platform]}
            </span>
          </div>

          <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden group-hover:flex group-focus-within:flex items-center gap-1.5">
            {accounts.length > 1 && !isSecondary && (
              <button type="button" title="在右侧分屏打开" aria-label={`在右侧分屏打开 ${displayName}`}
                onClick={(e) => { e.stopPropagation(); onOpenInSplit(acct.id); }}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-accent)]">
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" title="更多操作（备注 / 置顶 / 删除）" aria-label={`${displayName} 更多操作`}
              onClick={(e) => { e.stopPropagation(); window.museDesk.showAccountContextMenu(acct.id); }}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--wf-list)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className={`${contactsStyle ? 'ml-[68px]' : 'ml-[72px]'} h-px bg-[var(--wf-hairline)]`} aria-hidden="true" />
      </div>
    );
  };

  const renderGroup = (key: string, label: string, list: Account[], showOnline = true) => {
    if (list.length === 0) return null;
    const isCollapsedGroup = collapsedGroups[key];
    const online = list.filter(isOnline).length;
    return (
      <div key={key}>
        <button type="button" aria-expanded={!isCollapsedGroup}
          onClick={() => setCollapsedGroups((s) => ({ ...s, [key]: !s[key] }))}
          className="sticky top-0 z-10 w-full flex items-center gap-1.5 h-9 px-4 bg-[var(--wf-canvas)] text-left text-[13px] font-medium text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]">
          {GROUP_ORDER.includes(key as AccountPlatform) && (
            <PlatformIcon platform={key as AccountPlatform} className="w-3.5 h-3.5 shrink-0 text-[var(--wf-tertiary)]" />
          )}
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
    label: string, Icon: typeof Users, active: boolean, onClick: () => void,
    badgeCount = 0, badgeDot = false,
  ) => (
    <button key={label} type="button" onClick={onClick} title={label}
      aria-label={badgeCount > 0 ? `${label} · ${badgeCount} 条未读` : label}
      aria-current={active || undefined}
      className={`wf-press relative w-11 h-11 flex items-center justify-center rounded-[8px] transition-colors ${
        active ? 'text-[var(--wf-wechat)]' : 'text-[var(--wf-rail-muted)] hover:text-[var(--wf-rail-ink)] hover:bg-[var(--wf-well-hover)]/60'
      }`}>
      <Icon className="w-[26px] h-[26px]" strokeWidth={active ? 2.2 : 1.9} />
      {/* WeChat tab badge: numeric pill overlapping the icon's top-right */}
      {badgeCount > 0 ? (
        <span className="wf-unread-badge top-[2px] right-[2px]" aria-hidden="true">
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      ) : badgeDot && (
        <span className="wf-unread-dot top-[5px] right-[5px]"
          style={{ backgroundColor: 'var(--wf-badge)' }} aria-hidden="true" />
      )}
    </button>
  );

  const rail = (
    <div className="shrink-0 flex flex-col items-center py-4 w-16 bg-[var(--wf-rail)] border-r border-[var(--wf-hairline)]">
      <button type="button" title="AI Pro · 我的"
        aria-label="我的" onClick={() => { setView('me'); if (collapsed) onExpandSidebar?.(); }} className="shrink-0 rounded-[8px]">
        <span className="w-11 h-11 rounded-[8px] bg-[var(--wf-primary)] text-white flex items-center justify-center text-[15px] font-semibold" aria-hidden="true">AI</span>
      </button>
      <nav className="mt-6 flex flex-col items-center gap-2" aria-label="主导航">
        {railButton('消息', MessageCircle, !collapsed && view === 'messages', () => { setView('messages'); if (collapsed) onExpandSidebar?.(); }, totalUnread)}
        {railButton('通讯录', Users, !collapsed && view === 'contacts', () => { setView('contacts'); if (collapsed) onExpandSidebar?.(); })}
        {railButton('发现', Compass, !collapsed && view === 'discover', () => { setView('discover'); if (collapsed) onExpandSidebar?.(); })}
        {railButton('我的', User, !collapsed && view === 'me', () => { setView('me'); if (collapsed) onExpandSidebar?.(); })}
      </nav>

      {collapsed && (
        <div className="mt-4 flex-1 min-h-0 w-full overflow-y-auto flex flex-col items-center gap-2 px-2">
          {accounts.map((acct) => {
            const selected = activeAccountId === acct.id || (split.enabled && (split.primaryId === acct.id || split.secondaryId === acct.id));
            return (
              <button key={acct.id} type="button" onClick={() => onSelectAccount(acct.id)}
                onContextMenu={(e) => { e.preventDefault(); window.museDesk.showAccountContextMenu(acct.id); }}
                title={acct.note?.trim() || acct.name}
                aria-label={`${acct.note?.trim() || acct.name}${runtime[acct.id]?.hasUnread ? ` · ${runtime[acct.id]?.unreadCount ?? 1} 条未读` : ''}`}
                aria-current={selected || undefined}
                className={`relative shrink-0 rounded-[8px] p-0.5 ${selected ? 'ring-2 ring-[var(--wf-wechat)]' : ''}`}>
                <AccountAvatar platform={acct.platform} avatarUrl={acct.avatarUrl} color={acct.color}
                  size={48} alt={acct.name} />
                {runtime[acct.id]?.hasUnread && (acct.muted ? (
                  <span className="wf-unread-dot -top-0.5 -right-0.5" aria-hidden="true" />
                ) : (
                  <span className="wf-unread-badge -top-1 -right-1" aria-hidden="true">
                    {(runtime[acct.id]?.unreadCount ?? 1) > 99 ? '99+' : (runtime[acct.id]?.unreadCount ?? 1)}
                  </span>
                ))}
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
        {collapsed && railButton('设置', Settings, false, () => onOpenSettings(), 0, hasUpdateAvailable)}
      </div>
    </div>
  );

  if (collapsed) {
    return <aside className="shrink-0 flex transition-[width] duration-200 ease-out">{rail}</aside>;
  }

  const viewTitle = view === 'messages' ? '消息' : view === 'contacts' ? '通讯录' : view === 'discover' ? '发现' : '我的';

  // Discover holds each tool once. 群聊 lives in 通讯录 (WeChat model),
  // 分屏 on the row hover / title bar, 搜索 in the list search + Ctrl+K.
  const discoverGrid: { label: string; Icon: typeof Users; color: string; action: () => void }[] = [
    ...(onOpenExtensions ? [{ label: '技能 · MCP', Icon: Blocks, color: '#2AB7A9', action: onOpenExtensions }] : []),
    ...(onOpenTasks ? [{ label: '日程任务', Icon: CalendarClock, color: '#4C8DFF', action: onOpenTasks }] : []),
    ...(onOpenNotes ? [{ label: '笔记本', Icon: NotebookPen, color: '#2AB7A9', action: onOpenNotes }] : []),
    ...(onOpenToolbox ? [{ label: '工具箱', Icon: Compass, color: '#1677FF', action: () => onOpenToolbox('prompts') }] : []),
    { label: '从叠号导入', Icon: Upload, color: '#1677FF', action: () => onOpenSettings('backup') },
  ];

  return (
    <aside className="shrink-0 flex transition-[width] duration-200 ease-out">
      {rail}

      <div className="relative w-[300px] shrink-0 flex flex-col min-h-0 bg-[var(--wf-list)] border-r border-[var(--wf-hairline)] overflow-hidden">
        {/* WeChat top bar: centered title, search + ⊕ at right */}
        <div className="relative px-4 pt-5 pb-3">
          <div className="flex items-center justify-between min-h-[36px]">
            <span className="w-[72px]" aria-hidden="true" />
            <h1 className="absolute left-1/2 -translate-x-1/2 text-center whitespace-nowrap text-[17px] font-semibold leading-tight text-[var(--wf-ink)]">
              {viewTitle}
            </h1>
            <span className="w-[72px] flex items-center justify-end gap-1">
              <button type="button" onClick={onAddAccount}
                title="添加账号" aria-label="添加账号"
                className="wf-press w-9 h-9 rounded-full flex items-center justify-center bg-[var(--wf-primary)] text-white shadow-sm hover:bg-[var(--wf-primary-hover)]">
                <Plus className="w-5 h-5" strokeWidth={2.4} />
              </button>
            </span>
          </div>

          {(view === 'messages' || view === 'contacts') && (
            <>
              <label className="mt-3 flex items-center gap-2 h-10 px-3 rounded-lg bg-[var(--wf-well)]/80 text-[var(--wf-tertiary)] focus-within:ring-2 focus-within:ring-[var(--wf-primary)]/40">
                <Search className="w-4 h-4 shrink-0" />
                <input id="friend-search" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder={'搜索'} aria-label="搜索朋友"
                  onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}
                  className="flex-1 min-w-0 bg-transparent text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] [&::placeholder]:text-center [&::placeholder]:pr-6 outline-none select-text" />
                {query && (
                  <button type="button" aria-label="清除搜索" onClick={() => setQuery('')}
                    className="wf-press shrink-0 w-7 h-7 -mr-1 rounded-full flex items-center justify-center bg-[var(--wf-border-strong)]/60 text-[var(--wf-page)] hover:bg-[var(--wf-tertiary)]">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </label>
            </>
          )}
        </div>

        {(view === 'messages' || view === 'contacts') && accountGroups.length > 0 && (
          <div className="flex gap-1.5 px-4 pb-2 overflow-x-auto shrink-0" role="group" aria-label="按分组筛选">
            {[
              { value: 'all', label: '全部', count: accounts.length },
              ...accountGroups.map((g) => ({
                value: g,
                label: g,
                count: accounts.filter((a) => normalizeGroupName(a.group) === g).length,
              })),
              ...(ungroupedCount > 0
                ? [{ value: '', label: '未分组', count: ungroupedCount }]
                : []),
            ].map((pill) => (
              <button key={pill.value || '__ungrouped__'} type="button"
                aria-pressed={groupFilter === pill.value}
                onClick={() => setGroupFilter(pill.value)}
                className={`wf-press h-8 px-3 rounded-full text-[12px] shrink-0 whitespace-nowrap transition-colors ${
                  groupFilter === pill.value
                    ? 'bg-[var(--wf-primary)] text-white font-medium'
                    : 'bg-[var(--wf-well)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}>
                {pill.label}
                <span className="ml-1 tabular-nums opacity-70">{pill.count}</span>
              </button>
            ))}
          </div>
        )}

        {(view === 'messages' || view === 'contacts') && sharedProxyWarning && (
          <div role="alert"
            className="mx-4 mb-2 rounded-[10px] border px-3 py-2.5 shrink-0"
            style={{
              borderColor: `color-mix(in srgb, ${sharedProxyWarning.color} 45%, transparent)`,
              backgroundColor: `color-mix(in srgb, ${sharedProxyWarning.color} 12%, var(--wf-list))`,
            }}>
            <p className="text-[12px] leading-relaxed text-[var(--wf-ink)]">
              <span className="font-medium" style={{ color: sharedProxyWarning.color }}>
                {sharedProxyWarning.label}提醒：
              </span>
              {PLATFORM_LABEL[sharedProxyWarning.platform]} 有 {sharedProxyWarning.count} 个账号
              共用同一代理配置{sharedProxyWarning.system ? '（系统/全局）' : ''}，
              同平台多号共用同一出口更容易被关联。
            </p>
            <button type="button" onClick={() => onOpenSettings('proxy')}
              className="mt-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline">
              去设置代理池
            </button>
          </div>
        )}

        {(view === 'messages' || view === 'contacts') && platformFilter !== 'all' && (
          <button type="button" onClick={() => setPlatformFilter('all')}
            className="mx-4 mb-1 px-1 py-1 text-left text-[12px] font-medium text-[var(--wf-accent)]">
            平台筛选：{platformFilter === 'intl' ? '国际 AI' : platformFilter === 'cn' ? '国内 AI' : '自定义'}（点击清除）
          </button>
        )}
        <div key={view} className={`wf-view-enter wf-scroll flex-1 min-h-0 overflow-y-auto pb-2 relative ${view === 'contacts' ? 'pr-8' : ''}`} ref={listScrollRef}>
          {view === 'discover' && (
            <div className="pb-4">
              {discoverGrid.map((item) => cellRow(item.label, item.Icon, item.color, item.action, item.label === '从叠号导入' ? '.maam' : undefined))}
            </div>
          )}

          {view === 'me' && (
            <div className="pb-4">
              {/* Overview header: all accounts, not a single account */}
              <div className="px-5 pt-2 pb-5">
                <div className="flex items-center gap-4">
                  <span className="w-16 h-16 shrink-0 rounded-[10px] bg-[var(--wf-primary)] text-white flex items-center justify-center text-[22px] font-semibold" aria-hidden="true">AI</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[20px] font-semibold leading-tight text-[var(--wf-ink)]">AI Pro</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--wf-secondary)]">多平台账号 · 每账号独立隔离登录</p>
                    <span className="mt-2.5 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-[var(--wf-border-strong)] text-[12px] font-medium text-[var(--wf-secondary)]">
                      <span className={`w-2 h-2 rounded-full ${activeCount > 0 ? 'bg-[var(--wf-wechat)]' : 'bg-[var(--wf-tertiary)]'}`} aria-hidden="true" />
                      {activeCount > 0 ? `${activeCount} 个账号在线` : '暂无账号在线'}
                    </span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: '账号总数', value: accounts.length },
                    { label: '平台', value: platformCount },
                    { label: '已登录', value: loggedInCount },
                    { label: '在线', value: activeCount },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-[10px] bg-[var(--wf-well)]/70 px-1 py-3 flex flex-col items-center justify-center text-center">
                      <p className="text-[17px] font-medium tabular-nums text-[var(--wf-ink)]">{stat.value}</p>
                      <p className="mt-1 text-[12px] text-[var(--wf-tertiary)] truncate">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('账号与安全', Lock, '#1677FF', () => onOpenSettings('security'))}
              {cellRow('通用', Settings, '#4C8DFF', () => onOpenSettings('general'))}
              {cellRow('外观', ThemeIcon, '#2AB7A9', () => onOpenSettings('appearance'))}
              <div className="h-2 bg-[var(--wf-canvas)]" aria-hidden="true" />
              {cellRow('性能与存储', Gauge, '#1677FF', () => onOpenSettings('performance'))}
              {cellRow('代理池', Network, '#2AB7A9', () => onOpenSettings('proxy'))}
              {cellRow('备份与同步', Archive, '#4C8DFF', () => onOpenSettings('backup'))}
              {cellRow('从叠号导入', Upload, '#1677FF', () => onOpenSettings('backup'), '.maam')}
              {cellRow('软件更新', RefreshCw, '#1677FF', () => onOpenSettings('update'),
                hasUpdateAvailable ? '有新版本' : undefined)}
              {cellRow('账号健康检查', Gauge, '#2AB7A9', () => onOpenSettings('health'))}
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
                  {accounts.length === 0 ? '添加 AI / 社交平台账号，像加好友一样开始聊天。' : '换个关键词试试。'}
                </p>
                {accounts.length === 0 && (
                  <button type="button" onClick={onAddAccount}
                    className="wf-press mt-5 h-10 px-5 rounded-full inline-flex items-center gap-2 text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]">
                    <UserPlus className="w-4 h-4" /> 添加朋友
                  </button>
                )}
              </div>
            ) : view === 'contacts' ? (
              <>
                {/* WeChat contacts entry rows */}
                {entryRow('新的朋友', UserPlus, '#1677FF', onAddAccount)}
                {entryRow('从叠号导入', Upload, '#1677FF', () => onOpenSettings('backup'), '.maam')}
                {onOpenBroadcast && entryRow('群聊', MessagesSquare, '#1677FF', onOpenBroadcast,
                  accounts.length < 2 ? '需 2 个账号' : `${accounts.length} 个账号可选`, accounts.length < 2)}
                {entryRow('标签 · 平台筛选', Tag, '#4C8DFF', () => {
                  const order: ('all' | 'intl' | 'cn' | 'social' | 'custom')[] = ['all', 'intl', 'cn', 'social', 'custom'];
                  setPlatformFilter(order[(order.indexOf(platformFilter) + 1) % order.length]);
                }, platformFilter === 'all' ? '全部' : platformFilter === 'intl' ? '国际 AI' : platformFilter === 'cn' ? '国内 AI' : platformFilter === 'social' ? '社交' : '自定义')}
                {renderGroup('pinned', '星标朋友', pinned)}
                {GROUP_ORDER.filter((p) => !isSocialPlatform(p)).map((p) =>
                  renderGroup(p, GROUP_LABEL[p], unpinned.filter((a) => accountPlatform(a) === p)))}
                {/* 社交 section: one group per social platform, after AI */}
                {SOCIAL_PLATFORM_IDS.some((p) =>
                  unpinned.some((a) => accountPlatform(a) === p)) && (
                  <p className="px-4 pt-3 pb-1 text-[12px] font-medium text-[var(--wf-tertiary)]">社交</p>
                )}
                {SOCIAL_PLATFORM_IDS.map((p) =>
                  renderGroup(p, GROUP_LABEL[p], unpinned.filter((a) => accountPlatform(a) === p)))}
              </>
            ) : (
              <>
                {messageOrder.map((a) => renderRow(a))}
              </>
            )
          )}
        </div>

      </div>
    </aside>
  );
};
