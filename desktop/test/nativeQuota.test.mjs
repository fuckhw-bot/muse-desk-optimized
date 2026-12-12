import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCookieHeader,
  extractFetchSubscriptionActionId,
  extractNextStaticChunks,
  fetchNativeQuota,
  parseHarkBillingSummary,
  parseMuseSubscriptionRsc,
} from '../src/lib/nativeQuota.ts';

const ACTION_ID = 'a'.repeat(40);
const OTHER_ID = 'b'.repeat(40);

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

test('cookie header: dedupe by longest path, expired/malformed dropped', () => {
  const { header, count } = buildCookieHeader([
    { name: 'session', value: 'root', path: '/' },
    { name: 'session', value: 'deep', path: '/api/auth' },
    { name: 'old', value: 'x', expirationDate: 1000 },
    { name: 'bad name', value: 'x' },
    { name: 'empty', value: '' },
    { name: 'theme', value: 'dark' },
  ], 2000);
  assert.equal(count, 2);
  assert.match(header, /session=deep/);
  assert.match(header, /theme=dark/);
  assert.doesNotMatch(header, /old=/);
});

test('next static chunks: first 12 unique .js only', () => {
  const html = Array.from({ length: 20 }, (_, i) =>
    `<script src="/_next/static/chunks/c${i}.js"></script>`).join('')
    + '<script src="/_next/static/chunks/c0.js"></script>'
    + '<link href="/_next/static/css/x.css">';
  const chunks = extractNextStaticChunks(html, 'https://muse.ai');
  assert.equal(chunks.length, 12);
  assert.equal(chunks[0], 'https://muse.ai/_next/static/chunks/c0.js');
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

test('native muse flow: HTML -> chunks -> next-action POST', async () => {
  const seen = [];
  const html = '<script src="/_next/static/chunks/main.js"></script>';
  const chunk =
    `fetchSubscriptionAction=createServerReference("${ACTION_ID}",callServer)`;
  const rsc = '1:{"subscription":{"usage":{"percentUsed":10,'
    + '"resetsAt":"2026-12-20T00:00:00Z"}}}';
  const fetchFn = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.endsWith('main.js')) return { status: 200, text: async () => chunk };
    if (init.method === 'POST') return { status: 200, text: async () => rsc };
    return { status: 200, text: async () => html };
  };
  const res = await fetchNativeQuota({
    platform: 'muse',
    cookieHeader: 'session=secret-value',
    cookieCount: 1,
    userAgent: 'UA',
    fetchFn,
  });
  assert.match(res.label, /剩余 90%/);
  assert.equal(res.actionFound, true);
  const post = seen.find((s) => s.init.method === 'POST');
  assert.equal(post.init.headers['next-action'], ACTION_ID);
  assert.equal(post.init.headers.accept, 'text/x-component');
  assert.equal(post.init.body, '[{"includeAgreement":true}]');
  assert.equal(post.init.headers.Cookie, 'session=secret-value');
  // diagnostics never carry cookie values or action ids
  assert.doesNotMatch(JSON.stringify(res.endpointsTried), /secret/);
  assert.doesNotMatch(JSON.stringify(res.endpointsTried), new RegExp(ACTION_ID));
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
