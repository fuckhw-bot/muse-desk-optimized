import { session } from 'electron';
import type { ProxyTestResult } from '../src/types';

export async function testProxy(proxyUrl: string): Promise<ProxyTestResult> {
  const partition = 'proxy-test'; // fixed partition, reused instead of leaking a new one per test
  const ses = session.fromPartition(partition);

  try {
    const trimmed = proxyUrl.trim();
    if (trimmed) {
      await ses.setProxy({ proxyRules: trimmed });
    } else {
      await ses.setProxy({ mode: 'system' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const start = Date.now();

    try {
      const res = await ses.fetch('https://ipwho.is/', {
        signal: controller.signal,
        headers: { 'User-Agent': 'MuseDesk-ProxyCheck/1.1' },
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
      const res2 = await ses.fetch('https://api.ipify.org?format=json', {
        signal: controller.signal,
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
