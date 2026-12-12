import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaRemainingPercent, quotaAlertLevel } from '../src/lib/quota.ts';
import { accountHealth, summarizeHealth } from '../src/lib/health.ts';
import { buildSyncPayload, parseSyncPayload, mergeSyncPayload } from '../src/lib/syncPayload.ts';
import { mapMaamPayload } from '../electron/maamImport.ts';

test('quota alert: percent, fraction, used, exhausted', () => {
  assert.equal(quotaRemainingPercent('剩余 18%（已用 82%）'), 18);
  assert.equal(quotaRemainingPercent('剩余 3/20'), 15);
  assert.equal(quotaRemainingPercent('已用 90%'), 10);
  assert.equal(quotaRemainingPercent('已用尽'), 0);
  assert.equal(quotaRemainingPercent('剩余 2 条'), null);
  assert.equal(quotaAlertLevel('剩余 20%'), 'low');
  assert.equal(quotaAlertLevel('剩余 21%'), null);
  assert.equal(quotaAlertLevel('已用尽'), 'exhausted');
});

const acct = (patch = {}) => ({
  id: 'a1', platform: 'muse', name: 'A', url: 'https://muse.ai',
  color: 'sky', avatarText: 'A', note: '', pinned: false, proxyUrl: '',
  zoomFactor: 1, muted: false, createdAt: 1, quotaLabel: '剩余 80%',
  quotaCheckedAt: 1000, ...patch,
});
const rt = (patch = {}) => ({
  status: 'active', currentUrl: '', pageTitle: '', canGoBack: false,
  canGoForward: false, hasUnread: false, lastActiveAt: 0, tabs: [],
  activeTabId: null, authExpired: false, profileSyncState: 'synced',
  quotaLabel: '剩余 80%', quotaCheckedAt: 1000, ...patch,
});

test('health: ok / low quota / not logged in / google block', () => {
  assert.equal(accountHealth(acct(), rt(), 2000).level, 'ok');
  const low = accountHealth(acct(), rt({ quotaLabel: '剩余 10%' }), 2000);
  assert.equal(low.level, 'warn');
  assert.match(low.issues.join(), /额度偏低/);
  const out = accountHealth(acct(), rt({ profileSyncState: 'not_logged_in' }), 2000);
  assert.equal(out.level, 'error');
  assert.equal(out.action, 'repair-login');
  const blocked = accountHealth(acct(), rt({ googleLoginBlocked: { at: 1, loginUrl: 'x' } }), 2000);
  assert.equal(blocked.action, 'import-cookie');
  assert.match(summarizeHealth([low, out]).text, /需修复/);
});

test('sync: avatar + quota travel, newer quota wins, custom avatar kept', () => {
  const payload = buildSyncPayload({
    accounts: [acct({ avatarUrl: 'https://e.com/a.png', syncLoginState: true })],
    prompts: [], notes: [], settings: {}, device: 'windows', updatedAt: 5000,
    sessions: [],
  });
  assert.equal(payload.accounts[0].quotaLabel, '剩余 80%');
  assert.equal(payload.accounts[0].avatarUrl, 'https://e.com/a.png');
  const parsed = parseSyncPayload(JSON.stringify(payload));
  const local = { accounts: [acct({ quotaLabel: '剩余 50%', quotaCheckedAt: 500 })], prompts: [], notes: [] };
  const merged = mergeSyncPayload(local, parsed, (s) => acct({ id: s.id }));
  assert.equal(merged.accounts[0].quotaLabel, '剩余 80%');
  assert.equal(merged.accounts[0].avatarUrl, 'https://e.com/a.png');
  // Older remote quota must not overwrite fresher local reading.
  const stale = parseSyncPayload(JSON.stringify({
    ...payload, accounts: [{ ...payload.accounts[0], quotaLabel: '剩余 5%', quotaCheckedAt: 100 }],
  }));
  const kept = mergeSyncPayload(
    { accounts: [acct({ customAvatar: true, avatarUrl: 'https://e.com/mine.png' })], prompts: [], notes: [] },
    stale, (s) => acct({ id: s.id }));
  assert.equal(kept.accounts[0].quotaLabel, '剩余 80%');
  assert.equal(kept.accounts[0].avatarUrl, 'https://e.com/mine.png');
  // quotaText alias from other ends parses.
  const alias = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'android',
    accounts: [{ id: 'x', name: 'X', platform: 'hark', quotaText: '剩余 66%', quotaCheckedAt: 9 }],
  }));
  assert.equal(alias.accounts[0].quotaLabel, '剩余 66%');
});

test('imported identity: displayName/avatar aliases, no source tag', () => {
  const mapped = mapMaamPayload({
    accounts: [{
      providerId: 'hark', uuid: 'u1', display_name: '小明',
      avatar: 'https://e.com/me.png', tags: ['叠号导入', '工作'],
    }],
  }, 1000);
  assert.equal(mapped.accounts[0].name, '小明');
  assert.equal(mapped.accounts[0].avatarUrl, 'https://e.com/me.png');
  assert.equal(mapped.accounts[0].profileNameConfidence, 90);
  assert.deepEqual(mapped.accounts[0].tags, ['工作']);
});
