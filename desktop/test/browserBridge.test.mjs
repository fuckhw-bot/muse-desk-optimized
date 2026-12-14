import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BrowserBridge,
  identityCodec,
  validateBridgePort,
  validateExtensionOrigin,
  generatePairingKey,
  constantTimeEq,
} from '../electron/browserBridge.ts';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aipro-bridge-'));
}

test('port + origin validation', () => {
  assert.equal(validateBridgePort(18791), 18791);
  assert.equal(validateBridgePort('8080'), 8080);
  assert.equal(validateBridgePort(80), null);
  assert.equal(validateBridgePort(70000), null);
  assert.equal(validateBridgePort('abc'), null);
  assert.equal(validateExtensionOrigin('chrome-extension://abcdefgh'), true);
  assert.equal(validateExtensionOrigin('edge-extension://abcdefgh/'), true);
  assert.equal(validateExtensionOrigin('https://evil.example'), false);
  assert.equal(validateExtensionOrigin(undefined), false);
  assert.match(generatePairingKey(), /^[0-9a-f]{48}$/);
  assert.equal(constantTimeEq('abc', 'abc'), true);
  assert.equal(constantTimeEq('abc', 'abd'), false);
  assert.equal(constantTimeEq('', ''), false);
});

test('bridge serves health, requires extension origin + pairing key', async () => {
  const dir = tmpDir();
  const bridge = new BrowserBridge(dir, identityCodec, () => [
    { id: 'a1', name: 'Muse 1', platform: 'muse' },
  ]);
  try {
    const st0 = bridge.ensurePairingKey();
    assert.equal(st0.hasPairingKey, true);
    const port = 20000 + Math.floor(Math.random() * 20000);
    const res = await bridge.update({ enabled: true, port });
    assert.equal(res.ok, true);
    assert.equal(res.status.running, true);

    const health = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).service, 'ai-pro-browser-bridge');

    // Non-extension origin cannot upgrade.
    await assert.rejects(
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/bridge`);
        ws.onopen = () => resolve();
        ws.onerror = () => reject(new Error('rejected'));
      })
    );

    // Extension origin + wrong key -> auth_error.
    const wrong = await rawWsAuth(port, 'wrong-key');
    assert.equal(wrong.type, 'auth_error');

    const ok = await rawWsAuth(port, st0.pairingKey, [
      { type: 'ping' },
      { type: 'list_accounts' },
      { type: 'start_chat', prompt: 'hi' },
    ]);
    assert.equal(ok.type, 'auth_ok');
    assert.equal(ok.accounts[0].name, 'Muse 1');
    assert.deepEqual(
      ok.replies.map((r) => r.type),
      ['pong', 'accounts_list', 'error']
    );
    assert.match(ok.replies[2].error, /尚未接入/);
    assert.equal(bridge.status().connectedClients >= 1, true);

    // Reset invalidates the old key.
    const st1 = await bridge.regeneratePairingKey();
    assert.notEqual(st1.pairingKey, st0.pairingKey);
    const stale = await rawWsAuth(port, st0.pairingKey);
    assert.equal(stale.type, 'auth_error');
  } finally {
    await bridge.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('prepareExtensionDir writes loadable MV3 extension without the key', () => {
  const dir = tmpDir();
  const bridge = new BrowserBridge(dir, identityCodec, () => []);
  const st = bridge.ensurePairingKey();
  const res = bridge.prepareExtensionDir();
  assert.equal(res.ok, true);
  const extDir = res.status.extensionDir;
  const manifest = JSON.parse(
    fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf-8')
  );
  assert.equal(manifest.manifest_version, 3);
  for (const f of ['background.js', 'options.html', 'options.js', 'popup.html', 'README.txt']) {
    const content = fs.readFileSync(path.join(extDir, f), 'utf-8');
    assert.ok(content.length > 0, f);
    assert.ok(!content.includes(st.pairingKey), `${f} must not embed key`);
  }
  assert.match(
    fs.readFileSync(path.join(extDir, 'README.txt'), 'utf-8'),
    /chrome:\/\/extensions/
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Minimal masked WS client speaking just enough RFC6455 for the test. */
async function rawWsAuth(port, token, followUps = []) {
  const net = await import('node:net');
  const crypto = await import('node:crypto');
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    const key = crypto.randomBytes(16).toString('base64');
    let buf = Buffer.alloc(0);
    let upgraded = false;
    const messages = [];
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('ws test timeout'));
    }, 5000);
    const send = (obj) => {
      const payload = Buffer.from(JSON.stringify(obj));
      const mask = crypto.randomBytes(4);
      const masked = Buffer.from(payload);
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
      const header =
        payload.length < 126
          ? Buffer.from([0x81, 0x80 | payload.length])
          : Buffer.from([0x81, 0x80 | 126, payload.length >> 8, payload.length & 0xff]);
      socket.write(Buffer.concat([header, mask, masked]));
    };
    socket.on('connect', () => {
      socket.write(
        `GET /bridge HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\n` +
          `Connection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n` +
          'Origin: chrome-extension://testextensionid\r\n\r\n'
      );
    });
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx < 0) return;
        assert.match(buf.subarray(0, idx).toString(), /101/);
        buf = buf.subarray(idx + 4);
        upgraded = true;
        send({ type: 'auth', token });
      }
      for (;;) {
        if (buf.length < 2) return;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        }
        if (buf.length < off + len) return;
        const payload = buf.subarray(off, off + len).toString();
        buf = buf.subarray(off + len);
        messages.push(JSON.parse(payload));
        if (messages.length === 1 && messages[0].type === 'auth_ok') {
          for (const m of followUps) send(m);
          if (followUps.length === 0) {
            clearTimeout(timer);
            socket.destroy();
            resolve({ ...messages[0], replies: [] });
            return;
          }
        }
        if (
          messages[0].type === 'auth_error' ||
          messages.length === 1 + followUps.length
        ) {
          clearTimeout(timer);
          const [first, ...replies] = messages;
          socket.destroy();
          resolve({ ...first, replies });
          return;
        }
      }
    });
    socket.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
