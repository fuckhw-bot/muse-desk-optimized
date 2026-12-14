import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ImChannelStore, validateWechatBaseUrl } from '../electron/imChannel.ts';
import { identityCodec } from '../electron/browserBridge.ts';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aipro-im-'));
}

test('wechat base url validation', () => {
  assert.deepEqual(validateWechatBaseUrl(''), { ok: true, url: '' });
  assert.equal(validateWechatBaseUrl('https://ilink.example.com/').url, 'https://ilink.example.com');
  assert.equal(validateWechatBaseUrl('http://ilink.example.com').ok, false);
  assert.equal(validateWechatBaseUrl('https://127.0.0.1:8443').ok, false);
  assert.equal(validateWechatBaseUrl('https://192.168.1.5').ok, false);
  assert.equal(validateWechatBaseUrl('https://user:pass@ilink.example.com').ok, false);
});

test('add/list/remove with honest not-connected state, secrets hidden', () => {
  const dir = tmpDir();
  const store = new ImChannelStore(dir, identityCodec);

  const wx = store.add({
    kind: 'wechat-ilink',
    name: '我的微信',
    wechatBaseUrl: 'https://ilink.example.com',
    wechatBotToken: 'secret-token-123',
  });
  assert.equal(wx.ok, true);
  assert.equal(wx.channel.connected, false);
  assert.match(wx.channel.stateLabel, /未连接/);
  assert.equal(wx.channel.hasWechatBotToken, true);
  assert.ok(!JSON.stringify(wx.channel).includes('secret-token-123'));
  // Stored file must not contain the plaintext secret either.
  const raw = fs.readFileSync(path.join(dir, 'im-channels.json'), 'utf-8');
  assert.ok(!raw.includes('secret-token-123'));

  const qq = store.add({ kind: 'qq-bot', qqAppId: '102000001' });
  assert.equal(qq.ok, true);
  assert.deepEqual(qq.channel.missingFields, ['ClientSecret']);
  assert.equal(store.list().length, 2);

  // Reload from disk keeps entries.
  const reopened = new ImChannelStore(dir, identityCodec);
  assert.equal(reopened.list().length, 2);

  // Update keeps secret when blank, clears on request.
  const upd = reopened.update(wx.channel.id, { enabled: false });
  assert.equal(upd.channel.hasWechatBotToken, true);
  assert.equal(upd.channel.stateLabel, '未启用');
  const cleared = reopened.update(wx.channel.id, { clearWechatBotToken: true });
  assert.equal(cleared.channel.hasWechatBotToken, false);

  assert.equal(reopened.remove(qq.channel.id).ok, true);
  assert.equal(reopened.remove('nope').ok, false);
  assert.equal(reopened.list().length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
