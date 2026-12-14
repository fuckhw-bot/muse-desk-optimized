import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEntryCookieHeader,
  extractFetchSubscriptionActionId,
  extractNextStaticChunks,
  fetchNativeQuota,
  parseHarkBillingSummary,
  parseMuseSubscriptionRsc,
  invalidateDiscoveredActionId,
  isLoginRedirectUrl,
  sessionVerdict,
  DEFAULT_MUSE_SUB_ACTION_ID,
  museHeaders,
  museActionHeaders,
  harkHeaders,
  NATIVE_QUOTA_MAX_CHUNKS,
  NEXT_ROUTER_STATE_TREE,
  isDeploymentAffinityCookieName,
  selectDeploymentAffinityCookies,
  shouldAutoRepairMuseQuota409,
  MUSE_QUOTA_409_REPAIR_MARKER,
  MUSE_QUOTA_409_REPAIR_THROTTLE_MS,
} from '../src/lib/nativeQuota.ts';

const ACTION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4';
const OTHER_ID = 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5';

function fakeFetch(routes, seen) {
  return async (url, init = {}) => {
    seen?.push({ url, init });
    for (const [match, res] of routes) {
      if (typeof match === 'string' ? url === match : match(url, init)) {
        const status = res.status ?? 200;
        return { status, text: async () => res.body ?? '' };
      }
    }
    return { status: 404, text: async () => '' };
  };
}

test('entry cookie header: duplicates kept, longer path first (diehao)', () => {
  const { header, count } = buildEntryCookieHeader([
    { name: 'session', value: 'root', domain: '.muse.ai', path: '/' },
    { name: 'session', value: 'deep', domain: 'muse.ai', path: '/api' },
    { name: 'theme', value: 'dark', domain: 'muse.ai', path: '/' },
    { name: 'old', value: 'x', domain: 'muse.ai', path: '/', expirationDate: 1000 },
    { name: 'bad name', value: 'x', domain: 'muse.ai', path: '/' },
  ], 'https://muse.ai/api/auth/check', 2000);
  // Both session copies sent, deep-path first (browser order) — the
  // old dedupe sent only path=/ and could pick the wrong session.
  assert.equal(count, 3);
  assert.ok(header.indexOf('session=deep') < header.indexOf('session=root'));
  assert.match(header, /theme=dark/);
  assert.doesNotMatch(header, /old=/);
});

test('entry cookie header: browser domain/path matching', () => {
  const { header, count } = buildEntryCookieHeader([
    { name: 'a', value: '1', domain: '.muse.ai', path: '/' },
    { name: 'b', value: '2', domain: 'www.muse.ai', path: '/', hostOnly: true },
    { name: 'c', value: '3', domain: '.meta.com', path: '/' },
    { name: 'd', value: '4', domain: 'muse.ai', path: '/api', hostOnly: true },
    { name: 'e', value: '5', domain: '.api.muse.ai', path: '/' },
  ], 'https://muse.ai/', 2000);
  // Only the parent-domain cookie matches entry muse.ai/ (path /api
  // does not match /, sibling/meta domains do not match).
  assert.equal(count, 1);
  assert.equal(header, 'a=1');
  // Hark: .hark.com parent applies to app.hark.com, host-only does not.
  const hark = buildEntryCookieHeader([
    { name: 'a', value: '1', domain: '.hark.com', path: '/' },
    { name: 'b', value: '2', domain: 'hark.com', path: '/', hostOnly: true },
    { name: 'c', value: '3', domain: 'app.hark.com', path: '/', hostOnly: true },
  ], 'https://app.hark.com/', 2000);
  assert.equal(hark.count, 2);
  assert.doesNotMatch(hark.header, /b=2/);
});

test('next static chunks: all homepage chunks up to 48 unique .js only', () => {
  assert.equal(NATIVE_QUOTA_MAX_CHUNKS, 48);
  const html = Array.from({ length: 20 }, (_, i) =>
    `<script src="/_next/static/chunks/c${i}.js"></script>`).join('')
    + '<script src="/_next/static/chunks/c0.js"></script>'
    + '<link href="/_next/static/css/x.css">';
  const chunks = extractNextStaticChunks(html, 'https://muse.ai');
  // Beyond the old first-12 cap: the settings chunk can sit later.
  assert.equal(chunks.length, 20);
  const many = Array.from({ length: 60 }, (_, i) =>
    `<script src="/_next/static/chunks/c${i}.js"></script>`).join('');
  assert.equal(
    extractNextStaticChunks(many, 'https://muse.ai').length, 48);
  assert.equal(chunks[0], 'https://muse.ai/_next/static/chunks/c0.js');
  // Cross-origin / non-js chunk URLs are rejected.
  assert.deepEqual(
    extractNextStaticChunks(
      '<script src="https://evil.example/_next/static/chunks/x.js"></script>',
      'https://muse.ai'),
    []);
});

test('action id: createServerReference near fetchSubscriptionAction wins', () => {
  const chunk =
    `const other=createServerReference("${OTHER_ID}",callServer,void 0,findSourceMapURL,"otherAction");`
    + 'x'.repeat(3000)
    + `const fetchSubscriptionAction=createServerReference("${ACTION_ID}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction");`;
  assert.equal(extractFetchSubscriptionActionId([chunk]), ACTION_ID);
  // No mention -> never guess another action's id.
  assert.equal(
    extractFetchSubscriptionActionId([
      `createServerReference("${OTHER_ID}",callServer)`,
    ]),
    null
  );
  assert.equal(extractFetchSubscriptionActionId(['']), null);
});

test('action id extraction: validated binding only, no bare-hash guessing', () => {
  // Bare hex hash near the name is not an action id.
  assert.equal(extractFetchSubscriptionActionId([
    `fetchSubscriptionAction ${ACTION_ID}`,
  ]), null);
  // Exact name argument inside the call binds even when far away.
  const far = 'x'.repeat(5000)
    + `createServerReference("${ACTION_ID}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction")`;
  assert.equal(extractFetchSubscriptionActionId([far]), ACTION_ID);
  // Another action's reference far from the name is not guessed.
  const other = `createServerReference("${OTHER_ID}",callServer,void 0,findSourceMapURL,"otherAction")`
    + 'x'.repeat(3000) + 'fetchSubscriptionAction';
  assert.equal(extractFetchSubscriptionActionId([other]), null);
  // Short/placeholder ids rejected.
  assert.equal(extractFetchSubscriptionActionId([
    'const fetchSubscriptionAction=createServerReference("abc123",callServer)',
  ]), null);
});

test('muse RSC parse: subscription.usage percentUsed/resetsAt/topup', () => {
  const rsc = [
    '0:{"a":"$@1"}',
    `1:{"subscription":{"tier":"pro","usage":{"percentUsed":37.5,`
      + `"resetsAt":"2026-12-20T00:00:00Z","topup":{"label":"$5.00"}}}}`,
  ].join('\n');
  const label = parseMuseSubscriptionRsc(rsc);
  assert.match(label, /剩余 63%/);
  assert.match(label, /已用 38%/);
  assert.match(label, /重置/);
  assert.match(label, /附加 \$5\.00/);
  assert.equal(parseMuseSubscriptionRsc('0:{"hello":1}'), null);
});

test('hark billing: daily/pool used-limit + resets, tighter first', () => {
  const label = parseHarkBillingSummary(JSON.stringify({
    daily: { used: 20, limit: 100 },
    pool: { used: 900, limit: 1000 },
    dailyResetsAt: '2026-12-14T00:00:00Z',
    poolResetsAt: '2027-01-01T00:00:00Z',
  }));
  assert.match(label, /^额度池剩余 10%（已用 900\/1000）/);
  assert.match(label, /今日剩余 80%（已用 20\/100）/);
  assert.match(label, /重置/);
  // flat shape + envelope
  assert.match(
    parseHarkBillingSummary(JSON.stringify({
      data: { dailyUsed: 5, dailyLimit: 50, dailyResetsAt: 1799999999 },
    })),
    /今日剩余 90%/
  );
  assert.equal(parseHarkBillingSummary('{"plan":"pro"}'), null);
});

test('native muse flow: auth check -> known action id first (叠号)', async () => {
  const seen = [];
  const rsc = '1:{"subscription":{"subscriptionType":"PAID","tier":{"name":"Plus"},'
    + '"usage":{"state":"ACTIVE","percentUsed":42.4,"quotaStatus":"NORMAL"},'
    + '"topupBalance":30,"topupTotal":100}}';
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('/api/auth/check')) {
      return { status: 200, text: async () => '{"ok":true}' };
    }
    if (init.method === 'POST') return { status: 200, text: async () => rsc };
    return { status: 200, text: async () => '' };
  };
  const res = await fetchNativeQuota({
    platform: 'muse',
    cookieHeader: 'session=secret-value',
    cookieCount: 1,
    userAgent: 'UA',
    fetchFn,
  });
  assert.match(res.label, /剩余 58%/);
  assert.match(res.label, /附加 剩余 30\/100/);
  assert.equal(res.actionFound, true);
  // No homepage/chunk discovery when the known id works.
  assert.equal(seen.some((x) => x.url.endsWith('.js')), false);
  const post = seen.find((x) => x.init.headers?.['next-action']);
  assert.equal(post.init.headers['next-action'], DEFAULT_MUSE_SUB_ACTION_ID);
  assert.equal(post.init.headers.Accept, 'text/x-component');
  assert.equal(post.init.headers.Origin, 'https://muse.ai');
  assert.equal(post.init.headers.Referer, 'https://muse.ai/');
  assert.equal(post.init.body, '[{"includeAgreement":true}]');
  assert.equal(post.init.headers.Cookie, 'session=secret-value');
  assert.doesNotMatch(JSON.stringify(res.endpointsTried), /secret/);
});

test('native muse parse: unlimited / depleted / row label, no percent', () => {
  assert.equal(parseMuseSubscriptionRsc(
    '1:{"subscription":{"usage":{"state":"UNLIMITED"}}}'), '无限额度');
  assert.equal(parseMuseSubscriptionRsc(
    '1:{"subscription":{"usage":{"quotaStatus":"DEPLETED"}}}'), '已用尽');
  assert.match(parseMuseSubscriptionRsc(
    '1:{"subscription":{"usage":{"usageRowValueLabel":"剩余 12 次"}}}'),
    /剩余 12 次/);
  assert.equal(museHeaders().Origin, 'https://muse.ai');
  assert.equal(harkHeaders().Origin, 'https://app.hark.com');
});

test('native hark flow: get-session then billing/summary', async () => {
  const seen = [];
  const fetchFn = fakeFetch([
    ['https://app.hark.com/api/auth/get-session',
      { body: '{"user":{"id":"1"}}' }],
    ['https://app.hark.com/api/billing/summary',
      { body: '{"daily":{"used":1,"limit":4},"dailyResetsAt":"2026-12-14T00:00:00Z"}' }],
  ], seen);
  const res = await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /今日剩余 75%/);
  assert.deepEqual(res.endpointsTried, [
    '/api/auth/get-session:200', '/api/billing/summary:200',
  ]);
});

test('native hark signed out: 200 null session is unauthenticated', async () => {
  const fetchFn = fakeFetch([
    ['https://app.hark.com/api/auth/get-session', { body: 'null' }],
  ]);
  const res = await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.equal(res.label, null);
  assert.equal(res.unauthenticated, true);
});

test('native chatgpt: session token then backend-api candidates', async () => {
  const seen = [];
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('/api/auth/session')) {
      return { status: 200, text: async () => '{"accessToken":"tok","user":{}}' };
    }
    if (url.includes('/backend-api/accounts/check')) {
      return { status: 200, text: async () => '{"accounts":{}}' };
    }
    if (url.endsWith('/backend-api/conversation/init')) {
      return {
        status: 200,
        text: async () => JSON.stringify({
          limits_progress: [{ remaining: 7, reset_after: 3600 }],
        }),
      };
    }
    return { status: 404, text: async () => '' };
  };
  const res = await fetchNativeQuota({
    platform: 'chatgpt', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /剩余 7 条/);
  const init = seen.find((s) => s.url.endsWith('/conversation/init'));
  assert.equal(init.init.headers.Authorization, 'Bearer tok');
  assert.doesNotMatch(JSON.stringify(res.endpointsTried), /tok/);
});

test('native: no cookies short-circuits without any request', async () => {
  let called = 0;
  const res = await fetchNativeQuota({
    platform: 'muse', cookieHeader: '', cookieCount: 0,
    fetchFn: async () => { called += 1; throw new Error('no'); },
  });
  assert.equal(called, 0);
  assert.equal(res.label, null);
  assert.equal(res.unauthenticated, true);
});

test('session verdicts are strict: null user/session is signed out', () => {
  assert.equal(sessionVerdict('hark', '{"user":null,"session":null}'), 'out');
  assert.equal(sessionVerdict('hark', '{"user":{"id":"1"}}'), 'in');
  assert.equal(sessionVerdict('hark', 'null'), 'out');
  assert.equal(sessionVerdict('hark', '{}'), 'out');
  assert.equal(sessionVerdict('hark', 'not json'), 'unknown');
  assert.equal(sessionVerdict('chatgpt', '{"accessToken":"","user":null}'), 'out');
  assert.equal(sessionVerdict('chatgpt', '{"accessToken":"tok"}'), 'in');
  assert.equal(sessionVerdict('muse', '{"ok":false}'), 'out');
  assert.equal(sessionVerdict('muse', '{"ok":true}'), 'in');
  assert.equal(sessionVerdict('muse', '{"nested":{"ok":true}}'), 'unknown');
});

test('native hark: null-user session is unauthenticated, billing not called', async () => {
  const seen = [];
  const fetchFn = fakeFetch([
    ['https://app.hark.com/api/auth/get-session',
      { body: '{"user":null,"session":null}' }],
  ], seen);
  const res = await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.equal(res.unauthenticated, true);
  assert.equal(seen.length, 1);
});

test('hark billing: empty fields never fabricate a reading', () => {
  assert.equal(parseHarkBillingSummary('{}'), null);
  assert.equal(parseHarkBillingSummary(''), null);
  assert.equal(parseHarkBillingSummary('{"daily":{"used":"","limit":100}}'), null);
  assert.equal(parseHarkBillingSummary('{"daily":{"used":null,"limit":100}}'), null);
  assert.equal(parseHarkBillingSummary('{"data":{}}'), null);
  // Over-limit clamps to 0% remaining, negative used clamps to 0.
  assert.match(
    parseHarkBillingSummary('{"daily":{"used":150,"limit":100}}'),
    /剩余 0%（已用 150\/100）/);
  assert.match(
    parseHarkBillingSummary('{"daily":{"used":-5,"limit":100}}'),
    /剩余 100%（已用 0\/100）/);
});

test('redirect final URL to login is unauthenticated', async () => {
  assert.equal(isLoginRedirectUrl(
    'https://app.hark.com/login?next=/', 'https://app.hark.com/api/billing/summary'), true);
  assert.equal(isLoginRedirectUrl(
    'https://app.hark.com/api/auth/get-session', 'https://app.hark.com/api/auth/get-session'), false);
  assert.equal(isLoginRedirectUrl(undefined, 'https://x/'), false);
  const fetchFn = async (url) => {
    if (url.endsWith('/api/auth/get-session')) {
      return { status: 200, text: async () => '{"user":{"id":"1"}}' };
    }
    return {
      status: 200,
      url: 'https://app.hark.com/login',
      text: async () => '<html>login</html>',
    };
  };
  const res = await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.equal(res.label, null);
  assert.equal(res.unauthenticated, true);
  assert.ok(res.endpointsTried.some((e) => e.endsWith(':login')));
});

test('native requests carry the quota marker header', async () => {
  const seen = [];
  const fetchFn = fakeFetch([
    ['https://app.hark.com/api/auth/get-session', { body: '{"user":{"id":"1"}}' }],
    ['https://app.hark.com/api/billing/summary',
      { body: '{"daily":{"used":1,"limit":4}}' }],
  ], seen);
  await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.ok(seen.every((x) => x.init.headers['x-aipro-quota'] === '1'));
});

test('timeout covers body read: hanging text() cannot hang the check', async () => {
  const fetchFn = async () => ({
    status: 200,
    text: () => new Promise(() => {}), // never resolves
  });
  const started = Date.now();
  const res = await fetchNativeQuota({
    platform: 'hark', cookieHeader: 's=1', cookieCount: 1, fetchFn,
    timeoutMs: 60,
  });
  assert.ok(Date.now() - started < 2000);
  assert.equal(res.label, null);
  assert.ok(res.endpointsTried.some((e) => e.endsWith(':err')));
});

test('action id cache: verified on success, invalidated on failure', async () => {
  invalidateDiscoveredActionId();
  const rsc = '1:{"subscription":{"usage":{"percentUsed":10}}}';
  const chunk = `const fetchSubscriptionAction=createServerReference("${ACTION_ID}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction");`;
  const home = '<script src="/_next/static/chunks/c0.js"></script>';
  let mode = 'discover';
  const seen = [];
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('/api/auth/check')) {
      return { status: 200, text: async () => '{"ok":true}' };
    }
    if (url.endsWith('.js')) return { status: 200, text: async () => chunk };
    if (init.method === 'POST') {
      const id = init.headers['next-action'];
      const ok = mode === 'discover'
        ? id === ACTION_ID
        : id === DEFAULT_MUSE_SUB_ACTION_ID;
      return { status: 200, text: async () => (ok ? rsc : '0:{}') };
    }
    return { status: 200, text: async () => home };
  };
  // 1) Default fails, discovery finds ACTION_ID, verified + cached.
  const first = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(first.label, /剩余 90%/);
  // 2) Cached id is tried first and works: no homepage fetch.
  seen.length = 0;
  const second = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(second.label, /剩余 90%/);
  assert.equal(seen.some((x) => x.url === 'https://muse.ai/' && !x.init.method), false);
  // 3) Cached id goes stale: invalidated, default tried as fallback.
  mode = 'default';
  const third = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(third.label, /剩余 90%/);
  invalidateDiscoveredActionId();
});

test('muse 403 does not veto: auth/check and action fall through', async () => {
  invalidateDiscoveredActionId();
  const seen = [];
  const flight = '1:{"subscription":{"usage":{"percentUsed":40,"state":"ACTIVE"}}}';
  const fetchFn = fakeFetch([
    ['https://muse.ai/api/auth/check', { status: 403, body: 'waf' }],
    [(url, init) => url === 'https://muse.ai/' && init.method === 'POST',
      { status: 200, body: flight }],
  ], seen);
  const res = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /剩余 60%/);
  assert.notEqual(res.unauthenticated, true);

  // Action 403 (stale id) triggers discovery instead of 未登录.
  invalidateDiscoveredActionId();
  let posts = 0;
  const fetchFn2 = async (url, init = {}) => {
    if (url.endsWith('/api/auth/check')) {
      return { status: 200, text: async () => '{"ok":true}' };
    }
    if (init.method === 'POST') {
      posts += 1;
      return posts === 1
        ? { status: 403, text: async () => 'forbidden' }
        : { status: 200, text: async () => flight };
    }
    if (url.endsWith('.js')) {
      return { status: 200, text: async () =>
        `fetchSubscriptionAction=createServerReference("${OTHER_ID}",fetchSubscriptionAction)` };
    }
    return { status: 200, text: async () =>
      '<script src="/_next/static/chunks/a.js"></script>' };
  };
  const res2 = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn: fetchFn2,
  });
  assert.match(res2.label, /剩余 60%/);
  assert.notEqual(res2.unauthenticated, true);
});

test('diehao action id: original 220-window algorithm, 32-char id', () => {
  const shortId = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'; // 32 hex
  const chunk = `createServerReference("${shortId}",callServer);`
    + 'export{fetchSubscriptionAction}';
  assert.equal(extractFetchSubscriptionActionId([chunk]), shortId);
});

test('chunk extraction: RSC-escaped paths', () => {
  const html = String.raw`{"chunks":["\/_next\/static\/chunks\/a.js",`
    + String.raw`"\u002f_next\u002fstatic\u002fchunks\u002fb.js"]}`;
  assert.deepEqual(extractNextStaticChunks(html, 'https://muse.ai'), [
    'https://muse.ai/_next/static/chunks/a.js',
    'https://muse.ai/_next/static/chunks/b.js',
  ]);
  // .js.map is not a chunk.
  assert.deepEqual(extractNextStaticChunks(
    '<script src="/_next/static/chunks/a.js.map"></script>',
    'https://muse.ai'), []);
});

test('muse RSC: subscription-layer row label + footer, no percent', () => {
  const label = parseMuseSubscriptionRsc(
    '1:{"subscription":{"usageRowValueLabel":"剩余 12 次",'
    + '"statusSubtitle":"周五重置","usage":{"state":"ACTIVE"}}}');
  assert.match(label, /剩余 12 次/);
  const pct = parseMuseSubscriptionRsc(
    '1:{"subscription":{"statusSubtitle":"约 3 天后重置",'
    + '"usage":{"percentUsed":40}}}');
  assert.match(pct, /剩余 60%/);
  assert.match(pct, /约 3 天后重置/);
  // Unrelated flight line percentUsed is not quota (narrowed fallback).
  assert.equal(parseMuseSubscriptionRsc(
    '1:{"other":{"percentUsed":99}}'), null);
});

test('hark meters.harkTokens shape (diehao primary)', () => {
  const label = parseHarkBillingSummary(JSON.stringify({
    plan: { name: 'Hark Pro' },
    meters: { harkTokens: {
      dailyUsed: 25, dailyLimit: 100, poolUsed: 100, poolLimit: 1000,
      dailyResetsAt: '2026-12-14T00:00:00Z',
    } },
  }));
  assert.match(label, /^今日剩余 75%（已用 25\/100）/);
  assert.match(label, /额度池剩余 90%/);
  // Fallback remaining/total shape.
  assert.match(parseHarkBillingSummary(JSON.stringify({
    usage: { remaining: 30, total: 100 },
  })), /剩余 30%（已用 70\/100）/);
  assert.equal(parseHarkBillingSummary('{"usage":{"remaining":7}}'),
    '剩余 7');
});

test('muse 403 auth/action falls through to discovery (not 未登录)', async () => {
  invalidateDiscoveredActionId();
  const rsc = '1:{"subscription":{"usage":{"percentUsed":10}}}';
  let posts = 0;
  const fetchFn = async (url, init = {}) => {
    if (url.endsWith('/api/auth/check')) {
      return { status: 403, text: async () => '' };
    }
    if (init.method === 'POST') {
      posts += 1;
      // First (default) id 403s as stale; discovered id works.
      return posts === 1
        ? { status: 403, text: async () => '' }
        : { status: 200, text: async () => rsc };
    }
    if (url.endsWith('.js')) {
      return { status: 200, text: async () =>
        `createServerReference("${ACTION_ID}",callServer);`
        + 'export{fetchSubscriptionAction}' };
    }
    return { status: 200, text: async () =>
      '<script src="/_next/static/chunks/a.js"></script>' };
  };
  const res = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /剩余 90%/);
  assert.equal(res.unauthenticated, undefined);
  invalidateDiscoveredActionId();
});

test('action id: exact Turbopack )( binding wins over usage site', () => {
  const shortId = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'; // 32 hex
  // Name first occurs at an import/usage site (220-window sees no
  // id), another action's )( binding precedes the real definition.
  const chunk = 'import{fetchSubscriptionAction}from"./x";'
    + 'x'.repeat(1000)
    + `var other=(0,z.createServerReference)("${OTHER_ID}",callServer,void 0,f,"otherAction");`
    + `var fetchSubscriptionAction=(0,z.createServerReference)("${shortId}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction");`;
  assert.equal(extractFetchSubscriptionActionId([chunk]), shortId);
  // 42-char id in the same shape, across chunks.
  assert.equal(extractFetchSubscriptionActionId([
    'fetchSubscriptionAction usage only',
    `(0,z.createServerReference)("${ACTION_ID}",callServer,void 0,f,"fetchSubscriptionAction")`,
  ]), ACTION_ID);
  // Another action's )( binding alone is never guessed.
  assert.equal(extractFetchSubscriptionActionId([
    `(0,z.createServerReference)("${OTHER_ID}",callServer,void 0,f,"otherAction");fetchSubscriptionAction`,
  ]), null);
});

test('muse action headers: router-state variant only on request', () => {
  const plain = museActionHeaders(ACTION_ID);
  assert.equal(plain['next-action'], ACTION_ID);
  assert.equal(plain.Accept, 'text/x-component');
  assert.equal(plain['Next-Router-State-Tree'], undefined);
  assert.equal(plain.RSC, undefined);
  const router = museActionHeaders(ACTION_ID, true);
  assert.equal(router.RSC, '1');
  assert.deepEqual(
    JSON.parse(decodeURIComponent(router['Next-Router-State-Tree'])),
    ['', { children: ['__PAGE__', {}] }, null, null, true]);
  assert.equal(router['Next-Router-State-Tree'], NEXT_ROUTER_STATE_TREE);
});

test('muse 409 retries once with router state, no discovery', async () => {
  invalidateDiscoveredActionId();
  const seen = [];
  const rsc = '1:{"subscription":{"usage":{"percentUsed":30}}}';
  let posts = 0;
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('/api/auth/check')) {
      return { status: 200, text: async () => '{"ok":true}' };
    }
    if (init.method === 'POST') {
      posts += 1;
      // Raw POST (no router state) 409s; router variant succeeds.
      return init.headers['Next-Router-State-Tree']
        ? { status: 200, text: async () => rsc }
        : { status: 409, text: async () => 'action not found' };
    }
    return { status: 200, text: async () => '<html>home</html>' };
  };
  const res = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /剩余 70%/);
  assert.equal(posts, 2);
  // No homepage/chunk discovery needed.
  assert.equal(seen.some((x) => x.url.endsWith('.js')), false);
  assert.deepEqual(res.endpointsTried, [
    '/api/auth/check:200', 'next-action:409', 'next-action-router:200',
  ]);
  const retry = seen.filter(
    (x) => x.init.headers?.['next-action'])[1];
  assert.equal(retry.init.headers.RSC, '1');
  assert.equal(
    retry.init.headers['next-action'], DEFAULT_MUSE_SUB_ACTION_ID);
  invalidateDiscoveredActionId();
});

test('muse 409 on both variants falls through to >12 chunk discovery', async () => {
  invalidateDiscoveredActionId();
  const rsc = '1:{"subscription":{"usage":{"percentUsed":55}}}';
  const home = Array.from({ length: 20 }, (_, i) =>
    `<script src="/_next/static/chunks/c${i}.js"></script>`).join('');
  const seen = [];
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('/api/auth/check')) {
      return { status: 200, text: async () => '{"ok":true}' };
    }
    if (url.endsWith('.js')) {
      // Action definition only in chunk 19 (beyond the old 12).
      const body = url.endsWith('/c19.js')
        ? 'fetchSubscriptionAction usage;'
          + `(0,z.createServerReference)("${ACTION_ID}",callServer,void 0,f,"fetchSubscriptionAction")`
        : '/* filler */';
      return { status: 200, text: async () => body };
    }
    if (init.method === 'POST') {
      const ok = init.headers['next-action'] === ACTION_ID
        && Boolean(init.headers['Next-Router-State-Tree']);
      return ok
        ? { status: 200, text: async () => rsc }
        : { status: 409, text: async () => 'action not found' };
    }
    return { status: 200, text: async () => home };
  };
  const res = await fetchNativeQuota({
    platform: 'muse', cookieHeader: 's=1', cookieCount: 1, fetchFn,
  });
  assert.match(res.label, /剩余 45%/);
  assert.equal(res.actionFound, true);
  assert.equal(seen.filter((x) => x.url.endsWith('.js')).length, 20);
  // Chunk diag entries collapse instead of burying the verdict.
  assert.ok(res.endpointsTried.includes('/_next/static/*.js:200x20'));
  assert.ok(res.endpointsTried.includes('next-action-router:200'));
  invalidateDiscoveredActionId();
});


test('409 repair: affinity cookie names, never auth/session', () => {
  for (const name of [
    '__vdpl', '__vdpl_abc', '__vercel_deployment', '_vercel_skew',
    'deployment_id', 'x-deployment', 'skew_protection', '__dpl',
  ]) {
    assert.equal(isDeploymentAffinityCookieName(name), true, name);
  }
  for (const name of [
    'session', '__session', 'auth_token', 'next-auth.session-token',
    '__vercel_jwt', 'vercel_auth', 'deployment_session', 'skew_token',
    'theme', 'mydeployment', 'deploymentfoo', '',
  ]) {
    assert.equal(isDeploymentAffinityCookieName(name), false, name);
  }
  // Domain-scoped to muse.ai (exact or parent-domain cookie);
  // other domains and auth cookies in the partition are untouched.
  const selected = selectDeploymentAffinityCookies([
    { name: '__vdpl', value: 'old', domain: '.muse.ai', path: '/' },
    { name: '__vdpl', value: 'sub', domain: 'api.muse.ai', path: '/' },
    { name: '__vdpl', value: 'evil', domain: '.evil.com', path: '/' },
    { name: '__vdpl', value: 'lookalike', domain: '.notmuse.ai', path: '/' },
    { name: 'session', value: 'keep', domain: '.muse.ai', path: '/' },
  ]);
  assert.deepEqual(selected.map((c) => c.value), ['old', 'sub']);
});

test('409 repair decision: muse 409 + no label + throttle elapsed', () => {
  assert.equal(MUSE_QUOTA_409_REPAIR_MARKER, 'quota-409-repair');
  assert.equal(MUSE_QUOTA_409_REPAIR_THROTTLE_MS, 15 * 60_000);
  const failed409 = {
    label: null,
    endpointsTried: ['/api/auth/check:200', 'next-action:409',
      'next-action-router:409'],
  };
  const now = 10_000_000;
  assert.equal(shouldAutoRepairMuseQuota409('muse', failed409, 0, now), true);
  // Throttled inside ~15 minutes, allowed again after.
  assert.equal(shouldAutoRepairMuseQuota409(
    'muse', failed409, now - 60_000, now), false);
  assert.equal(shouldAutoRepairMuseQuota409(
    'muse', failed409, now - MUSE_QUOTA_409_REPAIR_THROTTLE_MS, now), true);
  // Label read / logged out / other platform / no 409: no repair.
  assert.equal(shouldAutoRepairMuseQuota409(
    'muse', { ...failed409, label: '剩余 50%' }, 0, now), false);
  assert.equal(shouldAutoRepairMuseQuota409(
    'muse', { ...failed409, unauthenticated: true }, 0, now), false);
  assert.equal(shouldAutoRepairMuseQuota409('hark', failed409, 0, now), false);
  assert.equal(shouldAutoRepairMuseQuota409('muse', {
    label: null, endpointsTried: ['next-action:403'],
  }, 0, now), false);
  assert.equal(shouldAutoRepairMuseQuota409('muse', null, 0, now), false);
});
