import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeFileDownload } from '../src/lib/downloadUrl.ts';

test('document/archive/media extensions match', () => {
  for (const url of [
    'https://example.com/files/report.pdf',
    'https://example.com/files/report.PDF?token=abc',
    'https://cdn.example.com/a/bundle.zip',
    'https://cdn.example.com/a/backup.tar.gz',
    'https://example.com/media/clip.mp4',
    'https://example.com/media/song.mp3',
    'https://example.com/img/photo.jpeg',
    'https://example.com/sheet.xlsx',
  ]) {
    assert.equal(looksLikeFileDownload(url), true, url);
  }
});

test('pages, renderable text and executables do not match', () => {
  for (const url of [
    'https://example.com/page.html',
    'https://example.com/icon.svg',
    'https://example.com/notes.txt',
    'https://example.com/data.json',
    'https://example.com/readme.md',
    'https://example.com/app.apk',
    'https://example.com/setup.exe',
    'https://example.com/setup.dmg',
    'https://example.com/setup.msi',
    'https://example.com/no-extension',
    'https://example.com/dir.with.dots/page',
  ]) {
    assert.equal(looksLikeFileDownload(url), false, url);
  }
});

test('only https matches', () => {
  assert.equal(looksLikeFileDownload('http://example.com/report.pdf'), false);
  assert.equal(looksLikeFileDownload('ftp://example.com/report.pdf'), false);
  assert.equal(looksLikeFileDownload('not a url'), false);
  assert.equal(looksLikeFileDownload(''), false);
});

test('login/OAuth URLs do not match', () => {
  for (const url of [
    'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=https://example.com/cb',
    'https://example.com/login?next=/files/report.pdf',
    'https://example.com/oauth/authorize?response_type=code',
  ]) {
    assert.equal(looksLikeFileDownload(url), false, url);
  }
});

test('explicit attachment disposition hint matches', () => {
  assert.equal(
    looksLikeFileDownload(
      'https://storage.example.com/object/123?response-content-disposition=attachment%3B%20filename%3Dreport'
    ),
    true
  );
  assert.equal(
    looksLikeFileDownload(
      'https://storage.example.com/object/123?content-disposition=attachment'
    ),
    true
  );
  // Inline disposition / unrelated params are not a download hint.
  assert.equal(
    looksLikeFileDownload(
      'https://storage.example.com/object/123?response-content-disposition=inline'
    ),
    false
  );
  assert.equal(
    looksLikeFileDownload('https://example.com/page?download=attachment'),
    false
  );
});
