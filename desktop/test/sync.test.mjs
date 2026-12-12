import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSyncJson, decryptSyncJson, isSyncEnvelope } from '../electron/configCrypto.ts';
import {
  buildSyncPayload, parseSyncPayload, mergeSyncPayload, legacyConfigToSyncPayload,
  parseSyncSessions, shouldApplySession, canonicalSessionCookies,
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
    ['id', 'name', 'note', 'pinned', 'platform', 'syncLoginState', 'tags', 'url']);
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
  assert.equal(parseQuotaPayload('{"percentUsed":150}'), null);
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
