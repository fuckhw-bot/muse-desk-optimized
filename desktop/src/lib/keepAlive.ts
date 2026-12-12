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

/** Auto-hibernate of idle hidden accounts (pinned/visible excluded by caller). */
export function shouldAutoHibernate(
  level: KeepAliveLevel,
  autoHibernateMinutes: number
): boolean {
  if (level === 'strong') return false;
  return Number.isFinite(autoHibernateMinutes) && autoHibernateMinutes > 0;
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
