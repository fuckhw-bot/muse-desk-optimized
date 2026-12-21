/**
 * Pure helpers for proxy probing: human-readable error
 * classification, exit-IP validation / racing, and private-host
 * detection. No Electron / DOM / Node imports so the renderer,
 * the main process and `node --experimental-strip-types` tests
 * can all load this file directly.
 *
 * Original implementation written for AI Pro's proxy test and
 * local bridge; behaviour (classify Chromium/Node proxy errors
 * into actionable Chinese, race several exit-IP sources, bypass
 * a system pre-proxy for LAN targets) follows the product spec.
 */

export interface ExitIpInfo {
  ip: string;
  /** Country / city label when the source provides one. */
  region?: string;
}

export interface DescribeProxyErrorOptions {
  /** True when the failed request was meant to go via a proxy. */
  usedProxy?: boolean;
  /** Wall-clock time until the failure, when known. */
  elapsedMs?: number;
  /**
   * Error captured inside the local proxy bridge (the real
   * upstream failure). Chromium only reports a generic tunnel
   * error to the fetch caller, so when present this wins over
   * the outer error text.
   */
  bridgeError?: string | null;
  /** HTTP status from the probe endpoint / proxy, when known. */
  httpStatus?: number;
}

/**
 * Remove anything that could carry credentials from a message:
 * userinfo inside URLs and HTTP Basic tokens. Error strings are
 * shown in the UI and may end up in diagnostics, so they must
 * never echo a proxy password back.
 */
export function stripProxyCredentials(text: string): string {
  return (text ?? '')
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/gi, '$1***@')
    .replace(/\bBasic\s+[A-Za-z0-9+/=_-]+/g, 'Basic ***');
}

function errorText(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    const name = err.name && err.name !== 'Error' ? err.name : '';
    return [name, typeof code === 'string' ? code : '', err.message]
      .filter(Boolean).join(' ');
  }
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const o = err as { code?: unknown; message?: unknown; name?: unknown };
    return [o.name, o.code, o.message]
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .join(' ');
  }
  return err == null ? '' : String(err);
}

/**
 * Map a Chromium / Node proxy failure to an actionable Chinese
 * explanation. Order matters: specific causes (auth, tunnel,
 * refusal) are checked before generic ones (reset, fallback).
 */
export function describeProxyError(
  err: unknown,
  opts: DescribeProxyErrorOptions = {}
): string {
  const bridge = opts.bridgeError?.trim()
    ? stripProxyCredentials(opts.bridgeError.trim()) : '';
  const outer = stripProxyCredentials(errorText(err).trim());
  // The bridge error is the ground truth from the upstream
  // handshake; the outer Chromium text is usually generic.
  const text = bridge || outer;
  const hay = `${text} ${bridge ? outer : ''}`;
  const status = opts.httpStatus
    ?? Number(text.match(/\bHTTP\/[\d.]+\s+(\d{3})\b/i)?.[1] ?? NaN);
  const hasStatus = Number.isFinite(status) && status > 0;

  // --- authentication -------------------------------------------------
  if (status === 407
      || /ERR_PROXY_AUTH_REQUESTED|proxy[- ]auth/i.test(hay)
      || /SOCKS5.*(用户名或密码错误|需要认证|拒绝了所有认证方式)/.test(hay)
      || /认证失败|authentication (failed|required)/i.test(hay)) {
    return '代理认证失败（407），请检查代理用户名和密码是否正确';
  }

  // --- certificate ----------------------------------------------------
  if (/ERR_CERT|CERT_[A-Z_]+|SELF_SIGNED|UNABLE_TO_VERIFY|DEPTH_ZERO|证书/.test(hay)
      || /certificate/i.test(hay)) {
    return '证书校验失败：代理或目标站点的 TLS 证书不受信任，请检查代理地址与系统时间';
  }

  // --- DNS ------------------------------------------------------------
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|getaddrinfo|域名解析/.test(hay)) {
    return opts.usedProxy
      ? '域名解析失败（DNS）：无法解析代理或目标域名，请检查代理地址与 DNS 设置'
      : '域名解析失败（DNS），请检查网络与 DNS 设置';
  }

  // --- tunnel / upstream connect failure ------------------------------
  if (/ERR_TUNNEL_CONNECTION_FAILED/.test(hay) || status === 502) {
    return '上游代理建连失败：隧道未能建立，节点可能不可用或不支持该目标，请更换节点后重试';
  }

  // --- refused --------------------------------------------------------
  if (/ECONNREFUSED|ERR_PROXY_CONNECTION_FAILED|ERR_CONNECTION_REFUSED/.test(hay)
      || /连接被拒绝|connection refused/i.test(hay)) {
    return opts.usedProxy
      ? '代理拒绝连接，请检查代理 IP 与端口是否正确、代理服务是否在运行'
      : '连接被拒绝，请检查目标地址与端口';
  }

  // --- unreachable ----------------------------------------------------
  if (/ENETUNREACH|EHOSTUNREACH|ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|ERR_ADDRESS_UNREACHABLE/.test(hay)) {
    return '网络不可达：当前网络无法到达代理服务器，请检查本机网络连接';
  }

  // --- timeout: connect phase vs response phase -----------------------
  if (/ETIMEDOUT|ERR_TIMED_OUT|ERR_CONNECTION_TIMED_OUT|超时|timed?\s*out|TimeoutError|AbortError|aborted/i.test(hay)) {
    // A timeout recorded inside the bridge happened while dialling
    // or handshaking with the upstream; a fetch-level timeout with
    // no bridge error means the tunnel was up but the response
    // never arrived.
    const connectPhase = Boolean(bridge)
      || /连接代理|握手|handshake|connect(ing)?\s+(to\s+)?.*timed?\s*out/i.test(hay);
    return connectPhase
      ? '连接代理超时（建连阶段）：代理服务器无响应，请检查节点是否可用或更换节点'
      : '代理响应超时：隧道已建立但目标站点长时间无响应，请稍后重试或更换节点';
  }

  // --- reset / closed ---------------------------------------------------
  if (/ECONNRESET|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|socket hang up|连接被重置|连接已断开|proxy closed connection/i.test(hay)) {
    if (opts.elapsedMs !== undefined && opts.elapsedMs <= 50) {
      return '节点立即断开连接：代理刚接通就被关闭，常见于节点失效、被限流或协议不匹配，请更换节点';
    }
    return '连接被重置：代理或目标站点中途断开了连接，请重试或更换节点';
  }

  // --- unsupported proxy config ---------------------------------------
  if (/ERR_NO_SUPPORTED_PROXIES|ERR_PROXY_/.test(hay)) {
    return '代理配置不受支持，请检查代理协议与地址格式';
  }

  // --- plain HTTP status from the probe endpoint ----------------------
  if (hasStatus) {
    return `出口检测服务返回 HTTP ${status}，代理可能被目标站点拦截，请更换节点后重试`;
  }

  // --- fallback ---------------------------------------------------------
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned.slice(0, 120);
  return opts.usedProxy ? '代理连接失败' : '网络连接失败';
}

/** Strict IPv4 / IPv6 literal validation (no DNS, no zone ids). */
export function isValidIp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const ip = value.trim();
  if (!ip || ip !== value) return false;
  if (ip.includes(':')) return isValidIpv6(ip);
  return isValidIpv4(ip);
}

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    return Number(part) <= 255;
  });
}

function isValidIpv6(ip: string): boolean {
  if (ip.includes('%')) return false; // zone id
  const halves = ip.split('::');
  if (halves.length > 2) return false;
  const parseSide = (side: string): number | null => {
    if (side === '') return 0;
    const groups = side.split(':');
    let count = 0;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (g.includes('.')) {
        // Embedded IPv4 tail counts as two groups, must be last.
        if (i !== groups.length - 1 || !isValidIpv4(g)) return null;
        count += 2;
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
        count += 1;
      }
    }
    return count;
  };
  const left = parseSide(halves[0]);
  if (left === null) return false;
  if (halves.length === 1) return left === 8;
  const right = parseSide(halves[1]);
  if (right === null) return false;
  // '::' must compress at least one group of zeros.
  return left + right < 8;
}

/**
 * True for loopback / private / link-local hosts and local-only
 * names — targets a system pre-proxy should never be asked to
 * reach (they are on this machine or the LAN by definition).
 */
export function isLoopbackOrPrivateHost(host: string): boolean {
  let h = (host ?? '').trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (h.endsWith('.')) h = h.slice(0, -1);
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost')
      || h.endsWith('.local')) return true;

  if (isValidIpv4(h)) {
    const [a, b] = h.split('.').map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  if (h.includes(':') && isValidIpv6(h)) {
    if (h === '::1' || h === '::') return true;
    // IPv4-mapped ::ffff:a.b.c.d — judge by the embedded address.
    const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isLoopbackOrPrivateHost(mapped[1]);
    const first = h.split(':')[0];
    if (first === '') return false; // ::x other than ::1 handled above
    const head = parseInt(first, 16);
    if ((head & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((head & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    return false;
  }

  return false;
}

/**
 * Race several exit-IP sources. A result carrying a region wins
 * immediately; a bare IP is held for `graceMs` in case a richer
 * result is about to land (and returned at once once every
 * source has settled). When all sources fail — including
 * returning an invalid IP — the last error is thrown.
 */
export function pickExitIp(
  fetchers: ReadonlyArray<() => Promise<ExitIpInfo>>,
  graceMs = 800
): Promise<ExitIpInfo> {
  if (fetchers.length === 0) {
    return Promise.reject(new Error('没有可用的出口 IP 检测源'));
  }
  return new Promise<ExitIpInfo>((resolve, reject) => {
    let done = false;
    let settled = 0;
    let firstBare: ExitIpInfo | null = null;
    let lastError: unknown = null;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (info: ExitIpInfo) => {
      if (done) return;
      done = true;
      if (graceTimer) clearTimeout(graceTimer);
      resolve(info);
    };

    const onSettled = () => {
      settled += 1;
      if (done || settled < fetchers.length) return;
      if (firstBare) finish(firstBare);
      else {
        done = true;
        reject(lastError instanceof Error
          ? lastError : new Error('出口 IP 检测失败'));
      }
    };

    for (const fetcher of fetchers) {
      let attempt: Promise<ExitIpInfo>;
      try {
        attempt = Promise.resolve(fetcher());
      } catch (e) {
        attempt = Promise.reject(e);
      }
      attempt.then(
        (info) => {
          if (!done) {
            if (!info || !isValidIp(info.ip)) {
              lastError = new Error('出口 IP 检测返回了无效地址');
            } else if (info.region?.trim()) {
              finish({ ip: info.ip, region: info.region.trim() });
            } else if (!firstBare) {
              firstBare = { ip: info.ip };
              if (graceMs > 0) {
                graceTimer = setTimeout(() => {
                  if (firstBare) finish(firstBare);
                }, graceMs);
              } else {
                finish(firstBare);
              }
            }
          }
          onSettled();
        },
        (e: unknown) => {
          if (!done) lastError = e;
          onSettled();
        }
      );
    }
  });
}
