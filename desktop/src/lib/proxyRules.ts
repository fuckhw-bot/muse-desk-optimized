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
  /** Lowercase scheme: http | https | socks5 | socks5h | socks4. */
  scheme: string;
  /**
   * 叠号 needs_local_bridge: http-with-auth / https / socks5 /
   * socks5h cannot ride Chromium proxyRules (no embedded auth, no
   * SOCKS5 auth) and must go through electron/proxyBridge.ts;
   * `rules` is then replaced by the local bridge address.
   */
  needsBridge: boolean;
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
    return {
      rules: `http=${host};https=${host}`, username, password,
      scheme, needsBridge: scheme === 'https'
        || Boolean(username) || password !== undefined,
    };
  }
  if (scheme === 'socks5' || scheme === 'socks5h' || scheme === 'socks') {
    return {
      rules: `socks5://${host}`, username, password,
      scheme: scheme === 'socks' ? 'socks5' : scheme,
      needsBridge: true,
    };
  }
  if (scheme === 'socks4') {
    // 叠号 bridge does not speak socks4 either; Chromium does
    // (no auth in socks4). Direct rules, fail-closed on error.
    return {
      rules: `socks4://${host}`, username, password,
      scheme, needsBridge: false,
    };
  }
  return null;
}
