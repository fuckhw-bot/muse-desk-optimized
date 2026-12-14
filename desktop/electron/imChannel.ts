/**
 * External IM channel configuration (WeChat iLink + QQ bot).
 *
 * This slice stores channel entries locally and reports their state
 * honestly: the iLink long-poll / QQ gateway protocols are NOT wired
 * up yet, so every entry is `connected: false` with an explicit
 * reason — never a fake "online". No network calls are made here.
 *
 * Secrets (WeChat bot token, QQ client secret) are encrypted with the
 * injected codec (Electron safeStorage in main) and never returned to
 * the renderer — only `has…` booleans. The store is its own local-only
 * file under userData, outside the synced/exported app config.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ImChannelConfig, ImChannelDraft, ImChannelKind } from '../src/types';
import type { SecretCodec } from './browserBridge';

const MAX_CHANNELS = 20;

interface StoredChannel {
  id: string;
  kind: ImChannelKind;
  name: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  wechatBaseUrl: string;
  wechatBotTokenEnc: string;
  wechatBotId: string;
  wechatUserId: string;
  qqAppId: string;
  qqClientSecretEnc: string;
  qqSandbox: boolean;
}

const KIND_LABEL: Record<ImChannelKind, string> = {
  'wechat-ilink': '微信 iLink',
  'qq-bot': 'QQ 机器人',
};

/**
 * iLink base URL must be a public HTTPS endpoint: no credentials, no
 * loopback/private/link-local hosts (SSRF guard for when the protocol
 * lands). Empty means "not filled in yet" and is allowed at save time.
 */
export function validateWechatBaseUrl(
  raw: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return { ok: true, url: '' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '微信 iLink 服务地址格式无效' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: '微信 iLink 服务地址必须为 HTTPS' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: '微信 iLink 服务地址不能包含账号密码' };
  }
  const host = parsed.hostname.toLowerCase();
  const privateHost =
    host === 'localhost' ||
    host.endsWith('.local') ||
    host === '::1' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    host === '0.0.0.0';
  if (privateHost) {
    return { ok: false, error: '微信 iLink 服务地址不能指向本机或内网' };
  }
  return { ok: true, url: trimmed };
}

function missingFields(ch: StoredChannel): string[] {
  const missing: string[] = [];
  if (ch.kind === 'wechat-ilink') {
    if (!ch.wechatBaseUrl) missing.push('iLink 服务地址');
    if (!ch.wechatBotTokenEnc) missing.push('Bot Token（扫码绑定后填入）');
  } else {
    if (!ch.qqAppId) missing.push('AppID');
    if (!ch.qqClientSecretEnc) missing.push('ClientSecret');
  }
  return missing;
}

export class ImChannelStore {
  private readonly filePath: string;
  private readonly userDataDir: string;
  private readonly codec: SecretCodec;
  private channels: StoredChannel[];

  constructor(userDataDir: string, codec: SecretCodec) {
    this.userDataDir = userDataDir;
    this.filePath = path.join(userDataDir, 'im-channels.json');
    this.codec = codec;
    this.channels = this.load();
  }

  private load(): StoredChannel[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as {
        channels?: unknown;
      };
      if (!Array.isArray(parsed.channels)) return [];
      return parsed.channels
        .filter(
          (c): c is StoredChannel =>
            Boolean(c) &&
            typeof c === 'object' &&
            typeof (c as StoredChannel).id === 'string' &&
            ((c as StoredChannel).kind === 'wechat-ilink' ||
              (c as StoredChannel).kind === 'qq-bot')
        )
        .slice(0, MAX_CHANNELS)
        .map((c) => ({
          id: c.id,
          kind: c.kind,
          name: typeof c.name === 'string' ? c.name.slice(0, 60) : '',
          enabled: c.enabled === true,
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
          updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
          wechatBaseUrl: typeof c.wechatBaseUrl === 'string' ? c.wechatBaseUrl : '',
          wechatBotTokenEnc:
            typeof c.wechatBotTokenEnc === 'string' ? c.wechatBotTokenEnc : '',
          wechatBotId: typeof c.wechatBotId === 'string' ? c.wechatBotId : '',
          wechatUserId: typeof c.wechatUserId === 'string' ? c.wechatUserId : '',
          qqAppId: typeof c.qqAppId === 'string' ? c.qqAppId : '',
          qqClientSecretEnc:
            typeof c.qqClientSecretEnc === 'string' ? c.qqClientSecretEnc : '',
          qqSandbox: c.qqSandbox === true,
        }));
    } catch {
      return [];
    }
  }

  private persist(): void {
    fs.mkdirSync(this.userDataDir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({ version: 1, channels: this.channels }, null, 2),
      { encoding: 'utf-8', mode: 0o600 }
    );
    fs.renameSync(tmp, this.filePath);
    try {
      fs.chmodSync(this.filePath, 0o600);
    } catch {
      /* Windows: mode is best-effort */
    }
  }

  /** Public view: secrets reduced to booleans, state always honest. */
  private toPublic(ch: StoredChannel): ImChannelConfig {
    const missing = missingFields(ch);
    const stateLabel = !ch.enabled
      ? '未启用'
      : missing.length > 0
        ? '未连接 · 配置不完整'
        : '未连接 · 协议未接入';
    const statusReason = !ch.enabled
      ? '通道已保存但未启用；当前版本尚未接入消息收发协议。'
      : missing.length > 0
        ? `还缺：${missing.join('、')}。补齐后仍需等待协议接入，当前不会收发消息。`
        : `${KIND_LABEL[ch.kind]}配置已保存；消息收发协议尚未接入，当前不会收发消息。`;
    return {
      id: ch.id,
      kind: ch.kind,
      name: ch.name,
      enabled: ch.enabled,
      createdAt: ch.createdAt,
      updatedAt: ch.updatedAt,
      wechatBaseUrl: ch.wechatBaseUrl,
      wechatBotId: ch.wechatBotId,
      wechatUserId: ch.wechatUserId,
      hasWechatBotToken: ch.wechatBotTokenEnc.length > 0,
      qqAppId: ch.qqAppId,
      qqSandbox: ch.qqSandbox,
      hasQqClientSecret: ch.qqClientSecretEnc.length > 0,
      connected: false,
      stateLabel,
      statusReason,
      missingFields: missing,
    };
  }

  list(): ImChannelConfig[] {
    return this.channels.map((c) => this.toPublic(c));
  }

  private validateDraft(
    draft: ImChannelDraft
  ): { ok: true; baseUrl: string } | { ok: false; error: string } {
    if (draft.kind !== 'wechat-ilink' && draft.kind !== 'qq-bot') {
      return { ok: false, error: '未知通道类型' };
    }
    const base = validateWechatBaseUrl(draft.wechatBaseUrl ?? '');
    if (!base.ok) return base;
    if (draft.kind === 'qq-bot' && draft.qqAppId?.trim()) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(draft.qqAppId.trim())) {
        return { ok: false, error: 'QQ AppID 格式无效' };
      }
    }
    return { ok: true, baseUrl: base.url };
  }

  add(
    draft: ImChannelDraft
  ): { ok: boolean; error?: string; channel?: ImChannelConfig } {
    if (this.channels.length >= MAX_CHANNELS) {
      return { ok: false, error: `最多保存 ${MAX_CHANNELS} 个通道` };
    }
    const checked = this.validateDraft(draft);
    if (!checked.ok) return { ok: false, error: checked.error };
    const now = Date.now();
    const channel: StoredChannel = {
      id: crypto.randomUUID(),
      kind: draft.kind,
      name:
        draft.name?.trim().slice(0, 60) || KIND_LABEL[draft.kind],
      enabled: draft.enabled !== false,
      createdAt: now,
      updatedAt: now,
      wechatBaseUrl: checked.baseUrl,
      wechatBotTokenEnc: draft.wechatBotToken?.trim()
        ? this.codec.encrypt(draft.wechatBotToken.trim())
        : '',
      wechatBotId: draft.wechatBotId?.trim().slice(0, 128) ?? '',
      wechatUserId: draft.wechatUserId?.trim().slice(0, 128) ?? '',
      qqAppId: draft.qqAppId?.trim() ?? '',
      qqClientSecretEnc: draft.qqClientSecret?.trim()
        ? this.codec.encrypt(draft.qqClientSecret.trim())
        : '',
      qqSandbox: draft.qqSandbox === true,
    };
    this.channels = [...this.channels, channel];
    this.persist();
    return { ok: true, channel: this.toPublic(channel) };
  }

  /**
   * Patch an entry. Secret fields: undefined/empty keeps the stored
   * secret (the renderer never sees it, so it cannot echo it back);
   * pass `clearWechatBotToken` / `clearQqClientSecret` to remove one.
   */
  update(
    id: string,
    patch: Partial<ImChannelDraft> & {
      clearWechatBotToken?: boolean;
      clearQqClientSecret?: boolean;
    }
  ): { ok: boolean; error?: string; channel?: ImChannelConfig } {
    const existing = this.channels.find((c) => c.id === id);
    if (!existing) return { ok: false, error: '通道不存在' };
    const merged: ImChannelDraft = {
      kind: existing.kind,
      name: patch.name ?? existing.name,
      enabled: patch.enabled ?? existing.enabled,
      wechatBaseUrl: patch.wechatBaseUrl ?? existing.wechatBaseUrl,
      wechatBotId: patch.wechatBotId ?? existing.wechatBotId,
      wechatUserId: patch.wechatUserId ?? existing.wechatUserId,
      qqAppId: patch.qqAppId ?? existing.qqAppId,
      qqSandbox: patch.qqSandbox ?? existing.qqSandbox,
    };
    const checked = this.validateDraft(merged);
    if (!checked.ok) return { ok: false, error: checked.error };
    const next: StoredChannel = {
      ...existing,
      name: merged.name?.trim().slice(0, 60) || KIND_LABEL[existing.kind],
      enabled: merged.enabled !== false,
      wechatBaseUrl: checked.baseUrl,
      wechatBotId: merged.wechatBotId?.trim().slice(0, 128) ?? '',
      wechatUserId: merged.wechatUserId?.trim().slice(0, 128) ?? '',
      qqAppId: merged.qqAppId?.trim() ?? '',
      qqSandbox: merged.qqSandbox === true,
      wechatBotTokenEnc: patch.clearWechatBotToken
        ? ''
        : patch.wechatBotToken?.trim()
          ? this.codec.encrypt(patch.wechatBotToken.trim())
          : existing.wechatBotTokenEnc,
      qqClientSecretEnc: patch.clearQqClientSecret
        ? ''
        : patch.qqClientSecret?.trim()
          ? this.codec.encrypt(patch.qqClientSecret.trim())
          : existing.qqClientSecretEnc,
      updatedAt: Date.now(),
    };
    this.channels = this.channels.map((c) => (c.id === id ? next : c));
    this.persist();
    return { ok: true, channel: this.toPublic(next) };
  }

  remove(id: string): { ok: boolean; error?: string } {
    const prev = this.channels.length;
    this.channels = this.channels.filter((c) => c.id !== id);
    if (this.channels.length === prev) return { ok: false, error: '通道不存在' };
    this.persist();
    return { ok: true };
  }
}
