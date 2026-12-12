import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  Notification,
  nativeTheme,
  powerMonitor,
  powerSaveBlocker,
  safeStorage,
  screen,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  AccountDraft,
  AppSettings,
  NoteDraft,
  NoteItem,
  SharedExtension,
  SharedExtensionDraft,
  StageBounds,
  SyncResult,
} from '../src/types';
import { buildTrayMenu, showAccountContextMenu } from './menu';
import {
  backupEnvironment,
  decryptConfigJson,
  encryptConfigJson,
  hashPin,
  restoreEnvironment,
  verifyPin,
} from './privacy';
import { testProxy } from './proxyTest';
import {
  decryptSyncJson,
  encryptSyncJson,
  isSyncEnvelope,
} from './configCrypto';
import {
  buildSyncPayload,
  legacyConfigToSyncPayload,
  parseSyncPayload,
  type SyncPayload,
} from '../src/lib/syncPayload';
import type { PromptTemplate } from '../src/lib/features';
import { ConfigStore } from './store';
import { UpdateService } from './updater';
import { ViewManager } from './viewManager';
import {
  needsPowerSaveBlocker,
  normalizeKeepAliveLevel,
} from '../src/lib/keepAlive';

// Renamed to AI Pro in 1.6.0. Pin userData to the legacy MuseDesk folder so
// existing accounts/partitions are kept after the productName change.
app.setName('AI Pro');
try {
  app.setPath('userData', path.join(app.getPath('appData'), 'MuseDesk'));
} catch { /* keep default if appData is unavailable */ }

// Minimal cache (default on): cap Chromium disk/media cache per profile.
// Read the persisted pref directly; switches must be set before ready.
try {
  const cfgPath = path.join(app.getPath('userData'), 'musedesk-config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
    settings?: { minimalCache?: boolean };
  };
  if (cfg.settings?.minimalCache !== false) {
    app.commandLine.appendSwitch('disk-cache-size', String(64 * 1024 * 1024));
    app.commandLine.appendSwitch('media-cache-size', String(32 * 1024 * 1024));
  }
} catch {
  app.commandLine.appendSwitch('disk-cache-size', String(64 * 1024 * 1024));
  app.commandLine.appendSwitch('media-cache-size', String(32 * 1024 * 1024));
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: ConfigStore;
let viewManager: ViewManager;
let updateService: UpdateService;
let idleLockTimer: NodeJS.Timeout | null = null;
let isQuitting = false;
let isLocked = false;
let micaActive = false;
let isMiniMode = false;
let preMiniState: {
  bounds: Electron.Rectangle;
  isMaximized: boolean;
  alwaysOnTop: boolean;
  splitEnabled: boolean;
  splitSecondaryId: string | null;
} | null = null;
let currentGlobalShortcut = '';
let powerBlockerId: number | null = null;

/**
 * 强 keepalive: prevent-app-suspension stops macOS App Nap / Windows
 * app suspension so background accounts keep detecting replies.
 * 标准/关 release it (system may sleep/suspend: battery-friendly).
 * This never blocks lid-close/shutdown chosen by the user.
 */
function applyPowerSaveBlocker(): void {
  const level = normalizeKeepAliveLevel(store?.getSettings().keepAliveLevel);
  const want = needsPowerSaveBlocker(level);
  try {
    if (want && (powerBlockerId === null
        || !powerSaveBlocker.isStarted(powerBlockerId))) {
      powerBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    } else if (!want && powerBlockerId !== null) {
      if (powerSaveBlocker.isStarted(powerBlockerId)) {
        powerSaveBlocker.stop(powerBlockerId);
      }
      powerBlockerId = null;
    }
  } catch { /* platform without blocker: degrade silently */ }
  // Renderer timers follow the same policy as account views.
  try {
    mainWindow?.webContents.setBackgroundThrottling(level === 'off');
  } catch { /* ignore */ }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
function resolveAssetPath(filename: string): string {
  const candidates = [
    path.join(app.getAppPath(), 'assets', filename),
    path.join(process.resourcesPath ?? '', 'assets', filename),
    path.join(__dirname, '..', 'assets', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function registerGlobalToggleShortcut(shortcut: string): boolean {
  if (currentGlobalShortcut) {
    try {
      globalShortcut.unregister(currentGlobalShortcut);
    } catch {
      // Ignore unregister errors
    }
    currentGlobalShortcut = '';
  }

  const trimmed = shortcut.trim();
  if (!trimmed) return true;

  try {
    const ok = globalShortcut.register(trimmed, () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
        viewManager?.onWindowHidden();
      } else {
        showMainWindow();
      }
    });
    if (ok) {
      currentGlobalShortcut = trimmed;
    }
    return ok;
  } catch {
    return false;
  }
}

function lockMainApp(): void {
  if (!store?.getSettings().pinHash || isLocked) return;
  isLocked = true;
  viewManager?.setOverlayVisible(true);
  viewManager?.emitSnapshot();
}

function applyMicaToWindow(win: BrowserWindow, enable: boolean): boolean {
  if (process.platform !== 'win32') return false;
  try {
    if (enable) {
      win.setBackgroundColor('#00000000');
      win.setBackgroundMaterial('mica');
      return true;
    }
    win.setBackgroundMaterial('none');
    const settings = store.getSettings();
    const isDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);
    win.setBackgroundColor(isDark ? '#111111' : '#EDEDED');
    return false;
  } catch {
    return false;
  }
}

function updateTray(): void {
  if (!tray || !mainWindow || mainWindow.isDestroyed()) return;
  tray.setContextMenu(
    buildTrayMenu(
      mainWindow,
      store,
      viewManager,
      () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          showMainWindow();
          lockMainApp();
        }
      },
      () => {
        isQuitting = true;
        app.quit();
      }
    )
  );
}

function createWindow(): void {
  store = new ConfigStore();
  migrateLegacySecret();
  const savedBounds = store.getWindowBounds();
  const settings = store.getSettings();
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);

  const iconPath = resolveAssetPath('icon.png');
  const appIcon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

  mainWindow = new BrowserWindow({
    width: savedBounds.width || 1320,
    height: savedBounds.height || 840,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 960,
    minHeight: 620,
    // macOS: keep native traffic lights inset into our title bar;
    // Windows/Linux keep the frameless custom chrome.
    frame: process.platform === 'darwin',
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 22 } }
      : {}),
    show: false,
    icon: appIcon,
    backgroundColor: isDark ? '#111111' : '#EDEDED',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (savedBounds.isMaximized) {
    mainWindow.maximize();
  }

  micaActive = applyMicaToWindow(mainWindow, settings.enableMica);
  isLocked = Boolean(settings.pinHash);

  viewManager = new ViewManager(
    mainWindow,
    store,
    () => ({
      isAlwaysOnTop: !mainWindow || mainWindow.isDestroyed() ? false : mainWindow.isAlwaysOnTop(),
      isLocked,
      micaActive,
      isMiniMode,
    }),
    () => updateTray()
  );
  void viewManager.autoCleanCacheIfHuge();
  if (isLocked) {
    viewManager.setOverlayVisible(true);
  }
  updateService = new UpdateService(mainWindow, () => {
    isQuitting = true;
  });

  idleLockTimer = setInterval(() => {
    const cur = store.getSettings();
    if (!cur.pinHash || cur.autoLockMinutes <= 0 || isLocked) return;
    if (powerMonitor.getSystemIdleTime() >= cur.autoLockMinutes * 60) {
      lockMainApp();
    }
  }, 30_000);

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || isMiniMode) return;
    const maximized = mainWindow.isMaximized();
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    store.setWindowBounds({ ...bounds, isMaximized: maximized });
  };

  mainWindow.on('resize', saveBounds);
  mainWindow.on('move', saveBounds);
  mainWindow.on('maximize', () => {
    saveBounds();
    viewManager.emitSnapshot();
  });
  mainWindow.on('unmaximize', () => {
    saveBounds();
    viewManager.emitSnapshot();
  });

  // Renderer crash recovery: reload the shell (account views are separate
  // WebContentsViews and keep their login state), capped to avoid loops.
  let rendererReloads = 0;
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit' || !mainWindow || mainWindow.isDestroyed()) return;
    if (rendererReloads >= 3) return;
    rendererReloads += 1;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.reload();
    }, 500);
  });
  mainWindow.webContents.on('did-finish-load', () => {
    rendererReloads = 0;
  });

  mainWindow.on('focus', () => viewManager?.onWindowShown());
  mainWindow.on('show', () => viewManager?.onWindowShown());
  mainWindow.on('restore', () => viewManager?.onWindowShown());

  // Close-to-tray vs quit (setting): hiding keeps every account view
  // alive in the tray/menu bar; quitting is always available from the
  // tray menu / Cmd+Q and restores the session on next launch.
  mainWindow.on('close', (event) => {
    if (!isQuitting && store.getSettings().minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
      viewManager?.onWindowHidden();
    }
  });
  // Optional: minimize button also hides to tray (default off: the
  // window minimizes to taskbar/Dock as usual, views keep running
  // per keepalive level either way).
  mainWindow.on('minimize', () => {
    if (!isQuitting && store.getSettings().minimizeButtonToTray) {
      mainWindow?.hide();
    }
    viewManager?.onWindowHidden();
  });
  mainWindow.on('hide', () => viewManager?.onWindowHidden());
  applyPowerSaveBlocker();

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    const activeId = store.getAll().activeAccountId;
    if (activeId) {
      void viewManager.activateAccount(activeId);
    }
    const split = store.getSplit();
    if (split.enabled && split.primaryId && split.secondaryId) {
      void viewManager.setSplitEnabled(true, split.secondaryId);
    }
    // Session restore: reopen accounts that were open at quit (with
    // their tabs); only fall back to generic prewarm when there is
    // no session to restore.
    if (!viewManager.restoreSession()) {
      viewManager.schedulePrewarm();
    }
    updateService.scheduleStartupCheck(settings.autoCheckUpdates);
    scheduleAutoSync();
  });

  // Tray icon
  // Menu-bar/tray icon at standard size: macOS 22pt (44px @2x asset),
  // Windows 16px (32px @2x). The old 64px asset rendered oversized.
  const isMac = process.platform === 'darwin';
  const trayFile = isMac ? 'tray-icon.png' : 'tray-icon-win.png';
  const trayPath = resolveAssetPath(trayFile);
  let trayImg = fs.existsSync(trayPath)
    ? nativeImage.createFromPath(trayPath)
    : appIcon ?? nativeImage.createEmpty();
  const trayPt = isMac ? 22 : 16;
  if (!trayImg.isEmpty()) {
    trayImg = trayImg.resize({ width: trayPt, height: trayPt, quality: 'best' });
  }
  tray = new Tray(trayImg);
  tray.setToolTip('AI Pro — 20+ AI 平台多账号工作台');
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible() && !mainWindow.isMinimized()
        && mainWindow.isFocused()) {
      mainWindow.hide();
      viewManager?.onWindowHidden();
    } else {
      showMainWindow();
    }
  });
  updateTray();

  if (process.platform === 'darwin') {
    const sendContext = (action: string) => () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('context:action', { action });
    };
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'AI Pro', submenu: [
        { role: 'about', label: '关于 AI Pro' },
        { label: '检查更新…', click: sendContext('check-updates') },
        { type: 'separator' },
        { label: '设置…', accelerator: 'Cmd+,', click: sendContext('open-settings') },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 AI Pro' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出 AI Pro' },
      ] },
      { label: '文件', submenu: [
        { label: '添加朋友…', accelerator: 'Cmd+N', click: sendContext('new-account') },
      ] },
      { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' },
        { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }] },
      { label: '窗口', submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { type: 'separator' },
        { role: 'front', label: '前置全部窗口' },
        { role: 'close', label: '关闭窗口' },
      ] },
    ]));
  }

  registerGlobalToggleShortcut(settings.globalShortcut);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (!app.isPackaged && !fs.existsSync(distIndex)) {
    void mainWindow.loadURL(devServerUrl);
  } else if (!app.isPackaged && process.argv.includes('--dev')) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(distIndex);
  }
}


// ---------------------------------------------------------- NAS sync
// Two transports, one envelope/payload (src/lib/syncPayload.ts):
//  - WebDAV: ai-pro-sync.enc.json under the configured base (fnOS preset
//    host yuanyiwei.top, port 5005 / 5006 HTTPS); old desktop file
//    ai-pro-config.encrypted.json is read as a fallback.
//  - AI Pro NAS service (fnOS .fpk): GET /health, PUT/GET /sync,
//    optional Bearer token. Preset http://yuanyiwei.top:18787.
// Passwords/tokens are stored only via Electron safeStorage.

function encryptSecret(plain: string): string | null {
  try {
    if (!safeStorage.isEncryptionAvailable()) return null;
    return safeStorage.encryptString(plain).toString('base64');
  } catch {
    return null;
  }
}

function decryptSecret(enc: string | undefined): string {
  if (!enc) return '';
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'));
  } catch {
    return '';
  }
}

function storedWebdavPassword(): string {
  const settings = store.getSettings();
  return decryptSecret(settings.webdavPasswordEnc) || settings.webdavPassword || '';
}

function storedSyncPassword(): string {
  return decryptSecret(store.getSettings().syncPasswordEnc);
}

/** Move a legacy plaintext WebDAV password into safeStorage. */
function migrateLegacySecret(): void {
  const settings = store.getSettings();
  if (settings.webdavPassword && !settings.webdavPasswordEnc) {
    const enc = encryptSecret(settings.webdavPassword);
    if (enc) {
      store.updateSettings({ webdavPasswordEnc: enc, webdavPassword: '' });
    }
  }
}

function effectiveWebdavBase(): string {
  const settings = store.getSettings();
  const override = (settings.webdavUrl ?? '').trim();
  if (override) return override;
  const host = (settings.webdavHost ?? 'yuanyiwei.top').trim() || 'yuanyiwei.top';
  const port = settings.webdavPort || (settings.webdavHttps ? 5006 : 5005);
  const rawPath = (settings.webdavPath ?? '/').trim() || '/';
  const p = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return `${settings.webdavHttps ? 'https' : 'http'}://${host}:${port}${p}`;
}

function webdavFileUrl(fileName: string): string {
  const base = effectiveWebdavBase();
  if (/\.json$/i.test(base)) return base;
  return `${base.replace(/\/+$/, '')}/${fileName}`;
}

interface SyncHttpResult {
  ok: boolean;
  status: number;
  text?: string;
  error?: string;
}

async function syncHttp(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: string
): Promise<SyncHttpResult> {
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, status: 0, error: '同步地址需以 http(s):// 开头' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      signal: controller.signal,
    });
    const text = method === 'GET' ? await res.text() : undefined;
    return {
      ok: res.ok,
      status: res.status,
      text,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : '同步请求失败',
    };
  } finally {
    clearTimeout(timer);
  }
}

function webdavHeaders(): Record<string, string> {
  const settings = store.getSettings();
  const auth = Buffer.from(
    `${settings.webdavUser ?? ''}:${storedWebdavPassword()}`,
    'utf-8'
  ).toString('base64');
  return { Authorization: `Basic ${auth}`, Depth: '0' };
}

function nasServiceBase(): string {
  return (store.getSettings().nasServiceUrl ?? 'http://yuanyiwei.top:18787')
    .trim()
    .replace(/\/+$/, '');
}

function nasHeaders(): Record<string, string> {
  const token = decryptSecret(store.getSettings().nasTokenEnc);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isNasServiceMode(): boolean {
  return store.getSettings().syncMode === 'nas-service';
}

async function syncTestConnection(): Promise<{ ok: boolean; error?: string }> {
  if (isNasServiceMode()) {
    const res = await syncHttp(`${nasServiceBase()}/health`, 'GET', nasHeaders());
    return res.ok
      ? { ok: true }
      : { ok: false, error: res.error || 'NAS 服务连接失败' };
  }
  const res = await syncHttp(
    webdavFileUrl('ai-pro-sync.enc.json'), 'PROPFIND', webdavHeaders()
  );
  // 404 = reachable + authorized, sync file just not uploaded yet.
  if (res.ok || res.status === 404 || res.status === 207) return { ok: true };
  return { ok: false, error: res.error || '连接失败' };
}

/** Fetch remote envelope; WebDAV falls back to the legacy desktop file. */
async function syncFetchRemote(): Promise<SyncHttpResult & { legacy?: boolean }> {
  if (isNasServiceMode()) {
    return syncHttp(`${nasServiceBase()}/sync`, 'GET', nasHeaders());
  }
  const res = await syncHttp(
    webdavFileUrl('ai-pro-sync.enc.json'), 'GET', webdavHeaders()
  );
  if (res.status === 404 && !/\.json$/i.test(effectiveWebdavBase())) {
    const legacy = await syncHttp(
      webdavFileUrl('ai-pro-config.encrypted.json'), 'GET', webdavHeaders()
    );
    if (legacy.ok && legacy.text) return { ...legacy, legacy: true };
  }
  return res;
}

async function syncPutRemote(blob: string): Promise<SyncHttpResult> {
  if (isNasServiceMode()) {
    return syncHttp(`${nasServiceBase()}/sync`, 'PUT', nasHeaders(), blob);
  }
  return syncHttp(
    webdavFileUrl('ai-pro-sync.enc.json'), 'PUT', webdavHeaders(), blob
  );
}

function resolveSyncPassword(input: string): { password: string; error?: string } {
  const provided = (input ?? '').trim();
  if (provided) {
    if (provided.length < 8) return { password: '', error: '同步密码至少 8 位' };
    const enc = encryptSecret(provided);
    if (enc) store.updateSettings({ syncPasswordEnc: enc });
    return { password: provided };
  }
  const stored = storedSyncPassword();
  if (!stored) return { password: '', error: '请填写同步密码（至少 8 位）' };
  return { password: stored };
}

function parseRemotePayload(
  text: string,
  password: string,
  legacy?: boolean
): SyncPayload {
  if (!legacy && isSyncEnvelope(text)) {
    return parseSyncPayload(decryptSyncJson(text, password));
  }
  // Legacy desktop envelope (scrypt) or a legacy file in either slot.
  return legacyConfigToSyncPayload(decryptConfigJson(text, password));
}

async function syncUp(passwordInput: string, force: boolean): Promise<SyncResult> {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  try {
    if (!force) {
      const remote = await syncFetchRemote();
      if (remote.ok && remote.text) {
        let remotePayload: SyncPayload | null = null;
        try {
          remotePayload = parseRemotePayload(remote.text, password, remote.legacy);
        } catch {
          return {
            ok: false, conflict: true,
            error: '远端已有同步文件但无法用当前同步密码解密，覆盖将丢失远端数据',
          };
        }
        const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
        if (remotePayload.updatedAt > lastSyncAt) {
          return {
            ok: false, conflict: true,
            remoteUpdatedAt: remotePayload.updatedAt,
            localUpdatedAt: store.getDataUpdatedAt(),
            remoteDevice: remotePayload.device,
            error: '远端同步数据比本机上次同步更新，覆盖上传将以本机为准',
          };
        }
      }
    }
    // Login-state sessions for opted-in accounts only (encrypted in
    // the same envelope; master gate inside collectSyncedSessions).
    const sessions = viewManager
      ? await viewManager.collectSyncedSessions() : [];
    const payload = buildSyncPayload({
      accounts: store.getAccounts(),
      prompts: store.getPrompts(),
      notes: store.getNotes(),
      settings: store.getSettings(),
      device: process.platform === 'darwin' ? 'macos' : 'windows',
      updatedAt: Math.max(Date.now(), store.getDataUpdatedAt()),
      sessions,
    });
    const blob = encryptSyncJson(JSON.stringify(payload), password);
    const res = await syncPutRemote(blob);
    if (!res.ok) return { ok: false, error: res.error || '上传失败' };
    store.updateSettings({ lastSyncAt: payload.updatedAt, lastSyncError: '' });
    viewManager?.markSessionsSynced(sessions.map((x) => x.accountId));
    viewManager?.emitSnapshot();
    return {
      ok: true,
      count: payload.accounts.length,
      sessionsExported: sessions.length,
      sessionNames: sessions.map(
        (x) => store.getAccount(x.accountId)?.name ?? x.accountId
      ),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '同步上传失败' };
  }
}

async function syncDown(passwordInput: string, force: boolean): Promise<SyncResult> {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  const remote = await syncFetchRemote();
  if (!remote.ok || !remote.text) {
    return {
      ok: false,
      error: remote.status === 404
        ? '远端还没有同步文件，请先在另一台设备上传'
        : remote.error || '下载失败',
    };
  }
  let payload: SyncPayload;
  try {
    payload = parseRemotePayload(remote.text, password, remote.legacy);
  } catch {
    return { ok: false, error: '解密失败：同步密码错误或远端文件已损坏' };
  }
  const localUpdatedAt = store.getDataUpdatedAt();
  const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
  if (!force && localUpdatedAt > payload.updatedAt && localUpdatedAt > lastSyncAt) {
    return {
      ok: false, conflict: true,
      remoteUpdatedAt: payload.updatedAt,
      localUpdatedAt,
      remoteDevice: payload.device,
      error: '本机数据比远端更新，下载合并前请确认',
    };
  }
  const merged = store.applySyncPayload(payload);
  // Apply opted-in login-state sessions (newer-wins inside); notify
  // in-app via lastSyncNotice + system notification when unfocused.
  const sessionResult = viewManager
    ? await viewManager.applySyncedSessions(payload.sessions)
    : { applied: [] as string[], skipped: 0, cookies: 0 };
  const notice = sessionResult.applied.length > 0
    ? `已同步登录状态：${sessionResult.applied.join('、')}（${new Date().toLocaleString('zh-CN')}，打开即已登录）`
    : '';
  store.updateSettings({
    lastSyncAt: Math.max(payload.updatedAt, lastSyncAt),
    lastSyncError: '',
    ...(notice ? { lastSyncNotice: notice } : {}),
  });
  if (notice && mainWindow && !mainWindow.isFocused()
      && Notification.isSupported()) {
    new Notification({ title: 'AI Pro 登录状态已同步', body: notice }).show();
  }
  const nextActive = store.getAll().activeAccountId;
  if (nextActive) void viewManager.activateAccount(nextActive);
  else viewManager.emitSnapshot();
  return {
    ok: true,
    count: merged.count,
    added: merged.added,
    sessionsApplied: sessionResult.applied.length,
    sessionsSkipped: sessionResult.skipped,
    sessionNames: sessionResult.applied,
  };
}

let autoSyncTimer: NodeJS.Timeout | null = null;
let autoSyncRunning = false;

/** Auto-sync: download-merge when remote is newer, else upload local. */
async function runAutoSync(): Promise<void> {
  const settings = store.getSettings();
  if (!settings.webdavAutoSync || autoSyncRunning) return;
  if (!storedSyncPassword()) return;
  if (!isNasServiceMode() && !storedWebdavPassword() && !settings.webdavUser) return;
  autoSyncRunning = true;
  try {
    const remote = await syncFetchRemote();
    const lastSyncAt = settings.lastSyncAt ?? 0;
    let remoteUpdatedAt = 0;
    if (remote.ok && remote.text) {
      try {
        remoteUpdatedAt = parseRemotePayload(
          remote.text, storedSyncPassword(), remote.legacy
        ).updatedAt;
      } catch {
        store.updateSettings({ lastSyncError: '自动同步：远端文件解密失败' });
        return;
      }
    }
    if (remoteUpdatedAt > lastSyncAt && remoteUpdatedAt > store.getDataUpdatedAt()) {
      const res = await syncDown('', true);
      if (!res.ok) store.updateSettings({ lastSyncError: `自动同步下载失败：${res.error ?? ''}` });
    } else if (store.getDataUpdatedAt() > lastSyncAt) {
      const res = await syncUp('', true);
      if (!res.ok) store.updateSettings({ lastSyncError: `自动同步上传失败：${res.error ?? ''}` });
    }
  } catch (err) {
    store.updateSettings({
      lastSyncError: `自动同步失败：${err instanceof Error ? err.message : '未知错误'}`,
    });
  } finally {
    autoSyncRunning = false;
    viewManager?.emitSnapshot();
  }
}

function scheduleAutoSync(): void {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  setTimeout(() => void runAutoSync(), 20_000);
  autoSyncTimer = setInterval(() => void runAutoSync(), 30 * 60_000);
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-snapshot', () => viewManager.getSnapshot());

  ipcMain.handle('account:create', (_e, draft: AccountDraft) =>
    viewManager.createAccount(draft)
  );
  ipcMain.handle('account:update', (_e, id: string, patch: Partial<Account>) =>
    viewManager.updateAccount(id, patch)
  );
  ipcMain.handle('account:delete', (_e, id: string) =>
    viewManager.deleteAccount(id)
  );
  ipcMain.handle('account:reorder', (_e, orderedIds: string[]) =>
    viewManager.reorderAccounts(orderedIds)
  );
  ipcMain.handle('account:activate', (_e, id: string, pane?: 'primary' | 'secondary') =>
    viewManager.activateAccount(id, pane)
  );
  ipcMain.handle('account:hibernate', (_e, id: string) =>
    viewManager.hibernateAccount(id)
  );
  ipcMain.handle('account:hibernate-inactive', () =>
    viewManager.hibernateInactive()
  );
  ipcMain.handle('account:clear-session', (_e, id: string) =>
    viewManager.clearAccountSession(id)
  );
  ipcMain.handle('account:sync-profile', (_e, accountId: string, resetCustom?: boolean) =>
    viewManager.syncAccountProfile(accountId, true, Boolean(resetCustom))
  );
  ipcMain.handle(
    'account:import-cookies',
    (_e, accountId: string, cookieHeader: string) =>
      viewManager.importAccountCookies(accountId, cookieHeader)
  );

  ipcMain.handle('split:set-enabled', (_e, enabled: boolean, secondaryId?: string | null) =>
    viewManager.setSplitEnabled(enabled, secondaryId)
  );
  ipcMain.handle('split:set-focused-pane', (_e, pane: 'primary' | 'secondary') =>
    viewManager.setFocusedPane(pane)
  );
  ipcMain.handle('split:set-ratio', (_e, ratio: number) =>
    viewManager.setSplitRatio(ratio)
  );

  ipcMain.on('stage:set-bounds', (_e, bounds: StageBounds) =>
    viewManager.setStageBounds(bounds)
  );
  ipcMain.on('stage:set-overlay-visible', (_e, visible: boolean) =>
    viewManager.setOverlayVisible(visible || isLocked)
  );
  ipcMain.handle('stage:capture-snapshot', () => viewManager.captureStageSnapshot());

  ipcMain.handle('tab:create', (_e, accountId?: string, url?: string) =>
    viewManager.createTab(accountId, url)
  );
  ipcMain.handle('tab:switch', (_e, accountId: string, tabId: string) =>
    viewManager.switchTab(accountId, tabId)
  );
  ipcMain.handle('tab:close', (_e, accountId: string, tabId: string) =>
    viewManager.closeTab(accountId, tabId)
  );

  ipcMain.handle('window:toggle-always-on-top', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    viewManager.emitSnapshot();
    return next;
  });
  ipcMain.handle('window:toggle-mini', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (!isMiniMode) {
      const wasMaximized = mainWindow.isMaximized();
      const normalBounds = wasMaximized
        ? mainWindow.getNormalBounds()
        : mainWindow.getBounds();
      const split = store.getSplit();
      preMiniState = {
        bounds: normalBounds,
        isMaximized: wasMaximized,
        alwaysOnTop: mainWindow.isAlwaysOnTop(),
        splitEnabled: split.enabled,
        splitSecondaryId: split.secondaryId,
      };
      if (wasMaximized) mainWindow.unmaximize();
      if (split.enabled) {
        await viewManager.setSplitEnabled(false);
      }
      const display = screen.getDisplayMatching(normalBounds);
      const wa = display.workArea;
      const miniW = Math.min(420, wa.width - 24);
      const miniH = Math.min(680, wa.height - 24);
      const miniX = wa.x + wa.width - miniW - 18;
      const miniY = wa.y + Math.round((wa.height - miniH) / 2);

      isMiniMode = true;
      mainWindow.setMinimumSize(360, 500);
      mainWindow.setBounds({ x: miniX, y: miniY, width: miniW, height: miniH });
      mainWindow.setAlwaysOnTop(true);
      viewManager.emitSnapshot();
      return true;
    }

    isMiniMode = false;
    const saved = preMiniState;
    preMiniState = null;
    mainWindow.setMinimumSize(960, 620);
    if (saved) {
      mainWindow.setAlwaysOnTop(saved.alwaysOnTop);
      mainWindow.setBounds(saved.bounds);
      if (saved.isMaximized) mainWindow.maximize();
      if (saved.splitEnabled) {
        await viewManager.setSplitEnabled(true, saved.splitSecondaryId);
      }
    } else {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setSize(1320, 840);
    }
    viewManager.emitSnapshot();
    return false;
  });
  ipcMain.handle('theater:extract-reply', (_e, accountId: string) =>
    viewManager.theaterExtractLastReply(accountId)
  );
  ipcMain.handle(
    'theater:send-text',
    (_e, accountId: string, text: string, autoSend: boolean) =>
      viewManager.theaterSendText(accountId, text, autoSend)
  );
  ipcMain.handle('theater:new-side-chat', (_e, accountId: string) =>
    viewManager.theaterNewSideChat(accountId)
  );
  ipcMain.handle('extensions:add', (_e, draft: SharedExtensionDraft) =>
    viewManager.addExtension(draft)
  );
  ipcMain.handle(
    'extensions:update',
    (_e, id: string, patch: Partial<SharedExtension>) =>
      viewManager.updateExtension(id, patch)
  );
  ipcMain.handle('extensions:delete', (_e, id: string) =>
    viewManager.deleteExtension(id)
  );
  ipcMain.handle('extensions:audit', (_e, accountId: string) =>
    viewManager.auditAccountExtensions(accountId)
  );
  ipcMain.handle('extensions:import-reply', (_e, accountId: string) =>
    viewManager.importExtensionsFromReply(accountId)
  );
  ipcMain.handle(
    'extensions:sync',
    (_e, extensionId: string, targetAccountId: string) =>
      viewManager.syncExtensionToAccount(extensionId, targetAccountId)
  );
  ipcMain.handle(
    'extensions:sync-all',
    (_e, targetAccountId: string, kind?: 'all' | 'mcp' | 'skill') =>
      viewManager.syncAllExtensionsToAccount(targetAccountId, kind)
  );
  ipcMain.handle('account:popout', (_e, accountId: string) =>
    viewManager.popOutAccount(accountId)
  );
  ipcMain.handle(
    'account:set-cooldown',
    (_e, accountId: string, minutes: number | null, label?: string) =>
      viewManager.setAccountCooldown(accountId, minutes, label)
  );

  ipcMain.handle('proxy:test', (_e, proxyUrl: string) => testProxy(proxyUrl));
  ipcMain.handle('account:check-login-status', () => viewManager.checkAllLoginStatus());
  ipcMain.handle('notes:add', (_e, draft: NoteDraft) => viewManager.addNote(draft));
  ipcMain.handle('notes:update', (_e, id: string, patch: Partial<NoteItem>) =>
    viewManager.updateNote(id, patch)
  );
  ipcMain.handle('notes:delete', (_e, id: string) => viewManager.deleteNote(id));
  ipcMain.handle('storage:usage', () => viewManager.getStorageUsage());
  ipcMain.handle('storage:clear-cache', () => viewManager.clearAllCaches());
  ipcMain.handle('proxy:fetch-subscription', async (_e, url: string) => {
    const trimmed = (url ?? '').trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      return { ok: false, error: '订阅地址需以 http(s):// 开头' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(trimmed, {
        headers: { 'User-Agent': 'clash.meta' },
        signal: controller.signal,
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const text = await res.text();
      if (text.length > 2_000_000) return { ok: false, error: '订阅内容过大（>2MB）' };
      return { ok: true, text };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '订阅拉取失败' };
    } finally {
      clearTimeout(timer);
    }
  });
  ipcMain.handle('webdav:test', () => syncTestConnection());
  ipcMain.handle('webdav:sync-up', (_e, syncPassword: string, force?: boolean) =>
    syncUp(syncPassword ?? '', Boolean(force))
  );
  ipcMain.handle('webdav:sync-down', (_e, syncPassword: string, force?: boolean) =>
    syncDown(syncPassword ?? '', Boolean(force))
  );
  ipcMain.handle('prompts:save', (_e, prompts: PromptTemplate[]) => {
    store.savePrompts(Array.isArray(prompts) ? prompts : []);
    viewManager.emitSnapshot();
  });
  ipcMain.on('account:page-activity', (event) => {
    viewManager?.handlePageActivity(event.sender.id);
  });

  ipcMain.handle('privacy:set-pin', (_e, pin: string) => {
    const clean = pin.trim();
    if (!clean) return;
    store.updateSettings({ pinHash: hashPin(clean) });
    viewManager.emitSnapshot();
  });
  ipcMain.handle('privacy:clear-pin', () => {
    isLocked = false;
    store.updateSettings({ pinHash: '' });
    viewManager.setOverlayVisible(false);
    viewManager.emitSnapshot();
  });
  ipcMain.on('privacy:lock', () => lockMainApp());
  ipcMain.handle('privacy:unlock', (_e, pin: string) => {
    const ok = verifyPin(pin.trim(), store.getSettings().pinHash);
    if (ok) {
      isLocked = false;
      viewManager.setOverlayVisible(false);
      viewManager.emitSnapshot();
    }
    return ok;
  });

  ipcMain.handle('env:backup', () =>
    mainWindow ? backupEnvironment(mainWindow) : { ok: false, error: '窗口未就绪' }
  );
  ipcMain.handle('env:restore', () =>
    mainWindow ? restoreEnvironment(mainWindow) : { ok: false, error: '窗口未就绪' }
  );

  ipcMain.on('nav:back', (_e, accountId?: string) => viewManager.goBack(accountId));
  ipcMain.on('nav:forward', (_e, accountId?: string) => viewManager.goForward(accountId));
  ipcMain.on('nav:reload', (_e, accountId?: string, ignoreCache?: boolean) =>
    viewManager.reload(accountId, Boolean(ignoreCache))
  );
  ipcMain.on('nav:goto', (_e, url: string, accountId?: string) =>
    viewManager.navigate(url, accountId)
  );
  ipcMain.on('view:zoom', (_e, mode: 'in' | 'out' | 'reset', accountId?: string) =>
    viewManager.setZoom(mode, accountId)
  );
  ipcMain.on('view:toggle-mute', (_e, accountId?: string) =>
    viewManager.toggleMute(accountId)
  );
  ipcMain.on('view:devtools', (_e, accountId?: string) =>
    viewManager.openDevTools(accountId)
  );

  ipcMain.on(
    'view:find',
    (_e, text: string, options?: { forward?: boolean; findNext?: boolean }) =>
      viewManager.findInPage(text, options)
  );
  ipcMain.on('view:stop-find', () => viewManager.stopFindInPage());

  ipcMain.handle('settings:update', async (_e, rawPatch: Partial<AppSettings>) => {
    const patch: Partial<AppSettings> = { ...rawPatch };
    // Secrets go to safeStorage only; blank means "keep stored".
    if (typeof patch.webdavPassword === 'string') {
      if (patch.webdavPassword) {
        const enc = encryptSecret(patch.webdavPassword);
        if (!enc) return { ok: false, error: '系统安全存储不可用，未保存 WebDAV 密码' };
        patch.webdavPasswordEnc = enc;
      }
      patch.webdavPassword = '';
    }
    if (typeof patch.nasToken === 'string') {
      if (patch.nasToken) {
        const enc = encryptSecret(patch.nasToken);
        if (!enc) return { ok: false, error: '系统安全存储不可用，未保存 NAS 令牌' };
        patch.nasTokenEnc = enc;
      }
      delete patch.nasToken;
    }
    if (!rawPatch.webdavPassword) delete patch.webdavPasswordEnc;
    delete patch.syncPasswordEnc;
    if (!rawPatch.nasToken) delete patch.nasTokenEnc;
    const prev = store.getSettings();
    const next = store.updateSettings(patch);
    if (patch.webdavAutoSync) void runAutoSync();

    if (typeof patch.globalShortcut === 'string' && patch.globalShortcut !== prev.globalShortcut) {
      const ok = registerGlobalToggleShortcut(patch.globalShortcut);
      if (!ok) {
        store.updateSettings({ globalShortcut: prev.globalShortcut });
        registerGlobalToggleShortcut(prev.globalShortcut);
        viewManager.emitSnapshot();
        return { ok: false, error: '全局快捷键注册失败，可能已被其他应用占用' };
      }
    }

    if (typeof patch.enableMica === 'boolean' && mainWindow && !mainWindow.isDestroyed()) {
      micaActive = applyMicaToWindow(mainWindow, patch.enableMica);
    }

    await viewManager.applyGlobalSettings(prev, next);
    applyPowerSaveBlocker();
    return { ok: true };
  });

  ipcMain.handle('config:export', () => store.exportConfig());
  ipcMain.handle('config:export-encrypted', (_e, password: string) =>
    encryptConfigJson(store.exportConfig(), password)
  );
  ipcMain.handle(
    'config:import-encrypted',
    (_e, jsonText: string, password: string) => {
      try {
        const plain = decryptConfigJson(jsonText, password);
        const res = store.importConfig(plain);
        if (res.ok) {
          const nextActive = store.getAll().activeAccountId;
          if (nextActive) void viewManager.activateAccount(nextActive);
          else viewManager.emitSnapshot();
        }
        return res;
      } catch {
        return { ok: false, error: '解密失败：密码错误或文件已损坏' };
      }
    }
  );
  ipcMain.handle('config:import', (_e, jsonText: string) => {
    const res = store.importConfig(jsonText);
    if (res.ok) {
      const nextActive = store.getAll().activeAccountId;
      if (nextActive) {
        void viewManager.activateAccount(nextActive);
      } else {
        viewManager.emitSnapshot();
      }
    }
    return res;
  });

  ipcMain.handle('update:get-state', () => updateService.getState());
  ipcMain.handle('update:check', () => updateService.checkForUpdates(false));
  ipcMain.handle('update:download', () => updateService.downloadUpdate());
  ipcMain.on('update:install', () => updateService.installUpdate());
  ipcMain.on('update:open-releases', (_e, url?: string) =>
    updateService.openReleasesPage(url)
  );

  ipcMain.on('context:account', (_e, accountId: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      showAccountContextMenu(mainWindow, store, viewManager, accountId);
    }
  });

  ipcMain.on('download:open', (_e, savePath: string) => {
    if (savePath) void shell.openPath(savePath);
  });
  ipcMain.on('download:show', (_e, savePath: string) => {
    if (savePath) shell.showItemInFolder(savePath);
  });

  // ---------------------------------------------------------- toolbox
  ipcMain.handle('toolbox:extract-page', (_e, accountId?: string) =>
    viewManager.extractPage(accountId)
  );
  ipcMain.handle('toolbox:capture-png', async (_e, accountId?: string) => {
    const png = await viewManager.captureAccountPng(accountId);
    if (!png || !mainWindow) return { ok: false, error: '截图失败：页面未就绪' };
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `ai-pro-screenshot-${stamp}.png`,
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消' };
    fs.writeFileSync(res.filePath, png);
    return { ok: true, path: res.filePath };
  });
  ipcMain.handle('toolbox:save-text', async (_e, defaultName: string, content: string) => {
    if (!mainWindow) return { ok: false, error: '窗口未就绪' };
    const ext = defaultName.split('.').pop() || 'txt';
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消' };
    fs.writeFileSync(res.filePath, content, 'utf-8');
    return { ok: true, path: res.filePath };
  });
  ipcMain.handle('toolbox:ping-hosts', async (_e, hosts: string[]) => {
    const unique = [...new Set((hosts ?? []).filter((h) => /^[a-z0-9.-]+$/i.test(h)))].slice(0, 24);
    return Promise.all(
      unique.map(async (host) => {
        const started = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(`https://${host}/`, {
            method: 'HEAD',
            signal: controller.signal,
            redirect: 'manual',
          });
          return { host, ok: true, latencyMs: Date.now() - started, status: res.status };
        } catch (err) {
          return {
            host,
            ok: false,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : '请求失败',
          };
        } finally {
          clearTimeout(timer);
        }
      })
    );
  });
  ipcMain.handle('toolbox:account-storage', () => viewManager.accountStorage());
  ipcMain.handle('toolbox:clear-account-cache', (_e, accountId: string) =>
    viewManager.clearAccountCache(accountId)
  );
  ipcMain.handle('toolbox:get-auto-start', () => {
    try { return app.getLoginItemSettings().openAtLogin; } catch { return false; }
  });
  ipcMain.handle('toolbox:set-auto-start', (_e, enabled: boolean) => {
    try {
      app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: false });
      return app.getLoginItemSettings().openAtLogin;
    } catch {
      return false;
    }
  });
  ipcMain.on('toolbox:open-external', (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });
  ipcMain.on('toolbox:clipboard-write', (_e, text: string) => clipboard.writeText(text ?? ''));
  const autoBackupDir = () => path.join(app.getPath('userData'), 'auto-backups');
  ipcMain.handle('toolbox:auto-backup-now', () => {
    try {
      const dir = autoBackupDir();
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const file = path.join(dir, `ai-pro-config-${stamp}.json`);
      fs.writeFileSync(file, store.exportConfig(), 'utf-8');
      // keep newest 7
      const files = fs.readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => ({ f, at: fs.statSync(path.join(dir, f)).mtimeMs }))
        .sort((a, b) => b.at - a.at);
      for (const old of files.slice(7)) fs.unlinkSync(path.join(dir, old.f));
      return { ok: true, path: file };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '自动备份失败' };
    }
  });
  ipcMain.handle('toolbox:list-auto-backups', () => {
    try {
      const dir = autoBackupDir();
      if (!fs.existsSync(dir)) return [];
      return fs.readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          const full = path.join(dir, f);
          const st = fs.statSync(full);
          return { name: f, path: full, at: st.mtimeMs, size: st.size };
        })
        .sort((a, b) => b.at - a.at);
    } catch {
      return [];
    }
  });
  ipcMain.handle('toolbox:restore-auto-backup', (_e, filePath: string) => {
    try {
      const dir = autoBackupDir();
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(path.resolve(dir) + path.sep)) {
        return { ok: false, error: '只能恢复自动备份目录内的文件' };
      }
      const res = store.importConfig(fs.readFileSync(resolved, 'utf-8'));
      if (res.ok) {
        const nextActive = store.getAll().activeAccountId;
        if (nextActive) void viewManager.activateAccount(nextActive);
        else viewManager.emitSnapshot();
      }
      return res;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '恢复失败' };
    }
  });

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());
  // macOS Dock click while hidden in menu bar / minimized.
  app.on('activate', () => {
    if (mainWindow && !mainWindow.isDestroyed()) showMainWindow();
  });
  app.whenReady().then(() => {
    registerIpcHandlers();
    createWindow();
  });

  let cacheClearedOnQuit = false;
  app.on('before-quit', (event) => {
    // Persist open accounts/tabs for session restore before anything
    // tears views down.
    viewManager?.flushSession();
    // Minimal cache: clear HTTP/code caches on exit (login kept).
    if (!cacheClearedOnQuit && store?.getSettings().minimalCache !== false && viewManager) {
      event.preventDefault();
      cacheClearedOnQuit = true;
      const timeout = new Promise<void>((r) => setTimeout(r, 3000));
      void Promise.race([viewManager.clearAllCaches(), timeout]).finally(() => app.quit());
      return;
    }
    isQuitting = true;
    if (powerBlockerId !== null) {
      try {
        if (powerSaveBlocker.isStarted(powerBlockerId)) {
          powerSaveBlocker.stop(powerBlockerId);
        }
      } catch { /* ignore */ }
      powerBlockerId = null;
    }
    globalShortcut.unregisterAll();
    if (idleLockTimer) {
      clearInterval(idleLockTimer);
      idleLockTimer = null;
    }
    if (autoSyncTimer) clearInterval(autoSyncTimer);
    updateService?.dispose();
    viewManager?.dispose();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
