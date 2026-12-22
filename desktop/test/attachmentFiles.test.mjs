import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasTransferFiles,
  isHeicMimeOrName,
  isUsableTransferFile,
  normalizePastedFileName,
  replaceExtWithJpg,
  selectAttachmentBatch,
} from '../src/lib/attachmentFiles.ts';
import { steppedDownscaleSizes } from '../src/lib/avatarCutout.ts';
import {
  isSubscriptionInfoPlaceholder,
  parseProxyList,
} from '../src/lib/parsers.ts';

test('heic detection by mime and name', () => {
  assert.equal(isHeicMimeOrName('a.jpg', 'image/heic'), true);
  assert.equal(isHeicMimeOrName('IMG_1.HEIC', ''), true);
  assert.equal(isHeicMimeOrName('a.heif', 'application/octet-stream'), true);
  assert.equal(isHeicMimeOrName('a.jpg', 'image/jpeg'), false);
  assert.equal(replaceExtWithJpg('IMG_1.heic'), 'IMG_1.jpg');
  assert.equal(replaceExtWithJpg('noext'), 'noext.jpg');
  assert.equal(replaceExtWithJpg(''), 'image.jpg');
});

test('pasted file naming', () => {
  assert.equal(normalizePastedFileName('doc.pdf', 'application/pdf', 0, 1), 'doc.pdf');
  assert.equal(normalizePastedFileName('', 'image/png', 2, 99), 'pasted-99-2.png');
  assert.equal(normalizePastedFileName('shot', 'image/jpeg', 0, 1), 'shot.jpg');
  assert.equal(normalizePastedFileName('trailing.', 'text/plain', 0, 1), 'trailing.txt');
});

test('transfer detection', () => {
  assert.equal(hasTransferFiles(null), false);
  assert.equal(hasTransferFiles({ files: { length: 1 } }), true);
  assert.equal(hasTransferFiles({ items: [{ kind: 'string' }, { kind: 'file' }] }), true);
  assert.equal(hasTransferFiles({ types: ['text/plain', 'Files'] }), true);
  assert.equal(hasTransferFiles({ types: ['text/plain'] }), false);
  assert.equal(isUsableTransferFile({ size: 0, name: '' }), false);
  assert.equal(isUsableTransferFile({ size: 0, name: 'a.txt' }), true);
});

test('stepped downscale sizes', () => {
  assert.deepEqual(steppedDownscaleSizes(4000, 96), [2000, 1000, 500, 250, 125, 96]);
  assert.deepEqual(steppedDownscaleSizes(150, 96), [96]);
  assert.deepEqual(steppedDownscaleSizes(50, 96), [96]);
});

test('subscription info placeholder nodes dropped', () => {
  assert.equal(isSubscriptionInfoPlaceholder('剩余流量：100GB', '1.2.3.4'), true);
  assert.equal(isSubscriptionInfoPlaceholder('套餐到期 2027-01-01', 'x.com'), true);
  assert.equal(isSubscriptionInfoPlaceholder('127.0.0.1:7890', '127.0.0.1'), false);
  assert.equal(isSubscriptionInfoPlaceholder('HK 01', 'hk.example.com'), false);
  const r = parseProxyList([
    'http://1.2.3.4:8080#%E5%89%A9%E4%BD%99%E6%B5%81%E9%87%8F100GB',
    'http://5.6.7.8:8080#HK01',
  ].join('\n'));
  assert.equal(r.proxies.length, 1);
  assert.equal(r.proxies[0].label, 'HK01');
});

test('attachment batch budget: count and total bytes', () => {
  const f = (size) => ({ size });
  const mb = 1024 * 1024;
  let r = selectAttachmentBatch([f(60 * mb), f(60 * mb), f(1)], 0);
  assert.equal(r.accepted.length, 2);
  assert.equal(r.rejected.length, 1);
  r = selectAttachmentBatch([f(1), f(1), f(1)], 9);
  assert.equal(r.accepted.length, 1);
  assert.equal(r.rejected.length, 2);
  r = selectAttachmentBatch([], 0);
  assert.deepEqual(r, { accepted: [], rejected: [] });
});
