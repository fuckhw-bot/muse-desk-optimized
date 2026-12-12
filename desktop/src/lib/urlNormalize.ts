/**
 * Normalize user-typed account/address-bar input into a loadable URL.
 * Pure + unit-tested: localhost/IP:port custom sites and
 * protocol-relative URLs must work; non-web schemes never load.
 */
export function normalizeAccountUrl(raw: string): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'https://muse.ai';
  // Gemini: bare host redirects through consent/app hops that can stall
  // in an embedded view; go straight to the app entry.
  if (/^https:\/\/gemini\.google\.com\/?$/i.test(trimmed)) {
    return 'https://gemini.google.com/app';
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  // localhost / 127.0.0.1 / [::1] with optional port+path (local dev sites).
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#].*)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  // IPv4 host with optional port (LAN NAS / router admin pages).
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(trimmed)) {
    return `http://${trimmed}`;
  }
  // host:port/path (custom site on a nonstandard port).
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+:\d+([/?#].*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  // Any other scheme (file:, javascript:, data:, about:…) is refused.
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return 'https://muse.ai';
  if (trimmed.includes('.') && !trimmed.includes(' ')) {
    return `https://${trimmed}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}
