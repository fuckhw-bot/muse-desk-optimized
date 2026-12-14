import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { normalizeProxyRules } from '../src/lib/proxyRules.ts';
import {
  parseAccountTimezone,
  timezoneOverrideScript,
} from '../src/lib/timezone.ts';

test('proxy rules normalisation incl. embedded auth extraction', () => {
  assert.deepEqual(normalizeProxyRules('http://127.0.0.1:7890'),
    { rules: 'http=127.0.0.1:7890;https=127.0.0.1:7890',
      username: undefined, password: undefined,
      scheme: 'http', needsBridge: false });
  // diehao needs_local_bridge: http+auth / https / socks5(h).
  assert.equal(
    normalizeProxyRules('http://u:p@127.0.0.1:7890').needsBridge, true);
  assert.equal(
    normalizeProxyRules('https://127.0.0.1:8443').needsBridge, true);
  assert.equal(
    normalizeProxyRules('socks5://127.0.0.1:1080').needsBridge, true);
  assert.deepEqual(normalizeProxyRules('127.0.0.1:7890').rules,
    'http=127.0.0.1:7890;https=127.0.0.1:7890');
  const socks = normalizeProxyRules('socks5://user:p%40ss@proxy.example:1080');
  assert.equal(socks.rules, 'socks5://proxy.example:1080');
  assert.equal(socks.username, 'user');
  assert.equal(socks.password, 'p@ss');
  assert.equal(normalizeProxyRules('ftp://x:21'), null);
  assert.equal(normalizeProxyRules(''), null);
  assert.equal(normalizeProxyRules('http://'), null);
});

test('timezone parse: IANA only, canonicalised', () => {
  assert.equal(parseAccountTimezone('America/New_York'), 'America/New_York');
  assert.equal(parseAccountTimezone('UTC'), 'UTC');
  assert.equal(parseAccountTimezone(''), null);
  assert.equal(parseAccountTimezone('Mars/Olympus'), null);
  assert.equal(parseAccountTimezone('UTC+8;rm'), null);
});

test('timezone override script: Intl + Date getters report account zone', () => {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(timezoneOverrideScript('America/New_York'), sandbox);
  // 2026-01-15T12:00:00Z is 07:00 EST (UTC-5).
  const out = vm.runInContext(`(() => {
    const d = new Date('2026-01-15T12:00:00Z');
    return {
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      hours: d.getHours(),
      offset: d.getTimezoneOffset(),
      epoch: d.getTime(),
    };
  })()`, sandbox);
  assert.equal(out.tz, 'America/New_York');
  assert.equal(out.hours, 7);
  assert.equal(out.offset, 300);
  assert.equal(out.epoch, Date.parse('2026-01-15T12:00:00Z'));
  assert.equal(timezoneOverrideScript('not/a-zone'), '');
});
