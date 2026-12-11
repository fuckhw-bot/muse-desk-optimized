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
