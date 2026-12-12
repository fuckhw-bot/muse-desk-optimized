import test from 'node:test';
import assert from 'node:assert/strict';
import {
  needsPowerSaveBlocker,
  normalizeKeepAliveLevel,
  sanitizeSession,
  shouldAutoHibernate,
  shouldThrottleBackground,
} from '../src/lib/keepAlive.ts';

test('keepalive level defaults to standard, only off/strong pass through', () => {
  assert.equal(normalizeKeepAliveLevel('off'), 'off');
  assert.equal(normalizeKeepAliveLevel('strong'), 'strong');
  assert.equal(normalizeKeepAliveLevel('standard'), 'standard');
  assert.equal(normalizeKeepAliveLevel(undefined), 'standard');
  assert.equal(normalizeKeepAliveLevel('bogus'), 'standard');
});

test('background throttling only at off level for hidden views', () => {
  assert.equal(shouldThrottleBackground('off', false), true);
  assert.equal(shouldThrottleBackground('off', true), false);
  assert.equal(shouldThrottleBackground('standard', false), false);
  assert.equal(shouldThrottleBackground('strong', false), false);
});

test('power save blocker and auto-hibernate follow level', () => {
  assert.equal(needsPowerSaveBlocker('strong'), true);
  assert.equal(needsPowerSaveBlocker('standard'), false);
  assert.equal(needsPowerSaveBlocker('off'), false);
  assert.equal(shouldAutoHibernate('strong', 30), false);
  assert.equal(shouldAutoHibernate('standard', 30), true);
  assert.equal(shouldAutoHibernate('standard', 0), false);
  assert.equal(shouldAutoHibernate('off', 15), true);
});

test('sanitizeSession drops unknown accounts and bad urls, clamps index', () => {
  const valid = new Set(['a', 'b']);
  const session = sanitizeSession(
    {
      openAccountIds: ['a', 'ghost', 'a', 'b'],
      tabs: {
        a: { urls: ['https://muse.ai/chat/1', 'javascript:alert(1)', ''], activeIndex: 9 },
        ghost: { urls: ['https://example.com'], activeIndex: 0 },
        b: { urls: ['not-a-url'], activeIndex: 0 },
      },
      savedAt: 123,
    },
    valid
  );
  assert.deepEqual(session.openAccountIds, ['a', 'b']);
  assert.deepEqual(session.tabs, {
    a: { urls: ['https://muse.ai/chat/1'], activeIndex: 0 },
  });
  assert.equal(session.savedAt, 123);
  assert.deepEqual(sanitizeSession(null, valid).openAccountIds, []);
  assert.deepEqual(sanitizeSession('junk', valid).tabs, {});
});
