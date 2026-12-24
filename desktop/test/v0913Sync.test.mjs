import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  sniffMediaMime, resolveMediaMime, classifyMediaUrl,
} from '../src/lib/mediaSniff.ts';
import { relayMediaNote, relayMediaSummary } from '../src/lib/groupRound.ts';
import { looksLikeFileDownload } from '../src/lib/downloadUrl.ts';
import { parseCookies } from '../src/lib/parsers.ts';
import {
  proxyBridgeKey, resolveLocalHttpProxy, closeAllProxyBridges,
  setPreProxyResolver, getRecentRouteLabel,
} from '../electron/proxyBridge.ts';

test('media magic sniff fills generic mime only', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
  assert.equal(sniffMediaMime(png), 'image/png');
  assert.equal(resolveMediaMime('application/octet-stream', png), 'image/png');
  assert.equal(resolveMediaMime('', png), 'image/png');
  // trustworthy declaration is never overridden
  assert.equal(resolveMediaMime('image/webp', png), 'image/webp');
  const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70,
    0x69, 0x73, 0x6f, 0x6d]);
  assert.equal(sniffMediaMime(mp4), 'video/mp4');
  assert.equal(sniffMediaMime(new Uint8Array([1, 2, 3, 4])), null);
});

test('media url classification: .image and mime_type hints', () => {
  assert.equal(classifyMediaUrl('https://cdn.example.com/a.image'), 'image');
  assert.equal(classifyMediaUrl('https://x.example.com/v?mime_type=video'), 'video');
  assert.equal(classifyMediaUrl('https://x.example.com/a.mp4'), 'video');
  assert.equal(classifyMediaUrl('https://x.example.com/page'), 'file');
  assert.equal(looksLikeFileDownload('https://cdn.example.com/a.image'), true);
  assert.equal(looksLikeFileDownload('https://x.example.com/v?mime_type=video'), true);
});

test('relay media summary tags kind', () => {
  assert.equal(relayMediaSummary('done cat.mp4 cover.png'),
    'cat.mp4 (video), cover.png (image)');
  assert.match(relayMediaNote('done cat.mp4'), /cat\.mp4 \(video\)/);
});

test('batch cookie alias----...----JSON unwraps', () => {
  const json = JSON.stringify([
    { name: 'session', value: 'abc', domain: '.muse.ai', path: '/' },
  ]);
  const r = parseCookies(`alias----secret----${json}`, ['.muse.ai'], 'muse.ai');
  assert.equal(r.cookies.length, 1);
  assert.equal(r.cookies[0].name, 'session');
});

test('proxy bridge key separates relay/skip routes', () => {
  const a = proxyBridgeKey('socks5://h:1080');
  const b = proxyBridgeKey('socks5://h:1080', { skipSystemProxy: true });
  const c = proxyBridgeKey('socks5://h:1080', { relayUrl: 'http://r:7890' });
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.notEqual(b, c);
});

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

/** HTTP CONNECT proxy that tunnels to the requested target. */
function fakeConnectProxy(seen) {
  return net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      if (seen.tunneled) return;
      buf = Buffer.concat([buf, chunk]);
      const head = buf.toString('latin1');
      const end = head.indexOf('\r\n\r\n');
      if (end < 0) return;
      const m = head.match(/CONNECT ([^ ]+) HTTP/);
      seen.target = m?.[1];
      const [host, port] = (m?.[1] ?? '').split(':');
      const upstream = net.connect(Number(port), host, () => {
        seen.tunneled = true;
        sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        const rest = buf.subarray(end + 4);
        if (rest.length) upstream.write(rest);
        sock.pipe(upstream);
        upstream.pipe(sock);
      });
      upstream.on('error', () => sock.destroy());
    });
    sock.on('error', () => {});
  });
}

test('relay chains relay -> landing -> target, fail-closed on bad relay', async () => {
  const targetSeen = {};
  const target = net.createServer((sock) => {
    sock.on('data', (d) => { targetSeen.data = d.toString(); sock.end('hello'); });
  });
  const targetPort = await listen(target);
  const landingSeen = {};
  const landing = fakeConnectProxy(landingSeen);
  const landingPort = await listen(landing);
  const relaySeen = {};
  const relay = fakeConnectProxy(relaySeen);
  const relayPort = await listen(relay);
  try {
    const local = await resolveLocalHttpProxy(
      `http://127.0.0.1:${landingPort}`,
      { relayUrl: `http://127.0.0.1:${relayPort}` });
    const port = Number(new URL(local).port);
    const reply = await new Promise((resolve, reject) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write(`CONNECT 127.0.0.1:${targetPort} HTTP/1.1\r\n`
          + `Host: 127.0.0.1:${targetPort}\r\n\r\n`);
      });
      let buf = '';
      sock.on('data', (d) => {
        buf += d.toString();
        if (buf.includes('200') && !buf.includes('ping')) sock.write('ping');
        if (buf.includes('hello')) { sock.end(); resolve(buf); }
      });
      sock.on('error', reject);
      setTimeout(() => reject(new Error(`timeout: ${buf}`)), 5000);
    });
    assert.match(reply, /hello/);
    assert.equal(relaySeen.target, `127.0.0.1:${landingPort}`);
    assert.equal(landingSeen.target, `127.0.0.1:${targetPort}`);
    assert.match(
      getRecentRouteLabel(`http://127.0.0.1:${landingPort}`,
        { relayUrl: `http://127.0.0.1:${relayPort}` }) ?? '',
      /前置代理/);
    await assert.rejects(
      resolveLocalHttpProxy(`http://127.0.0.1:${landingPort}`,
        { relayUrl: 'vless://uuid@example.com:443' }),
      /前置代理地址格式不支持/);
  } finally {
    closeAllProxyBridges();
    target.close(); landing.close(); relay.close();
  }
});

test('skipSystemProxy dials landing directly', async () => {
  let resolverCalled = false;
  setPreProxyResolver(() => { resolverCalled = true; return 'http://127.0.0.1:1'; });
  const landingSeen = {};
  const landing = fakeConnectProxy(landingSeen);
  const landingPort = await listen(landing);
  const target = net.createServer((sock) => {
    sock.on('data', () => sock.end('hi'));
  });
  const targetPort = await listen(target);
  try {
    const local = await resolveLocalHttpProxy(
      `socks5://127.0.0.1:${landingPort}`, { skipSystemProxy: true });
    const port = Number(new URL(local).port);
    // Landing here speaks HTTP CONNECT, not SOCKS5: the bridge will
    // fail the SOCKS handshake — what matters is the system-proxy
    // resolver was never consulted (direct dial).
    await new Promise((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write(`CONNECT 127.0.0.1:${targetPort} HTTP/1.1\r\n\r\n`);
      });
      sock.on('data', () => {});
      sock.on('close', resolve);
      sock.on('error', resolve);
      setTimeout(() => { sock.destroy(); resolve(); }, 3000);
    });
    assert.equal(resolverCalled, false);
  } finally {
    setPreProxyResolver(null);
    closeAllProxyBridges();
    landing.close(); target.close();
  }
});
