import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeColor, clampZoom, isHttpUrl, sanitizeAccountUrl,
  dedupeById, sanitizeSyncSettings, stripForbiddenImportedSettings,
} from '../src/lib/sanitize.ts';
import { parseSyncPayload, mergeSyncPayload } from '../src/lib/syncPayload.ts';

test('color/zoom/url sanitizers reject crash-inducing values', () => {
  assert.equal(sanitizeColor('sky'), 'sky');
  assert.equal(sanitizeColor('neon-ultra'), 'sage');
  assert.equal(sanitizeColor(undefined), 'sage');
  assert.equal(clampZoom(99), 3);
  assert.equal(clampZoom(Number.NaN), 1);
  assert.equal(isHttpUrl('https://claude.ai'), true);
  assert.equal(isHttpUrl('file:///etc/passwd'), false);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(sanitizeAccountUrl('file:///x', 'https://muse.ai'), 'https://muse.ai');
});

test('dedupeById keeps first, caps count', () => {
  const out = dedupeById([{ id: 'a' }, { id: 'a' }, { id: 'b' }, { id: '' }], 10);
  assert.deepEqual(out.map((x) => x.id), ['a', 'b']);
  assert.equal(dedupeById([{ id: 'a' }, { id: 'b' }], 1).length, 1);
});

test('sync settings values are validated, unknown keys dropped', () => {
  const out = sanitizeSyncSettings({
    theme: 'neon', uiFontScale: 99, defaultUrl: 'file:///etc/passwd',
    maxActiveAccounts: 0, muteNotifications: 'yes', evil: true,
  });
  assert.deepEqual(out, { uiFontScale: 1.5, maxActiveAccounts: 1 });
  assert.equal(sanitizeSyncSettings({ theme: 'dark' }).theme, 'dark');
});

test('imported settings cannot redirect sync endpoints or PIN', () => {
  const out = stripForbiddenImportedSettings({
    theme: 'dark', nasServiceUrl: 'http://evil.example:18787',
    webdavHost: 'evil.example', pinHash: 'x', globalShortcut: 'Ctrl+Q',
  });
  assert.deepEqual(out, { theme: 'dark' });
});

test('parseSyncPayload dedupes accounts and rejects bad urls/platforms', () => {
  const payload = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'android',
    accounts: [
      { id: 'a', name: 'A', platform: 'claude', url: 'file:///etc/passwd' },
      { id: 'a', name: 'A2', platform: 'claude', url: 'https://claude.ai' },
      { id: 'b', name: 'B', platform: 'nope', url: 'javascript:alert(1)' },
    ],
    settings: { theme: 'dark', defaultUrl: 'file:///x', uiFontScale: 'big' },
  }));
  assert.equal(payload.accounts.length, 2);
  assert.equal(payload.accounts[0].url, 'https://claude.ai');
  assert.equal(payload.accounts[1].platform, 'custom');
  assert.deepEqual(payload.settings, { theme: 'dark' });
});

test('mergeSyncPayload duplicate remote ids create one account', () => {
  const remote = parseSyncPayload(JSON.stringify({
    syncVersion: 1, updatedAt: 1, device: 'windows',
    accounts: [
      { id: 'x', name: 'X', platform: 'muse', url: 'https://muse.ai' },
      { id: 'x', name: 'X2', platform: 'muse', url: 'https://muse.ai' },
    ],
  }));
  // Bypass parse dedupe to prove merge itself is safe:
  remote.accounts.push({ ...remote.accounts[0], name: 'X3' });
  const merged = mergeSyncPayload(
    { accounts: [], prompts: [], notes: [] }, remote,
    (sync) => ({ id: sync.id, name: sync.name })
  );
  assert.equal(merged.accounts.length, 1);
  assert.equal(merged.addedAccounts, 1);
});
