import { BrowserWindow, app, dialog } from 'electron';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SKIPPED_PARTITION_DIRS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnCache',
  'GrShaderCache',
  'ShaderCache',
  'blob_storage',
]);

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function copyFilteredDir(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIPPED_PARTITION_DIRS.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, destPath);
    } else if (entry.isFile()) {
      try {
        fs.copyFileSync(srcPath, destPath);
      } catch {
        // Skip locked Chromium journal files that may be held open transiently
      }
    }
  }
}

function escapePsLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

export async function backupEnvironment(
  mainWindow: BrowserWindow
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const defaultName = `MH-Env-${new Date().toISOString().slice(0, 10)}.zip`;
  const saveRes = await dialog.showSaveDialog(mainWindow, {
    title: '导出完整环境备份（含账号配置与登录状态）',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
  });

  if (saveRes.canceled || !saveRes.filePath) {
    return { ok: false };
  }

  const userData = app.getPath('userData');
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-backup-'));

  try {
    const cfgSrc = path.join(userData, 'musedesk-config.json');
    if (fs.existsSync(cfgSrc)) {
      fs.copyFileSync(cfgSrc, path.join(tempRoot, 'musedesk-config.json'));
    }
    const partSrc = path.join(userData, 'Partitions');
    if (fs.existsSync(partSrc)) {
      copyFilteredDir(partSrc, path.join(tempRoot, 'Partitions'));
    }

    if (fs.existsSync(saveRes.filePath)) {
      fs.unlinkSync(saveRes.filePath);
    }

    const psCmd = `Compress-Archive -Path '${escapePsLiteral(tempRoot)}\\*' -DestinationPath '${escapePsLiteral(saveRes.filePath)}' -Force`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], {
      windowsHide: true,
    });

    return { ok: true, path: saveRes.filePath };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '环境备份失败',
    };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

export async function restoreEnvironment(
  mainWindow: BrowserWindow
): Promise<{ ok: boolean; error?: string }> {
  const openRes = await dialog.showOpenDialog(mainWindow, {
    title: '选择 MuseDesk 完整环境备份 (.zip)',
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
    properties: ['openFile'],
  });

  if (openRes.canceled || !openRes.filePaths[0]) {
    return { ok: false };
  }

  const zipPath = openRes.filePaths[0];
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'musedesk-restore-'));

  try {
    const psCmd = `Expand-Archive -Path '${escapePsLiteral(zipPath)}' -DestinationPath '${escapePsLiteral(tempRoot)}' -Force`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], {
      windowsHide: true,
    });

    const cfgExtracted = path.join(tempRoot, 'musedesk-config.json');
    if (!fs.existsSync(cfgExtracted)) {
      return { ok: false, error: '无效的备份包：缺少 musedesk-config.json' };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgExtracted, 'utf-8')) as { accounts?: unknown };
      if (!Array.isArray(parsed.accounts)) throw new Error('bad schema');
    } catch {
      return { ok: false, error: '无效的备份包：配置文件损坏或格式不对' };
    }

    const confirm = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['取消', '确认恢复并重启'],
      defaultId: 0,
      cancelId: 0,
      title: '恢复完整环境',
      message: '确认用该备份覆盖当前的账号配置与登录状态吗？',
      detail: '恢复完成后 MuseDesk 将自动重启以加载新的会话分区。',
    });

    if (confirm.response !== 1) {
      return { ok: false };
    }

    const userData = app.getPath('userData');
    const currentCfg = path.join(userData, 'musedesk-config.json');
    if (fs.existsSync(currentCfg)) {
      fs.copyFileSync(currentCfg, `${currentCfg}.pre-restore-${Date.now()}`);
    }
    fs.copyFileSync(cfgExtracted, currentCfg);

    const partExtracted = path.join(tempRoot, 'Partitions');
    if (fs.existsSync(partExtracted)) {
      const partDest = path.join(userData, 'Partitions');
      fs.rmSync(partDest, { recursive: true, force: true });
      copyFilteredDir(partExtracted, partDest);
    }

    app.relaunch();
    app.exit(0);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '恢复备份失败',
    };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}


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
  if (parsed.format !== ENCRYPTED_CONFIG_FORMAT) throw new Error('不是 MH 多开加密配置文件');
  if (!password) throw new Error('请输入加密备份密码');
  const key = crypto.scryptSync(password, Buffer.from(parsed.salt, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]).toString('utf-8');
}
