import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSyncJson, decryptSyncJson, isSyncEnvelope } from '../electron/configCrypto.ts';
import {
  buildSyncPayload, parseSyncPayload, mergeSyncPayload, legacyConfigToSyncPayload,
  parseSyncSessions, shouldApplySession, canonicalSessionCookies,
  isValidCookieDomain, cookieDomainMatches, sanitizeSyncCookies,
  filterApplicableCookies, mergeSyncSessions, isRetryableSyncStatus,
  syncRetryDelayMs, planAutoSync, encodeSyncStatus, parseSyncStatus,
  normalizeNasAddress, friendlySyncError,
  shouldCollectSyncSession, shouldApplySyncSession, tryParseSyncPayload,
  cookieWriteShape,
} from '../src/lib/syncPayload.ts';
import { parseQuotaLabel, parseQuotaPayload, parseQuotaProbe } from '../src/lib/quota.ts';
import { PLATFORM_HOME_URL } from '../src/types.ts';

const settings = {
  theme: 'dark', uiFontScale: 1, muteNotifications: false, minimalCache: true,
  webdavPassword: 'secret', pinHash: 'x', globalProxyUrl: 'http://u:p@h:1',
};
const acct = {
  id: 'a1', platform: 'gemini', name: 'G1', url: 'https://gemini.google.com',
  color: 'sky', avatarText: 'G', avatarUrl: 'data:image/png;base64,x',
  note: '备注', pinned: true, proxyUrl: 'http://127.0.0.1:7890',
  zoomFactor: 1, muted: false, tags: ['工作'], createdAt: 1,
};

test('sync envelope matches Android format and roundtrips', () => {
  const env = JSON.parse(encryptSyncJson('{"syncVersion":1}', 'sync-pass-123'));
  assert.equal(env.format, 'mh-encrypted-backup');
  assert.equal(env.version, 1);
  assert.equal(env.kdf, 'pbkdf2-sha256-120k');
  assert.equal(Buffer.from(env.salt, 'base64').length, 16);
  assert.equal(Buffer.from(env.iv, 'base64').length, 12);
  // data = ciphertext + 16-byte GCM tag (Java doFinal layout)
  assert.equal(Buffer.from(env.data, 'base64').length, 17 + 16);
  assert.equal(isSyncEnvelope(JSON.stringify(env)), true);
  assert.equal(decryptSyncJson(JSON.stringify(env), 'sync-pass-123'), '{"syncVersion":1}');
  assert.throws(() => decryptSyncJson(JSON.stringify(env), 'wrong-pass-123'));
});

test('sync payload without opt-in carries no cookies/secrets, safe settings only', () => {
  const payload = buildSyncPayload({
    accounts: [acct], prompts: [], notes: [], settings,
    device: 'windows', updatedAt: 123,
  });
  const text = JSON.stringify(payload);
  assert.equal(payload.syncVersion, 1);
  assert.equal(payload.updatedAt, 123);
  assert.deepEqual(Object.keys(payload.accounts[0]).sort(),
    ['customUserAgent', 'id', 'language', 'name', 'note', 'pinned',
     'platform', 'syncLoginState', 'tags', 'url', 'userAgentPreset']);
  assert.equal(payload.accounts[0].syncLoginState, false);
  assert.deepEqual(payload.sessions, []);
  assert.ok(!text.includes('secret') && !text.includes('7890') && !text.includes('cookie'));
  assert.equal(payload.settings.theme, 'dark');
  assert.equal(payload.settings.webdavPassword, undefined);
  assert.deepEqual(parseSyncPayload(text), payload);
});

test('merge by id keeps local-only fields and custom name, adds new', () => {
  const local = { accounts: [{ ...acct, customName: true }], prompts: [], notes: [] };
  const remote = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 9, device: 'android',
    accounts: [
      { id: 'a1', name: '改名', platform: 'gemini', url: 'https://gemini.google.com/app', pinned: false, tags: [], note: '' },
      { id: 'a2', name: '新号', platform: 'muse', url: 'https://muse.ai', pinned: false, tags: [], note: '' },
    ],
    prompts: [{ id: 'p1', title: 't', body: 'b', category: 'c', pinned: false, useCount: 0, updatedAt: 5 }],
    notebook: [{ id: 'n1', title: 'n', body: 'b', tags: [], pinned: false, createdAt: 1, updatedAt: 5 }],
    settings: { theme: 'light', pinHash: 'evil' },
  }));
  const merged = mergeSyncPayload(local, remote, (s) => ({
    ...acct, id: s.id, name: s.name, platform: s.platform, url: s.url,
    pinned: s.pinned, tags: s.tags, note: s.note, avatarUrl: undefined,
  }));
  assert.equal(merged.accounts.length, 2);
  assert.equal(merged.accounts[0].name, 'G1'); // custom name kept
  assert.equal(merged.accounts[0].proxyUrl, acct.proxyUrl); // local-only kept
  assert.equal(merged.accounts[0].url, 'https://gemini.google.com/app');
  assert.equal(merged.addedAccounts, 1);
  assert.equal(merged.prompts.length, 1);
  assert.equal(merged.notes.length, 1);
  assert.deepEqual(merged.settingsPatch, { theme: 'light' });
});

test('legacy desktop config converts to sync payload without secrets', () => {
  const legacy = JSON.stringify({
    version: 1, accounts: [acct], settings, notes: [],
  });
  const payload = legacyConfigToSyncPayload(legacy);
  assert.equal(payload.accounts[0].id, 'a1');
  assert.ok(!JSON.stringify(payload).includes('secret'));
});

test('quota label only from explicit in-page signals', () => {
  assert.equal(parseQuotaLabel(['欢迎回来', '新对话']), null);
  assert.equal(parseQuotaLabel(['升级会员 剩余 3 天优惠']), null);
  assert.match(parseQuotaLabel(['剩余 12 次', '额度将在 3 小时后重置']), /剩余 12 次/);
  assert.match(parseQuotaLabel(['用量 80%', 'Resets in 2 hours']), /80%/);
});

test('quota payload: muse fetchSubscriptionAction shape', () => {
  const flight = '1:{\"tier\":\"HATCH_FREE\",\"percentUsed\":25,\"resetsAt\":\"2026-12-17T01:00:00.000Z\",\"topupLabel\":\"0% used (1B tokens left)\"}';
  const label = parseQuotaPayload(flight);
  assert.match(label, /剩余 75%/);
  assert.match(label, /重置/);
  assert.match(label, /附加/);
  assert.equal(parseQuotaPayload('{"hello":1}'), null);
  // Out-of-range percent clamps to a reading instead of vanishing.
  assert.match(parseQuotaPayload('{"percentUsed":150}'), /剩余 0%/);
  assert.match(parseQuotaProbe({lines:['Weekly limit 40% used','Resets Thu 9:00 AM'],payloads:[]}), /40%/);
  assert.equal(parseQuotaProbe({lines:[],payloads:[]}), null);
});

test('opted-in session roundtrips; invalid cookies dropped, caps applied', () => {
  const payload = buildSyncPayload({
    accounts: [{ ...acct, syncLoginState: true }], prompts: [], notes: [],
    settings, device: 'windows', updatedAt: 456,
    sessions: [{
      accountId: 'a1', platform: 'gemini', updatedAt: 400,
      cookies: [
        { name: 'SID', value: 'v1', domain: '.google.com', path: '/',
          expires: 1893456000, secure: true, httpOnly: true, sameSite: 'lax' },
        { name: '', value: 'x', domain: '.google.com', path: '/', secure: true, httpOnly: false },
        { name: 'BAD', value: 'x', domain: 'evil.com/path', path: '/', secure: true, httpOnly: false },
      ],
      localStorage: [{ origin: 'https://gemini.google.com', items: { tok: 't' } }],
    }],
  });
  const parsed = parseSyncPayload(JSON.stringify(payload));
  assert.equal(parsed.accounts[0].syncLoginState, true);
  assert.equal(parsed.sessions.length, 1);
  assert.equal(parsed.sessions[0].cookies.length, 1);
  assert.equal(parsed.sessions[0].cookies[0].httpOnly, true);
  assert.equal(parsed.sessions[0].cookies[0].expires, 1893456000);
  assert.equal(parsed.sessions[0].localStorage[0].items.tok, 't');
  // Old payloads (no sessions / no flag) parse with empty sessions.
  const old = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'android',
    accounts: [{ id: 'a9', name: 'M', platform: 'muse', url: '', pinned: false, tags: '工作,个人', note: '' }],
    prompts: [], notebook: [], settings: {},
  }));
  assert.deepEqual(old.sessions, []);
  assert.equal(old.accounts[0].syncLoginState, undefined);
  assert.equal(old.accounts[0].url, 'https://muse.ai'); // Android url='' tolerated
  assert.deepEqual(old.accounts[0].tags, ['工作', '个人']); // comma tags tolerated
  assert.deepEqual(parseSyncSessions('junk'), []);
  assert.deepEqual(parseSyncSessions([{ accountId: 'x', cookies: [] }]), []);
});

test('session merge: newer wins, older never overwrites fresher local', () => {
  assert.equal(shouldApplySession(0, 100), true); // first sync
  assert.equal(shouldApplySession(100, 200), true);
  assert.equal(shouldApplySession(200, 100), false);
  assert.equal(shouldApplySession(200, 200), false);
  assert.equal(shouldApplySession(0, 0), false);
  const a = [{ name: 'b', value: '2', domain: '.x.com', path: '/' },
             { name: 'a', value: '1', domain: '.x.com', path: '/' }];
  assert.equal(canonicalSessionCookies(a), canonicalSessionCookies([...a].reverse()));
  assert.notEqual(canonicalSessionCookies(a),
    canonicalSessionCookies([{ ...a[0], value: '3' }, a[1]]));
});

test('merge carries syncLoginState opt-in, old payload keeps local flag', () => {
  const local = { accounts: [{ ...acct, syncLoginState: true }], prompts: [], notes: [] };
  const mk = (extra) => parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 9, device: 'android',
    accounts: [{ id: 'a1', name: 'G1', platform: 'gemini', url: 'https://gemini.google.com',
      pinned: true, tags: [], note: '', ...extra }],
    prompts: [], notebook: [], settings: {},
  }));
  const make = (s) => ({ ...acct, id: s.id });
  assert.equal(mergeSyncPayload(local, mk({}), make).accounts[0].syncLoginState, true);
  assert.equal(mergeSyncPayload(local, mk({ syncLoginState: false }), make)
    .accounts[0].syncLoginState, false);
});

test('url fallback map mirrors PLATFORM_HOME_URL for every platform', () => {
  for (const [platform, home] of Object.entries(PLATFORM_HOME_URL)) {
    const parsed = parseSyncPayload(JSON.stringify({
      syncVersion: 1, updatedAt: 1, device: 'android',
      accounts: [{ id: 'x', name: 'x', platform, url: '', pinned: false, tags: [], note: '' }],
      prompts: [], notebook: [], settings: {},
    }));
    assert.equal(parsed.accounts[0].url, home, platform);
  }
});

// ---------------------------------------------------------- 1.8.9 hardening

const future = Math.floor(Date.now() / 1000) + 86400;
const past = Math.floor(Date.now() / 1000) - 86400;
const cookie = (name, domain, extra = {}) => ({
  name, value: `v-${name}`, domain, path: '/', secure: true,
  httpOnly: true, expires: future, ...extra,
});

test('three device formats: envelope roundtrip + parse + merge', () => {
  // Android-shaped plaintext (url='', comma tags, string notebook,
  // id-less prompts, no deviceName in old builds).
  const androidPlain = JSON.stringify({
    syncVersion: 1, updatedAt: 5000, device: 'android',
    deviceName: 'Pixel 9',
    accounts: [{ id: 'a1', name: 'G1', platform: 'gemini', url: '',
      pinned: true, tags: '工作,个人', note: '手机备注', syncLoginState: true }],
    prompts: [{ title: '总结要点', body: '请总结 {{内容}}' }],
    phrases: ['请继续'],
    notebook: '# 手机笔记\n第一行内容',
    settings: { theme: 'dark', fontScale: 1.1 },
    sessions: [{ accountId: 'a1', platform: 'gemini', updatedAt: 4900,
      cookies: [cookie('SID', '.google.com')] }],
  });
  // Windows / macOS-shaped payloads via buildSyncPayload.
  const winPayload = buildSyncPayload({
    accounts: [{ ...acct, syncLoginState: true }], prompts: [], notes: [],
    settings, device: 'windows', deviceName: 'DESKTOP-1', updatedAt: 6000,
    sessions: [{ accountId: 'a1', platform: 'gemini', updatedAt: 5900,
      cookies: [cookie('SID', '.google.com', { value: 'win' })] }],
  });
  const macPayload = buildSyncPayload({
    accounts: [{ ...acct, id: 'a2', platform: 'muse', name: 'M1',
      url: 'https://muse.ai' }],
    prompts: [], notes: [], settings, device: 'macos',
    deviceName: 'MacBook', updatedAt: 7000,
  });
  for (const plain of [androidPlain, JSON.stringify(winPayload),
    JSON.stringify(macPayload)]) {
    const blob = encryptSyncJson(plain, 'sync-pass-123');
    assert.equal(isSyncEnvelope(blob), true);
    const parsed = parseSyncPayload(decryptSyncJson(blob, 'sync-pass-123'));
    assert.equal(parsed.syncVersion, 1);
    assert.ok(parsed.accounts.length >= 1);
  }
  const android = parseSyncPayload(androidPlain);
  assert.equal(android.deviceName, 'Pixel 9');
  assert.equal(android.accounts[0].url, 'https://gemini.google.com');
  assert.deepEqual(android.accounts[0].tags, ['工作', '个人']);
  assert.equal(android.prompts.length, 1); // id-less prompt kept
  assert.match(android.prompts[0].id, /^android-prompt-/);
  assert.equal(android.notebook.length, 1); // string notebook kept
  assert.equal(android.notebook[0].id, 'android-notebook');
  assert.match(android.notebook[0].body, /第一行内容/);
  assert.equal(android.settings.theme, 'dark');
  assert.equal(android.settings.fontScale, undefined); // unsafe/foreign key
  assert.equal(winPayload.deviceName, 'DESKTOP-1');
  assert.equal(macPayload.deviceName, 'MacBook');
  // Old payload without deviceName still parses (backward compat).
  const legacy = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'windows', accounts: [],
    prompts: [], notebook: [], settings: {},
  }));
  assert.equal(legacy.deviceName, undefined);

  // Merge android -> windows local, then macos -> result: union, no loss.
  const make = (s) => ({ ...acct, id: s.id, name: s.name,
    platform: s.platform, url: s.url, tags: s.tags, note: s.note });
  const step1 = mergeSyncPayload(
    { accounts: [{ ...acct, syncLoginState: true }], prompts: [], notes: [] },
    android, make);
  assert.equal(step1.accounts.length, 1);
  assert.equal(step1.accounts[0].note, '手机备注');
  assert.equal(step1.prompts.length, 1);
  assert.equal(step1.notes.length, 1);
  const step2 = mergeSyncPayload(
    { accounts: step1.accounts, prompts: step1.prompts, notes: step1.notes },
    macPayload, make);
  assert.equal(step2.accounts.length, 2);
  assert.equal(step2.addedAccounts, 1);
  assert.equal(step2.notes.length, 1); // android notebook survives
});

test('session apply rules across devices: newer wins per account', () => {
  const local = [
    { accountId: 'a1', platform: 'gemini', updatedAt: 5900,
      cookies: [cookie('SID', '.google.com', { value: 'win-new' })] },
    { accountId: 'a2', platform: 'muse', updatedAt: 100,
      cookies: [cookie('s', '.muse.ai', { value: 'old' })] },
  ];
  const remote = [
    { accountId: 'a1', platform: 'gemini', updatedAt: 4900,
      cookies: [cookie('SID', '.google.com', { value: 'android-old' })] },
    { accountId: 'a2', platform: 'muse', updatedAt: 8000,
      cookies: [cookie('s', '.muse.ai', { value: 'mac-new' })] },
    { accountId: 'a3', platform: 'hark', updatedAt: 8000,
      cookies: [cookie('h', '.hark.com')] },
  ];
  const merged = mergeSyncSessions(local, remote);
  const byId = Object.fromEntries(merged.map((s) => [s.accountId, s]));
  assert.equal(byId.a1.cookies[0].value, 'win-new'); // fresher local kept
  assert.equal(byId.a2.cookies[0].value, 'mac-new'); // newer remote wins
  assert.ok(byId.a3); // remote-only session never lost on upload
  assert.equal(shouldApplySession(5900, 4900), false);
  assert.equal(shouldApplySession(100, 8000), true);
});

test('cookie validation: expired dropped, domain matching fail-closed', () => {
  assert.equal(isValidCookieDomain('.google.com'), true);
  assert.equal(isValidCookieDomain('accounts.google.com'), true);
  assert.equal(isValidCookieDomain('.com'), false);
  assert.equal(isValidCookieDomain('evil.com/path'), false);
  assert.equal(isValidCookieDomain('-bad.com'), false);
  assert.equal(isValidCookieDomain('a..b.com'), false);
  assert.equal(isValidCookieDomain('localhost'), true);
  assert.equal(cookieDomainMatches('.accounts.google.com', ['.google.com']), true);
  assert.equal(cookieDomainMatches('.google.com.evil.com', ['.google.com']), false);
  assert.equal(cookieDomainMatches('.evilgoogle.com', ['.google.com']), false);
  assert.equal(cookieDomainMatches('.google.com', []), false);

  const nowSec = Math.floor(Date.now() / 1000);
  const cleaned = sanitizeSyncCookies([
    cookie('live', '.google.com'),
    cookie('dead', '.google.com', { expires: past }),
    cookie('bad', '.com'),
    cookie('live', '.google.com', { value: 'last-wins' }),
  ], nowSec);
  assert.deepEqual(cleaned.map((c) => c.name), ['live']);
  assert.equal(cleaned[0].value, 'last-wins');

  const applicable = filterApplicableCookies([
    cookie('SID', '.google.com'),
    cookie('x', '.evil.com'),
    cookie('dead', '.google.com', { expires: past }),
  ], ['.google.com', 'gemini.google.com'], nowSec);
  assert.deepEqual(applicable.map((c) => c.name), ['SID']);

  // Expired-only session is dropped at parse, never applied empty.
  const parsed = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'android', accounts: [],
    prompts: [], notebook: [], settings: {},
    sessions: [
      { accountId: 'a1', platform: 'gemini', updatedAt: 10,
        cookies: [cookie('dead', '.google.com', { expires: past })] },
      { accountId: 'a2', platform: 'gemini', updatedAt: 10,
        cookies: [cookie('live', '.google.com'),
          cookie('dead', '.google.com', { expires: past })] },
    ],
  }));
  assert.equal(parsed.sessions.length, 1);
  assert.equal(parsed.sessions[0].accountId, 'a2');
  assert.equal(parsed.sessions[0].cookies.length, 1);

  // Export path also strips expired cookies / empty sessions.
  const exported = buildSyncPayload({
    accounts: [{ ...acct, syncLoginState: true }], prompts: [], notes: [],
    settings, device: 'windows',
    sessions: [{ accountId: 'a1', platform: 'gemini', updatedAt: 10,
      cookies: [cookie('dead', '.google.com', { expires: past })] }],
  });
  assert.deepEqual(exported.sessions, []);
});

test('retry policy: transient only, backoff with Retry-After cap', () => {
  for (const s of [0, 408, 429, 500, 502, 503]) {
    assert.equal(isRetryableSyncStatus(s), true, String(s));
  }
  for (const s of [200, 400, 401, 403, 404, 409, 412]) {
    assert.equal(isRetryableSyncStatus(s), false, String(s));
  }
  assert.equal(syncRetryDelayMs(0), 1000);
  assert.equal(syncRetryDelayMs(1), 2000);
  assert.equal(syncRetryDelayMs(10), 15000);
  assert.equal(syncRetryDelayMs(0, 5), 5000);
  assert.equal(syncRetryDelayMs(0, 999), 30000);
});

test('auto-sync plan: merge instead of overwrite, first sync downloads', () => {
  const base = { remoteExists: true, remoteUpdatedAt: 200,
    lastSyncAt: 100, dataUpdatedAt: 100 };
  assert.equal(planAutoSync(base), 'download');
  assert.equal(planAutoSync({ ...base, dataUpdatedAt: 150 }), 'merge-upload');
  assert.equal(planAutoSync({ ...base, remoteUpdatedAt: 100,
    dataUpdatedAt: 150 }), 'upload');
  assert.equal(planAutoSync({ ...base, remoteUpdatedAt: 100 }), 'none');
  // Fresh login session alone (no data edit) triggers upload.
  assert.equal(planAutoSync({ ...base, remoteUpdatedAt: 100,
    sessionUpdatedAt: 180 }), 'upload');
  assert.equal(planAutoSync({ ...base, sessionUpdatedAt: 180 }),
    'merge-upload');
  // First sync: established remote wins over starter accounts.
  assert.equal(planAutoSync({ remoteExists: true, remoteUpdatedAt: 200,
    lastSyncAt: 0, dataUpdatedAt: 999 }), 'download');
  // No remote file yet: local data uploads.
  assert.equal(planAutoSync({ remoteExists: false, remoteUpdatedAt: 0,
    lastSyncAt: 0, dataUpdatedAt: 999 }), 'upload');
});

test('sync status encode/parse roundtrip + legacy plain notice', () => {
  const text = encodeSyncStatus({
    device: 'android', deviceName: 'Pixel 9', direction: 'merge',
    nextRetryAt: 123456, notice: '已同步登录状态：G1',
  });
  assert.deepEqual(parseSyncStatus(text), {
    device: 'android', deviceName: 'Pixel 9', direction: 'merge',
    nextRetryAt: 123456, notice: '已同步登录状态：G1',
  });
  assert.deepEqual(parseSyncStatus('旧版纯文本通知'), { notice: '旧版纯文本通知' });
  assert.deepEqual(parseSyncStatus(''), {});
  assert.deepEqual(parseSyncStatus(undefined), {});
  assert.deepEqual(parseSyncStatus('sync-status:not-json'), {});
  // Clearing retry/device fields omits them.
  assert.deepEqual(parseSyncStatus(encodeSyncStatus({ nextRetryAt: 0 })), {});
});

test('normalizeNasAddress forgives paste variants, rejects junk', () => {
  assert.equal(normalizeNasAddress('http://yuanyiwei.top:18787'), 'http://yuanyiwei.top:18787');
  assert.equal(normalizeNasAddress('  yuanyiwei.top:18787\n'), 'http://yuanyiwei.top:18787');
  assert.equal(normalizeNasAddress('yuanyiwei.top'), 'http://yuanyiwei.top:18787');
  assert.equal(normalizeNasAddress('http://192.168.1.10:18787/'), 'http://192.168.1.10:18787');
  assert.equal(normalizeNasAddress('http://yuanyiwei.top:18787/sync'), 'http://yuanyiwei.top:18787');
  assert.equal(normalizeNasAddress('https://nas.example.com'), 'https://nas.example.com:18787');
  assert.equal(normalizeNasAddress(''), '');
  assert.equal(normalizeNasAddress('http://user:pass@yuanyiwei.top:18787'), '');
  assert.equal(normalizeNasAddress('http://yuanyiwei.top:18787/other'), '');
});

test('friendlySyncError is plain Chinese with a next step, never raw English', () => {
  assert.match(friendlySyncError({ status: 401, mode: 'nas-service' }), /访问令牌不正确/);
  assert.match(friendlySyncError({ status: 403, mode: 'webdav' }), /WebDAV 账号或密码不正确/);
  assert.match(friendlySyncError({ status: 0, raw: 'fetch failed' }), /连不上 NAS/);
  assert.match(friendlySyncError({ status: 0, raw: 'The operation was aborted' }), /超时/);
  assert.match(friendlySyncError({ status: 503 }), /重启 AI Pro 同步应用/);
  for (const status of [401, 404, 409, 412, 413, 429, 500, 418, 0]) {
    assert.match(friendlySyncError({ status }), /怎么办/);
  }
});


test('explicit export/import force: gates + newer-wins bypassed only', () => {
  // NAS sync: master gate and opt-in both required.
  assert.equal(shouldCollectSyncSession(
    { force: false, masterEnabled: true, optedIn: true }), true);
  assert.equal(shouldCollectSyncSession(
    { force: false, masterEnabled: false, optedIn: true }), false);
  assert.equal(shouldCollectSyncSession(
    { force: false, masterEnabled: true, optedIn: false }), false);
  // Explicit encrypted export: every account, gates bypassed.
  assert.equal(shouldCollectSyncSession(
    { force: true, masterEnabled: false, optedIn: false }), true);
  // NAS apply: gates + newer-wins.
  const base = { masterEnabled: true, optedIn: true,
    localUpdatedAt: 200, remoteUpdatedAt: 100 };
  assert.equal(shouldApplySyncSession({ ...base, force: false }), false);
  assert.equal(shouldApplySyncSession(
    { ...base, force: false, remoteUpdatedAt: 300 }), true);
  assert.equal(shouldApplySyncSession(
    { ...base, force: false, optedIn: false, remoteUpdatedAt: 300 }), false);
  assert.equal(shouldApplySyncSession(
    { ...base, force: false, masterEnabled: false, remoteUpdatedAt: 300 }),
    false);
  // Explicit import: restore even an older session, gates bypassed.
  assert.equal(shouldApplySyncSession(
    { ...base, force: true, masterEnabled: false, optedIn: false }), true);
});

test('encrypted export payload: sessions for ALL accounts roundtrip', () => {
  // Neither account opted into NAS login sync; explicit export
  // still carries both sessions inside the sync envelope so the
  // importing device (Android/desktop) restores login.
  const accounts = [
    { ...acct, id: 'a1', syncLoginState: false },
    { ...acct, id: 'a2', platform: 'muse', name: 'M1',
      url: 'https://muse.ai', syncLoginState: false },
  ];
  const payload = buildSyncPayload({
    accounts, prompts: [], notes: [], settings,
    device: 'windows', updatedAt: 999,
    sessions: [
      { accountId: 'a1', platform: 'gemini', updatedAt: 900,
        cookies: [cookie('SID', '.google.com')] },
      { accountId: 'a2', platform: 'muse', updatedAt: 901,
        cookies: [cookie('session', '.muse.ai')] },
    ],
  });
  assert.equal(payload.sessions.length, 2);
  const blob = encryptSyncJson(JSON.stringify(payload), 'backup-pass-123');
  assert.equal(isSyncEnvelope(blob), true);
  const parsed = parseSyncPayload(decryptSyncJson(blob, 'backup-pass-123'));
  assert.deepEqual(parsed.sessions.map((x) => x.accountId), ['a1', 'a2']);
  assert.equal(parsed.sessions[1].cookies[0].name, 'session');
  // Plain sync payload auto-detection (import), legacy config is not one.
  assert.equal(tryParseSyncPayload(JSON.stringify(payload)).sessions.length, 2);
  assert.equal(tryParseSyncPayload(JSON.stringify({
    version: 1, accounts: [acct], settings: {},
  })), null);
  assert.equal(tryParseSyncPayload('not json'), null);
  assert.equal(tryParseSyncPayload('{"syncVersion":2,"accounts":[]}'), null);
});

test('social accounts + fingerprint prefs roundtrip; clearing propagates', () => {
  const social = {
    ...acct, id: 's1', platform: 'whatsapp', name: 'WhatsApp 1',
    url: 'https://web.whatsapp.com', userAgentPreset: 'macos-chrome',
    language: 'en-US,en',
    customUserAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  };
  const payload = buildSyncPayload({
    accounts: [social], prompts: [], notes: [], settings,
    device: 'windows', updatedAt: 456,
  });
  const parsed = parseSyncPayload(JSON.stringify(payload));
  assert.equal(parsed.accounts[0].platform, 'whatsapp');
  assert.equal(parsed.accounts[0].userAgentPreset, 'macos-chrome');
  assert.equal(parsed.accounts[0].language, 'en-US,en');
  assert.match(parsed.accounts[0].customUserAgent, /Macintosh/);
  const merged = mergeSyncPayload(
    { accounts: [{ ...social, userAgentPreset: 'windows-chrome' }], prompts: [], notes: [] },
    parsed, (s) => ({ ...social, ...s }));
  assert.equal(merged.accounts[0].userAgentPreset, 'macos-chrome');
  // Cleared on the sending end (auto/'') clears locally too.
  const cleared = parseSyncPayload(JSON.stringify(buildSyncPayload({
    accounts: [{ ...social, userAgentPreset: undefined, language: undefined, customUserAgent: undefined }],
    prompts: [], notes: [], settings, device: 'macos', updatedAt: 789,
  })));
  const merged2 = mergeSyncPayload(
    { accounts: [social], prompts: [], notes: [] }, cleared,
    (s) => ({ ...social, ...s }));
  assert.equal(merged2.accounts[0].userAgentPreset, undefined);
  assert.equal(merged2.accounts[0].language, undefined);
  assert.equal(merged2.accounts[0].customUserAgent, undefined);
  // Old payload (no fingerprint keys) keeps local values; junk dropped.
  const legacy = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'android',
    accounts: [{ id: 's1', name: 'W', platform: 'telegram', url: '',
      userAgentPreset: 'android-webview', language: 'not a lang!',
      customUserAgent: 'Mozilla/5.0 (X11) Electron/33 AIPro/2.3.0' }],
    prompts: [], notebook: [], settings: {}, sessions: [],
  }));
  assert.equal(legacy.accounts[0].platform, 'telegram');
  assert.equal(legacy.accounts[0].url, 'https://web.telegram.org');
  assert.equal(legacy.accounts[0].userAgentPreset, undefined);
  assert.equal(legacy.accounts[0].language, '');
  assert.equal(legacy.accounts[0].customUserAgent, '');
});

test('first sync: login newer than remote merges, not overwritten', () => {
  // Starter accounts + established remote: download (existing).
  assert.equal(planAutoSync({ remoteExists: true, remoteUpdatedAt: 200,
    lastSyncAt: 0, dataUpdatedAt: 999 }), 'download');
  // Fresh login collected after the remote file was written.
  assert.equal(planAutoSync({ remoteExists: true, remoteUpdatedAt: 200,
    lastSyncAt: 0, dataUpdatedAt: 999, sessionUpdatedAt: 300 }),
    'merge-upload');
  // Session older than remote does not block the download.
  assert.equal(planAutoSync({ remoteExists: true, remoteUpdatedAt: 200,
    lastSyncAt: 0, dataUpdatedAt: 999, sessionUpdatedAt: 150 }),
    'download');
});

test('cookieWriteShape: __Host- stays host-only, __Secure- forces Secure', () => {
  assert.deepEqual(
    cookieWriteShape({ name: '__Host-session', domain: '.muse.ai',
      path: '/chat', secure: false }),
    { path: '/', secure: true });
  assert.deepEqual(
    cookieWriteShape({ name: '__Secure-token', domain: '.muse.ai',
      path: '/', secure: false }),
    { domain: '.muse.ai', path: '/', secure: true });
  assert.deepEqual(
    cookieWriteShape({ name: 'plain', domain: '.muse.ai',
      path: '/x', secure: false }),
    { domain: '.muse.ai', path: '/x', secure: false });
  assert.deepEqual(
    cookieWriteShape({ name: 'hostonly', domain: 'www.muse.ai' }),
    { path: '/', secure: false });
});
