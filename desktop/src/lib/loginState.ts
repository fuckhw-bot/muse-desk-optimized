import type { AccountPlatform, ProfileSyncState } from '../types';

/**
 * Login-state detection + profile (avatar/name) sync state machine.
 *
 * Core rule (user bug report): avatar/name fetching must happen only
 * AFTER login completes. A non-login URL is NOT proof of login — most
 * platforms serve a guest chat / marketing page with a composer and a
 * 登录 / Sign-in button at the same URL as the logged-in app. So every
 * fetch is gated on an explicit verdict from URL patterns + DOM signals:
 *
 *   auth host / login path            -> not_logged_in
 *   visible password + login form/CTA -> not_logged_in
 *   visible login CTA, no user menu   -> not_logged_in (guest mode)
 *   platform logged-in selector       -> logged_in
 *   user menu / account avatar        -> logged_in
 *   composer on app URL, no login CTA -> logged_in
 *   anything else                     -> unknown (keep checking, fetch nothing)
 *
 * `unknown` and `not_logged_in` never mark sync as failed and never
 * overwrite a cached avatar/name. See docs/AVATAR-SYNC.md.
 */

export type { ProfileSyncState };

export type LoginVerdict = 'logged_in' | 'not_logged_in' | 'unknown';

/** DOM signals collected by the in-page probe (all visibility-checked). */
export interface LoginSignals {
  /** Visible input[type=password]. */
  hasPasswordField: boolean;
  /** Visible form containing a password field or a login submit. */
  hasLoginForm: boolean;
  /** Visible 登录 / 立即登录 / Sign in / Log in button or link. */
  hasLoginCta: boolean;
  /** Visible chat composer (textarea / contenteditable / message input). */
  hasComposer: boolean;
  /** Visible user-menu / account button (aria-label, testid, …). */
  hasUserMenu: boolean;
  /** Visible account avatar image in header/nav/sidebar/button. */
  hasAccountAvatar: boolean;
  /** Visible platform-specific logged-in selector matched. */
  hasPlatformSignal: boolean;
  /** Visible "已连接 / Connected" status text (Muse profile card). */
  hasConnectedStatus: boolean;
}

export const EMPTY_LOGIN_SIGNALS: LoginSignals = {
  hasPasswordField: false,
  hasLoginForm: false,
  hasLoginCta: false,
  hasComposer: false,
  hasUserMenu: false,
  hasAccountAvatar: false,
  hasPlatformSignal: false,
  hasConnectedStatus: false,
};

export interface PlatformLoginSpec {
  /** Hosts that only serve auth flows (OAuth / passport). */
  authHosts: string[];
  /** Path prefixes (lowercase) that are login pages on the app host. */
  loginPaths: string[];
  /** Path prefixes that are the logged-in app surface. '/' = root is app. */
  appPaths: string[];
  /** CSS selectors only present when logged in (best-effort, see docs). */
  loggedInSelectors: string[];
  /** Extra composer selectors beyond the generic ones. */
  composerSelectors: string[];
}

const GENERIC_LOGIN_PATHS = [
  '/login', '/signin', '/sign-in', '/sign_in', '/auth/login', '/auth/signin',
  '/passport', '/accounts/login', '/oauth', '/sso',
];

function spec(partial: Partial<PlatformLoginSpec>): PlatformLoginSpec {
  return {
    authHosts: partial.authHosts ?? [],
    loginPaths: [...GENERIC_LOGIN_PATHS, ...(partial.loginPaths ?? [])],
    appPaths: partial.appPaths ?? ['/'],
    loggedInSelectors: partial.loggedInSelectors ?? [],
    composerSelectors: partial.composerSelectors ?? [],
  };
}

/**
 * Per-platform login signals for the 20 AI + 6 social platforms + custom.
 * Selectors are best-effort public-DOM observations; the generic
 * heuristics (login CTA / password / user menu / composer-on-app-URL)
 * carry the decision when a selector rots. Keep in sync with the
 * Android mirror (LoginState.java) and docs/AVATAR-SYNC.md.
 */
export const PLATFORM_LOGIN_SPECS: Record<AccountPlatform, PlatformLoginSpec> = {
  muse: spec({
    appPaths: ['/', '/chat', '/home'],
    loggedInSelectors: ['[data-testid*="profile" i]', '[aria-label*="个人中心"]'],
  }),
  hark: spec({
    appPaths: ['/', '/chat', '/home'],
    loggedInSelectors: ['[data-testid*="profile" i]', '[aria-label*="account" i]'],
  }),
  chatgpt: spec({
    authHosts: ['auth.openai.com', 'auth0.openai.com'],
    appPaths: ['/', '/c/', '/g/', '/gpts'],
    loggedInSelectors: [
      '[data-testid="accounts-profile-button"]',
      '[data-testid*="profile-button" i]',
    ],
    composerSelectors: ['#prompt-textarea'],
  }),
  claude: spec({
    appPaths: ['/new', '/chat/', '/recents', '/projects'],
    loggedInSelectors: [
      '[data-testid="user-menu-button"]',
      '[data-testid*="user-menu" i]',
    ],
  }),
  gemini: spec({
    authHosts: ['accounts.google.com'],
    appPaths: ['/app'],
    loggedInSelectors: [
      'a[href*="accounts.google.com/SignOutOptions"]',
      'img[alt*="Google Account" i]',
      '[aria-label*="Google Account" i]',
      '[aria-label*="Google 账号"]',
    ],
    composerSelectors: ['rich-textarea .ql-editor', '.ql-editor[contenteditable="true"]'],
  }),
  grok: spec({
    authHosts: ['accounts.x.ai', 'accounts.x.com'],
    loginPaths: ['/sign-in', '/sign-up'],
    appPaths: ['/', '/chat', '/imagine'],
    loggedInSelectors: ['[aria-label*="account" i]', '[data-testid*="profile" i]'],
  }),
  perplexity: spec({
    appPaths: ['/', '/search', '/discover', '/library', '/collections'],
    loggedInSelectors: ['[data-testid*="user" i]', '[aria-label*="account" i]'],
  }),
  copilot: spec({
    authHosts: ['login.microsoftonline.com', 'login.live.com', 'login.microsoft.com'],
    appPaths: ['/', '/chats', '/chat'],
    loggedInSelectors: ['[aria-label*="account manager" i]', '#mectrl_main_trigger'],
    composerSelectors: ['#userInput'],
  }),
  poe: spec({
    appPaths: ['/', '/chat/', '/explore'],
    loggedInSelectors: ['[class*="UserMenu" i]', '[aria-label*="profile" i]'],
  }),
  metaai: spec({
    authHosts: ['www.facebook.com', 'facebook.com', 'www.instagram.com'],
    loginPaths: ['/login', '/accounts/login'],
    appPaths: ['/', '/chat'],
    loggedInSelectors: ['[aria-label*="account" i]', '[aria-label*="profile" i]'],
  }),
  deepseek: spec({
    loginPaths: ['/sign_in', '/sign_up'],
    appPaths: ['/'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人"]'],
    composerSelectors: ['#chat-input', 'textarea[name="search"]'],
  }),
  doubao: spec({
    appPaths: ['/chat', '/'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  kimi: spec({
    appPaths: ['/', '/chat'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人"]'],
  }),
  qianwen: spec({
    authHosts: ['passport.aliyun.com', 'login.taobao.com'],
    appPaths: ['/', '/chat'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  wenxin: spec({
    authHosts: ['passport.baidu.com'],
    appPaths: ['/', '/chat'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  chatglm: spec({
    appPaths: ['/', '/chat', '/main'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  yuanbao: spec({
    authHosts: ['ssl.ptlogin2.qq.com', 'open.weixin.qq.com'],
    appPaths: ['/chat', '/'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  xinghuo: spec({
    authHosts: ['passport.xfyun.cn'],
    appPaths: ['/desk', '/chat', '/'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  hailuo: spec({
    appPaths: ['/', '/chat', '/create'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  stepfun: spec({
    appPaths: ['/chats', '/chat', '/'],
    loggedInSelectors: ['[class*="avatar" i] img', '[aria-label*="个人中心"]'],
  }),
  // Social: guest feeds are the norm (TikTok/Facebook/X browse logged
  // out), so appPaths alone prove nothing — classifyLogin still needs
  // a user-menu/platform signal, and a visible login CTA vetoes.
  // WhatsApp/Telegram web are QR-login clients: no composer/chat list
  // until paired, so their chat-list selectors are strong signals.
  tiktok: spec({
    loginPaths: ['/login', '/signup'],
    appPaths: ['/', '/foryou', '/following', '/explore'],
    loggedInSelectors: ['[data-e2e="profile-icon"]', 'a[href^="/@"]'],
  }),
  whatsapp: spec({
    appPaths: ['/'],
    loggedInSelectors: ['#pane-side', '[data-testid="chat-list"]'],
    composerSelectors: ['footer div[contenteditable="true"]'],
  }),
  telegram: spec({
    appPaths: ['/', '/a/', '/k/'],
    loggedInSelectors: ['.chat-list', '#column-left', '.ChatList'],
    composerSelectors: ['.input-message-input', '#editable-message-text'],
  }),
  instagram: spec({
    loginPaths: ['/accounts/login', '/accounts/emailsignup'],
    appPaths: ['/', '/direct/inbox/', '/explore/'],
    loggedInSelectors: ['a[href="/direct/inbox/"]', '[aria-label="Home"]'],
  }),
  facebook: spec({
    loginPaths: ['/login', '/r.php'],
    appPaths: ['/', '/messages', '/watch'],
    loggedInSelectors: ['[aria-label="Your profile"]', 'a[href="/me/"]'],
  }),
  x: spec({
    loginPaths: ['/i/flow/login', '/i/flow/signup'],
    appPaths: ['/home', '/explore', '/notifications', '/messages'],
    loggedInSelectors: [
      '[data-testid="SideNav_AccountSwitcher_Button"]',
      '[data-testid="AppTabBar_Profile_Link"]',
    ],
    composerSelectors: ['[data-testid="tweetTextarea_0"]'],
  }),
  custom: spec({ appPaths: ['/'] }),
};

export function loginSpec(platform: AccountPlatform): PlatformLoginSpec {
  return PLATFORM_LOGIN_SPECS[platform] ?? PLATFORM_LOGIN_SPECS.custom;
}

function parseUrl(url: string): { host: string; path: string } {
  try {
    const u = new URL(url);
    return { host: u.hostname.toLowerCase(), path: u.pathname.toLowerCase() || '/' };
  } catch {
    return { host: '', path: '/' };
  }
}

function pathMatches(path: string, prefixes: string[]): boolean {
  return prefixes.some((p) => {
    if (p === '/') return path === '/';
    return path === p || path.startsWith(p.endsWith('/') ? p : `${p}/`);
  });
}

/** URL alone proves a login page (auth host or login path). */
export function isLoginUrl(platform: AccountPlatform, url: string): boolean {
  if (!url || !/^https?:/i.test(url)) return false;
  const s = loginSpec(platform);
  const { host, path } = parseUrl(url);
  if (s.authHosts.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  // Generic third-party auth hosts, whatever the platform.
  if (/^(accounts\.google\.|appleid\.apple\.|login\.microsoft|passport\.)/.test(host)) {
    return true;
  }
  return pathMatches(path, s.loginPaths);
}

/** URL is on the platform's app surface (not marketing / help / pricing). */
export function isAppUrl(platform: AccountPlatform, url: string): boolean {
  if (!url || !/^https?:/i.test(url) || isLoginUrl(platform, url)) return false;
  const s = loginSpec(platform);
  const { path } = parseUrl(url);
  // Root-as-app platforms: any non-login path on the host counts, the
  // DOM signals still have to agree (login CTA vetoes guest pages).
  if (s.appPaths.includes('/')) return true;
  return pathMatches(path, s.appPaths);
}

export interface LoginClassification {
  verdict: LoginVerdict;
  reasons: string[];
}

/**
 * Decide login state from URL + DOM signals. Pure; unit-tested.
 * Fetching avatar/name is allowed only on `logged_in`.
 */
export function classifyLogin(
  platform: AccountPlatform,
  url: string,
  signals: LoginSignals
): LoginClassification {
  const reasons: string[] = [];
  if (!url || !/^https?:/i.test(url)) {
    return { verdict: 'unknown', reasons: ['no-url'] };
  }
  if (isLoginUrl(platform, url)) {
    return { verdict: 'not_logged_in', reasons: ['login-url'] };
  }
  const strongUser = signals.hasUserMenu || signals.hasPlatformSignal;
  if (signals.hasPasswordField && (signals.hasLoginForm || signals.hasLoginCta)) {
    return { verdict: 'not_logged_in', reasons: ['password-login-form'] };
  }
  if (signals.hasLoginCta && !strongUser) {
    // Guest chat / marketing page: composer may exist, still not logged in.
    return { verdict: 'not_logged_in', reasons: ['login-cta'] };
  }
  if (signals.hasPlatformSignal) reasons.push('platform-signal');
  if (signals.hasUserMenu) reasons.push('user-menu');
  if (signals.hasConnectedStatus) reasons.push('connected-status');
  if (strongUser || signals.hasConnectedStatus) {
    return { verdict: 'logged_in', reasons };
  }
  if (signals.hasAccountAvatar && signals.hasComposer) {
    return { verdict: 'logged_in', reasons: ['account-avatar', 'composer'] };
  }
  if (
    signals.hasComposer &&
    isAppUrl(platform, url) &&
    !signals.hasLoginCta &&
    !signals.hasPasswordField
  ) {
    return { verdict: 'logged_in', reasons: ['composer-on-app-url', 'no-login-cta'] };
  }
  if (signals.hasComposer) reasons.push('composer-only');
  if (signals.hasAccountAvatar) reasons.push('avatar-only');
  return { verdict: 'unknown', reasons: reasons.length ? reasons : ['no-signals'] };
}

// ---------------------------------------------------------- state machine

export type ProfileSyncEvent =
  | 'check_started' // open / navigation / manual / periodic re-check
  | 'login_detected' // verdict logged_in, fetch may begin
  | 'not_logged_in' // verdict not_logged_in
  | 'verdict_unknown' // verdict unknown after checking budget
  | 'sync_succeeded'
  | 'sync_uncertain' // candidates rejected / weaker than cache; cache kept
  | 'sync_failed' // logged in but extraction exhausted retries
  | 'reset'; // session cleared / hibernated / account deleted

/**
 * unknown → checking → not_logged_in / logged_in_syncing
 *   → synced / sync_uncertain / sync_failed
 * Any state can re-enter `checking` (navigation, open, manual, periodic);
 * `not_logged_in` is reachable from everywhere (logout / expiry) and is
 * never a failure. Invalid transitions are ignored (state unchanged).
 */
export function nextProfileSyncState(
  state: ProfileSyncState,
  event: ProfileSyncEvent
): ProfileSyncState {
  if (event === 'reset') return 'unknown';
  if (event === 'not_logged_in') return 'not_logged_in';
  switch (state) {
    case 'unknown':
    case 'not_logged_in':
    case 'synced':
    case 'sync_uncertain':
    case 'sync_failed':
      return event === 'check_started' ? 'checking' : state;
    case 'checking':
      if (event === 'login_detected') return 'logged_in_syncing';
      if (event === 'verdict_unknown') return 'unknown';
      return state;
    case 'logged_in_syncing':
      if (event === 'sync_succeeded') return 'synced';
      if (event === 'sync_uncertain') return 'sync_uncertain';
      if (event === 'sync_failed') return 'sync_failed';
      if (event === 'check_started') return 'checking';
      return state;
    default:
      return state;
  }
}

/** The one gate every avatar/name fetch must pass. */
export function canFetchProfile(state: ProfileSyncState): boolean {
  return state === 'logged_in_syncing';
}

/** Retry delays while logged in (extraction may render late in SPAs). */
export const PROFILE_RETRY_DELAYS_MS = [1500, 4000, 9000, 20000, 45000];
export const PROFILE_MAX_ATTEMPTS = PROFILE_RETRY_DELAYS_MS.length;

export function profileRetryDelayMs(attempt: number): number {
  const idx = Math.min(Math.max(attempt, 0), PROFILE_RETRY_DELAYS_MS.length - 1);
  return PROFILE_RETRY_DELAYS_MS[idx];
}

/**
 * API-JSON hook results are collected from document-start, possibly
 * before login (marketing APIs, previous account in the same view).
 * Only apply a hook value collected after the last not-logged-in
 * verdict, so pre-login / stale identity can never be applied.
 */
export function isHookValueFresh(
  collectedAt: number | undefined,
  lastNotLoggedInAt: number
): boolean {
  if (!collectedAt) return lastNotLoggedInAt === 0;
  return collectedAt >= lastNotLoggedInAt;
}

// ---------------------------------------------------------- identity gate

/**
 * Auto-generated account names that are NOT a synced identity:
 * "Muse 1", "Muse", "Muse账号2", "Hark 1", 主力号… A name the user
 * typed is protected by customName instead; this only recognises the
 * placeholders the app/importers generate.
 */
export function isPlaceholderAccountName(name: string): boolean {
  const t = (name ?? '').trim();
  if (!t) return true;
  return (
    /^(muse|hark|chatgpt|claude|gemini|grok|deepseek|kimi|doubao|豆包|通义千问|千问|文心一言|智谱清言|腾讯元宝|元宝|讯飞星火|星火|海螺|阶跃星辰|tiktok|whatsapp|telegram|instagram|facebook|x|自定义)(\s*账号?)?\s*\d*$/i.test(t) ||
    /^(主力号|备用号|新\s*muse\s*账号|整理邮件|新账号|账号\s*\d+)$/i.test(t) ||
    /^muse[，,\-\s]/i.test(t) ||
    /助你办妥/i.test(t)
  );
}

export interface IdentityState {
  name: string;
  customName?: boolean;
  avatarUrl?: string;
  customAvatar?: boolean;
  /** Set only after a successful auto identity fetch. */
  profileSyncedAt?: number;
  profileNameConfidence?: number;
  profileAvatarConfidence?: number;
}

/**
 * Identity already fetched once (or fully customized): no auto re-fetch.
 *
 * A non-placeholder name + some avatar is NOT enough: 叠号 import, sync
 * from another end, or a typed-at-creation name can supply both without
 * this account's identity ever having been fetched after login, and the
 * old check then short-circuited every post-login fetch forever (name
 * never auto-refreshed). Each field counts as done only when it is
 * custom, or a previous fetch actually synced it (profileSyncedAt /
 * recorded confidence). Legacy accounts with a good name+avatar but no
 * sync record re-fetch exactly once; decideProfileUpdate's legacy
 * confidence keeps a weaker candidate from overwriting them.
 */
export function isIdentityComplete(acct: IdentityState): boolean {
  const synced = Boolean(acct.profileSyncedAt);
  const nameDone = Boolean(acct.customName) ||
    (!isPlaceholderAccountName(acct.name) &&
      (synced || acct.profileNameConfidence != null));
  const avatarDone = Boolean(acct.customAvatar) ||
    (Boolean(acct.avatarUrl) &&
      (synced || acct.profileAvatarConfidence != null));
  return nameDone && avatarDone;
}

/**
 * Auto identity fetch policy: Muse only, once after first login.
 * Other platforms show their platform icon and never auto-refresh
 * identity (manual 同步形象 remains available). Custom name/avatar are
 * protected per-field by decideProfileUpdate, not here.
 */
export function shouldAutoSyncIdentity(
  platform: AccountPlatform,
  acct: IdentityState
): boolean {
  return platform === 'muse' && !isIdentityComplete(acct);
}

/** Minimal status text for list rows / detail views. */
export function profileSyncStateLabel(state: ProfileSyncState | undefined): string {
  switch (state) {
    case 'not_logged_in': return '未登录';
    case 'checking': return '正在确认登录状态…';
    case 'logged_in_syncing': return '正在同步形象…';
    case 'synced': return '形象已同步';
    case 'sync_uncertain': return '形象同步不确定（已保留原形象）';
    case 'sync_failed': return '形象同步失败（已保留原形象）';
    default: return '登录后自动同步形象';
  }
}
