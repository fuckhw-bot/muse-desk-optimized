import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeProxyError,
  isValidIp,
  isLoopbackOrPrivateHost,
  pickExitIp,
} from '../src/lib/proxyProbe.ts';

// No .unref(): in CI the test-file process has nothing else keeping the
// event loop alive, so unref'd timers never fire and the awaited
// pickExitIp promise is cancelled ("event loop has already resolved").
// The 5s slow sources simply keep this file's process alive ~5s.
const delay = (ms, value) => new Promise((resolve) => {
  setTimeout(() => resolve(value), ms);
});
const delayReject = (ms, err) => new Promise((_, reject) => {
  setTimeout(() => reject(err), ms);
});

test('describeProxyError: classification table', () => {
  const cases = [
    // [err, opts, expected pattern]
    [new Error('net::ERR_PROXY_AUTH_REQUESTED'), { usedProxy: true },
      /代理认证失败.*检查代理用户名和密码/],
    [new Error('HTTP 407'), { usedProxy: true, httpStatus: 407 },
      /代理认证失败/],
    [new Error('上游 HTTP 代理拒绝 CONNECT: HTTP/1.1 407 Proxy Authentication Required'),
      { usedProxy: true }, /代理认证失败/],
    [new Error('SOCKS5 用户名或密码错误'), { usedProxy: true },
      /代理认证失败/],
    [new Error('net::ERR_TUNNEL_CONNECTION_FAILED'), { usedProxy: true },
      /上游代理建连失败/],
    [new Error('HTTP 502'), { usedProxy: true, httpStatus: 502 },
      /上游代理建连失败/],
    [Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:1080'),
      { code: 'ECONNREFUSED' }), { usedProxy: true },
      /代理拒绝连接.*检查代理 IP 与端口/],
    [new Error('net::ERR_PROXY_CONNECTION_FAILED'), { usedProxy: true },
      /代理拒绝连接/],
    [new Error('连接代理服务器超时'), { usedProxy: true },
      /连接代理超时（建连阶段）/],
    [new Error('proxy handshake timeout'), { usedProxy: true },
      /建连阶段/],
    [Object.assign(new Error('The operation was aborted'),
      { name: 'AbortError' }), { usedProxy: true, elapsedMs: 12000 },
      /代理响应超时/],
    [new Error('net::ERR_TIMED_OUT'), { usedProxy: true, elapsedMs: 12000 },
      /代理响应超时/],
    [new Error('net::ERR_NAME_NOT_RESOLVED'), { usedProxy: true },
      /域名解析失败（DNS）/],
    [Object.assign(new Error('getaddrinfo ENOTFOUND proxy.example'),
      { code: 'ENOTFOUND' }), { usedProxy: true }, /域名解析失败/],
    [new Error('net::ERR_CERT_AUTHORITY_INVALID'), { usedProxy: true },
      /证书校验失败/],
    [new Error('self signed certificate'), { usedProxy: true },
      /证书校验失败/],
    [Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }),
      { usedProxy: true, elapsedMs: 30 }, /节点立即断开连接/],
    [new Error('net::ERR_CONNECTION_RESET'),
      { usedProxy: true, elapsedMs: 50 }, /节点立即断开连接/],
    [new Error('net::ERR_CONNECTION_RESET'),
      { usedProxy: true, elapsedMs: 3000 }, /连接被重置/],
    [new Error('HTTP 403'), { usedProxy: true, httpStatus: 403 },
      /出口检测服务返回 HTTP 403/],
    [new Error('something entirely unexpected'), { usedProxy: true },
      /^something entirely unexpected$/],
    [null, { usedProxy: true }, /^代理连接失败$/],
    [null, {}, /^网络连接失败$/],
  ];
  for (const [err, opts, pattern] of cases) {
    assert.match(describeProxyError(err, opts), pattern,
      `${err?.message} -> ${describeProxyError(err, opts)}`);
  }
});

test('describeProxyError: bridge error wins, credentials never leak', () => {
  // Chromium's generic outer error must not mask the real cause.
  const described = describeProxyError(
    new Error('net::ERR_TUNNEL_CONNECTION_FAILED'),
    {
      usedProxy: true,
      bridgeError:
        '上游 HTTP 代理拒绝 CONNECT: HTTP/1.1 407 Proxy Authentication Required',
    });
  assert.match(described, /代理认证失败/);

  const leaky = describeProxyError(
    new Error('failed via socks5://alice:s3cret@proxy.example:1080 '
      + 'with Basic YWxpY2U6czNjcmV0'),
    { usedProxy: true });
  assert.ok(!leaky.includes('s3cret'), leaky);
  assert.ok(!leaky.includes('alice'), leaky);
  assert.ok(!leaky.includes('YWxpY2U6czNjcmV0'), leaky);

  const long = describeProxyError(new Error('x'.repeat(500)),
    { usedProxy: true });
  assert.equal(long.length, 120);
});

test('isValidIp', () => {
  for (const ok of ['1.2.3.4', '0.0.0.0', '255.255.255.255',
    '::1', '::', '2001:db8::1', 'fe80::1ff:fe23:4567',
    '::ffff:192.168.0.1', '1:2:3:4:5:6:7:8']) {
    assert.equal(isValidIp(ok), true, ok);
  }
  for (const bad of ['', '1.2.3', '1.2.3.4.5', '256.1.1.1',
    '01.2.3.4', 'a.b.c.d', '1.2.3.-1', ':::', '12345::',
    '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', 'fe80::1%eth0',
    ' 1.2.3.4', null, undefined, 42, {}]) {
    assert.equal(isValidIp(bad), false, String(bad));
  }
});

test('isLoopbackOrPrivateHost', () => {
  for (const yes of ['localhost', 'foo.localhost', 'nas.local',
    '127.0.0.1', '127.5.0.9', '10.1.2.3', '172.16.0.1',
    '172.31.255.1', '192.168.1.1', '169.254.1.1', '100.64.0.1',
    '0.0.0.0', '::1', '[::1]', 'fd00::1', 'fc12:3456::1',
    'fe80::1', '::ffff:192.168.0.1', 'LOCALHOST.']) {
    assert.equal(isLoopbackOrPrivateHost(yes), true, yes);
  }
  for (const no of ['8.8.8.8', '1.1.1.1', '172.32.0.1',
    '192.169.1.1', '100.128.0.1', 'proxy.example.com',
    '2001:4860:4860::8888', '::ffff:8.8.8.8', '', 'example.local.com']) {
    assert.equal(isLoopbackOrPrivateHost(no), false, no);
  }
});

test('pickExitIp: region-bearing result wins immediately', async () => {
  const started = Date.now();
  const info = await pickExitIp([
    () => delay(10, { ip: '1.2.3.4' }),
    () => delay(60, { ip: '5.6.7.8', region: 'US · LA' }),
    () => delay(5000, { ip: '9.9.9.9', region: 'JP' }),
  ], 800);
  assert.deepEqual(info, { ip: '5.6.7.8', region: 'US · LA' });
  assert.ok(Date.now() - started < 1000, 'did not wait for slow source');
});

test('pickExitIp: bare IP returned after grace / when all settled', async () => {
  // Grace expiry while another source is still pending.
  let started = Date.now();
  let info = await pickExitIp([
    () => delay(5, { ip: '1.2.3.4' }),
    () => delay(5000, { ip: '5.6.7.8', region: 'US' }),
  ], 60);
  assert.deepEqual(info, { ip: '1.2.3.4' });
  assert.ok(Date.now() - started < 1000);

  // All settled with only a bare IP: no pointless grace wait.
  started = Date.now();
  info = await pickExitIp([
    () => delay(5, { ip: '1.2.3.4' }),
    () => delayReject(15, new Error('down')),
  ], 5000);
  assert.deepEqual(info, { ip: '1.2.3.4' });
  assert.ok(Date.now() - started < 1000);
});

test('pickExitIp: invalid IP counts as failure, last error thrown', async () => {
  await assert.rejects(
    pickExitIp([
      () => delay(5, { ip: 'not-an-ip', region: 'US' }),
      () => delayReject(20, new Error('last failure')),
    ], 10),
    /last failure/);
  await assert.rejects(pickExitIp([], 10), /没有可用的出口 IP 检测源/);
  // A valid bare IP beats failures around it.
  const info = await pickExitIp([
    () => delayReject(5, new Error('down')),
    () => delay(10, { ip: '203.0.113.7' }),
  ], 10);
  assert.deepEqual(info, { ip: '203.0.113.7' });
});
