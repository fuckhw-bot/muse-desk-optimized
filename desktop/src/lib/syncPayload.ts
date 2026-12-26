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
 *     deviceName?:string（可选，旧端忽略；仅用于状态显示）,
 *     accounts:[{id,name,platform,url,pinned,tags,note,syncLoginState,
 *       avatarUrl?,quotaLabel?,quotaCheckedAt?,quotaUnknownReason?}],
 *     prompts:[...], notebook:[...], settings:{safe keys only},
 *     sessions:[{accountId,platform,updatedAt,cookies:[...],localStorage?}] }
 * Android 差异（解析时归一化）：notebook 可能是 notes.md 原文字符串、
 * prompts 可能只有 {title,body} 无 id、tags 可能是逗号字符串、url 可能为 ''。
 * 登录态（Cookie/localStorage）随同一 AES-GCM 信封加密。NAS 同步只
 * 收集逐账号 opt-in（syncLoginState）的 sessions；用户显式加密导出
 * 则包含全部账号登录态，显式导入也强制恢复（见 force 决策函数）。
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
  stepfun: 'https://chat.stepfun.com',
  tiktok: 'https://www.tiktok.com', whatsapp: 'https://web.whatsapp.com',
  telegram: 'https://web.telegram.org',
  instagram: 'https://www.instagram.com',
  facebook: 'https://www.facebook.com', x: 'https://x.com',
  custom: 'https://example.com',
};
import type { PromptTemplate } from './features';
import {
  IMPORT_CAPS, capString, dedupeById, isHttpUrl, sanitizeSyncSettings,
} from './sanitize.ts';
import { accountEmailFromRecord, normalizeAccountEmail } from './accountEmail.ts';

export type SyncDevice = 'android' | 'windows' | 'macos';

export interface SyncAccount {
  id: string;
  name: string;
  platform: string;
  url: string;
  pinned: boolean;
  tags: string[];
  note: string;
  accountEmail?: string;
  /** Per-account IANA timezone; undefined in old payloads (keep local). */
  timezone?: string;
  /** Opt-in to login-state sync; undefined in old payloads (keep local). */
  syncLoginState?: boolean;
  /** Identity + quota snapshot so every end shows the same face and
   *  quota line without re-probing. Quota merges newer-checkedAt-wins. */
  avatarUrl?: string;
  quotaLabel?: string;
  quotaCheckedAt?: number;
  quotaUnknownReason?: string;
  /** Fingerprint prefs; always written by current builds (''/auto =
   *  cleared) so clearing on one end propagates. Undefined in old
   *  payloads = keep local (same rule as timezone). */
  userAgentPreset?: string;
  customUserAgent?: string;
  language?: string;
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

/** Encrypted login state for one account. */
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
  /** Optional human-readable device name (hostname / phone model).
   *  Absent in payloads from older builds; display-only, never trusted. */
  deviceName?: string;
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
  deviceName?: string;
  updatedAt?: number;
  /** Sessions collected by the caller (NAS sync: opt-in only;
   *  explicit encrypted export: every account). */
  sessions?: SyncSession[];
}): SyncPayload {
  const settings: Record<string, unknown> = {};
  for (const key of SYNC_SAFE_SETTING_KEYS) {
    const v = (input.settings as unknown as Record<string, unknown>)[key];
    if (v !== undefined) settings[key] = v;
  }
  const deviceName = (input.deviceName ?? '').trim().slice(0, 64);
  return {
    syncVersion: 1,
    updatedAt: input.updatedAt ?? Date.now(),
    device: input.device,
    ...(deviceName ? { deviceName } : {}),
    accounts: input.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      platform: a.platform ?? 'muse',
      url: a.url,
      pinned: Boolean(a.pinned),
      tags: [...(a.tags ?? [])],
      note: a.note ?? '',
      ...(normalizeAccountEmail(a.accountEmail) ? { accountEmail: normalizeAccountEmail(a.accountEmail)! } : {}),
      ...(a.timezone ? { timezone: a.timezone } : {}),
      syncLoginState: Boolean(a.syncLoginState),
      ...(a.avatarUrl && /^https:\/\//i.test(a.avatarUrl)
        ? { avatarUrl: a.avatarUrl.slice(0, 2048) } : {}),
      ...(a.quotaLabel ? { quotaLabel: a.quotaLabel.slice(0, 120) } : {}),
      ...(a.quotaCheckedAt ? { quotaCheckedAt: a.quotaCheckedAt } : {}),
      ...(a.quotaUnknownReason
        ? { quotaUnknownReason: a.quotaUnknownReason } : {}),
      userAgentPreset: a.userAgentPreset ?? 'auto',
      customUserAgent: a.customUserAgent ?? '',
      language: a.language ?? '',
    })),
    prompts: input.prompts.map((p) => ({ ...p })),
    notebook: input.notes.map((n) => ({ ...n, tags: [...n.tags] })),
    settings,
    // Never export expired / malformed-domain cookies: the receiving
    // device would drop them anyway, and a stale cookie must not make
    // an old session look applicable. Sessions left empty are omitted.
    sessions: (input.sessions ?? [])
      .map((s) => ({
        ...s,
        cookies: sanitizeSyncCookies(s.cookies),
        ...(s.localStorage
          ? { localStorage: s.localStorage.map((l) => ({ origin: l.origin, items: { ...l.items } })) }
          : {}),
      }))
      .filter((s) => s.cookies.length > 0),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Mirror of normalizeCustomUserAgent (types.ts), '' = cleared/invalid. */
function validSyncCustomUa(raw: string): string {
  const ua = raw.replace(/\s+/g, ' ').trim();
  if (!ua) return '';
  if (ua.length < 20 || ua.length > 512) return '';
  if (!/^Mozilla\/5\.0 \(/.test(ua)) return '';
  if (/electron|aipro|ai\s?pro|musedesk|webview/i.test(ua)) return '';
  return ua;
}

/** Mirror of normalizeAccountLanguage (types.ts), '' = cleared/invalid. */
function validSyncLanguage(raw: string): string {
  const tags: string[] = [];
  for (const part of raw.split(',')) {
    const tag = part.split(';')[0].trim();
    if (!tag || tag === '*') continue;
    if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag)) return '';
    if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag);
    if (tags.length >= 6) break;
  }
  const joined = tags.join(',');
  return joined.length <= 64 ? joined : '';
}

/** Validate/normalize a decrypted payload; throws on a foreign shape. */
export function parseSyncPayload(jsonText: string): SyncPayload {
  const raw = JSON.parse(jsonText) as unknown;
  if (!isObj(raw) || raw.syncVersion !== 1 || !Array.isArray(raw.accounts)) {
    throw new Error('不是 AI Pro 同步文件（syncVersion 不匹配）');
  }
  const parsedAccounts: SyncAccount[] = [];
  for (const item of raw.accounts) {
    if (!isObj(item) || !str(item.id)) continue;
    const rawPlatform = str(item.platform, 'muse');
    const platform = rawPlatform in PLATFORM_HOME_FALLBACK ? rawPlatform : 'custom';
    parsedAccounts.push({
      id: capString(item.id, 128),
      name: capString(item.name, IMPORT_CAPS.name) || '未命名账号',
      platform,
      // Android stores url='' for built-in platforms; fall back to home.
      // Non-http(s) schemes (file:, javascript:) never survive sync.
      url: isHttpUrl(item.url)
        ? item.url
        : PLATFORM_HOME_FALLBACK[platform] || PLATFORM_HOME_FALLBACK.muse,
      pinned: Boolean(item.pinned),
      // Desktop tags are an array; Android historically a comma string.
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : typeof item.tags === 'string'
          ? item.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12)
          : [],
      note: capString(item.note, IMPORT_CAPS.note),
      ...(accountEmailFromRecord(item) ? { accountEmail: accountEmailFromRecord(item)! } : {}),
      ...(typeof item.timezone === 'string' && item.timezone.trim()
        ? { timezone: item.timezone.trim().slice(0, 64) } : {}),
      ...(typeof item.syncLoginState === 'boolean'
        ? { syncLoginState: item.syncLoginState }
        : {}),
      ...(typeof item.avatarUrl === 'string'
          && /^https:\/\//i.test(item.avatarUrl)
        ? { avatarUrl: item.avatarUrl.slice(0, 2048) } : {}),
      // Other ends may call the quota line quotaText.
      ...((str(item.quotaLabel) || str(item.quotaText))
        ? { quotaLabel: capString(str(item.quotaLabel) || str(item.quotaText), 120) }
        : {}),
      ...(num(item.quotaCheckedAt) > 0
        ? { quotaCheckedAt: Math.floor(num(item.quotaCheckedAt)) } : {}),
      ...(str(item.quotaUnknownReason)
        ? { quotaUnknownReason: str(item.quotaUnknownReason).slice(0, 32) }
        : {}),
      // Fingerprint: validate like types.ts (preset allow-list, UA
      // shape without embedded-shell tokens, language tag list);
      // invalid values are dropped, never applied.
      ...(typeof item.userAgentPreset === 'string'
        && ['auto', 'windows-chrome', 'macos-chrome', 'linux-chrome']
          .includes(item.userAgentPreset)
        ? { userAgentPreset: item.userAgentPreset } : {}),
      ...(typeof item.customUserAgent === 'string'
        ? { customUserAgent: validSyncCustomUa(item.customUserAgent) }
        : {}),
      ...(typeof item.language === 'string'
        ? { language: validSyncLanguage(item.language) } : {}),
    });
  }
  const accounts = dedupeById(parsedAccounts, IMPORT_CAPS.accounts);
  const prompts: PromptTemplate[] = [];
  if (Array.isArray(raw.prompts)) {
    for (const item of raw.prompts) {
      if (!isObj(item) || !str(item.title) || !str(item.body)) continue;
      prompts.push({
        // Android templates carry only {title,body}; synthesize a
        // stable id from the title (Android merges prompts by title)
        // so they survive the trip instead of being dropped.
        id: str(item.id) || `android-prompt-${stableHash(str(item.title))}`,
        title: capString(item.title, IMPORT_CAPS.name),
        body: capString(item.body, IMPORT_CAPS.promptBody),
        category: str(item.category, '未分类'),
        pinned: Boolean(item.pinned),
        useCount: num(item.useCount),
        updatedAt: num(item.updatedAt) || num(raw.updatedAt),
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
        title: capString(item.title, IMPORT_CAPS.name),
        body: capString(item.body, IMPORT_CAPS.noteBody),
        tags: Array.isArray(item.tags)
          ? item.tags.filter((t): t is string => typeof t === 'string')
          : [],
        pinned: Boolean(item.pinned),
        createdAt: num(item.createdAt, Date.now()),
        updatedAt: num(item.updatedAt, Date.now()),
      });
    }
  } else if (typeof raw.notebook === 'string' && raw.notebook.trim()) {
    // Android notebook is the raw notes.md text. Keep it as one stable
    // note instead of dropping it (a later desktop upload would
    // otherwise erase the phone's notebook from the sync file).
    const body = raw.notebook.slice(0, 256 * 1024);
    const firstLine = body.split('\n').map((l) => l.replace(/^#+\s*/, '').trim())
      .find(Boolean);
    notebook.push({
      id: 'android-notebook',
      title: (firstLine || '手机笔记本').slice(0, 80),
      body,
      tags: [],
      pinned: false,
      createdAt: num(raw.updatedAt) || Date.now(),
      updatedAt: num(raw.updatedAt) || Date.now(),
    });
  }
  let settings: Record<string, unknown> = {};
  if (isObj(raw.settings)) {
    const picked: Record<string, unknown> = {};
    for (const key of SYNC_SAFE_SETTING_KEYS) {
      if (key in raw.settings) picked[key] = raw.settings[key];
    }
    settings = sanitizeSyncSettings(picked);
  }
  const device: SyncDevice =
    raw.device === 'android' || raw.device === 'macos' ? raw.device : 'windows';
  const deviceName = str(raw.deviceName).trim().slice(0, 64);
  return {
    syncVersion: 1,
    updatedAt: num(raw.updatedAt),
    device,
    ...(deviceName ? { deviceName } : {}),
    accounts,
    prompts: dedupeById(prompts, IMPORT_CAPS.prompts),
    notebook: dedupeById(notebook, IMPORT_CAPS.notes),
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

/** Deterministic short hash (djb2) for synthesized ids; not security. */
function stableHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

/**
 * Cookie domain shape check (mirror Android SessionSync.validDomain):
 * optional leading dot, DNS labels of [a-z0-9-], no empty label, no
 * leading/trailing hyphen per label, at least one dot unless localhost.
 * Rejects public-suffix-ish single labels (".com") that Chromium would
 * refuse or, worse, scope to every site under the suffix.
 */
export function isValidCookieDomain(domain: string): boolean {
  const host = domain.trim().toLowerCase().replace(/^\./, '').replace(/\.$/, '');
  if (!host || host.length > 253) return false;
  if (host === 'localhost') return true;
  const labels = host.split('.');
  if (labels.length < 2) return false;
  return labels.every((l) =>
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(l) && l.length <= 63);
}

/**
 * True when a cookie domain equals an allowed platform domain or is a
 * subdomain of it. Empty allow-list matches nothing (session import
 * must fail closed, unlike pasted-cookie import).
 */
export function cookieDomainMatches(domain: string, allowed: string[]): boolean {
  if (!isValidCookieDomain(domain)) return false;
  const host = domain.trim().toLowerCase().replace(/^\./, '').replace(/\.$/, '');
  return allowed.some((a) => {
    const base = a.trim().toLowerCase().replace(/^\./, '').replace(/\.$/, '');
    return Boolean(base) && (host === base || host.endsWith(`.${base}`));
  });
}

/**
 * Drop expired cookies, invalid domains and duplicates (last wins per
 * name@domain/path). Used on export and on parse so an expired cookie
 * can neither leave nor enter a device via sync.
 */
export function sanitizeSyncCookies(
  cookies: SyncCookie[],
  nowSec: number = Math.floor(Date.now() / 1000)
): SyncCookie[] {
  const byKey = new Map<string, SyncCookie>();
  for (const c of cookies) {
    if (!c.name || !isValidCookieDomain(c.domain)) continue;
    if (c.expires && c.expires <= nowSec) continue;
    byKey.set(`${c.name}@${c.domain.toLowerCase()}${c.path || '/'}`, { ...c });
  }
  return [...byKey.values()].slice(0, SYNC_SESSION_LIMITS.cookiesPerSession);
}

/**
 * Cookies from a remote session that may actually be written locally:
 * sanitized + restricted to the account platform's domains.
 */
export function filterApplicableCookies(
  cookies: SyncCookie[],
  allowedDomains: string[],
  nowSec: number = Math.floor(Date.now() / 1000)
): SyncCookie[] {
  return sanitizeSyncCookies(cookies, nowSec)
    .filter((c) => cookieDomainMatches(c.domain, allowedDomains));
}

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
        if (!isValidCookieDomain(domain)) continue;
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
    // Expired cookies never enter this device; a session whose
    // cookies all expired is dropped entirely (not "applied" empty).
    const liveCookies = sanitizeSyncCookies(cookies);
    if (liveCookies.length === 0) continue;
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
      cookies: liveCookies,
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
 * Collect decision. NAS sync requires the master gate + per-account
 * opt-in; an explicit encrypted export (force) includes EVERY
 * account's session regardless of both gates. Domain filtering of
 * the cookies themselves always applies (caller side).
 */
export function shouldCollectSyncSession(input: {
  force: boolean;
  masterEnabled: boolean;
  optedIn: boolean;
}): boolean {
  if (input.force) return true;
  return input.masterEnabled && input.optedIn;
}

/**
 * Apply decision. NAS sync requires master gate + opt-in + newer-
 * wins; an explicit import (force) restores the session regardless
 * of all three. Domain/expiry filtering always applies (caller).
 */
export function shouldApplySyncSession(input: {
  force: boolean;
  masterEnabled: boolean;
  optedIn: boolean;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
}): boolean {
  if (input.force) return true;
  if (!input.masterEnabled || !input.optedIn) return false;
  return shouldApplySession(input.localUpdatedAt, input.remoteUpdatedAt);
}

/**
 * Parse text as a plain (unencrypted) sync payload, or null when it
 * is some other shape (legacy config, .maam, junk). Lets import
 * auto-detect a decrypted/plain sync payload without throwing.
 */
export function tryParseSyncPayload(jsonText: string): SyncPayload | null {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText) as unknown;
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.syncVersion !== 1 || !Array.isArray(raw.accounts)) {
    return null;
  }
  try {
    return parseSyncPayload(jsonText);
  } catch {
    return null;
  }
}

/**
 * Union of two session sets, per account the newer updatedAt wins.
 * Uploads merge the remote set in so a device that cannot collect a
 * session (master gate off, account asleep) never erases another
 * device's login state from the sync file. Caller filters to accounts
 * that still exist and still opt in, so opting out still purges.
 */
export function mergeSyncSessions(
  local: SyncSession[],
  remote: SyncSession[]
): SyncSession[] {
  const byId = new Map<string, SyncSession>();
  for (const s of remote) byId.set(s.accountId, s);
  for (const s of local) {
    const cur = byId.get(s.accountId);
    if (!cur || s.updatedAt >= cur.updatedAt) byId.set(s.accountId, s);
  }
  return [...byId.values()]
    .map((s) => ({ ...s, cookies: sanitizeSyncCookies(s.cookies) }))
    .filter((s) => s.cookies.length > 0)
    .slice(0, SYNC_SESSION_LIMITS.sessions);
}

// ------------------------------------------------- retry / auto-sync plan
// Pure decision helpers shared by the desktop main process (and
// mirrored in Android SessionSync) so the policy is unit-testable.

/**
 * Retry only transient failures: network error (status 0), timeout,
 * rate limit and server errors. Auth (401/403), missing file (404),
 * conflict (409/412) and other 4xx will not fix themselves.
 */
export function isRetryableSyncStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/** Exponential backoff for attempt 0,1,2…; honors Retry-After (capped). */
export function syncRetryDelayMs(
  attempt: number,
  retryAfterSec?: number
): number {
  if (retryAfterSec && retryAfterSec > 0) {
    return Math.min(retryAfterSec, 30) * 1000;
  }
  return Math.min(1000 * 2 ** Math.max(0, attempt), 15_000);
}

/** __Host- cookies must be host-only, Secure, Path=/ — writing
 *  them with a Domain attribute is rejected by Chromium and the
 *  login cookie silently never lands (叠号 v0.9.8 cookie-domain
 *  export lesson). __Secure- likewise requires Secure. */
export function cookieWriteShape(cookie: {
  name: string;
  domain: string;
  path?: string;
  secure?: boolean;
}): { domain?: string; path: string; secure: boolean } {
  const hostPrefix = cookie.name.startsWith('__Host-');
  return {
    ...(hostPrefix || !cookie.domain.startsWith('.')
      ? {} : { domain: cookie.domain }),
    path: hostPrefix ? '/' : (cookie.path || '/'),
    secure: cookie.secure === true || hostPrefix
      || cookie.name.startsWith('__Secure-'),
  };
}

export type AutoSyncPlan = 'none' | 'download' | 'upload' | 'merge-upload';

/**
 * Decide one auto-sync round. Remote newer + local changed merges
 * (download-merge, then upload the union) instead of either side
 * overwriting the other. First sync on a device (lastSyncAt=0) with
 * an existing remote file downloads: the local starter accounts must
 * not be pushed over the established sync file.
 */
export function planAutoSync(input: {
  remoteExists: boolean;
  remoteUpdatedAt: number;
  lastSyncAt: number;
  dataUpdatedAt: number;
  /** Newest collected session change, if probed. */
  sessionUpdatedAt?: number;
}): AutoSyncPlan {
  const remoteNewer = input.remoteExists
    && input.remoteUpdatedAt > input.lastSyncAt;
  const localDirty = input.dataUpdatedAt > input.lastSyncAt
    || (input.sessionUpdatedAt ?? 0) > input.lastSyncAt;
  // First sync normally downloads (starter accounts must not push
  // over the established file) — but a login session collected
  // AFTER the remote file was written is fresher than anything in
  // it: merging keeps that login instead of the download silently
  // overwriting it (叠号 v0.9.11 login-then-sync overwrite lesson).
  if (remoteNewer && input.lastSyncAt <= 0) {
    return (input.sessionUpdatedAt ?? 0) > input.remoteUpdatedAt
      ? 'merge-upload' : 'download';
  }
  if (remoteNewer && localDirty) return 'merge-upload';
  if (remoteNewer) return 'download';
  if (localDirty) return 'upload';
  return 'none';
}

// ------------------------------------------------------- sync status info
// Persisted inside settings.lastSyncNotice (a bookkeeping-only field
// in the store, so writing status never marks syncable data dirty).
// Plain-text notices from older builds parse as { notice }.

export interface SyncStatusInfo {
  /** Device that produced the last synced payload (self on upload). */
  device?: string;
  deviceName?: string;
  direction?: 'up' | 'down' | 'merge';
  /** Epoch ms of the next scheduled auto-sync retry, 0/absent = none. */
  nextRetryAt?: number;
  notice?: string;
}

const SYNC_STATUS_PREFIX = 'sync-status:';

export function encodeSyncStatus(info: SyncStatusInfo): string {
  const clean: SyncStatusInfo = {
    ...(info.device ? { device: info.device.slice(0, 32) } : {}),
    ...(info.deviceName ? { deviceName: info.deviceName.slice(0, 64) } : {}),
    ...(info.direction ? { direction: info.direction } : {}),
    ...(info.nextRetryAt && info.nextRetryAt > 0
      ? { nextRetryAt: Math.floor(info.nextRetryAt) } : {}),
    ...(info.notice ? { notice: info.notice.slice(0, 300) } : {}),
  };
  return SYNC_STATUS_PREFIX + JSON.stringify(clean);
}

export function parseSyncStatus(text: string | undefined | null): SyncStatusInfo {
  if (!text) return {};
  if (!text.startsWith(SYNC_STATUS_PREFIX)) return { notice: text };
  try {
    const raw = JSON.parse(text.slice(SYNC_STATUS_PREFIX.length)) as unknown;
    if (!isObj(raw)) return {};
    return {
      ...(typeof raw.device === 'string' ? { device: raw.device } : {}),
      ...(typeof raw.deviceName === 'string' ? { deviceName: raw.deviceName } : {}),
      ...(raw.direction === 'up' || raw.direction === 'down'
        || raw.direction === 'merge' ? { direction: raw.direction } : {}),
      ...(num(raw.nextRetryAt) > 0 ? { nextRetryAt: num(raw.nextRetryAt) } : {}),
      ...(typeof raw.notice === 'string' && raw.notice
        ? { notice: raw.notice } : {}),
    };
  } catch {
    return {};
  }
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
        accountEmail: a.accountEmail ?? a.account_email ?? a.alias,
        avatarUrl: a.avatarUrl,
        quotaLabel: a.quotaLabel,
        quotaCheckedAt: a.quotaCheckedAt,
        quotaUnknownReason: a.quotaUnknownReason,
        userAgentPreset: a.userAgentPreset,
        customUserAgent: a.customUserAgent,
        language: a.language,
        timezone: a.timezone,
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
      const created = makeAccount(sync);
      accounts.push(created);
      // Register immediately: a duplicate id later in the same payload
      // must update this account, not create a second copy.
      byId.set(sync.id, created);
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
      accountEmail: sync.accountEmail ?? existing.accountEmail,
      timezone: sync.timezone ?? existing.timezone,
      // Fingerprint: present-in-payload wins (''/auto clears), absent
      // (old payload) keeps local.
      userAgentPreset: sync.userAgentPreset !== undefined
        ? (sync.userAgentPreset === 'auto'
          ? undefined
          : sync.userAgentPreset as Account['userAgentPreset'])
        : existing.userAgentPreset,
      customUserAgent: sync.customUserAgent !== undefined
        ? (sync.customUserAgent || undefined) : existing.customUserAgent,
      language: sync.language !== undefined
        ? (sync.language || undefined) : existing.language,
      // Opt-in flag travels with the account (old payloads keep local).
      syncLoginState: sync.syncLoginState ?? existing.syncLoginState,
      avatarUrl: existing.customAvatar
        ? existing.avatarUrl
        : (sync.avatarUrl ?? existing.avatarUrl),
      // Quota: whichever end checked most recently wins; an older
      // snapshot never overwrites a fresher local reading.
      ...((sync.quotaCheckedAt ?? 0) > (existing.quotaCheckedAt ?? 0)
        ? {
            quotaLabel: sync.quotaLabel,
            quotaCheckedAt: sync.quotaCheckedAt,
            quotaUnknownReason: sync.quotaLabel
              ? undefined
              : (sync.quotaUnknownReason as Account['quotaUnknownReason']),
          }
        : {}),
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
    settingsPatch: sanitizeSyncSettings(remote.settings) as Partial<AppSettings>,
    addedAccounts: added,
    updatedAccounts: updated,
  };
}

// ------------------------------------------------- plain-language UX
// One simple form (NAS 地址 + 访问令牌 + 同步密码) needs forgiving input
// and errors a non-technical user can act on. Mirrored in Android
// MainActivity (normalizeNasAddress / syncHttpError / syncNetError).

/**
 * Normalize a pasted NAS service address: trims whitespace/newlines from
 * copy-paste, adds http:// and the default :18787 port when missing, and
 * strips a trailing /sync, /health or /sync/meta path (users paste the
 * status-page or API URL). Returns '' when it cannot be a NAS address.
 */
export function normalizeNasAddress(input: string | undefined | null): string {
  let s = (input ?? '').replace(/\s+/g, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return '';
  }
  if (!url.hostname || url.username || url.password) return '';
  if (!url.port) url.port = '18787';
  const path = url.pathname.replace(/\/+$/, '');
  if (path && !/^\/(sync|health|sync\/meta)$/i.test(path)) return '';
  return `${url.protocol}//${url.host}`;
}

/**
 * Translate a sync failure into plain Chinese: what happened + what to
 * do. `status` is the HTTP status (0 = network), `raw` the underlying
 * error text (fetch/AbortError messages are English and meaningless to
 * users, so they are never shown verbatim).
 */
export function friendlySyncError(input: {
  status?: number;
  raw?: string;
  mode?: 'webdav' | 'nas-service';
}): string {
  const status = input.status ?? 0;
  const raw = input.raw ?? '';
  const nas = input.mode !== 'webdav';
  if (status === 401 || status === 403) {
    return nas
      ? '访问令牌不正确（或还没填）。怎么办：打开 NAS 上 AI Pro 同步的状态页核对令牌，'
        + '把同一串令牌粘贴到这里，三端填同一个；忘了令牌就在飞牛「应用设置 → AI Pro 同步」重置一个，再更新三端。'
      : 'WebDAV 账号或密码不正确。怎么办：核对高级设置里的 WebDAV 账号密码（飞牛账号），'
        + '并确认 NAS 已开启 WebDAV 服务。';
  }
  if (status === 404) {
    return nas
      ? '连上了这个地址，但没找到 AI Pro 同步服务。怎么办：确认地址是 NAS 状态页上复制的那个'
        + '（带 :18787 端口），且飞牛里 AI Pro 同步应用正在运行。'
      : 'NAS 上还没有同步文件或目录不存在。怎么办：核对高级设置里的 WebDAV 路径，'
        + '或先在另一台设备保存并同步一次。';
  }
  if (status === 412 || status === 409) {
    return '另一台设备刚刚同步过。怎么办：不用处理，稍等几秒再点一次「保存并立即同步」，会自动合并。';
  }
  if (status === 413) {
    return '同步数据太大了，NAS 拒绝接收。怎么办：减少开启「同步登录状态」的账号后再试。';
  }
  if (status === 429) {
    return '同步太频繁，被 NAS 暂时限流。怎么办：等一分钟再试，自动同步也会自己重试。';
  }
  if (status >= 500) {
    return `NAS 同步服务出错了（HTTP ${status}）。怎么办：在飞牛里重启 AI Pro 同步应用后再试；`
      + '自动同步会自己重试。';
  }
  if (status > 0) {
    return `NAS 返回了意外的结果（HTTP ${status}）。怎么办：核对地址和令牌，`
      + '确认飞牛里 AI Pro 同步应用是最新版且正在运行。';
  }
  if (/abort|timeout|timed out/i.test(raw)) {
    return '连接 NAS 超时。怎么办：确认 NAS 开机、AI Pro 同步应用在运行，'
      + '手机/电脑与 NAS 在同一网络（外网需先连 VPN 或 FN Connect），再试一次。';
  }
  if (/decrypt|解密|password/i.test(raw)) {
    return '同步密码不正确，解不开 NAS 上的同步文件。怎么办：三端必须填同一个同步密码；'
      + '如果忘了，只能三端一起改成一个新密码，并在一台设备的高级设置里手动上传覆盖。';
  }
  if (/http\(s\)|地址/i.test(raw)) {
    return 'NAS 地址格式不对。怎么办：填状态页上复制的地址，形如 http://192.168.1.10:18787。';
  }
  return '连不上 NAS。怎么办：确认地址没填错、NAS 开机且 AI Pro 同步应用在运行，'
    + '本机与 NAS 在同一网络（外网需先连 VPN 或 FN Connect），再试一次。';
}

/**
 * Ancestor directory URLs of a WebDAV file URL, shallow to deep
 * (叠号 v0.9.15 sync_bundle::webdav_ancestor_dir_urls, rewritten).
 * A leading dav/webdav segment is the server root (e.g. Jianguoyun
 * /dav/) and is never MKCOL'd. Empty when the file sits at root.
 */
export function webdavAncestorDirUrls(fullUrl: string): string[] {
  let parsed: URL;
  try {
    parsed = new URL(fullUrl);
  } catch {
    return [];
  }
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length <= 1) return [];
  const dirSegments = segments.slice(0, -1);
  const out: string[] = [];
  let acc = '';
  dirSegments.forEach((seg, idx) => {
    acc += `/${seg}`;
    if (idx === 0 && /^(dav|webdav)$/i.test(seg)) return;
    const dir = new URL(parsed.toString());
    dir.pathname = `${acc}/`;
    dir.search = '';
    dir.hash = '';
    out.push(dir.toString());
  });
  return out;
}
