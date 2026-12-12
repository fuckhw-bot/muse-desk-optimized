import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSemver, isNewerVersion, isSignatureError,
  signatureFallbackMessage, isReleaseIncompleteError,
} from '../src/lib/version.ts';

test('semver parse/compare', () => {
  assert.deepEqual(parseSemver('v1.8.9'), [1, 8, 9]);
  assert.deepEqual(parseSemver('1.9.0-beta.1'), [1, 9, 0]);
  assert.deepEqual(parseSemver(''), [0, 0, 0]);
  assert.equal(isNewerVersion('1.8.9', '1.8.8'), true);
  assert.equal(isNewerVersion('1.8.8', '1.8.8'), false);
  assert.equal(isNewerVersion('1.8.7', '1.8.8'), false);
  assert.equal(isNewerVersion('2.0.0', '1.99.99'), true);
});

test('signature fallback names the right package per platform', () => {
  assert.match(signatureFallbackMessage('darwin'), /dmg/);
  assert.match(signatureFallbackMessage('win32'), /Setup/);
  assert.doesNotMatch(signatureFallbackMessage('win32'), /dmg/);
  assert.equal(isSignatureError('Code signature did not pass validation'), true);
  assert.equal(isSignatureError('network timeout'), false);
});

test('incomplete-release errors are recognised', () => {
  assert.equal(isReleaseIncompleteError('Cannot find latest.yml in the latest release artifacts'), true);
  assert.equal(isReleaseIncompleteError('HttpError: 404 latest-mac.yml'), true);
  assert.equal(isReleaseIncompleteError('socket hang up'), false);
});
