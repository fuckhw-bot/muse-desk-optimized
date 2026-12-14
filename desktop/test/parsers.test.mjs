import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignProxiesRoundRobin,
  checkPersistedConfig,
  isLoginPageUrl,
  notesToMarkdown,
  parseCookies,
  parseProxyList,
  platformCookieDomains,
} from '../src/lib/parsers.ts';

const museDomains = platformCookieDomains('muse', '.muse.ai', 'https://muse.ai');

test('cookie header format', () => {
  const r = parseCookies('Cookie: session=abc; theme=dark', museDomains);
  assert.equal(r.format, 'header');
  assert.equal(r.cookies.length, 2);
  assert.equal(r.cookies[0].name, 'session');
  assert.equal(r.cookies[0].domain, '.muse.ai');
});

test('cookie netscape format with domain filtering', () => {
  const text = [
    '# Netscape HTTP Cookie File',
    '.muse.ai\tTRUE\t/\tTRUE\t1893456000\tsession\tabc',
    '#HttpOnly_.meta.com\tTRUE\t/\tTRUE\t1893456000\tmeta_id\txyz',
    '.evil.example\tTRUE\t/\tFALSE\t1893456000\tbad\tnope',
  ].join('\n');
  const r = parseCookies(text, museDomains);
  assert.equal(r.format, 'netscape');
  assert.equal(r.cookies.length, 2);
  assert.equal(r.skipped, 1);
  assert.equal(r.cookies[1].httpOnly, true);
  assert.equal(r.cookies[1].domain, '.meta.com');
});

test('cookie JSON array format with domain filtering', () => {
  const text = JSON.stringify([
    { name: 'a', value: '1', domain: '.muse.ai', path: '/', secure: true, httpOnly: true, expirationDate: 1893456000 },
    { name: 'b', value: '2', domain: 'sub.muse.ai' },
    { name: 'c', value: '3', domain: '.chatgpt.com' },
    { name: 'd', value: '4', domain: 'notmuse.ai' },
  ]);
  const r = parseCookies(text, museDomains);
  assert.equal(r.format, 'json');
  assert.deepEqual(r.cookies.map((c) => c.name), ['a', 'b']);
  assert.equal(r.skipped, 2);
});

test('cookie empty / garbage input is safe', () => {
  assert.equal(parseCookies('', museDomains).cookies.length, 0);
  assert.equal(parseCookies('no equals here', museDomains).cookies.length, 0);
  assert.equal(parseCookies(null, museDomains).cookies.length, 0);
});

test('proxy list lines', () => {
  const r = parseProxyList([
    'http://127.0.0.1:7890',
    'socks5://user:pass@1.2.3.4:1080',
    '5.6.7.8:8080',
    'user2:pass2@9.9.9.9:3128',
    '1.1.1.1:8888:u:p',
    'vmess://eyJ2IjoiMiJ9',
    'garbage line',
  ].join('\n'));
  assert.equal(r.proxies.length, 5);
  assert.equal(r.unsupported, 1);
  assert.equal(r.invalid, 1);
  assert.equal(r.proxies[2].url, 'http://5.6.7.8:8080');
  assert.equal(r.proxies[3].url, 'http://user2:pass2@9.9.9.9:3128');
});

test('proxy clash yaml block + inline, unsupported counted', () => {
  const yaml = [
    'proxies:',
    '  - name: node-a',
    '    type: http',
    '    server: 1.2.3.4',
    '    port: 8080',
    '    username: u',
    '    password: p',
    '  - {name: node-b, type: socks5, server: 5.6.7.8, port: 1080}',
    '  - name: node-c',
    '    type: vmess',
    '    server: 9.9.9.9',
    '    port: 443',
    'proxy-groups:',
    '  - name: auto',
  ].join('\n');
  const r = parseProxyList(yaml);
  assert.equal(r.proxies.length, 2);
  assert.equal(r.unsupported, 1);
  assert.equal(r.proxies[0].url, 'http://u:p@1.2.3.4:8080');
  assert.equal(r.proxies[0].label, 'node-a');
});

test('proxy base64 subscription', () => {
  const blob = Buffer.from('http://1.2.3.4:8080\ntrojan://pass@5.6.7.8:443\n').toString('base64');
  const r = parseProxyList(blob);
  assert.equal(r.proxies.length, 1);
  assert.equal(r.unsupported, 1);
});

test('round robin assignment', () => {
  assert.deepEqual(
    assignProxiesRoundRobin(['a', 'b', 'c'], ['p1', 'p2']),
    { a: 'p1', b: 'p2', c: 'p1' }
  );
  assert.deepEqual(assignProxiesRoundRobin(['a'], []), {});
});

test('login page detection', () => {
  assert.equal(isLoginPageUrl('https://muse.ai/login'), true);
  assert.equal(isLoginPageUrl('https://chatgpt.com/auth/login'), true);
  assert.equal(isLoginPageUrl('https://muse.ai/chat/123'), false);
});

test('notes markdown export', () => {
  const md = notesToMarkdown([
    { title: 'B', body: 'body b', tags: [], pinned: false, updatedAt: 2 },
    { title: 'A', body: 'body a', tags: ['x'], pinned: true, updatedAt: 1 },
  ]);
  assert.ok(md.startsWith('# A'));
  assert.ok(md.includes('#x'));
  assert.ok(md.includes('body b'));
});

test('config corruption check', () => {
  assert.equal(checkPersistedConfig('{"accounts":[]}').ok, true);
  assert.equal(checkPersistedConfig('{broken').ok, false);
  assert.equal(checkPersistedConfig('').ok, false);
  assert.equal(checkPersistedConfig('[1,2]').ok, false);
  assert.equal(checkPersistedConfig('{"accounts":{}}').ok, false);
  assert.equal(checkPersistedConfig('{"settings":5}').ok, false);
});

test('stress: 300 accounts + 2000 proxy lines + 1000 cookies', () => {
  const accounts = Array.from({ length: 300 }, (_, i) => ({
    id: `a${i}`,
    platform: i % 3 === 0 ? 'muse' : 'chatgpt',
    createdAt: i,
  }));

  const start = Date.now();
  const proxyText = Array.from(
    { length: 2000 },
    (_, i) => `http://10.0.${Math.floor(i / 250)}.${i % 250}:${8000 + (i % 500)}`
  ).join('\n');
  const proxies = parseProxyList(proxyText);
  assert.ok(proxies.proxies.length > 0);
  const mapping = assignProxiesRoundRobin(
    accounts.map((a) => a.id),
    proxies.proxies.map((p) => p.url)
  );
  assert.equal(Object.keys(mapping).length, 300);

  const cookieText = JSON.stringify(
    Array.from({ length: 1000 }, (_, i) => ({
      name: `c${i}`,
      value: 'v',
      domain: i % 2 ? '.muse.ai' : '.other.example',
    }))
  );
  const cookies = parseCookies(cookieText, museDomains);
  assert.equal(cookies.cookies.length, 500);
  assert.equal(cookies.skipped, 500);
  assert.ok(Date.now() - start < 5000, 'stress parse should stay fast');
});

test('cookie JSON full fidelity: sameSite/hostOnly/session preserved', () => {
  const text = JSON.stringify({ cookies: [
    { name: 's', value: '1', domain: 'muse.ai', path: '/api', secure: true,
      httpOnly: true, hostOnly: true, session: false,
      sameSite: 'lax', expirationDate: 1893456000.5 },
    { name: 't', value: '2', domain: '.muse.ai', path: '/', secure: true,
      httpOnly: false, hostOnly: false, session: true,
      sameSite: 'no_restriction' },
  ] });
  const r = parseCookies(text, museDomains, 'muse.ai');
  assert.equal(r.cookies.length, 2);
  assert.equal(r.cookies[0].sameSite, 'lax');
  assert.equal(r.cookies[0].hostOnly, true);
  assert.equal(r.cookies[0].path, '/api');
  assert.equal(r.cookies[0].expirationDate, 1893456000);
  assert.equal(r.cookies[1].session, true);
  assert.equal(r.cookies[1].expirationDate, undefined);
  assert.equal(r.cookies[1].sameSite, 'no_restriction');
  // Header paste attributes to the account host, not .meta.com.
  const h = parseCookies('a=1', museDomains, 'muse.ai');
  assert.equal(h.cookies[0].domain, 'muse.ai');
});
