import { BrowserWindow, app, dialog } from 'electron';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

export { encryptConfigJson, decryptConfigJson } from './configCrypto';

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
  // Never follow symlinks: a crafted backup zip could otherwise make
  // restore read/write outside the extracted tree (zip-slip via link).
  try {
    if (fs.lstatSync(src).isSymbolicLink()) return;
  } catch { return; }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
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

/** Zip a directory's contents. Was PowerShell-only, so the whole
 *  environment backup/restore silently failed on macOS. */
async function zipDirectoryContents(srcDir: string, zipPath: string): Promise<void> {
  if (process.platform === 'win32') {
    const psCmd = `Compress-Archive -Path '${escapePsLiteral(srcDir)}\\*' -DestinationPath '${escapePsLiteral(zipPath)}' -Force`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: true });
  } else if (process.platform === 'darwin') {
    await execFileAsync('ditto', ['-c', '-k', '--sequesterRsrc', srcDir, zipPath]);
  } else {
    await execFileAsync('zip', ['-r', '-q', zipPath, '.'], { cwd: srcDir });
  }
}

async function unzipToDirectory(zipPath: string, destDir: string): Promise<void> {
  if (process.platform === 'win32') {
    const psCmd = `Expand-Archive -Path '${escapePsLiteral(zipPath)}' -DestinationPath '${escapePsLiteral(destDir)}' -Force`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: true });
  } else if (process.platform === 'darwin') {
    await execFileAsync('ditto', ['-x', '-k', zipPath, destDir]);
  } else {
    await execFileAsync('unzip', ['-o', '-q', zipPath, '-d', destDir]);
  }
}

export async function backupEnvironment(
  mainWindow: BrowserWindow
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const defaultName = `AI-Pro-Env-${new Date().toISOString().slice(0, 10)}.zip`;
  const saveRes = await dialog.showSaveDialog(mainWindow, {
    title: '导出完整环境备份（含账号配置与登录状态）',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
  });

  if (saveRes.canceled || !saveRes.filePath) {
    return { ok: false };
  }

  const userData = app.getPath('userData');
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pro-backup-'));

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

    await zipDirectoryContents(tempRoot, saveRes.filePath);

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
    title: '选择 AI Pro 完整环境备份 (.zip)',
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
    properties: ['openFile'],
  });

  if (openRes.canceled || !openRes.filePaths[0]) {
    return { ok: false };
  }

  const zipPath = openRes.filePaths[0];
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'musedesk-restore-'));

  try {
    await unzipToDirectory(zipPath, tempRoot);

    const cfgExtracted = path.join(tempRoot, 'musedesk-config.json');
    if (!fs.existsSync(cfgExtracted)
        || fs.lstatSync(cfgExtracted).isSymbolicLink()) {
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
      detail: '恢复完成后 AI Pro 将自动重启以加载新的会话分区。',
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
    if (fs.existsSync(partExtracted)
        && !fs.lstatSync(partExtracted).isSymbolicLink()) {
      const partDest = path.join(userData, 'Partitions');
      // Keep the current partitions until the copy succeeds: deleting
      // first meant a failed/locked copy destroyed all login state.
      const partBackup = path.join(userData, `Partitions.pre-restore-${Date.now()}`);
      const hadCurrent = fs.existsSync(partDest);
      if (hadCurrent) fs.renameSync(partDest, partBackup);
      try {
        copyFilteredDir(partExtracted, partDest);
        if (hadCurrent) fs.rmSync(partBackup, { recursive: true, force: true });
      } catch (err) {
        fs.rmSync(partDest, { recursive: true, force: true });
        if (hadCurrent) fs.renameSync(partBackup, partDest);
        throw err;
      }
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


