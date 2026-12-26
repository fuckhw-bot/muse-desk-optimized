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
  session,
  shell,
} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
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
  hashPin,
  restoreEnvironment,
  verifyPin,
} from './privacy';
import { testProxy } from './proxyTest';
import {
  setPreProxyResolver,
  type PreProxyEndpoint,
} from './proxyBridge';
import {
  decryptConfigJsonAsync,
  decryptSyncJsonAsync,
  encryptSyncJsonAsync,
  isSyncEnvelope,
} from './configCrypto';
import {
  buildSyncPayload,
  encodeSyncStatus,
  friendlySyncError,
  normalizeNasAddress,
  isRetryableSyncStatus,
  legacyConfigToSyncPayload,
  mergeSyncSessions,
  parseSyncPayload,
  parseSyncStatus,
  planAutoSync,
  syncRetryDelayMs,
  tryParseSyncPayload,
  webdavAncestorDirUrls,
  type SyncPayload,
  type SyncStatusInfo,
} from '../src/lib/syncPayload';
import type { PromptTemplate } from '../src/lib/features';
import { isSafeExternalUrl } from '../src/lib/googleBlock';
import { ConfigStore } from './store';
import {
  classifyMaamInput,
  decryptMaamBundle,
  isMaamEnvelope,
  mapMaamPayload,
  parseMaamPlain,
  type MaamImportSummary,
} from './maamImport';
import { UpdateService } from './updater';
import {
  BrowserBridge,
  identityCodec,
  type SecretCodec,
} from './browserBridge';
import { ImChannelStore } from './imChannel';
import type { ImChannelDraft } from '../src/types';
import { ViewManager } from './viewManager';
import {
  normalizeKeepAliveLevel,
  powerBlockerType,
  type PowerBlockerType,
} from '../src/lib/keepAlive';

// Renamed to AI Pro in 1.6.0. Pin userData to the legacy MuseDesk folder so
// existing accounts/partitions are kept after the productName change.
app.setName('AI Pro');
// Last-resort logging: an unhandled rejection in main must be visible
// in logs instead of silently killing sync/update timers.
process.on('unhandledRejection', (reason) => {
  console.error('[main] unhandledRejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[main] uncaughtException:', err);
});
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
let browserBridge: BrowserBridge;
let imChannels: ImChannelStore;
let idleLockTimer: NodeJS.Timeout | null = null;
let isQuitting = false;
let isLocked = false;
let unlockFailures = 0;
let unlockLockedUntil = 0;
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
let powerBlockerApplied: PowerBlockerType | null = null;

/**
 * Power blocker policy (lib/keepAlive powerBlockerType):
 *  - preventSleep （防止系统休眠）: 'prevent-display-sleep' keeps the
 *    display + system awake so background accounts stay online.
 *  - else 强 keepalive: 'prevent-app-suspension' stops macOS App Nap /
 *    Windows app suspension; the display may still sleep.
 *  - else no blocker (system may sleep/suspend: battery-friendly).
 * A type change stops the old blocker before starting the new one.
 * This never blocks lid-close/shutdown chosen by the user.
 * Called at window creation and after every settings:update.
 */
function applyPowerSaveBlocker(): void {
  const settings = store?.getSettings();
  const level = normalizeKeepAliveLevel(settings?.keepAliveLevel);
  const want = powerBlockerType({
    keepAliveLevel: level,
    preventSleep: settings?.preventSleep,
  });
  try {
    const running = powerBlockerId !== null
      && powerSaveBlocker.isStarted(powerBlockerId);
    if (want !== powerBlockerApplied || (want !== null && !running)) {
      if (running && powerBlockerId !== null) {
        powerSaveBlocker.stop(powerBlockerId);
      }
      powerBlockerId = null;
      powerBlockerApplied = null;
      if (want !== null) {
        powerBlockerId = powerSaveBlocker.start(want);
        powerBlockerApplied = want;
      }
    }
  } catch {
    powerBlockerId = null;
    powerBlockerApplied = null;
    /* platform without blocker: degrade silently */
  }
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
  // Popout windows show account pages outside the main window overlay.
  viewManager?.setPopoutsVisible(false);
  viewManager?.emitSnapshot();
  updateTray();
}

function unlockMainApp(): void {
  isLocked = false;
  unlockFailures = 0;
  unlockLockedUntil = 0;
  viewManager?.setOverlayVisible(false);
  viewManager?.setPopoutsVisible(true);
  viewManager?.emitSnapshot();
  updateTray();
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
  const unread = viewManager?.totalUnread() ?? 0;
  tray.setToolTip(unread > 0
    ? `AI Pro — ${unread > 99 ? '99+' : unread} 条新回复`
    : 'AI Pro — AI 与社交平台多账号工作台');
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
      },
      isLocked
    )
  );
}

/** safeStorage-backed codec for bridge/IM secrets (local-file fallback). */
function channelSecretCodec(): SecretCodec {
  let available = false;
  try {
    available = safeStorage.isEncryptionAvailable();
  } catch {
    available = false;
  }
  if (!available) return identityCodec;
  return {
    available: true,
    encrypt: (plain) => `enc:${encryptSecret(plain) ?? ''}`,
    decrypt: (stored) => {
      if (stored.startsWith('enc:')) return decryptSecret(stored.slice(4)) || null;
      return identityCodec.decrypt(stored);
    },
  };
}

function createWindow(): void {
  store = new ConfigStore();
  // Extension channel: local-only stores, outside synced config.
  const codec = channelSecretCodec();
  browserBridge = new BrowserBridge(app.getPath('userData'), codec, () =>
    store.getAccounts().map((a) => ({ id: a.id, name: a.name, platform: a.platform ?? 'custom' }))
  );
  imChannels = new ImChannelStore(app.getPath('userData'), codec);
  void browserBridge.startIfEnabled();
  migrateLegacySecret();
  const savedBounds = store.getWindowBounds();
  const settings = store.getSettings();
  // App theme drives prefers-color-scheme in the shell and every embedded
  // page from first paint (ViewManager keeps it in sync on changes).
  nativeTheme.themeSource = settings.theme;
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);

  const iconPath = resolveAssetPath('icon.png');
  const appIcon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

  // Clamp saved bounds to a connected display: a monitor that was
  // unplugged must not strand the window off-screen forever.
  const clampBounds = () => {
    const width = Math.max(960, Math.min(3840, savedBounds.width || 1320));
    const height = Math.max(620, Math.min(2160, savedBounds.height || 840));
    if (typeof savedBounds.x !== 'number' || typeof savedBounds.y !== 'number') {
      return { width, height, x: undefined, y: undefined };
    }
    const display = screen.getDisplayMatching({
      x: savedBounds.x, y: savedBounds.y, width, height,
    });
    const area = display.workArea;
    const x = Math.min(Math.max(savedBounds.x, area.x - width + 120),
      area.x + area.width - 120);
    const y = Math.min(Math.max(savedBounds.y, area.y),
      area.y + area.height - 80);
    return { width, height, x, y };
  };
  const initialBounds = clampBounds();
  mainWindow = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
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
  // Cache hygiene is not startup-critical: keep it out of the
  // first-paint / session-restore burst.
  setTimeout(() => void viewManager?.autoCleanCacheIfHuge(), 25_000).unref?.();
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

  mainWindow.on('focus', () => { mainWindow?.flashFrame(false); viewManager?.onWindowShown(); });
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

  let mainShown = false;
  const showMainOnce = () => {
    if (mainShown) return;
    mainShown = true;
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
  };
  mainWindow.once('ready-to-show', showMainOnce);
  // If the shell fails to load, ready-to-show may never fire and the
  // app would run invisible in the tray. Show anyway after a grace
  // period / on load failure so the user sees (and can report) it.
  setTimeout(showMainOnce, 5000).unref?.();
  mainWindow.webContents.on('did-fail-load', (_e, _code, _desc, _url, isMainFrame) => {
    if (isMainFrame) showMainOnce();
  });

  // Tray icon (blue bubble, assets/icon.svg geometry rendered at
  // exact tray sizes: macOS 22pt + 44px @2x, Windows 16px + 32px @2x).
  // createFromPath picks up the @2x sibling as a retina
  // representation — do NOT resize() the loaded image, that drops
  // the @2x representation and the tray renders blurry/upscaled.
  // Only the 1024px app-icon fallback is resized down.
  // Guard against a second createWindow() (macOS activate) leaking
  // a duplicate tray icon.
  if (!tray || tray.isDestroyed()) {
    const isMac = process.platform === 'darwin';
    const trayFile = isMac ? 'tray-icon.png' : 'tray-icon-win.png';
    const trayPath = resolveAssetPath(trayFile);
    let trayImg = fs.existsSync(trayPath)
      ? nativeImage.createFromPath(trayPath)
      : nativeImage.createEmpty();
    if (trayImg.isEmpty() && appIcon && !appIcon.isEmpty()) {
      const trayPt = isMac ? 22 : 16;
      trayImg = appIcon.resize({ width: trayPt, height: trayPt, quality: 'best' });
    }
    if (isMac) {
      // Colored brand icon, never a monochrome template image.
      trayImg.setTemplateImage(false);
    }
    tray = new Tray(trayImg);
    tray.setToolTip('AI Pro — AI 与社交平台多账号工作台');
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
  }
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
        // No Cmd+W accelerator: it closes the current sub-tab in-app.
        { label: '关闭窗口', click: () => mainWindow?.close() },
      ] },
    ]));
  }

  registerGlobalToggleShortcut(settings.globalShortcut);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (!app.isPackaged && !fs.existsSync(distIndex)) {
    void mainWindow.loadURL(devServerUrl).catch((err) => console.error('[main] dev load failed', err));
  } else if (!app.isPackaged && process.argv.includes('--dev')) {
    void mainWindow.loadURL(devServerUrl).catch((err) => console.error('[main] dev load failed', err));
  } else {
    void mainWindow.loadFile(distIndex).catch((err) => console.error('[main] shell load failed', err));
  }
}


// ---------------------------------------------------------- NAS sync
// Two transports, one envelope/payload (src/lib/syncPayload.ts):
//  - WebDAV: ai-pro-sync.enc.json under the configured base (fnOS preset
//    user-configured host, port 5005 / 5006 HTTPS); old desktop file
//    ai-pro-config.encrypted.json is read as a fallback.
//  - AI Pro NAS service (fnOS .fpk): GET /health, PUT/GET /sync,
//    optional Bearer token. No preset endpoint ships: users configure their own NAS.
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
  const host = (settings.webdavHost ?? '').trim()
    .replace(/^https?:\/\//i, '').split('/')[0];
  if (!host || /\s/.test(host)) return '';
  const rawPort = Number(settings.webdavPort);
  const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535
    ? rawPort
    : (settings.webdavHttps ? 5006 : 5005);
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
  /** ETag of the sync file (NAS service / WebDAV when provided). */
  etag?: string;
}

const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * One sync HTTP request with retry+backoff on transient failures
 * (network error, 408, 429, 5xx). Auth/conflict/other 4xx return
 * immediately — retrying cannot fix a wrong password or an ETag
 * mismatch, and the caller handles 412 by merging instead.
 */
async function syncHttp(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: string,
  retries = 2
): Promise<SyncHttpResult> {
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, status: 0,
      error: friendlySyncError({ raw: '同步地址需以 http(s):// 开头',
        mode: isNasServiceMode() ? 'nas-service' : 'webdav' }) };
  }
  let last: SyncHttpResult = { ok: false, status: 0,
    error: friendlySyncError({ mode: isNasServiceMode() ? 'nas-service' : 'webdav' }) };
  let retryAfterSec: number | undefined;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) {
      await sleepMs(syncRetryDelayMs(attempt - 1, retryAfterSec)
        + Math.floor(Math.random() * 250));
    }
    const controller = new AbortController();
    // 叠号 v0.9.13 WebDAV fix: big sync bundles need more than
    // 20s on slow NAS links; metadata methods stay snappy.
    const timeoutMs = (method === 'GET' || method === 'PUT'
      || method === 'POST') ? 180_000 : 30_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // Manual redirects (叠号 v0.9.13): WebDAV servers commonly
      // 301/302/307/308 (trailing slash, http->https, reverse
      // proxy). Follow GET/HEAD and body-preserving 307/308 for
      // other methods, max 5 hops; refuse https->http downgrade;
      // strip Authorization when the origin changes so Basic /
      // Bearer credentials never leak to a third party.
      let currentUrl = url;
      let currentHeaders: Record<string, string> = {
        ...headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      };
      let res: Response | null = null;
      for (let hop = 0; hop <= 5; hop += 1) {
        res = await fetch(currentUrl, {
          method,
          headers: currentHeaders,
          body,
          signal: controller.signal,
          redirect: 'manual',
        });
        const location = res.headers.get('location');
        const isRedirect = [301, 302, 303, 307, 308].includes(res.status)
          && Boolean(location);
        if (!isRedirect) break;
        const followable = method === 'GET' || method === 'HEAD'
          || res.status === 307 || res.status === 308;
        if (!followable || hop === 5) break;
        const next = new URL(location as string, currentUrl);
        if (currentUrl.startsWith('https://')
            && next.protocol === 'http:') {
          return { ok: false, status: res.status,
            error: '同步地址重定向到不安全的 http，已拒绝' };
        }
        if (next.origin !== new URL(currentUrl).origin) {
          // Body-carrying writes never follow a cross-origin
          // redirect (叠号 v0.9.15): the encrypted sync blob must
          // not be POSTed/PUT to a third party, credentials or not.
          if (method === 'PUT' || method === 'MKCOL'
              || method === 'POST') {
            return { ok: false, status: res.status,
              error: '同步地址重定向到其他域名，已拒绝发送同步数据' };
          }
          currentHeaders = { ...currentHeaders };
          delete currentHeaders.Authorization;
          delete currentHeaders.authorization;
        }
        currentUrl = next.toString();
        await res.body?.cancel().catch(() => undefined);
      }
      if (!res) throw new Error('sync request failed');
      // Streamed size cap: stop reading past 32MB instead of
      // buffering a hostile/huge body whole (叠号 v0.9.13).
      let text: string | undefined;
      if (method === 'GET') {
        if (res.body) {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let total = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > 32 * 1024 * 1024) {
              await reader.cancel().catch(() => undefined);
              return { ok: false, status: res.status,
                error: '同步文件过大，已拒绝处理' };
            }
            chunks.push(value);
          }
          text = Buffer.concat(chunks).toString('utf-8');
        } else {
          text = await res.text();
        }
      }
      last = {
        ok: res.ok,
        status: res.status,
        text,
        etag: res.headers.get('etag') ?? undefined,
        error: res.ok ? undefined : friendlySyncError({
          status: res.status,
          mode: isNasServiceMode() ? 'nas-service' : 'webdav',
        }),
      };
      const retryAfter = Number(res.headers.get('retry-after'));
      retryAfterSec = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter : undefined;
    } catch (err) {
      last = {
        ok: false,
        status: 0,
        error: friendlySyncError({
          raw: err instanceof Error ? err.message : '',
          mode: isNasServiceMode() ? 'nas-service' : 'webdav',
        }),
      };
      retryAfterSec = undefined;
    } finally {
      clearTimeout(timer);
    }
    if (last.ok || !isRetryableSyncStatus(last.status)) return last;
  }
  return last;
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
  const raw = (store.getSettings().nasServiceUrl
    ?? '').trim().replace(/\/+$/, '');
  return normalizeNasAddress(raw) || raw;
}

function nasHeaders(): Record<string, string> {
  const token = decryptSecret(store.getSettings().nasTokenEnc);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isNasServiceMode(): boolean {
  return store.getSettings().syncMode === 'nas-service';
}

/** '' when a sync endpoint is configured, else a user-facing error. */
function syncEndpointError(): string {
  if (isNasServiceMode()) {
    return nasServiceBase() ? '' : '未配置同步地址：请先在设置里填写你的 NAS 地址。';
  }
  return effectiveWebdavBase() ? '' : '未配置同步地址：请先在设置里填写 WebDAV 主机或完整 URL。';
}

async function syncTestConnection(): Promise<{ ok: boolean; error?: string }> {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, error: endpointError };
  if (isNasServiceMode()) {
    // /sync/meta requires the token (unlike the open /health), so this
    // catches a wrong/missing token now instead of at first sync.
    const res = await syncHttp(`${nasServiceBase()}/sync/meta`, 'GET', nasHeaders());
    if (res.ok) return { ok: true };
    if (res.status === 404) {
      const health = await syncHttp(`${nasServiceBase()}/health`, 'GET', {});
      if (health.ok) {
        return { ok: false, error: '连上了，但 NAS 上是旧版 AI Pro 同步服务。'
          + '怎么办：在飞牛应用中心把 AI Pro 同步更新到最新版，再点保存。' };
      }
    }
    return { ok: false, error: res.error || friendlySyncError({ status: res.status }) };
  }
  const res = await syncHttp(
    webdavFileUrl('ai-pro-sync.enc.json'), 'PROPFIND', webdavHeaders()
  );
  // 404 = reachable + authorized, sync file just not uploaded yet.
  if (res.ok || res.status === 404 || res.status === 207) return { ok: true };
  return { ok: false, error: res.error
    || friendlySyncError({ status: res.status, mode: 'webdav' }) };
}

/** Fetch remote envelope; WebDAV falls back to the legacy desktop file. */
async function syncFetchRemote(): Promise<SyncHttpResult & { legacy?: boolean }> {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, status: 0, error: endpointError };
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

async function syncPutRemote(
  blob: string,
  ifMatchEtag?: string
): Promise<SyncHttpResult> {
  const endpointError = syncEndpointError();
  if (endpointError) return { ok: false, status: 0, error: endpointError };
  if (isNasServiceMode()) {
    // Optimistic concurrency: the NAS service answers 412 when the
    // file changed since our GET, so a racing device's upload is
    // merged instead of silently overwritten. WebDAV servers vary
    // in If-Match support, so it is only sent to our own service.
    return syncHttp(`${nasServiceBase()}/sync`, 'PUT', {
      ...nasHeaders(),
      ...(ifMatchEtag ? { 'If-Match': ifMatchEtag } : {}),
    }, blob);
  }
  const fileUrl = webdavFileUrl('ai-pro-sync.enc.json');
  const first = await syncHttp(fileUrl, 'PUT', webdavHeaders(), blob);
  if (first.ok || ![404, 405, 409].includes(first.status)) return first;
  // Parent directory may not exist yet (叠号 v0.9.15): create every
  // ancestor level with MKCOL (single-level failures ignored —
  // already-exists answers 405), then retry the PUT once.
  const dirs = webdavAncestorDirUrls(fileUrl);
  if (!dirs.length) return first;
  for (const dir of dirs) {
    await syncHttp(dir, 'MKCOL', webdavHeaders(), undefined, 0);
  }
  const retry = await syncHttp(fileUrl, 'PUT', webdavHeaders(), blob);
  if (!retry.ok && retry.status === 405) {
    return { ...retry,
      error: 'WebDAV 拒绝写入（405）：同步路径可能指向目录本身，'
        + '或该目录不允许直接写文件。怎么办：把同步路径改到一个'
        + '子目录（如 /ai-pro/），确认账号有写权限后重试。' };
  }
  return retry;
}

function thisDevice(): 'windows' | 'macos' {
  return process.platform === 'darwin' ? 'macos' : 'windows';
}

function thisDeviceName(): string {
  try {
    return os.hostname().slice(0, 64);
  } catch {
    return '';
  }
}

/**
 * Persist sync status (last device/direction/next retry/notice) in
 * the bookkeeping-only lastSyncNotice field, so status writes never
 * mark syncable data dirty. Merges with the previous status.
 */
function writeSyncStatus(
  patch: SyncStatusInfo & { lastSyncAt?: number; lastSyncError?: string }
): void {
  const prev = parseSyncStatus(store.getSettings().lastSyncNotice);
  const { lastSyncAt, lastSyncError, ...info } = patch;
  store.updateSettings({
    ...(lastSyncAt !== undefined ? { lastSyncAt } : {}),
    ...(lastSyncError !== undefined ? { lastSyncError } : {}),
    lastSyncNotice: encodeSyncStatus({ ...prev, ...info }),
  });
}

function resolveSyncPassword(input: string): { password: string; error?: string } {
  const provided = (input ?? '').trim();
  if (provided) {
    if (provided.length < 8) return { password: '',
      error: '同步密码至少 8 位。怎么办：自己定一串 8 位以上的密码，三端填同一个。' };
    const enc = encryptSecret(provided);
    if (enc) store.updateSettings({ syncPasswordEnc: enc });
    return { password: provided };
  }
  const stored = storedSyncPassword();
  if (!stored) return { password: '',
    error: '还没填同步密码。怎么办：自己定一串 8 位以上的密码，三端填同一个，再点保存。' };
  return { password: stored };
}

async function parseRemotePayload(
  text: string,
  password: string,
  legacy?: boolean
): Promise<SyncPayload> {
  if (!legacy && isSyncEnvelope(text)) {
    return parseSyncPayload(await decryptSyncJsonAsync(text, password));
  }
  // Legacy desktop envelope (scrypt) or a legacy file in either slot.
  return legacyConfigToSyncPayload(await decryptConfigJsonAsync(text, password));
}

type SyncOutcome = SyncResult & { retryable?: boolean };

/** Serialize manual + auto sync so uploads/downloads never race. */
let syncQueue: Promise<unknown> = Promise.resolve();
let syncQueueDepth = 0;
function enqueueSync<T>(job: () => Promise<T>): Promise<T> {
  syncQueueDepth += 1;
  const run = syncQueue.then(job, job);
  syncQueue = run.then(
    () => { syncQueueDepth -= 1; },
    () => { syncQueueDepth -= 1; }
  );
  return run;
}

/**
 * Merge a decrypted remote payload into local data + apply its
 * sessions (newer-wins inside). Returns session notice text.
 * Stale payloads (already seen) only contribute sessions, so an old
 * file can never revert newer local names/settings.
 */
async function applyRemotePayload(
  payload: SyncPayload,
  opts: { stale: boolean }
): Promise<{ added: number; count: number; applied: string[]; skipped: number }> {
  let added = 0;
  let count = store.getAccounts().length;
  if (!opts.stale) {
    const merged = store.applySyncPayload(payload);
    added = merged.added;
    count = merged.count;
  }
  const sessionResult = viewManager
    ? await viewManager.applySyncedSessions(payload.sessions)
    : { applied: [] as string[], skipped: 0, cookies: 0 };
  return {
    added,
    count,
    applied: sessionResult.applied,
    skipped: sessionResult.skipped,
  };
}

function sessionNotice(applied: string[]): string {
  return applied.length > 0
    ? `已同步登录状态：${applied.join('、')}（${new Date().toLocaleString('zh-CN')}，打开即已登录）`
    : '';
}

function notifySessionsApplied(notice: string): void {
  if (notice && !isLocked && mainWindow && !mainWindow.isFocused()
      && Notification.isSupported()) {
    new Notification({ title: 'AI Pro 登录状态已同步', body: notice }).show();
  }
}

/**
 * Upload local state. When the remote file is newer than our last
 * sync (and this device has synced before), download-merge first and
 * upload the union instead of overwriting the other device's work;
 * `force` (user confirmed in the conflict dialog) overwrites config
 * but still unions sessions. Sessions from the remote file are kept
 * for accounts that still exist and still opt in, so a device that
 * cannot collect a session never erases another device's login.
 * A 412 (NAS service ETag) means a racing upload landed mid-flight:
 * merge once more and retry.
 */
async function syncUpInner(
  passwordInput: string,
  force: boolean,
  attempt = 0
): Promise<SyncOutcome> {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  try {
    const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
    const remote = await syncFetchRemote();
    let remotePayload: SyncPayload | null = null;
    let mergedRemote = false;
    let mergedAdded = 0;
    if (remote.ok && remote.text) {
      try {
        remotePayload = await parseRemotePayload(remote.text, password, remote.legacy);
      } catch {
        if (!force) {
          return {
            ok: false, conflict: true,
            error: '同步密码和 NAS 上已有文件对不上，解不开。怎么办：三端填同一个同步密码；'
              + '忘了就三端一起改新密码，再到高级设置手动上传覆盖。',
          };
        }
      }
    } else if (remote.status !== 404 && !force) {
      // Blind upload could overwrite a newer remote we failed to read.
      return {
        ok: false,
        retryable: isRetryableSyncStatus(remote.status),
        error: remote.error || '读取远端同步文件失败，未上传以免覆盖',
      };
    }
    if (remotePayload && remotePayload.updatedAt > lastSyncAt && !force) {
      if (lastSyncAt <= 0) {
        // First sync on this device: don't push starter accounts over
        // the established file; let the user choose download instead.
        return {
          ok: false, conflict: true,
          remoteUpdatedAt: remotePayload.updatedAt,
          localUpdatedAt: store.getDataUpdatedAt(),
          remoteDevice: remotePayload.deviceName || remotePayload.device,
          error: '远端已有同步数据，本机尚未同步过，建议先下载合并',
        };
      }
      const applied = await applyRemotePayload(remotePayload, { stale: false });
      mergedRemote = true;
      mergedAdded = applied.added;
      notifySessionsApplied(sessionNotice(applied.applied));
    }
    // Login-state sessions for opted-in accounts only (encrypted in
    // the same envelope; master gate inside collectSyncedSessions),
    // unioned with the remote set so logins are never lost.
    const collected = viewManager
      ? await viewManager.collectSyncedSessions() : [];
    const optedIn = new Set(
      store.getAccounts().filter((a) => a.syncLoginState).map((a) => a.id)
    );
    const sessions = mergeSyncSessions(
      collected,
      (remotePayload?.sessions ?? []).filter((s) => optedIn.has(s.accountId))
    );
    const payload = buildSyncPayload({
      accounts: store.getAccounts(),
      prompts: store.getPrompts(),
      notes: store.getNotes(),
      settings: store.getSettings(),
      device: thisDevice(),
      deviceName: thisDeviceName(),
      updatedAt: Math.max(Date.now(), store.getDataUpdatedAt()),
      sessions,
    });
    const blob = await encryptSyncJsonAsync(JSON.stringify(payload), password);
    const res = await syncPutRemote(
      blob,
      !force && remote.ok ? remote.etag : undefined
    );
    if (res.status === 412 && attempt === 0) {
      // Another device uploaded between our GET and PUT: merge theirs
      // in and upload the union rather than overwriting it.
      return syncUpInner(passwordInput, false, attempt + 1);
    }
    if (!res.ok) {
      return {
        ok: false,
        retryable: isRetryableSyncStatus(res.status),
        error: res.error || '上传失败',
      };
    }
    const beforeMark = store.getDataUpdatedAt();
    viewManager?.markSessionsSynced(collected.map((x) => x.accountId));
    // markSessionsSynced stamps accounts (touchData); that bookkeeping
    // must not re-dirty data we just uploaded.
    if (beforeMark <= payload.updatedAt
        && store.getDataUpdatedAt() > beforeMark) {
      store.getAll().dataUpdatedAt = beforeMark;
    }
    writeSyncStatus({
      lastSyncAt: payload.updatedAt,
      lastSyncError: '',
      device: payload.device,
      deviceName: payload.deviceName,
      direction: mergedRemote ? 'merge' : 'up',
      nextRetryAt: 0,
      notice: mergedRemote
        ? `已先合并远端（${remotePayload?.deviceName || remotePayload?.device}）再上传`
        : undefined,
    });
    viewManager?.emitSnapshot();
    return {
      ok: true,
      count: payload.accounts.length,
      added: mergedAdded,
      sessionsExported: sessions.length,
      sessionNames: sessions.map(
        (x) => store.getAccount(x.accountId)?.name ?? x.accountId
      ),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '同步上传失败' };
  }
}

function syncUp(passwordInput: string, force: boolean): Promise<SyncResult> {
  return enqueueSync(() => syncUpInner(passwordInput, force));
}

/**
 * Download-merge the remote file. Merging never deletes local data
 * and sessions are newer-wins, so no conflict prompt is needed; when
 * local edits were pending, the merged union is uploaded right after
 * (auto-sync on) so both devices converge.
 */
async function syncDownInner(passwordInput: string): Promise<SyncOutcome> {
  const { password, error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  const remote = await syncFetchRemote();
  if (!remote.ok || !remote.text) {
    return {
      ok: false,
      retryable: remote.status !== 404 && isRetryableSyncStatus(remote.status),
      error: remote.status === 404
        ? 'NAS 上还没有同步文件。怎么办：先在任一台设备填好三项并保存同步，再回来这台保存。'
        : remote.error || friendlySyncError({ status: remote.status }),
    };
  }
  let payload: SyncPayload;
  try {
    payload = await parseRemotePayload(remote.text, password, remote.legacy);
  } catch {
    return { ok: false, error: friendlySyncError({ raw: 'decrypt' }) };
  }
  const localUpdatedAt = store.getDataUpdatedAt();
  const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
  const wasDirty = lastSyncAt > 0 && localUpdatedAt > lastSyncAt;
  const stale = lastSyncAt > 0 && payload.updatedAt <= lastSyncAt;
  const applied = await applyRemotePayload(payload, { stale });
  const notice = sessionNotice(applied.applied);
  if (!wasDirty) {
    // applySyncPayload/session stamps touchData; a clean download is
    // not a local edit and must not echo back as an upload.
    store.getAll().dataUpdatedAt = Math.max(payload.updatedAt, lastSyncAt);
  } else {
    // Merged union still needs uploading, even if the remote clock
    // is ahead of ours.
    store.getAll().dataUpdatedAt = Math.max(
      store.getDataUpdatedAt(), payload.updatedAt + 1, lastSyncAt + 1
    );
  }
  writeSyncStatus({
    lastSyncAt: Math.max(payload.updatedAt, lastSyncAt),
    lastSyncError: '',
    device: payload.device,
    deviceName: payload.deviceName,
    direction: wasDirty ? 'merge' : 'down',
    nextRetryAt: 0,
    ...(notice ? { notice } : {}),
  });
  notifySessionsApplied(notice);
  const nextActive = store.getAll().activeAccountId;
  if (nextActive) void viewManager.activateAccount(nextActive);
  else viewManager.emitSnapshot();
  if (wasDirty && store.getSettings().webdavAutoSync) {
    scheduleAutoSyncSoon(2_000);
  }
  return {
    ok: true,
    count: applied.count,
    added: applied.added,
    sessionsApplied: applied.applied.length,
    sessionsSkipped: applied.skipped,
    sessionNames: applied.applied,
  };
}

function syncDown(passwordInput: string, _force: boolean): Promise<SyncResult> {
  return enqueueSync(() => syncDownInner(passwordInput));
}

let autoSyncTimer: NodeJS.Timeout | null = null;
let autoSyncWatchTimer: NodeJS.Timeout | null = null;
let autoSyncSoonTimer: NodeJS.Timeout | null = null;
let autoSyncRetryTimer: NodeJS.Timeout | null = null;
let autoSyncRunning = false;
let autoSyncFailures = 0;
let lastAutoSyncAttemptAt = 0;
let autoSyncListenersReady = false;
// Data-change watcher state (debounce local edits / login changes).
let watchLastDataUpdatedAt = 0;
let watchDirtySince = 0;
let watchWasEnabled = false;

function autoSyncEnabled(): boolean {
  const settings = store.getSettings();
  if (settings.webdavAutoSync === false || !storedSyncPassword()) return false;
  if (syncEndpointError()) return false;
  if (!isNasServiceMode() && !storedWebdavPassword() && !settings.webdavUser) {
    return false;
  }
  return true;
}

/** Schedule a debounced auto-sync (login/data change, merge upload). */
function scheduleAutoSyncSoon(delayMs = 15_000): void {
  if (autoSyncSoonTimer) clearTimeout(autoSyncSoonTimer);
  autoSyncSoonTimer = setTimeout(() => {
    autoSyncSoonTimer = null;
    void runAutoSync();
  }, delayMs);
}

function scheduleAutoSyncRetry(): void {
  autoSyncFailures += 1;
  // 1m, 2m, 4m, 8m, then every 15m until it succeeds.
  const delay = Math.min(60_000 * 2 ** (autoSyncFailures - 1), 15 * 60_000);
  writeSyncStatus({ nextRetryAt: Date.now() + delay });
  viewManager?.emitSnapshot();
  if (autoSyncRetryTimer) clearTimeout(autoSyncRetryTimer);
  autoSyncRetryTimer = setTimeout(() => {
    autoSyncRetryTimer = null;
    void runAutoSync();
  }, delay);
}

function clearAutoSyncRetry(): void {
  autoSyncFailures = 0;
  if (autoSyncRetryTimer) {
    clearTimeout(autoSyncRetryTimer);
    autoSyncRetryTimer = null;
  }
}

/**
 * One auto-sync round: download when remote is newer, upload when
 * local changed (data edit or a fresh login session), merge-then-
 * upload when both. Transient failures retry with backoff; auth /
 * decrypt / conflict failures stop and surface in Settings instead.
 */
/**
 * One bidirectional sync round (caller holds the sync queue): download
 * when remote is newer, upload when local changed, merge-then-upload
 * when both. This is what the simple form's 保存 button runs, so the
 * user never has to choose upload vs download.
 */
async function syncRoundInner(): Promise<SyncOutcome> {
  const settings = store.getSettings();
  const lastSyncAt = settings.lastSyncAt ?? 0;
  const remote = await syncFetchRemote();
  if (!remote.ok && remote.status !== 404) {
    return {
      ok: false,
      retryable: isRetryableSyncStatus(remote.status),
      error: remote.error || friendlySyncError({ status: remote.status }),
    };
  }
  let remoteUpdatedAt = 0;
  if (remote.ok && remote.text) {
    try {
      remoteUpdatedAt = (await parseRemotePayload(
        remote.text, storedSyncPassword(), remote.legacy
      )).updatedAt;
    } catch {
      return { ok: false, error: friendlySyncError({ raw: 'decrypt' }) };
    }
  }
  // Probe collected sessions: a login that changed cookies marks
  // data dirty via refreshSessionMeta, but a hash change missed
  // there (e.g. while asleep) still shows up as a fresh session.
  let sessionUpdatedAt = 0;
  if (viewManager) {
    const sessions = await viewManager.collectSyncedSessions()
      .catch(() => []);
    sessionUpdatedAt = sessions.reduce(
      (max, x) => Math.max(max, x.updatedAt), 0
    );
  }
  const plan = planAutoSync({
    remoteExists: Boolean(remote.ok && remote.text),
    remoteUpdatedAt,
    lastSyncAt,
    dataUpdatedAt: store.getDataUpdatedAt(),
    sessionUpdatedAt,
  });
  if (plan === 'download') {
    return { ...(await syncDownInner('')), direction: 'down' };
  }
  if (plan === 'upload' || plan === 'merge-upload') {
    // syncUpInner itself download-merges first when remote is newer.
    const res = await syncUpInner('', false);
    return { ...res, direction: plan === 'merge-upload' ? 'merge' : 'up' };
  }
  return { ok: true, direction: 'none' };
}

/**
 * 保存并立即同步： store the sync password, verify address + token,
 * then run one bidirectional round. Errors are plain Chinese.
 */
async function syncNow(passwordInput: string): Promise<SyncResult> {
  const { error } = resolveSyncPassword(passwordInput);
  if (error) return { ok: false, error };
  const test = await syncTestConnection();
  if (!test.ok) {
    writeSyncStatus({ lastSyncError: test.error ?? '', nextRetryAt: 0 });
    viewManager?.emitSnapshot();
    return { ok: false, error: test.error };
  }
  const outcome = await enqueueSync(() => syncRoundInner());
  if (outcome.ok) {
    clearAutoSyncRetry();
    writeSyncStatus({ lastSyncError: '', nextRetryAt: 0 });
  } else {
    writeSyncStatus({
      lastSyncError: outcome.error ?? friendlySyncError({}),
      ...(outcome.retryable ? {} : { nextRetryAt: 0 }),
    });
    if (outcome.retryable) scheduleAutoSyncRetry();
  }
  viewManager?.emitSnapshot();
  return { ...outcome, syncedAt: Date.now() };
}

async function runAutoSync(): Promise<void> {
  if (!autoSyncEnabled() || autoSyncRunning || syncQueueDepth > 0) return;
  autoSyncRunning = true;
  lastAutoSyncAttemptAt = Date.now();
  try {
    const outcome = await enqueueSync(() => syncRoundInner());
    if (outcome.ok) {
      clearAutoSyncRetry();
      if (store.getSettings().lastSyncError) {
        writeSyncStatus({ lastSyncError: '', nextRetryAt: 0 });
      }
    } else {
      writeSyncStatus({
        lastSyncError: outcome.error ?? friendlySyncError({}),
        ...(outcome.retryable ? {} : { nextRetryAt: 0 }),
      });
      if (outcome.retryable) scheduleAutoSyncRetry();
      else clearAutoSyncRetry();
    }
  } catch (err) {
    writeSyncStatus({
      lastSyncError: friendlySyncError({
        raw: err instanceof Error ? err.message : '',
      }),
    });
    scheduleAutoSyncRetry();
  } finally {
    autoSyncRunning = false;
    viewManager?.emitSnapshot();
  }
}

/**
 * Watch for local changes (account/note/prompt/settings edits and
 * login-state changes, which touch dataUpdatedAt) and sync them
 * debounced: 15s after the last change, at most 90s after the first.
 * Also fires once when auto-sync is switched on.
 */
function autoSyncWatchTick(): void {
  const enabled = autoSyncEnabled();
  if (enabled && !watchWasEnabled) scheduleAutoSyncSoon(1_000);
  watchWasEnabled = enabled;
  if (!enabled) {
    watchDirtySince = 0;
    return;
  }
  const dataUpdatedAt = store.getDataUpdatedAt();
  const lastSyncAt = store.getSettings().lastSyncAt ?? 0;
  if (dataUpdatedAt <= lastSyncAt) {
    watchDirtySince = 0;
    watchLastDataUpdatedAt = dataUpdatedAt;
    return;
  }
  const now = Date.now();
  if (!watchDirtySince) watchDirtySince = now;
  const quietFor = now - Math.max(dataUpdatedAt, watchLastDataUpdatedAt);
  if (dataUpdatedAt !== watchLastDataUpdatedAt) {
    watchLastDataUpdatedAt = dataUpdatedAt;
  }
  if (quietFor >= 15_000 || now - watchDirtySince >= 90_000) {
    watchDirtySince = 0;
    void runAutoSync();
  }
}

function scheduleAutoSync(): void {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  if (autoSyncWatchTimer) clearInterval(autoSyncWatchTimer);
  // First round shortly after start (cookies are readable without
  // views), then every 5 minutes; changes/focus trigger sooner.
  setTimeout(() => void runAutoSync(), 15_000);
  autoSyncTimer = setInterval(() => void runAutoSync(), 5 * 60_000);
  watchLastDataUpdatedAt = store.getDataUpdatedAt();
  autoSyncWatchTimer = setInterval(autoSyncWatchTick, 10_000);
  if (!autoSyncListenersReady) {
    autoSyncListenersReady = true;
    const onWake = () => {
      if (Date.now() - lastAutoSyncAttemptAt >= 60_000) {
        scheduleAutoSyncSoon(1_500);
      }
    };
    app.on('browser-window-focus', onWake);
    powerMonitor.on('resume', onWake);
    powerMonitor.on('unlock-screen', onWake);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-snapshot', () => viewManager.getSnapshot());
  // Account-view preload asks for the current auto-approve toggle at
  // every navigation (creation-time argv would go stale on toggle).
  ipcMain.on('settings:auto-approve', (e) => {
    e.returnValue = store.getSettings().autoApprove === true;
  });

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
    isLocked ? undefined : viewManager.popOutAccount(accountId)
  );
  ipcMain.handle(
    'account:set-cooldown',
    (_e, accountId: string, minutes: number | null, label?: string) =>
      viewManager.setAccountCooldown(accountId, minutes, label)
  );

  ipcMain.handle('proxy:test', (_e, proxyUrl: string, relayUrl?: string, skipSystemProxy?: boolean) => testProxy(proxyUrl, relayUrl, skipSystemProxy));
  ipcMain.handle('account:check-login-status', () => viewManager.checkAllLoginStatus());
  ipcMain.handle('account:refresh-quota', (_e, accountId: string) =>
    viewManager.refreshQuota(accountId, true));
  ipcMain.handle('account:repair-login', (_e, accountId: string) =>
    isLocked ? { ok: false, error: '应用已锁定' } : viewManager.repairLogin(accountId));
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
      const declared = Number(res.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > 2_000_000) {
        return { ok: false, error: '订阅内容过大（>2MB）' };
      }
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
  ipcMain.handle('sync:now', (_e, syncPassword: string) =>
    syncNow(syncPassword ?? '')
  );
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
  // Quota-hook capture forwarded by the account-view preload bridge;
  // attributed + label-validated inside the view manager.
  ipcMain.on('account:quota-hook', (event, payload: unknown) => {
    viewManager?.handleQuotaHookResult(event.sender.id, payload);
  });

  ipcMain.handle('privacy:set-pin', (_e, pin: string, currentPin?: string) => {
    if (isLocked) return { ok: false, error: '应用已锁定，请先解锁' };
    const clean = String(pin ?? '').trim();
    if (clean.length < 4) return { ok: false, error: 'PIN 至少 4 位' };
    const existing = store.getSettings().pinHash;
    if (existing && !verifyPin(String(currentPin ?? '').trim(), existing)) {
      return { ok: false, error: '当前 PIN 不正确，未修改' };
    }
    store.updateSettings({ pinHash: hashPin(clean) });
    viewManager.emitSnapshot();
    return { ok: true };
  });
  ipcMain.handle('privacy:clear-pin', (_e, currentPin?: string) => {
    if (isLocked) return { ok: false, error: '应用已锁定，请先解锁' };
    const existing = store.getSettings().pinHash;
    if (existing && !verifyPin(String(currentPin ?? '').trim(), existing)) {
      return { ok: false, error: '当前 PIN 不正确，未关闭隐私锁' };
    }
    store.updateSettings({ pinHash: '' });
    unlockMainApp();
    return { ok: true };
  });
  ipcMain.on('privacy:lock', () => lockMainApp());
  ipcMain.handle('privacy:unlock', async (_e, pin: string) => {
    // Throttle guessing: after 5 failures, lock out with growing delay.
    if (Date.now() < unlockLockedUntil) return false;
    const ok = verifyPin(String(pin ?? '').trim(), store.getSettings().pinHash);
    if (ok) {
      unlockMainApp();
      return true;
    }
    unlockFailures += 1;
    if (unlockFailures >= 5) {
      const delay = Math.min(30_000, 1000 * 2 ** (unlockFailures - 5));
      unlockLockedUntil = Date.now() + delay;
    }
    await sleepMs(350);
    return false;
  });

  ipcMain.handle('env:backup', () => {
    store.flushPersist(); // backup reads the config file from disk
    return mainWindow ? backupEnvironment(mainWindow) : { ok: false, error: '窗口未就绪' };
  });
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
    // PIN changes go through privacy:set-pin/clear-pin (verified);
    // a settings patch must never set the hash directly.
    delete patch.pinHash;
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
      patch.nasToken = patch.nasToken.replace(/\s+/g, '');
      if (patch.nasToken) {
        const enc = encryptSecret(patch.nasToken);
        if (!enc) return { ok: false, error: '系统安全存储不可用，未保存 NAS 令牌' };
        patch.nasTokenEnc = enc;
      }
      delete patch.nasToken;
    }
    if (!rawPatch.webdavPassword) delete patch.webdavPasswordEnc;
    delete patch.syncPasswordEnc;
    if (!rawPatch.nasToken?.trim()) delete patch.nasTokenEnc;
    if (typeof patch.nasServiceUrl === 'string'
        && (patch.syncMode ?? store.getSettings().syncMode) === 'nas-service') {
      const normalized = normalizeNasAddress(patch.nasServiceUrl);
      if (!normalized) {
        return { ok: false, error: 'NAS 地址格式不对。怎么办：填 NAS 状态页上复制的地址，'
          + '形如 http://192.168.1.10:18787。' };
      }
      patch.nasServiceUrl = normalized;
    }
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

  // Plain export stays cookie-free; only the encrypted export
  // carries login state.
  ipcMain.handle('config:export', () => store.exportConfig());
  // Encrypted export = the cross-device sync envelope
  // (mh-encrypted-backup, PBKDF2) over a buildSyncPayload whose
  // sessions cover ALL accounts (collectExportSessions bypasses
  // the NAS-sync opt-in/master gates), so Android/desktop import
  // restores login state. No proxy/PIN/WebDAV secrets (safe
  // settings only, as in sync).
  ipcMain.handle(
    'config:export-encrypted',
    async (_e, password: string) => {
      const sessions = viewManager
        ? await viewManager.collectExportSessions() : [];
      const payload = buildSyncPayload({
        accounts: store.getAccounts(),
        prompts: store.getPrompts(),
        notes: store.getNotes(),
        settings: store.getSettings(),
        device: thisDevice(),
        deviceName: thisDeviceName(),
        updatedAt: Date.now(),
        sessions,
      });
      return encryptSyncJsonAsync(JSON.stringify(payload), password);
    }
  );
  // Explicit backup import of a sync payload (decrypted envelope or
  // plain): merge accounts by id, then force-apply every session
  // (opt-in/master/newer-wins bypassed; domain filter still on).
  const applyImportedSyncPayload = async (payload: SyncPayload) => {
    const merged = store.applySyncPayload(payload);
    const sessionResult = viewManager
      ? await viewManager.applyImportedSessions(payload.sessions)
      : { applied: [] as string[], skipped: payload.sessions.length, cookies: 0 };
    const nextActive = store.getAll().activeAccountId;
    if (nextActive) void viewManager.activateAccount(nextActive);
    else viewManager.emitSnapshot();
    return {
      ok: true,
      count: merged.count,
      added: merged.added,
      updated: merged.updated,
      sessionsApplied: sessionResult.applied.length,
      sessionsSkipped: sessionResult.skipped,
      cookies: sessionResult.cookies,
      sessionNames: sessionResult.applied,
    };
  };
  // 叠号 (.maam) import: encrypted backup (sync passphrase) or plain
  // JSON export. Incremental merge — never deletes local data; cookies
  // go only into each mapped account's isolated partition.
  const runMaamImport = async (
    fileText: string, password: string
  ): Promise<MaamImportSummary> => {
      const empty: MaamImportSummary = {
        ok: false, addedAccounts: 0, updatedAccounts: 0, skippedAccounts: 0,
        cookieAccounts: 0, cookieCount: 0, skippedCookies: 0,
        proxiesApplied: 0, unsupportedProxies: 0, groupsImported: 0,
        notesImported: 0, promptsImported: 0, warnings: [],
      };
      try {
        const payload = isMaamEnvelope(fileText)
          ? await decryptMaamBundle(fileText, password ?? '')
          : parseMaamPlain(fileText);
        const mapped = mapMaamPayload(payload);
        if (mapped.accounts.length === 0 && mapped.notes.length === 0
          && mapped.prompts.length === 0) {
          return {
            ...empty,
            skippedAccounts: mapped.skippedAccounts,
            warnings: mapped.warnings,
            error: '备份中没有可导入的账号/笔记/模板',
          };
        }
        const applied = store.applyMaamImport(mapped);
        let cookieAccounts = 0;
        let cookieCount = 0;
        for (const [accountId, cookies] of
          Object.entries(mapped.cookiesByAccountId)) {
          const count = await viewManager.applyImportedCookies(
            accountId, cookies);
          if (count > 0) cookieAccounts += 1;
          cookieCount += count;
        }
        viewManager.emitSnapshot();
        return {
          ok: true,
          addedAccounts: applied.addedAccounts,
          updatedAccounts: applied.updatedAccounts,
          skippedAccounts: mapped.skippedAccounts,
          cookieAccounts,
          cookieCount,
          skippedCookies: mapped.skippedCookies,
          proxiesApplied: mapped.proxiesApplied,
          unsupportedProxies: mapped.unsupportedProxies,
          groupsImported: mapped.groupsImported,
          notesImported: applied.notesImported,
          promptsImported: applied.promptsImported,
          warnings: mapped.warnings,
        };
      } catch (err) {
        return {
          ...empty,
          error: err instanceof Error ? err.message : '导入失败',
        };
      }
  };
  ipcMain.handle(
    'config:import-encrypted',
    async (_e, jsonText: string, password: string) => {
      const text = jsonText ?? '';
      // Current encrypted export / NAS sync file: mh-encrypted-
      // backup envelope -> sync payload, merge + force-restore
      // every session (含登录态).
      if (isSyncEnvelope(text)) {
        try {
          const payload = parseSyncPayload(
            await decryptSyncJsonAsync(text, password ?? ''));
          return await applyImportedSyncPayload(payload);
        } catch {
          return { ok: false, error: '解密失败：密码错误或文件已损坏' };
        }
      }
      // Plain sync payload picked here: same merge + force restore.
      const plainSync = tryParseSyncPayload(text);
      if (plainSync) return applyImportedSyncPayload(plainSync);
      // A .maam file picked here is 叠号's, not AI Pro encrypted config:
      // route to the maam merge (password = 叠号 sync passphrase).
      if (classifyMaamInput(text)) {
        const maam = await runMaamImport(text, password ?? '');
        return {
          ok: maam.ok,
          count: maam.addedAccounts + maam.updatedAccounts,
          error: maam.error,
          maam,
        };
      }
      try {
        // Legacy scrypt envelope. Its plaintext is normally the old
        // plain config; if it wraps a sync payload, restore
        // sessions too instead of dropping them.
        const plain = await decryptConfigJsonAsync(text, password);
        const legacySync = tryParseSyncPayload(plain);
        if (legacySync) return applyImportedSyncPayload(legacySync);
        const res = store.importConfig(plain);
        if (res.ok) {
          const nextActive = store.getAll().activeAccountId;
          if (nextActive) void viewManager.activateAccount(nextActive);
          else viewManager.emitSnapshot();
        }
        return { ...res, sessionsApplied: 0, cookies: 0 };
      } catch {
        return { ok: false, error: '解密失败：密码错误或文件已损坏' };
      }
    }
  );
  ipcMain.handle(
    'config:import-maam',
    (_e, fileText: string, password: string) =>
      runMaamImport(fileText, password ?? '')
  );
  // Generic config import auto-detects: sync envelope / plain sync
  // payload (merge + force-restore sessions), 叠号 files (.maam
  // envelope or plain payload, possibly nested/snake_case ->
  // incremental maam merge), and legacy plain config. The password
  // field doubles as the backup / 叠号 sync passphrase.
  ipcMain.handle(
    'config:import',
    async (_e, jsonText: string, password?: string) => {
      const text = jsonText ?? '';
      if (isSyncEnvelope(text)) {
        try {
          const payload = parseSyncPayload(
            await decryptSyncJsonAsync(text, password ?? ''));
          return await applyImportedSyncPayload(payload);
        } catch {
          return { ok: false, error: '解密失败：密码错误或文件已损坏' };
        }
      }
      const plainSync = tryParseSyncPayload(text);
      if (plainSync) return applyImportedSyncPayload(plainSync);
      if (classifyMaamInput(text)) {
        const maam = await runMaamImport(text, password ?? '');
        return {
          ok: maam.ok,
          count: maam.addedAccounts + maam.updatedAccounts,
          error: maam.error,
          maam,
        };
      }
      const res = store.importConfig(text);
      if (res.ok) {
        const nextActive = store.getAll().activeAccountId;
        if (nextActive) {
          void viewManager.activateAccount(nextActive);
        } else {
          viewManager.emitSnapshot();
        }
      }
      return { ...res, sessionsApplied: 0, cookies: 0 };
    }
  );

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
    // Only files this app downloaded: an arbitrary path here could
    // launch an executable via shell.openPath.
    if (viewManager?.isKnownDownload(savePath)) void shell.openPath(savePath);
  });
  ipcMain.on('download:show', (_e, savePath: string) => {
    if (viewManager?.isKnownDownload(savePath)) shell.showItemInFolder(savePath);
  });

  // ---------------------------------------------------------- toolbox
  ipcMain.handle('toolbox:extract-page', (_e, accountId?: string) =>
    isLocked ? null : viewManager.extractPage(accountId)
  );
  ipcMain.handle('toolbox:capture-png', async (_e, accountId?: string) => {
    if (isLocked) return { ok: false, error: '应用已锁定' };
    const png = await viewManager.captureAccountPng(accountId);
    if (!png || !mainWindow) return { ok: false, error: '截图失败：页面未就绪' };
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `ai-pro-screenshot-${stamp}.png`,
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消' };
    try {
      fs.writeFileSync(res.filePath, png);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '截图保存失败' };
    }
    return { ok: true, path: res.filePath };
  });
  ipcMain.handle('toolbox:save-text', async (_e, defaultName: string, content: string) => {
    if (!mainWindow) return { ok: false, error: '窗口未就绪' };
    if (typeof content !== 'string' || content.length > 32 * 1024 * 1024) {
      return { ok: false, error: '导出内容过大' };
    }
    // Basename only, safe extension: defaultName may carry a page title.
    const safeName = path.basename(String(defaultName || 'ai-pro-export.txt'))
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim() || 'ai-pro-export.txt';
    const rawExt = safeName.split('.').pop() || 'txt';
    const ext = /^[a-z0-9]{1,10}$/i.test(rawExt) ? rawExt : 'txt';
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: safeName,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消' };
    try {
      fs.writeFileSync(res.filePath, content, 'utf-8');
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '保存失败' };
    }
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
  // Renderer-requested external open: https only, no embedded
  // credentials, no custom schemes (see lib/googleBlock.ts).
  ipcMain.on('toolbox:open-external', (_e, url: string) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
  });
  ipcMain.on('toolbox:clipboard-write', (_e, text: string) => clipboard.writeText(text ?? ''));

  // Extension channel: browser bridge + IM channel config (local only).
  ipcMain.handle('bridge:status', () => browserBridge.status());
  ipcMain.handle('bridge:update', (_e, patch: { enabled?: boolean; port?: number }) =>
    browserBridge.update(patch ?? {})
  );
  ipcMain.handle('bridge:ensure-key', () => browserBridge.ensurePairingKey());
  ipcMain.handle('bridge:regenerate-key', () => browserBridge.regeneratePairingKey());
  ipcMain.handle('bridge:prepare-extension', () => browserBridge.prepareExtensionDir());
  ipcMain.handle('bridge:open-extension-dir', async () => {
    const dir = browserBridge.status().extensionDir;
    if (!dir) return { ok: false, error: '尚未准备扩展目录' };
    const error = await shell.openPath(dir);
    return error ? { ok: false, error } : { ok: true };
  });
  ipcMain.handle('im:list', () => imChannels.list());
  ipcMain.handle('im:add', (_e, draft: ImChannelDraft) => imChannels.add(draft));
  ipcMain.handle(
    'im:update',
    (
      _e,
      id: string,
      patch: Partial<ImChannelDraft> & {
        clearWechatBotToken?: boolean;
        clearQqClientSecret?: boolean;
      }
    ) => imChannels.update(id, patch ?? {})
  );
  ipcMain.handle('im:remove', (_e, id: string) => imChannels.remove(id));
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

// System pre-proxy for public SOCKS5 upstreams: ask Chromium
// (which honours the OS proxy / PAC) how it would reach the
// upstream host, and let the local bridge chain through that
// endpoint. Cached per host for 30s — resolveProxy is not free
// and account sessions dial the same nodes repeatedly.
const preProxyCache = new Map<
  string, { atMs: number; value: PreProxyEndpoint | null }
>();

function registerSystemPreProxyResolver(): void {
  setPreProxyResolver(async (upstream) => {
    const hostKey = upstream.host.toLowerCase();
    const cached = preProxyCache.get(hostKey);
    if (cached && Date.now() - cached.atMs < 30_000) {
      return cached.value;
    }
    let value: PreProxyEndpoint | null = null;
    try {
      const authority = upstream.host.includes(':')
        ? `[${upstream.host}]:${upstream.port}`
        : `${upstream.host}:${upstream.port}`;
      const resolved = await session.defaultSession
        .resolveProxy(`https://${authority}`);
      for (const part of resolved.split(';')) {
        const m = part.trim().match(
          /^(PROXY|HTTPS|SOCKS5|SOCKS)\s+(\S+)$/i);
        if (!m) continue; // DIRECT / unknown: keep looking
        const scheme = m[1].toUpperCase() === 'PROXY' ? 'http'
          : m[1].toUpperCase() === 'HTTPS' ? 'https' : 'socks5';
        try {
          const url = new URL(`${scheme}://${m[2]}`);
          const port = Number(url.port);
          if (url.hostname && port >= 1 && port <= 65535) {
            value = {
              scheme,
              host: url.hostname.replace(/^\[|\]$/g, ''),
              port,
            };
          }
        } catch { /* malformed endpoint: treat as no pre-proxy */ }
        break; // first non-DIRECT entry decides
      }
    } catch {
      value = null;
    }
    if (preProxyCache.size > 128) preProxyCache.clear();
    preProxyCache.set(hostKey, { atMs: Date.now(), value });
    return value;
  });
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
    registerSystemPreProxyResolver();
    registerIpcHandlers();
    createWindow();
  });

  let cacheClearedOnQuit = false;
  app.on('before-quit', (event) => {
    // Persist open accounts/tabs for session restore before anything
    // tears views down.
    viewManager?.flushSession();
    store?.flushPersist();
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
      powerBlockerApplied = null;
    }
    globalShortcut.unregisterAll();
    if (idleLockTimer) {
      clearInterval(idleLockTimer);
      idleLockTimer = null;
    }
    if (autoSyncTimer) clearInterval(autoSyncTimer);
    updateService?.dispose();
    void browserBridge?.dispose();
    viewManager?.dispose();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
