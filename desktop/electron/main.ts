import {
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  app,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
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
import { parseDeepLink } from '../src/lib/features';
import { ConfigStore } from './store';
import { UpdateService } from './updater';
import { ViewManager } from './viewManager';

// Renamed to AI Pro in 1.6.0. Pin userData to the legacy MuseDesk folder so
// existing accounts/partitions are kept after the productName change.
app.setName('AI Pro');
try {
  app.setPath('userData', path.join(app.getPath('appData'), 'MuseDesk'));
} catch { /* keep default if appData is unavailable */ }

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
let pendingDeepLinkAccountId: string | null = null;

function handleDeepLinkUrl(url: string): void {
  const parsed = parseDeepLink(url);
  if (!parsed) return;
  pendingDeepLinkAccountId = parsed.accountId;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('app:deep-link', parsed.accountId);
  }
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
      } else {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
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
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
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

  mainWindow.on('close', (event) => {
    if (!isQuitting && store.getSettings().minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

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
    viewManager.schedulePrewarm();
    updateService.scheduleStartupCheck(settings.autoCheckUpdates);
  });

  // Tray icon
  const trayPath = resolveAssetPath('tray-icon.png');
  const trayImg = fs.existsSync(trayPath)
    ? nativeImage.createFromPath(trayPath)
    : appIcon ?? nativeImage.createEmpty();
  tray = new Tray(trayImg);
  tray.setToolTip('AI Pro — 20+ AI 平台多账号工作台');
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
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


function webdavTargetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/\.(json|enc)$/i.test(trimmed)) return trimmed;
  return `${trimmed.replace(/\/+$/, '')}/ai-pro-config.encrypted.json`;
}

async function webdavRequest(
  method: string,
  body?: string
): Promise<{ ok: boolean; status: number; text?: string; error?: string }> {
  const settings = store.getSettings();
  const url = (settings.webdavUrl ?? '').trim();
  if (!url) return { ok: false, status: 0, error: '请先填写 WebDAV 地址' };
  if (!/^https?:\/\//i.test(url)) return { ok: false, status: 0, error: 'WebDAV 地址需以 http(s):// 开头' };
  const auth = Buffer.from(
    `${settings.webdavUser ?? ''}:${settings.webdavPassword ?? ''}`,
    'utf-8'
  ).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(webdavTargetUrl(url), {
      method,
      headers: {
        Authorization: `Basic ${auth}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      signal: controller.signal,
    });
    const text = method === 'GET' ? await res.text() : undefined;
    return { ok: res.ok, status: res.status, text, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'WebDAV 请求失败',
    };
  } finally {
    clearTimeout(timer);
  }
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
  ipcMain.handle('account:sync-profile', (_e, accountId: string) =>
    viewManager.syncAccountProfile(accountId, true)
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
  ipcMain.handle('webdav:test', async () => {
    const res = await webdavRequest('PROPFIND');
    // 404 = reachable + authorized, file just not uploaded yet.
    if (res.ok || res.status === 404) return { ok: true };
    return { ok: false, error: res.error || '连接失败' };
  });
  ipcMain.handle('webdav:sync-up', async (_e, syncPassword: string) => {
    try {
      const blob = encryptConfigJson(store.exportConfig(), syncPassword);
      const res = await webdavRequest('PUT', blob);
      return res.ok ? { ok: true } : { ok: false, error: res.error || '上传失败' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '加密失败' };
    }
  });
  ipcMain.handle('webdav:sync-down', async (_e, syncPassword: string) => {
    const res = await webdavRequest('GET');
    if (!res.ok || !res.text) {
      return { ok: false, error: res.status === 404 ? '远端还没有同步文件，请先上传' : res.error || '下载失败' };
    }
    try {
      const plain = decryptConfigJson(res.text, syncPassword);
      const imported = store.importConfig(plain);
      if (imported.ok) {
        const nextActive = store.getAll().activeAccountId;
        if (nextActive) void viewManager.activateAccount(nextActive);
        else viewManager.emitSnapshot();
      }
      return imported;
    } catch {
      return { ok: false, error: '解密失败：同步密码错误或远端文件已损坏' };
    }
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

  ipcMain.handle('settings:update', async (_e, patch: Partial<AppSettings>) => {
    const prev = store.getSettings();
    const next = store.updateSettings(patch);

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

  // ---------------------------------------------------------- 1.8.0 toolbox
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
  ipcMain.handle('toolbox:save-png-dataurl', async (_e, defaultName: string, dataUrl: string) => {
    if (!mainWindow) return { ok: false, error: '窗口未就绪' };
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) return { ok: false, error: '图片数据无效' };
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName,
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消' };
    fs.writeFileSync(res.filePath, Buffer.from(m[1], 'base64'));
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
  ipcMain.handle('toolbox:reading-mode', (_e, accountId: string | undefined, filter: string) =>
    viewManager.setReadingMode(accountId, filter)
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
  ipcMain.handle('toolbox:clipboard-read', () => clipboard.readText());
  ipcMain.on('toolbox:clipboard-write', (_e, text: string) => clipboard.writeText(text ?? ''));
  ipcMain.on('toolbox:notify', (_e, title: string, body: string) => {
    try {
      if (Notification.isSupported()) new Notification({ title, body }).show();
    } catch { /* notifications unavailable */ }
  });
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
  app.on('second-instance', (_e, argv) => {
    const link = argv.find((a) => a.startsWith('aipro://'));
    if (link) handleDeepLinkUrl(link);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLinkUrl(url);
  });

  app.whenReady().then(() => {
    try {
      if (process.defaultApp && process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('aipro', process.execPath, [path.resolve(process.argv[1])]);
      } else {
        app.setAsDefaultProtocolClient('aipro');
      }
    } catch { /* protocol registration is best-effort */ }
    const link = process.argv.find((a) => a.startsWith('aipro://'));
    if (link) {
      const parsed = parseDeepLink(link);
      if (parsed) pendingDeepLinkAccountId = parsed.accountId;
    }
    registerIpcHandlers();
    createWindow();
    if (pendingDeepLinkAccountId && mainWindow) {
      const id = pendingDeepLinkAccountId;
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow?.webContents.send('app:deep-link', id);
      });
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (idleLockTimer) {
      clearInterval(idleLockTimer);
      idleLockTimer = null;
    }
    updateService?.dispose();
    viewManager?.dispose();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
