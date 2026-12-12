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
 *  - Muse: GET https://muse.ai/ HTML, take the first 12
 *    /_next/static/*.js chunks, extract the fetchSubscriptionAction
 *    server-action id (the createServerReference id bound near that
 *    name), then POST https://muse.ai/ with header
 *    `next-action: <id>`, `accept: text/x-component` and body
 *    `[{"includeAgreement":true}]`; parse the React Flight (RSC)
 *    lines for subscription.usage percentUsed / resetsAt / topup.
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

import { parseQuotaPayload } from './quota.ts';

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
}

/**
 * Build a Cookie header from partition cookies (already scoped to the
 * target URL by the caller, e.g. Electron cookies.get({url})).
 * Expired/malformed entries drop out; on duplicate names the longest
 * path wins (most specific), matching browser send order closely
 * enough for a protocol client. Values are never logged anywhere.
 */
export function buildCookieHeader(
  cookies: CookieLike[],
  nowSec = Math.floor(Date.now() / 1000)
): { header: string; count: number } {
  const byName = new Map<string, { value: string; pathLen: number }>();
  for (const c of cookies ?? []) {
    const name = (c?.name ?? '').trim();
    const value = c?.value ?? '';
    if (!name || !value || /[\s;=]/.test(name)) continue;
    if (/[\r\n]/.test(value)) continue;
    if (c.expirationDate && c.expirationDate <= nowSec) continue;
    const pathLen = (c.path || '/').length;
    const prev = byName.get(name);
    if (!prev || pathLen >= prev.pathLen) {
      byName.set(name, { value, pathLen });
    }
  }
  const parts = [...byName.entries()].map(([n, v]) => `${n}=${v.value}`);
  return { header: parts.join('; '), count: parts.length };
}

// ------------------------------------------------------------ Muse RSC

/** First `limit` /_next/static/*.js chunk URLs from page HTML. */
export function extractNextStaticChunks(
  html: string,
  baseUrl: string,
  limit = 12
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const re = /\/_next\/static\/[^\s"'<>\\]+\.js(?:\?[^\s"'<>\\]*)?/g;
  for (const m of (html ?? '').matchAll(re)) {
    let abs: string;
    try {
      abs = new URL(m[0], baseUrl).toString();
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

const ACTION_ID_RE = /^[a-f0-9]{40,64}$/i;

/**
 * Extract the fetchSubscriptionAction server-action id from chunk
 * source. Next.js binds actions as
 *   createServerReference("<hex id>", …)  …named/exported near
 *   `fetchSubscriptionAction` in the same module scope.
 * Strategy, best first: (1) a createServerReference("<id>") call in a
 * window around a fetchSubscriptionAction mention, closest wins;
 * (2) any bare hex id in that window; (3) null. Other actions'
 * createServerReference ids elsewhere in the chunk are NOT guessed.
 */
export function extractFetchSubscriptionActionId(
  chunkTexts: string[]
): string | null {
  let best: { id: string; score: number } | null = null;
  const consider = (id: string, score: number) => {
    if (!ACTION_ID_RE.test(id)) return;
    if (!best || score < best.score) best = { id, score };
  };
  for (const text of chunkTexts ?? []) {
    if (!text || !text.includes('fetchSubscriptionAction')) continue;
    let idx = text.indexOf('fetchSubscriptionAction');
    let guard = 0;
    while (idx !== -1 && guard < 16) {
      guard += 1;
      const start = Math.max(0, idx - 1200);
      const win = text.slice(start, idx + 1200);
      const nameAt = idx - start;
      for (const m of win.matchAll(
        /createServerReference\(\s*["']([a-f0-9]{40,64})["']/gi
      )) {
        consider(m[1], Math.abs((m.index ?? 0) - nameAt));
      }
      if (!best) {
        for (const m of win.matchAll(/\b([a-f0-9]{40,64})\b/gi)) {
          consider(m[1], 100_000 + Math.abs((m.index ?? 0) - nameAt));
        }
      }
      idx = text.indexOf('fetchSubscriptionAction', idx + 1);
    }
    if (best && (best as { score: number }).score < 100_000) break;
  }
  return best ? (best as { id: string }).id : null;
}

function deepFindSubscriptionUsage(node: unknown, depth: number): unknown {
  if (!node || typeof node !== 'object' || depth > 8) return null;
  const obj = node as Record<string, unknown>;
  const sub = obj.subscription;
  if (sub && typeof sub === 'object') {
    const usage = (sub as Record<string, unknown>).usage;
    if (usage && typeof usage === 'object') return usage;
    if ('percentUsed' in (sub as Record<string, unknown>)) return sub;
  }
  if ('percentUsed' in obj || 'topupLabel' in obj) return obj;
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
    const label = parseQuotaPayload(JSON.stringify(norm));
    if (label) return label;
  }
  return parseQuotaPayload(text);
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
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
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
            && !harkWindow(root, 'daily') && !harkWindow(root, 'pool')) {
          root = inner as Record<string, unknown>;
        }
      }
    }
  } catch {
    return parseQuotaPayload(text);
  }
  if (!root) return null;
  const daily = harkWindow(root, 'daily');
  const pool = harkWindow(root, 'pool');
  if (!daily && !pool) return parseQuotaPayload(text);
  const part = (label: string, w: HarkWindow): string => {
    const leftPct = Math.max(
      0, Math.min(100, Math.round((1 - w.used / w.limit) * 100))
    );
    return `${label}剩余 ${leftPct}%（已用 ${w.used}/${w.limit}）`;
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
}

async function request(
  ctx: Ctx,
  url: string,
  init: NativeFetchInit = {},
  diagLabel?: string
): Promise<{ status: number; text: string }> {
  const path = diagLabel ?? safePath(url);
  try {
    const res = await ctx.fetchFn(url, {
      ...init,
      headers: {
        ...(ctx.userAgent ? { 'User-Agent': ctx.userAgent } : {}),
        ...(ctx.cookieHeader ? { Cookie: ctx.cookieHeader } : {}),
        ...(init.headers ?? {}),
      },
    });
    ctx.endpointsTried.push(`${path}:${res.status}`);
    const text = res.status >= 200 && res.status < 300
      ? (await res.text()).slice(0, 2_000_000)
      : '';
    return { status: res.status, text };
  } catch {
    ctx.endpointsTried.push(`${path}:err`);
    return { status: 0, text: '' };
  }
}

function safePath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return String(url).split('?')[0].slice(0, 80);
  }
}

const isUnauth = (status: number) => status === 401 || status === 403;

async function fetchMuseQuota(ctx: Ctx): Promise<NativeQuotaResult> {
  const origin = NATIVE_QUOTA_ORIGIN.muse;
  const home = await request(ctx, `${origin}/`, {
    headers: { Accept: 'text/html' },
  });
  if (isUnauth(home.status)) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  if (!home.text) {
    return done(ctx, null, { detail: '原生接口未取到首页' });
  }
  const chunks = extractNextStaticChunks(home.text, origin, 12);
  const texts: string[] = [];
  for (let i = 0; i < chunks.length; i += 6) {
    const batch = await Promise.all(
      chunks.slice(i, i + 6).map((u) => request(ctx, u, {}, '/_next/static/*.js'))
    );
    for (const r of batch) if (r.text) texts.push(r.text);
    if (extractFetchSubscriptionActionId(texts)) break;
  }
  const actionId = extractFetchSubscriptionActionId(texts);
  if (!actionId) {
    return done(ctx, null, {
      actionFound: false,
      detail: '原生接口未找到订阅 action',
    });
  }
  const res = await request(
    ctx,
    `${origin}/`,
    {
      method: 'POST',
      headers: {
        'next-action': actionId,
        accept: 'text/x-component',
        'Content-Type': 'text/plain;charset=UTF-8',
      },
      body: '[{"includeAgreement":true}]',
    },
    'next-action'
  );
  if (isUnauth(res.status)) {
    return done(ctx, null, {
      actionFound: true,
      unauthenticated: true,
      detail: '原生接口未登录',
    });
  }
  const label = res.text ? parseMuseSubscriptionRsc(res.text) : null;
  return done(ctx, label, {
    actionFound: true,
    detail: label ? '原生接口（Cookie 直连）' : '原生接口无额度信号',
  });
}

async function fetchHarkQuota(ctx: Ctx): Promise<NativeQuotaResult> {
  const origin = NATIVE_QUOTA_ORIGIN.hark;
  const session = await request(ctx, `${origin}/api/auth/get-session`, {
    headers: { Accept: 'application/json' },
  });
  // better-auth style: 200 + `null`/empty body means signed out.
  const signedOut =
    isUnauth(session.status) ||
    (session.status === 200 &&
      (!session.text.trim() || session.text.trim() === 'null'));
  if (signedOut) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  const billing = await request(ctx, `${origin}/api/billing/summary`, {
    headers: { Accept: 'application/json' },
  });
  if (isUnauth(billing.status)) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  const label = billing.text ? parseHarkBillingSummary(billing.text) : null;
  return done(ctx, label, {
    detail: label ? '原生接口（Cookie 直连）' : '原生接口无额度信号',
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
  if (isUnauth(session.status)) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
  let accessToken = '';
  try {
    const parsed = JSON.parse(session.text) as Record<string, unknown>;
    if (typeof parsed.accessToken === 'string') {
      accessToken = parsed.accessToken;
    }
  } catch { /* cookie-only candidates below */ }
  if (session.status === 200 && !accessToken && !session.text.includes('user')) {
    return done(ctx, null, { unauthenticated: true, detail: '原生接口未登录' });
  }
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
    if (isUnauth(res.status)) continue;
    const label = res.text ? parseQuotaPayload(res.text) : null;
    if (label) return done(ctx, label, { detail: '原生接口（Cookie 直连）' });
  }
  return done(ctx, null, { detail: '原生接口无额度信号' });
}

function done(
  ctx: Ctx,
  label: string | null,
  extra: Partial<NativeQuotaResult> = {}
): NativeQuotaResult {
  return {
    label,
    endpointsTried: ctx.endpointsTried.slice(0, 20),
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
}): Promise<NativeQuotaResult> {
  const ctx: Ctx = {
    fetchFn: opts.fetchFn,
    cookieHeader: opts.cookieHeader,
    cookieCount: opts.cookieCount,
    userAgent: opts.userAgent,
    endpointsTried: [],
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
