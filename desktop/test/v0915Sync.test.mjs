import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  neutralizeLinksForRelay, replyLooksVideoQuotaExhausted,
  replyPromisesAsyncMedia, replyMentionsMediaKind,
  groupPollDeadlineMs, GROUP_POLL_VIDEO_MS,
} from '../src/lib/groupRound.ts';
import { isProxyOrWafHtmlError } from '../src/lib/nativeQuota.ts';
import { sniffAttachmentKind } from '../src/lib/mediaSniff.ts';
import { extractDocumentText } from '../src/lib/docExtract.ts';
import { webdavAncestorDirUrls } from '../src/lib/syncPayload.ts';
import { sanitizeAvatarUrl } from '../src/lib/sanitize.ts';

test('relay links neutralized, code untouched', () => {
  assert.equal(
    neutralizeLinksForRelay('看 [文档](https://example.com/a_(b)) 和 https://x.com/p。'),
    '看 文档（`https://example.com/a_(b)`） 和 `https://x.com/p`。');
  assert.equal(
    neutralizeLinksForRelay('`https://a.com` ```\nhttps://b.com\n```'),
    '`https://a.com` ```\nhttps://b.com\n```');
  assert.equal(
    neutralizeLinksForRelay('链接 https://x.com/a, 后面'),
    '链接 `https://x.com/a`, 后面');
});

test('async media negation and dispatch settle', () => {
  assert.equal(replyPromisesAsyncMedia('正在为你生成视频'), true);
  assert.equal(replyPromisesAsyncMedia('不要再生成了，正在生成的也喊停'), false);
  assert.equal(replyPromisesAsyncMedia('@小明：正在生成视频那部分交给你'), false);
  assert.equal(replyPromisesAsyncMedia('联系 a@b.com，正在为你生成图片'), true);
});

test('prompt media kind only for short replies', () => {
  assert.equal(replyMentionsMediaKind('好的', '生成一个视频'), 'video');
  const long = '好的。'.repeat(80);
  assert.equal(replyMentionsMediaKind(long, '生成一个视频'), null);
  assert.equal(
    groupPollDeadlineMs('生成视频', '我来为你生成', 60000),
    GROUP_POLL_VIDEO_MS);
});

test('video quota exhausted detection', () => {
  assert.equal(replyLooksVideoQuotaExhausted('本周视频生成数量已达上限'), true);
  assert.equal(
    replyLooksVideoQuotaExhausted('weekly video generation limit reached'),
    true);
  assert.equal(
    replyLooksVideoQuotaExhausted('视频已生成 cat.mp4，本周视频已达上限'),
    false);
  assert.equal(replyLooksVideoQuotaExhausted('视频生成中'), false);
});

test('proxy/WAF html error classification', () => {
  assert.equal(isProxyOrWafHtmlError(407, ''), true);
  assert.equal(
    isProxyOrWafHtmlError(403, '<!DOCTYPE html><html>Just a moment</html>'),
    true);
  assert.equal(isProxyOrWafHtmlError(403, '{"error":"session expired"}'),
    false);
  assert.equal(isProxyOrWafHtmlError(401, '<html>login</html>'), false);
  assert.equal(isProxyOrWafHtmlError(502, 'bad gateway'), false);
});

test('attachment sniff routing', async () => {
  const enc = new TextEncoder();
  assert.equal(sniffAttachmentKind(enc.encode('# hello\nworld')), 'text');
  assert.equal(sniffAttachmentKind(enc.encode('<svg xmlns="x"></svg>')),
    'svg');
  assert.equal(sniffAttachmentKind(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), 'image');
  assert.equal(sniffAttachmentKind(enc.encode('%PDF-1.7 blah')), 'pdf');
  const zipHead = new Uint8Array([
    0x50, 0x4b, 0x03, 0x04, ...enc.encode('ppt/presentation.xml')]);
  assert.equal(sniffAttachmentKind(zipHead), 'pptx');
  // Fake PDF that is really Markdown extracts as text.
  const fake = await extractDocumentText(
    'fake.pdf', 'application/pdf', enc.encode('# Title\n\nbody text'));
  assert.match(fake, /body text/);
  // Real image renamed .txt is not forced through text extraction.
  const img = await extractDocumentText('x.txt', 'text/plain',
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 1, 2, 3]));
  assert.equal(img, null);
});

test('webdav ancestor dirs skip dav root', () => {
  assert.deepEqual(
    webdavAncestorDirUrls('https://dav.jianguoyun.com/dav/ai-pro/sync.json'),
    ['https://dav.jianguoyun.com/dav/ai-pro/']);
  assert.deepEqual(
    webdavAncestorDirUrls('https://nas.example.com:5006/a/b/c.json'),
    ['https://nas.example.com:5006/a/',
     'https://nas.example.com:5006/a/b/']);
  assert.deepEqual(webdavAncestorDirUrls('https://x.com/sync.json'), []);
  assert.deepEqual(webdavAncestorDirUrls('not a url'), []);
});

test('avatar url sanitize', () => {
  assert.equal(sanitizeAvatarUrl('https://cdn.example.com/a.png'),
    'https://cdn.example.com/a.png');
  assert.equal(sanitizeAvatarUrl('http://cdn.example.com/a.png'), undefined);
  assert.equal(sanitizeAvatarUrl('javascript:alert(1)'), undefined);
  assert.equal(
    sanitizeAvatarUrl('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(
    sanitizeAvatarUrl(`data:image/png;base64,${'A'.repeat(300000)}`),
    undefined);
  assert.equal(
    sanitizeAvatarUrl(`https://x.com/${'a'.repeat(600)}`), undefined);
});
