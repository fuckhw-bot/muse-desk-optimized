/**
 * Account health check (pure): one verdict per account from login
 * state + quota reading, so Settings can list what needs attention
 * and offer 登录修复 / 重新检测 instead of raw diagnostics only.
 */
import { isQuotaLabel, quotaAlertLevel, quotaRemainingPercent } from './quota.ts';
import type { Account, AccountRuntimeState } from '../types';

export type HealthLevel = 'ok' | 'warn' | 'error';
export type HealthAction = 'repair-login' | 'import-cookie' | 'refresh-quota' | null;

export interface AccountHealth {
  level: HealthLevel;
  issues: string[];
  action: HealthAction;
}

export function accountHealth(
  account: Account,
  runtime: AccountRuntimeState | undefined,
  now = Date.now()
): AccountHealth {
  const issues: string[] = [];
  let level: HealthLevel = 'ok';
  let action: HealthAction = null;
  const raise = (next: HealthLevel, issue: string, act?: HealthAction) => {
    issues.push(issue);
    if (next === 'error' || level === 'ok') level = next;
    if (act && !action) action = act;
  };

  if (runtime?.googleLoginBlocked) {
    raise('error', 'Google 登录被拦截', 'import-cookie');
  } else if (runtime?.profileSyncState === 'not_logged_in' || runtime?.needsLogin) {
    raise('error', '未登录', 'repair-login');
  } else if (runtime?.authExpired) {
    raise('error', '登录已过期', 'repair-login');
  } else if (runtime?.status === 'error') {
    raise('warn', '连接异常', 'repair-login');
  }

  const rawQuotaLabel = runtime?.quotaLabel ?? account.quotaLabel;
  const quotaLabel = isQuotaLabel(rawQuotaLabel) ? rawQuotaLabel : undefined;
  const checkedAt = runtime?.quotaCheckedAt ?? account.quotaCheckedAt;
  const alert = quotaAlertLevel(quotaLabel);
  if (alert === 'exhausted') {
    raise('error', '额度已用尽');
  } else if (alert === 'low') {
    const pct = quotaRemainingPercent(quotaLabel);
    raise('warn', `额度偏低${pct !== null ? `（剩余 ${Math.round(pct)}%）` : ''}`);
  } else if (!quotaLabel) {
    raise('warn', '额度未知', 'refresh-quota');
  } else if (checkedAt && now - checkedAt > 24 * 3600 * 1000) {
    raise('warn', '额度数据已过期', 'refresh-quota');
  }

  if (!runtime || runtime.status === 'sleeping') {
    if (level === 'ok') issues.push('待机（打开后检测登录）');
  }
  return { level, issues, action };
}

export function summarizeHealth(list: AccountHealth[]): {
  ok: number; warn: number; error: number; text: string;
} {
  const ok = list.filter((h) => h.level === 'ok').length;
  const warn = list.filter((h) => h.level === 'warn').length;
  const error = list.filter((h) => h.level === 'error').length;
  const text = error === 0 && warn === 0
    ? `全部健康（${ok} 个账号）`
    : `${ok} 个健康 · ${warn} 个需留意 · ${error} 个需修复`;
  return { ok, warn, error, text };
}
