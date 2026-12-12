import crypto from 'node:crypto';

/** Encrypted config backup (AES-256-GCM + scrypt). Pure, unit-tested. */
const ENCRYPTED_CONFIG_FORMAT = 'musedesk-encrypted-config';

export function encryptConfigJson(plainJson: string, password: string): string {
  if (!password || password.length < 8) throw new Error('加密密码至少 8 位');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plainJson, 'utf-8'), cipher.final()]);
  return JSON.stringify({
    format: ENCRYPTED_CONFIG_FORMAT,
    version: 1,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  }, null, 2);
}

export function decryptConfigJson(envelopeJson: string, password: string): string {
  const parsed = JSON.parse(envelopeJson) as Record<string, string>;
  if (parsed.format !== ENCRYPTED_CONFIG_FORMAT) throw new Error('不是 AI Pro加密配置文件');
  if (!password) throw new Error('请输入加密备份密码');
  const key = crypto.scryptSync(password, Buffer.from(parsed.salt, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]).toString('utf-8');
}

/**
 * NAS WebDAV 三端同步信封 — 与 Android encryptBackup 完全一致：
 * {format:"mh-encrypted-backup",version:1,kdf:"pbkdf2-sha256-120k",
 *  salt:b64(16B),iv:b64(12B),data:b64(密文‖16B GCM tag)}
 * 密钥 PBKDF2-HMAC-SHA256(同步密码,salt,120000,32B)，AES-256-GCM。
 * Java Cipher.doFinal 把 tag 附在密文尾部，Node 需手动拼接/拆分。
 */
const SYNC_FORMAT = 'mh-encrypted-backup';

export function encryptSyncJson(plainJson: string, password: string): string {
  if (!password || password.length < 8) throw new Error('同步密码至少 8 位');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(password, salt, 120_000, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([
    cipher.update(plainJson, 'utf-8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return JSON.stringify({
    format: SYNC_FORMAT,
    version: 1,
    kdf: 'pbkdf2-sha256-120k',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    data: data.toString('base64'),
  }, null, 2);
}

export function decryptSyncJson(envelopeJson: string, password: string): string {
  const parsed = JSON.parse(envelopeJson) as Record<string, string>;
  if (parsed.format !== SYNC_FORMAT) throw new Error('不是 AI Pro 同步文件');
  if (!password) throw new Error('请输入同步密码');
  const key = crypto.pbkdf2Sync(
    password, Buffer.from(parsed.salt, 'base64'), 120_000, 32, 'sha256'
  );
  const raw = Buffer.from(parsed.data, 'base64');
  if (raw.length <= 16) throw new Error('同步文件已损坏');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm', key, Buffer.from(parsed.iv, 'base64')
  );
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([
    decipher.update(raw.subarray(0, raw.length - 16)),
    decipher.final(),
  ]).toString('utf-8');
}

export function isSyncEnvelope(jsonText: string): boolean {
  try {
    return (JSON.parse(jsonText) as Record<string, unknown>).format === SYNC_FORMAT;
  } catch {
    return false;
  }
}

/**
 * Async KDF variants for the auto-sync path: pbkdf2Sync(120k) blocks
 * the Electron main thread ~90ms and scryptSync ~200ms; a sync round
 * decrypts + encrypts, freezing the window twice every 5 minutes and
 * once shortly after launch. crypto.pbkdf2/scrypt run on the libuv
 * threadpool instead. Envelope format is identical.
 */
function pbkdf2Async(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 120_000, 32, 'sha256', (err, key) =>
      err ? reject(err) : resolve(key));
  });
}

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 32, (err, key) =>
      err ? reject(err) : resolve(key));
  });
}

export async function encryptSyncJsonAsync(
  plainJson: string, password: string
): Promise<string> {
  if (!password || password.length < 8) throw new Error('同步密码至少 8 位');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = await pbkdf2Async(password, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([
    cipher.update(plainJson, 'utf-8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return JSON.stringify({
    format: SYNC_FORMAT,
    version: 1,
    kdf: 'pbkdf2-sha256-120k',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    data: data.toString('base64'),
  }, null, 2);
}

export async function decryptSyncJsonAsync(
  envelopeJson: string, password: string
): Promise<string> {
  const parsed = JSON.parse(envelopeJson) as Record<string, string>;
  if (parsed.format !== SYNC_FORMAT) throw new Error('不是 AI Pro 同步文件');
  if (!password) throw new Error('请输入同步密码');
  const key = await pbkdf2Async(password, Buffer.from(parsed.salt, 'base64'));
  const raw = Buffer.from(parsed.data, 'base64');
  if (raw.length <= 16) throw new Error('同步文件已损坏');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm', key, Buffer.from(parsed.iv, 'base64')
  );
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([
    decipher.update(raw.subarray(0, raw.length - 16)),
    decipher.final(),
  ]).toString('utf-8');
}

export async function decryptConfigJsonAsync(
  envelopeJson: string, password: string
): Promise<string> {
  const parsed = JSON.parse(envelopeJson) as Record<string, string>;
  if (parsed.format !== ENCRYPTED_CONFIG_FORMAT) throw new Error('不是 AI Pro加密配置文件');
  if (!password) throw new Error('请输入加密备份密码');
  const key = await scryptAsync(password, Buffer.from(parsed.salt, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]).toString('utf-8');
}
