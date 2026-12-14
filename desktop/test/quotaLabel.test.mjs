import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagnoseQuotaProbe,
  formatQuotaDiagnostics,
  isQuotaLabel,
  parseQuotaLabel,
  parseQuotaPayload,
  parseQuotaProbe,
  quotaAlertLevel,
  quotaRemainingPercent,
} from '../src/lib/quota.ts';

// Regression: the visible-text scan used to accept any line with a
// quota keyword + a number, so a chat preview mentioning 额度
// ("9:37 用户消息：第一 额度还是不行…", the number being the message
// timestamp) became the account's quota subtitle/diagnostic label.
const CHAT_LABEL = '9:37 用户消息：第一 额度还是不行 第二不能自动刷新名称';

test('isQuotaLabel rejects chat previews, timestamps, sentences', () => {
  assert.equal(isQuotaLabel(CHAT_LABEL), false);
  assert.equal(isQuotaLabel('11:23 用户消息：额度还是不行'), false);
  assert.equal(isQuotaLabel('用户消息：3天后重置一下密码'), false);
  assert.equal(isQuotaLabel('9:37 额度还是不行'), false);
  assert.equal(isQuotaLabel('剩余 3 条消息没回'), false);
  assert.equal(isQuotaLabel('我的额度还剩多少啊，帮我看看。'), false);
  assert.equal(isQuotaLabel('随便聊聊额度'), false);
  assert.equal(isQuotaLabel(''), false);
  assert.equal(isQuotaLabel(null), false);
  assert.equal(isQuotaLabel(undefined), false);
});

test('isQuotaLabel accepts every producer shape', () => {
  for (const label of [
    '剩余 75%（已用 25%）',
    '剩余 75%（已用 25%） · 12月17日 周三 09:00 重置 · 附加 0% used (1B tokens left)',
    '剩余 63%（已用 38%） · 12月20日 周日 00:00 重置 · 附加 $5.00',
    '今日剩余 70%（已用 3/10） · 额度池剩余 20%（已用 80/100）',
    '剩余 70%（已用 30/100）',
    '剩余 12 次',
    '剩余 3 条',
    '剩余 120 credits',
    '剩余 30',
    '剩余额度 30',
    '已使用 2%',
    '用量 80%',
    '已用尽',
    '无限额度',
    '额度充足',
    '额度偏低',
    '附加额度 剩余 12',
    '附加 剩余 30/100',
    '剩余 40% · 12月14日重置',
    '剩余 40% · 约 3 天后重置',
    '剩余 40% · 周五重置',
    'Weekly limit 40% used',
    'Weekly limit 40% used · Resets Thu 9:00 AM',
    '用量 80% · Resets in 2 hours',
    '剩余 12 次 · 额度将在 3 小时后重置',
  ]) {
    assert.equal(isQuotaLabel(label), true, label);
  }
});

test('parseQuotaLabel rejects chat lines, keeps real quota lines', () => {
  assert.equal(parseQuotaLabel([CHAT_LABEL]), null);
  assert.equal(parseQuotaLabel(['9:37 用户消息：第一 额度还是不行']), null);
  assert.equal(parseQuotaLabel(['用户消息：剩余 5% 额度怎么办']), null);
  // Long sentence mentioning quota + numbers.
  assert.equal(
    parseQuotaLabel([
      '我刚才看了一下好像剩余 5% 的额度了但是不知道什么时候重置你帮我确认一下好吗',
    ]),
    null
  );
  assert.equal(parseQuotaLabel(['剩余 3 条消息没回']), null);
  // Chat line must not shadow / join a real reading.
  assert.equal(
    parseQuotaLabel([CHAT_LABEL, '剩余 42%']),
    '剩余 42%'
  );
  assert.equal(
    parseQuotaLabel(['剩余 12 次', '额度将在 3 小时后重置']),
    '剩余 12 次 · 额度将在 3 小时后重置'
  );
  assert.equal(
    parseQuotaLabel(['用量 80%', 'Resets in 2 hours']),
    '用量 80% · Resets in 2 hours'
  );
  // Adjacent-line join from the probe script.
  assert.equal(
    parseQuotaLabel(['Weekly limit 40% used Resets Thu 9:00 AM']),
    'Weekly limit 40% used · Resets Thu 9:00 AM'
  );
  assert.equal(parseQuotaLabel(['升级会员 剩余 3 天优惠']), null);
});

test('parseQuotaProbe only returns whitelist-valid labels', () => {
  // Visible-text chat capture: no label at all.
  assert.equal(
    parseQuotaProbe({ lines: [CHAT_LABEL], payloads: [] }),
    null
  );
  // Payload with a free-text row label that is not quota-shaped:
  // skipped, later signals still win.
  assert.equal(
    parseQuotaProbe({
      lines: ['剩余 42%'],
      payloads: ['{"usageRowValueLabel":"9:37 用户消息：额度还是不行"}'],
    }),
    '剩余 42%'
  );
  // Percent reading survives a junk topup string (segment dropped).
  const pct = parseQuotaProbe({
    lines: [],
    payloads: ['{"percentUsed":25,"topupLabel":"用户消息：额度还是不行"}'],
  });
  assert.match(pct, /^剩余 75%/);
  assert.equal(isQuotaLabel(pct), true);
  // Junk hook cache refused (already was), chat hook label too.
  assert.equal(
    parseQuotaProbe({ lines: [], payloads: [], hookLabel: CHAT_LABEL }),
    null
  );
  // Every non-null probe result is whitelist-valid.
  for (const probe of [
    { lines: ['Weekly limit 40% used', 'Resets Thu 9:00 AM'], payloads: [] },
    { lines: [], payloads: ['{"percentUsed":25,"topupLabel":"0% used (1B tokens left)"}'] },
    { lines: [], payloads: ['{"creditsRemaining":120}'] },
    { lines: [], payloads: ['{"topupLabel":12}'] },
  ]) {
    const label = parseQuotaProbe(probe);
    assert.ok(label, JSON.stringify(probe));
    assert.equal(isQuotaLabel(label), true, label);
  }
});

test('parseQuotaPayload free-text segments are whitelist-gated', () => {
  assert.equal(
    parseQuotaPayload('{"usageRowValueLabel":"聊天记录预览"}'),
    null
  );
  assert.equal(
    parseQuotaPayload('{"state":"UNLIMITED","usageRowValueLabel":"聊天记录"}'),
    '无限额度'
  );
  assert.match(
    parseQuotaPayload('{"usageRowValueLabel":"剩余 12 次"}'),
    /剩余 12 次/
  );
});

test('formatQuotaDiagnostics never prints a stored chat label', () => {
  const text = formatQuotaDiagnostics({
    accountName: '主力',
    platformLabel: 'Muse',
    label: CHAT_LABEL,
    diag: {
      at: 1000, reason: 'ok', payloadCount: 1, lineCount: 3,
      endpointsTried: [], source: 'page',
    },
  });
  assert.doesNotMatch(text, /用户消息/);
  assert.match(text, /额度：额度未知·探针无信号/);
  const ok = formatQuotaDiagnostics({
    accountName: '主力',
    platformLabel: 'Muse',
    label: '剩余 42%（已用 58%）',
    diag: null,
  });
  assert.match(ok, /额度：剩余 42%/);
});

test('diagnose/alert helpers ignore non-quota labels', () => {
  const diag = diagnoseQuotaProbe(
    { lines: [CHAT_LABEL], payloads: [] },
    CHAT_LABEL,
    { at: 1000, loggedIn: true }
  );
  assert.equal(diag.reason, 'no_signal');
  assert.equal(quotaRemainingPercent('用户消息：剩余 5%'), null);
  assert.equal(quotaAlertLevel(CHAT_LABEL), null);
  assert.equal(quotaRemainingPercent('剩余 18%（已用 82%）'), 18);
});
