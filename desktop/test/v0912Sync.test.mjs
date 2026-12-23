import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relayMediaNames, relayMediaNote } from '../src/lib/groupRound.ts';
import { normalizeAccountEmail, accountEmailFromRecord } from '../src/lib/accountEmail.ts';
import { loadTimeoutMs, loadWatchdogShouldFire } from '../src/lib/loadWatchdog.ts';
import { autoApproveScript } from '../src/lib/autoApprove.ts';

test('relay media note names produced files, deduped', () => {
  assert.deepEqual(relayMediaNames('已生成 cat.mp4 和 cat.mp4，封面 cover.png'), ['cat.mp4', 'cover.png']);
  assert.match(relayMediaNote('done: clip.webm'), /未随文本传递.*clip\.webm/);
  assert.equal(relayMediaNote('纯文本回复'), '');
});

test('account email normalization', () => {
  assert.equal(normalizeAccountEmail(' a@b.com '), 'a@b.com');
  assert.equal(normalizeAccountEmail('not-an-email'), null);
  assert.equal(normalizeAccountEmail('a@b'), null);
  assert.equal(normalizeAccountEmail('a b@c.com'), null);
  assert.equal(accountEmailFromRecord({ account_email: 'x@y.io' }), 'x@y.io');
  assert.equal(accountEmailFromRecord({ alias: 'z@y.io' }), 'z@y.io');
  assert.equal(accountEmailFromRecord({ alias: '小明' }), null);
});

test('load watchdog race guard', () => {
  assert.ok(loadTimeoutMs(true) > loadTimeoutMs(false));
  const base = { armedGen: 2, currentGen: 2, stillLoading: true, armedUrl: 'https://a', currentUrl: 'https://a' };
  assert.equal(loadWatchdogShouldFire(base), true);
  assert.equal(loadWatchdogShouldFire({ ...base, currentGen: 3 }), false);
  assert.equal(loadWatchdogShouldFire({ ...base, stillLoading: false }), false);
  assert.equal(loadWatchdogShouldFire({ ...base, currentUrl: 'https://b' }), false);
});

test('auto-approve script treats vault/stripe as danger', () => {
  const s = autoApproveScript(true);
  assert.match(s, /vault/);
  assert.match(s, /stripe/);
});
