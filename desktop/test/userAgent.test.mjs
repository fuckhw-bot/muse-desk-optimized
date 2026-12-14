import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignClientHintHeaders,
  languageOverrideScript,
  QUOTA_REQUEST_HEADER,
  chromeVersionFromUa,
  cleanUserAgent,
  isVerificationUrl,
} from '../src/lib/userAgent.ts';
import {
  buildPresetUserAgent, normalizeAccountLanguage,
  normalizeCustomUserAgent, resolveAccountFingerprint,
  accountFingerprintChanged,
} from '../src/types.ts';

const RAW_WIN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) AIPro/1.8.8 Chrome/130.0.6723.191 Electron/33.4.11 Safari/537.36';
const RAW_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) MuseDesk/1.6.0 Chrome/130.0.6723.191 Electron/33.4.11 Safari/537.36';

test('cleanUserAgent drops AIPro/Electron tokens, keeps real platform+Chrome version', () => {
  assert.equal(
    cleanUserAgent(RAW_WIN),
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.191 Safari/537.36'
  );
  assert.equal(
    cleanUserAgent(RAW_MAC),
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.191 Safari/537.36'
  );
  assert.ok(!/AIPro|Electron|MuseDesk/i.test(cleanUserAgent(RAW_WIN)));
  assert.equal(chromeVersionFromUa(RAW_WIN), '130.0.6723.191');
});

test('alignClientHintHeaders pins UA and aligns Sec-CH-UA with it', () => {
  const ua = cleanUserAgent(RAW_WIN);
  const out = alignClientHintHeaders(
    {
      'User-Agent': RAW_WIN,
      'sec-ch-ua': '"Electron";v="33", "Chromium";v="128", "Not?A_Brand";v="99"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Linux"',
      'sec-ch-ua-full-version-list':
        '"Chromium";v="128.0.0.0", "Not?A_Brand";v="99.0.0.0"',
      Referer: 'https://hark.com/login',
    },
    ua
  );
  assert.equal(out['User-Agent'], ua);
  assert.equal(out['sec-ch-ua'], '"Chromium";v="130", "Not?A_Brand";v="99"');
  assert.equal(out['sec-ch-ua-mobile'], '?0');
  assert.equal(out['sec-ch-ua-platform'], '"Windows"');
  assert.equal(
    out['sec-ch-ua-full-version-list'],
    '"Chromium";v="130.0.6723.191", "Not?A_Brand";v="99.0.0.0"'
  );
  // Unrelated headers (incl. Referer) pass through untouched.
  assert.equal(out.Referer, 'https://hark.com/login');
});

test('alignClientHintHeaders adds no hints Chromium did not send', () => {
  const ua = cleanUserAgent(RAW_MAC);
  const out = alignClientHintHeaders({ Accept: 'text/html' }, ua);
  assert.deepEqual(Object.keys(out).sort(), ['Accept', 'User-Agent']);
});

test('verification hosts are recognised, app hosts are not', () => {
  assert.ok(isVerificationUrl('https://challenges.cloudflare.com/turnstile/v0/api.js'));
  assert.ok(isVerificationUrl('https://newassets.hcaptcha.com/captcha/v1/x'));
  assert.ok(!isVerificationUrl('https://hark.com/login'));
  assert.ok(!isVerificationUrl('not a url'));
});

test('quota marker: hook strips it and does not rewrite UA/hints', () => {
  const ua = cleanUserAgent(RAW_WIN);
  const quotaUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';
  const out = alignClientHintHeaders(
    {
      'User-Agent': quotaUa,
      'sec-ch-ua': '"Chromium";v="136", "Google Chrome";v="136"',
      'sec-ch-ua-platform': '"macOS"',
      [QUOTA_REQUEST_HEADER]: '1',
      Cookie: 'session=x',
    },
    ua
  );
  // Marker never reaches the server; quota UA/hints untouched.
  assert.equal(out[QUOTA_REQUEST_HEADER], undefined);
  assert.equal(out['User-Agent'], quotaUa);
  assert.equal(out['sec-ch-ua-platform'], '"macOS"');
  assert.match(out['sec-ch-ua'], /136/);
  assert.equal(out.Cookie, 'session=x');
});

test('fingerprint preset UA swaps platform only, keeps real Chrome version', () => {
  assert.equal(
    buildPresetUserAgent('macos-chrome', '130.0.6723.191'),
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.191 Safari/537.36');
  assert.equal(buildPresetUserAgent('auto', '130.0.6723.191'), null);
  assert.equal(buildPresetUserAgent('windows-chrome', null), null);
  assert.equal(buildPresetUserAgent('windows-chrome', 'bogus'), null);
});

test('fingerprint language/custom-UA validation and resolution', () => {
  assert.equal(normalizeAccountLanguage('en-US,en;q=0.9'), 'en-US,en');
  assert.equal(normalizeAccountLanguage('not a lang'), undefined);
  assert.equal(normalizeAccountLanguage(''), undefined);
  assert.equal(normalizeCustomUserAgent(
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36') !== undefined, true);
  assert.equal(normalizeCustomUserAgent(
    'Mozilla/5.0 (Windows NT 10.0) AIPro/2.3.0 Electron/33 Chrome/130.0.0.0'), undefined);
  const fp = resolveAccountFingerprint({});
  assert.equal(fp.userAgentPreset, 'auto');
  assert.equal(fp.language, 'zh-CN,zh,en-US,en');
  assert.equal(accountFingerprintChanged({}, { language: 'en-US,en' }), true);
  assert.equal(accountFingerprintChanged(
    { userAgentPreset: 'auto' }, {}), false);
  assert.match(languageOverrideScript('ja-JP,ja'), /ja-JP/);
  assert.equal(languageOverrideScript('bogus lang!'), '');
});
