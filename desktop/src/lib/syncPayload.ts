/**
 * NAS WebDAV 三端同步载荷（与 Android 完全一致的明文结构）。
 *
 * 文件：配置目录下的 `ai-pro-sync.enc.json`（URL 以 .json 结尾则原样使用）。
 * 信封（见 electron/configCrypto.ts encryptSyncJson）：
 *   { format:"mh-encrypted-backup", version:1, kdf:"pbkdf2-sha256-120k",
 *     salt:b64(16B), iv:b64(12B), data:b64(AES-256-GCM 密文‖16B tag) }
 *   密钥 = PBKDF2-HMAC-SHA256(同步密码, salt, 120000, 32B)。
 * 明文（本文件）：
 *   { syncVersion:1, updatedAt:epochMs, device:"android"|"windows"|"macos",
 *     accounts:[{id,name,platform,url,pinned,tags,note,syncLoginState}],
 *     prompts:[...], notebook:[...], settings:{safe keys only},
 *     sessions:[{accountId,platform,updatedAt,cookies:[...],localStorage?}] }
 * 登录态（Cookie/localStorage）只出现在逐账号 opt-in（syncLoginState）
 * 的 sessions 里，随同一 AES-GCM 信封加密；未开启的账号绝不导出。
 * 不含代理密码 / PIN / WebDAV 密码 / 同步密码。
 * 合并按 id；session 按 updatedAt 新者胜，旧 session 不覆盖本地新登录。
 */
import type { Account, AppSettings, NoteItem } from '../types';

/** Fallback home URLs when a payload account has url='' (Android).
 *  Mirrors PLATFORM_HOME_URL in types.ts; kept local so this module
 *  stays importable by node --experimental-strip-types tests. */
const PLATFORM_HOME_FALLBACK: Record<string, string> = {
  muse: 'https://muse.ai', hark: 'https://hark.com',
  chatgpt: 'https://chatgpt.com', claude: 'https://claude.ai',
  gemini: 'https://gemini.google.com', grok: 'https://grok.com',
  perplexity: 'https://www.perplexity.ai',
  copilot: 'https://copilot.microsoft.com', poe: 'https://poe.com',
  metaai: 'https://www.meta.ai', deepseek: 'https://chat.deepseek.com',
  doubao: 'https://www.doubao.com', kimi: 'https://kimi.moonshot.cn',
  qianwen: 'https://www.qianwen.com', wenxin: 'https://yiyan.baidu.com',
  chatglm: 'https://chatglm.cn', yuanbao: 'https://yuanbao.tencent.com',
  xinghuo: 'https://xinghuo.xfyun.cn', hailuo: 'https://hailuoai.com',
  stepfun: 'https://chat.stepfun.com', custom: 'https://example.com',
};
import type { PromptTemplate } from './features';

export type SyncDevice = 'android' | 'windows' | 'macos';

export interface SyncAccount {
  id: string;
  name: string;
  platform: string;
  url: string;
  pinned: boolean;
  tags: string[];
  note: string;
  /** Opt-in to login-state sync; undefined in old payloads (keep local). */
  syncLoginState?: boolean;
}

/** One cookie in a synced session. expires = epoch seconds. */
export interface SyncCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: 'lax' | 'strict' | 'no_restriction' | 'unspecified';
}

export interface SyncLocalStorage {
  origin: string;
  items: Record<string, string>;
}

/** Encrypted login state for one opted-in account. */
export interface SyncSession {
  accountId: string;
  platform: string;
  /** When the session content last changed on the exporting device. */
  updatedAt: number;
  cookies: SyncCookie[];
  localStorage?: SyncLocalStorage[];
}

export interface SyncPayload {
  syncVersion: 1;
  updatedAt: number;
  device: SyncDevice;
  accounts: SyncAccount[];
  prompts: PromptTemplate[];
  notebook: NoteItem[];
  settings: Record<string, unknown>;
  sessions: SyncSession[];
}

/** Settings keys safe to sync across devices (no secrets, no device-local). */
export const SYNC_SAFE_SETTING_KEYS = [
  'theme',
  'uiFontScale',
  'muteNotifications',
  'minimalCache',
  'autoHibernateMinutes',
  'maxActiveAccounts',
  'onlyKeepCurrentAlive',
  'preloadAccounts',
  'defaultUrl',
  'dynamicAccent',
] as const;

export function buildSyncPayload(input: {
  accounts: Account[];
  prompts: PromptTemplate[];
  notes: NoteItem[];
  settings: AppSettings;
  device: SyncDevice;
  updatedAt?: number;
  /** Sessions for opted-in accounts only; caller collects + filters. */
  sessions?: SyncSession[];
}): SyncPayload {
  const settings: Record<string, unknown> = {};
  for (const key of SYNC_SAFE_SETTING_KEYS) {
    const v = (input.settings as unknown as Record<string, unknown>)[key];
    if (v !== undefined) settings[key] = v;
  }
  return {
    syncVersion: 1,
    updatedAt: input.updatedAt ?? Date.now(),
    device: input.device,
    accounts: input.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      platform: a.platform ?? 'muse',
      url: a.url,
      pinned: Boolean(a.pinned),
      tags: [...(a.tags ?? [])],
      note: a.note ?? '',
      syncLoginState: Boolean(a.syncLoginState),
    })),
    prompts: input.prompts.map((p) => ({ ...p })),
    notebook: input.notes.map((n) => ({ ...n, tags: [...n.tags] })),
    settings,
    sessions: (input.sessions ?? []).map((s) => ({
      ...s,
      cookies: s.cookies.map((c) => ({ ...c })),
      ...(s.localStorage
        ? { localStorage: s.localStorage.map((l) => ({ origin: l.origin, items: { ...l.items } })) }
        : {}),
    })),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Validate/normalize a decrypted payload; throws on a foreign shape. */
export function parseSyncPayload(jsonText: string): SyncPayload {
  const raw = JSON.parse(jsonText) as unknown;
  if (!isObj(raw) || raw.syncVersion !== 1 || !Array.isArray(raw.accounts)) {
    throw new Error('不是 AI Pro 同步文件（syncVersion 不匹配）');
  }
  const accounts: SyncAccount[] = [];
  for (const item of raw.accounts) {
    if (!isObj(item) || !str(item.id)) continue;
    const platform = str(item.platform, 'muse');
    accounts.push({
      id: str(item.id),
      name: str(item.name, '未命名账号'),
      platform,
      // Android stores url='' for built-in platforms; fall back to home.
      url: str(item.url)
        || PLATFORM_HOME_FALLBACK[platform]
        || PLATFORM_HOME_FALLBACK.muse,
      pinned: Boolean(item.pinned),
      // Desktop tags are an array; Android historically a comma string.
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : typeof item.tags === 'string'
          ? item.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12)
          : [],
      note: str(item.note),
      ...(typeof item.syncLoginState === 'boolean'
        ? { syncLoginState: item.syncLoginState }
        : {}),
    });
  }
  const prompts: PromptTemplate[] = [];
  if (Array.isArray(raw.prompts)) {
    for (const item of raw.prompts) {
      if (!isObj(item) || !str(item.id) || !str(item.title) || !str(item.body)) continue;
      prompts.push({
        id: str(item.id),
        title: str(item.title),
        body: str(item.body),
        category: str(item.category, '未分类'),
        pinned: Boolean(item.pinned),
        useCount: num(item.useCount),
        updatedAt: num(item.updatedAt),
      });
    }
  }
  const notebook: NoteItem[] = [];
  if (Array.isArray(raw.notebook)) {
    for (const item of raw.notebook) {
      if (!isObj(item) || !str(item.id)) continue;
      if (typeof item.title !== 'string' || typeof item.body !== 'string') continue;
      notebook.push({
        id: str(item.id),
        title: item.title,
        body: item.body,
        tags: Array.isArray(item.tags)
          ? item.tags.filter((t): t is string => typeof t === 'string')
          : [],
        pinned: Boolean(item.pinned),
        createdAt: num(item.createdAt, Date.now()),
        updatedAt: num(item.updatedAt, Date.now()),
      });
    }
  }
  const settings: Record<string, unknown> = {};
  if (isObj(raw.settings)) {
    for (const key of SYNC_SAFE_SETTING_KEYS) {
      if (key in raw.settings) settings[key] = raw.settings[key];
    }
  }
  const device: SyncDevice =
    raw.device === 'android' || raw.device === 'macos' ? raw.device : 'windows';
  return {
    syncVersion: 1,
    updatedAt: num(raw.updatedAt),
    device,
    accounts,
    prompts,
    notebook,
    settings,
    sessions: parseSyncSessions(raw.sessions),
  };
}

/** Caps so a hostile/corrupt sync file cannot blow up cookie stores. */
export const SYNC_SESSION_LIMITS = {
  sessions: 100,
  cookiesPerSession: 400,
  cookieName: 256,
  cookieValue: 8192,
  localStorageOrigins: 4,
  localStorageBytes: 512 * 1024,
} as const;

const SAME_SITE = ['lax', 'strict', 'no_restriction', 'unspecified'] as const;

/** Validate/normalize sessions from a decrypted payload (tolerant). */
export function parseSyncSessions(raw: unknown): SyncSession[] {
  if (!Array.isArray(raw)) return [];
  const sessions: SyncSession[] = [];
  for (const item of raw.slice(0, SYNC_SESSION_LIMITS.sessions)) {
    if (!isObj(item) || !str(item.accountId)) continue;
    const cookies: SyncCookie[] = [];
    if (Array.isArray(item.cookies)) {
      for (const c of item.cookies.slice(0, SYNC_SESSION_LIMITS.cookiesPerSession)) {
        if (!isObj(c)) continue;
        const name = str(c.name).trim();
        const domain = str(c.domain).trim().toLowerCase();
        if (!name || name.length > SYNC_SESSION_LIMITS.cookieName) continue;
        if (!domain || domain.length > 253 || /[\s/]/.test(domain)) continue;
        const value = typeof c.value === 'string' ? c.value : '';
        if (value.length > SYNC_SESSION_LIMITS.cookieValue) continue;
        const expires = num(c.expires) || num(c.expirationDate);
        cookies.push({
          name,
          value,
          domain,
          path: str(c.path, '/').startsWith('/') ? str(c.path, '/').slice(0, 512) : '/',
          ...(expires > 0 ? { expires: Math.floor(expires) } : {}),
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
          ...(SAME_SITE.includes(c.sameSite as typeof SAME_SITE[number])
            ? { sameSite: c.sameSite as SyncCookie['sameSite'] }
            : {}),
        });
      }
    }
    if (cookies.length === 0) continue;
    const localStorage: SyncLocalStorage[] = [];
    let lsBytes = 0;
    if (Array.isArray(item.localStorage)) {
      for (const entry of item.localStorage.slice(0, SYNC_SESSION_LIMITS.localStorageOrigins)) {
        if (!isObj(entry) || !str(entry.origin) || !isObj(entry.items)) continue;
        let origin: string;
        try {
          const u = new URL(str(entry.origin));
          if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
          origin = u.origin;
        } catch { continue; }
        const items: Record<string, string> = {};
        for (const [k, v] of Object.entries(entry.items)) {
          if (typeof v !== 'string' || k.length > 512) continue;
          lsBytes += k.length + v.length;
          if (lsBytes > SYNC_SESSION_LIMITS.localStorageBytes) break;
          items[k] = v;
        }
        if (Object.keys(items).length > 0) localStorage.push({ origin, items });
      }
    }
    sessions.push({
      accountId: str(item.accountId),
      platform: str(item.platform, 'muse'),
      updatedAt: num(item.updatedAt),
      cookies,
      ...(localStorage.length > 0 ? { localStorage } : {}),
    });
  }
  return sessions;
}

/**
 * Canonical cookie string for change detection (hash it in the caller).
 * Sorted name=value@domain/path so ordering never fakes a change.
 */
export function canonicalSessionCookies(cookies: SyncCookie[]): string {
  return cookies
    .map((c) => `${c.name}=${c.value}@${c.domain}${c.path}`)
    .sort()
    .join('\n');
}

/**
 * Session merge rule: newer remote wins; an older/equal remote never
 * overwrites a fresher local login. localUpdatedAt=0 means this device
 * has no tracked session yet (first sync) — apply, caller notifies.
 */
export function shouldApplySession(
  localUpdatedAt: number,
  remoteUpdatedAt: number
): boolean {
  if (remoteUpdatedAt <= 0) return false;
  return localUpdatedAt <= 0 || remoteUpdatedAt > localUpdatedAt;
}

/**
 * Convert a legacy desktop export (ai-pro-config.encrypted.json plaintext:
 * {accounts:[full Account], settings, notes}) into a sync payload so the
 * old WebDAV file can still be read as a fallback. Secrets are dropped.
 */
export function legacyConfigToSyncPayload(jsonText: string): SyncPayload {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  if (!Array.isArray(raw.accounts)) throw new Error('旧同步文件缺少 accounts');
  const accounts = (raw.accounts as Record<string, unknown>[]).filter(isObj);
  return parseSyncPayload(
    JSON.stringify({
      syncVersion: 1,
      updatedAt: 0,
      device: 'windows',
      accounts: accounts.map((a) => ({
        id: a.id,
        name: a.name,
        platform: a.platform,
        url: a.url,
        pinned: a.pinned,
        tags: a.tags,
        note: a.note,
      })),
      prompts: [],
      notebook: Array.isArray(raw.notes) ? raw.notes : [],
      settings: isObj(raw.settings) ? raw.settings : {},
    })
  );
}

export interface SyncMergeResult {
  accounts: Account[];
  prompts: PromptTemplate[];
  notes: NoteItem[];
  settingsPatch: Partial<AppSettings>;
  addedAccounts: number;
  updatedAccounts: number;
}

/**
 * Merge remote into local by id. Existing accounts keep local-only fields
 * (avatar, proxy, color, custom identity, zoom, mute, group, memo);
 * synced fields (name/platform/url/pinned/tags/note) take remote values,
 * except a locally customized name (customName) is never overwritten.
 * Notes/prompts: newer updatedAt wins. Nothing is deleted by a merge.
 */
export function mergeSyncPayload(
  local: { accounts: Account[]; prompts: PromptTemplate[]; notes: NoteItem[] },
  remote: SyncPayload,
  makeAccount: (sync: SyncAccount) => Account
): SyncMergeResult {
  const byId = new Map(local.accounts.map((a) => [a.id, a]));
  let added = 0;
  let updated = 0;
  const accounts = [...local.accounts];
  for (const sync of remote.accounts) {
    const existing = byId.get(sync.id);
    if (!existing) {
      accounts.push(makeAccount(sync));
      added += 1;
      continue;
    }
    const idx = accounts.findIndex((a) => a.id === sync.id);
    accounts[idx] = {
      ...existing,
      name: existing.customName ? existing.name : sync.name,
      platform: sync.platform as Account['platform'],
      url: sync.url,
      pinned: sync.pinned,
      tags: [...sync.tags],
      note: sync.note,
      // Opt-in flag travels with the account (old payloads keep local).
      syncLoginState: sync.syncLoginState ?? existing.syncLoginState,
    };
    updated += 1;
  }

  const mergeByUpdatedAt = <T extends { id: string; updatedAt: number }>(
    localList: T[],
    remoteList: T[]
  ): T[] => {
    const map = new Map(localList.map((x) => [x.id, x]));
    for (const item of remoteList) {
      const cur = map.get(item.id);
      if (!cur || item.updatedAt >= cur.updatedAt) map.set(item.id, item);
    }
    return [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  };

  return {
    accounts,
    prompts: mergeByUpdatedAt(local.prompts, remote.prompts),
    notes: mergeByUpdatedAt(local.notes, remote.notebook),
    settingsPatch: { ...(remote.settings as Partial<AppSettings>) },
    addedAccounts: added,
    updatedAccounts: updated,
  };
}
