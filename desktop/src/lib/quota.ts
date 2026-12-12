/**
 * Quota / reset label from legitimate logged-in signals only.
 *
 * Muse (muse.ai) does NOT show quota on the chat page: it lives in
 * Settings -> General -> Usage (weekly limit % used + reset date, plus
 * Additional tokens), served by the settings dialog's
 * `fetchSubscriptionAction` React Flight response (percentUsed /
 * resetsAt / tier / topupLabel). ChatGPT exposes limits via
 * /backend-api/* (me / subscriptions / conversation init
 * limits_progress), Claude via /api/organizations/{id}/usage
 * (five_hour/seven_day utilization + resets_at), Grok via /rest/*
 * rate-limit/user payloads. The probe below therefore, inside the
 * account's own logged-in page:
 *   1. scans visible text (incl. adjacent-line joins + progress bars),
 *   2. scans local/session storage JSON for usage fields,
 *   3. refetches same-origin performance-resource URLs that look like
 *      usage/subscription endpoints, plus platform-specific candidates,
 *   4. on muse.ai, discovers the fetchSubscriptionAction id (and
 *      sibling usage/subscription action ids) from the page's own JS
 *      chunks and calls them same-origin with the session,
 *   5. waits and rescans once when nothing was found (late SPA data).
 * A label is produced ONLY from explicit numbers/times in those
 * responses — never fabricated. When unknown, diagnostics record why
 * (未登录 / 探针无信号 / 页面未就绪 / 探针出错） so the UI can say
 * 额度未知·<reason> instead of a bare 额度未知.
 */

const KEYWORD =
  /(剩余|额度|用量|配额|限额|可用次数|已用|quota|usage|remaining|limit|resets?|重置|恢复|刷新|weekly|additional tokens)/i;
const HAS_NUMBER = /\d/;
const NOISE =
  /(升级|开通|购买|会员价格|套餐价格|pricing|upgrade to|subscribe now)/i;

function compact(line: string): string {
  return line.replace(/\s+/g, ' ').trim().slice(0, 64);
}

export function parseQuotaLabel(lines: string[]): string | null {
  const candidates = lines
    .map(compact)
    .filter((l) => l.length >= 4 && l.length <= 64)
    .filter((l) => KEYWORD.test(l) && HAS_NUMBER.test(l))
    .filter((l) => !NOISE.test(l));
  if (candidates.length === 0) return null;
  const score = (l: string) =>
    (/(剩余|可用次数|remaining|tokens? left)/i.test(l) ? 4 : 0) +
    (/(用量|配额|额度|usage|quota|weekly|% used|已用)/i.test(l) ? 3 : 0) +
    (/(重置|恢复|刷新|resets?)/i.test(l) ? 2 : 0) +
    (/%|次|条|tokens?|credits?/i.test(l) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a) || a.length - b.length);
  const best = candidates[0];
  if (!/(重置|恢复|刷新|resets?)/i.test(best)) {
    const reset = candidates.find(
      (l) => l !== best && /(重置|恢复|刷新|resets?)/i.test(l)
    );
    if (reset) return `${best} · ${reset}`.slice(0, 64);
  }
  return best;
}

function fmtReset(raw: string | number): string | null {
  const n = typeof raw === 'number' ? raw : Number(raw);
  let d: Date | null = null;
  if (Number.isFinite(n) && n > 1e11) d = new Date(n); // ms epoch
  else if (Number.isFinite(n) && n > 1e9) d = new Date(n * 1000); // s epoch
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

function fmtResetAfter(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} 分钟后重置`;
  if (seconds < 48 * 3600) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return m > 0 ? `${h} 小时 ${m} 分钟后重置` : `${h} 小时后重置`;
  }
  return `${Math.round(seconds / 86400)} 天后重置`;
}

const RESET_RAW_RE =
  /"(?:resetsAt|resetAt|resets_at|reset_at|resetsAtMs|resetTime|nextResetAt|reset_time|dailyResetsAt|poolResetsAt)"\s*[:=]\s*"?([^",}\]]+)/i;

/**
 * Parse structured usage payloads (JSON or React Flight text):
 * percentUsed / remainingPercent / resetsAt / topupLabel (Muse),
 * utilization windows (Claude), limits_progress remaining +
 * reset_after (ChatGPT), remainingQueries/credits (Grok et al.),
 * and explicit used/limit pairs. Numbers only — never inferred
 * from plan names or prices.
 */
export function parseQuotaPayload(text: string): string | null {
  if (!text) return null;
  const num = (re: RegExp): number | null => {
    const m = text.match(re);
    if (!m) return null;
    const v = Number(m[1]);
    return Number.isFinite(v) ? v : null;
  };
  const resetRaw = text.match(RESET_RAW_RE)?.[1] ?? null;
  const resetSuffix = (): string => {
    const r = resetRaw ? fmtReset(resetRaw.trim()) : null;
    if (r) return ` · ${r}`;
    const after = num(/"(?:reset_after|resetAfter|resets_in|reset_in_seconds)"\s*[:=]\s*"?([\d.]+)/i);
    const d = after != null ? fmtResetAfter(after) : null;
    return d ? ` · ${d}` : '';
  };

  let used = num(/"(?:percentUsed|usedPercent|usagePercent|percent_used|used_percent)"\s*[:=]\s*"?([\d.]+)/i);
  const remainingPct = num(/"(?:percentRemaining|remainingPercent|percent_remaining|remaining_percent)"\s*[:=]\s*"?([\d.]+)/i);
  if (used == null && remainingPct != null) used = 100 - remainingPct;
  // fraction form 0..1 under a *ratio/fraction key
  if (used == null) {
    const frac = num(/"(?:usedRatio|usageRatio|usedFraction)"\s*[:=]\s*"?([\d.]+)/i);
    if (frac != null && frac >= 0 && frac <= 1) used = frac * 100;
  }
  let topup = text.match(/"topupLabel"\s*[:=]\s*"([^"]{2,60})"/i)?.[1] ?? null;
  if (!topup) {
    // Numeric topupBalance/topupTotal (叠号 subscription shape).
    const bal = num(/"(?:topupBalance|topup_balance)"\s*[:=]\s*"?([\d.]+)/i);
    const tot = num(/"(?:topupTotal|topup_total)"\s*[:=]\s*"?([\d.]+)/i);
    if (bal != null && tot != null && tot > 0) topup = `剩余 ${bal}/${tot}`;
  }
  if (used != null && used >= 0 && used <= 100) {
    const left = Math.max(0, Math.min(100, Math.round(100 - used)));
    let label = `剩余 ${left}%（已用 ${Math.round(used)}%）${resetSuffix()}`;
    if (topup) label += ` · 附加 ${topup}`;
    return label.slice(0, 72);
  }

  // Claude /api/organizations/{id}/usage: five_hour/seven_day windows
  // { utilization: 0-100 (occasionally 0-1), resets_at }. The tightest
  // (max utilization) window is the one that will block the user.
  const utilPairs = [
    ...text.matchAll(
      /"utilization"\s*[:=]\s*"?([\d.]+)"?(?:[^}]{0,160}?"resets_at"\s*[:=]\s*"?([^",}]+))?/gi
    ),
  ];
  if (utilPairs.length > 0) {
    let best: { usedPct: number; reset: string | null } | null = null;
    for (const m of utilPairs) {
      let v = Number(m[1]);
      if (!Number.isFinite(v) || v < 0) continue;
      if (v <= 1) v *= 100; // fraction form
      if (v > 100) continue;
      if (!best || v > best.usedPct) best = { usedPct: v, reset: m[2] ?? null };
    }
    if (best) {
      const left = Math.max(0, Math.min(100, Math.round(100 - best.usedPct)));
      const r = best.reset ? fmtReset(best.reset.trim()) : null;
      return `剩余 ${left}%（已用 ${Math.round(best.usedPct)}%）${r ? ` · ${r}` : resetSuffix()}`.slice(0, 72);
    }
  }

  // ChatGPT limits_progress: [{feature_name, remaining, reset_after}]
  const limitsBlock = text.match(/"limits_progress"\s*[:=]\s*\[([^\]]{0,4000})\]/i)?.[1];
  if (limitsBlock) {
    const entries = [
      ...limitsBlock.matchAll(
        /"remaining"\s*[:=]\s*"?(\d+)"?(?:[^}]{0,160}?"reset_after"\s*[:=]\s*"?([\d.]+))?/gi
      ),
    ];
    if (entries.length > 0) {
      let tightest: { remaining: number; resetAfter: number | null } | null = null;
      for (const m of entries) {
        const remaining = Number(m[1]);
        if (!Number.isFinite(remaining)) continue;
        if (!tightest || remaining < tightest.remaining) {
          tightest = { remaining, resetAfter: m[2] ? Number(m[2]) : null };
        }
      }
      if (tightest) {
        const d = tightest.resetAfter != null ? fmtResetAfter(tightest.resetAfter) : null;
        return `剩余 ${tightest.remaining} 条${d ? ` · ${d}` : resetSuffix()}`.slice(0, 72);
      }
    }
  }

  // Grok-style counters: remainingQueries / remainingCredits / …
  const counter = text.match(
    /"(remainingQueries|queriesRemaining|remaining_queries|remainingCredits|creditsRemaining|remaining_credits|remainingTokens|tokensRemaining|remaining_tokens|remainingMessages|messagesRemaining)"\s*[:=]\s*"?(\d[\d,]*)/i
  );
  if (counter) {
    const n = Number(counter[2].replace(/,/g, ''));
    const unit = /credit/i.test(counter[1]) ? 'credits' : /token/i.test(counter[1]) ? 'tokens' : '条';
    if (Number.isFinite(n)) return `剩余 ${n} ${unit}${resetSuffix()}`.slice(0, 72);
  }

  // Explicit used/limit pair in the same object (either order).
  const pair =
    text.match(
      /"(?:used|usage|consumed|usedCount|used_count)"\s*[:=]\s*"?([\d.]+)"?[^}]{0,100}?"(?:limit|total|quota|cap|allowance)"\s*[:=]\s*"?([\d.]+)/i
    ) ??
    (() => {
      const m = text.match(
        /"(?:limit|total|quota|cap|allowance)"\s*[:=]\s*"?([\d.]+)"?[^}]{0,100}?"(?:used|usage|consumed|usedCount|used_count)"\s*[:=]\s*"?([\d.]+)/i
      );
      return m ? ([m[0], m[2], m[1]] as unknown as RegExpMatchArray) : null;
    })();
  if (pair) {
    const usedN = Number(pair[1]);
    const limitN = Number(pair[2]);
    if (Number.isFinite(usedN) && Number.isFinite(limitN) && limitN > 0 && usedN >= 0 && usedN <= limitN * 1.5) {
      const leftPct = Math.max(0, Math.min(100, Math.round((1 - usedN / limitN) * 100)));
      return `剩余 ${leftPct}%（已用 ${usedN}/${limitN}）${resetSuffix()}`.slice(0, 72);
    }
  }

  // No-percent verdicts (叠号 map_muse_subscription_value): a usage
  // object can carry only state/quotaStatus/row label.
  const rowValue = text.match(/"usageRowValueLabel"\s*[:=]\s*"([^"]{1,60})"/i)?.[1]?.trim();
  if (/"state"\s*[:=]\s*"UNLIMITED"/i.test(text)) {
    return `${rowValue || '无限额度'}${topup ? ` · 附加 ${topup}` : ''}`.slice(0, 72);
  }
  if (rowValue) return `${rowValue}${resetSuffix()}${topup ? ` · 附加 ${topup}` : ''}`.slice(0, 72);
  if (/"(?:quotaStatus|quota_status)"\s*[:=]\s*"DEPLETED"/i.test(text)) return '已用尽';
  if (/"(?:quotaStatus|quota_status)"\s*[:=]\s*"LOW"/i.test(text)) return '额度偏低';
  // topup-only signal still counts as a real quota reading
  return topup ? `附加额度 ${topup}`.slice(0, 64) : null;
}

// ------------------------------------------------------------ diagnostics

export type QuotaReason =
  | 'ok'
  | 'not_logged_in'
  | 'no_signal'
  | 'probe_error'
  | 'page_not_ready';

export interface QuotaDiagnostics {
  /** Probe finish time (epoch ms). */
  at: number;
  reason: QuotaReason;
  /** Structured payloads the probe collected (0 = nothing to parse). */
  payloadCount: number;
  /** Visible-text candidate lines collected. */
  lineCount: number;
  /** Same-origin paths tried, as `path:status` (never query strings). */
  endpointsTried: string[];
  /** muse.ai: a subscription/usage server action id was found. */
  actionFound?: boolean;
  /** Where the reading came from: native protocol HTTP (preferred,
   *  lib/nativeQuota.ts) or the in-page probe fallback. */
  source?: 'native' | 'page';
  /** Short human detail (error message etc.), never payload content. */
  detail?: string;
}

export function quotaReasonLabel(reason: QuotaReason | undefined): string {
  switch (reason) {
    case 'ok': return '已获取';
    case 'not_logged_in': return '未登录';
    case 'probe_error': return '探针出错';
    case 'page_not_ready': return '页面未就绪';
    default: return '探针无信号';
  }
}

/** Subtitle text for an unknown quota, e.g. 额度未知·探针无信号. */
export function quotaUnknownText(reason: QuotaReason | undefined): string {
  return `额度未知·${quotaReasonLabel(reason)}`;
}

/** Remaining percent from a quota label, or null when not a % reading.
 *  Handles 剩余 18%（已用 82%）, 已用 82%, 剩余 3/20, 已用尽. */
export function quotaRemainingPercent(label: string | undefined | null): number | null {
  if (!label) return null;
  if (/已用尽|额度已用完|depleted/i.test(label)) return 0;
  const left = label.match(/剩余\s*(\d+(?:\.\d+)?)\s*%/);
  if (left) return Math.max(0, Math.min(100, Number(left[1])));
  const frac = label.match(/剩余\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (frac && Number(frac[2]) > 0) {
    return Math.max(0, Math.min(100, (Number(frac[1]) / Number(frac[2])) * 100));
  }
  const used = label.match(/已用\s*(\d+(?:\.\d+)?)\s*%/);
  if (used) return Math.max(0, Math.min(100, 100 - Number(used[1])));
  return null;
}

export type QuotaAlertLevel = 'exhausted' | 'low' | null;

/** Low-quota alert threshold: exhausted, or <=20% remaining. */
export function quotaAlertLevel(label: string | undefined | null): QuotaAlertLevel {
  const pct = quotaRemainingPercent(label);
  if (pct === null) return null;
  if (pct <= 0) return 'exhausted';
  return pct <= 20 ? 'low' : null;
}

export interface QuotaProbeResult {
  lines: string[];
  payloads: string[];
  diag?: {
    host?: string;
    endpoints?: string[];
    actionFound?: boolean;
    actionCandidates?: number;
    retried?: boolean;
  };
}

export function parseQuotaProbe(r: QuotaProbeResult | null | undefined): string | null {
  if (!r) return null;
  for (const p of r.payloads ?? []) {
    const label = parseQuotaPayload(p);
    if (label) return label;
  }
  return parseQuotaLabel(r.lines ?? []);
}

/** Turn a probe outcome into stored diagnostics (pure; unit-tested). */
export function diagnoseQuotaProbe(
  probe: QuotaProbeResult | null | undefined,
  label: string | null,
  ctx: { at: number; loggedIn?: boolean | null; error?: string }
): QuotaDiagnostics {
  const endpointsTried = (probe?.diag?.endpoints ?? []).slice(0, 20);
  const base = {
    at: ctx.at,
    payloadCount: probe?.payloads?.length ?? 0,
    lineCount: probe?.lines?.length ?? 0,
    endpointsTried,
    actionFound: probe?.diag?.actionFound,
  };
  if (label) return { ...base, reason: 'ok' };
  if (ctx.error) {
    return { ...base, reason: 'probe_error', detail: ctx.error.slice(0, 120) };
  }
  if (ctx.loggedIn === false) return { ...base, reason: 'not_logged_in' };
  if (!probe) return { ...base, reason: 'page_not_ready' };
  return {
    ...base,
    reason: 'no_signal',
    detail: probe.diag?.retried ? '重试后仍无额度信号' : undefined,
  };
}

// ------------------------------------------------------------ probe script

/**
 * Platform-specific same-origin candidates (paths only). Generic
 * candidates are appended for every host. ChatGPT: backend-api
 * me/subscription/usage; Grok: /rest/*; Claude: organizations (the
 * per-org usage URL is derived in-page from its response).
 */
export const QUOTA_PLATFORM_ENDPOINTS: Record<string, string[]> = {
  'chatgpt.com': [
    '/backend-api/me',
    '/backend-api/accounts/check/v4-2023-04-27',
    '/backend-api/subscriptions',
    '/backend-api/usage',
    '/backend-api/accounts/usage',
  ],
  'grok.com': [
    '/rest/user',
    '/rest/subscriptions',
    '/rest/rate-limits',
    '/rest/usage',
    '/api/user/usage',
  ],
  'claude.ai': ['/api/organizations', '/api/account'],
  'muse.ai': [],
  // app.hark.com pages: billing summary carries daily/pool quota.
  'hark.com': ['/api/billing/summary', '/api/auth/get-session'],
};

export const QUOTA_GENERIC_ENDPOINTS: string[] = [
  '/api/usage', '/api/account/usage', '/api/subscription', '/api/me/usage',
  '/api/user/usage', '/api/billing/usage', '/api/quota', '/api/entitlements',
];

/**
 * In-page async probe. Runs in the account's logged-in page; same-origin
 * fetches carry the session. Bounded: capped requests, short timeouts,
 * one wait-and-rescan retry. Diagnostics carry paths+statuses only —
 * never query strings, headers, or payload content.
 */
export const QUOTA_PROBE_SCRIPT = `(async () => {
  const PLATFORM_ENDPOINTS = ${JSON.stringify(QUOTA_PLATFORM_ENDPOINTS)};
  const GENERIC_ENDPOINTS = ${JSON.stringify(QUOTA_GENERIC_ENDPOINTS)};
  const out = { lines: [], payloads: [], diag: {
    host: location.hostname, endpoints: [], actionFound: false,
    actionCandidates: 0, retried: false } };
  const seen = new Set();
  const payloadSeen = new Set();
  const pushLine = (t) => {
    t = String(t || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 4 || t.length > 90 || seen.has(t)) return;
    if (!/\\d/.test(t)) return;
    if (!/(剩余|额度|用量|配额|限额|可用|已用|quota|usage|remaining|limit|resets?|重置|恢复|weekly|additional tokens|tokens? left|utilization)/i.test(t)) return;
    seen.add(t); if (out.lines.length < 80) out.lines.push(t);
  };
  const collectLines = () => {
    try {
      const raw = (document.body ? document.body.innerText : '').split(/\\n+/)
        .map((x) => x.replace(/\\s+/g, ' ').trim()).filter(Boolean);
      raw.forEach(pushLine);
      for (let i = 0; i + 1 < raw.length; i++) pushLine(raw[i] + ' ' + raw[i + 1]);
      document.querySelectorAll('[role=progressbar],[aria-valuenow]').forEach((el) => {
        const now = el.getAttribute('aria-valuenow');
        const lab = el.getAttribute('aria-label') || '';
        if (now != null) pushLine((lab || 'usage') + ' ' + now + '%');
      });
    } catch (e) {}
  };
  collectLines();
  const PAYLOAD_KEY = /(percentUsed|usedPercent|remainingPercent|resetsAt|topupLabel|quota|usage|utilization|limits_progress|message_cap|remainingQueries|remainingCredits|remaining_credits|rate_?limit|plan_type|entitlement)/i;
  const scanJson = (s) => {
    if (!s || s.length > 400000 || out.payloads.length >= 6) return false;
    if (!PAYLOAD_KEY.test(s)) return false;
    const key = s.slice(0, 200);
    if (payloadSeen.has(key)) return false;
    payloadSeen.add(key);
    out.payloads.push(s.slice(0, 40000));
    return true;
  };
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length && i < 200; i++) {
        const k = store.key(i);
        if (k && /(usage|quota|subscription|billing|entitlement|plan|limit)/i.test(k)) scanJson(store.getItem(k));
      }
    }
  } catch (e) {}
  const pathOnly = (url) => {
    try { return new URL(url, location.origin).pathname; }
    catch (e) { return String(url).split('?')[0].slice(0, 80); }
  };
  const fetchText = async (url, init, diagLabel) => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(url, Object.assign({ credentials: 'include', signal: ctl.signal }, init || {}));
      clearTimeout(t);
      out.diag.endpoints.push((diagLabel || pathOnly(url)) + ':' + r.status);
      if (!r.ok) return '';
      const ct = r.headers.get('content-type') || '';
      if (!/(json|text|flight|x-component)/i.test(ct)) return '';
      return (await r.text()).slice(0, 80000);
    } catch (e) {
      out.diag.endpoints.push((diagLabel || pathOnly(url)) + ':err');
      return '';
    }
  };
  const fetchBatch = async (urls) => {
    for (let i = 0; i < urls.length; i += 6) {
      const texts = await Promise.all(urls.slice(i, i + 6).map((u) => fetchText(u)));
      texts.forEach((t) => scanJson(t));
      if (out.payloads.length >= 6) break;
    }
  };
  try {
    const urls = new Set();
    performance.getEntriesByType('resource').forEach((e) => {
      try {
        const u = new URL(e.name);
        if (u.origin === location.origin &&
            /(usage|subscription|quota|billing|entitlement|rate-?limit|limits|organizations|backend-api\\/(me|accounts))/i.test(u.pathname)) {
          urls.add(u.pathname + u.search);
        }
      } catch (err) {}
    });
    const hostKey = Object.keys(PLATFORM_ENDPOINTS).find(
      (h) => location.hostname === h || location.hostname.endsWith('.' + h));
    const platformPaths = hostKey ? PLATFORM_ENDPOINTS[hostKey] : [];
    // Platform candidates first (most likely to carry the signal),
    // then observed resource URLs, then generic REST guesses.
    const ordered = [];
    const add = (u) => { if (!ordered.includes(u)) ordered.push(u); };
    platformPaths.forEach(add);
    Array.from(urls).forEach(add);
    GENERIC_ENDPOINTS.forEach(add);
    await fetchBatch(ordered.slice(0, 14));
    // Claude: derive /api/organizations/{id}/usage from the org list.
    if (/(^|\\.)claude\\.ai$/i.test(location.hostname)) {
      const orgText = await fetchText('/api/organizations');
      const uuid = orgText && orgText.match(
        /"uuid"\\s*:\\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i);
      if (uuid) {
        scanJson(await fetchText('/api/organizations/' + uuid[1] + '/usage'));
        if (out.payloads.length === 0) {
          scanJson(await fetchText('/api/organizations/' + uuid[1] + '/subscription_details'));
        }
      }
    }
    // ChatGPT: conversation init carries limits_progress/message_cap;
    // it is the same call the page itself makes on load.
    if (/(^|\\.)chatgpt\\.com$/i.test(location.hostname) && out.payloads.length === 0) {
      scanJson(await fetchText('/backend-api/conversation/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }));
    }
  } catch (e) {}
  // muse.ai: quota lives behind fetchSubscriptionAction (Settings>Usage).
  const tryMuseActions = async (ids) => {
    for (const id of ids.slice(0, 3)) {
      const body = await fetchText(location.pathname, {
        method: 'POST',
        headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: '[]',
      }, 'next-action');
      if (scanJson(body)) return true;
    }
    return false;
  };
  try {
    if (/(^|\\.)muse\\.ai$/i.test(location.hostname) && out.payloads.length === 0) {
      let ids = Array.isArray(window.__aiproQuotaActionIds)
        ? window.__aiproQuotaActionIds : [];
      if (ids.length === 0 && window.__aiproQuotaActionId) {
        ids = [window.__aiproQuotaActionId];
      }
      if (ids.length === 0) {
        const chunkUrls = new Set();
        performance.getEntriesByType('resource').forEach((e) => {
          if (/static\\/(immutable\\/)?chunks\\//.test(e.name)) chunkUrls.add(e.name);
        });
        document.querySelectorAll('script[src]').forEach((s) => {
          if (/static\\/(immutable\\/)?chunks\\//.test(s.src)) chunkUrls.add(s.src);
        });
        // More chunks than before (48) and more action-name patterns:
        // the subscription action may live in a lazily-named chunk or
        // be referenced as getSubscription/usageAction. Candidates are
        // hex ids in a window around a keyword, best keyword first.
        const KEYWORDS = ['fetchSubscriptionAction', 'getSubscription',
          'subscriptionAction', 'fetchUsageAction', 'getUsage', 'usageAction',
          'fetchSubscription', 'subscription'];
        const ranked = new Map();
        const chunks = Array.from(chunkUrls).slice(0, 48);
        for (let i = 0; i < chunks.length && ranked.size < 6; i += 8) {
          const texts = await Promise.all(chunks.slice(i, i + 8).map(async (u) => {
            try { const r = await fetch(u); return r.ok ? (await r.text()).slice(0, 400000) : ''; }
            catch (e) { return ''; }
          }));
          for (const txt of texts) {
            for (let k = 0; k < KEYWORDS.length; k++) {
              let idx = txt.indexOf(KEYWORDS[k]);
              let guard = 0;
              while (idx !== -1 && guard < 8) {
                guard++;
                const win = txt.slice(Math.max(0, idx - 200), idx + 240);
                const hexes = win.match(/[a-f0-9]{40,64}/g) || [];
                for (const hex of hexes) {
                  if (!ranked.has(hex) || ranked.get(hex) > k) ranked.set(hex, k);
                }
                idx = txt.indexOf(KEYWORDS[k], idx + KEYWORDS[k].length);
              }
            }
          }
        }
        ids = Array.from(ranked.entries())
          .sort((a, b) => a[1] - b[1]).map((e) => e[0]).slice(0, 3);
        if (ids.length > 0) {
          window.__aiproQuotaActionIds = ids;
          window.__aiproQuotaActionId = ids[0];
        }
      }
      out.diag.actionCandidates = ids.length;
      out.diag.actionFound = ids.length > 0;
      if (ids.length > 0) await tryMuseActions(ids);
    }
  } catch (e) {}
  // Wait/retry once: SPA usage data often lands after first paint.
  if (out.payloads.length === 0) {
    try {
      out.diag.retried = true;
      await new Promise((r) => setTimeout(r, 1500));
      collectLines();
      if (/(^|\\.)muse\\.ai$/i.test(location.hostname) &&
          Array.isArray(window.__aiproQuotaActionIds) &&
          window.__aiproQuotaActionIds.length > 0) {
        await tryMuseActions(window.__aiproQuotaActionIds);
      }
    } catch (e) {}
  }
  return out;
})()`;

/** Back-compat name (older callers): now the full probe. */
export const QUOTA_COLLECT_SCRIPT = QUOTA_PROBE_SCRIPT;
