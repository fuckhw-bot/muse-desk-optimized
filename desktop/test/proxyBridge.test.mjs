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
  takeRecentBridgeError,
  setPreProxyResolver,
  getRecentRouteLabel,
  decidePreProxy,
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

// ------------------------------------------------ v0.9.6-equivalent:
// bridge error memory + system pre-proxy chaining for SOCKS5.

/** CONNECT via a bridge; resolves {data} when the socket closes
 *  or after `until` appears in the reply (then sends `then`). */
function connectViaBridge(bridgePort, target, { until, then } = {}) {
  return new Promise((resolve, reject) => {
    const c = net.connect(bridgePort, '127.0.0.1', () => {
      c.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`);
    });
    let data = '';
    let sent = false;
    const timer = setTimeout(() => {
      c.destroy();
      reject(new Error('timeout: ' + data));
    }, 5000);
    c.on('data', (d) => {
      data += d.toString();
      if (until && !sent && data.includes(until)) {
        sent = true;
        if (then) c.write(then);
        else { clearTimeout(timer); c.destroy(); resolve({ data }); }
      } else if (then && sent && data.includes(then)) {
        clearTimeout(timer);
        c.destroy();
        resolve({ data });
      }
    });
    c.on('error', () => { /* close follows; data is the verdict */ });
    c.on('close', () => {
      clearTimeout(timer);
      resolve({ data });
    });
  });
}

function trackSockets(server) {
  const sockets = new Set();
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  return () => { for (const s of sockets) s.destroy(); };
}

/** HTTP CONNECT pre-proxy that forwards to a real local port,
 *  standing in for the OS-configured proxy reaching the node. */
function fakeHttpPreProxy(events, dialPort, reply407 = false) {
  return net.createServer((sock) => {
    let buf = '';
    let forwarded = false;
    sock.on('data', (d) => {
      if (forwarded) return;
      buf += d.toString();
      if (!buf.includes('\r\n\r\n')) return;
      const target = buf.split(' ')[1];
      events.push(`pre-connect:${target}`);
      if (reply407) {
        sock.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
        return;
      }
      forwarded = true;
      const peer = net.connect(dialPort, '127.0.0.1', () => {
        sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        const rest = buf.slice(buf.indexOf('\r\n\r\n') + 4);
        if (rest) peer.write(rest);
        sock.pipe(peer);
        peer.pipe(sock);
      });
      peer.on('error', () => sock.destroy());
      sock.on('error', () => peer.destroy());
    });
  });
}

test('bridge error memory: upstream 407 is recorded and consumed once', async () => {
  setPreProxyResolver(null);
  const upstream = net.createServer((sock) => {
    sock.on('data', () => {
      sock.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
    });
  });
  const kill = trackSockets(upstream);
  const upPort = await listen(upstream);
  const raw = `http://u:s3cret@127.0.0.1:${upPort}`;
  try {
    const local = await resolveLocalHttpProxy(raw);
    const { data } = await connectViaBridge(
      Number(new URL(local).port), 'example.com:443');
    assert.ok(!data.includes('200'), data);
    const recorded = takeRecentBridgeError(raw);
    assert.match(recorded ?? '', /407/);
    assert.ok(!recorded.includes('s3cret'), recorded);
    assert.equal(takeRecentBridgeError(raw), null); // consumed
  } finally {
    closeAllProxyBridges();
    kill();
    upstream.close();
  }
});

test('pre-proxy: HTTP CONNECT system proxy chains to SOCKS5 upstream', async () => {
  const events = [];
  const seen = {};
  const landing = fakeSocks5('user', 'pass', seen);
  landing.on('connection', () => events.push('landing-connect'));
  const killLanding = trackSockets(landing);
  const landingPort = await listen(landing);
  const pre = fakeHttpPreProxy(events, landingPort);
  const killPre = trackSockets(pre);
  const prePort = await listen(pre);
  // Public-looking upstream: only reachable via the pre-proxy,
  // which forwards to the fake landing server locally.
  const raw = 'socks5://user:pass@203.0.113.10:1080';
  let resolverSaw = null;
  setPreProxyResolver(async (upstream) => {
    resolverSaw = `${upstream.host}:${upstream.port}`;
    return { scheme: 'http', host: '127.0.0.1', port: prePort };
  });
  try {
    const local = await resolveLocalHttpProxy(raw);
    const { data } = await connectViaBridge(
      Number(new URL(local).port), 'muse.ai:443',
      { until: '200 Connection Established', then: 'ping' });
    assert.match(data, /200 Connection Established/);
    assert.match(data, /ping/);
    assert.equal(resolverSaw, '203.0.113.10:1080');
    assert.deepEqual(events,
      ['pre-connect:203.0.113.10:1080', 'landing-connect']);
    assert.equal(seen.target, 'muse.ai:443');
    assert.equal(getRecentRouteLabel(raw),
      `经系统代理 127.0.0.1:${prePort} 转发`);
  } finally {
    setPreProxyResolver(null);
    closeAllProxyBridges();
    killPre();
    killLanding();
    pre.close();
    landing.close();
  }
});

test('pre-proxy: SOCKS5 system proxy chains to SOCKS5 upstream', async () => {
  const events = [];
  const seen = {};
  const landing = fakeSocks5('user', 'pass', seen);
  landing.on('connection', () => events.push('landing-connect'));
  const killLanding = trackSockets(landing);
  const landingPort = await listen(landing);
  // No-auth SOCKS5 pre-proxy that pipes to the landing server.
  const pre = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    let stage = 0;
    sock.on('data', (chunk) => {
      if (stage === 2) return;
      buf = Buffer.concat([buf, chunk]);
      if (stage === 0 && buf.length >= 2 + buf[1]) {
        buf = buf.subarray(2 + buf[1]);
        stage = 1;
        sock.write(Buffer.from([5, 0]));
      }
      if (stage === 1 && buf.length >= 4) {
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
        events.push(`pre-socks:${host}:${port}`);
        stage = 2;
        const peer = net.connect(landingPort, '127.0.0.1', () => {
          sock.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]));
          const rest = buf.subarray(off + 2);
          if (rest.length) peer.write(rest);
          sock.pipe(peer);
          peer.pipe(sock);
        });
        peer.on('error', () => sock.destroy());
        sock.on('error', () => peer.destroy());
      }
    });
  });
  const killPre = trackSockets(pre);
  const prePort = await listen(pre);
  const raw = 'socks5h://user:pass@203.0.113.11:1080';
  setPreProxyResolver(async () =>
    ({ scheme: 'socks5', host: '127.0.0.1', port: prePort }));
  try {
    const local = await resolveLocalHttpProxy(raw);
    const { data } = await connectViaBridge(
      Number(new URL(local).port), 'muse.ai:443',
      { until: '200 Connection Established', then: 'ping' });
    assert.match(data, /200 Connection Established/);
    assert.deepEqual(events,
      ['pre-socks:203.0.113.11:1080', 'landing-connect']);
    assert.equal(seen.target, 'muse.ai:443');
  } finally {
    setPreProxyResolver(null);
    closeAllProxyBridges();
    killPre();
    killLanding();
    pre.close();
    landing.close();
  }
});

test('pre-proxy decision: self / private / non-socks stay direct', () => {
  const pub = parseUpstreamProxy('socks5://203.0.113.10:1080');
  // Resolver naming the upstream itself must not loop.
  assert.equal(decidePreProxy(pub,
    { scheme: 'socks5', host: '203.0.113.10', port: 1080 }), null);
  assert.equal(decidePreProxy(pub, 'socks5://203.0.113.10:1080'), null);
  // A different endpoint chains.
  assert.equal(decidePreProxy(pub,
    { scheme: 'http', host: '127.0.0.1', port: 7890 })?.port, 7890);
  // Private / loopback upstreams never consult the system proxy.
  for (const raw of ['socks5://127.0.0.1:1080',
    'socks5://192.168.1.5:1080', 'socks5://localhost:1080']) {
    assert.equal(decidePreProxy(parseUpstreamProxy(raw),
      { scheme: 'http', host: '127.0.0.1', port: 7890 }), null, raw);
  }
  // HTTP upstreams are out of scope for pre-proxy chaining.
  assert.equal(decidePreProxy(
    parseUpstreamProxy('http://u:p@203.0.113.10:8080'),
    { scheme: 'http', host: '127.0.0.1', port: 7890 }), null);
  assert.equal(decidePreProxy(pub, null), null);
});

test('pre-proxy: private SOCKS5 upstream dials direct, resolver unused', async () => {
  const seen = {};
  const landing = fakeSocks5('user', 'pass', seen);
  const killLanding = trackSockets(landing);
  const landingPort = await listen(landing);
  let resolverCalls = 0;
  setPreProxyResolver(async () => {
    resolverCalls += 1;
    return { scheme: 'http', host: '127.0.0.1', port: 1 }; // dead
  });
  const raw = `socks5://user:pass@127.0.0.1:${landingPort}`;
  try {
    const local = await resolveLocalHttpProxy(raw);
    const { data } = await connectViaBridge(
      Number(new URL(local).port), 'muse.ai:443',
      { until: '200 Connection Established', then: 'ping' });
    assert.match(data, /200 Connection Established/);
    assert.equal(resolverCalls, 0);
    assert.equal(getRecentRouteLabel(raw), null);
  } finally {
    setPreProxyResolver(null);
    closeAllProxyBridges();
    killLanding();
    landing.close();
  }
});

test('pre-proxy failure is fail-closed and labelled', async () => {
  const events = [];
  const pre = fakeHttpPreProxy(events, 1, true); // replies 407
  const killPre = trackSockets(pre);
  const prePort = await listen(pre);
  const raw = 'socks5://user:pass@203.0.113.12:1080';
  setPreProxyResolver(async () =>
    ({ scheme: 'http', host: '127.0.0.1', port: prePort }));
  try {
    const local = await resolveLocalHttpProxy(raw);
    const started = Date.now();
    const { data } = await connectViaBridge(
      Number(new URL(local).port), 'muse.ai:443');
    // No 200, and no slow direct-dial fallback to the landing
    // node: the failure surfaces immediately as a pre-proxy
    // error naming the system proxy endpoint.
    assert.ok(!data.includes('200'), data);
    assert.ok(Date.now() - started < 4000, 'must not fall back to direct');
    assert.deepEqual(events, ['pre-connect:203.0.113.12:1080']);
    const recorded = takeRecentBridgeError(raw);
    assert.match(recorded ?? '',
      new RegExp(`系统代理\\(127\\.0\\.0\\.1:${prePort}\\)转发失败`));
    assert.match(recorded ?? '', /407/);
    assert.equal(getRecentRouteLabel(raw),
      `经系统代理 127.0.0.1:${prePort} 转发`);
  } finally {
    setPreProxyResolver(null);
    closeAllProxyBridges();
    killPre();
    pre.close();
  }
});
