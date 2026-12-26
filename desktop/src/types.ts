import type { PromptTemplate } from './lib/features';
import type { QuotaDiagnostics, QuotaReason } from './lib/quota';

export type { QuotaDiagnostics, QuotaReason };

export type AccentColorKey =
  | 'iris'
  | 'rose'
  | 'sage'
  | 'amber'
  | 'sky'
  | 'plum'
  | 'coral'
  | 'slate';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AccountPlatform = 'muse' | 'hark' | 'chatgpt' | 'claude' | 'gemini' | 'grok' | 'perplexity' | 'copilot' | 'poe' | 'metaai' | 'deepseek' | 'doubao' | 'kimi' | 'qianwen' | 'wenxin' | 'chatglm' | 'yuanbao' | 'xinghuo' | 'hailuo' | 'stepfun' | 'tiktok' | 'whatsapp' | 'telegram' | 'instagram' | 'facebook' | 'x' | 'custom';

export const PLATFORM_HOME_URL: Record<AccountPlatform, string> = {
  muse: 'https://muse.ai',
  hark: 'https://hark.com',
  chatgpt: 'https://chatgpt.com',
  claude: 'https://claude.ai',
  gemini: 'https://gemini.google.com',
  grok: 'https://grok.com',
  perplexity: 'https://www.perplexity.ai',
  copilot: 'https://copilot.microsoft.com',
  poe: 'https://poe.com',
  metaai: 'https://www.meta.ai',
  deepseek: 'https://chat.deepseek.com',
  doubao: 'https://www.doubao.com',
  kimi: 'https://kimi.moonshot.cn',
  qianwen: 'https://www.qianwen.com',
  wenxin: 'https://yiyan.baidu.com',
  chatglm: 'https://chatglm.cn',
  yuanbao: 'https://yuanbao.tencent.com',
  xinghuo: 'https://xinghuo.xfyun.cn',
  hailuo: 'https://hailuoai.com',
  stepfun: 'https://chat.stepfun.com',
  tiktok: 'https://www.tiktok.com',
  whatsapp: 'https://web.whatsapp.com',
  telegram: 'https://web.telegram.org',
  instagram: 'https://www.instagram.com',
  facebook: 'https://www.facebook.com',
  x: 'https://x.com',
  custom: 'https://example.com',
};

export interface PlatformDefinition {
  id: AccountPlatform;
  label: string;
  homeUrl: string;
  cookieDomain: string;
  museSpecificFeatures: boolean;
  region: 'intl' | 'cn' | 'custom';
  /** 'ai' chat platforms vs 'social' （社交） accounts vs custom site.
   *  Social entries keep region 'intl' so existing region-grouped
   *  pickers/filters show them; group by category for a 社交 section. */
  category: 'ai' | 'social' | 'custom';
  /** Extra hosts that belong to this platform (legacy/alt domains),
   *  matched exactly or as a parent domain in accountPlatform(). */
  hostAliases?: string[];
  color: string;
}

/** Platform registry: mainstream AI + social web apps, each an isolated friend.
 *  URLs verified against public listings 2026-12; no copied logos,
 *  Lucide icon + color badges only. Login limits documented in README. */
export const PLATFORM_REGISTRY: PlatformDefinition[] = [
  { id: 'muse', label: 'Muse', homeUrl: 'https://muse.ai', cookieDomain: '.muse.ai', museSpecificFeatures: true, region: 'intl', category: 'ai', color: '#B85A42' },
  { id: 'hark', label: 'Hark', homeUrl: 'https://hark.com', cookieDomain: '.hark.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#0F766E' },
  { id: 'chatgpt', label: 'ChatGPT', homeUrl: 'https://chatgpt.com', cookieDomain: '.chatgpt.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#10A37F' },
  { id: 'claude', label: 'Claude', homeUrl: 'https://claude.ai', cookieDomain: '.claude.ai', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#D97757' },
  { id: 'gemini', label: 'Gemini', homeUrl: 'https://gemini.google.com', cookieDomain: '.gemini.google.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#4285F4' },
  { id: 'grok', label: 'Grok', homeUrl: 'https://grok.com', cookieDomain: '.grok.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#111111' },
  { id: 'perplexity', label: 'Perplexity', homeUrl: 'https://www.perplexity.ai', cookieDomain: '.perplexity.ai', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#20808D' },
  { id: 'copilot', label: 'Copilot', homeUrl: 'https://copilot.microsoft.com', cookieDomain: '.copilot.microsoft.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#7B5EA7' },
  { id: 'poe', label: 'Poe', homeUrl: 'https://poe.com', cookieDomain: '.poe.com', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#5B5BD6' },
  { id: 'metaai', label: 'Meta AI', homeUrl: 'https://www.meta.ai', cookieDomain: '.meta.ai', museSpecificFeatures: false, region: 'intl', category: 'ai', color: '#0082FB' },
  { id: 'deepseek', label: 'DeepSeek', homeUrl: 'https://chat.deepseek.com', cookieDomain: '.chat.deepseek.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#4D6BFE' },
  { id: 'doubao', label: '豆包', homeUrl: 'https://www.doubao.com', cookieDomain: '.doubao.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#3B6FF6' },
  { id: 'kimi', label: 'Kimi', homeUrl: 'https://kimi.moonshot.cn', cookieDomain: '.kimi.moonshot.cn', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#16161A' },
  { id: 'qianwen', label: '通义千问', homeUrl: 'https://www.qianwen.com', cookieDomain: '.qianwen.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#615CED' },
  { id: 'wenxin', label: '文心一言', homeUrl: 'https://yiyan.baidu.com', cookieDomain: '.yiyan.baidu.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#315EFB' },
  { id: 'chatglm', label: '智谱清言', homeUrl: 'https://chatglm.cn', cookieDomain: '.chatglm.cn', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#3859FF' },
  { id: 'yuanbao', label: '腾讯元宝', homeUrl: 'https://yuanbao.tencent.com', cookieDomain: '.yuanbao.tencent.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#00B578' },
  { id: 'xinghuo', label: '讯飞星火', homeUrl: 'https://xinghuo.xfyun.cn', cookieDomain: '.xinghuo.xfyun.cn', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#E60012' },
  { id: 'hailuo', label: '海螺 MiniMax', homeUrl: 'https://hailuoai.com', cookieDomain: '.hailuoai.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#FF5C38' },
  { id: 'stepfun', label: '跃问 StepFun', homeUrl: 'https://chat.stepfun.com', cookieDomain: '.chat.stepfun.com', museSpecificFeatures: false, region: 'cn', category: 'ai', color: '#6C3CE9' },
  { id: 'tiktok', label: 'TikTok', homeUrl: 'https://www.tiktok.com', cookieDomain: '.tiktok.com', museSpecificFeatures: false, region: 'intl', category: 'social', color: '#FE2C55' },
  { id: 'whatsapp', label: 'WhatsApp', homeUrl: 'https://web.whatsapp.com', cookieDomain: '.whatsapp.com', museSpecificFeatures: false, region: 'intl', category: 'social', hostAliases: ['whatsapp.com'], color: '#25D366' },
  { id: 'telegram', label: 'Telegram', homeUrl: 'https://web.telegram.org', cookieDomain: '.telegram.org', museSpecificFeatures: false, region: 'intl', category: 'social', hostAliases: ['telegram.org', 't.me'], color: '#229ED9' },
  { id: 'instagram', label: 'Instagram', homeUrl: 'https://www.instagram.com', cookieDomain: '.instagram.com', museSpecificFeatures: false, region: 'intl', category: 'social', color: '#E1306C' },
  { id: 'facebook', label: 'Facebook', homeUrl: 'https://www.facebook.com', cookieDomain: '.facebook.com', museSpecificFeatures: false, region: 'intl', category: 'social', hostAliases: ['facebook.com', 'fb.com'], color: '#1877F2' },
  { id: 'x', label: 'X', homeUrl: 'https://x.com', cookieDomain: '.x.com', museSpecificFeatures: false, region: 'intl', category: 'social', hostAliases: ['twitter.com'], color: '#000000' },
  { id: 'custom', label: '自定义站点', homeUrl: 'https://example.com', cookieDomain: '', museSpecificFeatures: false, region: 'custom', category: 'custom', color: '#1677FF' },
];

export const PLATFORM_LABEL: Record<AccountPlatform, string> = {
  muse: 'Muse',
  hark: 'Hark',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  grok: 'Grok',
  perplexity: 'Perplexity',
  copilot: 'Copilot',
  poe: 'Poe',
  metaai: 'Meta AI',
  deepseek: 'DeepSeek',
  doubao: '豆包',
  kimi: 'Kimi',
  qianwen: '通义千问',
  wenxin: '文心一言',
  chatglm: '智谱清言',
  yuanbao: '腾讯元宝',
  xinghuo: '讯飞星火',
  hailuo: '海螺 MiniMax',
  stepfun: '跃问 StepFun',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  instagram: 'Instagram',
  facebook: 'Facebook',
  x: 'X',
  custom: '自定义站点',
};

export function platformDefinition(id: AccountPlatform): PlatformDefinition {
  return PLATFORM_REGISTRY.find((d) => d.id === id) ?? PLATFORM_REGISTRY[0];
}

export function accountPlatform(account: Pick<Account, 'platform' | 'url'>): AccountPlatform {
  if (account.platform && PLATFORM_REGISTRY.some((d) => d.id === account.platform)) {
    return account.platform;
  }
  try {
    const host = new URL(account.url).hostname.toLowerCase();
    for (const def of PLATFORM_REGISTRY) {
      if (def.id === 'custom') continue;
      // Home host, cookie parent domain and aliases: web.whatsapp.com
      // accounts also match www.whatsapp.com, x.com accounts match
      // legacy twitter.com, telegram matches t.me, etc. Suffix match
      // is dot-anchored, so max.com never matches x.com.
      const domains = [
        new URL(def.homeUrl).hostname.toLowerCase().replace(/^www\./, ''),
        def.cookieDomain.replace(/^\./, '').toLowerCase(),
        ...(def.hostAliases ?? []),
      ].filter(Boolean);
      if (domains.some((d) => host === d || host.endsWith('.' + d))) return def.id;
    }
  } catch { /* default below */ }
  return 'muse';
}

/** Social platforms （社交）: TikTok/WhatsApp/Telegram/Instagram/Facebook/X.
 *  Same per-account partition isolation as AI platforms; no quota or
 *  Muse identity sync (museSpecificFeatures=false, identity sync is
 *  muse-only), avatar/name stay user-set. */
export const SOCIAL_PLATFORM_IDS: AccountPlatform[] =
  PLATFORM_REGISTRY.filter((d) => d.category === 'social').map((d) => d.id);

export function isSocialPlatform(id: AccountPlatform): boolean {
  return platformDefinition(id).category === 'social';
}

/**
 * Per-account fingerprint prefs, layered on the existing per-account
 * partition (`persist:muse-acct-<id>`: cookies/storage/proxy already
 * isolated). Each account may pin its own UA platform, language list
 * and timezone (Account.timezone) so e.g. a US-proxy TikTok account
 * does not present zh-CN + Asia/Shanghai. All optional: unset keeps
 * today's behaviour (clean real UA, zh-CN language, system zone).
 *
 * Desktop presets only: a mobile UA on the desktop engine disagrees
 * with navigator.userAgentData/touch/screen and WhatsApp Web rejects
 * non-desktop clients outright. Presets swap ONLY the platform
 * segment; the Chrome version must stay the bundled engine's real
 * version (see lib/userAgent.ts) or UA/Sec-CH-UA/userAgentData split.
 */
export type UserAgentPreset =
  | 'auto'
  | 'windows-chrome'
  | 'macos-chrome'
  | 'linux-chrome';

export const USER_AGENT_PRESET_SEGMENTS: Record<
  Exclude<UserAgentPreset, 'auto'>, string
> = {
  'windows-chrome': 'Windows NT 10.0; Win64; x64',
  'macos-chrome': 'Macintosh; Intel Mac OS X 10_15_7',
  'linux-chrome': 'X11; Linux x86_64',
};

/** Language list applied today when an account sets none. */
export const DEFAULT_ACCOUNT_LANGUAGE = 'zh-CN,zh,en-US,en';

/** Build a preset UA around the real bundled Chromium version.
 *  Returns null for 'auto' (keep the cleaned real UA) or a bad version. */
export function buildPresetUserAgent(
  preset: UserAgentPreset | undefined,
  chromeVersion: string | null | undefined
): string | null {
  if (!preset || preset === 'auto') return null;
  if (!chromeVersion || !/^\d+(\.\d+){1,3}$/.test(chromeVersion)) return null;
  return `Mozilla/5.0 (${USER_AGENT_PRESET_SEGMENTS[preset]}) `
    + `AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`;
}

/** Validate/normalise an Accept-Language style list ('en-US,en;q=0.9'
 *  -> 'en-US,en'); undefined when empty/invalid. Max 6 tags. */
export function normalizeAccountLanguage(
  raw: string | undefined | null
): string | undefined {
  const tags: string[] = [];
  for (const part of (raw ?? '').split(',')) {
    const tag = part.split(';')[0].trim();
    if (!tag || tag === '*') continue;
    if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag)) return undefined;
    let canonical = tag;
    try {
      canonical = Intl.getCanonicalLocales(tag)[0] ?? tag;
    } catch { /* keep as typed */ }
    if (!tags.some((t) => t.toLowerCase() === canonical.toLowerCase())) {
      tags.push(canonical);
    }
    if (tags.length >= 6) break;
  }
  const joined = tags.join(',');
  return joined && joined.length <= 64 ? joined : undefined;
}

/** Validate a user-supplied full UA override. Embedded-shell tokens
 *  (Electron/AIPro/…) are rejected: they are exactly what bot checks
 *  flag, and lib/userAgent.ts strips them from the real UA. */
export function normalizeCustomUserAgent(
  raw: string | undefined | null
): string | undefined {
  const ua = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (ua.length < 20 || ua.length > 512) return undefined;
  if (!/^Mozilla\/5\.0 \(/.test(ua)) return undefined;
  if (/electron|aipro|ai\s?pro|musedesk|webview/i.test(ua)) return undefined;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(ua)) return undefined;
  return ua;
}

export interface ResolvedAccountFingerprint {
  userAgentPreset: UserAgentPreset;
  /** Validated full-UA override; wins over the preset when set. */
  customUserAgent?: string;
  /** Accept-Language list, never empty (default applied). */
  language: string;
  /** Raw IANA zone; validate with parseAccountTimezone (lib/timezone). */
  timezone?: string;
}

export function resolveAccountFingerprint(
  account: Pick<Account, 'userAgentPreset' | 'customUserAgent' | 'language' | 'timezone'>
): ResolvedAccountFingerprint {
  const preset = account.userAgentPreset
    && account.userAgentPreset in USER_AGENT_PRESET_SEGMENTS
    ? account.userAgentPreset
    : 'auto';
  return {
    userAgentPreset: preset,
    customUserAgent: normalizeCustomUserAgent(account.customUserAgent),
    language: normalizeAccountLanguage(account.language)
      ?? DEFAULT_ACCOUNT_LANGUAGE,
    timezone: account.timezone?.trim() || undefined,
  };
}

/** True when an edit changes any fingerprint pref, i.e. the account's
 *  live view/session must be recreated for it to take effect (same
 *  treatment timezone edits already get). */
export function accountFingerprintChanged(
  prev: Pick<Account, 'userAgentPreset' | 'customUserAgent' | 'language' | 'timezone'>,
  next: Pick<Account, 'userAgentPreset' | 'customUserAgent' | 'language' | 'timezone'>
): boolean {
  const a = resolveAccountFingerprint(prev);
  const b = resolveAccountFingerprint(next);
  return a.userAgentPreset !== b.userAgentPreset
    || a.customUserAgent !== b.customUserAgent
    || a.language !== b.language
    || (a.timezone ?? '') !== (b.timezone ?? '');
}

export interface ScheduledTask {
  title: string;
  timeText: string;
  frequency?: string;
}

export interface SharedExtension {
  id: string;
  kind: 'skill' | 'mcp';
  name: string;
  description: string;
  mcpUrl?: string;
  mcpTransport?: 'streamable-http' | 'sse' | 'stdio';
  mcpAuth?: 'oauth' | 'api-key' | 'none';
  mcpCommand?: string;
  skillContent?: string;
  installedAccountIds: string[];
  sourceAccountId?: string;
  createdAt: number;
  updatedAt: number;
}

export type SharedExtensionDraft = Omit<
  SharedExtension,
  'id' | 'createdAt' | 'updatedAt'
>;

export interface Account {
  id: string;
  platform?: AccountPlatform;
  name: string;
  url: string;
  color: AccentColorKey;
  avatarText: string;
  avatarUrl?: string;
  accentHexLight?: string;
  accentHexDark?: string;
  scheduledTasks?: ScheduledTask[];
  customName?: boolean;
  customAvatar?: boolean;
  /** Confidence (0-100) of the synced name/avatar; a weaker candidate
   *  must never overwrite them (see lib/profileValidation.ts). */
  profileNameConfidence?: number;
  profileAvatarConfidence?: number;
  /** Identity fetched once after first login; auto-fetch stops after this. */
  profileSyncedAt?: number;
  note: string;
  /** Login email when known (sync/import, 叠号 v0.9.12); display only. */
  accountEmail?: string;
  pinned: boolean;
  proxyUrl: string;
  /** Account-level front relay (叠号 v0.9.13): chain
   *  relay -> proxyUrl (landing) -> target. socks/http(s) only
   *  (no sing-box kernel for vless/vmess/ss/hy2). Empty = none.
   *  Local only, never synced (may carry credentials). */
  proxyRelayUrl?: string;
  /** Dial landing proxy directly, bypassing system proxy
   *  (叠号 v0.9.13). Mutually exclusive with proxyRelayUrl. */
  proxySkipSystemProxy?: boolean;
  /** Per-account IANA timezone (e.g. America/New_York); empty/undefined
   *  = system zone. Injected at document-start （叠号 model). */
  timezone?: string;
  /** Fingerprint: UA platform preset for this account's partition
   *  session; undefined/'auto' = cleaned real UA. See UserAgentPreset. */
  userAgentPreset?: UserAgentPreset;
  /** Fingerprint: full custom UA override (wins over the preset);
   *  validated by normalizeCustomUserAgent before use. */
  customUserAgent?: string;
  /** Fingerprint: Accept-Language / navigator.language list for this
   *  account (e.g. 'en-US,en'); undefined = DEFAULT_ACCOUNT_LANGUAGE.
   *  Keep consistent with timezone + proxy exit region. */
  language?: string;
  zoomFactor: number;
  muted: boolean;
  cooldownUntil?: number | null;
  cooldownLabel?: string;
  /** 1.8.0: user tags for filtering/search (max 12). */
  tags?: string[];
  /** 1.8.0: custom group name (通讯录分组). */
  group?: string;
  /** 1.8.0: per-account markdown memo. */
  memo?: string;
  /** 1.8.7 opt-in: sync this account's login state (cookies) via the
   *  encrypted NAS sync file. Default off; the flag itself syncs so
   *  enabling on one device enables receiving on the others. */
  syncLoginState?: boolean;
  /** Local only: last time this account's session was up/downloaded. */
  sessionLastSyncedAt?: number;
  /** Cached quota label from logged-in page probe (never fabricated). */
  quotaLabel?: string;
  quotaCheckedAt?: number;
  /** Why the last quota probe found nothing (subtitle; syncs four-end). */
  quotaUnknownReason?: QuotaReason;
  /** Local only: last probe diagnostics, persisted so right-click
   *  复制额度诊断 still has endpoints/source after a restart. */
  quotaDiag?: QuotaDiagnostics;
  createdAt: number;
}

export type AccountDraft = Omit<Account, 'id' | 'createdAt'>;

export interface AccountTab {
  id: string;
  title: string;
  url: string;
  loading: boolean;
}

/** Avatar/name sync lifecycle; fetching only happens in logged_in_syncing. */
export type ProfileSyncState =
  | 'unknown'
  | 'checking'
  | 'not_logged_in'
  | 'logged_in_syncing'
  | 'synced'
  | 'sync_uncertain'
  | 'sync_failed';

export interface AccountRuntimeState {
  status: 'sleeping' | 'loading' | 'active' | 'error';
  currentUrl: string;
  pageTitle: string;
  canGoBack: boolean;
  canGoForward: boolean;
  hasUnread: boolean;
  /** New-reply count while background/unfocused; cleared on open. */
  unreadCount?: number;
  /** Quota/reset label from explicit in-page text; absent = unknown. */
  quotaLabel?: string;
  quotaCheckedAt?: number;
  /** Last quota probe diagnostics (reason/counts/endpoints tried). */
  quotaDiag?: QuotaDiagnostics;
  /** Google sign-in block page detected in this account's view/popup;
   *  renderer shows the alternatives banner until navigation away. */
  googleLoginBlocked?: { at: number; loginUrl: string };
  lastActiveAt: number;
  tabs: AccountTab[];
  activeTabId: string | null;
  memoryMB?: number;
  authExpired: boolean;
  /** Live view is sitting on a login page (manual health check / navigation). */
  needsLogin?: boolean;
  profileSyncing?: boolean;
  /** Login-gated avatar/name sync state (see lib/loginState.ts). */
  profileSyncState?: ProfileSyncState;
  errorMessage?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  defaultUrl: string;
  globalProxyUrl: string;
  autoHibernateMinutes: number;
  /** Close button hides to tray instead of quitting. */
  minimizeToTray: boolean;
  /** Background keepalive level （关/标准/强）, default standard.
   *  Device-local: not synced (battery policy differs per machine). */
  keepAliveLevel?: import('./lib/keepAlive').KeepAliveLevel;
  /** Prevent display/system sleep (powerSaveBlocker
   *  'prevent-display-sleep'), default off. Device-local: not in the
   *  syncPayload whitelist, so it never travels to other devices. */
  preventSleep?: boolean;
  /** Minimize button hides to tray instead of taskbar/Dock. */
  minimizeButtonToTray?: boolean;
  /** Relaunch restores previously-open accounts + tab URLs. */
  restoreSession?: boolean;
  globalShortcut: string;
  muteNotifications: boolean;
  /** Auto-approve in-page tool/permission prompts (叠号 autoApprove).
   *  Default off, device-local: never synced, stripped on import.
   *  See lib/autoApprove.ts for the safety rules. */
  autoApprove?: boolean;
  autoCheckUpdates: boolean;
  enableMica: boolean;
  pinHash: string;
  autoLockMinutes: number;
  preloadAccounts: boolean;
  dynamicAccent: boolean;
  maxActiveAccounts?: number;
  onlyKeepCurrentAlive?: boolean;
  /** Renderer root font scale: 0.9 / 1 / 1.15. */
  uiFontScale?: number;
  /** Minimal cache (default on): clear HTTP cache on switch/exit, cap size.
   *  Login cookies/storage are kept; pages may reload slightly slower. */
  minimalCache?: boolean;
  hideDiscoverTheater?: boolean;
  hideDiscoverSkills?: boolean;
  webdavUrl?: string;
  /** NAS preset (fnOS): composed when webdavUrl override is empty. */
  webdavHost?: string;
  webdavPort?: number;
  webdavHttps?: boolean;
  webdavPath?: string;
  webdavUser?: string;
  /** Legacy plaintext (pre-1.8.7); migrated to safeStorage on startup. */
  webdavPassword?: string;
  /** safeStorage-encrypted WebDAV password (base64), never exported. */
  webdavPasswordEnc?: string;
  /** safeStorage-encrypted sync password for auto-sync, never exported. */
  syncPasswordEnc?: string;
  /** Derived for the renderer (snapshot only): a password is stored. */
  hasWebdavPassword?: boolean;
  hasSyncPassword?: boolean;
  webdavAutoSync?: boolean;
  /** Sync transport: NAS WebDAV or AI Pro NAS service (fnOS .fpk). */
  syncMode?: 'webdav' | 'nas-service';
  nasServiceUrl?: string;
  nasTokenEnc?: string;
  /** Transient input only; main converts to nasTokenEnc via safeStorage. */
  nasToken?: string;
  hasNasToken?: boolean;
  lastSyncAt?: number;
  lastSyncError?: string;
  /** Per-device master gate for login-state sync (default on; only
   *  accounts with syncLoginState opt-in ever export/import cookies).
   *  Turn off on a device to never send/receive sessions there. */
  syncLoginStateEnabled?: boolean;
  /** In-app notice from the last sync (e.g. sessions applied). */
  lastSyncNotice?: string;
  /** Background native-quota sweep interval minutes (0 = off; presets
   *  in lib/keepAlive). Mirrored from renderer shell prefs so the
   *  main-process sweep honors the same setting. Device-local. */
  quotaIntervalMinutes?: number;
  /** 协议直连 master gate for the background sweep (mirrored from
   *  shell prefs; manual refresh unaffected). Device-local. */
  protocolDirectEnabled?: boolean;
  /** 同代理配置多号告警 (叠号 v0.9.14/15): warn in the sidebar when
   *  >=4 accounts of one platform share the same proxy configuration
   *  (empty proxyUrl counts as 系统/全局）. Default on (undefined = on);
   *  device-local: not in the syncPayload whitelist, never synced. */
  sharedIpWarningEnabled?: boolean;
}

export interface SyncResult {
  ok: boolean;
  count?: number;
  added?: number;
  error?: string;
  /** Remote/local timestamps differ the wrong way; ask before forcing. */
  conflict?: boolean;
  /** Login-state sessions exported (up) / applied (down). */
  sessionsExported?: number;
  sessionsApplied?: number;
  sessionsSkipped?: number;
  sessionNames?: string[];
  remoteUpdatedAt?: number;
  localUpdatedAt?: number;
  remoteDevice?: string;
  /** syncNow: when the round finished (for 已同步 HH:MM). */
  syncedAt?: number;
  direction?: 'up' | 'down' | 'merge' | 'none';
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export type NoteDraft = Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>;

export interface StorageUsage {
  totalBytes: number;
  cacheBytes: number;
}

export interface LoginCheckResult {
  checked: number;
  needsLogin: number;
  sleeping: number;
}

export interface SplitState {
  enabled: boolean;
  primaryId: string | null;
  secondaryId: string | null;
  focusedPane: 'primary' | 'secondary';
  ratio: number;
}

export interface StageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DownloadItem {
  id: string;
  accountId: string;
  filename: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export interface AppSnapshot {
  /** Monotonic per-process sequence, incremented for every snapshot
   *  constructed (see ViewManager.getSnapshot). Lets the renderer
   *  discard a stale/out-of-order snapshot; gaps are possible when a
   *  snapshot is built for internal use and never sent. */
  stateSeq?: number;
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  settings: AppSettings;
  extensions: SharedExtension[];
  notes: NoteItem[];
  prompts: PromptTemplate[];
  activeAccountId: string | null;
  split: SplitState;
  resolvedTheme: 'light' | 'dark';
  isMaximized: boolean;
  isAlwaysOnTop: boolean;
  isLocked: boolean;
  micaActive: boolean;
  isMiniMode: boolean;
  appVersion: string;
}

/** Result of importing a 叠号 .maam backup / plain export (merge). */
export interface MaamImportResult {
  ok: boolean;
  error?: string;
  addedAccounts: number;
  updatedAccounts: number;
  skippedAccounts: number;
  cookieAccounts: number;
  cookieCount: number;
  skippedCookies: number;
  proxiesApplied: number;
  unsupportedProxies: number;
  groupsImported: number;
  notesImported: number;
  promptsImported: number;
  warnings: string[];
}

export interface ProxyTestResult {
  ok: boolean;
  latencyMs?: number;
  ip?: string;
  region?: string;
  error?: string;
}

export interface UpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  downloadPercent?: number;
  bytesPerSecond?: number;
  canAutoInstall: boolean;
  errorMessage?: string;
  checkedAt?: number;
}

/** Chrome/Edge companion-extension bridge (127.0.0.1 only). */
export interface BrowserBridgeStatus {
  enabled: boolean;
  running: boolean;
  port: number;
  /** Shown in Settings so the user can copy it into the extension. */
  pairingKey: string;
  hasPairingKey: boolean;
  connectedClients: number;
  extensionDir: string | null;
  lastError: string | null;
  keyStorage: 'safeStorage' | 'local-file';
}

export type ImChannelKind = 'wechat-ilink' | 'qq-bot';

/**
 * External IM channel entry (public view). Secrets never leave main;
 * `connected` stays false until the iLink/QQ protocols are wired up.
 */
export interface ImChannelConfig {
  id: string;
  kind: ImChannelKind;
  name: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  wechatBaseUrl: string;
  wechatBotId: string;
  wechatUserId: string;
  hasWechatBotToken: boolean;
  qqAppId: string;
  qqSandbox: boolean;
  hasQqClientSecret: boolean;
  connected: false;
  stateLabel: string;
  statusReason: string;
  missingFields: string[];
}

export interface ImChannelDraft {
  kind: ImChannelKind;
  name?: string;
  enabled?: boolean;
  wechatBaseUrl?: string;
  wechatBotToken?: string;
  wechatBotId?: string;
  wechatUserId?: string;
  qqAppId?: string;
  qqClientSecret?: string;
  qqSandbox?: boolean;
}

export type AcceleratorCommand =
  | { type: 'switch-index'; index: number }
  | { type: 'cycle-account'; delta: 1 | -1 }
  | { type: 'command-palette' }
  | { type: 'find' }
  | { type: 'toggle-split' }
  | { type: 'reload' }
  | { type: 'zoom'; mode: 'in' | 'out' | 'reset' }
  | { type: 'new-account' }
  | { type: 'open-settings' }
  | { type: 'new-tab' }
  | { type: 'close-tab' }
  | { type: 'lock-app' }
  | { type: 'toggle-mini' };

/** Google sign-in block detected in an account view/popup. */
export interface GoogleBlockEvent {
  accountId: string;
  platform: AccountPlatform;
  loginUrl: string;
  at: number;
}

export interface ContextActionEvent {
  action: 'edit' | 'new-account' | 'open-settings' | 'check-updates';
  accountId?: string;
}

export interface MuseDeskAPI {
  getInitialSnapshot: () => Promise<AppSnapshot>;
  createAccount: (draft: AccountDraft) => Promise<Account>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  reorderAccounts: (orderedIds: string[]) => Promise<void>;
  activateAccount: (id: string, pane?: 'primary' | 'secondary') => Promise<void>;
  hibernateAccount: (id: string) => Promise<void>;
  hibernateInactive: () => Promise<void>;
  clearAccountSession: (id: string) => Promise<void>;
  syncAccountProfile: (accountId: string, resetCustom?: boolean) => Promise<{ name?: string; avatarUrl?: string } | null>;
  importAccountCookies: (accountId: string, cookieText: string) => Promise<{ ok: boolean; count?: number; skipped?: number; error?: string }>;
  checkAllLoginStatus: () => Promise<LoginCheckResult>;
  /** Force a quota check now (native HTTP first, page probe fallback);
   *  resolves with the diagnostics recorded for the account. */
  refreshQuota: (accountId: string) => Promise<QuotaDiagnostics | undefined>;
  /** Wake account + open its platform login page. */
  repairLogin: (accountId: string) => Promise<{ ok: boolean; error?: string }>;

  addNote: (draft: NoteDraft) => Promise<NoteItem>;
  updateNote: (id: string, patch: Partial<NoteItem>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  getStorageUsage: () => Promise<StorageUsage>;
  clearCache: () => Promise<{ ok: boolean; freedBytes?: number; error?: string }>;
  fetchProxySubscription: (url: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
  webdavTest: () => Promise<{ ok: boolean; error?: string }>;
  /** 保存并立即同步： verify address+token, one bidirectional round. */
  syncNow: (syncPassword: string) => Promise<SyncResult>;
  webdavSyncUp: (syncPassword: string, force?: boolean) => Promise<SyncResult>;
  webdavSyncDown: (syncPassword: string, force?: boolean) => Promise<SyncResult>;
  savePrompts: (prompts: PromptTemplate[]) => Promise<void>;

  setSplitEnabled: (enabled: boolean, secondaryId?: string | null) => Promise<void>;
  setFocusedPane: (pane: 'primary' | 'secondary') => Promise<void>;
  setSplitRatio: (ratio: number) => Promise<void>;

  setStageBounds: (bounds: StageBounds) => void;
  setOverlayVisible: (visible: boolean) => void;
  captureStageSnapshot: () => Promise<string | null>;

  createTab: (accountId?: string, url?: string) => Promise<void>;
  switchTab: (accountId: string, tabId: string) => Promise<void>;
  closeTab: (accountId: string, tabId: string) => Promise<void>;

  toggleAlwaysOnTop: () => Promise<boolean>;
  toggleMiniMode: () => Promise<boolean>;
  popOutAccount: (accountId: string) => Promise<void>;
  setAccountCooldown: (accountId: string, minutes: number | null, label?: string) => Promise<void>;

  theaterExtractLastReply: (accountId: string) => Promise<string | null>;
  theaterSendText: (accountId: string, text: string, autoSend: boolean) => Promise<boolean>;
  theaterNewSideChat: (accountId: string) => Promise<boolean>;

  addExtension: (draft: SharedExtensionDraft) => Promise<SharedExtension>;
  updateExtension: (id: string, patch: Partial<SharedExtension>) => Promise<void>;
  deleteExtension: (id: string) => Promise<void>;
  auditAccountExtensions: (accountId: string) => Promise<boolean>;
  importExtensionsFromReply: (
    accountId: string
  ) => Promise<{ ok: boolean; imported: number; error?: string }>;
  syncExtensionToAccount: (
    extensionId: string,
    targetAccountId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  syncAllExtensionsToAccount: (
    targetAccountId: string,
    kind?: 'all' | 'mcp' | 'skill'
  ) => Promise<{ ok: boolean; count: number; error?: string }>;

  testProxy: (proxyUrl: string, relayUrl?: string, skipSystemProxy?: boolean) => Promise<ProxyTestResult>;

  setPin: (pin: string, currentPin?: string) => Promise<{ ok: boolean; error?: string }>;
  clearPin: (currentPin?: string) => Promise<{ ok: boolean; error?: string }>;
  lockApp: () => void;
  unlockApp: (pin: string) => Promise<boolean>;

  backupEnvironment: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  restoreEnvironment: () => Promise<{ ok: boolean; error?: string }>;

  goBack: (accountId?: string) => void;
  goForward: (accountId?: string) => void;
  reload: (accountId?: string, ignoreCache?: boolean) => void;
  navigate: (url: string, accountId?: string) => void;
  setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) => void;
  toggleMute: (accountId?: string) => void;
  openDevTools: (accountId?: string) => void;

  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) => void;
  stopFindInPage: () => void;

  updateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  exportConfig: () => Promise<string>;
  /** Generic import; auto-detects 叠号 .maam/plain files and merges
   *  them (password = 叠号 sync passphrase), result in `maam`. */
  importConfig: (jsonText: string, password?: string) => Promise<{
    ok: boolean; count?: number; added?: number; updated?: number;
    error?: string; maam?: MaamImportResult;
    /** Sync-payload import: login sessions force-restored. */
    sessionsApplied?: number; sessionsSkipped?: number;
    cookies?: number; sessionNames?: string[];
  }>;
  /** Encrypted export: sync envelope incl. ALL accounts' login state. */
  exportEncryptedConfig: (password: string) => Promise<string>;
  importEncryptedConfig: (jsonText: string, password: string) => Promise<{
    ok: boolean; count?: number; added?: number; updated?: number;
    error?: string; maam?: MaamImportResult;
    sessionsApplied?: number; sessionsSkipped?: number;
    cookies?: number; sessionNames?: string[];
  }>;
  /** 叠号 .maam encrypted backup (password = sync passphrase) or plain
   *  JSON export; incremental merge incl. cookies/proxy/groups. */
  importMaamConfig: (fileText: string, password: string) => Promise<MaamImportResult>;

  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => void;
  openReleasesPage: (url?: string) => void;

  showAccountContextMenu: (accountId: string) => void;
  openDownloadFile: (savePath: string) => void;
  showDownloadInFolder: (savePath: string) => void;

  windowMinimize: () => void;
  windowToggleMaximize: () => void;
  windowClose: () => void;

  // --- toolbox ---
  extractPage: (accountId?: string) => Promise<{ title: string; url: string; text: string; selection: string } | null>;
  captureAccountPng: (accountId?: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  saveTextFile: (defaultName: string, content: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  pingHosts: (hosts: string[]) => Promise<{ host: string; ok: boolean; latencyMs?: number; status?: number; error?: string }[]>;
  accountStorage: () => Promise<{ accountId: string; cacheBytes: number; cookieCount: number }[]>;
  clearAccountCache: (accountId: string) => Promise<{ ok: boolean; freedBytes?: number; error?: string }>;
  getAutoStart: () => Promise<boolean>;
  setAutoStart: (enabled: boolean) => Promise<boolean>;
  openExternal: (url: string) => void;
  clipboardWrite: (text: string) => void;
  autoBackupNow: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  listAutoBackups: () => Promise<{ name: string; path: string; at: number; size: number }[]>;
  restoreAutoBackup: (path: string) => Promise<{ ok: boolean; count?: number; error?: string }>;

  // --- extension channel: browser bridge + IM channels ---
  getBrowserBridgeStatus: () => Promise<BrowserBridgeStatus>;
  updateBrowserBridge: (patch: { enabled?: boolean; port?: number }) =>
    Promise<{ ok: boolean; error?: string; status: BrowserBridgeStatus }>;
  ensureBrowserBridgeKey: () => Promise<BrowserBridgeStatus>;
  regenerateBrowserBridgeKey: () => Promise<BrowserBridgeStatus>;
  prepareBrowserExtension: () =>
    Promise<{ ok: boolean; error?: string; status: BrowserBridgeStatus }>;
  openBrowserExtensionDir: () => Promise<{ ok: boolean; error?: string }>;
  listImChannels: () => Promise<ImChannelConfig[]>;
  addImChannel: (draft: ImChannelDraft) =>
    Promise<{ ok: boolean; error?: string; channel?: ImChannelConfig }>;
  updateImChannel: (
    id: string,
    patch: Partial<ImChannelDraft> & {
      clearWechatBotToken?: boolean;
      clearQqClientSecret?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string; channel?: ImChannelConfig }>;
  removeImChannel: (id: string) => Promise<{ ok: boolean; error?: string }>;

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) => () => void;
  onDownloadUpdated: (cb: (item: DownloadItem) => void) => () => void;
  onAccelerator: (cb: (cmd: AcceleratorCommand) => void) => () => void;
  onContextAction: (cb: (evt: ContextActionEvent) => void) => () => void;
  onFindResult: (cb: (res: { activeMatchOrdinal: number; matches: number }) => void) => () => void;
  onUpdateState: (cb: (state: UpdateState) => void) => () => void;
  onGoogleLoginBlocked: (cb: (evt: GoogleBlockEvent) => void) => () => void;
}

declare global {
  interface Window {
    museDesk: MuseDeskAPI;
  }
}
