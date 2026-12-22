/**
 * Background keepalive policy (desktop), shared by main/viewManager and
 * unit tests. Levels mirror Android:
 *  - off:      hidden account views are background-throttled (timers
 *              slowed by Chromium), no power-save blocker. Most
 *              battery-friendly; background reply detection may lag.
 *  - standard: hidden account views stay unthrottled so streaming /
 *              reply detection continues in tray/minimized; the OS may
 *              still suspend the app / sleep. Default.
 *  - strong:   standard + powerSaveBlocker('prevent-app-suspension')
 *              (macOS App Nap / Windows suspension) and no auto-
 *              hibernate of open accounts. Most reliable, most battery.
 *              Does not stop the user closing the lid or shutting down.
 */
export type KeepAliveLevel = 'off' | 'standard' | 'strong';

export function normalizeKeepAliveLevel(raw: unknown): KeepAliveLevel {
  return raw === 'off' || raw === 'strong' ? raw : 'standard';
}

/** Chromium background throttling for an account view. */
export function shouldThrottleBackground(
  level: KeepAliveLevel,
  isVisible: boolean
): boolean {
  return level === 'off' && !isVisible;
}

export function needsPowerSaveBlocker(level: KeepAliveLevel): boolean {
  return level === 'strong';
}

export type PowerBlockerType =
  | 'prevent-display-sleep'
  | 'prevent-app-suspension';

/**
 * Which powerSaveBlocker (if any) the current settings call for.
 * preventSleep （防止系统休眠， device-local, default off) wins: it
 * keeps the display and system awake, which subsumes app-suspension
 * prevention. Otherwise strong keepalive only blocks app suspension
 * (display may still sleep). Null = no blocker, most battery-friendly.
 */
export function powerBlockerType(settings: {
  keepAliveLevel?: KeepAliveLevel | string;
  preventSleep?: boolean;
}): PowerBlockerType | null {
  if (settings?.preventSleep === true) return 'prevent-display-sleep';
  return normalizeKeepAliveLevel(settings?.keepAliveLevel) === 'strong'
    ? 'prevent-app-suspension'
    : null;
}

/**
 * Wake/focus de-jitter (叠号 v0.9.11 focus-jitter lesson): account
 * activation, overlay close, window focus and load-complete can
 * all wake the same tab within a few hundred ms; re-dispatching
 * resize/visibility/focus events each time makes SPAs relayout
 * and steal input focus repeatedly. A wake inside the window is
 * redundant unless it newly requests keyboard focus.
 */
export const WAKE_DEDUPE_MS = 400;

export function shouldWakeTab(input: {
  now: number;
  lastWakeAt: number;
  lastWakeFocused: boolean;
  focus: boolean;
}): boolean {
  if (input.lastWakeAt <= 0) return true;
  if (input.now - input.lastWakeAt >= WAKE_DEDUPE_MS) return true;
  return input.focus && !input.lastWakeFocused;
}

/** Auto-hibernate of idle hidden accounts (pinned/visible excluded by caller). */
export function shouldAutoHibernate(
  level: KeepAliveLevel,
  autoHibernateMinutes: number
): boolean {
  if (level === 'strong') return false;
  return Number.isFinite(autoHibernateMinutes) && autoHibernateMinutes > 0;
}

/**
 * Smart-keepalive presets (Settings → 性能与存储）. The limit presets
 * are the only values the settings UI offers; a legacy stored value
 * (e.g. the old default 6) stays selectable as "current" until the
 * user picks a preset, so opening Settings never silently rewrites it.
 * electron/viewManager clamps the live cap via clampKeepAliveCap
 * (max 24, matching the largest preset).
 */
export const KEEPALIVE_LIMIT_PRESETS = [4, 10, 16, 24] as const;
export const IDLE_RECYCLE_MINUTE_PRESETS = [0, 5, 10, 15, 30, 60, 120] as const;
export const QUOTA_INTERVAL_MINUTE_PRESETS = [0, 5, 15, 30, 60] as const;

/** Hard ceiling for live (non-hibernated) accounts in viewManager. */
export const KEEPALIVE_CAP_MAX = 24;

/** Live-account cap from the maxActiveAccounts setting (default 6). */
export function clampKeepAliveCap(raw: number | undefined | null): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 6;
  return Math.min(KEEPALIVE_CAP_MAX, Math.max(1, n));
}

/**
 * Main-process quota sweep gate: honors the user's interval pref
 * (0 = off) and the 协议直连 master switch. lastSweepAt=0 (startup
 * kickoff) is always due when enabled.
 */
export function quotaSweepDue(input: {
  now: number;
  lastSweepAt: number;
  intervalMinutes: number;
  protocolDirectEnabled: boolean;
}): boolean {
  if (!input.protocolDirectEnabled) return false;
  const interval = normalizeQuotaIntervalMinutes(input.intervalMinutes);
  if (interval <= 0) return false;
  if (input.lastSweepAt <= 0) return true;
  return input.now - input.lastSweepAt >= interval * 60_000;
}

export function keepAliveLimitOptions(current: number): number[] {
  const presets: number[] = [...KEEPALIVE_LIMIT_PRESETS];
  return presets.includes(current) ? presets : [current, ...presets];
}

/** Idle-recycle minutes: preset values pass, anything else = 30. */
export function normalizeIdleRecycleMinutes(raw: unknown): number {
  return (IDLE_RECYCLE_MINUTE_PRESETS as readonly number[]).includes(raw as number)
    ? (raw as number)
    : 30;
}

/** Background quota-refresh interval: preset values pass, else 15. */
export function normalizeQuotaIntervalMinutes(raw: unknown): number {
  return (QUOTA_INTERVAL_MINUTE_PRESETS as readonly number[]).includes(raw as number)
    ? (raw as number)
    : 15;
}

/**
 * One-click light mode （一键轻量）: the settings bundle applied, and
 * the shape of the pre-light snapshot kept so 恢复原设置 can undo it
 * exactly. Quota interval lives in renderer prefs, the rest in
 * AppSettings.
 */
export interface LightModeBackup {
  keepAliveLevel: KeepAliveLevel;
  maxActiveAccounts: number;
  autoHibernateMinutes: number;
  onlyKeepCurrentAlive: boolean;
  quotaIntervalMinutes: number;
}

export const LIGHT_MODE_SETTINGS: LightModeBackup = {
  keepAliveLevel: 'off',
  maxActiveAccounts: 4,
  autoHibernateMinutes: 5,
  onlyKeepCurrentAlive: true,
  quotaIntervalMinutes: 60,
};

export function normalizeLightModeBackup(raw: unknown): LightModeBackup | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<LightModeBackup>;
  if (typeof b.maxActiveAccounts !== 'number' || !Number.isFinite(b.maxActiveAccounts)) {
    return null;
  }
  return {
    keepAliveLevel: normalizeKeepAliveLevel(b.keepAliveLevel),
    maxActiveAccounts: Math.min(50, Math.max(1, Math.round(b.maxActiveAccounts))),
    autoHibernateMinutes: normalizeIdleRecycleMinutes(b.autoHibernateMinutes),
    onlyKeepCurrentAlive: b.onlyKeepCurrentAlive === true,
    quotaIntervalMinutes: normalizeQuotaIntervalMinutes(b.quotaIntervalMinutes),
  };
}

/**
 * Egress bucket for 同代理仅保活当前： accounts sharing a proxy share a
 * bucket; an empty per-account proxy falls back to the global proxy
 * (empty global = system/direct, one shared bucket). The key may
 * contain proxy credentials — internal comparison only, never display.
 */
export function proxyBucket(proxyUrl: string, globalProxyUrl: string): string {
  const effective = (proxyUrl || '').trim() || (globalProxyUrl || '').trim();
  return effective.replace(/\/+$/, '').toLowerCase();
}

export interface SameProxyAccount {
  id: string;
  proxyUrl: string;
  pinned: boolean;
}

/**
 * 同代理仅保活当前 candidates: live accounts sharing the active
 * account's proxy bucket, excluding the visible (active/split) and
 * pinned accounts. Pure so the policy is unit-testable.
 */
export function sameProxyHibernateCandidates(
  accounts: readonly SameProxyAccount[],
  activeId: string | null,
  visibleIds: ReadonlySet<string>,
  liveIds: ReadonlySet<string>,
  globalProxyUrl: string
): string[] {
  const active = accounts.find((a) => a.id === activeId);
  if (!active) return [];
  const bucket = proxyBucket(active.proxyUrl, globalProxyUrl);
  return accounts
    .filter((a) =>
      a.id !== active.id
      && !a.pinned
      && !visibleIds.has(a.id)
      && liveIds.has(a.id)
      && proxyBucket(a.proxyUrl, globalProxyUrl) === bucket)
    .map((a) => a.id);
}

/** Account overview panel counts (Settings → 性能与存储）. */
export interface AccountOverview {
  total: number;
  loggedIn: number;
  needsLogin: number;
  live: number;
  sleeping: number;
  quotaWarn: number;
  unread: number;
}

export interface OverviewAccountState {
  status?: string;
  needsLogin?: boolean;
  profileSyncState?: string;
  quotaAlert?: 'exhausted' | 'low' | null;
  unreadCount?: number;
}

const LOGGED_IN_STATES = new Set([
  'synced', 'logged_in_syncing', 'sync_uncertain', 'sync_failed',
]);

export function accountOverview(
  states: readonly OverviewAccountState[]
): AccountOverview {
  const out: AccountOverview = {
    total: states.length, loggedIn: 0, needsLogin: 0,
    live: 0, sleeping: 0, quotaWarn: 0, unread: 0,
  };
  for (const s of states) {
    if (!s.needsLogin && s.profileSyncState && LOGGED_IN_STATES.has(s.profileSyncState)) {
      out.loggedIn += 1;
    }
    if (s.needsLogin || s.profileSyncState === 'not_logged_in') out.needsLogin += 1;
    if (s.status === 'active' || s.status === 'loading') out.live += 1;
    if (!s.status || s.status === 'sleeping') out.sleeping += 1;
    if (s.quotaAlert) out.quotaWarn += 1;
    out.unread += Math.max(0, s.unreadCount ?? 0);
  }
  return out;
}

/** Persisted local session: which accounts were open + their tab URLs. */
export interface SessionState {
  openAccountIds: string[];
  tabs: Record<string, { urls: string[]; activeIndex: number }>;
  savedAt: number;
}

export const EMPTY_SESSION: SessionState = {
  openAccountIds: [],
  tabs: {},
  savedAt: 0,
};

const MAX_TABS_PER_ACCOUNT = 6;

function cleanUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url) || url.length > 2048) return null;
  return url;
}

/**
 * Sanitize a persisted session against the accounts that still exist.
 * Unknown accounts, non-http(s) URLs and excess tabs are dropped;
 * activeIndex is clamped. Never throws on corrupt input.
 */
export function sanitizeSession(
  raw: unknown,
  validAccountIds: ReadonlySet<string>
): SessionState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SESSION, tabs: {} };
  const input = raw as Partial<SessionState>;
  const tabs: SessionState['tabs'] = {};
  if (input.tabs && typeof input.tabs === 'object') {
    for (const [id, entry] of Object.entries(input.tabs)) {
      if (!validAccountIds.has(id) || !entry || typeof entry !== 'object') {
        continue;
      }
      const urls = (Array.isArray(entry.urls) ? entry.urls : [])
        .map(cleanUrl)
        .filter((u): u is string => u !== null)
        .slice(0, MAX_TABS_PER_ACCOUNT);
      if (urls.length === 0) continue;
      const activeIndex = Math.min(
        urls.length - 1,
        Math.max(0, Math.floor(Number(entry.activeIndex) || 0))
      );
      tabs[id] = { urls, activeIndex };
    }
  }
  const openAccountIds = (
    Array.isArray(input.openAccountIds) ? input.openAccountIds : []
  ).filter(
    (id, idx, arr): id is string =>
      typeof id === 'string' &&
      validAccountIds.has(id) &&
      arr.indexOf(id) === idx
  );
  return {
    openAccountIds,
    tabs,
    savedAt: typeof input.savedAt === 'number' ? input.savedAt : 0,
  };
}
