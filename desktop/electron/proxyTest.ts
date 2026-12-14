import { session } from 'electron';
import type { ProxyTestResult } from '../src/types';
import { normalizeProxyRules } from '../src/lib/proxyRules';
import { resolveLocalHttpProxy } from './proxyBridge';

let proxyTestQueue: Promise<unknown> = Promise.resolve();

export function testProxy(proxyUrl: string): Promise<ProxyTestResult> {
  // One shared test partition: concurrent tests would race setProxy
  // and report each other's exit IP. Serialize them.
  const run = proxyTestQueue.then(() => testProxyInner(proxyUrl));
  proxyTestQueue = run.catch(() => undefined);
  return run;
}

async function testProxyInner(proxyUrl: string): Promise<ProxyTestResult> {
  const partition = 'proxy-test'; // fixed partition, reused instead of leaking a new one per test
  const ses = session.fromPartition(partition);

  try {
    const trimmed = proxyUrl.trim();
    if (trimmed) {
      // Same normalisation + local bridge as account sessions
      // (auth/socks5/https proxies); unsupported = explicit error,
      // never a silent direct test reporting the local IP as exit.
      const normalized = normalizeProxyRules(trimmed);
      if (!normalized) {
        return { ok: false, error: '代理地址格式不支持' };
      }
      let rules = normalized.rules;
      if (normalized.needsBridge) {
        const bridge = (await resolveLocalHttpProxy(trimmed))
          .replace(/^https?:\/\//, '');
        rules = `http=${bridge};https=${bridge}`;
      }
      await ses.setProxy({ proxyRules: rules });
    } else {
      await ses.setProxy({ mode: 'system' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const start = Date.now();

    try {
      const res = await ses.fetch('https://ipwho.is/', {
        signal: controller.signal,
        headers: { 'User-Agent': 'AIPro-ProxyCheck/1.1' },
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        success?: boolean;
        ip?: string;
        country_code?: string;
        country?: string;
        city?: string;
      };
      if (data.success === false || !data.ip) {
        return { ok: false, error: '代理出口检测失败' };
      }
      const regionParts = [data.country_code || data.country, data.city].filter(Boolean);
      return {
        ok: true,
        latencyMs,
        ip: data.ip,
        region: regionParts.join(' · ') || undefined,
      };
    } catch {
      // Fallback to ipify if ipwho.is is unreachable
      const fallbackStart = Date.now();
      // Fresh signal: the first attempt may have aborted on timeout.
      const res2 = await ses.fetch('https://api.ipify.org?format=json', {
        signal: AbortSignal.timeout(7000),
      });
      const latencyMs = Date.now() - fallbackStart;
      if (!res2.ok) {
        return { ok: false, error: `HTTP ${res2.status}` };
      }
      const data2 = (await res2.json()) as { ip?: string };
      return {
        ok: true,
        latencyMs,
        ip: data2.ip,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '代理连接失败',
    };
  } finally {
    try {
      await ses.clearStorageData();
    } catch {
      // Ignore temp session cleanup errors
    }
  }
}
