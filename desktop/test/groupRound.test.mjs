import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGroupRound, groupRoundSummaryText } from '../src/lib/groupRound.ts';

test('summarizeGroupRound counts done/active/blocked', () => {
  const s = summarizeGroupRound([
    { status: 'done' },
    { status: 'done' },
    { status: 'sending' },
    { status: 'polling' },
    { status: 'waiting' },
    { status: 'failed' },
    { status: 'timeout' },
  ]);
  assert.deepEqual(s, { total: 7, done: 2, active: 3, blocked: 2 });
  assert.equal(groupRoundSummaryText(s), '本轮 2/7 · 3 进行中 · 2 受阻');
});

test('summary text omits zero counts', () => {
  assert.equal(
    groupRoundSummaryText(summarizeGroupRound([{ status: 'done' }])),
    '本轮 1/1'
  );
  assert.equal(groupRoundSummaryText(summarizeGroupRound([])), '本轮 0/0');
});
