import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  detectGoogleBlock,
  GOOGLE_BLOCK_PROBE_SCRIPT,
  isGoogleBlockText,
  isGoogleBlockUrl,
  isSafeExternalUrl,
  platformLoginUrl,
  preferredInitialUrl,
} from '../src/lib/googleBlock.ts';
import {
  diagnoseQuotaProbe,
  formatQuotaDiagnostics,
  parseQuotaPayload,
  QUOTA_PLATFORM_ENDPOINTS,
  QUOTA_PROBE_SCRIPT,
  quotaUnknownText,
} from '../src/lib/quota.ts';

// ---------------------------------------------------------- Google block

test('google block: disallowed_useragent URL detected, plain sign-in is not', () => {
  assert.equal(
    isGoogleBlockUrl(
      'https://accounts.google.com/signin/oauth/error?error=disallowed_useragent'
    ),
    true
  );
  assert.equal(
    isGoogleBlockUrl('https://accounts.google.com/v3/signin/rejected?x=1'),
    true
  );
  assert.equal(
    isGoogleBlockUrl('https://accounts.google.com/signin/v2/identifier'),
    false
  );
  assert.equal(
    isGoogleBlockUrl('https://hark.com/login?next=disallowed_useragent'),
    false
  );
  assert.equal(isGoogleBlockUrl('not a url'), false);
});

test('google block: page text detected only on Google accounts host', () => {
  assert.equal(isGoogleBlockText('无法登录\n此浏览器或应用可能不安全'), true);
  assert.equal(
    isGoogleBlockText("Couldn't sign you in. This browser or app may not be secure."),
    true
  );
  assert.equal(isGoogleBlockText('使用 Google 账号登录'), false);
  assert.equal(
    detectGoogleBlock(
      'https://accounts.google.com/signin',
      '此浏览器或应用可能不安全'
    ),
    true
  );
  // A help article / chat quoting the phrase must not trigger the banner.
  assert.equal(
    detectGoogleBlock('https://hark.com/help', '此浏览器或应用可能不安全'),
    false
  );
  new vm.Script(GOOGLE_BLOCK_PROBE_SCRIPT);
});

test('platform login URL: Hark email login preferred, custom uses own origin', () => {
  assert.equal(platformLoginUrl('hark', 'https://hark.com'), 'https://hark.com/login');
  assert.equal(platformLoginUrl('chatgpt'), 'https://chatgpt.com/auth/login');
  assert.equal(
    platformLoginUrl('custom', 'https://example.com/chat/1'),
    'https://example.com/'
  );
  assert.equal(
    platformLoginUrl('custom', 'https://accounts.google.com/signin'),
    'https://example.com'
  );
});

test('preferred initial URL: new Hark opens email login, logged-in opens home', () => {
  assert.equal(
    preferredInitialUrl('hark', 'https://hark.com', { identityComplete: false }),
    'https://hark.com/login'
  );
  assert.equal(
    preferredInitialUrl('hark', 'https://hark.com/login', { identityComplete: true }),
    'https://hark.com'
  );
  // User-customised URL always respected.
  assert.equal(
    preferredInitialUrl('hark', 'https://hark.com/chat/abc', { identityComplete: false }),
    'https://hark.com/chat/abc'
  );
  assert.equal(
    preferredInitialUrl('chatgpt', 'https://chatgpt.com', { identityComplete: false }),
    'https://chatgpt.com'
  );
});

test('openExternal gate: https only, no credentials or custom schemes', () => {
  assert.equal(isSafeExternalUrl('https://hark.com/login'), true);
  assert.equal(isSafeExternalUrl('http://hark.com/login'), false);
  assert.equal(isSafeExternalUrl('file:///etc/passwd'), false);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('https://user:pass@hark.com/login'), false);
  assert.equal(isSafeExternalUrl('https://localhost/login'), false);
  assert.equal(isSafeExternalUrl(''), false);
  assert.equal(isSafeExternalUrl(undefined), false);
});

// ---------------------------------------------------------- quota parsing

test('quota payload: ChatGPT limits_progress remaining + reset_after', () => {
  const payload = JSON.stringify({
    limits_progress: [
      { feature_name: 'deep_research', remaining: 8, reset_after: 86400 },
      { feature_name: 'image_gen', remaining: 3, reset_after: 7200 },
    ],
    message_cap: 160,
  });
  const label = parseQuotaPayload(payload);
  assert.match(label, /剩余 3 条/);
  assert.match(label, /2 小时后重置/);
});

test('quota payload: Claude utilization windows, tightest wins', () => {
  const payload = JSON.stringify({
    five_hour: { utilization: 42, resets_at: '2026-12-13T08:00:00Z' },
    seven_day: { utilization: 87.5, resets_at: '2026-12-17T01:00:00Z' },
  });
  const label = parseQuotaPayload(payload);
  assert.match(label, /剩余 13%/);
  assert.match(label, /已用 88%/);
  assert.match(label, /重置/);
  // fraction form
  assert.match(
    parseQuotaPayload('{"five_hour":{"utilization":0.25}}'),
    /剩余 75%/
  );
});

test('quota payload: Grok counters and used/limit pairs', () => {
  assert.match(
    parseQuotaPayload('{"remainingQueries":17,"resetAt":"2026-12-14T00:00:00Z"}'),
    /剩余 17 条/
  );
  assert.match(parseQuotaPayload('{"creditsRemaining":120}'), /剩余 120 credits/);
  assert.match(
    parseQuotaPayload('{"usage":{"used":30,"limit":100}}'),
    /剩余 70%（已用 30\/100）/
  );
  assert.match(
    parseQuotaPayload('{"limit":50,"used":50}'),
    /剩余 0%/
  );
  // plan name / price alone is never a quota reading
  assert.equal(parseQuotaPayload('{"plan_type":"plus","price":20}'), null);
  assert.equal(parseQuotaPayload('{"used":5}'), null);
});

test('quota diagnostics: precise unknown reasons', () => {
  const at = 123456;
  assert.equal(
    diagnoseQuotaProbe(null, null, { at, loggedIn: false }).reason,
    'not_logged_in'
  );
  assert.equal(
    diagnoseQuotaProbe({ lines: [], payloads: [] }, null, { at, loggedIn: true })
      .reason,
    'no_signal'
  );
  assert.equal(
    diagnoseQuotaProbe(null, null, { at, error: 'boom' }).reason,
    'probe_error'
  );
  assert.equal(diagnoseQuotaProbe(null, null, { at }).reason, 'page_not_ready');
  const ok = diagnoseQuotaProbe(
    { lines: ['a'], payloads: ['{}'], diag: { endpoints: ['/backend-api/me:200'] } },
    '剩余 50%',
    { at, loggedIn: true }
  );
  assert.equal(ok.reason, 'ok');
  assert.equal(ok.payloadCount, 1);
  assert.deepEqual(ok.endpointsTried, ['/backend-api/me:200']);
  assert.equal(quotaUnknownText('not_logged_in'), '额度未知·未登录');
  assert.equal(quotaUnknownText('no_signal'), '额度未知·探针无信号');
  assert.equal(quotaUnknownText(undefined), '额度未知·探针无信号');
});

test('quota probe script: platform endpoints + muse action patterns, parses', () => {
  new vm.Script(QUOTA_PROBE_SCRIPT);
  assert.ok(QUOTA_PLATFORM_ENDPOINTS['chatgpt.com'].includes('/backend-api/me'));
  assert.ok(
    QUOTA_PLATFORM_ENDPOINTS['chatgpt.com'].some((p) => p.includes('subscription'))
  );
  assert.ok(QUOTA_PLATFORM_ENDPOINTS['grok.com'].some((p) => p.startsWith('/rest/')));
  assert.ok(QUOTA_PLATFORM_ENDPOINTS['claude.ai'].includes('/api/organizations'));
  assert.match(QUOTA_PROBE_SCRIPT, /backend-api\/conversation\/init/);
  assert.match(QUOTA_PROBE_SCRIPT, /organizations\//);
  assert.match(QUOTA_PROBE_SCRIPT, /fetchSubscriptionAction/);
  assert.match(QUOTA_PROBE_SCRIPT, /getSubscription/);
  assert.match(QUOTA_PROBE_SCRIPT, /slice\(0, 48\)/);
});

test('quota payload: DEPLETED wins, percents clamp, topup variants', () => {
  // DEPLETED verdict beats a stale percent / row label.
  assert.match(
    parseQuotaPayload('{"percentUsed":40,"quotaStatus":"DEPLETED"}'),
    /^已用尽/);
  assert.match(
    parseQuotaPayload('{"state":"DEPLETED","usageRowValueLabel":"剩余 5 次"}'),
    /^已用尽/);
  assert.match(
    parseQuotaPayload('{"quotaStatus":"DEPLETED","topupBalance":30}'),
    /已用尽.*附加 剩余 30/);
  // Out-of-range percents clamp instead of dropping the signal.
  assert.match(parseQuotaPayload('{"percentUsed":101.2}'), /剩余 0%（已用 100%）/);
  assert.match(parseQuotaPayload('{"percentUsed":-3}'), /剩余 100%（已用 0%）/);
  assert.match(parseQuotaPayload('{"percentRemaining":140}'), /剩余 100%/);
  assert.match(
    parseQuotaPayload('{"five_hour":{"utilization":130}}'), /剩余 0%/);
  assert.match(
    parseQuotaPayload('{"usage":{"used":150,"limit":100}}'),
    /剩余 0%（已用 150\/100）/);
  // Topup: balance without total, numeric label.
  assert.match(
    parseQuotaPayload('{"percentUsed":50,"topupBalance":30}'),
    /附加 剩余 30/);
  assert.match(parseQuotaPayload('{"topupLabel":12}'), /附加额度 剩余 12/);
  assert.match(
    parseQuotaPayload('{"topupBalance":30,"topupTotal":0}'), /剩余 30/);
});

test('quota probe script: muse POST / includeAgreement + Accept, no payload gate', () => {
  assert.match(QUOTA_PROBE_SCRIPT, /fetchText\('\/'/);
  assert.match(QUOTA_PROBE_SCRIPT, /includeAgreement/);
  assert.match(QUOTA_PROBE_SCRIPT, /text\/x-component/);
  assert.match(QUOTA_PROBE_SCRIPT, /x-aipro-quota/);
  assert.match(QUOTA_PROBE_SCRIPT, /loginRedirect/);
  assert.doesNotMatch(QUOTA_PROBE_SCRIPT, /PAYLOAD_KEY/);
  assert.doesNotMatch(QUOTA_PROBE_SCRIPT, /location\.pathname, \{\s*method: 'POST'/);
});

test('quota diagnostics: login redirect + copyable format', () => {
  const diag = diagnoseQuotaProbe(
    { lines: [], payloads: [], diag: { endpoints: ['/api/billing/summary:login'], loginRedirect: true } },
    null,
    { at: 1000, loggedIn: true }
  );
  assert.equal(diag.reason, 'not_logged_in');
  const text = formatQuotaDiagnostics({
    accountName: '主力',
    platformLabel: 'Muse',
    label: null,
    diag: { ...diag, source: 'native', detail: '原生接口未登录' },
  });
  assert.match(text, /账号：主力（Muse）/);
  assert.match(text, /额度未知·未登录/);
  assert.match(text, /已试：\/api\/billing\/summary:login/);
  assert.doesNotMatch(text, /session=|Cookie:/);
});
