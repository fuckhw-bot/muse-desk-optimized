/**
 * Normalise a user-entered per-account proxy URL into Electron
 * `proxyRules` form （叠号 proxy_bridge equivalent for the schemes
 * Electron supports natively). Embedded credentials are extracted
 * for the session `login` (proxy-auth) handler — Electron rejects /
 * ignores `user:pass@` inside proxyRules, which previously made
 * authenticated proxies silently not apply.
 */
export interface NormalizedProxy {
  rules: string;
  username?: string;
  password?: string;
}

export function normalizeProxyRules(raw: string): NormalizedProxy | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  // Bare host:port is treated as an HTTP proxy (common paste shape).
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase();
  if (!url.hostname) return null;
  const host = url.port ? `${url.hostname}:${url.port}` : url.hostname;
  const username = url.username ? decodeURIComponent(url.username) : undefined;
  const password = url.password ? decodeURIComponent(url.password) : undefined;
  if (scheme === 'http' || scheme === 'https') {
    return { rules: `http=${host};https=${host}`, username, password };
  }
  if (scheme === 'socks5' || scheme === 'socks5h' || scheme === 'socks') {
    return { rules: `socks5://${host}`, username, password };
  }
  if (scheme === 'socks4') {
    return { rules: `socks4://${host}`, username, password };
  }
  return null;
}
