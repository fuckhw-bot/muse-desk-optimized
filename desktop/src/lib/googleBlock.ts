import { PLATFORM_HOME_URL, type AccountPlatform } from '../types.ts';

/**
 * Google "disallowed_useragent" sign-in block ("此浏览器或应用可能不安全"
 * / "This browser or app may not be secure").
 *
 * Google refuses OAuth sign-in from embedded webviews it cannot verify.
 * AI Pro cannot (and must not try to) spoof its way past that check;
 * instead we detect the block page and offer the legitimate routes:
 * the platform's own email/password login, signing in in the system
 * browser and then importing cookies, or cookie import directly.
 */

/** Hosts that serve the Google sign-in flow (incl. regional domains). */
export function isGoogleAccountsHost(hostname: string): boolean {
  return /^accounts\.google\.[a-z.]+$/i.test(hostname.trim());
}

/**
 * URL alone proves the block: Google lands on an error URL carrying
 * `disallowed_useragent` (e.g. /signin/oauth/error?... or
 * /v3/signin/rejected?...). A plain accounts.google.com sign-in URL is
 * NOT a block — the user may still be typing their password.
 */
export function isGoogleBlockUrl(url: string): boolean {
  if (!url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!isGoogleAccountsHost(u.hostname)) return false;
  const hay = `${u.pathname}${u.search}${u.hash}`.toLowerCase();
  return (
    hay.includes('disallowed_useragent') ||
    hay.includes('disallowed-useragent') ||
    /\/(signin|v3\/signin)\/rejected\b/.test(u.pathname.toLowerCase())
  );
}

const BLOCK_TEXT_PATTERNS: RegExp[] = [
  /此浏览器或应用可能不安全/,
  /浏览器或应用可能不安全/,
  /this browser or app may not be secure/i,
  /browser or app may not be secure/i,
  /disallowed_useragent/i,
  // Google's heading on the same page (paired with the body text above
  // in practice; kept specific so a normal sign-in page never matches).
  /无法登录[。．.]?\s*此浏览器/,
  /couldn'?t sign you in/i,
];

/** Visible page text proves the block (URL may not carry the marker). */
export function isGoogleBlockText(text: string): boolean {
  if (!text) return false;
  const t = text.slice(0, 8000);
  return BLOCK_TEXT_PATTERNS.some((re) => re.test(t));
}

export function detectGoogleBlock(url: string, pageText?: string): boolean {
  if (isGoogleBlockUrl(url)) return true;
  // Text check only on Google's own sign-in host: another site quoting
  // the phrase (help article, chat reply) must never trigger the banner.
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return isGoogleAccountsHost(host) && isGoogleBlockText(pageText ?? '');
}

/**
 * In-page probe: title + leading visible text. Only ever run on an
 * accounts.google.* page (see viewManager), so it reads nothing from
 * the platform page itself.
 */
export const GOOGLE_BLOCK_PROBE_SCRIPT = `(() => {
  try {
    const body = document.body ? document.body.innerText : '';
    return ((document.title || '') + '\\n' + body).slice(0, 4000);
  } catch (e) { return ''; }
})()`;

/**
 * Platform login pages that offer email/password (or phone) sign-in
 * without forcing the Google button. Only platforms with a known,
 * stable login path are listed; everything else falls back to the
 * platform home, where its own 登录 entry lives. Hark first: its
 * Google button is exactly what gets blocked in the embedded view,
 * while https://hark.com/login offers email sign-in.
 */
export const PLATFORM_LOGIN_URL: Partial<Record<AccountPlatform, string>> = {
  hark: 'https://hark.com/login',
  chatgpt: 'https://chatgpt.com/auth/login',
  claude: 'https://claude.ai/login',
  grok: 'https://grok.com/sign-in',
  poe: 'https://poe.com/login',
  perplexity: 'https://www.perplexity.ai/login',
  deepseek: 'https://chat.deepseek.com/sign_in',
  kimi: 'https://kimi.moonshot.cn/login',
  chatglm: 'https://chatglm.cn/login',
  hailuo: 'https://hailuoai.com/login',
};

/**
 * Where "邮箱密码登录" / "系统浏览器登录" should go for an account.
 * Custom sites: the account's own origin (never a Google URL the view
 * happened to land on).
 */
export function platformLoginUrl(
  platform: AccountPlatform,
  accountUrl?: string
): string {
  const known = PLATFORM_LOGIN_URL[platform];
  if (known) return known;
  if (platform === 'custom' && accountUrl) {
    try {
      const u = new URL(accountUrl);
      if (u.protocol === 'https:' && !isGoogleAccountsHost(u.hostname)) {
        return u.origin + '/';
      }
    } catch { /* fall through */ }
  }
  return PLATFORM_HOME_URL[platform];
}

/**
 * First tab URL for a freshly added / not-yet-logged-in account.
 * Hark opens straight on its email login page instead of the home
 * page whose prominent Google button dead-ends in the block above.
 * A user-customised URL is always respected; a logged-in account
 * (identity complete) opens its saved URL as before.
 */
export function preferredInitialUrl(
  platform: AccountPlatform,
  accountUrl: string,
  opts: { identityComplete: boolean }
): string {
  if (platform !== 'hark') return accountUrl;
  const home = PLATFORM_HOME_URL.hark;
  const normalized = accountUrl.replace(/\/+$/, '');
  if (normalized === home || normalized === `${home}/login`) {
    // Not logged in yet: email login page. Logged in: home, even if
    // the saved URL is the login page from account creation.
    return opts.identityComplete ? home : PLATFORM_LOGIN_URL.hark!;
  }
  return accountUrl;
}

/**
 * openExternal gate: https only, parseable, no embedded credentials,
 * bounded length. http:, file:, javascript:, custom schemes and
 * credential-smuggling URLs (https://user:pass@host) are refused.
 */
export function isSafeExternalUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048) {
    return false;
  }
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  if (!u.hostname.includes('.')) return false;
  return true;
}
