/**
 * Group-round status summary (叠号 v0.9.3 compact round bar, adapted):
 * one line — 本轮 done/total plus 进行中/受阻 counts — instead of
 * scanning every account row. Pure; unit-tested.
 */
export type GroupRoundStatus =
  | 'waiting'
  | 'sending'
  | 'polling'
  | 'done'
  | 'timeout'
  | 'failed';

export interface GroupRoundSummary {
  total: number;
  done: number;
  active: number;
  blocked: number;
}

export function summarizeGroupRound(
  rows: ReadonlyArray<{ status: GroupRoundStatus }>
): GroupRoundSummary {
  let done = 0;
  let active = 0;
  let blocked = 0;
  for (const row of rows) {
    if (row.status === 'done') done += 1;
    else if (row.status === 'failed' || row.status === 'timeout') blocked += 1;
    else active += 1;
  }
  return { total: rows.length, done, active, blocked };
}

export function groupRoundSummaryText(summary: GroupRoundSummary): string {
  const parts = [`本轮 ${summary.done}/${summary.total}`];
  if (summary.active > 0) parts.push(`${summary.active} 进行中`);
  if (summary.blocked > 0) parts.push(`${summary.blocked} 受阻`);
  return parts.join(' · ');
}
