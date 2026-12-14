import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  parseUpstreamProxy,
  needsLocalBridge,
  resolveLocalHttpProxy,
  closeAllProxyBridges,
  isLocalProxyBridgeAlive,
  isTransientAcceptError,
} from '../electron/proxyBridge.ts';

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

/** Minimal SOCKS5 server with user/pass auth, echoes target back. */
function fakeSocks5(expectedUser, expectedPass, seen) {
  return net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    let stage = 0;
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 0 && buf.length >= 2 + buf[1]) {
        seen.methods = [...buf.subarray(2, 2 + buf[1])];
        buf = buf.subarray(2 + buf[1]);
        stage = 1;
        sock.write(Buffer.from([5, 2])); // choose user/pass
      }
      if (stage === 1 && buf.length >= 2) {
        const ulen = buf[1];
        if (buf.length < 2 + ulen + 1) return;
        const plen = buf[2 + ulen];
        if (buf.length < 3 + ulen + plen) return;
        seen.user = buf.subarray(2, 2 + ulen).toString();
        seen.pass = buf.subarray(3 + ulen, 3 + ulen + plen).toString();
        buf = buf.subarray(3 + ulen + plen);
        stage = 2;
        sock.write(Buffer.from([1,
          seen.user === expectedUser && seen.pass === expectedPass
            ? 0 : 1]));
      }
      if (stage === 2 && buf.length >= 4) {
        const atyp = buf[3];
        let host; let off;
        if (atyp === 3) {
          const len = buf[4];
          if (buf.length < 5 + len + 2) return;
          host = buf.subarray(5, 5 + len).toString();
          off = 5 + len;
        } else if (atyp === 1) {
          if (buf.length < 10) return;
          host = [...buf.subarray(4, 8)].join('.');
          off = 8;
        } else return;
        const port = buf.readUInt16BE(off);
        seen.target = `${host}:${port}`;
        stage = 3;
        // success, bound 127.0.0.1:0
        sock.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]));
        const rest = buf.subarray(off + 2);
        if (rest.length) sock.write(rest); // echo tunnel payload
        sock.on('data', (d) => sock.write(d));
      }
    });
  });
}

test('proxy parse + needsLocalBridge (diehao)', () => {
  assert.equal(needsLocalBridge(parseUpstreamProxy(
    'http://127.0.0.1:7890')), false);
  assert.equal(needsLocalBridge(parseUpstreamProxy(
    'http://u:p@127.0.0.1:7890')), true);
  assert.equal(needsLocalBridge(parseUpstreamProxy(
    'https://127.0.0.1:8443')), true);
  assert.equal(needsLocalBridge(parseUpstreamProxy(
    'socks5h://127.0.0.1:1080')), true);
  assert.equal(parseUpstreamProxy('ftp://x:21'), null);
  const p = parseUpstreamProxy('socks5://user:p%40ss@h.example:1080');
  assert.equal(p.username, 'user');
  assert.equal(p.password, 'p@ss');
});

test('bridge: CONNECT through authed SOCKS5 upstream', async () => {
  const seen = {};
  const socks = fakeSocks5('user', 'p@ss', seen);
  const socksPort = await listen(socks);
  try {
    const local = await resolveLocalHttpProxy(
      `socks5://user:p%40ss@127.0.0.1:${socksPort}`);
    const bridgePort = Number(new URL(local).port);
    const reply = await new Promise((resolve, reject) => {
      const c = net.connect(bridgePort, '127.0.0.1', () => {
        c.write('CONNECT muse.ai:443 HTTP/1.1\r\n'
          + 'Host: muse.ai:443\r\n\r\n');
      });
      let data = '';
      c.on('data', (d) => {
        data += d.toString();
        if (data.includes('200 Connection Established')
            && !data.includes('ping')) {
          c.write('ping');
        } else if (data.includes('ping')) {
          c.destroy();
          resolve(data);
        }
      });
      c.on('error', reject);
      setTimeout(() => reject(new Error('timeout: ' + data)), 5000);
    });
    assert.match(reply, /200 Connection Established/);
    assert.equal(seen.user, 'user');
    assert.equal(seen.pass, 'p@ss');
    assert.equal(seen.target, 'muse.ai:443'); // domain = remote DNS
  } finally {
    closeAllProxyBridges();
    socks.close();
  }
});

test('bridge: CONNECT through authed HTTP upstream', async () => {
  const seen = {};
  const upstream = net.createServer((sock) => {
    let buf = '';
    sock.on('data', (d) => {
      buf += d.toString();
      if (buf.includes('\r\n\r\n') && !seen.head) {
        seen.head = buf;
        sock.write('HTTP/1.1 200 OK\r\n\r\n');
        sock.on('data', (x) => sock.write(x));
      }
    });
  });
  const upPort = await listen(upstream);
  try {
    const local = await resolveLocalHttpProxy(
      `http://u:p@127.0.0.1:${upPort}`);
    const bridgePort = Number(new URL(local).port);
    await new Promise((resolve, reject) => {
      const c = net.connect(bridgePort, '127.0.0.1', () => {
        c.write('CONNECT app.hark.com:443 HTTP/1.1\r\n\r\n');
      });
      let data = '';
      c.on('data', (d) => {
        data += d.toString();
        if (data.includes('200')) { c.destroy(); resolve(); }
      });
      c.on('error', reject);
      setTimeout(() => reject(new Error('timeout')), 5000);
    });
    assert.match(seen.head, /^CONNECT app\.hark\.com:443 /);
    assert.match(seen.head, /Proxy-Authorization: Basic dTpw/);
  } finally {
    closeAllProxyBridges();
    upstream.close();
  }
});

test('transient accept errors (diehao v0.8.0 proxy_bridge)', () => {
  for (const code of ['EMFILE', 'ENFILE', 'ECONNABORTED',
    'ECONNRESET', 'ETIMEDOUT', 'EAGAIN', 'EINTR', 'ENOBUFS',
    'ENOMEM']) {
    assert.equal(isTransientAcceptError({ code }), true, code);
  }
  assert.equal(isTransientAcceptError({ code: 'EADDRINUSE' }), false);
  assert.equal(isTransientAcceptError(new Error('x')), false);
  assert.equal(isTransientAcceptError(null), false);
});

test('bridge alive flag: LRU-evicted bridge is recreated', async () => {
  try {
    const first = 'socks5://127.0.0.1:21001';
    const local1 = await resolveLocalHttpProxy(first);
    assert.equal(isLocalProxyBridgeAlive(first), true);
    // Concurrent resolves share one bridge.
    const [a, b] = await Promise.all([
      resolveLocalHttpProxy(first), resolveLocalHttpProxy(first)]);
    assert.equal(a, local1);
    assert.equal(b, local1);
    // Fill past the 48-entry cap: the oldest bridge is evicted
    // and must report not-alive so callers re-apply proxyRules
    // instead of pointing at a dead port (quota via dead bridge).
    for (let i = 0; i < 48; i++) {
      await resolveLocalHttpProxy(`socks5://127.0.0.1:${21100 + i}`);
    }
    assert.equal(isLocalProxyBridgeAlive(first), false);
    const local2 = await resolveLocalHttpProxy(first);
    assert.equal(isLocalProxyBridgeAlive(first), true);
    assert.match(local2, /^http:\/\/127\.0\.0\.1:\d+$/);
  } finally {
    closeAllProxyBridges();
  }
  assert.equal(
    isLocalProxyBridgeAlive('socks5://127.0.0.1:21001'), false);
});
