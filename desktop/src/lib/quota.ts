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
 *   4. on muse.ai, calls fetchSubscriptionAction through the
 *      page's own Turbopack runtime (a raw Next-Action POST now
 *      answers 409 without Next router state), falling back to
 *      discovering the action id from the page's JS chunks and
 *      calling it same-origin with the session,
 *   5. waits and rescans once when nothing was found (late SPA data).
 * A label is produced ONLY from explicit numbers/times in those
 * responses — never fabricated. When unknown, diagnostics record why
 * (未登录 / 探针无信号 / 页面未就绪 / 探针出错） so the UI can say
 * 额度未知·<reason> instead of a bare 额度未知.
 */

import { TURBOPACK_QUOTA_SCRIPT } from './turbopackQuota.ts';

/** Known fetchSubscriptionAction id (叠号 protocol default, read
 *  2026-12-13). Tried first; chunk discovery is only the fallback,
 *  and a discovered id is cached only after a verified response. */
export const DEFAULT_MUSE_SUB_ACTION_ID =
  '40e0249eeae158685b6a8d0c3b203f53dd4f2c7d63';

const KEYWORD =
  /(剩余|额度|用量|配额|限额|可用次数|已用|quota|usage|remaining|limit|resets?|重置|恢复|刷新|weekly|additional tokens)/i;
const NOISE =
  /(升级|开通|购买|会员价格|套餐价格|pricing|upgrade to|subscribe now)/i;

function compact(line: string): string {
  // No truncation: a long chat sentence must be rejected whole, not
  // sliced down into a plausible-looking quota candidate.
  return line.replace(/\s+/g, ' ').trim();
}

/** Chat-transcript markers: a visible-text line carrying any of these
 *  is conversation, never a quota readout — even when the message
 *  itself mentions 额度 ("9:37 用户消息：第一 额度还是不行…"). */
const CHAT_LINE =
  /(用户消息|助手消息|系统消息|user message|assistant message)/i;
const SENTENCE_PUNCT = /[。！？；;]/;
/** Leading clock time ("9:37 …") is a message timestamp. The one
 *  legitimate clock-first quota shape is a reset time ("9:00 重置"). */
const TIMESTAMP_PREFIX = /^\d{1,2}:\d{2}(?!\s*(重置|reset\b))/i;

/**
 * Normalise one visible-text line to a strict quota label, or null.
 * The line must consist ENTIRELY of whitelist quota/reset segments
 * (isQuotaLabel): keyword+number is not enough, so chat text that
 * merely mentions 额度/重置 can never pose as a reading. Adjacent-line
 * joins from the probe ("40% used Resets Thu 9:00 AM") are split at
 * the reset clause first.
 */
function normalizeQuotaLine(raw: string): string | null {
  const line = compact(raw);
  if (line.length < 4 || line.length > 56) return null;
  if (!KEYWORD.test(line) && !/%\s*(used|remaining|left)/i.test(line)) {
    return null;
  }
  if (CHAT_LINE.test(line) || SENTENCE_PUNCT.test(line)) return null;
  if (TIMESTAMP_PREFIX.test(line)) return null;
  if (NOISE.test(line)) return null;
  const joined = line
    .replace(
      /\s+(?=(?:额度)?(?:将在|将于)\s*\d+\s*(?:天|小时|分钟)后(?:重置|恢复|刷新)$)/,
      ' · '
    )
    .replace(
      // Not the space inside 额度将在 3 小时后重置 itself.
      /(?<!将在|将于)\s+(?=\d+\s*(?:天|小时|分钟)后(?:重置|恢复|刷新)$)/,
      ' · '
    )
    .replace(
      /\s+(?=resets?\s+(?:in|on|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)/i,
      ' · '
    )
    .replace(
      /\s+(?=\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?\s*(?:重置|恢复|刷新)$)/,
      ' · '
    );
  return isQuotaLabel(joined) ? joined : null;
}

export function parseQuotaLabel(lines: string[]): string | null {
  const candidates = [
    ...new Set(
      lines
        .map(normalizeQuotaLine)
        .filter((l): l is string => l !== null)
    ),
  ];
  if (candidates.length === 0) return null;
  const isResetOnly = (l: string) =>
    /(重置|恢复|刷新|resets?)/i.test(l) && !/%|剩余|已用|用量|次|条|credits?|tokens?/i.test(l);
  const score = (l: string) =>
    (isResetOnly(l) ? 0 : 8) +
    (/(剩余|可用次数|remaining|tokens? left)/i.test(l) ? 4 : 0) +
    (/(用量|配额|额度|usage|quota|weekly|% used|已用)/i.test(l) ? 3 : 0) +
    (/(重置|恢复|刷新|resets?)/i.test(l) ? 2 : 0) +
    (/%|次|条|tokens?|credits?/i.test(l) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a) || a.length - b.length);
  const best = candidates[0];
  if (!/(重置|恢复|刷新|resets?)/i.test(best)) {
    const reset = candidates.find((l) => l !== best && isResetOnly(l));
    if (reset) {
      const combined = `${best} · ${reset}`;
      if (isQuotaLabel(combined)) return combined;
    }
  }
  return isQuotaLabel(best) ? best : null;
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

  const clampPct = (v: number) => Math.max(0, Math.min(100, v));
  let topup = text.match(/"topupLabel"\s*[:=]\s*"([^"]{1,60})"/i)?.[1]?.trim() || null;
  if (!topup) {
    // Numeric topupLabel (bare number) still counts.
    const n = num(/"topupLabel"\s*[:=]\s*"?([\d.]+)/i);
    if (n != null) topup = `剩余 ${Math.max(0, n)}`;
  }
  if (!topup) {
    // Numeric topupBalance/topupTotal (叠号 subscription shape). A
    // balance without a total (or total 0) is still a real reading.
    const bal = num(/"(?:topupBalance|topup_balance)"\s*[:=]\s*"?(-?[\d.]+)/i);
    const tot = num(/"(?:topupTotal|topup_total)"\s*[:=]\s*"?([\d.]+)/i);
    if (bal != null && tot != null && tot > 0) {
      topup = `剩余 ${Math.max(0, bal)}/${tot}`;
    } else if (bal != null) {
      topup = `剩余 ${Math.max(0, bal)}`;
    }
  }
  // topupLabel is free text from the payload: only append it when
  // the resulting segment passes the strict whitelist, so a stray
  // string can neither pose as quota nor poison a real percent
  // reading into rejection downstream.
  const topupSuffix = topup && isQuotaLabel(`附加 ${topup}`)
    ? ` · 附加 ${topup}` : '';
  // Append topup only when the whole label still fits the whitelist
  // length cap — slicing mid-segment would invalidate the reading.
  const withTopup = (base: string) =>
    base.length + topupSuffix.length <= 80 ? base + topupSuffix : base;
  // DEPLETED is a verdict, not a hint: it wins over a stale percent /
  // row label in the same payload (topup still shown alongside).
  if (/"(?:quotaStatus|quota_status|state|status)"\s*[:=]\s*"DEPLETED"/i.test(text)) {
    return withTopup(`已用尽${resetSuffix()}`);
  }
  let used = num(/"(?:percentUsed|usedPercent|usagePercent|percent_used|used_percent)"\s*[:=]\s*"?(-?[\d.]+)/i);
  const remainingPct = num(/"(?:percentRemaining|remainingPercent|percent_remaining|remaining_percent)"\s*[:=]\s*"?(-?[\d.]+)/i);
  if (used == null && remainingPct != null) used = 100 - clampPct(remainingPct);
  // fraction form 0..1 under a *ratio/fraction key
  if (used == null) {
    const frac = num(/"(?:usedRatio|usageRatio|usedFraction)"\s*[:=]\s*"?(-?[\d.]+)/i);
    if (frac != null && frac >= -1 && frac <= 2) used = clampPct(frac * 100);
  }
  if (used != null) {
    // Out-of-range percents (101.2, -0.4) clamp instead of dropping
    // the only signal the payload carried.
    used = clampPct(used);
    const left = Math.round(100 - used);
    const label = `剩余 ${left}%（已用 ${Math.round(used)}%）${resetSuffix()}`;
    return withTopup(label);
  }

  // Claude /api/organizations/{id}/usage: five_hour/seven_day windows
  // { utilization: 0-100 (occasionally 0-1), resets_at }. The tightest
  // (max utilization) window is the one that will block the user.
  const utilPairs = [
    ...text.matchAll(
      /"utilization"\s*[:=]\s*"?(-?[\d.]+)"?(?:[^}]{0,160}?"resets_at"\s*[:=]\s*"?([^",}]+))?/gi
    ),
  ];
  if (utilPairs.length > 0) {
    let best: { usedPct: number; reset: string | null } | null = null;
    for (const m of utilPairs) {
      let v = Number(m[1]);
      if (!Number.isFinite(v)) continue;
      if (v > 0 && v <= 1) v *= 100; // fraction form
      v = Math.max(0, Math.min(100, v));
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
        /"remaining"\s*[:=]\s*"?(-?\d+)"?(?:[^}]{0,160}?"reset_after"\s*[:=]\s*"?([\d.]+))?/gi
      ),
    ];
    if (entries.length > 0) {
      let tightest: { remaining: number; resetAfter: number | null } | null = null;
      for (const m of entries) {
        const remaining = Math.max(0, Number(m[1]));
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
    if (Number.isFinite(usedN) && Number.isFinite(limitN) && limitN > 0) {
      const usedClamped = Math.max(0, usedN);
      const leftPct = Math.max(0, Math.min(100, Math.round((1 - usedClamped / limitN) * 100)));
      return `剩余 ${leftPct}%（已用 ${usedClamped}/${limitN}）${resetSuffix()}`.slice(0, 72);
    }
  }

  // No-percent verdicts (叠号 map_muse_subscription_value): a usage
  // object can carry only state/quotaStatus/row label.
  const rawRowValue = text.match(/"usageRowValueLabel"\s*[:=]\s*"([^"]{1,60})"/i)?.[1]?.trim();
  // Row label is free text too: whitelist or it does not surface.
  const rowValue = rawRowValue && isQuotaLabel(rawRowValue)
    ? rawRowValue : undefined;
  if (/"state"\s*[:=]\s*"UNLIMITED"/i.test(text)) {
    return withTopup(rowValue || '无限额度');
  }
  if (rowValue) return withTopup(`${rowValue}${resetSuffix()}`);
  if (/"(?:quotaStatus|quota_status)"\s*[:=]\s*"LOW"/i.test(text)) return '额度偏低';
  // topup-only signal still counts as a real quota reading
  const topupOnly = topup ? `附加额度 ${topup}`.slice(0, 64) : null;
  return topupOnly && isQuotaLabel(topupOnly) ? topupOnly : null;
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

/** Strict quota-label shape: anchored patterns only, so a chat
 *  preview containing the word 额度 can never pose as quota. Every
 *  `·`-joined segment must be a quota reading, a reset time, or a
 *  topup segment in one of the shapes the parsers/producers emit —
 *  anything else (chat text, timestamps, sentences) is rejected.
 *  Android twin: QuotaProbe.isQuotaLabel — keep the two in sync. */
export function isQuotaLabel(label: string | undefined | null): boolean {
  if (!label) return false;
  const q = label.trim();
  if (!q || q.length > 80) return false;
  if (CHAT_LINE.test(q) || SENTENCE_PUNCT.test(q)) return false;
  if (TIMESTAMP_PREFIX.test(q)) return false;
  const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
  const UNIT = String.raw`(?:次|条|点|积分|credits?|tokens?)`;
  return q.split(/\s*·\s*/).every((seg) => {
    if (!seg || seg.length > 48) return false;
    return (
      // 剩余/已用/用量 N%（已用 N%|a/b）, 剩余 12 次, 剩余 120 credits,
      // bare 剩余 30 (Hark/topup counters), 剩余额度 30.
      new RegExp(
        `^(?:每周|每日|每月|本周|本月|今日|今天)?\\s*(?:限额|配额)?\\s*` +
        `(?:已使用|已用|剩余|已用额度|剩余额度|额度已用|额度剩余|用量|使用量)` +
        `\\s*${NUM}\\s*(?:%(?:（已用\\s*${NUM}\\s*(?:%|\\/\\s*${NUM})）)?|${UNIT})?$`
      ).test(seg)
      || new RegExp(`^剩余\\s*${NUM}\\s*\\/\\s*${NUM}(?:\\s*${UNIT})?$`).test(seg)
      || new RegExp(`^(?:已用|用量)\\s*${NUM}\\s*\\/\\s*${NUM}$`).test(seg)
      || new RegExp(
        `^(?:剩余次数|可用次数|剩余条数)\\s*[:：]?\\s*${NUM}(?:\\s*${UNIT})?$`
      ).test(seg)
      || /^(额度充足|额度不足|额度偏低|已用尽|无限额度|额度无限|额度已用完|unlimited)$/i.test(seg)
      // Reset segments: 12月17日 周三 09:00 重置 / 3 小时后重置 /
      // 额度将在 3 小时后重置 / 明天重置 / 9:00 重置 / 重置时间：12月17日.
      || /^(?:额度)?(?:将在|将于)?\s*约?\s*(?:\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?|\d+\s*(?:天|小时|分钟)后|明天|明日|今日|今天|下周[一二三四五六日天]?|下月|周[一二三四五六日天])\s*(?:重置|恢复|刷新)$/.test(seg)
      || /^\d{1,2}:\d{2}\s*(?:重置|恢复|刷新)$/.test(seg)
      || /^(?:重置|恢复|刷新)(?:时间)?\s*[:：]?\s*(?:\d{1,2}月\d{1,2}日(?:\s*周[一二三四五六日天])?(?:\s*\d{1,2}:\d{2})?|\d{1,2}:\d{2}|\d+\s*(?:天|小时|分钟)后)$/.test(seg)
      // English reset: Resets in 2 hours / Resets Thu 9:00 AM /
      // Resets Dec 17 at 9:00 AM.
      || /^resets?\s+(?:in\s+\d+\s*(?:minutes?|hours?|days?)|(?:on\s+)?(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?)$/i.test(seg)
      // Topup: 附加 剩余 5% / 附加 剩余 30/100 / 附加额度 剩余 12 /
      // 附加 0% used (1B tokens left) / 附加 1B tokens left.
      || new RegExp(
        `^(?:基础|附加|加量包|top-?up)(?:额度)?\\s+(?:剩余\\s*)?[$¥€]?` +
        `${NUM}[kKmMbB]?\\s*(?:%|\\/\\s*${NUM}|${UNIT})?` +
        `(?:\\s*(?:used|left|remaining))?` +
        `(?:\\s*\\(${NUM}[kKmMbB]?\\s*tokens?\\s+left\\))?$`,
        'i'
      ).test(seg)
      // Hark billing windows: 今日剩余 70%（已用 3/10）.
      || new RegExp(
        `^(?:今日|额度池|每日|每周|每月)剩余\\s*${NUM}\\s*%` +
        `(?:（已用\\s*${NUM}\\s*\\/\\s*${NUM}）)?$`
      ).test(seg)
      // English visible text: Weekly limit 40% used / Usage 80% /
      // 40% used / Remaining 12 / 12 credits left.
      || new RegExp(
        `^(?:weekly|daily|monthly)?\\s*(?:limit|usage|quota)\\s*[:：]?\\s*${NUM}\\s*%\\s*(?:used|remaining|left)?$`,
        'i'
      ).test(seg)
      || new RegExp(`^${NUM}\\s*%\\s*(?:used|remaining|left)$`, 'i').test(seg)
      || new RegExp(
        `^(?:remaining|left)\\s*[:：]?\\s*${NUM}(?:\\s*(?:credits?|tokens?|messages?))?$`,
        'i'
      ).test(seg)
      || new RegExp(
        `^${NUM}[kKmMbB]?\\s*(?:credits?|tokens?|messages?)\\s+(?:left|remaining)$`,
        'i'
      ).test(seg)
    );
  });
}

/** Subtitle text for an unknown quota, e.g. 额度未知·探针无信号. */
export function quotaUnknownText(reason: QuotaReason | undefined): string {
  return `额度未知·${quotaReasonLabel(reason)}`;
}

/** Remaining percent from a quota label, or null when not a % reading.
 *  Handles 剩余 18%（已用 82%）, 已用 82%, 剩余 3/20, 已用尽. */
export function quotaRemainingPercent(label: string | undefined | null): number | null {
  // Whitelist first: a chat preview mentioning 剩余 5% is not a reading.
  if (!label || !isQuotaLabel(label)) return null;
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
  /** Fresh (<24h) label cached by the in-page quota hook
   *  (window.__aiproCachedQuota / localStorage __muse_cached_quota__).
   *  Fallback only: fresh probe payloads/lines win over the cache. */
  hookLabel?: string;
  diag?: {
    host?: string;
    endpoints?: string[];
    actionFound?: boolean;
    actionCandidates?: number;
    retried?: boolean;
    /** A probe fetch was redirected to a login page (final URL). */
    loginRedirect?: boolean;
  };
}

/**
 * One copyable diagnostics block (Settings 复制诊断）. Paths+statuses
 * and counts only — never cookie values, tokens, or payload content,
 * so it is safe to paste into a bug report.
 */
export function formatQuotaDiagnostics(input: {
  accountName: string;
  platformLabel: string;
  label?: string | null;
  diag?: QuotaDiagnostics | null;
  reason?: QuotaReason;
  checkedAt?: number;
}): string {
  const diag = input.diag ?? null;
  const at = diag?.at || input.checkedAt || 0;
  // Stored labels are free text (probe/import/sync): a mis-captured
  // chat preview must never reach the copyable diagnostics either.
  const label = isQuotaLabel(input.label) ? input.label!.trim() : null;
  const reason = diag?.reason ?? input.reason;
  const lines = [
    `账号：${input.accountName}（${input.platformLabel}）`,
    `额度：${label || quotaUnknownText(reason === 'ok' ? undefined : reason)}`,
    `上次检测：${at ? new Date(at).toLocaleString('zh-CN') : '尚未检测'}`,
  ];
  if (diag) {
    lines.push(
      `来源：${diag.source === 'native' ? '原生接口' : diag.source === 'page' ? '页面探针' : '未知'}`,
      `payload ${diag.payloadCount} / 文本行 ${diag.lineCount}` +
        (diag.actionFound != null
          ? ` / 订阅 action ${diag.actionFound ? '已找到' : '未找到'}` : ''),
    );
    if (diag.detail) lines.push(`详情：${diag.detail}`);
    if (diag.endpointsTried.length > 0) {
      lines.push(`已试：${diag.endpointsTried.join('  ')}`);
    }
  }
  return lines.join('\n');
}

export function parseQuotaProbe(r: QuotaProbeResult | null | undefined): string | null {
  if (!r) return null;
  // Strict whitelist at the exit: only isQuotaLabel-valid labels may
  // leave the probe. An invalid payload/line result does not shadow
  // later signals — keep looking instead of returning chat text.
  for (const p of r.payloads ?? []) {
    const label = parseQuotaPayload(p);
    if (label && isQuotaLabel(label)) return label.trim();
  }
  const fromLines = parseQuotaLabel(r.lines ?? []);
  if (fromLines && isQuotaLabel(fromLines)) return fromLines;
  // Hook cache last: it may be minutes old, while the payloads above
  // were fetched by this very probe. (It used to enter via the generic
  // storage scan FIRST, shadowing a fresh Hark billing response.)
  return r.hookLabel && isQuotaLabel(r.hookLabel) ? r.hookLabel.trim() : null;
}

/**
 * Validate a quota-hook bridge payload (desktop preload postMessage /
 * Android AiProBridge JSON): {label, reason:'ok', source:'hook'} plus
 * the desktop bridge's cachedAt (when the hook captured the reading).
 * Returns null for anything that is not a strict quota label — page
 * scripts can postMessage too, so this is the trust boundary.
 */
export function parseHookQuotaResult(
  raw: unknown
): { label: string; cachedAt?: number } | null {
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    if (raw.length > 2000) return null;
    try { obj = JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  if (!obj || obj.source !== 'hook' || obj.reason !== 'ok') return null;
  const label = typeof obj.label === 'string' ? obj.label.trim() : '';
  if (!isQuotaLabel(label)) return null;
  const cachedAt = typeof obj.cachedAt === 'number' && obj.cachedAt > 0
    ? obj.cachedAt : undefined;
  return { label, cachedAt };
}

/**
 * After a logged-in verdict, a missing quota label must force a fresh
 * probe whatever the last diagnostic was. Previously only
 * not_logged_in/page_not_ready forced; a pre-login/guest no_signal
 * verdict then suppressed probing for the full 15-minute attempt
 * throttle, so the subtitle stayed 额度未知·探针无信号 after login.
 */
export function shouldForceQuotaAfterLogin(
  hasLabel: boolean,
  reason: QuotaReason | undefined
): boolean {
  if (!hasLabel) return true;
  return reason === 'not_logged_in' || reason === 'page_not_ready';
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
  if (label && isQuotaLabel(label)) return { ...base, reason: 'ok' };
  // Redirected to a login page: that is a login verdict, not no_signal.
  if (probe?.diag?.loginRedirect) {
    return { ...base, reason: 'not_logged_in', detail: '接口跳转到登录页' };
  }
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
  const KNOWN_ACTION_ID = '${DEFAULT_MUSE_SUB_ACTION_ID}';
  const out = { lines: [], payloads: [], diag: {
    host: location.hostname, endpoints: [], actionFound: false,
    actionCandidates: 0, retried: false, loginRedirect: false } };
  const seen = new Set();
  const payloadSeen = new Set();
  const pushLine = (t) => {
    t = String(t || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 4 || t.length > 56 || seen.has(t)) return;
    // Chat transcript lines mention 额度 too ("9:37 用户消息：…额度
    // 还是不行"); drop them here so they cannot fill the candidate
    // cap, and again in parseQuotaLabel (the trust boundary).
    if (/(用户消息|助手消息|系统消息|user message|assistant message)/i.test(t)) return;
    if (/^\\d{1,2}:\\d{2}(?!\\s*(重置|reset\\b))/i.test(t)) return;
    if (/[。！？；;]/.test(t)) return;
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
  // No payload keyword/content-type gate: DEPLETED / row-label /
  // topup-only / state-only payloads carry none of the old keywords
  // and were silently dropped. Any non-HTML body is kept (capped,
  // deduped); the parser alone decides whether it is a reading.
  // Priority payloads (muse action, claude usage, chatgpt init) go
  // first so a generic endpoint can never shadow the real signal.
  const scanJson = (s, priority) => {
    if (!s || typeof s !== 'string') return false;
    const trimmed = s.trim();
    if (!trimmed || /^<!doctype|^<html[\\s>]/i.test(trimmed)) return false;
    if (out.payloads.length >= 12 && !priority) return false;
    const body = s.slice(0, 80000);
    const key = body.slice(0, 200);
    if (payloadSeen.has(key)) return false;
    payloadSeen.add(key);
    if (priority) out.payloads.unshift(body); else out.payloads.push(body);
    if (out.payloads.length > 12) out.payloads.length = 12;
    return true;
  };
  // Quota-hook cache (__muse_cached_quota__): read explicitly, fresh
  // only, and kept OUT of the generic storage scan below so a stale
  // cached reading can never shadow this probe's fresh fetches.
  // parseQuotaProbe uses it strictly as the last fallback.
  try {
    let rec = window.__aiproCachedQuota || null;
    if (!rec || !rec.label) {
      try { rec = JSON.parse(localStorage.getItem('__muse_cached_quota__') || 'null'); } catch (e) {}
    }
    if (rec && typeof rec.label === 'string' && rec.label &&
        Date.now() - (rec.at || 0) < 24 * 3600 * 1000) {
      out.hookLabel = rec.label.slice(0, 80);
    }
  } catch (e) {}
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length && i < 200; i++) {
        const k = store.key(i);
        if (k && k !== '__muse_cached_quota__' && /(usage|quota|subscription|billing|entitlement|plan|limit)/i.test(k)) scanJson(store.getItem(k));
      }
    }
  } catch (e) {}
  const pathOnly = (url) => {
    try { return new URL(url, location.origin).pathname; }
    catch (e) { return String(url).split('?')[0].slice(0, 80); }
  };
  const isLoginFinalUrl = (url) => {
    try {
      const u = new URL(url, location.origin);
      if (/(^|\\.)accounts\\.google\\.com$/i.test(u.hostname)) return true;
      return /\\/(login|signin|sign-in)(\\/|$)/i.test(u.pathname)
        || /\\/auth\\/(login|signin|sign-in)(\\/|$)/i.test(u.pathname);
    } catch (e) { return false; }
  };
  const fetchText = async (url, init, diagLabel) => {
    const ctl = new AbortController();
    // Timeout covers headers AND body: clearing it after fetch()
    // resolves left a hanging r.text() hanging the whole probe.
    const t = setTimeout(() => ctl.abort(), 5000);
    try {
      const opts = Object.assign({}, init || {});
      // Marker: the session UA hook strips it and must not rewrite
      // quota requests (UA/client-hints stay as sent here).
      opts.headers = Object.assign({}, opts.headers || {}, { 'x-aipro-quota': '1' });
      const r = await fetch(url, Object.assign(
        { credentials: 'include', signal: ctl.signal }, opts));
      const label = diagLabel || pathOnly(url);
      // Redirect final URL: a login page answering 200 is 未登录，
      // not an empty quota signal.
      if (r.url && isLoginFinalUrl(r.url) && !isLoginFinalUrl(url)) {
        out.diag.loginRedirect = true;
        out.diag.endpoints.push(label + ':login');
        return '';
      }
      out.diag.endpoints.push(label + ':' + r.status);
      if (!r.ok) return '';
      return (await r.text()).slice(0, 80000);
    } catch (e) {
      out.diag.endpoints.push((diagLabel || pathOnly(url)) + ':err');
      return '';
    } finally {
      clearTimeout(t);
    }
  };
  const fetchBatch = async (urls) => {
    for (let i = 0; i < urls.length; i += 6) {
      const texts = await Promise.all(urls.slice(i, i + 6).map((u) => fetchText(u)));
      texts.forEach((t) => scanJson(t));
      if (out.payloads.length >= 12) break;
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
    // Platform candidates first, then observed resource URLs.
    // Generic REST guesses only on unknown hosts: on a known host
    // (muse.ai above all) they only fill the payload list with
    // noise and used to suppress the real subscription action.
    const ordered = [];
    const add = (u) => { if (!ordered.includes(u)) ordered.push(u); };
    platformPaths.forEach(add);
    Array.from(urls).forEach(add);
    if (!hostKey) GENERIC_ENDPOINTS.forEach(add);
    await fetchBatch(ordered.slice(0, 14));
    // Claude: derive /api/organizations/{id}/usage from the org list.
    if (/(^|\\.)claude\\.ai$/i.test(location.hostname)) {
      const orgText = await fetchText('/api/organizations');
      const uuid = orgText && orgText.match(
        /"uuid"\\s*:\\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i);
      if (uuid) {
        const usage = await fetchText('/api/organizations/' + uuid[1] + '/usage');
        if (!scanJson(usage, true)) {
          scanJson(await fetchText(
            '/api/organizations/' + uuid[1] + '/subscription_details'), true);
        }
      }
    }
    // ChatGPT: conversation init carries limits_progress/message_cap;
    // it is the same call the page itself makes on load. Not gated on
    // an empty payload list any more.
    if (/(^|\\.)chatgpt\\.com$/i.test(location.hostname)) {
      scanJson(await fetchText('/backend-api/conversation/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }), true);
    }
  } catch (e) {}
  // muse.ai: quota lives behind fetchSubscriptionAction (Settings>Usage).
  const MUSE_SIGNAL = /(percentUsed|quotaStatus|usageRowValueLabel|topup|resetsAt|"state"\\s*:\\s*"(UNLIMITED|ACTIVE|DEPLETED)")/;
  // Turbopack in-page action call (409-proof; see turbopackQuota.ts).
  ${TURBOPACK_QUOTA_SCRIPT}
  const tryMuseActions = async (ids) => {
    for (const id of ids.slice(0, 3)) {
      // Same shape as the native protocol call: POST / (not the
      // current chat path), includeAgreement body, RSC Accept.
      const body = await fetchText('/', {
        method: 'POST',
        headers: {
          'Next-Action': id,
          'Content-Type': 'text/plain;charset=UTF-8',
          Accept: 'text/x-component',
        },
        body: '[{"includeAgreement":true}]',
      }, 'next-action');
      if (body) scanJson(body, true);
      if (body && MUSE_SIGNAL.test(body)) return id;
    }
    return null;
  };
  const discoverMuseActionIds = async () => {
    const chunkUrls = new Set();
    performance.getEntriesByType('resource').forEach((e) => {
      if (/static\\/(immutable\\/)?chunks\\//.test(e.name)) chunkUrls.add(e.name);
    });
    document.querySelectorAll('script[src]').forEach((s) => {
      if (/static\\/(immutable\\/)?chunks\\//.test(s.src)) chunkUrls.add(s.src);
    });
    // Validated extraction only: a createServerReference("<hex>")
    // call bound near a subscription keyword (exact name argument
    // best). Bare hex hashes near a keyword are never guessed.
    const KEYWORDS = ['fetchSubscriptionAction', 'getSubscription',
      'subscriptionAction', 'fetchUsageAction', 'getUsage', 'usageAction',
      'fetchSubscription', 'subscription'];
    const ranked = new Map();
    const chunks = Array.from(chunkUrls).slice(0, 48);
    for (let i = 0; i < chunks.length && ranked.size < 6; i += 8) {
      const texts = await Promise.all(chunks.slice(i, i + 8).map(async (u) => {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 5000);
        try {
          const r = await fetch(u, {
            credentials: 'include', signal: ctl.signal,
            headers: { 'x-aipro-quota': '1' },
          });
          return r.ok ? (await r.text()).slice(0, 400000) : '';
        } catch (e) { return ''; } finally { clearTimeout(t); }
      }));
      for (const txt of texts) {
        if (!txt) continue;
        const refs = [];
        // Turbopack binding is (0, x.createServerReference)("id",
        // ..., "fetchSubscriptionAction") — the ")(" form; the
        // plain createServerReference("id" shape is the older one.
        const re = /createServerReference\\)?\\(\\s*["']([a-f0-9]{32,64})["']([^)]{0,200})\\)/gi;
        let m;
        while ((m = re.exec(txt)) !== null) {
          refs.push({ id: m[1], at: m.index, tail: m[2] || '' });
        }
        if (refs.length === 0) continue;
        for (let k = 0; k < KEYWORDS.length; k++) {
          let idx = txt.indexOf(KEYWORDS[k]);
          let guard = 0;
          while (idx !== -1 && guard < 8) {
            guard++;
            for (const ref of refs) {
              const exactName = ref.tail.includes(KEYWORDS[k]);
              const dist = Math.abs(ref.at - idx);
              if (!exactName && dist > 600) continue;
              const score = (exactName ? 0 : 100000) + k * 10000 + dist;
              if (!ranked.has(ref.id) || ranked.get(ref.id) > score) {
                ranked.set(ref.id, score);
              }
            }
            idx = txt.indexOf(KEYWORDS[k], idx + KEYWORDS[k].length);
          }
        }
      }
    }
    return Array.from(ranked.entries())
      .sort((a, b) => a[1] - b[1]).map((e) => e[0]).slice(0, 3);
  };
  try {
    if (/(^|\\.)muse\\.ai$/i.test(location.hostname)) {
      const validId = (id) => typeof id === 'string'
        && /^[a-f0-9]{32,64}$/i.test(id);
      let cached = (Array.isArray(window.__aiproQuotaActionIds)
        ? window.__aiproQuotaActionIds : []).filter(validId);
      if (cached.length === 0 && validId(window.__aiproQuotaActionId)) {
        cached = [window.__aiproQuotaActionId];
      }
      const tried = new Set();
      let verified = null;
      // Turbopack runtime first: the page's own action reference /
      // callServer attaches the Next router state whose absence
      // made raw Next-Action POSTs answer 409 "action not found".
      // The result object arrives serialized as a JSON payload for
      // the existing parsers.
      const tpResult = await __aiproTurbopackQuota(KNOWN_ACTION_ID)
        .catch(() => null);
      if (tpResult && tpResult.diag) {
        out.diag.endpoints.push(tpResult.diag);
      }
      if (tpResult && tpResult.text) {
        out.diag.endpoints.push('turbopack-action:200');
        out.diag.actionFound = true;
        out.diag.actionCandidates = Math.max(out.diag.actionCandidates, 1);
        scanJson(tpResult.text, true);
        if (MUSE_SIGNAL.test(tpResult.text)) {
          verified = validId(tpResult.actionId)
            ? tpResult.actionId : KNOWN_ACTION_ID;
        }
      }
      // Cached/known id first; a failure invalidates the cache and
      // falls through to chunk discovery instead of trusting it
      // forever. Only a signal-bearing response re-caches an id.
      const firstIds = cached.length > 0 ? cached : [KNOWN_ACTION_ID];
      firstIds.forEach((id) => tried.add(id));
      if (!verified) verified = await tryMuseActions(firstIds);
      if (!verified) {
        window.__aiproQuotaActionIds = [];
        window.__aiproQuotaActionId = undefined;
        const fresh = (await discoverMuseActionIds())
          .filter((id) => !tried.has(id));
        out.diag.actionCandidates = fresh.length;
        if (fresh.length > 0) verified = await tryMuseActions(fresh);
        if (!verified && !tried.has(KNOWN_ACTION_ID)) {
          verified = await tryMuseActions([KNOWN_ACTION_ID]);
        }
      }
      out.diag.actionFound = Boolean(verified)
        || Boolean(tpResult && tpResult.text)
        || out.diag.actionCandidates > 0 || cached.length > 0;
      if (verified) {
        window.__aiproQuotaActionIds = [verified];
        window.__aiproQuotaActionId = verified;
        out.diag.actionCandidates = Math.max(out.diag.actionCandidates, 1);
      }
    }
  } catch (e) {}
  // Wait/retry once: SPA usage data often lands after first paint.
  if (out.payloads.length === 0 && !out.diag.loginRedirect) {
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
