import { session } from 'electron';
import type { ProxyTestResult } from '../src/types';
import { normalizeProxyRules } from '../src/lib/proxyRules';
import {
  describeProxyError,
  isValidIp,
  pickExitIp,
  type ExitIpInfo,
} from '../src/lib/proxyProbe.ts';
import {
  getRecentRouteLabel,
  resolveLocalHttpProxy,
  takeRecentBridgeError,
} from './proxyBridge';

let proxyTestQueue: Promise<unknown> = Promise.resolve();

export function testProxy(
  proxyUrl: string, relayUrl?: string, skipSystemProxy?: boolean
): Promise<ProxyTestResult> {
  // One shared test partition: concurrent tests would race setProxy
  // and report each other's exit IP. Serialize them.
  const run = proxyTestQueue.then(
    () => testProxyInner(proxyUrl, relayUrl, skipSystemProxy));
  proxyTestQueue = run.catch(() => undefined);
  return run;
}

/** One budget for the whole probe, all sources included. */
const PROBE_BUDGET_MS = 12_000;

type ProbeError = Error & { httpStatus?: number };

function httpStatusError(status: number): ProbeError {
  const err = new Error(`HTTP ${status}`) as ProbeError;
  err.httpStatus = status;
  return err;
}

async function fetchIpwho(
  ses: Electron.Session, signal: AbortSignal
): Promise<ExitIpInfo> {
  const res = await ses.fetch('https://ipwho.is/', {
    signal,
    headers: { 'User-Agent': 'AIPro-ProxyCheck/1.1' },
  });
  if (!res.ok) throw httpStatusError(res.status);
  const data = (await res.json()) as {
    success?: boolean;
    ip?: string;
    country_code?: string;
    country?: string;
    city?: string;
  };
  if (data.success === false || !isValidIp(data.ip)) {
    throw new Error('代理出口检测失败');
  }
  const region = [data.country_code || data.country, data.city]
    .filter(Boolean).join(' · ');
  return { ip: data.ip, ...(region ? { region } : {}) };
}

async function fetchIpify(
  ses: Electron.Session, signal: AbortSignal
): Promise<ExitIpInfo> {
  const res = await ses.fetch('https://api.ipify.org?format=json', {
    signal,
    headers: { 'User-Agent': 'AIPro-ProxyCheck/1.1' },
  });
  if (!res.ok) throw httpStatusError(res.status);
  const data = (await res.json()) as { ip?: string };
  if (!isValidIp(data.ip)) throw new Error('代理出口检测失败');
  return { ip: data.ip };
}

async function fetchCloudflareTrace(
  ses: Electron.Session, signal: AbortSignal
): Promise<ExitIpInfo> {
  const res = await ses.fetch('https://1.1.1.1/cdn-cgi/trace', {
    signal,
    headers: { 'User-Agent': 'AIPro-ProxyCheck/1.1' },
  });
  if (!res.ok) throw httpStatusError(res.status);
  const fields = new Map<string, string>();
  for (const line of (await res.text()).split('\n')) {
    const eq = line.indexOf('=');
    if (eq > 0) fields.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  const ip = fields.get('ip');
  if (!isValidIp(ip)) throw new Error('代理出口检测失败');
  const loc = fields.get('loc');
  // loc=XX means Cloudflare could not place the exit; treat the
  // result as a bare IP so a richer source can still win.
  return { ip, ...(loc && loc !== 'XX' ? { region: loc } : {}) };
}

async function testProxyInner(
  proxyUrl: string, relayUrl?: string, skipSystemProxy?: boolean
): Promise<ProxyTestResult> {
  const partition = 'proxy-test'; // fixed partition, reused instead of leaking a new one per test
  const ses = session.fromPartition(partition);
  const trimmed = proxyUrl.trim();
  const start = Date.now();

  try {
    if (trimmed) {
      // Same normalisation + local bridge as account sessions
      // (auth/socks5/https proxies); unsupported = explicit error,
      // never a silent direct test reporting the local IP as exit.
      const normalized = normalizeProxyRules(trimmed);
      if (!normalized) {
        return { ok: false, error: '代理地址格式不支持' };
      }
      const bridgeOpts = {
        relayUrl: (relayUrl ?? '').trim() || undefined,
        skipSystemProxy: Boolean(skipSystemProxy)
          && !(relayUrl ?? '').trim(),
      };
      let rules = normalized.rules;
      if (normalized.needsBridge || bridgeOpts.relayUrl
          || bridgeOpts.skipSystemProxy) {
        const bridge = (await resolveLocalHttpProxy(trimmed, bridgeOpts))
          .replace(/^https?:\/\//, '');
        rules = `http=${bridge};https=${bridge}`;
      }
      await ses.setProxy({ proxyRules: rules });
    } else {
      await ses.setProxy({ mode: 'system' });
    }

    // Race three independent exit-IP sources under one budget:
    // a single dead/slow endpoint no longer fails (or stalls)
    // the whole test, and a region-bearing answer wins over a
    // bare IP that landed a moment earlier.
    const signal = AbortSignal.timeout(PROBE_BUDGET_MS);
    const info = await pickExitIp([
      () => fetchIpwho(ses, signal),
      () => fetchIpify(ses, signal),
      () => fetchCloudflareTrace(ses, signal),
    ]);
    const routeLabel = trimmed ? getRecentRouteLabel(trimmed, {
      relayUrl: (relayUrl ?? '').trim() || undefined,
      skipSystemProxy: Boolean(skipSystemProxy) && !(relayUrl ?? '').trim(),
    }) : null;
    const region = [info.region, routeLabel].filter(Boolean).join(' · ');
    return {
      ok: true,
      latencyMs: Date.now() - start,
      ip: info.ip,
      ...(region ? { region } : {}),
    };
  } catch (err) {
    // The bridge saw the real upstream failure (407, SOCKS5
    // auth, pre-proxy…); Chromium's fetch error is generic.
    const bridgeError = trimmed ? takeRecentBridgeError(trimmed) : null;
    const routeLabel = trimmed ? getRecentRouteLabel(trimmed, {
      relayUrl: (relayUrl ?? '').trim() || undefined,
      skipSystemProxy: Boolean(skipSystemProxy) && !(relayUrl ?? '').trim(),
    }) : null;
    let error = describeProxyError(err, {
      usedProxy: Boolean(trimmed),
      elapsedMs: Date.now() - start,
      bridgeError,
      httpStatus: (err as ProbeError | null)?.httpStatus,
    });
    if (routeLabel && !error.includes('系统代理')) {
      error = `${error}（${routeLabel}）`;
    }
    return { ok: false, error };
  } finally {
    try {
      await ses.clearStorageData();
    } catch {
      // Ignore temp session cleanup errors
    }
  }
}
