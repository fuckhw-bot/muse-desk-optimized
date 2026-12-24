/**
 * Local HTTP-proxy bridge for upstream proxies Chromium cannot use
 * directly — port of 叠号 proxy_bridge.rs (Apache-2.0, see NOTICE):
 * `needs_local_bridge` there is http-with-auth / https / socks5 /
 * socks5h, bridged to a local 127.0.0.1 HTTP proxy that speaks
 * CONNECT (and absolute-form plain HTTP) to the client and the
 * upstream protocol (HTTP CONNECT + Basic auth, TLS-then-CONNECT
 * for https proxies, SOCKS5 handshake with optional user/pass and
 * domain-name targets) to the proxy server. {rand}/{RAND} in the
 * upstream URL expands per connection (rotating-session proxies).
 *
 * Why: Electron proxyRules has no embedded-auth form and no SOCKS5
 * auth at all, so `socks5://user:pass@host:1080` accounts silently
 * went direct (or nowhere) — quota requests then hit the WAF from
 * the wrong exit IP. With the bridge the session proxy is always
 * the local bridge; if the upstream is down the request FAILS
 * (fail-closed), it never falls back to a direct connection.
 *
 * Pure node:net/tls (no Electron import) so node tests can drive a
 * fake SOCKS5/HTTP upstream. Bridges are cached per upstream URL
 * (LRU, 48 like 叠号 MAX_WEBVIEW_BRIDGE_ENTRIES); evicted bridges
 * are closed. Credentials live only in this process's memory and
 * in the upstream handshake — never logged.
 */
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import {
  isLoopbackOrPrivateHost,
  stripProxyCredentials,
} from '../src/lib/proxyProbe.ts';

const CONNECT_TIMEOUT_MS = 12_000;
const MAX_HEADER_BYTES = 32 * 1024;
const MAX_BRIDGE_ENTRIES = 48;

export interface UpstreamProxy {
  scheme: 'http' | 'https' | 'socks5' | 'socks5h';
  host: string;
  port: number;
  username?: string;
  password?: string;
  /** Original URL string (cache key; may contain {rand}). */
  raw: string;
}

/** Parse a proxy URL; null when unsupported/unparseable. */
export function parseUpstreamProxy(raw: string): UpstreamProxy | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `http://${trimmed}`; // bare host:port = http proxy
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const schemeRaw = url.protocol.replace(/:$/, '').toLowerCase();
  const scheme = schemeRaw === 'socks' ? 'socks5' : schemeRaw;
  if (scheme !== 'http' && scheme !== 'https'
      && scheme !== 'socks5' && scheme !== 'socks5h') {
    return null;
  }
  if (!url.hostname) return null;
  const defaultPort = scheme === 'https' ? 443
    : scheme.startsWith('socks') ? 1080 : 8080;
  const port = url.port ? Number(url.port) : defaultPort;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const dec = (v: string): string | undefined => {
    if (!v) return undefined;
    try { return decodeURIComponent(v); } catch { return v; }
  };
  return {
    scheme: scheme as UpstreamProxy['scheme'],
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port,
    username: dec(url.username),
    password: dec(url.password),
    raw: trimmed,
  };
}

/** 叠号 needs_local_bridge: http+auth, https, socks5, socks5h. */
export function needsLocalBridge(p: UpstreamProxy): boolean {
  if (p.scheme === 'http') {
    return Boolean(p.username) || p.password !== undefined;
  }
  return true; // https | socks5 | socks5h
}

// ------------------------------------------------- bridge error memory
//
// Chromium reports only a generic tunnel failure to the fetch
// caller; the actionable cause (407 from the upstream, SOCKS5
// auth rejection, pre-proxy failure…) happens inside this bridge.
// Remember the most recent real error per upstream so the proxy
// test can surface it instead of the generic outer text.

const BRIDGE_ERROR_TTL_MS = 15_000;
const MAX_BRIDGE_ERROR_ENTRIES = 64;

interface BridgeErrorEntry {
  message: string;
  atMs: number;
}

const lastBridgeErrors = new Map<string, BridgeErrorEntry>();

/** Disconnect noise from either peer closing — not an upstream
 *  fault worth reporting over the real error. */
const BRIDGE_NOISE_CODES = new Set([
  'ECONNRESET', 'EPIPE', 'ECONNABORTED', 'ERR_CANCELED',
]);
const BRIDGE_NOISE_TEXT =
  /broken pipe|socket hang up|connection reset by peer|write EPIPE/i;

export function recordBridgeError(raw: string, err: unknown): void {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  if (typeof code === 'string' && BRIDGE_NOISE_CODES.has(code)) return;
  const message = stripProxyCredentials(
    err instanceof Error ? err.message : String(err ?? '')
  ).replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!message || BRIDGE_NOISE_TEXT.test(message)) return;
  const key = (raw ?? '').trim();
  if (!key) return;
  lastBridgeErrors.delete(key); // refresh insertion order
  lastBridgeErrors.set(key, { message, atMs: Date.now() });
  while (lastBridgeErrors.size > MAX_BRIDGE_ERROR_ENTRIES) {
    const oldest = lastBridgeErrors.keys().next().value;
    if (oldest === undefined) break;
    lastBridgeErrors.delete(oldest);
  }
}

/**
 * Consume the bridge error recorded for this upstream within the
 * last 15s (null when none / stale). Consuming keeps a later,
 * unrelated failure from being explained by an old error.
 */
export function takeRecentBridgeError(raw: string): string | null {
  const key = (raw ?? '').trim();
  const entry = lastBridgeErrors.get(key);
  if (!entry) return null;
  lastBridgeErrors.delete(key);
  return Date.now() - entry.atMs <= BRIDGE_ERROR_TTL_MS
    ? entry.message : null;
}

// ------------------------------------------------------ system pre-proxy
//
// A SOCKS5 upstream on the public internet is often only
// reachable through the OS-configured proxy (corporate / campus
// network, local Clash in system-proxy mode). main.ts injects a
// resolver backed by Electron's session.resolveProxy; when it
// names a pre-proxy, the bridge chains: pre-proxy -> SOCKS5
// upstream -> target. Fail-closed: a broken pre-proxy is an
// error, never a silent direct connection that would leak the
// real exit IP.

export interface PreProxyEndpoint {
  scheme: 'http' | 'https' | 'socks5' | 'socks5h';
  host: string;
  port: number;
  username?: string;
  password?: string;
}

export interface ProxyBridgeOptions {
  /** Account-level front relay (叠号 v0.9.13 proxy_relay_url):
   *  chain relay -> landing proxy -> target. socks/http(s) only
   *  here (no sing-box kernel for vless/vmess/ss/hy2). */
  relayUrl?: string;
  /** Dial the landing proxy directly, never via system proxy
   *  (叠号 v0.9.13 proxy_skip_system_proxy). Mutually exclusive
   *  with relayUrl; relay wins if both are somehow set. */
  skipSystemProxy?: boolean;
}

/** Bridge cache key: landing + relay + skip mode are distinct
 *  routes and must never share a listener (叠号 cache key gained
 *  the skip dimension in v0.9.13). */
export function proxyBridgeKey(
  upstreamRaw: string, opts?: ProxyBridgeOptions
): string {
  const relay = (opts?.relayUrl ?? '').trim();
  const skip = !relay && Boolean(opts?.skipSystemProxy);
  return `${(upstreamRaw ?? '').trim()}\nrelay=${relay}\nskip=${skip ? 1 : 0}`;
}

export type PreProxyResolver = (
  upstream: Readonly<UpstreamProxy>
) => Promise<PreProxyEndpoint | string | null | undefined>
  | PreProxyEndpoint | string | null | undefined;

let preProxyResolver: PreProxyResolver | null = null;

export function setPreProxyResolver(fn: PreProxyResolver | null): void {
  preProxyResolver = fn;
}

/** Human route label of the most recent connection per upstream
 *  (e.g. "经系统代理 127.0.0.1:7890 转发"); absent = direct. */
const lastRouteLabels = new Map<string, string>();

export function getRecentRouteLabel(
  raw: string, opts?: ProxyBridgeOptions
): string | null {
  return lastRouteLabels.get(proxyBridgeKey(raw, opts)) ?? null;
}

function normalizePreProxy(
  value: PreProxyEndpoint | string | null | undefined
): UpstreamProxy | null {
  if (!value) return null;
  if (typeof value === 'string') return parseUpstreamProxy(value);
  const scheme = value.scheme === 'socks5h' ? 'socks5h' : value.scheme;
  if (scheme !== 'http' && scheme !== 'https'
      && scheme !== 'socks5' && scheme !== 'socks5h') return null;
  const host = (value.host ?? '').trim().replace(/^\[|\]$/g, '');
  if (!host || !Number.isInteger(value.port)
      || value.port < 1 || value.port > 65535) return null;
  return {
    scheme, host, port: value.port,
    username: value.username, password: value.password,
    raw: `${scheme}://${host}:${value.port}`,
  };
}

/**
 * Decide whether a resolved system endpoint should actually be
 * chained in front of this upstream: only for public SOCKS5
 * upstreams, and never when the endpoint is the upstream itself
 * (the OS proxy pointing at the same node would loop forever).
 */
export function decidePreProxy(
  p: UpstreamProxy,
  resolved: PreProxyEndpoint | string | null | undefined
): UpstreamProxy | null {
  if (p.scheme !== 'socks5' && p.scheme !== 'socks5h') return null;
  if (isLoopbackOrPrivateHost(p.host)) return null;
  const pre = normalizePreProxy(resolved);
  if (!pre) return null;
  if (pre.host.toLowerCase() === p.host.toLowerCase()
      && pre.port === p.port) return null;
  return pre;
}

function expandRand(raw: string): string {
  if (!/\{(rand|RAND)\}/.test(raw)
      && !/%7b(rand|RAND)%7d/i.test(raw)) return raw;
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return raw
    .replace(/%7B/gi, '{').replace(/%7D/gi, '}')
    .replace(/\{rand\}/g, rand).replace(/\{RAND\}/g, rand);
}

function basicAuth(p: UpstreamProxy): string | null {
  if (!p.username && p.password === undefined) return null;
  const token = Buffer.from(
    `${p.username ?? ''}:${p.password ?? ''}`, 'utf8'
  ).toString('base64');
  return `Basic ${token}`;
}

function splitHostPort(
  authority: string, defaultPort: number
): { host: string; port: number } | null {
  const t = authority.trim();
  if (t.startsWith('[')) {
    const end = t.indexOf(']');
    if (end < 0) return null;
    const host = t.slice(1, end);
    const rest = t.slice(end + 1);
    if (!rest) return { host, port: defaultPort };
    if (!rest.startsWith(':')) return null;
    const port = Number(rest.slice(1));
    return Number.isInteger(port) && port > 0 && port <= 65535
      ? { host, port } : null;
  }
  const idx = t.lastIndexOf(':');
  if (idx > 0) {
    const port = Number(t.slice(idx + 1));
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { host: t.slice(0, idx), port };
    }
    return null;
  }
  return t ? { host: t, port: defaultPort } : null;
}

/**
 * Buffered socket reader for handshake phases. Leftover bytes past
 * a handshake message stay in the buffer (drain() hands them to the
 * tunnel) — sock.unshift() loses them when no data listener is
 * attached between handshake steps.
 */
class SocketReader {
  private buf = Buffer.alloc(0);
  private waiters: Array<() => void> = [];
  private failed: Error | null = null;

  private sock: net.Socket;

  constructor(sock: net.Socket) {
    this.sock = sock;
    sock.on('data', (chunk: Buffer) => {
      this.buf = Buffer.concat([this.buf, chunk]);
      this.wake();
    });
    sock.on('error', (e: Error) => { this.failed = e; this.wake(); });
    sock.on('end', () => {
      this.failed = this.failed ?? new Error('proxy closed connection');
      this.wake();
    });
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w();
  }

  private async waitFor(cond: () => boolean): Promise<void> {
    const deadline = Date.now() + CONNECT_TIMEOUT_MS;
    while (!cond()) {
      if (this.failed) throw this.failed;
      const remain = deadline - Date.now();
      if (remain <= 0) throw new Error('proxy handshake timeout');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remain);
        this.waiters.push(() => { clearTimeout(timer); resolve(); });
      });
    }
  }

  async readExact(n: number): Promise<Buffer> {
    await this.waitFor(() => this.buf.length >= n);
    const out = this.buf.subarray(0, n);
    this.buf = this.buf.subarray(n);
    return out;
  }

  async readHttpHead(): Promise<string> {
    await this.waitFor(() => {
      if (this.buf.indexOf('\r\n\r\n') >= 0) return true;
      if (this.buf.length > MAX_HEADER_BYTES) {
        throw new Error('proxy head too large');
      }
      return false;
    });
    const pos = this.buf.indexOf('\r\n\r\n');
    const head = this.buf.subarray(0, pos + 4).toString('latin1');
    this.buf = this.buf.subarray(pos + 4);
    return head;
  }

  /** Bytes already read past the handshake; forward to the peer. */
  drain(): Buffer {
    const out = this.buf;
    this.buf = Buffer.alloc(0);
    return out;
  }

  /** Stop consuming; the socket goes back to pipe() ownership. */
  detach(): void {
    this.sock.removeAllListeners('data');
    this.sock.pause();
  }
}

function connectTcp(host: string, port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('连接代理服务器超时'));
    }, CONNECT_TIMEOUT_MS);
    sock.once('connect', () => {
      clearTimeout(timer);
      sock.setNoDelay(true);
      resolve(sock);
    });
    sock.once('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`连接代理服务器失败: ${e.message}`));
    });
  });
}

/** TCP (+TLS for https proxies) to a proxy endpoint itself. */
async function connectToProxyEndpoint(
  p: UpstreamProxy
): Promise<net.Socket> {
  const sock = await connectTcp(p.host, p.port);
  if (p.scheme !== 'https') return sock;
  return new Promise((resolve, reject) => {
    const secure = tls.connect(
      { socket: sock, servername: net.isIP(p.host) ? undefined : p.host },
      () => resolve(secure)
    );
    const timer = setTimeout(() => {
      secure.destroy();
      reject(new Error('HTTPS 代理握手超时'));
    }, CONNECT_TIMEOUT_MS);
    secure.once('secureConnect', () => clearTimeout(timer));
    secure.once('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`HTTPS 代理握手失败: ${e.message}`));
    });
  });
}

function formatHostPort(host: string, port: number): string {
  return net.isIPv6(host) ? `[${host}]:${port}` : `${host}:${port}`;
}

/**
 * Handshake through an already-connected proxy endpoint (`via`)
 * to reach host:port: HTTP CONNECT (+Basic auth) for http/https
 * proxies, SOCKS5 handshake for socks5/socks5h. Used both for
 * the final upstream hop and for the system pre-proxy hop.
 */
async function handshakeTo(
  sock: net.Socket, reader: SocketReader,
  via: UpstreamProxy, host: string, port: number
): Promise<void> {
  if (via.scheme === 'http' || via.scheme === 'https') {
    const authority = formatHostPort(host, port);
    let req = `CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n`;
    const auth = basicAuth(via);
    if (auth) req += `Proxy-Authorization: ${auth}\r\n`;
    req += '\r\n';
    sock.write(req);
    const head = await reader.readHttpHead();
    const code = Number(head.split(' ')[1] ?? 0);
    if (code < 200 || code >= 300) {
      throw new Error(
        `上游 HTTP 代理拒绝 CONNECT: ${head.split('\r\n')[0]}`);
    }
    return;
  }
  await socks5Connect(sock, reader, via, host, port);
}

/**
 * Connect to the upstream proxy, chaining through the system
 * pre-proxy first when the resolver names one for a public
 * SOCKS5 upstream. Returns the socket plus its buffered reader
 * (handshake leftovers must stay with the tunnel). Fail-closed:
 * pre-proxy failures throw, they never fall back to direct.
 */
async function connectUpstream(
  p: UpstreamProxy, routeKey: string, opts?: ProxyBridgeOptions
): Promise<{ sock: net.Socket; reader: SocketReader }> {
  const key = routeKey.trim() || p.raw;
  const direct = async () => {
    lastRouteLabels.delete(key);
    const sock = await connectToProxyEndpoint(p);
    return { sock, reader: new SocketReader(sock) };
  };
  // Account-level front relay (叠号 v0.9.13): chain through the
  // relay first, whatever the landing scheme. Fail-closed: a
  // broken/unparseable relay throws, never dials landing direct
  // (upstream silently dropped unparseable relays; we do not).
  const relayRaw = (opts?.relayUrl ?? '').trim();
  if (relayRaw) {
    const relay = parseUpstreamProxy(expandRand(relayRaw));
    if (!relay) throw new Error('前置代理地址格式不支持，已阻止直连');
    if (relay.host.toLowerCase() === p.host.toLowerCase()
        && relay.port === p.port) {
      throw new Error('前置代理与落地代理相同，已阻止回环');
    }
    const label = formatHostPort(relay.host, relay.port);
    lastRouteLabels.delete(key);
    lastRouteLabels.set(key, `经前置代理 ${label} 转发`);
    let sock: net.Socket | null = null;
    try {
      sock = await connectToProxyEndpoint(relay);
      const reader = new SocketReader(sock);
      await handshakeTo(sock, reader, relay, p.host, p.port);
      // Landing https proxy still needs its TLS layer over the
      // relay tunnel before the landing handshake.
      if (p.scheme === 'https') {
        const secure = await new Promise<net.Socket>((resolve, reject) => {
          const s = tls.connect(
            { socket: sock!, servername: net.isIP(p.host) ? undefined : p.host },
            () => resolve(s));
          const t = setTimeout(() => { s.destroy(); reject(new Error('HTTPS 代理握手超时')); }, CONNECT_TIMEOUT_MS);
          s.once('secureConnect', () => clearTimeout(t));
          s.once('error', (e) => { clearTimeout(t); reject(e); });
        });
        return { sock: secure, reader: new SocketReader(secure) };
      }
      return { sock, reader };
    } catch (e) {
      sock?.destroy();
      throw new Error(`前置代理(${label})转发失败: ${stripProxyCredentials(
        e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
    }
  }
  if (opts?.skipSystemProxy) return direct();
  if ((p.scheme !== 'socks5' && p.scheme !== 'socks5h')
      || !preProxyResolver
      || isLoopbackOrPrivateHost(p.host)) {
    return direct();
  }
  let resolved: PreProxyEndpoint | string | null | undefined;
  try {
    resolved = await preProxyResolver(p);
  } catch (e) {
    throw new Error(`系统代理解析失败: ${stripProxyCredentials(
      e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
  }
  const pre = decidePreProxy(p, resolved);
  if (!pre) return direct();
  const preLabel = formatHostPort(pre.host, pre.port);
  lastRouteLabels.delete(key);
  lastRouteLabels.set(key, `经系统代理 ${preLabel} 转发`);
  while (lastRouteLabels.size > MAX_BRIDGE_ERROR_ENTRIES) {
    const oldest = lastRouteLabels.keys().next().value;
    if (oldest === undefined) break;
    lastRouteLabels.delete(oldest);
  }
  let sock: net.Socket | null = null;
  try {
    sock = await connectToProxyEndpoint(pre);
    const reader = new SocketReader(sock);
    await handshakeTo(sock, reader, pre, p.host, p.port);
    return { sock, reader };
  } catch (e) {
    sock?.destroy();
    throw new Error(`系统代理(${preLabel})转发失败: ${stripProxyCredentials(
      e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
  }
}

/** SOCKS5 handshake + CONNECT (domain target: remote DNS). */
async function socks5Connect(
  sock: net.Socket, reader: SocketReader,
  p: UpstreamProxy, host: string, port: number
): Promise<void> {
  const hasAuth = Boolean(p.username) || p.password !== undefined;
  sock.write(hasAuth
    ? Buffer.from([0x05, 0x02, 0x00, 0x02])
    : Buffer.from([0x05, 0x01, 0x00]));
  const method = await reader.readExact(2);
  if (method[0] !== 0x05) throw new Error('SOCKS5 协议版本不匹配');
  if (method[1] === 0x02) {
    if (!hasAuth) throw new Error('SOCKS5 代理需要认证，请提供用户名和密码');
    const user = Buffer.from(p.username ?? '', 'utf8');
    const pass = Buffer.from(p.password ?? '', 'utf8');
    if (user.length > 255 || pass.length > 255) {
      throw new Error('SOCKS5 用户名或密码过长');
    }
    sock.write(Buffer.concat([
      Buffer.from([0x01, user.length]), user,
      Buffer.from([pass.length]), pass,
    ]));
    const auth = await reader.readExact(2);
    if (auth[1] !== 0x00) throw new Error('SOCKS5 用户名或密码错误');
  } else if (method[1] === 0xff) {
    throw new Error('SOCKS5 服务端拒绝了所有认证方式');
  } else if (method[1] !== 0x00) {
    throw new Error(`不支持的 SOCKS5 认证方式: ${method[1]}`);
  }
  const clean = host.replace(/^\[|\]$/g, '');
  let addr: Buffer;
  if (net.isIPv4(clean)) {
    addr = Buffer.concat([
      Buffer.from([0x01]), Buffer.from(clean.split('.').map(Number)),
    ]);
  } else if (net.isIPv6(clean)) {
    // Expand via URL-free parsing: use net's own validation then
    // split groups (handles :: compression).
    const groups = expandIpv6(clean);
    if (!groups) throw new Error('目标 IPv6 地址无效');
    addr = Buffer.concat([Buffer.from([0x04]), groups]);
  } else {
    const h = Buffer.from(clean, 'utf8');
    if (h.length === 0 || h.length > 255) {
      throw new Error('目标域名长度无效');
    }
    addr = Buffer.concat([Buffer.from([0x03, h.length]), h]);
  }
  const portBuf = Buffer.alloc(2);
  portBuf.writeUInt16BE(port);
  sock.write(Buffer.concat([
    Buffer.from([0x05, 0x01, 0x00]), addr, portBuf,
  ]));
  const head = await reader.readExact(4);
  if (head[0] !== 0x05 || head[1] !== 0x00) {
    throw new Error(`SOCKS5 CONNECT 失败，状态码: ${head[1]}`);
  }
  if (head[3] === 0x01) await reader.readExact(6);
  else if (head[3] === 0x03) {
    const len = await reader.readExact(1);
    await reader.readExact(len[0] + 2);
  } else if (head[3] === 0x04) await reader.readExact(18);
  else throw new Error('SOCKS5 返回未知地址类型');
}

function expandIpv6(ip: string): Buffer | null {
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string): number[] | null => {
    if (!s) return [];
    const out: number[] = [];
    for (const g of s.split(':')) {
      if (g.includes('.')) { // embedded IPv4 tail
        if (!net.isIPv4(g)) return null;
        const o = g.split('.').map(Number);
        out.push((o[0] << 8) | o[1], (o[2] << 8) | o[3]);
      } else {
        const v = parseInt(g, 16);
        if (!/^[0-9a-f]{1,4}$/i.test(g) || v > 0xffff) return null;
        out.push(v);
      }
    }
    return out;
  };
  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  if (!left || !right) return null;
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill(0), ...right];
  const buf = Buffer.alloc(16);
  groups.forEach((g, i) => buf.writeUInt16BE(g, i * 2));
  return buf;
}

/**
 * Open a tunnel to host:port through the upstream. Returns the
 * socket plus any bytes already read past the proxy response head
 * (must be forwarded to the client first).
 */
async function tunnel(
  p: UpstreamProxy, host: string, port: number, routeKey: string,
  opts?: ProxyBridgeOptions
): Promise<{ sock: net.Socket; extra: Buffer }> {
  const { sock, reader } = await connectUpstream(p, routeKey, opts);
  try {
    await handshakeTo(sock, reader, p, host, port);
    const extra = reader.drain();
    reader.detach();
    return { sock, extra };
  } catch (e) {
    sock.destroy();
    throw e;
  }
}

async function handleClient(
  client: net.Socket, upstreamRaw: string, opts?: ProxyBridgeOptions
): Promise<void> {
  client.setNoDelay(true);
  const clientReader = new SocketReader(client);
  let head: string;
  try {
    head = await clientReader.readHttpHead();
  } catch (e) {
    // Client-side failure (Chromium went away mid-request) is
    // not an upstream fault: tag it as noise so it never
    // overwrites the recorded bridge error.
    const noise = new Error(
      e instanceof Error ? e.message : 'client closed') as
      NodeJS.ErrnoException;
    noise.code = 'ERR_CANCELED';
    throw noise;
  }
  const rest = clientReader.drain();
  clientReader.detach();
  const lines = head.split('\r\n');
  const [method = '', target = '', version = 'HTTP/1.1'] =
    (lines[0] ?? '').split(' ');
  // Per-connection {rand} expansion (rotating session proxies).
  const p = parseUpstreamProxy(expandRand(upstreamRaw));
  if (!p) throw new Error('代理地址格式不支持');

  if (method.toUpperCase() === 'CONNECT') {
    const hp = splitHostPort(target, 443);
    if (!hp) throw new Error('CONNECT 目标无效');
    const { sock, extra } = await tunnel(p, hp.host, hp.port, proxyBridgeKey(upstreamRaw, opts), opts);
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (rest.length) sock.write(rest);
    if (extra.length) client.write(extra);
    pipeBoth(client, sock);
    return;
  }

  // Absolute-form plain HTTP request.
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new Error('不支持的明文代理请求目标');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port ? Number(url.port) : 80;
  const { sock, reader } = await connectUpstream(p, proxyBridgeKey(upstreamRaw, opts), opts);
  try {
    const headerLines = lines.slice(1).filter((l) => l.length > 0);
    if (p.scheme === 'http' || p.scheme === 'https') {
      let rebuilt = `${method} ${target} ${version}\r\n`;
      for (const line of headerLines) {
        if (/^proxy-authorization:/i.test(line)) continue;
        rebuilt += `${line}\r\n`;
      }
      const auth = basicAuth(p);
      if (auth) rebuilt += `Proxy-Authorization: ${auth}\r\n`;
      rebuilt += '\r\n';
      sock.write(rebuilt);
    } else {
      await handshakeTo(sock, reader, p, host, port);
      let rebuilt = `${method} ${url.pathname}${url.search} ${version}\r\n`;
      for (const line of headerLines) {
        if (/^proxy-connection:/i.test(line)) continue;
        rebuilt += `${line}\r\n`;
      }
      rebuilt += '\r\n';
      sock.write(rebuilt);
    }
  } catch (e) {
    sock.destroy();
    throw e;
  }
  const extra = reader.drain();
  reader.detach();
  if (rest.length) sock.write(rest);
  if (extra.length) client.write(extra);
  pipeBoth(client, sock);
}

function pipeBoth(a: net.Socket, b: net.Socket): void {
  a.resume();
  b.resume();
  a.pipe(b);
  b.pipe(a);
  const kill = () => { a.destroy(); b.destroy(); };
  a.on('error', kill);
  b.on('error', kill);
  a.on('close', () => b.destroy());
  b.on('close', () => a.destroy());
}

interface BridgeEntry {
  server: net.Server;
  localUrl: string;
  lastUsedMs: number;
  /** 叠号 v0.8.0 proxy_bridge `alive`: false once the listener
   *  died (fatal accept error / close / LRU eviction). A cached
   *  dead bridge must never be handed out again — the session
   *  proxyRules would point at a dead port and every quota
   *  request would fail until app restart. */
  alive: boolean;
  /** Consecutive transient accept errors (叠号 retries ≤32). */
  acceptErrs: number;
}

const bridges = new Map<string, BridgeEntry>();
const bridgeStarts = new Map<string, Promise<string>>();

/** 叠号 v0.8.0 is_transient_accept_error, Node error codes:
 *  WouldBlock/Interrupted/ConnectionAborted/ConnectionReset/
 *  TimedOut + EMFILE(24)/ENFILE(23)/ENOBUFS(55,105)/ENOMEM(12).
 *  These must not kill the listener (or, unhandled, the whole
 *  main process — Node throws on an unlistened server 'error'). */
const TRANSIENT_ACCEPT_CODES = new Set([
  'EAGAIN', 'EWOULDBLOCK', 'EINTR', 'ECONNABORTED', 'ECONNRESET',
  'ETIMEDOUT', 'EMFILE', 'ENFILE', 'ENOBUFS', 'ENOMEM',
]);
const MAX_TRANSIENT_ACCEPT_ERRS = 32; // 叠号 consecutive_errs < 32

export function isTransientAcceptError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return typeof code === 'string' && TRANSIENT_ACCEPT_CODES.has(code);
}

/** True when a live local bridge already serves this upstream.
 *  viewManager uses it to bypass its applied-proxy cache: the
 *  cache key (proxy string) cannot see a dead/evicted listener. */
export function isLocalProxyBridgeAlive(
  upstreamRaw: string, opts?: ProxyBridgeOptions
): boolean {
  const entry = bridges.get(proxyBridgeKey(upstreamRaw, opts));
  return Boolean(entry?.alive && entry.server.listening);
}

/**
 * Local bridge URL (http://127.0.0.1:<port>) for an upstream that
 * needs one, starting/reusing the listener. Throws when the proxy
 * string is unsupported or the listener cannot start — callers
 * must fail closed, never direct.
 */
export async function resolveLocalHttpProxy(
  upstreamRaw: string, opts?: ProxyBridgeOptions
): Promise<string> {
  const parsed = parseUpstreamProxy(upstreamRaw);
  if (!parsed) throw new Error('代理地址格式不支持');
  if ((opts?.relayUrl ?? '').trim()
      && !parseUpstreamProxy((opts!.relayUrl as string).trim())) {
    throw new Error('前置代理地址格式不支持，已阻止直连');
  }
  const key = proxyBridgeKey(upstreamRaw, opts);
  const existing = bridges.get(key);
  if (existing?.alive && existing.server.listening) {
    existing.lastUsedMs = Date.now();
    return existing.localUrl;
  }
  if (existing) bridges.delete(key); // dead listener: recreate
  // Concurrent resolves (refresh-all-quota over accounts sharing
  // one proxy) share a single start instead of leaking a second
  // listener that overwrites the cache entry.
  const starting = bridgeStarts.get(key);
  if (starting) return starting;
  const start = startBridge(key, upstreamRaw.trim(), opts).finally(() => {
    if (bridgeStarts.get(key) === start) bridgeStarts.delete(key);
  });
  bridgeStarts.set(key, start);
  return start;
}

async function startBridge(
  key: string, upstreamRaw: string, opts?: ProxyBridgeOptions
): Promise<string> {
  const entry: BridgeEntry = {
    server: null as unknown as net.Server,
    localUrl: '',
    lastUsedMs: Date.now(),
    alive: true,
    acceptErrs: 0,
  };
  const server = net.createServer((client) => {
    entry.acceptErrs = 0;
    handleClient(client, upstreamRaw, opts).catch((err: unknown) => {
      // Keep the real upstream cause for the proxy test /
      // diagnostics instead of swallowing it; Chromium only
      // sees the destroyed socket.
      recordBridgeError(upstreamRaw, err);
      client.destroy();
    });
  });
  entry.server = server;
  const markDead = () => {
    entry.alive = false;
    if (bridges.get(key) === entry) bridges.delete(key);
  };
  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => { markDead(); reject(err); };
    server.once('error', onError);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', onError);
      resolve();
    });
  });
  // Post-listen errors (accept failures): transient ones keep the
  // listener serving (Node keeps accepting; 叠号 retries ≤32 in a
  // row), anything else marks the bridge dead so the next resolve
  // recreates it instead of handing out a dead port forever.
  server.on('error', (err) => {
    if (isTransientAcceptError(err)
        && entry.acceptErrs < MAX_TRANSIENT_ACCEPT_ERRS) {
      entry.acceptErrs += 1;
      return;
    }
    markDead();
    server.close();
  });
  server.on('close', markDead);
  server.unref?.();
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    markDead();
    server.close();
    throw new Error('启动本地代理转发失败');
  }
  entry.localUrl = `http://127.0.0.1:${addr.port}`;
  entry.lastUsedMs = Date.now();
  while (bridges.size >= MAX_BRIDGE_ENTRIES) {
    let oldestKey: string | null = null;
    let oldest = Infinity;
    for (const [k, v] of bridges) {
      if (v.lastUsedMs < oldest) { oldest = v.lastUsedMs; oldestKey = k; }
    }
    if (!oldestKey) break;
    const evicted = bridges.get(oldestKey);
    if (evicted) evicted.alive = false;
    evicted?.server.close();
    bridges.delete(oldestKey);
  }
  bridges.set(key, entry);
  return entry.localUrl;
}

/** Test/shutdown helper: close every bridge listener. */
export function closeAllProxyBridges(): void {
  for (const entry of bridges.values()) {
    entry.alive = false;
    entry.server.close();
  }
  bridges.clear();
}
