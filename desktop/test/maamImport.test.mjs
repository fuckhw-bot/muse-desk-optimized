import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  decryptMaamBundle,
  encryptMaamBundle,
  isMaamEnvelope,
  isMaamPlainPayload,
  mapMaamPayload,
  parseMaamPlain,
} from '../electron/maamImport.ts';

/** Synthetic 叠号 payload in the upstream SyncBundlePayload shape. */
function fixturePayload() {
  return {
    schemaVersion: 1,
    exportedAtMs: 1700000000000,
    sourcePlatform: 'macos',
    accounts: [
      {
        providerId: 'muse',
        uuid: '11111111-1111-4111-8111-111111111111',
        alias: 'work@example.com',
        createdAtMs: 1700000000000,
        proxyUrl: 'socks5://127.0.0.1:1080',
        timezone: 'America/New_York',
        avatarUrl: 'https://example.com/a.png',
        quotaText: '剩余 80%',
        authState: 'authenticated',
      },
      {
        providerId: 'xiaodou',
        uuid: '22222222-2222-4222-8222-222222222222',
        alias: '豆包小号',
        createdAtMs: 1700000001000,
        proxyPoolId: 'pool-1',
        authState: 'authenticated',
      },
      {
        providerId: 'custom-mytool',
        uuid: '33333333-3333-4333-8333-333333333333',
        alias: 'MyTool',
        createdAtMs: 1700000002000,
        authState: 'unknown',
      },
      {
        providerId: 'api',
        uuid: '44444444-4444-4444-8444-444444444444',
        alias: 'API agent',
        createdAtMs: 1700000003000,
        authState: 'unknown',
      },
    ],
    accountCookies: {
      'muse:11111111-1111-4111-8111-111111111111': [
        {
          name: 'sid', value: 'secret-val', domain: '.muse.ai', path: '/',
          secure: true, httpOnly: true, sameSite: 'lax', maxAgeSecs: 3600,
        },
        {
          name: 'evil', value: 'x', domain: '.evil.example.com', path: '/',
          secure: true, httpOnly: false, sameSite: null, maxAgeSecs: null,
        },
      ],
      'xiaodou:22222222-2222-4222-8222-222222222222': [
        {
          name: 'sessionid', value: 'db-val', domain: '.doubao.com',
          path: '/', secure: true, httpOnly: true, sameSite: 'none',
          maxAgeSecs: null,
        },
      ],
    },
    groupChats: [
      {
        id: 'group-1',
        name: '讨论组',
        members: [
          { providerId: 'muse', uuid: '11111111-1111-4111-8111-111111111111' },
          { providerId: 'xiaodou', uuid: '22222222-2222-4222-8222-222222222222' },
        ],
        createdAtMs: 1700000004000,
        sharedContext: '共享背景',
        memberRoles: [
          {
            member: { providerId: 'muse', uuid: '11111111-1111-4111-8111-111111111111' },
            role: '审查者',
          },
        ],
        messages: [
          { id: 'm1', role: 'user', senderName: '', content: '大家好', createdAtMs: 1 },
          {
            id: 'm2', role: 'assistant', senderName: 'work@example.com',
            content: '你好', createdAtMs: 2,
          },
        ],
      },
    ],
    externalAgents: [
      { id: 'ext-1', kind: 'openai_api', name: 'x', apiKey: 'sk-secret' },
    ],
    customProviders: [
      {
        id: 'custom-mytool', name: 'MyTool', shortName: 'MT',
        entryUrl: 'https://mytool.example.com/chat',
        allowedHosts: ['mytool.example.com'], createdAtMs: 1,
      },
    ],
    promptTemplates: [
      { id: 'builtin-sum', shortcut: 'sum', title: '总结', content: '总结：\n' },
    ],
    notes: [
      {
        id: 'note-1', title: '备忘', content: '内容', tags: ['工作'],
        pinned: true, createdAtMs: 10, updatedAtMs: 20,
      },
    ],
    proxyPools: [
      {
        id: 'pool-1', name: '池1',
        proxies: ['vmess://bad-node', 'http://user:pass@proxy.example.com:8080'],
        subscriptionNodes: [],
        updatedAtMs: 1700000000000,
      },
    ],
    providerOrder: ['muse', 'xiaodou'],
  };
}

/** Build a .maam envelope independently, straight from the spec. */
function specEncrypt(payload, passphrase) {
  const salt = Buffer.from('0123456789abcdef');
  const nonce = Buffer.from('0123456789ab');
  const key = crypto.pbkdf2Sync(passphrase.trim(), salt, 120_000, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf-8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return JSON.stringify({
    magic: 'MAAM_SYNC',
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: 120_000,
    cipher: 'aes-256-gcm',
    saltB64: salt.toString('base64'),
    nonceB64: nonce.toString('base64'),
    ciphertextB64: data.toString('base64'),
    createdAtMs: payload.exportedAtMs,
    sourcePlatform: payload.sourcePlatform,
    accountCount: payload.accounts.length,
  });
}

test('maam envelope detection', () => {
  const env = specEncrypt(fixturePayload(), 'pass1234');
  assert.equal(isMaamEnvelope(env), true);
  assert.equal(isMaamEnvelope('{"accounts":[]}'), false);
  assert.equal(isMaamPlainPayload(JSON.stringify(fixturePayload())), true);
});

test('maam decrypt matches upstream spec fixture', async () => {
  const payload = fixturePayload();
  const env = specEncrypt(payload, 'pass1234');
  const dec = await decryptMaamBundle(env, '  pass1234  ');
  assert.equal(dec.accounts.length, 4);
  assert.equal(dec.accounts[0].alias, 'work@example.com');
  assert.equal(
    dec.accountCookies['muse:11111111-1111-4111-8111-111111111111'][0].value,
    'secret-val'
  );
});

test('maam encrypt/decrypt roundtrip and wrong passphrase', async () => {
  const env = await encryptMaamBundle(fixturePayload(), 'correct horse');
  const dec = await decryptMaamBundle(env, 'correct horse');
  assert.equal(dec.groupChats[0].name, '讨论组');
  await assert.rejects(
    decryptMaamBundle(env, 'wrong999'), /口令错误/);
  await assert.rejects(decryptMaamBundle(env, 'abc'), /至少需要 4/);
});

test('maam mapping: accounts, proxy, cookies, groups, notes, prompts', () => {
  const mapped = mapMaamPayload(fixturePayload(), 1700000100000);
  assert.equal(mapped.accounts.length, 3);
  assert.equal(mapped.skippedAccounts, 1); // api external agent
  const [muse, doubao, custom] = mapped.accounts;
  assert.equal(muse.id, 'maam-muse-11111111-1111-4111-8111-111111111111');
  assert.equal(muse.platform, 'muse');
  assert.equal(muse.name, 'work@example.com');
  assert.equal(muse.proxyUrl, 'socks5://127.0.0.1:1080');
  assert.equal(muse.quotaLabel, '剩余 80%');
  assert.match(muse.memo, /America\/New_York/);
  assert.equal(doubao.platform, 'doubao');
  assert.equal(doubao.url, 'https://www.doubao.com');
  // pool: vmess skipped, http node applied
  assert.equal(doubao.proxyUrl, 'http://user:pass@proxy.example.com:8080');
  assert.equal(mapped.proxiesApplied, 2);
  assert.equal(mapped.unsupportedProxies, 1);
  assert.equal(custom.platform, 'custom');
  assert.equal(custom.url, 'https://mytool.example.com/chat');

  const museCookies = mapped.cookiesByAccountId[muse.id];
  assert.equal(museCookies.length, 1); // evil-domain cookie filtered
  assert.equal(museCookies[0].name, 'sid');
  assert.equal(museCookies[0].sameSite, 'lax');
  assert.equal(museCookies[0].expirationDate, 1700000100 + 3600);
  assert.equal(mapped.skippedCookies, 1);
  const doubaoCookies = mapped.cookiesByAccountId[doubao.id];
  assert.equal(doubaoCookies[0].sameSite, 'no_restriction');

  assert.equal(mapped.groupsImported, 1);
  const groupNote = mapped.notes.find((n) => n.id === 'maam-group-group-1');
  assert.ok(groupNote);
  assert.match(groupNote.title, /群聊导入：讨论组/);
  assert.match(groupNote.body, /work@example\.com、豆包小号/);
  assert.match(groupNote.body, /审查者/);
  assert.match(groupNote.body, /大家好/);
  const note = mapped.notes.find((n) => n.id === 'maam-note-note-1');
  assert.equal(note.pinned, true);
  assert.deepEqual(note.tags, ['叠号导入', '工作']);
  assert.equal(mapped.prompts.length, 1);
  assert.equal(mapped.prompts[0].body, '总结：\n');
  assert.ok(mapped.warnings.some((w) => w.includes('未导入')));
  // API key material never leaks into mapped output
  assert.equal(JSON.stringify(mapped).includes('sk-secret'), false);
});

test('maam plain export parse + mapping (accounts.json shape)', () => {
  const plain = JSON.stringify({
    version: 1,
    accounts: [
      {
        providerId: 'hark', uuid: 'u-1', alias: 'Hark 号',
        createdAtMs: 5, authState: 'authenticated',
      },
      {
        providerId: 'dot', uuid: 'u-2', alias: 'Dot 号',
        createdAtMs: 6, authState: 'unknown',
      },
      {
        providerId: 'cue', uuid: 'u-3', alias: 'Cue 号',
        createdAtMs: 7, authState: 'unknown',
      },
    ],
    groupChats: [],
    proxyPools: [],
    customProviders: [],
  });
  const mapped = mapMaamPayload(parseMaamPlain(plain), 1000);
  assert.deepEqual(
    mapped.accounts.map((a) => [a.platform, a.url]),
    [
      ['hark', 'https://hark.com'],
      ['chatgpt', 'https://chatgpt.com/dots'],
      ['custom', 'https://cue.im'],
    ]
  );
  assert.throws(() => parseMaamPlain('{"nope":1}'), /accounts/);
});
