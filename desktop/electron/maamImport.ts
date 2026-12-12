import crypto from 'node:crypto';
import {
  cookieDomainAllowed,
  parseProxyList,
  platformCookieDomains,
  type ParsedCookie,
} from '../src/lib/parsers.ts';
import type { PromptTemplate } from '../src/lib/features.ts';
import {
  PLATFORM_HOME_URL,
  PLATFORM_LABEL,
  platformDefinition,
  type Account,
  type AccountPlatform,
  type NoteItem,
} from '../src/types.ts';

/**
 * Import from 叠号 (ldjx7/multi-agent-account-manager, Apache-2.0).
 *
 * `.maam` encrypted backup format (upstream src-tauri/src/sync_bundle.rs,
 * researched 2026-12; format reimplemented here, no upstream code copied):
 *   JSON envelope { magic:"MAAM_SYNC", version:1, kdf:"pbkdf2-sha256",
 *     iterations:120000, cipher:"aes-256-gcm", saltB64(16B), nonceB64(12B),
 *     ciphertextB64(AES-256-GCM ciphertext‖16B tag), createdAtMs,
 *     sourcePlatform, accountCount }
 *   key = PBKDF2-HMAC-SHA256(trimmed passphrase, salt, iterations, 32B)
 *   plaintext = JSON SyncBundlePayload { schemaVersion, exportedAtMs,
 *     sourcePlatform, accounts:[{providerId, uuid, alias, proxyUrl,
 *     proxyPoolId, timezone, avatarUrl, quotaText, authState, ...}],
 *     accountCookies:{"<providerId>:<uuid>":[{name,value,domain,path,
 *     secure,httpOnly,sameSite,maxAgeSecs}]}, groupChats, externalAgents,
 *     cueDirectChats, customProviders, promptTemplates, notes, proxyPools }
 *
 * Plain exports accepted too: the decrypted payload JSON itself, or the
 * upstream accounts.json store shape ({version, accounts, groupChats,
 * proxyPools, customProviders, ...} — no cookies in that shape).
 *
 * Mapping is incremental merge (like upstream): deterministic account ids
 * `maam-<provider>-<uuid>` make re-import update instead of duplicating,
 * and local data is never deleted.
 */

export const MAAM_MAGIC = 'MAAM_SYNC';
const MAX_TEXT_BYTES = 16 * 1024 * 1024;
const MAX_ACCOUNTS = 500;
const MAX_COOKIES_PER_ACCOUNT = 400;
const MAX_NOTES = 1000;
const MAX_PROMPTS = 500;
const MAX_GROUPS = 200;
const MAX_MESSAGES_PER_GROUP = 200;

export interface MaamImportSummary {
  ok: boolean;
  error?: string;
  addedAccounts: number;
  updatedAccounts: number;
  skippedAccounts: number;
  cookieAccounts: number;
  cookieCount: number;
  skippedCookies: number;
  proxiesApplied: number;
  unsupportedProxies: number;
  groupsImported: number;
  notesImported: number;
  promptsImported: number;
  warnings: string[];
}

export interface MaamMappedImport {
  accounts: Account[];
  /** Parsed cookies keyed by mapped AI Pro account id. */
  cookiesByAccountId: Record<string, ParsedCookie[]>;
  notes: NoteItem[];
  prompts: PromptTemplate[];
  skippedAccounts: number;
  skippedCookies: number;
  proxiesApplied: number;
  unsupportedProxies: number;
  groupsImported: number;
  warnings: string[];
}

type Obj = Record<string, unknown>;

function asObj(v: unknown): Obj {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};
}
function asArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function asStr(v: unknown): string {
  return typeof v === 'string' ? v : '';
}
function asNum(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** True when the text looks like a `.maam` encrypted envelope. */
export function isMaamEnvelope(text: string): boolean {
  try {
    const parsed = asObj(JSON.parse(text.trim()));
    return parsed.magic === MAAM_MAGIC;
  } catch {
    return false;
  }
}

/** True when plain JSON is a 叠号 payload / accounts.json store shape. */
export function isMaamPlainPayload(text: string): boolean {
  try {
    const parsed = asObj(JSON.parse(text.trim()));
    const accounts = asArr(parsed.accounts);
    return accounts.some((a) => typeof asObj(a).providerId === 'string')
      || (Array.isArray(parsed.groupChats) && accounts.length === 0
        && 'schemaVersion' in parsed);
  } catch {
    return false;
  }
}

function validatePassphrase(raw: string): string {
  // Upstream trims and requires >= 4 chars (validate_sync_passphrase).
  const pass = (raw ?? '').trim();
  if ([...pass].length < 4) throw new Error('叠号同步口令至少需要 4 个字符');
  if (Buffer.byteLength(pass, 'utf-8') > 256) {
    throw new Error('叠号同步口令长度不能超过 256 字节');
  }
  return pass;
}

function pbkdf2Async(
  pass: string, salt: Buffer, iterations: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(pass, salt, iterations, 32, 'sha256', (err, key) =>
      err ? reject(err) : resolve(key));
  });
}

/** Decrypt a `.maam` envelope to its payload object. */
export async function decryptMaamBundle(
  text: string, passphrase: string
): Promise<Obj> {
  const pass = validatePassphrase(passphrase);
  const trimmed = (text ?? '').trim();
  if (!trimmed) throw new Error('叠号备份内容不能为空');
  if (Buffer.byteLength(trimmed, 'utf-8') > MAX_TEXT_BYTES) {
    throw new Error('叠号备份文件过大（超过 16MB）');
  }
  let env: Obj;
  try {
    env = asObj(JSON.parse(trimmed));
  } catch {
    throw new Error('叠号备份格式无效，请确认使用 .maam 加密文件');
  }
  if (env.magic !== MAAM_MAGIC || env.version !== 1) {
    throw new Error('不支持的叠号备份版本');
  }
  if (env.cipher !== 'aes-256-gcm' || env.kdf !== 'pbkdf2-sha256') {
    throw new Error('不支持的叠号加密算法');
  }
  const iterations = asNum(env.iterations);
  if (iterations < 10_000 || iterations > 1_000_000) {
    throw new Error('叠号备份加密参数无效');
  }
  const salt = Buffer.from(asStr(env.saltB64).trim(), 'base64');
  const nonce = Buffer.from(asStr(env.nonceB64).trim(), 'base64');
  const raw = Buffer.from(asStr(env.ciphertextB64).trim(), 'base64');
  if (salt.length < 8 || nonce.length !== 12 || raw.length <= 16) {
    throw new Error('叠号备份数据损坏');
  }
  const key = await pbkdf2Async(pass, salt, iterations);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  let plain: string;
  try {
    plain = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf-8');
  } catch {
    throw new Error('叠号同步口令错误或备份文件已损坏');
  }
  try {
    return asObj(JSON.parse(plain));
  } catch {
    throw new Error('叠号备份内容解析失败');
  }
}

/**
 * Encrypt a payload as a `.maam` envelope. AI Pro only imports .maam;
 * this exists so tests can build synthetic fixtures in the exact
 * upstream format (and round-trip against decryptMaamBundle).
 */
export async function encryptMaamBundle(
  payload: Obj, passphrase: string
): Promise<string> {
  const pass = validatePassphrase(passphrase);
  const salt = crypto.randomBytes(16);
  const nonce = crypto.randomBytes(12);
  const iterations = 120_000;
  const key = await pbkdf2Async(pass, salt, iterations);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf-8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return JSON.stringify({
    magic: MAAM_MAGIC,
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations,
    cipher: 'aes-256-gcm',
    saltB64: salt.toString('base64'),
    nonceB64: nonce.toString('base64'),
    ciphertextB64: data.toString('base64'),
    createdAtMs: asNum(payload.exportedAtMs) || Date.now(),
    sourcePlatform: asStr(payload.sourcePlatform) || 'ai-pro-test',
    accountCount: asArr(payload.accounts).length,
  });
}

/** Parse a plain (unencrypted) 叠号 payload / accounts.json export. */
export function parseMaamPlain(text: string): Obj {
  const trimmed = (text ?? '').trim();
  if (Buffer.byteLength(trimmed, 'utf-8') > MAX_TEXT_BYTES) {
    throw new Error('叠号导出文件过大（超过 16MB）');
  }
  let parsed: Obj;
  try {
    parsed = asObj(JSON.parse(trimmed));
  } catch {
    throw new Error('不是有效的叠号明文导出 JSON');
  }
  if (!Array.isArray(parsed.accounts)) {
    throw new Error('叠号导出中缺少 accounts 数组');
  }
  return parsed;
}

// ------------------------------------------------------------ mapping

const PROVIDER_MAP: Record<string, { platform: AccountPlatform; url?: string }> = {
  muse: { platform: 'muse' },
  hark: { platform: 'hark' },
  grok: { platform: 'grok' },
  xiaodou: { platform: 'doubao' },
  dot: { platform: 'chatgpt', url: 'https://chatgpt.com/dots' },
  // No native AI Pro platform: keep them usable as custom sites so the
  // account + cookies still migrate (protocol-only features don't).
  cue: { platform: 'custom', url: 'https://cue.im' },
  instinct: { platform: 'custom', url: 'https://app.instinct.com' },
};

function safeIdPart(raw: string): string {
  const clean = raw.trim();
  if (/^[A-Za-z0-9._-]{1,128}$/.test(clean)) return clean;
  return crypto.createHash('sha256').update(clean).digest('hex').slice(0, 32);
}

export function maamAccountId(providerId: string, uuid: string): string {
  return `maam-${safeIdPart(providerId.toLowerCase())}-${safeIdPart(uuid)}`
    .slice(0, 160);
}

function sanitizeHttpsUrl(raw: string, maxLen = 2048): string {
  const clean = raw.trim();
  if (!clean || clean.length > maxLen) return '';
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (!u.hostname || u.username || u.password) return '';
    return clean;
  } catch {
    return '';
  }
}

/** First Electron-usable proxy URL from a raw proxy string, or ''. */
function usableProxy(raw: string): string {
  if (!raw.trim()) return '';
  const parsed = parseProxyList(raw.trim());
  return parsed.proxies[0]?.url ?? '';
}

function poolProxy(pool: Obj): { url: string; unsupported: number } {
  let unsupported = 0;
  for (const raw of asArr(pool.proxies)) {
    const text = asStr(raw);
    if (!text) continue;
    const url = usableProxy(text);
    if (url) return { url, unsupported };
    unsupported += 1;
  }
  // Subscription nodes are sing-box outbounds; only plain http/socks
  // nodes can run in Electron — vmess/vless/ss/... are counted, skipped.
  for (const rawNode of asArr(pool.subscriptionNodes)) {
    const node = asObj(rawNode);
    if (node.enabled === false) continue;
    const protocol = asStr(node.protocol).toLowerCase();
    const outbound = asObj(node.outbound);
    const server = asStr(node.server) || asStr(outbound.server);
    const port = asNum(node.port) || asNum(outbound.server_port);
    if (!['http', 'https', 'socks5', 'socks', 'socks4'].includes(protocol)
      || !server || !port) {
      unsupported += 1;
      continue;
    }
    const user = asStr(outbound.username);
    const pass = asStr(outbound.password);
    const auth = user
      ? `${encodeURIComponent(user)}${pass ? `:${encodeURIComponent(pass)}` : ''}@`
      : '';
    const url = usableProxy(`${protocol}://${auth}${server}:${port}`);
    if (url) return { url, unsupported };
    unsupported += 1;
  }
  return { url: '', unsupported };
}

const COLORS: Account['color'][] = [
  'sage', 'sky', 'iris', 'amber', 'rose', 'plum', 'coral', 'slate',
];

function mapCookies(
  rawList: unknown[],
  platform: AccountPlatform,
  accountUrl: string,
  nowSec: number
): { cookies: ParsedCookie[]; skipped: number } {
  const allowed = platformCookieDomains(
    platform, platformDefinition(platform).cookieDomain, accountUrl
  );
  const cookies: ParsedCookie[] = [];
  let skipped = 0;
  for (const raw of rawList.slice(0, MAX_COOKIES_PER_ACCOUNT)) {
    const c = asObj(raw);
    const name = asStr(c.name).trim();
    const value = asStr(c.value);
    const domain = asStr(c.domain).trim().toLowerCase();
    if (!name || name.length > 256 || value.length > 8192
      || /[;\r\n]/.test(name) || /[;\r\n]/.test(value)
      || !domain || !cookieDomainAllowed(domain, allowed)) {
      skipped += 1;
      continue;
    }
    const maxAge = typeof c.maxAgeSecs === 'number' ? c.maxAgeSecs : null;
    if (maxAge !== null && maxAge <= 0) { skipped += 1; continue; }
    const sameSiteRaw = asStr(c.sameSite).toLowerCase();
    cookies.push({
      name,
      value,
      domain,
      path: asStr(c.path).startsWith('/') ? asStr(c.path) : '/',
      secure: c.secure !== false,
      httpOnly: Boolean(c.httpOnly),
      expirationDate: maxAge !== null
        ? nowSec + Math.min(maxAge, 10 * 365 * 24 * 3600)
        : undefined,
      sameSite: sameSiteRaw === 'lax' || sameSiteRaw === 'strict'
        ? sameSiteRaw
        : sameSiteRaw === 'none' ? 'no_restriction' : undefined,
    });
  }
  if (rawList.length > MAX_COOKIES_PER_ACCOUNT) {
    skipped += rawList.length - MAX_COOKIES_PER_ACCOUNT;
  }
  return { cookies, skipped };
}

function memberLabel(
  key: Obj, nameBySourceKey: Map<string, string>
): string {
  const sourceKey = `${asStr(key.providerId)}:${asStr(key.uuid)}`;
  return nameBySourceKey.get(sourceKey) ?? sourceKey;
}

function groupToNote(
  group: Obj, nameBySourceKey: Map<string, string>, now: number
): NoteItem {
  const name = asStr(group.name).trim() || '未命名群聊';
  const members = asArr(group.members).map((m) =>
    memberLabel(asObj(m), nameBySourceKey));
  const lines: string[] = [
    `> 从叠号导入的群聊（成员 ${members.length} 个）。AI Pro 群聊为临时群发，历史记录保存在此笔记。`,
    '',
    `成员：${members.join('、') || '（无）'}`,
  ];
  const roles = asArr(group.memberRoles)
    .map((r) => {
      const role = asObj(r);
      const text = asStr(role.role).trim();
      return text
        ? `- ${memberLabel(asObj(role.member), nameBySourceKey)}：${text}`
        : '';
    })
    .filter(Boolean);
  if (roles.length) lines.push('', '成员角色：', ...roles);
  const shared = asStr(group.sharedContext).trim();
  if (shared) lines.push('', '共享上下文：', shared.slice(0, 8000));
  const messages = asArr(group.messages);
  const shown = messages.slice(-MAX_MESSAGES_PER_GROUP);
  if (messages.length > shown.length) {
    lines.push('', `（仅保留最近 ${shown.length} 条，共 ${messages.length} 条）`);
  }
  for (const raw of shown) {
    const m = asObj(raw);
    const content = asStr(m.content).trim();
    if (!content) continue;
    const sender = asStr(m.senderName).trim()
      || (m.sender ? memberLabel(asObj(m.sender), nameBySourceKey) : '')
      || (asStr(m.role) === 'user' ? '我' : 'AI');
    lines.push('', `**${sender}**`, '', content.slice(0, 8000));
  }
  const created = asNum(group.createdAtMs) || now;
  return {
    id: `maam-group-${safeIdPart(asStr(group.id) || name)}`.slice(0, 160),
    title: `群聊导入：${name}`.slice(0, 120),
    body: lines.join('\n').slice(0, 200_000),
    tags: ['叠号导入', '群聊'],
    pinned: false,
    createdAt: created,
    updatedAt: now,
  };
}

/** Map a decrypted/plain 叠号 payload into AI Pro import data. Pure. */
export function mapMaamPayload(
  payload: Obj, now = Date.now()
): MaamMappedImport {
  const warnings: string[] = [];
  const accounts: Account[] = [];
  const cookiesByAccountId: Record<string, ParsedCookie[]> = {};
  const nameBySourceKey = new Map<string, string>();
  let skippedAccounts = 0;
  let skippedCookies = 0;
  let proxiesApplied = 0;
  let unsupportedProxies = 0;

  const customProviders = new Map<string, Obj>();
  for (const raw of asArr(payload.customProviders)) {
    const cp = asObj(raw);
    if (asStr(cp.id)) customProviders.set(asStr(cp.id), cp);
  }
  const pools = new Map<string, Obj>();
  for (const raw of asArr(payload.proxyPools)) {
    const pool = asObj(raw);
    if (asStr(pool.id)) pools.set(asStr(pool.id), pool);
  }
  const accountCookies = asObj(payload.accountCookies);
  const nowSec = Math.floor(now / 1000);

  const rawAccounts = asArr(payload.accounts);
  if (rawAccounts.length > MAX_ACCOUNTS) {
    warnings.push(`账号超过 ${MAX_ACCOUNTS} 个，仅导入前 ${MAX_ACCOUNTS} 个`);
  }
  rawAccounts.slice(0, MAX_ACCOUNTS).forEach((raw, idx) => {
    const a = asObj(raw);
    const providerId = asStr(a.providerId).trim().toLowerCase();
    const uuid = asStr(a.uuid).trim();
    if (!providerId || !uuid) { skippedAccounts += 1; return; }
    let platform: AccountPlatform;
    let url: string;
    const mapped = PROVIDER_MAP[providerId];
    if (mapped) {
      platform = mapped.platform;
      url = mapped.url ?? PLATFORM_HOME_URL[platform];
    } else if (providerId.startsWith('custom-')) {
      const cp = customProviders.get(providerId);
      const entry = sanitizeHttpsUrl(asStr(cp?.entryUrl));
      if (!entry) { skippedAccounts += 1; return; }
      platform = 'custom';
      url = entry;
    } else {
      // api / cli external agents and unknown providers have no web
      // account to migrate; never import their API keys/commands.
      skippedAccounts += 1;
      return;
    }
    const alias = asStr(a.alias).trim().slice(0, 64);
    const name = alias || `${PLATFORM_LABEL[platform]} 导入 ${idx + 1}`;
    nameBySourceKey.set(`${providerId}:${uuid}`, name);

    let proxyUrl = usableProxy(asStr(a.proxyUrl));
    if (asStr(a.proxyUrl).trim() && !proxyUrl) unsupportedProxies += 1;
    if (!proxyUrl && asStr(a.proxyPoolId)) {
      const pool = pools.get(asStr(a.proxyPoolId));
      if (pool) {
        const picked = poolProxy(pool);
        proxyUrl = picked.url;
        unsupportedProxies += picked.unsupported;
      }
    }
    if (proxyUrl) proxiesApplied += 1;

    const timezone = asStr(a.timezone).trim();
    const avatarUrl = sanitizeHttpsUrl(asStr(a.avatarUrl));
    const quotaText = asStr(a.quotaText).trim().slice(0, 120);
    const account: Account = {
      id: maamAccountId(providerId, uuid),
      platform,
      name,
      url,
      color: COLORS[idx % COLORS.length],
      avatarText: [...name][0]?.toUpperCase() ?? '?',
      avatarUrl: avatarUrl || undefined,
      note: '',
      pinned: false,
      proxyUrl,
      zoomFactor: 1,
      muted: false,
      tags: ['叠号导入'],
      memo: timezone ? `叠号时区：${timezone.slice(0, 64)}` : undefined,
      quotaLabel: quotaText || undefined,
      createdAt: asNum(a.createdAtMs) || now + idx,
    };
    accounts.push(account);

    const rawCookies = asArr(accountCookies[`${providerId}:${uuid}`]);
    if (rawCookies.length) {
      const mappedCookies = mapCookies(rawCookies, platform, url, nowSec);
      skippedCookies += mappedCookies.skipped;
      if (mappedCookies.cookies.length) {
        cookiesByAccountId[account.id] = mappedCookies.cookies;
      }
    }
  });

  if (skippedAccounts > 0) {
    warnings.push(
      `${skippedAccounts} 个账号未导入（API/CLI 外部智能体或未知平台，含其密钥/命令一律不迁移）`
    );
  }
  if (unsupportedProxies > 0) {
    warnings.push(
      `${unsupportedProxies} 个代理节点协议不受支持（vmess/vless/ss 等需本地客户端转换），已跳过`
    );
  }
  const dotCreds = Object.keys(asObj(payload.dotOAuthCredentials)).length;
  if (dotCreds > 0) {
    warnings.push(`${dotCreds} 个 Dot OAuth 凭证未导入，Dot 账号需在 AI Pro 重新登录`);
  }

  const notes: NoteItem[] = [];
  for (const raw of asArr(payload.notes).slice(0, MAX_NOTES)) {
    const n = asObj(raw);
    const title = asStr(n.title).trim();
    const body = asStr(n.content);
    if (!title && !body.trim()) continue;
    notes.push({
      id: `maam-note-${safeIdPart(asStr(n.id) || title)}`.slice(0, 160),
      title: (title || '叠号笔记').slice(0, 120),
      body: body.slice(0, 200_000),
      tags: [...new Set([
        '叠号导入',
        ...asArr(n.tags).map(asStr).filter(Boolean).slice(0, 11),
      ])],
      pinned: Boolean(n.pinned),
      createdAt: asNum(n.createdAtMs) || now,
      updatedAt: asNum(n.updatedAtMs) || now,
    });
  }

  let groupsImported = 0;
  for (const raw of asArr(payload.groupChats).slice(0, MAX_GROUPS)) {
    notes.push(groupToNote(asObj(raw), nameBySourceKey, now));
    groupsImported += 1;
  }

  const prompts: PromptTemplate[] = [];
  for (const raw of asArr(payload.promptTemplates).slice(0, MAX_PROMPTS)) {
    const p = asObj(raw);
    const title = asStr(p.title).trim();
    const body = asStr(p.content);
    if (!title || !body.trim()) continue;
    prompts.push({
      id: `maam-prompt-${safeIdPart(asStr(p.id) || title)}`.slice(0, 160),
      title: title.slice(0, 120),
      body: body.slice(0, 50_000),
      category: '叠号导入',
      pinned: false,
      useCount: 0,
      updatedAt: now,
    });
  }

  return {
    accounts,
    cookiesByAccountId,
    notes,
    prompts,
    skippedAccounts,
    skippedCookies,
    proxiesApplied,
    unsupportedProxies,
    groupsImported,
    warnings,
  };
}
