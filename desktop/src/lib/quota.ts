/**
 * Quota / reset label from legitimate logged-in signals only.
 *
 * Muse (muse.ai) does NOT show quota on the chat page: it lives in
 * Settings -> General -> Usage (weekly limit % used + reset date, plus
 * Additional tokens), served by the settings dialog's
 * `fetchSubscriptionAction` React Flight response (percentUsed /
 * resetsAt / tier / topupLabel). The probe below therefore, inside the
 * account's own logged-in page:
 *   1. scans visible text (incl. adjacent-line joins + progress bars),
 *   2. scans local/session storage JSON for usage fields,
 *   3. refetches same-origin performance-resource URLs that look like
 *      usage/subscription endpoints, plus common REST candidates,
 *   4. on muse.ai, discovers the fetchSubscriptionAction id from the
 *      page's own JS chunks and calls it same-origin with the session.
 * A label is produced ONLY from explicit numbers/times in those
 * responses — never fabricated. 额度未知 is the last resort.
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

/**
 * Parse structured usage payloads (JSON or React Flight text) for
 * percentUsed / usedPercent / remainingPercent / resetsAt / topupLabel.
 */
export function parseQuotaPayload(text: string): string | null {
  if (!text) return null;
  const num = (re: RegExp): number | null => {
    const m = text.match(re);
    if (!m) return null;
    const v = Number(m[1]);
    return Number.isFinite(v) ? v : null;
  };
  let used = num(/"(?:percentUsed|usedPercent|usagePercent|percent_used|used_percent)"\s*[:=]\s*"?([\d.]+)/i);
  const remaining = num(/"(?:percentRemaining|remainingPercent|percent_remaining|remaining_percent)"\s*[:=]\s*"?([\d.]+)/i);
  if (used == null && remaining != null) used = 100 - remaining;
  // fraction form 0..1 under a *ratio/fraction key
  if (used == null) {
    const frac = num(/"(?:usedRatio|usageRatio|usedFraction)"\s*[:=]\s*"?([\d.]+)/i);
    if (frac != null && frac >= 0 && frac <= 1) used = frac * 100;
  }
  const resetRaw =
    text.match(/"(?:resetsAt|resetAt|resets_at|reset_at|resetsAtMs|resetTime|nextResetAt)"\s*[:=]\s*"?([^",}\]]+)/i)?.[1] ?? null;
  const topup = text.match(/"topupLabel"\s*[:=]\s*"([^"]{2,60})"/i)?.[1] ?? null;
  if (used == null || used < 0 || used > 100) {
    // topup-only signal still counts as a real quota reading
    return topup ? `附加额度 ${topup}`.slice(0, 64) : null;
  }
  const left = Math.max(0, Math.min(100, Math.round(100 - used)));
  let label = `剩余 ${left}%（已用 ${Math.round(used)}%）`;
  const reset = resetRaw ? fmtReset(resetRaw.trim()) : null;
  if (reset) label += ` · ${reset}`;
  if (topup) label += ` · 附加 ${topup}`;
  return label.slice(0, 72);
}

export interface QuotaProbeResult {
  lines: string[];
  payloads: string[];
}

export function parseQuotaProbe(r: QuotaProbeResult | null | undefined): string | null {
  if (!r) return null;
  for (const p of r.payloads ?? []) {
    const label = parseQuotaPayload(p);
    if (label) return label;
  }
  return parseQuotaLabel(r.lines ?? []);
}

/**
 * In-page async probe. Runs in the account's logged-in page; same-origin
 * fetches carry the session. Bounded: few requests, short timeouts.
 */
export const QUOTA_PROBE_SCRIPT = `(async () => {
  const out = { lines: [], payloads: [] };
  const seen = new Set();
  const pushLine = (t) => {
    t = String(t || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 4 || t.length > 90 || seen.has(t)) return;
    if (!/\\d/.test(t)) return;
    if (!/(剩余|额度|用量|配额|限额|可用|已用|quota|usage|remaining|limit|resets?|重置|恢复|weekly|additional tokens|tokens? left)/i.test(t)) return;
    seen.add(t); if (out.lines.length < 80) out.lines.push(t);
  };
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
  const scanJson = (s) => {
    if (!s || s.length > 200000) return;
    if (/(percentUsed|usedPercent|remainingPercent|resetsAt|topupLabel|quota|usage)/i.test(s)) {
      out.payloads.push(s.slice(0, 20000));
    }
  };
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length && i < 200; i++) {
        const k = store.key(i);
        if (k && /(usage|quota|subscription|billing|entitlement|plan)/i.test(k)) scanJson(store.getItem(k));
      }
    }
  } catch (e) {}
  const fetchText = async (url, init) => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(url, Object.assign({ credentials: 'include', signal: ctl.signal }, init || {}));
      clearTimeout(t);
      if (!r.ok) return '';
      const ct = r.headers.get('content-type') || '';
      if (!/(json|text|flight|x-component)/i.test(ct)) return '';
      return (await r.text()).slice(0, 60000);
    } catch (e) { return ''; }
  };
  try {
    const urls = new Set();
    performance.getEntriesByType('resource').forEach((e) => {
      try {
        const u = new URL(e.name);
        if (u.origin === location.origin &&
            /(usage|subscription|quota|billing|entitlement)/i.test(u.pathname)) urls.add(u.pathname + u.search);
      } catch (err) {}
    });
    ['/api/usage', '/api/account/usage', '/api/subscription', '/api/me/usage',
     '/api/user/usage', '/api/billing/usage', '/api/quota', '/api/entitlements']
      .forEach((p) => urls.add(p));
    for (const u of Array.from(urls).slice(0, 10)) {
      scanJson(await fetchText(u));
      if (out.payloads.length >= 4) break;
    }
  } catch (e) {}
  // muse.ai: quota lives behind fetchSubscriptionAction (Settings>Usage).
  try {
    if (/(^|\\.)muse\\.ai$/i.test(location.hostname) && out.payloads.length === 0) {
      const chunkUrls = new Set();
      performance.getEntriesByType('resource').forEach((e) => {
        if (/static\\/(immutable\\/)?chunks\\//.test(e.name)) chunkUrls.add(e.name);
      });
      document.querySelectorAll('script[src]').forEach((s) => {
        if (/static\\/(immutable\\/)?chunks\\//.test(s.src)) chunkUrls.add(s.src);
      });
      // Cache the discovered action id on the page: rescanning up to
      // 48 JS chunks (fetch + regex over ~400KB each) on every probe
      // was the probe's dominant CPU/network cost.
      let actionId = window.__aiproQuotaActionId || '';
      const chunks = actionId ? [] : Array.from(chunkUrls).slice(0, 24);
      for (let i = 0; i < chunks.length && !actionId; i += 8) {
        const texts = await Promise.all(chunks.slice(i, i + 8).map(async (u) => {
          try { const r = await fetch(u); return r.ok ? (await r.text()).slice(0, 262144) : ''; }
          catch (e) { return ''; }
        }));
        for (const txt of texts) {
          if (!txt.includes('fetchSubscriptionAction')) continue;
          const m = txt.match(/fetchSubscriptionAction[^a-zA-Z0-9]{0,120}?([a-f0-9]{40,64})/) ||
                    txt.match(/([a-f0-9]{40,64})[^a-zA-Z0-9]{0,120}?fetchSubscriptionAction/);
          if (m) { actionId = m[1]; break; }
        }
      }
      if (actionId) {
        window.__aiproQuotaActionId = actionId;
        const body = await fetchText(location.pathname, {
          method: 'POST',
          headers: { 'Next-Action': actionId, 'Content-Type': 'text/plain;charset=UTF-8' },
          body: '[]',
        });
        scanJson(body);
      }
    }
  } catch (e) {}
  return out;
})()`;

/** Back-compat name (older callers): now the full probe. */
export const QUOTA_COLLECT_SCRIPT = QUOTA_PROBE_SCRIPT;
