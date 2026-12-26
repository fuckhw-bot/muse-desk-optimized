/**
 * Native (main-process) quota fetch: protocol HTTP with the account
 * partition's own cookies, instead of probing inside the WebView page.
 *
 * Clean-room reimplementation informed by the public behaviour of
 * ldjx7/multi-agent-account-manager （叠号， Apache-2.0; see NOTICE):
 * that project avoids WebView Google login entirely — cookies are
 * captured from the user's real browser and protocol HTTP clients use
 * the Cookie header directly. We adopt the same shape here, with
 * original code:
 *
 *  - Muse: GET https://muse.ai/ HTML, take up to 48
 *    /_next/static/*.js chunks, extract the fetchSubscriptionAction
 *    server-action id (the createServerReference id bound to that
 *    name, Turbopack ")(" form included), then POST
 *    https://muse.ai/ with header `next-action: <id>`,
 *    `accept: text/x-component` and body
 *    `[{"includeAgreement":true}]` — retrying a 409 once with the
 *    Next-Router-State-Tree/RSC headers the App Router sends;
 *    parse the React Flight (RSC) lines for subscription.usage
 *    percentUsed / resetsAt / topup.
 *  - Hark: GET https://app.hark.com/api/auth/get-session (login
 *    check), then GET /api/billing/summary (daily/pool used+limit,
 *    dailyResetsAt/poolResetsAt).
 *  - ChatGPT: GET /api/auth/session for the access token, then the
 *    /backend-api/* candidates (accounts/check, subscriptions,
 *    conversation/init limits_progress) with cookie + bearer.
 *
 * Pure + injectable fetch: no Electron/DOM imports, so node tests can
 * drive it with a fake fetch. Cookie values are used only to build
 * the request header; diagnostics carry paths+statuses only — never
 * cookie values, tokens, query strings, or payload content.
 */

import {
  DEFAULT_MUSE_SUB_ACTION_ID,
  isQuotaLabel,
  parseQuotaPayload,
} from './quota.ts';
import { QUOTA_REQUEST_HEADER } from './userAgent.ts';

export { DEFAULT_MUSE_SUB_ACTION_ID };

export type NativeQuotaPlatform = 'muse' | 'hark' | 'chatgpt';

export function isNativeQuotaPlatform(
  platform: string
): platform is NativeQuotaPlatform {
  return platform === 'muse' || platform === 'hark' || platform === 'chatgpt';
}

/** Target origin whose cookies the caller must supply per platform. */
export const NATIVE_QUOTA_ORIGIN: Record<NativeQuotaPlatform, string> = {
  muse: 'https://muse.ai',
  hark: 'https://app.hark.com',
  chatgpt: 'https://chatgpt.com',
};

/**
 * Known fetchSubscriptionAction id (叠号 protocol_muse.rs
 * DEFAULT_MUSE_SUB_ACTION_ID, read 2026-12-13). Tried FIRST; chunk
 * discovery is only the fallback. Previously we discovered from the
 * first 12 homepage chunks on every check, so a chunk-order change
 * silently broke quota.
 */
/**
 * Protocol UA identical to 叠号 CHROME_UA. Session UA (Windows
 * Chrome 130 / Electron-derived) contradicted the hardcoded macOS
 * Chrome 136 sec-ch-ua hints and WAF checks reject that mismatch.
 */
export const NATIVE_QUOTA_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';

/**
 * Homepage chunks scanned for the subscription action id. Was 12;
 * the Windows diagnostic (auth 200, next-action 409, home 200,
 * 12 chunks 200, action not found) showed the settings chunk can
 * sit beyond the first 12, so scan all homepage chunks up to 48
 * (batched, stopping at the first batch that yields an id).
 */
export const NATIVE_QUOTA_MAX_CHUNKS = 48;

/**
 * Discovered action id cache. Verified only: an id is stored after
 * a signal-bearing response, and invalidated as soon as a POST with
 * it fails — a stale/poisoned id must never suppress discovery (or
 * the known default) on every later sweep.
 */
let discoveredActionId: string | null = null;

export function invalidateDiscoveredActionId(): void {
  discoveredActionId = null;
}

/** Headers 叠号 sends on every Muse protocol request (muse_headers). */
export function museHeaders(): Record<string, string> {
  return {
    Origin: 'https://muse.ai',
    Referer: 'https://muse.ai/',
    Accept: 'application/json',
    'sec-ch-ua':
      '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"macOS"',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'cors',
    'sec-fetch-dest': 'empty',
  };
}

/**
 * App Router state tree for the root page, as the Next client
 * sends it on server-action POSTs (URL-encoded flight router
 * state). A raw `next-action` POST without it now answers 409
 * "action not found"; the 409 retry carries this plus `RSC: 1`.
 */
export const NEXT_ROUTER_STATE_TREE = encodeURIComponent(JSON.stringify(
  ['', { children: ['__PAGE__', {}] }, null, null, true]
));

/** Headers for the Muse subscription server-action POST. */
export function museActionHeaders(
  actionId: string,
  routerState = false
): Record<string, string> {
  return {
    ...museHeaders(),
    Accept: 'text/x-component',
    'Content-Type': 'text/plain;charset=UTF-8',
    'next-action': actionId,
    ...(routerState
      ? { 'Next-Router-State-Tree': NEXT_ROUTER_STATE_TREE, RSC: '1' }
      : {}),
  };
}

/** Headers 叠号 sends on every Hark protocol request. */
export function harkHeaders(): Record<string, string> {
  return {
    Origin: 'https://app.hark.com',
    Referer: 'https://app.hark.com/',
    Accept: 'application/json',
  };
}

export interface NativeQuotaResult {
  /** Quota label, or null when no explicit signal was returned. */
  label: string | null;
  /** Same-origin paths tried, as `path:status` (never query strings). */
  endpointsTried: string[];
  /** Muse: a fetchSubscriptionAction id was found in the chunks. */
  actionFound?: boolean;
  /** Cookies supplied by the caller (0 = definitely not logged in). */
  cookieCount: number;
  /** Short human detail for diagnostics; never payload content. */
  detail?: string;
  /** True when the platform answered as unauthenticated (401/403/login). */
  unauthenticated?: boolean;
}

export interface NativeFetchResponse {
  status: number;
  text(): Promise<string>;
  /** Final URL after redirects (Electron Response.url), when known. */
  url?: string;
}

/**
 * True when a redirect landed on a login page: the platform
 * answered 200 with a sign-in page, which is 未登录 — not an empty
 * quota signal. API auth paths (/api/auth/get-session) are not
 * login pages.
 */
export function isLoginRedirectUrl(
  finalUrl: string | undefined,
  requestUrl: string
): boolean {
  if (!finalUrl || finalUrl === requestUrl) return false;
  let u: URL;
  try { u = new URL(finalUrl); } catch { return false; }
  if (/(^|\.)accounts\.google\.com$/i.test(u.hostname)) return true;
  return /\/(login|signin|sign-in)(\/|$)/i.test(u.pathname)
    || /\/auth\/(login|signin|sign-in)(\/|$)/i.test(u.pathname);
}

export interface NativeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export type NativeFetch = (
  url: string,
  init?: NativeFetchInit
) => Promise<NativeFetchResponse>;

// ------------------------------------------------------------ cookies

export interface CookieLike {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expirationDate?: number;
  /** Electron: true = host-only cookie (exact host, no subdomains). */
  hostOnly?: boolean;
}

/**
 * 叠号-desktop-faithful Cookie header (platform.rs
 * read_macos_cookies_for_url): cookies a browser would send to the
 * entry URL — domain match (leading-dot domain = suffix match,
 * otherwise exact host), path match against the entry path,
 * unexpired — joined `name=value; …` with duplicate names KEPT and
 * longer cookie paths first (browser order). Our previous builder
 * deduped by name and preferred path=/, the exact opposite: when
 * the valid session cookie was the deep-path copy, we sent the
 * wrong one and native quota answered 未登录/无信号.
 */
export function buildEntryCookieHeader(
  cookies: CookieLike[],
  entryUrl: string,
  nowSec = Math.floor(Date.now() / 1000)
): { header: string; count: number } {
  let host = '';
  let path = '/';
  try {
    const u = new URL(entryUrl);
    host = u.hostname.toLowerCase();
    path = u.pathname || '/';
  } catch { /* no host: nothing matches below */ }
  const pairs: Array<{ pathLen: number; pair: string }> = [];
  for (const c of cookies ?? []) {
    const name = (c?.name ?? '').trim();
    const value = c?.value ?? '';
    if (!name || /[\s;=]/.test(name)) continue;
    if (/[\r\n]/.test(value)) continue;
    if (c.expirationDate && c.expirationDate <= nowSec) continue;
    const domainRaw = (c.domain ?? '').trim().toLowerCase();
    const isDomainCookie = domainRaw.startsWith('.') || c.hostOnly === false;
    const domain = domainRaw.replace(/^\./, '');
    const domainMatches = !domain
      ? false
      : isDomainCookie
        ? host === domain || host.endsWith(`.${domain}`)
        : host === domain;
    if (!domainMatches) continue;
    const cookiePath = c.path || '/';
    const pathMatches = path === cookiePath
      || (path.startsWith(cookiePath)
        && (cookiePath.endsWith('/') || path[cookiePath.length] === '/'));
    if (!pathMatches) continue;
    pairs.push({ pathLen: cookiePath.length, pair: `${name}=${value}` });
  }
  // Stable sort: longer paths first, original order within a length.
  pairs.sort((a, b) => b.pathLen - a.pathLen);
  return {
    header: pairs.map((p) => p.pair).join('; '),
    count: pairs.length,
  };
}


// ------------------------------------------------- Muse 409 auto-repair

/** Diagnostic endpoint marker recorded when the one-shot repair runs. */
export const MUSE_QUOTA_409_REPAIR_MARKER = 'quota-409-repair';

/** Per-account throttle for the automatic 409 repair (~15 minutes). */
export const MUSE_QUOTA_409_REPAIR_THROTTLE_MS = 15 * 60_000;

/**
 * Deployment-affinity cookie names (Vercel skew protection pins a
 * client to one deployment via e.g. `__vdpl`; a stale pin makes the
 * subscription server action answer 409 after a redeploy). Auth /
 * session / token-shaped names are NEVER affinity cookies, even if
 * they also mention vercel/deployment/skew — clearing one of those
 * would log the account out, which this repair must not do.
 */
export function isDeploymentAffinityCookieName(name: string): boolean {
  const n = (name ?? '').trim().toLowerCase();
  if (!n) return false;
  if (/(auth|session|token|secret|password|passwd|credential|login|oauth|jwt|refresh|access|cookie)/.test(n)) {
    return false;
  }
  return /^__?vdpl(?:$|[_-])/.test(n)
    || /^__?dpl(?:$|[_-])/.test(n)
    || /^__?vercel(?:$|[_-])/.test(n)
    || /(?:^|[_-])deployment(?:$|[_-])/.test(n)
    || /(?:^|[_-])skew(?:$|[_-])/.test(n);
}

/**
 * Affinity cookies scoped to the Muse host (exact host or a
 * subdomain cookie for it). Cookies for any other domain in the
 * partition are left alone.
 */
export function selectDeploymentAffinityCookies(
  cookies: CookieLike[],
  host = 'muse.ai'
): CookieLike[] {
  const target = host.trim().toLowerCase().replace(/^\./, '');
  return (cookies ?? []).filter((c) => {
    if (!isDeploymentAffinityCookieName(c?.name ?? '')) return false;
    const domain = (c.domain ?? '').trim().toLowerCase().replace(/^\./, '');
    return domain === target || domain.endsWith(`.${target}`);
  });
}

/**
 * True when a Muse native-quota result should trigger the one-shot
 * affinity repair: a 409 was seen, no label was read, the account is
 * not simply logged out, and the per-account throttle has elapsed.
 */
export function shouldAutoRepairMuseQuota409(
  platform: string,
  result: Pick<NativeQuotaResult, 'label' | 'endpointsTried' | 'unauthenticated'> | null | undefined,
  lastRepairAt: number,
  now: number,
  throttleMs: number = MUSE_QUOTA_409_REPAIR_THROTTLE_MS
): boolean {
  if (platform !== 'muse' || !result || result.label) return false;
  if (result.unauthenticated) return false;
  if (!(result.endpointsTried ?? []).some((e) => /(?:^|:)409(?:x\d+)?$/.test(e))) {
    return false;
  }
  return now - (lastRepairAt || 0) >= throttleMs;
}

// ------------------------------------------------------------ Muse RSC

/** First `limit` /_next/static/*.js chunk URLs from page HTML. */
export function extractNextStaticChunks(
  html: string,
  baseUrl: string,
  limit = NATIVE_QUOTA_MAX_CHUNKS
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  // 叠号 discover_muse_sub_action_id scans for the bare substring
  // /_next/static/ at ANY position and cuts at the next quote. RSC
  // flight text also embeds chunk paths escaped (\/_next\/static\/
  // or \u002f_next\u002fstatic\u002f), which neither shape matched
  // before: unescape first (chunk extraction only), then scan any
  // position — except a host continuation (evil.example/_next/…),
  // whose path must not be rewritten onto this origin.
  const unescaped = (html ?? '')
    .replace(/\\\//g, '/')
    .replace(/\\u002f/gi, '/');
  const re = /(?<![A-Za-z0-9.-])(\/_next\/static\/[^\s"'<>\\]+?\.js(?![\w.-])(?:\?[^\s"'<>\\]*)?)/g;
  for (const m of unescaped.matchAll(re)) {
    let abs: string;
    try {
      const u = new URL(m[1], baseUrl);
      // Validate: same origin as the page, real /_next/static/*.js.
      if (u.origin !== new URL(baseUrl).origin) continue;
      if (!u.pathname.startsWith('/_next/static/')) continue;
      if (!u.pathname.endsWith('.js')) continue;
      abs = u.toString();
    } catch {
      continue;
    }
    if (seen.has(abs)) continue;
    seen.add(abs);
    out.push(abs);
    if (out.length >= limit) break;
  }
  return out;
}

const ACTION_ID_RE = /^[a-f0-9]{32,64}$/i;

/**
 * Extract the fetchSubscriptionAction server-action id from chunk
 * source, validated: only a `createServerReference("<hex id>", …)`
 * call counts (bare hex hashes near the name are never guessed —
 * chunk/content hashes live there too), the id must be 40-64 hex
 * chars, and the call must be bound to the action: either its own
 * name argument is fetchSubscriptionAction (best), or the name sits
 * in the assignment immediately before the call, or within a short
 * window around it. Closest/best binding wins.
 */
export function extractFetchSubscriptionActionId(
  chunkTexts: string[]
): string | null {
  const NAME = 'fetchSubscriptionAction';
  // Pass 0 — exact Turbopack binding (叠号 latest): the reference
  // factory is invoked as (0, x.createServerReference)("id",
  // callServer, ..., "fetchSubscriptionAction"). The ")(" form
  // matched neither pass below, and pass 1 only looks before the
  // FIRST name occurrence (often an import/usage site, not the
  // definition), so discovery reported "action not found" while
  // the id sat in a later chunk. Exact name argument = certain.
  const exactRe =
    /createServerReference\)\("([0-9a-f]{32,64})"[^)]*"fetchSubscriptionAction"\)/i;
  const looseRe =
    /createServerReference\s*\)\s*\(\s*["']([0-9a-f]{32,64})["'][^;]{0,300}?["']fetchSubscriptionAction["']\s*\)/i;
  for (const text of chunkTexts ?? []) {
    if (!text || !text.includes(NAME)) continue;
    const m = text.match(exactRe) ?? text.match(looseRe);
    if (m && !/^(.)\1+$/.test(m[1])) return m[1];
  }
  // Pass 1 — 叠号 extract_muse_sub_action_id_from_script verbatim:
  // first fetchSubscriptionAction occurrence, the 220 chars before
  // it, after the last createServerReference in that window (or the
  // whole window), split on '"' and take the first 32-64 hex part
  // scanning backwards. This catches ids our stricter pass rejects
  // (32-39 chars, single-quoted call args are still missed exactly
  // as in 叠号 — pass 2 covers those).
  for (const text of chunkTexts ?? []) {
    if (!text) continue;
    const pos = text.indexOf(NAME);
    if (pos < 0) continue;
    const slice = text.slice(Math.max(0, pos - 220), pos);
    const refIdx = slice.lastIndexOf('createServerReference');
    const windowText = slice.slice(refIdx < 0 ? 0 : refIdx);
    // Guard: a reference whose own name argument is a DIFFERENT
    // action (`...,"otherAction");fetchSubscriptionAction`) is not
    // ours, however close the name sits after it.
    const quoted = [...windowText.matchAll(/"([^"]*)"/g)]
      .map((m) => m[1]);
    const lastQuoted = quoted[quoted.length - 1];
    if (quoted.length >= 2 && lastQuoted !== NAME
        && /^[A-Za-z_$][\w$]*$/.test(lastQuoted ?? '')) continue;
    const parts = windowText.split('"');
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i];
      if (/^[a-f0-9]{32,64}$/i.test(part) && !/^(.)\1+$/.test(part)) {
        return part;
      }
    }
  }
  // Pass 2 — stricter validated binding (assignment form, where the
  // name precedes the id and pass 1 sees nothing).
  let best: { id: string; score: number } | null = null;
  const consider = (id: string, score: number) => {
    if (!ACTION_ID_RE.test(id)) return;
    if (/^(.)\1+$/.test(id)) return; // placeholder hash, not an action
    if (!best || score < best.score) best = { id, score };
  };
  for (const text of chunkTexts ?? []) {
    if (!text || !text.includes(NAME)) continue;
    const refs: Array<{ id: string; at: number; tail: string }> = [];
    const re = /createServerReference\)?\(\s*["']([a-f0-9]{32,64})["']([^)]{0,240})\)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const tail = m[2] ?? '';
      // A reference bound to a different action name is never ours.
      const quoted = [...tail.matchAll(/["']([^"']*)["']/g)]
        .map((q) => q[1]);
      const lastQuoted = quoted[quoted.length - 1];
      if (lastQuoted && lastQuoted !== NAME
          && /^[A-Za-z_$][\w$]*$/.test(lastQuoted)) continue;
      refs.push({ id: m[1], at: m.index, tail });
    }
    if (refs.length === 0) continue;
    let idx = text.indexOf(NAME);
    let guard = 0;
    while (idx !== -1 && guard < 16) {
      guard += 1;
      for (const ref of refs) {
        // Exact name argument inside the call: certain binding.
        if (ref.tail.includes(NAME)) {
          consider(ref.id, Math.abs(ref.at - idx));
          continue;
        }
        // `fetchSubscriptionAction = createServerReference(…)` (or
        // const/let/var/export …): name immediately before the call.
        const between = text.slice(idx + NAME.length, ref.at);
        if (ref.at > idx && between.length <= 8 && /^[\s=:,]*$/.test(between)) {
          consider(ref.id, 10_000 + between.length);
          continue;
        }
        // Short window only — a far-away action is another action.
        const dist = Math.abs(ref.at - idx);
        if (dist <= 600) consider(ref.id, 100_000 + dist);
      }
      idx = text.indexOf(NAME, idx + NAME.length);
    }
    if (best && (best as { score: number }).score < 10_000) break;
  }
  return best ? (best as { id: string }).id : null;
}

function deepFindSubscriptionUsage(node: unknown, depth: number): unknown {
  if (!node || typeof node !== 'object' || depth > 8) return null;
  const obj = node as Record<string, unknown>;
  const sub = obj.subscription;
  if (sub && typeof sub === 'object') {
    const usage = (sub as Record<string, unknown>).usage;
    if (usage && typeof usage === 'object') {
      // topupBalance/topupTotal sit beside usage on the subscription
      // node (叠号 shape); carry them into the usage object.
      const s = sub as Record<string, unknown>;
      // 叠号 map_muse_subscription_value reads the row label /
      // footer / topup fields on the SUBSCRIPTION layer, beside
      // usage — carry them all (usage-layer values win). Missing
      // usageRowValueLabel here was a root cause of 无信号 when the
      // payload had no percentUsed.
      const u = usage as Record<string, unknown>;
      return {
        ...u,
        usageRowValueLabel: u.usageRowValueLabel
          ?? s.usageRowValueLabel ?? s.usage_row_value_label,
        usageRowLabel: u.usageRowLabel
          ?? s.usageRowLabel ?? s.usage_row_label,
        statusSubtitle: u.statusSubtitle
          ?? s.statusSubtitle ?? s.status_subtitle
          ?? s.usageRowFooter ?? s.usage_row_footer,
        subscriptionType: s.subscriptionType ?? s.subscription_type,
        topupBalance: s.topupBalance ?? s.topup_balance,
        topupTotal: s.topupTotal ?? s.topup_total,
        topupLabel: s.topupLabel ?? s.topupRowValueLabel
          ?? s.topup_row_value_label,
      };
    }
    if ('percentUsed' in (sub as Record<string, unknown>)) return sub;
  }
  // A bare percentUsed anywhere in the flight payload is not
  // quota （叠号 requires subscription.usage with usage keys):
  // require a corroborating usage field on the same node.
  if (('percentUsed' in obj
        && ('quotaStatus' in obj || 'quota_status' in obj
          || 'state' in obj || 'resetsAt' in obj || 'resets_at' in obj))
      || 'usageRowValueLabel' in obj || obj.state === 'UNLIMITED'
      || 'quotaStatus' in obj || 'quota_status' in obj) return obj;
  for (const v of Object.values(obj)) {
    const found = deepFindSubscriptionUsage(v, depth + 1);
    if (found) return found;
  }
  return null;
}

/**
 * Parse a React Flight response: lines are `<id>:<json>` (some carry
 * a tag letter before the colon payload, e.g. `1:I[…]`). Find the
 * subscription usage object and render it with the shared payload
 * parser; fall back to scanning the raw text for the same fields.
 */
export function parseMuseSubscriptionRsc(text: string): string | null {
  if (!text) return null;
  for (const line of text.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon < 0 || colon > 8) continue;
    let payload = line.slice(colon + 1).trim();
    if (/^[A-Za-z]\[/.test(payload) || /^[A-Za-z]\{/.test(payload)) {
      payload = payload.slice(1);
    }
    if (!payload.startsWith('{') && !payload.startsWith('[')) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    const usage = deepFindSubscriptionUsage(parsed, 0) as
      | Record<string, unknown>
      | null;
    if (!usage) continue;
    // topup may be an object {label|balance|amount}; normalise to the
    // topupLabel string the shared parser understands.
    const norm: Record<string, unknown> = { ...usage };
    const topup = usage.topup;
    if (typeof topup === 'string' && !norm.topupLabel) {
      norm.topupLabel = topup;
    } else if (topup && typeof topup === 'object' && !norm.topupLabel) {
      const t = topup as Record<string, unknown>;
      const lab = t.label ?? t.balance ?? t.amount ?? t.remaining;
      if (lab != null) norm.topupLabel = String(lab);
    }
    if (!norm.topupLabel) {
      const balRaw = usage.topupBalance
        ?? (parsed as Record<string, unknown>)?.topupBalance;
      const totRaw = usage.topupTotal
        ?? (parsed as Record<string, unknown>)?.topupTotal;
      const bal = balRaw == null || balRaw === '' ? NaN : Number(balRaw);
      const tot = totRaw == null || totRaw === '' ? NaN : Number(totRaw);
      // topupBalance/Total live beside usage on the subscription
      // node; a balance without a total is still a real reading.
      if (Number.isFinite(bal) && Number.isFinite(tot) && tot > 0) {
        norm.topupLabel = `剩余 ${Math.max(0, bal)}/${tot}`;
      } else if (Number.isFinite(bal)) {
        norm.topupLabel = `剩余 ${Math.max(0, bal)}`;
      }
    }
    // DEPLETED wins over percent/row-label/state in the same payload
    // (parseQuotaPayload enforces it too; keep the verdict explicit).
    const depleted = usage.quotaStatus === 'DEPLETED'
      || usage.state === 'DEPLETED';
    const label = parseQuotaPayload(JSON.stringify(norm));
    if (label) {
      // 叠号 plan_subtext: statusSubtitle / usageRowFooter is the
      // reset line when present; append it when the label has no
      // reset segment of its own.
      const sub = typeof usage.statusSubtitle === 'string'
        ? usage.statusSubtitle.trim() : '';
      // statusSubtitle is free text: append only when the combined
      // label still passes the strict whitelist, otherwise keep the
      // bare reading instead of poisoning it into rejection.
      if (sub && sub.length <= 40 && !label.includes('重置')
          && !label.includes(sub)
          && isQuotaLabel(`${label} · ${sub}`)) {
        return `${label} · ${sub}`;
      }
      return label;
    }
    if (depleted) return '已用尽';
    const rawRowValue = typeof usage.usageRowValueLabel === 'string'
      ? usage.usageRowValueLabel.trim() : '';
    const rowValue = isQuotaLabel(rawRowValue) ? rawRowValue : '';
    if (usage.state === 'UNLIMITED') {
      return rowValue || '无限额度';
    }
    if (rowValue) return rowValue;
    if (usage.quotaStatus === 'LOW') return '额度偏低';
    // 叠号: usage state present, no percent/label = quota fine.
    if (usage.state) return '额度充足';
  }
  // Narrowed fallback: only lines mentioning subscription/usage —
  // a percentUsed on an unrelated flight line is not quota.
  const scoped = text.split(/\r?\n/)
    .filter((l) => /subscription|usage/i.test(l)).join('\n');
  return scoped ? parseQuotaPayload(scoped) : null;
}

// ------------------------------------------------------------ Hark

function fmtReset(raw: unknown): string | null {
  if (raw == null) return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  let d: Date | null = null;
  if (Number.isFinite(n) && n > 1e11) d = new Date(n);
  else if (Number.isFinite(n) && n > 1e9) d = new Date(n * 1000);
  else if (typeof raw === 'string') {
    const t = Date.parse(raw);
    if (Number.isFinite(t)) d = new Date(t);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${wd} ${hh}:${mm} 重置`;
}

interface HarkWindow {
  used: number;
  limit: number;
  resetsAt: unknown;
}

function harkWindow(
  root: Record<string, unknown>,
  key: 'daily' | 'pool'
): HarkWindow | null {
  const num = (v: unknown): number | null => {
    // Strict: ''/null/boolean must not coerce to a fabricated 0
    // (empty Hark fields used to read as 剩余 100%).
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };
  const nested = root[key];
  if (nested && typeof nested === 'object') {
    const o = nested as Record<string, unknown>;
    const used = num(o.used ?? o.usage ?? o.consumed ?? o.spent);
    const limit = num(o.limit ?? o.total ?? o.quota ?? o.cap ?? o.allowance);
    if (used != null && limit != null && limit > 0) {
      return {
        used,
        limit,
        resetsAt:
          o.resetsAt ?? o.resetAt ?? root[`${key}ResetsAt`] ?? root[`${key}ResetAt`],
      };
    }
  }
  const used = num(root[`${key}Used`] ?? root[`${key}_used`]);
  const limit = num(root[`${key}Limit`] ?? root[`${key}_limit`] ?? root[`${key}Total`]);
  if (used != null && limit != null && limit > 0) {
    return { used, limit, resetsAt: root[`${key}ResetsAt`] ?? root[`${key}ResetAt`] };
  }
  return null;
}

/**
 * Parse Hark /api/billing/summary: daily + pool used/limit with
 * dailyResetsAt/poolResetsAt. The tighter window leads; both are
 * shown when both exist. Numbers only — never inferred from plan.
 */
export function parseHarkBillingSummary(text: string): string | null {
  if (!text) return null;
  let root: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === 'object') {
      root = parsed as Record<string, unknown>;
      // Common envelopes: {data:{…}} / {summary:{…}} / {billing:{…}}
      for (const k of ['data', 'summary', 'billing']) {
        const inner = root[k];
        if (inner && typeof inner === 'object'
            && !harkWindow(root, 'daily') && !harkWindow(root, 'pool')
            && (harkWindow(inner as Record<string, unknown>, 'daily')
              || harkWindow(inner as Record<string, unknown>, 'pool'))) {
          root = inner as Record<string, unknown>;
          break;
        }
      }
    }
  } catch {
    return parseQuotaPayload(text);
  }
  if (!root) return null;
  // 叠号 parse_hark_billing_summary primary shape:
  // {meters:{harkTokens:{dailyUsed,dailyLimit,poolUsed,poolLimit,
  // dailyResetsAt,poolResetsAt}}} (meters itself / top-level
  // harkTokens also accepted). This was missing on desktop: the
  // real billing payload parsed to 无信号 while Android read it.
  const metersRaw = root.meters;
  const meters = metersRaw && typeof metersRaw === 'object'
    ? ((metersRaw as Record<string, unknown>).harkTokens
        ?? metersRaw) as Record<string, unknown>
    : root.harkTokens && typeof root.harkTokens === 'object'
      ? root.harkTokens as Record<string, unknown>
      : null;
  const winRoot = meters
      && (harkWindow(meters, 'daily') || harkWindow(meters, 'pool'))
    ? meters : root;
  const daily = harkWindow(winRoot, 'daily');
  const pool = harkWindow(winRoot, 'pool');
  if (!daily && !pool) {
    // 叠号 fallback shape: usage/billing/credits/subscription node
    // (or root) with remaining/total/used counters.
    const node = (['usage', 'billing', 'credits', 'subscription']
      .map((k) => root![k])
      .find((v) => v && typeof v === 'object')
      ?? root) as Record<string, unknown>;
    const numOf = (...keys: string[]): number | null => {
      for (const k of keys) {
        const v = node[k];
        if (typeof v === 'number' && Number.isFinite(v)) return v;
      }
      return null;
    };
    const rem = numOf('remaining', 'remaining_credits',
      'remainingCredits', 'credits_remaining', 'creditsRemaining',
      'balance', 'creditBalance', 'left');
    const tot = numOf('total', 'limit', 'total_credits',
      'totalCredits', 'max', 'allowance');
    const usedN = numOf('used', 'used_credits', 'usedCredits',
      'consumed');
    if (tot != null && tot > 0 && (usedN != null || rem != null)) {
      const used = Math.max(0,
        usedN ?? Math.max(0, tot - (rem ?? 0)));
      const leftPct = Math.max(0, Math.min(100,
        Math.round((1 - used / tot) * 100)));
      let label = `剩余 ${leftPct}%（已用 ${used}/${tot}）`;
      const reset = fmtReset(node.resets_at ?? node.resetsAt);
      if (reset) label += ` · ${reset}`;
      return label.slice(0, 80);
    }
    if (rem != null) return `剩余 ${Math.round(rem)}`;
    return parseQuotaPayload(text);
  }
  const part = (label: string, w: HarkWindow): string => {
    const used = Math.max(0, w.used);
    const leftPct = Math.max(
      0, Math.min(100, Math.round((1 - used / w.limit) * 100))
    );
    return `${label}剩余 ${leftPct}%（已用 ${used}/${w.limit}）`;
  };
  const windows = [
    ...(daily ? [{ label: '今日', w: daily }] : []),
    ...(pool ? [{ label: '额度池', w: pool }] : []),
  ].sort((a, b) => b.w.used / b.w.limit - a.w.used / a.w.limit);
  let label = windows.map((x) => part(x.label, x.w)).join(' · ');
  const reset = fmtReset(windows[0].w.resetsAt);
  if (reset) label += ` · ${reset}`;
  return label.slice(0, 80);
}

// ------------------------------------------------------------ fetch flows

interface Ctx {
  fetchFn: NativeFetch;
  cookieHeader: string;
  cookieCount: number;
  userAgent?: string;
  endpointsTried: string[];
  timeoutMs: number;
}

interface NativeResponse {
  status: number;
  text: string;
  /** Redirect final URL was a login page. */
  loginRedirect: boolean;
}

async function request(
  ctx: Ctx,
  url: string,
  init: NativeFetchInit = {},
  diagLabel?: string
): Promise<NativeResponse> {
  const path = diagLabel ?? safePath(url);
  // One timeout covering headers AND body read: a hanging text()
  // used to hang the whole quota check (and its in-flight slot).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = (async (): Promise<NativeResponse> => {
    const res = await ctx.fetchFn(url, {
      ...init,
      headers: {
        'User-Agent': NATIVE_QUOTA_UA,
        ...(ctx.cookieHeader ? { Cookie: ctx.cookieHeader } : {}),
        ...(init.headers ?? {}),
        // Marker last so it cannot be overridden: the session UA
        // hook strips it and must not rewrite quota requests to
        // the embedded UA (UA/sec-ch-ua mismatch -> WAF reject).
        [QUOTA_REQUEST_HEADER]: '1',
      },
    });
    const loginRedirect = isLoginRedirectUrl(res.url, url);
    ctx.endpointsTried.push(
      loginRedirect ? `${path}:login` : `${path}:${res.status}`
    );
    if (loginRedirect) return { status: res.status, text: '', loginRedirect };
    // 403/407 bodies are read (bounded) so a proxy/WAF HTML
    // challenge can be told apart from a JSON auth rejection
    // (叠号 v0.9.15 is_proxy_or_waf_html_error, narrowed).
    const text = res.status >= 200 && res.status < 300
      ? (await res.text()).slice(0, 2_000_000)
      : (res.status === 403 || res.status === 407)
        ? (await res.text().catch(() => '')).slice(0, 8192)
        : '';
    return { status: res.status, text, loginRedirect: false };
  })();
  // The loser of the race must not surface as unhandled rejection.
  work.catch(() => undefined);
  try {
    return await Promise.race([
      work,
      new Promise<NativeResponse>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('quota request timeout')), ctx.timeoutMs);
      }),
    ]);
  } catch {
    ctx.endpointsTried.push(`${path}:err`);
    return { status: 0, text: '', loginRedirect: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function safePath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return String(url).split('?')[0].slice(0, 80);
  }
}

/**
 * Proxy/WAF HTML error (叠号 v0.9.15 protocol_client, narrowed to
 * HTML/challenge markers only — upstream also counted every 5xx
 * and any 403 mentioning "proxy", which is too broad here): a 403
 * whose body is an HTML challenge page is a proxy/risk-control
 * block, not proof the session logged out. JSON 403s stay auth
 * rejections. Error classification only; no quota change.
 */
export function isProxyOrWafHtmlError(status: number, body: string): boolean {
  if (status === 407) return true;
  if (status !== 403) return false;
  const trimmed = (body || '').trimStart();
  if (!trimmed) return false;
  const low = trimmed.toLowerCase();
  return trimmed.startsWith('<')
    || low.includes('<!doctype html')
    || low.includes('<html')
    || low.includes('just a moment')
    || low.includes('cloudflare')
    || low.includes('attention required');
}

const isUnauth = (res: NativeResponse) =>
  res.status === 401
  || (res.status === 403 && !isProxyOrWafHtmlError(res.status, res.text));

/** Strict JSON object parse; null for arrays/scalars/garbage. */
function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const isNonEmptyObject = (v: unknown): boolean =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v as Record<string, unknown>).length > 0;

/**
 * Strict session verdicts. Substring checks (`includes('"user"')`)
 * passed `{"user":null,"session":null}` as signed in. Now: a
 * non-null user/session object (or a real access token) is signed
 * in; an explicit null/empty shape is signed out; unparseable is
 * unknown and the quota endpoint itself decides.
 */
export function sessionVerdict(
  platform: NativeQuotaPlatform,
  text: string
): 'in' | 'out' | 'unknown' {
  const obj = parseJsonObject(text);
  if (!obj) {
    // Bare `null` / empty body on a session endpoint = signed out.
    return !text || text.trim() === 'null' ? 'out' : 'unknown';
  }
  if (platform === 'muse') {
    if (obj.ok === true) return 'in';
    if (obj.ok === false) return 'out';
    return 'unknown';
  }
  if (platform === 'chatgpt'
      && typeof obj.accessToken === 'string' && obj.accessToken.trim()) {
    return 'in';
  }
  if (isNonEmptyObject(obj.user) || isNonEmptyObject(obj.session)) {
    return 'in';
  }
  if ('user' in obj || 'session' in obj || 'accessToken' in obj) {
    return 'out';
  }
  return Object.keys(obj).length === 0 ? 'out' : 'unknown';
}

async function postMuseSubAction(
  ctx: Ctx,
  actionId: string
): Promise<{ label: string | null; unauthenticated: boolean }> {
  const post = (routerState: boolean) => request(
    ctx,
    `${NATIVE_QUOTA_ORIGIN.muse}/`,
    {
      method: 'POST',
      headers: museActionHeaders(actionId, routerState),
      body: '[{"includeAgreement":true}]',
    },
    routerState ? 'next-action-router' : 'next-action'
  );
  let res = await post(false);
  // 409 "action not found": the raw POST lacks the Next router
  // state the App Router attaches to server-action calls. Retry
  // the same id once with Next-Router-State-Tree + RSC headers
  // before treating the id as stale and falling to discovery.
  if (res.status === 409 && !res.loginRedirect) {
    res = await post(true);
  }
  // 401 / login redirect = unauthenticated. 403 is NOT a veto: it is
  // as often WAF or a stale action id, so it falls through to the
  // discovery flow instead of declaring 未登录 (Android parity).
  if (res.loginRedirect || res.status === 401) {
    return { label: null, unauthenticated: true };
  }
  if (res.status < 200 || res.status >= 300) {
    return { label: null, unauthenticated: false };
  }
  return {
    label: res.text ? parseMuseSubscriptionRsc(res.text) : null,
    unauthenticated: false,
  };
}

async function fetchMuseQuota(ctx: Ctx): Promise<NativeQuotaResult> {
  const origin = NATIVE_QUOTA_ORIGIN.muse;
  // 叠号 auth_check first: POST /api/auth/check {} -> {ok:true}.
  const auth = await request(ctx, `${origin}/api/auth/check`, {
    method: 'POST',
    headers: { ...museHeaders(), 'Content-Type': 'application/json' },
    body: '{}',
  });
  // 403 from auth/check does not veto: WAF can 403 this endpoint
  // while the subscription action still answers (Android parity).
  if (auth.loginRedirect || auth.status === 401
      || (auth.status >= 200 && auth.status < 300
        && sessionVerdict('muse', auth.text) === 'out')) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  // Cached (verified) or known action id first.
  const firstId = discoveredActionId ?? DEFAULT_MUSE_SUB_ACTION_ID;
  const first = await postMuseSubAction(ctx, firstId);
  if (first.label) {
    discoveredActionId = firstId; // verified by a real reading
    return done(ctx, first.label, {
      actionFound: true, detail: '原生接口（Cookie 直连）',
    });
  }
  if (first.unauthenticated) {
    return done(ctx, null, {
      actionFound: true, unauthenticated: true, detail: '原生接口未登录',
    });
  }
  // Failure invalidates the cache: never let a stale id suppress
  // discovery/default on every later sweep.
  if (discoveredActionId === firstId) discoveredActionId = null;
  const home = await request(ctx, `${origin}/`, { headers: museHeaders() });
  if (home.loginRedirect) {
    return done(ctx, null, {
      actionFound: true, unauthenticated: true, detail: '原生接口未登录',
    });
  }
  let freshId: string | null = null;
  if (home.text) {
    const chunks = extractNextStaticChunks(
      home.text, origin, NATIVE_QUOTA_MAX_CHUNKS);
    const texts: string[] = [];
    for (let i = 0; i < chunks.length; i += 6) {
      const batch = await Promise.all(
        chunks.slice(i, i + 6).map((u) =>
          request(ctx, u, { headers: museHeaders() }, '/_next/static/*.js'))
      );
      for (const r of batch) if (r.text) texts.push(r.text);
      if (extractFetchSubscriptionActionId(texts)) break;
    }
    freshId = extractFetchSubscriptionActionId(texts);
  }
  // Candidates after the failed first id: freshly discovered, then
  // the known default (when the failed id was a cached discovery,
  // the default was never tried and may be the working one).
  const candidates: string[] = [];
  if (freshId && freshId !== firstId) candidates.push(freshId);
  if (firstId !== DEFAULT_MUSE_SUB_ACTION_ID
      && !candidates.includes(DEFAULT_MUSE_SUB_ACTION_ID)) {
    candidates.push(DEFAULT_MUSE_SUB_ACTION_ID);
  }
  for (const candidate of candidates) {
    const res = await postMuseSubAction(ctx, candidate);
    if (res.label) {
      discoveredActionId = candidate; // cache only after verification
      return done(ctx, res.label, {
        actionFound: true, detail: '原生接口（Cookie 直连）',
      });
    }
    if (res.unauthenticated) {
      return done(ctx, null, {
        actionFound: true, unauthenticated: true, detail: '原生接口未登录',
      });
    }
  }
  return done(ctx, null, {
    actionFound: Boolean(freshId) || firstId === DEFAULT_MUSE_SUB_ACTION_ID,
    detail: !home.text
      ? '原生接口未取到首页'
      : freshId
        ? '原生接口无额度信号'
        : '原生接口未找到订阅 action',
  });
}

async function fetchHarkQuota(ctx: Ctx): Promise<NativeQuotaResult> {
  const origin = NATIVE_QUOTA_ORIGIN.hark;
  const session = await request(ctx, `${origin}/api/auth/get-session`, {
    headers: harkHeaders(),
  });
  // Strict: 200 must carry a non-null user/session object.
  if (session.loginRedirect || isUnauth(session)
      || (session.status === 200
        && sessionVerdict('hark', session.text) === 'out')) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  const billing = await request(ctx, `${origin}/api/billing/summary`, {
    headers: harkHeaders(),
  });
  if (billing.loginRedirect || isUnauth(billing)) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  const label = billing.text ? parseHarkBillingSummary(billing.text) : null;
  const empty = billing.status >= 200 && billing.status < 300
    && (!billing.text.trim() || billing.text.trim() === '{}'
      || billing.text.trim() === 'null');
  return done(ctx, label, {
    detail: label
      ? '原生接口（Cookie 直连）'
      : empty
        ? '原生接口额度为空（无用量数据）'
        : '原生接口无额度信号',
  });
}

const CHATGPT_CANDIDATES: Array<{
  path: string;
  method: 'GET' | 'POST';
  body?: string;
}> = [
  { path: '/backend-api/accounts/check/v4-2023-04-27', method: 'GET' },
  { path: '/backend-api/subscriptions', method: 'GET' },
  { path: '/backend-api/conversation/init', method: 'POST', body: '{}' },
  { path: '/backend-api/me', method: 'GET' },
];

async function fetchChatGptQuota(ctx: Ctx): Promise<NativeQuotaResult> {
  const origin = NATIVE_QUOTA_ORIGIN.chatgpt;
  const session = await request(ctx, `${origin}/api/auth/session`, {
    headers: { Accept: 'application/json' },
  });
  if (session.loginRedirect || isUnauth(session)
      || (session.status === 200
        && sessionVerdict('chatgpt', session.text) === 'out')) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  const sessionObj = parseJsonObject(session.text);
  const accessToken = typeof sessionObj?.accessToken === 'string'
    ? sessionObj.accessToken.trim()
    : '';
  let sawUnauth = false;
  for (const cand of CHATGPT_CANDIDATES) {
    const res = await request(ctx, `${origin}${cand.path}`, {
      method: cand.method,
      headers: {
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(cand.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(cand.body ? { body: cand.body } : {}),
    });
    if (res.loginRedirect || isUnauth(res)) {
      sawUnauth = true;
      continue;
    }
    const label = res.text ? parseQuotaPayload(res.text) : null;
    if (label) return done(ctx, label, { detail: '原生接口（Cookie 直连）' });
  }
  return done(ctx, null, {
    ...(sawUnauth ? { unauthenticated: true } : {}),
    detail: sawUnauth ? '原生接口未登录' : '原生接口无额度信号',
  });
}

function done(
  ctx: Ctx,
  label: string | null,
  extra: Partial<NativeQuotaResult> = {}
): NativeQuotaResult {
  // Collapse consecutive repeats (48 chunk fetches would otherwise
  // bury the auth/action verdicts past the slice): `path:200x48`.
  const endpoints: string[] = [];
  for (const entry of ctx.endpointsTried) {
    const last = endpoints[endpoints.length - 1];
    const m = last?.match(/^(.*)x(\d+)$/);
    if (last === entry) {
      endpoints[endpoints.length - 1] = `${entry}x2`;
    } else if (m && m[1] === entry) {
      endpoints[endpoints.length - 1] = `${entry}x${Number(m[2]) + 1}`;
    } else {
      endpoints.push(entry);
    }
  }
  return {
    label,
    endpointsTried: endpoints.slice(0, 24),
    cookieCount: ctx.cookieCount,
    ...extra,
  };
}

/**
 * Native quota for muse/hark/chatgpt. Never throws; a null label
 * means the caller should fall back to the in-page probe.
 */
export async function fetchNativeQuota(opts: {
  platform: NativeQuotaPlatform;
  cookieHeader: string;
  cookieCount: number;
  userAgent?: string;
  fetchFn: NativeFetch;
  /** Per-request timeout covering headers + body (default 15s,
   *  叠号 protocol client timeout; connect timeout there is 10s). */
  timeoutMs?: number;
}): Promise<NativeQuotaResult> {
  const ctx: Ctx = {
    fetchFn: opts.fetchFn,
    cookieHeader: opts.cookieHeader,
    cookieCount: opts.cookieCount,
    userAgent: opts.userAgent,
    endpointsTried: [],
    timeoutMs: opts.timeoutMs ?? 15_000,
  };
  if (!opts.cookieHeader || opts.cookieCount === 0) {
    return done(ctx, null, {
      unauthenticated: true,
      detail: '原生接口无 Cookie（未登录）',
    });
  }
  try {
    switch (opts.platform) {
      case 'muse': return await fetchMuseQuota(ctx);
      case 'hark': return await fetchHarkQuota(ctx);
      case 'chatgpt': return await fetchChatGptQuota(ctx);
    }
  } catch {
    return done(ctx, null, { detail: '原生接口请求失败' });
  }
}
