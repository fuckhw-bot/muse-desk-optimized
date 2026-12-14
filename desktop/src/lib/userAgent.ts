/**
 * Embedded-browser identity consistency (desktop).
 *
 * Electron's default UA is e.g.
 *   Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36
 *   (KHTML, like Gecko) AIPro/1.8.8 Chrome/130.0.6723.191
 *   Electron/33.4.11 Safari/537.36
 * The old cleaner only stripped Electron/MuseDesk tokens, so the renamed
 * app kept advertising "AIPro/<version>" on every request and in
 * navigator.userAgent — sites with bot/verification checks (Cloudflare
 * Turnstile on Hark, Google sign-in) treat an unknown app token in the UA
 * as an embedded/automated client and fail the check.
 *
 * Fix: rebuild the canonical Chromium UA from the two facts that are
 * actually true — the OS platform segment and the bundled Chromium
 * version — and drop every other product token. The version is never
 * invented or bumped: it always matches the engine that is really
 * running, so UA, Sec-CH-UA and navigator.userAgentData stay consistent.
 * This does not solve or bypass any captcha; the user still completes
 * verification themselves in a page that no longer looks malformed.
 */

const CHROME_TOKEN = /Chrome\/(\d+(?:\.\d+){0,3})/;
import { normalizeAccountLanguage } from '../types.ts';

const PLATFORM_SEGMENT = /^Mozilla\/5\.0 \(([^)]*)\)/;

/** Full bundled-Chromium version from a raw UA, e.g. "130.0.6723.191". */
export function chromeVersionFromUa(rawUa: string): string | null {
  const m = CHROME_TOKEN.exec(rawUa || '');
  return m ? m[1] : null;
}

/**
 * Canonical Chrome UA: real platform + real Chromium version, no
 * Electron/app product tokens. Falls back to stripping known embedded
 * tokens when the raw UA has no Chrome token to rebuild from.
 */
export function cleanUserAgent(rawUa: string): string {
  const raw = (rawUa || '').trim();
  const version = chromeVersionFromUa(raw);
  const platform = PLATFORM_SEGMENT.exec(raw)?.[1]?.trim();
  if (version && platform) {
    return (
      `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) ` +
      `Chrome/${version} Safari/537.36`
    );
  }
  return raw
    .replace(/\sElectron\/[^\s]+/g, '')
    .replace(/\s(?:AIPro|AI\s?Pro|MuseDesk|muse-desk)\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Sec-CH-UA-Platform value implied by a UA platform segment. */
export function clientHintPlatform(cleanUa: string): string | null {
  const platform = PLATFORM_SEGMENT.exec(cleanUa || '')?.[1] || '';
  if (/Windows/i.test(platform)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(platform)) return 'macOS';
  if (/CrOS/i.test(platform)) return 'Chrome OS';
  if (/Android/i.test(platform)) return 'Android';
  if (/Linux|X11/i.test(platform)) return 'Linux';
  return null;
}

/** Brands that reveal an embedded shell rather than the engine itself. */
const EMBEDDED_BRAND =
  /electron|aipro|ai\s?pro|musedesk|muse-desk|webview/i;

function alignBrandList(
  value: string,
  major: string,
  fullVersion: string,
  full: boolean
): string {
  const brands: Array<{ brand: string; version: string }> = [];
  const re = /"([^"]+)"\s*;\s*v="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    const brand = m[1];
    if (EMBEDDED_BRAND.test(brand)) continue;
    // Chromium-family brands must report the engine that is really
    // running — the same version the UA claims. GREASE brands
    // (Not?A_Brand etc.) keep their deliberately meaningless version.
    const isEngine = /^(Chromium|Google Chrome)$/i.test(brand);
    brands.push({
      brand,
      version: isEngine ? (full ? fullVersion : major) : m[2],
    });
  }
  if (!brands.some((b) => /^Chromium$/i.test(b.brand))) {
    brands.push({ brand: 'Chromium', version: full ? fullVersion : major });
  }
  return brands.map((b) => `"${b.brand}";v="${b.version}"`).join(', ');
}

/**
 * Align outgoing request headers with the clean UA, in place on a copy.
 * Only headers Chromium already sends are rewritten (no hints are added
 * that the engine would not send, and no "Google Chrome" brand is
 * invented — navigator.userAgentData in Electron reports Chromium +
 * GREASE, so the header must say the same or header/JS disagree).
 * User-Agent is pinned to the clean UA so subresource/download/popup
 * requests can never leak the raw Electron UA.
 */
/**
 * Marker header on quota requests (native protocol HTTP + in-page
 * probe). Those requests deliberately carry their own UA/client-hint
 * set (native: the protocol Chrome 136 macOS hints); the session UA
 * hook rewriting them to the embedded clean UA made UA and
 * sec-ch-ua disagree and WAF checks rejected the quota call. The
 * hook strips this marker and passes every other header untouched,
 * so the marker itself never reaches the server.
 */
export const QUOTA_REQUEST_HEADER = 'x-aipro-quota';

export function alignClientHintHeaders(
  headers: Record<string, string>,
  cleanUa: string
): Record<string, string> {
  const out: Record<string, string> = { ...headers };
  const markerKey = Object.keys(out).find(
    (k) => k.toLowerCase() === QUOTA_REQUEST_HEADER
  );
  if (markerKey) {
    delete out[markerKey];
    // Native quota must hit the wire exactly like 叠号's reqwest
    // client: explicit headers + UA only. Chromium's net stack
    // auto-adds Accept-Language (session languages), extra client
    // hints and Priority — strip them, and pin Accept-Encoding to
    // reqwest's gzip, deflate.
    for (const key of Object.keys(out)) {
      const lower = key.toLowerCase();
      if (lower === 'accept-language' || lower === 'priority'
          || lower.startsWith('sec-ch-ua-')
          && lower !== 'sec-ch-ua-mobile'
          && lower !== 'sec-ch-ua-platform') {
        delete out[key];
      }
    }
    out['Accept-Encoding'] = 'gzip, deflate';
    return out;
  }
  const version = chromeVersionFromUa(cleanUa);
  const platform = clientHintPlatform(cleanUa);
  for (const key of Object.keys(out)) {
    const lower = key.toLowerCase();
    if (lower === 'user-agent') {
      out[key] = cleanUa;
    } else if (version && lower === 'sec-ch-ua') {
      out[key] = alignBrandList(out[key], version.split('.')[0], version, false);
    } else if (version && lower === 'sec-ch-ua-full-version-list') {
      out[key] = alignBrandList(out[key], version.split('.')[0], version, true);
    } else if (version && lower === 'sec-ch-ua-full-version') {
      out[key] = `"${version}"`;
    } else if (platform && lower === 'sec-ch-ua-platform') {
      out[key] = `"${platform}"`;
    } else if (lower === 'sec-ch-ua-mobile') {
      out[key] = '?0';
    }
  }
  if (!Object.keys(out).some((k) => k.toLowerCase() === 'user-agent')) {
    out['User-Agent'] = cleanUa;
  }
  return out;
}

/**
 * Document-start navigator.language(s) override matching the
 * session Accept-Language, so JS and header never disagree (the
 * session language alone does not move navigator.language in
 * Electron). Invalid/empty list -> '' (page keeps its default).
 */
export function languageOverrideScript(raw: string | undefined | null): string {
  const language = normalizeAccountLanguage(raw);
  if (!language) return '';
  const tags = language.split(',');
  return `(function(){try{` +
    `var tags=${JSON.stringify(tags)};` +
    `Object.defineProperty(navigator,'language',{get:function(){return tags[0];},configurable:true});` +
    `Object.defineProperty(navigator,'languages',{get:function(){return tags.slice();},configurable:true});` +
    `}catch(e){}})();`;
}

/**
 * Hosts that run human-verification widgets. Our identity hook, reply
 * observer and dark-CSS injection must never run inside these pages:
 * wrapping fetch/XHR or restyling a challenge page can break the check
 * and looks like tampering. The user completes verification untouched.
 */
const VERIFICATION_HOST =
  /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|turnstile\.cloudflare\.com)$/i;

export function isVerificationHost(hostname: string): boolean {
  return VERIFICATION_HOST.test((hostname || '').trim());
}

export function isVerificationUrl(url: string): boolean {
  try {
    return isVerificationHost(new URL(url).hostname);
  } catch {
    return false;
  }
}
