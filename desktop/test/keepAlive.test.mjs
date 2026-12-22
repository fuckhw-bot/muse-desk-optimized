import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampKeepAliveCap,
  needsPowerSaveBlocker,
  quotaSweepDue,
  normalizeKeepAliveLevel,
  powerBlockerType,
  sanitizeSession,
  shouldAutoHibernate,
  shouldThrottleBackground,
  shouldWakeTab,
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

test('powerBlockerType: preventSleep wins, strong blocks suspension, else none', () => {
  // preventSleep on: display-sleep blocker regardless of keepalive level
  assert.equal(powerBlockerType({ preventSleep: true }), 'prevent-display-sleep');
  assert.equal(
    powerBlockerType({ keepAliveLevel: 'off', preventSleep: true }),
    'prevent-display-sleep'
  );
  assert.equal(
    powerBlockerType({ keepAliveLevel: 'standard', preventSleep: true }),
    'prevent-display-sleep'
  );
  assert.equal(
    powerBlockerType({ keepAliveLevel: 'strong', preventSleep: true }),
    'prevent-display-sleep'
  );
  // preventSleep off/unset: only strong keepalive blocks app suspension
  assert.equal(
    powerBlockerType({ keepAliveLevel: 'strong' }),
    'prevent-app-suspension'
  );
  assert.equal(
    powerBlockerType({ keepAliveLevel: 'strong', preventSleep: false }),
    'prevent-app-suspension'
  );
  assert.equal(powerBlockerType({ keepAliveLevel: 'standard' }), null);
  assert.equal(powerBlockerType({ keepAliveLevel: 'off' }), null);
  assert.equal(powerBlockerType({}), null);
  assert.equal(powerBlockerType({ keepAliveLevel: 'bogus' }), null);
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

test('keepalive cap clamps at 24 (largest preset takes effect)', () => {
  assert.equal(clampKeepAliveCap(undefined), 6);
  assert.equal(clampKeepAliveCap(4), 4);
  assert.equal(clampKeepAliveCap(16), 16);
  assert.equal(clampKeepAliveCap(24), 24);
  assert.equal(clampKeepAliveCap(50), 24);
  assert.equal(clampKeepAliveCap(0), 1);
  assert.equal(clampKeepAliveCap(NaN), 6);
});

test('quota sweep honors interval pref and protocol-direct switch', () => {
  const base = { now: 100_000_000, lastSweepAt: 0, intervalMinutes: 15, protocolDirectEnabled: true };
  assert.equal(quotaSweepDue(base), true); // startup kickoff
  assert.equal(quotaSweepDue({ ...base, intervalMinutes: 0 }), false);
  assert.equal(quotaSweepDue({ ...base, protocolDirectEnabled: false }), false);
  assert.equal(quotaSweepDue({ ...base, lastSweepAt: base.now - 14 * 60_000 }), false);
  assert.equal(quotaSweepDue({ ...base, lastSweepAt: base.now - 15 * 60_000 }), true);
  assert.equal(quotaSweepDue({ ...base, intervalMinutes: 60, lastSweepAt: base.now - 30 * 60_000 }), false);
  assert.equal(quotaSweepDue({ ...base, intervalMinutes: 999 }), true); // invalid -> 15
});

test('shouldWakeTab: dedupes rapid wakes, focus upgrade still wakes', () => {
  assert.equal(shouldWakeTab({ now: 1000, lastWakeAt: 0,
    lastWakeFocused: false, focus: false }), true);
  assert.equal(shouldWakeTab({ now: 1100, lastWakeAt: 1000,
    lastWakeFocused: false, focus: false }), false);
  assert.equal(shouldWakeTab({ now: 1100, lastWakeAt: 1000,
    lastWakeFocused: true, focus: true }), false);
  assert.equal(shouldWakeTab({ now: 1100, lastWakeAt: 1000,
    lastWakeFocused: false, focus: true }), true);
  assert.equal(shouldWakeTab({ now: 1500, lastWakeAt: 1000,
    lastWakeFocused: true, focus: false }), true);
});
