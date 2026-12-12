/**
 * Quota / reset label from legitimate in-page signals only.
 *
 * Input is short visible-text lines collected from the account page.
 * A label is produced ONLY when a line explicitly mentions quota/usage/
 * remaining/reset together with a concrete number or time. Otherwise
 * null — the UI then honestly shows 额度未知 instead of fabricating.
 */

const KEYWORD =
  /(剩余|额度|用量|配额|限额|可用次数|quota|usage|remaining|limit|resets?|重置|恢复|刷新)/i;
const HAS_NUMBER = /\d/;
const NOISE =
  /(升级|开通|购买|会员|套餐|价格|¥|\$|pricing|upgrade|subscribe|plan\b)/i;

/** Normalize one candidate line into a compact subtitle label. */
function compact(line: string): string {
  return line.replace(/\s+/g, ' ').trim().slice(0, 42);
}

export function parseQuotaLabel(lines: string[]): string | null {
  const candidates = lines
    .map(compact)
    .filter((l) => l.length >= 4 && l.length <= 42)
    .filter((l) => KEYWORD.test(l) && HAS_NUMBER.test(l))
    .filter((l) => !NOISE.test(l));
  if (candidates.length === 0) return null;

  // Prefer a line carrying both remaining/usage and a reset time, then
  // remaining/usage, then reset-only.
  const score = (l: string) =>
    (/(剩余|可用次数|remaining)/i.test(l) ? 4 : 0) +
    (/(用量|配额|额度|usage|quota)/i.test(l) ? 2 : 0) +
    (/(重置|恢复|刷新|resets?)/i.test(l) ? 1 : 0) +
    (/%|次|条|tokens?|credits?/i.test(l) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a) || a.length - b.length);
  const best = candidates[0];

  // If the best line lacks reset info but another line has it, append it.
  if (!/(重置|恢复|刷新|resets?)/i.test(best)) {
    const reset = candidates.find(
      (l) => l !== best && /(重置|恢复|刷新|resets?)/i.test(l)
    );
    if (reset) return `${best} · ${reset}`.slice(0, 56);
  }
  return best;
}

/** In-page collector: short visible lines that could carry quota text. */
export const QUOTA_COLLECT_SCRIPT = `(() => {
  try {
    const out = [];
    const seen = new Set();
    const els = document.querySelectorAll('span, div, p, li, a, button');
    for (const el of els) {
      if (out.length >= 80) break;
      if (el.children && el.children.length > 2) continue;
      const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!text || text.length < 4 || text.length > 60) continue;
      if (!/\\d/.test(text)) continue;
      if (!/(剩余|额度|用量|配额|限额|可用次数|quota|usage|remaining|limit|resets?|重置|恢复|刷新)/i.test(text)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (seen.has(text)) continue;
      seen.add(text);
      out.push(text);
    }
    return out;
  } catch { return []; }
})()`;
