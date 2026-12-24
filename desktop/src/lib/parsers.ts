/**
 * Pure parsers / pickers shared by renderer, main process and unit tests.
 * No Electron / DOM imports here so `node --experimental-strip-types`
 * can load this file directly.
 */

export interface ParsedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  /** Unix seconds; undefined = session-ish (caller applies a default). */
  expirationDate?: number;
  /** Electron cookies.set sameSite value, when the source carried one. */
  sameSite?: 'lax' | 'strict' | 'no_restriction';
  /** Chrome export hostOnly: true = exact host only, no subdomains. */
  hostOnly?: boolean;
  /** Chrome export session cookie: no expiry, dies with the session. */
  session?: boolean;
}

export interface CookieParseResult {
  cookies: ParsedCookie[];
  /** Cookies dropped because their domain is outside the platform. */
  skipped: number;
  format: 'json' | 'netscape' | 'header' | 'empty';
}

/** Extra cookie domains per platform beyond the registry cookieDomain. */
const EXTRA_COOKIE_DOMAINS: Record<string, string[]> = {
  // Muse login flows also set Meta-domain cookies.
  muse: ['.meta.com'],
  metaai: ['.meta.com', '.facebook.com'],
  gemini: ['.google.com'],
  copilot: ['.microsoft.com', '.live.com'],
  wenxin: ['.baidu.com'],
  yuanbao: ['.tencent.com', '.qq.com'],
  doubao: ['.bytedance.com'],
  // Social login flows cross these domains (FB<->IG/Messenger,
  // X legacy twitter.com, Telegram t.me links).
  facebook: ['.messenger.com', '.meta.com'],
  instagram: ['.meta.com'],
  x: ['.twitter.com'],
  telegram: ['.t.me'],
};

export function platformCookieDomains(
  platform: string,
  registryDomain: string,
  accountUrl: string
): string[] {
  const domains = new Set<string>();
  const add = (d: string) => {
    const clean = d.trim().toLowerCase();
    if (clean) domains.add(clean.startsWith('.') ? clean : `.${clean}`);
  };
  if (registryDomain) add(registryDomain);
  for (const d of EXTRA_COOKIE_DOMAINS[platform] ?? []) add(d);
  try {
    add(new URL(accountUrl).hostname);
  } catch { /* ignore */ }
  return [...domains];
}

/** True when cookieDomain is an allowed platform domain or subdomain. */
export function cookieDomainAllowed(cookieDomain: string, allowed: string[]): boolean {
  if (allowed.length === 0) return true;
  const host = cookieDomain.trim().toLowerCase().replace(/^\./, '');
  if (!host) return true;
  return allowed.some((a) => {
    const base = a.replace(/^\./, '');
    return host === base || host.endsWith(`.${base}`);
  });
}

function normalizeCookie(
  raw: Partial<ParsedCookie> & {
    name?: unknown; value?: unknown; sameSite?: unknown;
    hostOnly?: unknown; session?: unknown; expirationDate?: unknown;
  },
  fallbackDomain: string
): ParsedCookie | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const value = typeof raw.value === 'string' ? raw.value : String(raw.value ?? '');
  const domain =
    typeof raw.domain === 'string' && raw.domain.trim()
      ? raw.domain.trim().toLowerCase()
      : fallbackDomain;
  const expNum = typeof raw.expirationDate === 'number'
    ? raw.expirationDate
    : typeof raw.expirationDate === 'string'
      ? Number(raw.expirationDate) : NaN;
  const session = raw.session === true;
  const exp = !session && Number.isFinite(expNum) && expNum > 0
    ? Math.floor(expNum) : undefined;
  const sameSiteRaw = typeof raw.sameSite === 'string'
    ? raw.sameSite.toLowerCase() : '';
  const sameSite = sameSiteRaw === 'lax' || sameSiteRaw === 'strict'
    || sameSiteRaw === 'no_restriction' ? sameSiteRaw
    : sameSiteRaw === 'none' ? 'no_restriction' as const : undefined;
  return {
    name,
    value,
    domain,
    path: typeof raw.path === 'string' && raw.path ? raw.path : '/',
    secure: Boolean(raw.secure),
    httpOnly: Boolean(raw.httpOnly),
    expirationDate: exp,
    ...(sameSite ? { sameSite } : {}),
    ...(typeof raw.hostOnly === 'boolean' ? { hostOnly: raw.hostOnly } : {}),
    ...(session ? { session: true } : {}),
  };
}

/**
 * Parse cookies in any of: JSON array (EditThisCookie / Cookie-Editor,
 * optionally wrapped as {cookies:[...]}), Netscape cookies.txt, or a raw
 * `Cookie:` header. Cookies whose domain is outside `allowedDomains`
 * are dropped and counted in `skipped`.
 */
export function parseCookies(
  text: string,
  allowedDomains: string[],
  fallbackHost?: string
): CookieParseResult {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return { cookies: [], skipped: 0, format: 'empty' };
  // Batch-export lines "alias----...----{JSON}" / "[...]"
  // (叠号 v0.9.13 parseBatchCookieItems): the cookie JSON is the
  // last ---- segment; alias/password segments are dropped.
  if (trimmed.includes('----')) {
    const last = trimmed.split('----').pop()?.trim() ?? '';
    if (last.startsWith('[') || last.startsWith('{')) {
      return parseCookies(last, allowedDomains, fallbackHost);
    }
  }
  // Header pastes carry no domain: attribute them to the account's
  // own host, never to the first allowed (possibly .meta.com) entry.
  const fallbackDomain = fallbackHost?.trim().toLowerCase()
    || allowedDomains[0] || '';
  const finish = (
    list: (ParsedCookie | null)[],
    format: CookieParseResult['format']
  ): CookieParseResult => {
    const cookies: ParsedCookie[] = [];
    let skipped = 0;
    for (const c of list) {
      if (!c) continue;
      if (!cookieDomainAllowed(c.domain, allowedDomains)) {
        skipped += 1;
        continue;
      }
      cookies.push(c);
    }
    return { cookies, skipped, format };
  };

  // JSON array / object
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const wrapped = parsed as { cookies?: unknown; data?: unknown };
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(wrapped.cookies)
          ? (wrapped.cookies as unknown[])
          : Array.isArray(wrapped.data)
            ? (wrapped.data as unknown[]) : null;
      if (arr) {
        return finish(
          arr.map((item) =>
            item && typeof item === 'object'
              ? normalizeCookie(item as Record<string, unknown>, fallbackDomain)
              : null
          ),
          'json'
        );
      }
    } catch { /* fall through to other formats */ }
  }

  // Netscape cookies.txt: domain \t flag \t path \t secure \t expiry \t name \t value
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
  const netscapeLines = lines.filter(
    (l) => l.split('\t').length >= 7 && !l.startsWith('# ') && l !== '# Netscape HTTP Cookie File'
  );
  if (netscapeLines.length > 0 && netscapeLines.length >= lines.filter((l) => !l.startsWith('#')).length) {
    return finish(
      netscapeLines.map((line) => {
        let httpOnly = false;
        let body = line;
        if (body.startsWith('#HttpOnly_')) {
          httpOnly = true;
          body = body.slice('#HttpOnly_'.length);
        }
        const parts = body.split('\t');
        if (parts.length < 7) return null;
        const [domain, , path, secure, expiry, name, ...rest] = parts;
        const expNum = Number(expiry);
        return normalizeCookie(
          {
            name,
            value: rest.join('\t'),
            domain,
            path,
            secure: /^true$/i.test(secure),
            httpOnly,
            expirationDate: expNum > 0 ? expNum : undefined,
          },
          fallbackDomain
        );
      }),
      'netscape'
    );
  }

  // Raw Cookie header (possibly multi-line pasted header block: take Cookie: lines)
  const headerLines = lines
    .map((l) => l.replace(/^cookie:\s*/i, ''))
    .filter((l) => l.includes('='));
  const headerText = headerLines.join('; ');
  const pairs = headerText
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const eq = part.indexOf('=');
      if (eq <= 0) return null;
      return normalizeCookie(
        { name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() },
        fallbackDomain
      );
    });
  return finish(pairs, 'header');
}

// ---------------------------------------------------------------- proxies

export interface ParsedProxy {
  url: string;
  label: string;
}

export interface ProxyParseResult {
  proxies: ParsedProxy[];
  /** Nodes in protocols Electron cannot use directly (vmess/vless/ss/...). */
  unsupported: number;
  invalid: number;
}

const SUPPORTED_PROXY_SCHEMES = new Set(['http', 'https', 'socks5', 'socks5h', 'socks', 'socks4']);
const UNSUPPORTED_PROXY_SCHEMES = new Set([
  'vmess', 'vless', 'trojan', 'ss', 'ssr', 'hysteria', 'hysteria2', 'hy2',
  'tuic', 'wireguard', 'wg', 'snell', 'anytls',
]);

function proxyUrl(scheme: string, host: string, port: string, user?: string, pass?: string): string | null {
  const portNum = Number(port);
  if (!host || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  const auth = user
    ? `${encodeURIComponent(user)}${pass ? `:${encodeURIComponent(pass)}` : ''}@`
    : '';
  const normalizedScheme = scheme === 'socks' ? 'socks5' : scheme;
  return `${normalizedScheme}://${auth}${host}:${portNum}`;
}

/**
 * Subscription "info" placeholder nodes (upstream v0.9.5 lesson):
 * providers inject fake nodes named 剩余流量/套餐到期/官网地址… pointing
 * at loopback. They are not usable proxies — drop them silently
 * instead of assigning a dead node to an account.
 */
const SUBSCRIPTION_INFO_PATTERNS = [
  '剩余流量', '套餐到期', '距离下次重置', '过期时间', '官网地址',
  '最新官网', '更新订阅', '永久域名', '流量重置', '联系客服',
  '已用流量', 'expire:',
];
export function isSubscriptionInfoPlaceholder(
  name: string, _server: string
): boolean {
  // Note: upstream also drops loopback servers, but AI Pro users
  // legitimately paste a local Clash/sing-box proxy (127.0.0.1:7890)
  // in the same list — only the info-name pattern is dropped here.
  const label = (name ?? '').trim();
  const lower = label.toLowerCase();
  return SUBSCRIPTION_INFO_PATTERNS.some(
    (p) => label.includes(p) || lower.includes(p));
}

function parseProxyLine(line: string): { proxy?: ParsedProxy; unsupported?: boolean } {
  const text = line.trim().replace(/^-\s*/, '');
  if (!text || text.startsWith('#')) return {};

  const schemeMatch = text.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (UNSUPPORTED_PROXY_SCHEMES.has(scheme)) return { unsupported: true };
    if (!SUPPORTED_PROXY_SCHEMES.has(scheme)) return {};
    try {
      const u = new URL(text.split(/\s+/)[0]);
      const url = proxyUrl(
        scheme,
        u.hostname,
        u.port || (scheme === 'https' ? '443' : '80'),
        u.username ? decodeURIComponent(u.username) : undefined,
        u.password ? decodeURIComponent(u.password) : undefined
      );
      if (!url) return {};
      const label = decodeURIComponent(u.hash.replace(/^#/, '')) || `${u.hostname}:${u.port}`;
      if (isSubscriptionInfoPlaceholder(label, u.hostname)) return {};
      return { proxy: { url, label } };
    } catch {
      return {};
    }
  }

  // host:port:user:pass  (common bulk format)
  const four = text.match(/^([^\s:@]+):(\d{1,5}):([^\s:@]+):([^\s@]+)$/);
  if (four) {
    const url = proxyUrl('http', four[1], four[2], four[3], four[4]);
    return url ? { proxy: { url, label: `${four[1]}:${four[2]}` } } : {};
  }
  // user:pass@host:port
  const at = text.match(/^([^\s:@]+):([^\s@]+)@([^\s:@]+):(\d{1,5})$/);
  if (at) {
    const url = proxyUrl('http', at[3], at[4], at[1], at[2]);
    return url ? { proxy: { url, label: `${at[3]}:${at[4]}` } } : {};
  }
  // host:port
  const two = text.match(/^([^\s:@]+):(\d{1,5})$/);
  if (two) {
    const url = proxyUrl('http', two[1], two[2]);
    return url ? { proxy: { url, label: text } } : {};
  }
  return {};
}

/** Minimal Clash YAML `proxies:` parser (block + inline flow mappings). */
function parseClashYaml(text: string): ProxyParseResult | null {
  if (!/^\s*proxies\s*:/m.test(text)) return null;
  const result: ProxyParseResult = { proxies: [], unsupported: 0, invalid: 0 };
  const items: Record<string, string>[] = [];

  // Block + inline style under `proxies:`
  const lines = text.split(/\r?\n/);
  let inProxies = false;
  let current: Record<string, string> | null = null;
  for (const line of lines) {
    if (/^\s*proxies\s*:/.test(line)) { inProxies = true; continue; }
    if (inProxies && /^\S/.test(line) && line.trim()) break;
    if (!inProxies) continue;
    const itemStart = line.match(/^\s*-\s+(.*)$/);
    if (itemStart) {
      if (current && (current.type || current.server)) items.push(current);
      current = {};
      const rest = itemStart[1];
      if (rest.startsWith('{')) {
        // Inline flow mapping: - {name: x, type: http, server: ..., port: ...}
        for (const pair of rest.replace(/^\{|\}\s*$/g, '').split(',')) {
          const idx = pair.indexOf(':');
          if (idx > 0) {
            current[pair.slice(0, idx).trim()] = pair
              .slice(idx + 1)
              .trim()
              .replace(/^['"]|['"]$/g, '');
          }
        }
      } else {
        const kv = rest.match(/^([\w-]+)\s*:\s*(.+)$/);
        if (kv) current[kv[1]] = kv[2].trim().replace(/^['"]|['"]$/g, '');
      }
      continue;
    }
    const kv = line.match(/^\s+([\w-]+)\s*:\s*(.+)$/);
    if (kv && current) current[kv[1]] = kv[2].trim().replace(/^['"]|['"]$/g, '');
  }
  if (current && (current.type || current.server)) items.push(current);

  for (const item of items) {
    const type = (item.type ?? '').toLowerCase();
    if (UNSUPPORTED_PROXY_SCHEMES.has(type) || (type && !SUPPORTED_PROXY_SCHEMES.has(type))) {
      result.unsupported += 1;
      continue;
    }
    const url = proxyUrl(
      type || 'http',
      item.server ?? '',
      item.port ?? '',
      item.username || undefined,
      item.password || undefined
    );
    if (url && !isSubscriptionInfoPlaceholder(item.name ?? '', item.server ?? '')) {
      result.proxies.push({ url, label: item.name || `${item.server}:${item.port}` });
    } else if (!url) result.invalid += 1;
  }
  return result;
}

/**
 * Parse a pasted proxy list or a subscription body: one proxy per line,
 * Clash YAML, or a base64 blob of share links. vmess/vless/ss/trojan etc.
 * are counted as unsupported (Electron has no client for them).
 */
export function parseProxyList(text: string): ProxyParseResult {
  const raw = (text ?? '').trim();
  if (!raw) return { proxies: [], unsupported: 0, invalid: 0 };

  const clash = parseClashYaml(raw);
  if (clash) return clash;

  const collect = (body: string): ProxyParseResult => {
    const result: ProxyParseResult = { proxies: [], unsupported: 0, invalid: 0 };
    const seen = new Set<string>();
    for (const line of body.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const { proxy, unsupported } = parseProxyLine(line);
      if (unsupported) result.unsupported += 1;
      else if (proxy) {
        if (!seen.has(proxy.url)) {
          seen.add(proxy.url);
          result.proxies.push(proxy);
        }
      } else result.invalid += 1;
    }
    return result;
  };

  const direct = collect(raw);
  if (direct.proxies.length > 0 || direct.unsupported > 0) return direct;

  // Base64 subscription blob
  const compact = raw.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/=_-]+$/.test(compact) && compact.length >= 16) {
    try {
      const decoded =
        typeof Buffer !== 'undefined'
          ? Buffer.from(compact, 'base64').toString('utf-8')
          : atob(compact.replace(/-/g, '+').replace(/_/g, '/'));
      if (decoded.includes('://')) return collect(decoded);
    } catch { /* not base64 */ }
  }
  return direct;
}

/** Round-robin assignment of proxy urls to account ids. */
export function assignProxiesRoundRobin(
  accountIds: string[],
  proxyUrls: string[]
): Record<string, string> {
  const out: Record<string, string> = {};
  if (proxyUrls.length === 0) return out;
  accountIds.forEach((id, i) => {
    out[id] = proxyUrls[i % proxyUrls.length];
  });
  return out;
}

export function isLoginPageUrl(url: string): boolean {
  return /\/(login|signin|sign-in|auth\/login|passport|accounts\/login)\b/i.test(url);
}

// ------------------------------------------------------------------ notes

export interface NoteLike {
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  updatedAt: number;
}

export function notesToMarkdown(notes: NoteLike[]): string {
  const sorted = [...notes].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
  );
  return sorted
    .map((n) => {
      const head = `# ${n.title.trim() || '未命名笔记'}`;
      const meta = n.tags.length ? `\n\n标签：${n.tags.map((t) => `#${t}`).join(' ')}` : '';
      return `${head}${meta}\n\n${n.body.trim()}`;
    })
    .join('\n\n---\n\n')
    .concat('\n');
}

// ------------------------------------------------------- config recovery

export type ConfigCheck =
  | { ok: true; parsed: Record<string, unknown> }
  | { ok: false; reason: string };

/** Decide whether a persisted config file is usable or must be quarantined. */
export function checkPersistedConfig(raw: string): ConfigCheck {
  if (!raw.trim()) return { ok: false, reason: 'empty' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'not-an-object' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.accounts !== undefined && !Array.isArray(obj.accounts)) {
    return { ok: false, reason: 'accounts-not-array' };
  }
  if (obj.settings !== undefined && (typeof obj.settings !== 'object' || obj.settings === null)) {
    return { ok: false, reason: 'settings-not-object' };
  }
  return { ok: true, parsed: obj };
}
