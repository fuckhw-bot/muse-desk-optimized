import {
  BrowserWindow,
  Notification,
  WebContentsView,
  app,
  nativeTheme,
  session,
  shell,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { accountPlatform, PLATFORM_REGISTRY } from '../src/types';
import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AccountRuntimeState,
  AccountTab,
  AppSettings,
  AppSnapshot,
  DownloadItem,
  LoginCheckResult,
  NoteDraft,
  NoteItem,
  SharedExtension,
  SharedExtensionDraft,
  StageBounds,
  StorageUsage,
} from '../src/types';
import { parseCookies, platformCookieDomains } from '../src/lib/parsers';
import {
  canFetchProfile,
  isLoginUrl,
  nextProfileSyncState,
  PROFILE_MAX_ATTEMPTS,
  profileRetryDelayMs,
  type ProfileSyncEvent,
} from '../src/lib/loginState';
import { decideProfileUpdate } from '../src/lib/profileValidation';
import { extractAccentFromDataUrl } from './colorExtract';
import {
  AUDIT_EXTENSIONS_PROMPT,
  buildBatchSyncPrompt,
  buildSyncPrompt,
  parseAuditReply,
} from './extensions';
import { showWebContextMenu } from './menu';
import { clearHookIdentity, extractAndSyncProfile, probeLoginState } from './profileSync';
import { ConfigStore } from './store';
import {
  clickNewSideChat,
  extractLastAssistantReply,
  injectTheaterMessage,
} from './theater';

interface TabInstance {
  id: string;
  view: WebContentsView;
  title: string;
  url: string;
  loading: boolean;
  hadAuthenticatedPage: boolean;
}

interface AccountTabGroup {
  tabs: TabInstance[];
  activeTabId: string;
}

function cleanUserAgent(rawUa: string): string {
  return rawUa
    .replace(/\sElectron\/[^\s]+/g, '')
    .replace(/\sMuseDesk\/[^\s]+/g, '')
    .replace(/\smuse-desk\/[^\s]+/gi, '');
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://muse.ai';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return 'https://muse.ai';
  if (trimmed.includes('.') && !trimmed.includes(' ')) {
    return `https://${trimmed}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

function isPlaceholderAccountName(name: string): boolean {
  const t = name.trim();
  return (
    /^(Muse\s+\d+|主力号|备用号|新\s*Muse\s*账号|整理邮件)$/i.test(t) ||
    /^Muse[，,\-\s]/i.test(t) ||
    /助你办妥/i.test(t)
  );
}

export class ViewManager {
  private mainWindow: BrowserWindow;
  private store: ConfigStore;
  private accountTabs = new Map<string, AccountTabGroup>();
  private runtime = new Map<string, AccountRuntimeState>();
  private registeredSessions = new Set<string>();
  private appliedProxies = new Map<string, string>();
  private profileSyncTimers = new Map<string, NodeJS.Timeout[]>();
  private lastProfileSyncAt = new Map<string, number>();
  /** Extraction attempts since login was confirmed (reset on success/logout). */
  private profileSyncAttempts = new Map<string, number>();
  /** Last not-logged-in verdict time; hook values older than this are stale. */
  private lastNotLoggedInAt = new Map<string, number>();
  private profileSyncInFlight = new Set<string>();
  private lastProfileCheckAt = new Map<string, number>();
  private prewarmTimers: NodeJS.Timeout[] = [];
  private prewarmTriggered = false;
  private popoutWindows = new Set<BrowserWindow>();
  private stageBounds: StageBounds = { x: 0, y: 0, width: 0, height: 0 };
  private overlayVisible = false;
  private hibernateTimer: NodeJS.Timeout | null = null;
  private metricsTimer: NodeJS.Timeout | null = null;
  private cooldownTimer: NodeJS.Timeout | null = null;
  private profilePollTimer: NodeJS.Timeout | null = null;
  private snapshotTimer: NodeJS.Timeout | null = null;
  private onStateChanged?: () => void;
  private getWindowFlags: () => {
    isAlwaysOnTop: boolean;
    isLocked: boolean;
    micaActive: boolean;
    isMiniMode: boolean;
  };

  constructor(
    mainWindow: BrowserWindow,
    store: ConfigStore,
    getWindowFlags: () => {
      isAlwaysOnTop: boolean;
      isLocked: boolean;
      micaActive: boolean;
      isMiniMode: boolean;
    },
    onStateChanged?: () => void
  ) {
    this.mainWindow = mainWindow;
    this.store = store;
    this.getWindowFlags = getWindowFlags;
    this.onStateChanged = onStateChanged;

    for (const acct of this.store.getAccounts()) {
      this.runtime.set(acct.id, this.createDefaultRuntime(acct));
      if (acct.avatarUrl && (!acct.accentHexLight || !acct.accentHexDark)) {
        const extracted = extractAccentFromDataUrl(acct.avatarUrl);
        if (extracted) {
          this.store.updateAccount(acct.id, {
            accentHexLight: extracted.lightHex,
            accentHexDark: extracted.darkHex,
          });
        }
      }
    }

    this.hibernateTimer = setInterval(() => this.runAutoHibernate(), 60_000);
    this.metricsTimer = setInterval(() => this.refreshMemoryMetrics(), 10_000);
    this.cooldownTimer = setInterval(() => this.checkCooldowns(), 30_000);
    this.profilePollTimer = setInterval(() => this.pollVisibleAccountProfiles(), 30_000);
    nativeTheme.on('updated', () => this.emitSnapshot());
  }

  private createDefaultRuntime(account: Account): AccountRuntimeState {
    return {
      status: 'sleeping',
      currentUrl: account.url,
      pageTitle: account.name,
      canGoBack: false,
      canGoForward: false,
      hasUnread: false,
      lastActiveAt: Date.now(),
      tabs: [],
      activeTabId: null,
      authExpired: false,
      profileSyncState: 'unknown',
      profileSyncing: false,
    };
  }

  private getPartition(accountId: string): string {
    return `persist:muse-acct-${accountId}`;
  }

  private getOrInitRuntime(account: Account): AccountRuntimeState {
    let rt = this.runtime.get(account.id);
    if (!rt) {
      rt = this.createDefaultRuntime(account);
      this.runtime.set(account.id, rt);
    }
    return rt;
  }

  private syncTabListToRuntime(accountId: string): void {
    const rt = this.runtime.get(accountId);
    const group = this.accountTabs.get(accountId);
    if (!rt) return;
    if (!group) {
      rt.tabs = [];
      rt.activeTabId = null;
      return;
    }
    const serialized: AccountTab[] = group.tabs.map((t) => ({
      id: t.id,
      title: t.title,
      url: t.url,
      loading: t.loading,
    }));
    rt.tabs = serialized;
    rt.activeTabId = group.activeTabId;
  }

  private getActiveTab(accountId: string): TabInstance | null {
    const group = this.accountTabs.get(accountId);
    if (!group || group.tabs.length === 0) return null;
    return group.tabs.find((t) => t.id === group.activeTabId) ?? group.tabs[0];
  }

  private isAccountVisible(accountId: string): boolean {
    if (this.overlayVisible) return false;
    const split = this.store.getSplit();
    if (split.enabled) {
      return split.primaryId === accountId || split.secondaryId === accountId;
    }
    return this.store.getAll().activeAccountId === accountId;
  }

  private getVisibleIds(): string[] {
    const split = this.store.getSplit();
    if (split.enabled) {
      const ids: string[] = [];
      if (split.primaryId) ids.push(split.primaryId);
      if (split.secondaryId && split.secondaryId !== split.primaryId) {
        ids.push(split.secondaryId);
      }
      return ids;
    }
    const active = this.store.getAll().activeAccountId;
    return active ? [active] : [];
  }

  public getFocusedAccountId(): string | null {
    const split = this.store.getSplit();
    if (split.enabled) {
      return split.focusedPane === 'secondary' && split.secondaryId
        ? split.secondaryId
        : split.primaryId;
    }
    return this.store.getAll().activeAccountId;
  }

  private async applyProxyForAccount(account: Account): Promise<void> {
    const partition = this.getPartition(account.id);
    const effectiveProxy =
      account.proxyUrl.trim() || this.store.getSettings().globalProxyUrl.trim();
    if (this.appliedProxies.get(partition) === effectiveProxy) {
      return;
    }
    this.appliedProxies.set(partition, effectiveProxy);
    const ses = session.fromPartition(partition);
    if (effectiveProxy) {
      await ses.setProxy({ proxyRules: effectiveProxy });
    } else {
      await ses.setProxy({ mode: 'system' });
    }
  }

  private ensureDownloadListener(accountId: string): void {
    const partition = this.getPartition(accountId);
    if (this.registeredSessions.has(partition)) return;
    this.registeredSessions.add(partition);

    const ses = session.fromPartition(partition);
    // Deny device permissions by default; Muse only needs notifications.
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === 'notifications');
    });
    ses.setPermissionCheckHandler((_wc, permission) => permission === 'notifications');
    ses.on('will-download', (_event, item) => {
      const id = crypto.randomUUID();
      const sendUpdate = (state: DownloadItem['state']) => {
        if (this.mainWindow.isDestroyed()) return;
        const payload: DownloadItem = {
          id,
          accountId,
          filename: item.getFilename(),
          savePath: item.getSavePath(),
          receivedBytes: item.getReceivedBytes(),
          totalBytes: item.getTotalBytes(),
          state,
        };
        this.mainWindow.webContents.send('download:updated', payload);
      };

      let lastSent = 0;
      item.on('updated', (_ev, state) => {
        const now = Date.now();
        if (state !== 'interrupted' && now - lastSent < 250) return;
        lastSent = now;
        sendUpdate(state === 'interrupted' ? 'interrupted' : 'progressing');
      });

      item.once('done', (_ev, state) => {
        sendUpdate(
          state === 'completed'
            ? 'completed'
            : state === 'cancelled'
              ? 'cancelled'
              : 'interrupted'
        );
      });
    });
  }

  private attachInputShortcuts(wc: Electron.WebContents, accountId: string): void {
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const isCtrl = (input.control || input.meta) && !input.alt;
      if (!isCtrl) return;

      const sendAccel = (cmd: AcceleratorCommand) => {
        event.preventDefault();
        if (!this.mainWindow.isDestroyed()) {
          this.mainWindow.webContents.send('app:accelerator', cmd);
        }
      };

      if (/^[1-9]$/.test(input.key) && !input.shift) {
        sendAccel({ type: 'switch-index', index: Number(input.key) - 1 });
        return;
      }

      const lower = input.key.toLowerCase();
      if (input.key === 'ArrowDown' && !input.shift) {
        sendAccel({ type: 'cycle-account', delta: 1 });
      } else if (input.key === 'ArrowUp' && !input.shift) {
        sendAccel({ type: 'cycle-account', delta: -1 });
      } else if (lower === 's' && input.shift) {
        sendAccel({ type: 'smart-switch' });
      } else if (input.key === 'Tab') {
        sendAccel({ type: 'cycle-account', delta: input.shift ? -1 : 1 });
      } else if (lower === 'k' && !input.shift) {
        sendAccel({ type: 'command-palette' });
      } else if (lower === 'f' && !input.shift) {
        sendAccel({ type: 'find' });
      } else if (lower === 't' && !input.shift) {
        sendAccel({ type: 'new-tab' });
      } else if (lower === 'w' && !input.shift) {
        sendAccel({ type: 'close-tab' });
      } else if (lower === 'l' && !input.shift) {
        sendAccel({ type: 'lock-app' });
      } else if (lower === 'm' && !input.shift) {
        sendAccel({ type: 'toggle-mini' });
      } else if (input.key === '\\' && !input.shift) {
        sendAccel({ type: 'toggle-split' });
      } else if (lower === 'r' && !input.shift) {
        event.preventDefault();
        this.reload(accountId, false);
      } else if (input.key === '=' || input.key === '+') {
        event.preventDefault();
        this.setZoom('in', accountId);
      } else if (input.key === '-') {
        event.preventDefault();
        this.setZoom('out', accountId);
      } else if (input.key === '0' && !input.shift) {
        event.preventDefault();
        this.setZoom('reset', accountId);
      } else if (lower === 'n' && !input.shift) {
        sendAccel({ type: 'new-account' });
      } else if (input.key === ',' && !input.shift) {
        sendAccel({ type: 'open-settings' });
      }
    });
  }

  private configurePopupRouting(
    wc: Electron.WebContents,
    partition: string,
    ownerWindow: BrowserWindow,
    accountId: string
  ): void {
    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('mailto:') || url.startsWith('tel:')) {
        void shell.openExternal(url);
        return { action: 'deny' };
      }
      const isAuthLike =
        /oauth|login|signin|auth|accounts\.google|facebook|appleid|weixin|dingtalk|feishu/i.test(
          url
        );
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: isAuthLike ? 540 : 1120,
          height: isAuthLike ? 720 : 780,
          autoHideMenuBar: true,
          parent: ownerWindow,
          webPreferences: {
            partition,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    });

    wc.on('did-create-window', (popupWindow) => {
      popupWindow.setMenuBarVisibility(false);
      const popWc = popupWindow.webContents;
      popWc.setUserAgent(cleanUserAgent(popWc.getUserAgent()));
      this.configurePopupRouting(popWc, partition, popupWindow, accountId);
    });
  }

  private async spawnTabView(account: Account, targetUrl: string): Promise<TabInstance> {
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    await this.applyProxyForAccount(account);

    // Document-start identity hook: collects only, applied after login.
    const hookPreload = path.join(__dirname, 'profileHookPreload.js');
    const view = new WebContentsView({
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
        ...(fs.existsSync(hookPreload) ? { preload: hookPreload } : {}),
      },
    });

    const tab: TabInstance = {
      id: crypto.randomUUID(),
      view,
      title: account.name,
      url: normalizeUrl(targetUrl),
      loading: true,
      hadAuthenticatedPage: false,
    };

    const wc = view.webContents;
    wc.setUserAgent(cleanUserAgent(wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    wc.setZoomFactor(account.zoomFactor || 1);
    // Keep background prewarmed views unthrottled until first load completes
    wc.setBackgroundThrottling(false);

    this.configurePopupRouting(wc, partition, this.mainWindow, account.id);
    this.attachInputShortcuts(wc, account.id);

    let crashReloads = 0;
    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit' || wc.isDestroyed()) return;
      const rt = this.runtime.get(account.id);
      if (rt) {
        rt.status = 'error';
        rt.errorMessage = `页面进程退出（${details.reason}），正在恢复…`;
      }
      this.emitSnapshot();
      if (crashReloads < 2) {
        crashReloads += 1;
        setTimeout(() => { if (!wc.isDestroyed()) wc.reload(); }, 800);
      }
    });
    wc.on('unresponsive', () => {
      const rt = this.runtime.get(account.id);
      if (rt && rt.status === 'active') {
        rt.errorMessage = '页面暂时无响应，可尝试刷新';
        this.emitSnapshot();
      }
    });

    wc.on('context-menu', (_e, params) => {
      if (!this.mainWindow.isDestroyed()) {
        showWebContextMenu(this.mainWindow, this, account.id, wc, params, true);
      }
    });

    const isActiveTab = () => this.getActiveTab(account.id)?.id === tab.id;

    const syncNav = () => {
      if (wc.isDestroyed()) return;
      const currentUrl = wc.getURL() || tab.url;
      tab.url = currentUrl;

      const rt = this.runtime.get(account.id);
      if (!rt) return;

      if (currentUrl.startsWith('http') && isActiveTab()) {
        // A non-login URL is NOT proof of login (guest chat / marketing
        // pages share the app URL). Navigation only schedules a login
        // check; avatar/name fetch waits for a logged_in verdict, which
        // is also how the login-page -> app-page transition is caught
        // (did-navigate-in-page fires for SPA logins).
        if (isLoginUrl(accountPlatform(account), currentUrl)) {
          this.applyNotLoggedIn(account.id, tab);
        } else {
          this.scheduleProfileCheck(account.id, 700);
        }
      }

      if (isActiveTab()) {
        rt.currentUrl = currentUrl;
        rt.canGoBack = wc.navigationHistory.canGoBack();
        rt.canGoForward = wc.navigationHistory.canGoForward();
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    };

    wc.on('did-start-loading', () => {
      tab.loading = true;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.status = 'loading';
        rt.errorMessage = undefined;
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    });

    wc.on('did-stop-loading', () => {
      tab.loading = false;
      wc.setBackgroundThrottling(true);
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab() && rt.status !== 'error') {
        rt.status = 'active';
      }
      wc.setZoomFactor(this.store.getAccount(account.id)?.zoomFactor || 1);
      syncNav(); // schedules the login check; fetch is login-gated
    });

    wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      tab.loading = false;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.status = 'error';
        rt.errorMessage = `${errorDescription} (${errorCode}) · ${validatedURL}`;
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    });

    wc.on('did-navigate', () => syncNav());
    wc.on('did-navigate-in-page', () => syncNav());

    wc.on('page-title-updated', (_event, title) => {
      const changed = tab.title !== title;
      tab.title = title || account.name;
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab()) {
        rt.pageTitle = tab.title;
      }
      if (
        changed &&
        !this.isAccountVisible(account.id) &&
        !this.store.getSettings().muteNotifications
      ) {
        if (rt) rt.hasUnread = true;
      }
      this.syncTabListToRuntime(account.id);
      this.emitSnapshot();
    });

    wc.on('focus', () => {
      const split = this.store.getSplit();
      if (split.enabled) {
        if (split.primaryId === account.id && split.focusedPane !== 'primary') {
          this.store.updateSplit({ focusedPane: 'primary' });
          this.emitSnapshot();
        } else if (split.secondaryId === account.id && split.focusedPane !== 'secondary') {
          this.store.updateSplit({ focusedPane: 'secondary' });
          this.emitSnapshot();
        }
      }
    });

    wc.on('found-in-page', (_event, result) => {
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('find:result', {
          activeMatchOrdinal: result.activeMatchOrdinal,
          matches: result.matches,
        });
      }
    });

    view.setVisible(false);
    this.mainWindow.contentView.addChildView(view);
    void wc.loadURL(tab.url);
    return tab;
  }

  private async ensureAccountHasTab(account: Account): Promise<TabInstance> {
    const existingGroup = this.accountTabs.get(account.id);
    if (existingGroup && existingGroup.tabs.length > 0) {
      return (
        existingGroup.tabs.find((t) => t.id === existingGroup.activeTabId) ??
        existingGroup.tabs[0]
      );
    }

    this.enforceLiveCap(account.id);
    const rt = this.getOrInitRuntime(account);
    rt.status = 'loading';
    rt.errorMessage = undefined;
    rt.lastActiveAt = Date.now();

    const firstTab = await this.spawnTabView(account, account.url);
    this.accountTabs.set(account.id, {
      tabs: [firstTab],
      activeTabId: firstTab.id,
    });
    this.syncTabListToRuntime(account.id);
    this.emitSnapshot();
    return firstTab;
  }

  public schedulePrewarm(): void {
    if (this.prewarmTriggered || !this.store.getSettings().preloadAccounts) return;
    this.prewarmTriggered = true;

    const activeId = this.store.getAll().activeAccountId;
    const totalGB = Math.round(os.totalmem() / 1024 ** 3);
    const prewarmCap = totalGB <= 8 ? 0 : totalGB <= 16 ? 2 : 3;
    if (prewarmCap === 0) return;
    const candidates = this.store
      .getAccounts()
      .filter((a) => a.id !== activeId && !this.accountTabs.has(a.id))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned))
      .slice(0, prewarmCap);

    candidates.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        if (!this.store.getSettings().preloadAccounts) return;
        if (!this.accountTabs.has(acct.id)) {
          void this.ensureAccountHasTab(acct);
        }
      }, 2000 + idx * 2500);
      this.prewarmTimers.push(timer);
    });
  }

  private clearProfileSyncTimers(accountId: string): void {
    const timers = this.profileSyncTimers.get(accountId);
    if (timers) {
      for (const t of timers) clearTimeout(t);
      this.profileSyncTimers.delete(accountId);
    }
  }

  private setProfileSyncState(accountId: string, event: ProfileSyncEvent): void {
    const rt = this.runtime.get(accountId);
    if (!rt) return;
    const prev = rt.profileSyncState ?? 'unknown';
    const next = nextProfileSyncState(prev, event);
    rt.profileSyncState = next;
    rt.profileSyncing = next === 'logged_in_syncing';
    if (next !== prev) this.emitSnapshot();
  }

  /**
   * Verdict: not logged in. Show 未登录， cancel pending fetches, drop
   * hook-collected identity, and PRESERVE cached avatar/name (never
   * overwrite with placeholder, never mark sync failed).
   */
  private applyNotLoggedIn(accountId: string, tab?: TabInstance): void {
    const rt = this.runtime.get(accountId);
    this.clearProfileSyncTimers(accountId);
    this.profileSyncAttempts.delete(accountId);
    this.lastNotLoggedInAt.set(accountId, Date.now());
    if (rt) {
      rt.needsLogin = true;
      if (tab?.hadAuthenticatedPage) rt.authExpired = true;
    }
    this.setProfileSyncState(accountId, 'not_logged_in');
    const active = tab ?? this.getActiveTab(accountId);
    if (active && !active.view.webContents.isDestroyed()) {
      void clearHookIdentity(active.view.webContents);
    }
    this.emitSnapshot();
  }

  /** Debounced login check (navigation / open / SPA login transition). */
  private scheduleProfileCheck(accountId: string, delayMs: number, force = false): void {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) === 'custom') return;
    this.clearProfileSyncTimers(accountId);
    const timer = setTimeout(
      () => void this.checkLoginAndSync(accountId, force),
      delayMs
    );
    this.profileSyncTimers.set(accountId, [timer]);
  }

  private pollVisibleAccountProfiles(): void {
    if (this.mainWindow.isDestroyed() || !this.mainWindow.isVisible()) return;
    for (const id of this.getVisibleIds()) {
      const acct = this.store.getAccount(id);
      if (!acct || accountPlatform(acct) === 'custom') continue;
      if (acct.customName && acct.customAvatar) continue;
      const rt = this.runtime.get(id);
      const state = rt?.profileSyncState ?? 'unknown';
      // Not logged in: no fetch, no retry loop. The login transition
      // (navigation) re-triggers the check.
      if (state === 'not_logged_in' || state === 'checking' ||
          state === 'logged_in_syncing') continue;
      const tab = this.getActiveTab(acct.id);
      if (!tab || tab.loading || tab.view.webContents.isDestroyed()) continue;
      // Periodic refresh only while (previously confirmed) logged in:
      // synced accounts refresh at most every 10 minutes; sync_failed
      // retries after the longest backoff. Unknown accounts get a check.
      const lastSync = this.lastProfileSyncAt.get(id) ?? 0;
      const lastCheck = this.lastProfileCheckAt.get(id) ?? 0;
      if (state === 'synced' && Date.now() - lastSync < 10 * 60_000) continue;
      // Uncertain with a complete cache: candidates were rejected and the
      // cache kept; re-check on the synced cadence, not in a retry loop.
      if (state === 'sync_uncertain' && acct.avatarUrl &&
          !isPlaceholderAccountName(acct.name) &&
          Date.now() - lastSync < 10 * 60_000) continue;
      if ((state === 'sync_failed' || state === 'sync_uncertain') &&
          Date.now() - lastCheck < profileRetryDelayMs(PROFILE_MAX_ATTEMPTS)) continue;
      void this.checkLoginAndSync(acct.id, false);
    }
  }

  /**
   * Login-gated sync entry point. Probes URL+DOM first; only a
   * logged_in verdict enters logged_in_syncing and fetches identity.
   * `force` (manual 同步形象） overrides custom name/avatar protection,
   * never the login gate.
   */
  public async syncAccountProfile(
    accountId: string,
    force = false
  ): Promise<{ name?: string; avatarUrl?: string } | null> {
    return this.checkLoginAndSync(accountId, force);
  }

  private async checkLoginAndSync(
    accountId: string,
    force: boolean
  ): Promise<{ name?: string; avatarUrl?: string } | null> {
    const account = this.store.getAccount(accountId);
    if (!account || accountPlatform(account) === 'custom') return null;
    const platform = accountPlatform(account);
    const activeTab = this.getActiveTab(accountId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;
    if (this.profileSyncInFlight.has(accountId)) return null;
    this.profileSyncInFlight.add(accountId);
    this.lastProfileCheckAt.set(accountId, Date.now());
    try {
      const rt = this.runtime.get(accountId);
      const wasSynced = rt?.profileSyncState === 'synced';
      this.setProfileSyncState(accountId, 'check_started');
      const probe = await probeLoginState(activeTab.view.webContents, platform);
      if (activeTab.view.webContents.isDestroyed()) return null;

      if (probe.verdict === 'not_logged_in') {
        this.applyNotLoggedIn(accountId, activeTab);
        return null;
      }
      if (probe.verdict === 'unknown') {
        // Page still rendering / ambiguous: retry the CHECK a few times
        // with backoff, fetching nothing. Exhausted -> unknown (not
        // failed, not 未登录）; next navigation/open/poll re-checks.
        const attempts = (this.profileSyncAttempts.get(accountId) ?? 0) + 1;
        this.profileSyncAttempts.set(accountId, attempts);
        if (attempts < PROFILE_MAX_ATTEMPTS) {
          this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts), force);
        } else {
          this.profileSyncAttempts.delete(accountId);
          this.setProfileSyncState(accountId, 'verdict_unknown');
        }
        return null;
      }

      // Logged in (possibly the login -> app transition).
      activeTab.hadAuthenticatedPage = true;
      if (rt) {
        rt.needsLogin = false;
        rt.authExpired = false;
      }
      this.setProfileSyncState(accountId, 'login_detected');
      if (!canFetchProfile(rt?.profileSyncState ?? 'unknown')) return null;

      // Already synced and fresh: periodic/open checks stop here.
      const lastSync = this.lastProfileSyncAt.get(accountId) ?? 0;
      if (!force && wasSynced && account.avatarUrl &&
          Date.now() - lastSync < 10 * 60_000) {
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, 'sync_succeeded');
        return { name: account.name, avatarUrl: account.avatarUrl };
      }

      const ses = session.fromPartition(this.getPartition(accountId));
      const profile = await extractAndSyncProfile(
        activeTab.view.webContents,
        ses,
        platform,
        this.lastNotLoggedInAt.get(accountId) ?? 0
      );

      // Logout / navigation mid-fetch: re-probe and discard rather than
      // applying identity to a logged-out (or different) session.
      if (activeTab.view.webContents.isDestroyed()) return null;
      const recheck = await probeLoginState(activeTab.view.webContents, platform);
      if (recheck.verdict === 'not_logged_in') {
        this.applyNotLoggedIn(accountId, activeTab);
        return null;
      }
      if (recheck.verdict !== 'logged_in') {
        this.setProfileSyncState(accountId, 'check_started');
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(0), force);
        return null;
      }

      const fresh = this.store.getAccount(accountId) ?? account;
      // Confidence gate: a candidate weaker than the cached avatar/name
      // (e.g. a file icon or chat title that slipped past extraction, or
      // any generic-chrome image) must never overwrite a good cache.
      // Confidence is persisted so this survives restarts.
      const decision = decideProfileUpdate(
        {
          name: fresh.name,
          nameIsPlaceholder: isPlaceholderAccountName(fresh.name),
          nameConfidence: fresh.profileNameConfidence,
          avatarUrl: fresh.avatarUrl,
          avatarConfidence: fresh.profileAvatarConfidence,
          customName: fresh.customName,
          customAvatar: fresh.customAvatar,
        },
        profile ?? {},
        { force }
      );
      const patch: Partial<Account> = {};
      if (decision.applyName && profile?.name) {
        if (profile.name !== fresh.name) {
          patch.name = profile.name;
          patch.avatarText = profile.name.slice(0, 1).toUpperCase();
        }
        patch.profileNameConfidence = decision.nameConfidence;
        if (force) patch.customName = false;
      }
      if (decision.applyAvatar && profile?.avatarUrl) {
        if (profile.avatarUrl !== fresh.avatarUrl) {
          patch.avatarUrl = profile.avatarUrl;
          const extracted = extractAccentFromDataUrl(profile.avatarUrl);
          if (extracted) {
            patch.accentHexLight = extracted.lightHex;
            patch.accentHexDark = extracted.darkHex;
          }
        }
        patch.profileAvatarConfidence = decision.avatarConfidence;
        if (force) patch.customAvatar = false;
      }
      if (profile?.scheduledTasks && platform === 'muse') {
        if (JSON.stringify(fresh.scheduledTasks ?? []) !==
            JSON.stringify(profile.scheduledTasks)) {
          patch.scheduledTasks = profile.scheduledTasks;
        }
      }
      if (Object.keys(patch).length > 0) {
        this.store.updateAccount(accountId, patch);
      }

      // Report the applied-or-kept identity, never a rejected candidate
      // (the account modal displays this result).
      const result = {
        name: decision.applyName
          ? profile?.name
          : isPlaceholderAccountName(fresh.name) ? undefined : fresh.name,
        avatarUrl: decision.applyAvatar ? profile?.avatarUrl : fresh.avatarUrl,
      };
      const uncertain = Boolean(profile?.uncertain || decision.uncertain);
      if (uncertain) {
        // Reason codes only (no identity data): why the cache was kept.
        console.warn(
          '[profile-sync] uncertain, cache kept:',
          [...(profile?.rejectedReasons ?? []), ...decision.rejected].join(', ')
        );
      }
      const haveAvatar = Boolean(
        decision.applyAvatar || fresh.avatarUrl || fresh.customAvatar
      );
      const haveName = Boolean(
        decision.applyName || fresh.customName ||
        !isPlaceholderAccountName(fresh.name)
      );
      if (haveAvatar && haveName && !uncertain) {
        this.lastProfileSyncAt.set(accountId, Date.now());
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, 'sync_succeeded');
        this.emitSnapshot();
        return result;
      }
      if (haveAvatar && haveName && uncertain) {
        // Candidates were rejected / weaker than the cache and the cache
        // was kept. That is not a successful sync: mark uncertain (the
        // poll re-checks on the 10-minute cadence while cache is whole).
        this.lastProfileSyncAt.set(accountId, Date.now());
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, 'sync_uncertain');
        this.emitSnapshot();
        return result;
      }
      // Logged in but identity not rendered/validated yet: backoff retry,
      // still gated on a fresh logged_in verdict each attempt.
      const attempts = (this.profileSyncAttempts.get(accountId) ?? 0) + 1;
      this.profileSyncAttempts.set(accountId, attempts);
      if (attempts < PROFILE_MAX_ATTEMPTS) {
        this.setProfileSyncState(accountId, 'check_started');
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts), force);
      } else {
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(
          accountId,
          uncertain ? 'sync_uncertain' : 'sync_failed'
        );
      }
      this.emitSnapshot();
      return result;
    } finally {
      this.profileSyncInFlight.delete(accountId);
    }
  }

  /** Live tab for automation, spawning (hidden) + waiting for load if needed. */
  private async ensureAutomationTab(accountId: string): Promise<TabInstance | null> {
    const acct = this.store.getAccount(accountId);
    if (!acct) return null;
    let tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      tab = await this.ensureAccountHasTab(acct);
    }
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return null;
    if (wc.isLoading()) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        wc.once('did-stop-loading', done);
        setTimeout(done, 15_000);
      });
    }
    return wc.isDestroyed() ? null : tab;
  }

  public async theaterExtractLastReply(accountId: string): Promise<string | null> {
    // Generic composer/bubble heuristics; Muse selectors are exact,
    // other platforms are best-effort.
    const tab = await this.ensureAutomationTab(accountId);
    if (!tab) return null;
    return extractLastAssistantReply(tab.view.webContents);
  }

  public async theaterSendText(
    accountId: string,
    text: string,
    autoSend: boolean
  ): Promise<boolean> {
    const tab = await this.ensureAutomationTab(accountId);
    if (!tab) return false;
    return injectTheaterMessage(tab.view.webContents, text, autoSend);
  }

  public async theaterNewSideChat(accountId: string): Promise<boolean> {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== 'muse') return false;
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    return clickNewSideChat(tab.view.webContents);
  }

  public addExtension(draft: SharedExtensionDraft): SharedExtension {
    const ext = this.store.addExtension(draft);
    this.emitSnapshot();
    return ext;
  }

  public updateExtension(id: string, patch: Partial<SharedExtension>): void {
    this.store.updateExtension(id, patch);
    this.emitSnapshot();
  }

  public deleteExtension(id: string): void {
    this.store.deleteExtension(id);
    this.emitSnapshot();
  }

  public async auditAccountExtensions(accountId: string): Promise<boolean> {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== 'muse') return false;
    if (!this.getActiveTab(accountId)) {
      await this.activateAccount(accountId);
    }
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    return injectTheaterMessage(tab.view.webContents, AUDIT_EXTENSIONS_PROMPT, true);
  }

  public async importExtensionsFromReply(
    accountId: string
  ): Promise<{ ok: boolean; imported: number; error?: string }> {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) !== 'muse') {
      return { ok: false, imported: 0, error: '技能/MCP 盘点仅支持 Muse 账号，Hark 账号已跳过' };
    }
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, imported: 0, error: '目标账号尚未加载或已休眠' };
    }
    const reply = await extractLastAssistantReply(tab.view.webContents, 12000);
    if (!reply) {
      return { ok: false, imported: 0, error: '未抓取到盘点回复，请确认 Muse 已回复完成' };
    }
    const items = parseAuditReply(reply, accountId);
    if (items.length === 0) {
      return {
        ok: false,
        imported: 0,
        error: '回复中未解析到有效的 Skill 或 MCP JSON 数据',
      };
    }
    const count = this.store.upsertExtensionsFromAudit(accountId, items);
    this.emitSnapshot();
    return { ok: true, imported: count };
  }

  public async syncExtensionToAccount(
    extensionId: string,
    targetAccountId: string
  ): Promise<{ ok: boolean; error?: string }> {
    const ext = this.store.getExtension(extensionId);
    if (!ext) return { ok: false, error: '未找到该扩展记录' };
    const target = this.store.getAccount(targetAccountId);
    if (!target || accountPlatform(target) !== 'muse') {
      return { ok: false, error: '技能/MCP 同步仅支持 Muse 账号，Hark 账号已跳过' };
    }
    if (!this.getActiveTab(targetAccountId)) {
      await this.activateAccount(targetAccountId);
    }
    const tab = this.getActiveTab(targetAccountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, error: '目标账号窗口未就绪' };
    }
    const ok = await injectTheaterMessage(
      tab.view.webContents,
      buildSyncPrompt(ext),
      true
    );
    if (!ok) {
      return { ok: false, error: '未找到目标账号输入框，请先切到对话界面' };
    }
    this.store.updateExtension(ext.id, {
      installedAccountIds: Array.from(
        new Set([...ext.installedAccountIds, targetAccountId])
      ),
    });
    this.emitSnapshot();
    return { ok: true };
  }

  public async syncAllExtensionsToAccount(
    targetAccountId: string,
    kind: 'all' | 'mcp' | 'skill' = 'all'
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    const target = this.store.getAccount(targetAccountId);
    if (!target || accountPlatform(target) !== 'muse') {
      return { ok: false, count: 0, error: '技能/MCP 同步仅支持 Muse 账号，Hark 账号已跳过' };
    }
    const pending = this.store.getExtensions().filter((ext) => {
      if (kind !== 'all' && ext.kind !== kind) return false;
      if (ext.installedAccountIds.includes(targetAccountId)) return false;
      return true;
    });
    if (pending.length === 0) {
      return {
        ok: false,
        count: 0,
        error: '该账号已包含当前列表全部项目',
      };
    }

    if (!this.getActiveTab(targetAccountId)) {
      await this.activateAccount(targetAccountId);
    }
    const tab = this.getActiveTab(targetAccountId);
    if (!tab || tab.view.webContents.isDestroyed()) {
      return { ok: false, count: 0, error: '目标账号窗口未就绪' };
    }

    const ok = await injectTheaterMessage(
      tab.view.webContents,
      buildBatchSyncPrompt(pending),
      true
    );
    if (!ok) {
      return {
        ok: false,
        count: 0,
        error: '未找到目标账号输入框，请先切到对话界面',
      };
    }

    for (const ext of pending) {
      this.store.updateExtension(ext.id, {
        installedAccountIds: Array.from(
          new Set([...ext.installedAccountIds, targetAccountId])
        ),
      });
    }
    this.emitSnapshot();
    return { ok: true, count: pending.length };
  }

  public async createTab(accountId?: string, url?: string): Promise<void> {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;

    const group = this.accountTabs.get(account.id);
    if (!group || group.tabs.length === 0) {
      await this.activateAccount(account.id);
      if (url) {
        const active = this.getActiveTab(account.id);
        if (active && !active.view.webContents.isDestroyed()) {
          void active.view.webContents.loadURL(normalizeUrl(url));
        }
      }
      return;
    }

    const tab = await this.spawnTabView(account, url || account.url);
    group.tabs.push(tab);
    group.activeTabId = tab.id;

    const rt = this.getOrInitRuntime(account);
    rt.status = 'loading';
    rt.currentUrl = tab.url;
    rt.pageTitle = tab.title;
    rt.canGoBack = false;
    rt.canGoForward = false;
    rt.errorMessage = undefined;
    rt.lastActiveAt = Date.now();

    this.syncTabListToRuntime(account.id);
    this.syncLayout();
    this.emitSnapshot();
  }

  public async switchTab(accountId: string, tabId: string): Promise<void> {
    const group = this.accountTabs.get(accountId);
    if (!group) return;
    const target = group.tabs.find((t) => t.id === tabId);
    if (!target) return;

    group.activeTabId = target.id;
    const rt = this.runtime.get(accountId);
    if (rt && !target.view.webContents.isDestroyed()) {
      const wc = target.view.webContents;
      rt.status = target.loading ? 'loading' : 'active';
      rt.currentUrl = wc.getURL() || target.url;
      rt.pageTitle = target.title;
      rt.canGoBack = wc.navigationHistory.canGoBack();
      rt.canGoForward = wc.navigationHistory.canGoForward();
      rt.errorMessage = undefined;
      rt.lastActiveAt = Date.now();
    }

    this.syncTabListToRuntime(accountId);
    this.syncLayout();
    this.emitSnapshot();
    this.scheduleProfileCheck(accountId, 700);
  }

  public async closeTab(accountId: string, tabId: string): Promise<void> {
    const group = this.accountTabs.get(accountId);
    if (!group || group.tabs.length <= 1) return;

    const idx = group.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const [removed] = group.tabs.splice(idx, 1);

    try {
      this.mainWindow.contentView.removeChildView(removed.view);
      if (!removed.view.webContents.isDestroyed()) {
        removed.view.webContents.close();
      }
    } catch {
      // Ignore cleanup errors
    }

    if (group.activeTabId === tabId) {
      const next = group.tabs[Math.min(idx, group.tabs.length - 1)];
      await this.switchTab(accountId, next.id);
    } else {
      this.syncTabListToRuntime(accountId);
      this.emitSnapshot();
    }
  }

  public syncLayout(): void {
    const visibleIds = new Set(this.getVisibleIds());
    const split = this.store.getSplit();
    const { x, y, width, height } = this.stageBounds;
    const canShow = !this.overlayVisible && width > 40 && height > 40;

    for (const [acctId, group] of this.accountTabs.entries()) {
      const acctVisible = canShow && visibleIds.has(acctId);
      for (const tab of group.tabs) {
        const isActiveTab = tab.id === group.activeTabId;
        if (!acctVisible || !isActiveTab) {
          tab.view.setVisible(false);
          continue;
        }

        if (
          split.enabled &&
          split.primaryId &&
          split.secondaryId &&
          split.primaryId !== split.secondaryId
        ) {
          const dividerGap = 8;
          const leftWidth = Math.max(160, Math.floor((width - dividerGap) * split.ratio));
          const rightWidth = Math.max(160, width - dividerGap - leftWidth);
          if (acctId === split.primaryId) {
            tab.view.setBounds({ x, y, width: leftWidth, height });
          } else {
            tab.view.setBounds({ x: x + leftWidth + dividerGap, y, width: rightWidth, height });
          }
        } else {
          tab.view.setBounds({ x, y, width, height });
        }
        tab.view.setVisible(true);
      }
    }
  }

  public setStageBounds(bounds: StageBounds): void {
    this.stageBounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    };
    this.syncLayout();
  }

  public setOverlayVisible(visible: boolean): void {
    this.overlayVisible = visible;
    this.syncLayout();
  }

  public async captureStageSnapshot(): Promise<string | null> {
    const focusedId = this.getFocusedAccountId();
    if (!focusedId) return null;
    const activeTab = this.getActiveTab(focusedId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;

    try {
      const img = await activeTab.view.webContents.capturePage();
      if (img.isEmpty()) return null;
      const resized = img.resize({ width: 960 });
      const jpeg = resized.toJPEG(68);
      return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------- 1.8.0 toolbox
  /** Extract visible page text + selection from an account's active tab. */
  public async extractPage(
    accountId?: string
  ): Promise<{ title: string; url: string; text: string; selection: string } | null> {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const tab = await this.ensureAutomationTab(targetId);
    if (!tab) return null;
    try {
      const result = (await tab.view.webContents.executeJavaScript(
        `(() => ({
          title: document.title || '',
          url: location.href,
          text: (document.body ? document.body.innerText : '').slice(0, 200000),
          selection: String(window.getSelection ? window.getSelection() : '').slice(0, 20000),
        }))()`,
        true
      )) as { title: string; url: string; text: string; selection: string };
      return result;
    } catch {
      return null;
    }
  }

  /** Full-resolution PNG of an account's active tab (for screenshot save). */
  public async captureAccountPng(accountId?: string): Promise<Buffer | null> {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const tab = this.getActiveTab(targetId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    // Hidden views (toolbox overlay open) may not paint; briefly show the
    // view so capturePage gets a fresh frame, then restore layout.
    const wasHidden = this.overlayVisible;
    try {
      if (wasHidden) {
        tab.view.setVisible(true);
        await new Promise<void>((resolve) => setTimeout(resolve, 150));
      }
      const img = await tab.view.webContents.capturePage();
      if (img.isEmpty()) return null;
      return img.toPNG();
    } catch {
      return null;
    } finally {
      if (wasHidden) this.syncLayout();
    }
  }

  /** Per-account cache size + cookie count (storage analyzer). */
  public async accountStorage(): Promise<
    { accountId: string; cacheBytes: number; cookieCount: number }[]
  > {
    const out: { accountId: string; cacheBytes: number; cookieCount: number }[] = [];
    for (const acct of this.store.getAccounts()) {
      const ses = session.fromPartition(this.getPartition(acct.id));
      let cacheBytes = 0;
      let cookieCount = 0;
      try { cacheBytes = await ses.getCacheSize(); } catch { /* ignore */ }
      try { cookieCount = (await ses.cookies.get({})).length; } catch { /* ignore */ }
      out.push({ accountId: acct.id, cacheBytes, cookieCount });
    }
    return out;
  }

  /** Clear one account's HTTP cache only; login cookies are kept. */
  public async clearAccountCache(
    accountId: string
  ): Promise<{ ok: boolean; freedBytes?: number; error?: string }> {
    try {
      const ses = session.fromPartition(this.getPartition(accountId));
      const before = await ses.getCacheSize().catch(() => 0);
      await ses.clearCache();
      const after = await ses.getCacheSize().catch(() => 0);
      return { ok: true, freedBytes: Math.max(0, before - after) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '清理缓存失败' };
    }
  }

  /** Reading mode: CSS filter on the page root ('' removes it). */
  public async setReadingMode(accountId: string | undefined, filter: string): Promise<boolean> {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return false;
    const tab = this.getActiveTab(targetId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    const safe = /^[a-z0-9().\s-]+$/i.test(filter) ? filter : '';
    try {
      await tab.view.webContents.executeJavaScript(
        `(() => { document.documentElement.style.filter = ${JSON.stringify(safe)}; return true; })()`,
        true
      );
      return true;
    } catch {
      return false;
    }
  }

  public async popOutAccount(accountId: string): Promise<void> {
    const account = this.store.getAccount(accountId);
    if (!account) return;
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    await this.applyProxyForAccount(account);

    const activeTab = this.getActiveTab(accountId);
    const targetUrl =
      activeTab && !activeTab.view.webContents.isDestroyed()
        ? activeTab.view.webContents.getURL() || account.url
        : account.url;

    const win = new BrowserWindow({
      width: 1160,
      height: 780,
      title: `AI Pro · ${account.note?.trim() || account.name}`,
      autoHideMenuBar: true,
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
      },
    });

    const wc = win.webContents;
    wc.setUserAgent(cleanUserAgent(wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    wc.setZoomFactor(account.zoomFactor || 1);
    this.configurePopupRouting(wc, partition, win, account.id);

    wc.on('context-menu', (_e, params) => {
      if (!win.isDestroyed()) {
        showWebContextMenu(win, this, account.id, wc, params, false);
      }
    });

    this.popoutWindows.add(win);
    win.on('closed', () => this.popoutWindows.delete(win));
    void win.loadURL(normalizeUrl(targetUrl));
  }

  public async activateAccount(id: string, pane?: 'primary' | 'secondary'): Promise<void> {
    const account = this.store.getAccount(id);
    if (!account) return;

    const split = this.store.getSplit();
    if (pane === 'secondary') {
      const primaryId =
        split.primaryId && split.primaryId !== id
          ? split.primaryId
          : this.store.getAll().activeAccountId;
      this.store.updateSplit({
        enabled: true,
        primaryId: primaryId && primaryId !== id ? primaryId : id,
        secondaryId: id,
        focusedPane: 'secondary',
      });
    } else if (split.enabled) {
      if (split.secondaryId === id) {
        this.store.updateSplit({ focusedPane: 'secondary' });
      } else {
        this.store.updateSplit({ primaryId: id, focusedPane: 'primary' });
      }
      this.store.setActiveAccountId(id);
    } else {
      this.store.setActiveAccountId(id);
      this.store.updateSplit({ primaryId: id });
    }

    const rt = this.getOrInitRuntime(account);
    rt.hasUnread = false;
    rt.lastActiveAt = Date.now();

    await this.ensureAccountHasTab(account);
    this.syncLayout();
    this.emitSnapshot();
    // Account open: confirm login, then sync if logged in.
    this.scheduleProfileCheck(id, 900);
  }

  public async setSplitEnabled(enabled: boolean, secondaryId?: string | null): Promise<void> {
    const accounts = this.store.getAccounts();
    const currentActive = this.store.getAll().activeAccountId ?? accounts[0]?.id ?? null;
    if (!enabled) {
      this.store.updateSplit({ enabled: false, focusedPane: 'primary' });
      this.syncLayout();
      this.emitSnapshot();
      return;
    }

    const primaryId = this.store.getSplit().primaryId ?? currentActive;
    const candidateSecondary =
      secondaryId && secondaryId !== primaryId
        ? secondaryId
        : this.store.getSplit().secondaryId && this.store.getSplit().secondaryId !== primaryId
          ? this.store.getSplit().secondaryId
          : accounts.find((a) => a.id !== primaryId)?.id ?? null;

    if (!primaryId || !candidateSecondary) {
      this.store.updateSplit({ enabled: false });
      this.emitSnapshot();
      return;
    }

    this.store.updateSplit({
      enabled: true,
      primaryId,
      secondaryId: candidateSecondary,
      focusedPane: 'primary',
    });

    const primaryAcct = this.store.getAccount(primaryId);
    const secondaryAcct = this.store.getAccount(candidateSecondary);
    if (primaryAcct) await this.ensureAccountHasTab(primaryAcct);
    if (secondaryAcct) await this.ensureAccountHasTab(secondaryAcct);
    this.syncLayout();
    this.emitSnapshot();
  }

  public async setFocusedPane(pane: 'primary' | 'secondary'): Promise<void> {
    this.store.updateSplit({ focusedPane: pane });
    const focusedId = this.getFocusedAccountId();
    if (focusedId) {
      const rt = this.runtime.get(focusedId);
      if (rt) {
        rt.hasUnread = false;
        rt.lastActiveAt = Date.now();
      }
    }
    this.emitSnapshot();
  }

  public async setSplitRatio(ratio: number): Promise<void> {
    this.store.updateSplit({ ratio });
    this.syncLayout();
    this.emitSnapshot();
  }

  public hibernateAccount(id: string): void {
    const group = this.accountTabs.get(id);
    if (group) {
      for (const tab of group.tabs) {
        try {
          this.mainWindow.contentView.removeChildView(tab.view);
          if (!tab.view.webContents.isDestroyed()) {
            tab.view.webContents.close();
          }
        } catch {
          // Ignore cleanup errors during shutdown
        }
      }
      this.accountTabs.delete(id);
    }

    const account = this.store.getAccount(id);
    if (account) {
      const rt = this.getOrInitRuntime(account);
      rt.status = 'sleeping';
      rt.canGoBack = false;
      rt.canGoForward = false;
      rt.tabs = [];
      rt.activeTabId = null;
      rt.memoryMB = undefined;
      rt.errorMessage = undefined;
      rt.profileSyncState = 'unknown';
      rt.profileSyncing = false;
    }
    this.clearProfileSyncTimers(id);
    this.profileSyncAttempts.delete(id);

    const split = this.store.getSplit();
    if (split.enabled && (split.primaryId === id || split.secondaryId === id)) {
      const survivor = split.primaryId === id ? split.secondaryId : split.primaryId;
      this.store.updateSplit({ enabled: false, focusedPane: 'primary' });
      if (survivor) {
        this.store.setActiveAccountId(survivor);
      }
    }

    this.syncLayout();
    this.emitSnapshot();
  }

  public hibernateInactive(): void {
    const visible = new Set(this.getVisibleIds());
    for (const acct of this.store.getAccounts()) {
      if (!visible.has(acct.id) && !acct.pinned && this.accountTabs.has(acct.id)) {
        this.hibernateAccount(acct.id);
      }
    }
  }

  private runAutoHibernate(): void {
    const minutes = this.store.getSettings().autoHibernateMinutes;
    if (!minutes || minutes <= 0) return;
    const cutoff = Date.now() - minutes * 60_000;
    const visible = new Set(this.getVisibleIds());
    for (const acct of this.store.getAccounts()) {
      if (visible.has(acct.id) || acct.pinned || !this.accountTabs.has(acct.id)) continue;
      const rt = this.runtime.get(acct.id);
      if (rt && rt.lastActiveAt < cutoff) {
        this.hibernateAccount(acct.id);
      }
    }
  }

  private refreshMemoryMetrics(): void {
    if (this.mainWindow.isDestroyed() || !this.mainWindow.isVisible()) return;
    if (this.accountTabs.size === 0) return;

    const metrics = app.getAppMetrics();
    const pidMemoryMap = new Map<number, number>();
    for (const proc of metrics) {
      pidMemoryMap.set(proc.pid, Math.round(proc.memory.workingSetSize / 1024));
    }

    let changed = false;
    for (const [acctId, group] of this.accountTabs.entries()) {
      const seenPids = new Set<number>();
      let totalMB = 0;
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        const pid = tab.view.webContents.getOSProcessId();
        if (pid > 0 && !seenPids.has(pid)) {
          seenPids.add(pid);
          totalMB += pidMemoryMap.get(pid) ?? 0;
        }
      }
      const rt = this.runtime.get(acctId);
      if (rt && totalMB > 0 && rt.memoryMB !== totalMB) {
        rt.memoryMB = totalMB;
        changed = true;
      }
    }

    if (changed) {
      this.emitSnapshot();
    }
  }

  private checkCooldowns(): void {
    const now = Date.now();
    let updated = false;
    for (const acct of this.store.getAccounts()) {
      if (acct.cooldownUntil && acct.cooldownUntil <= now) {
        this.store.updateAccount(acct.id, { cooldownUntil: null, cooldownLabel: '' });
        updated = true;

        if (Notification.isSupported()) {
          const n = new Notification({
            title: 'AI Pro 额度恢复提醒',
            body: `「${acct.name}」冷却倒计时已结束，点击切换回该账号`,
          });
          n.on('click', () => {
            if (!this.mainWindow.isDestroyed()) {
              if (this.mainWindow.isMinimized()) this.mainWindow.restore();
              this.mainWindow.show();
              this.mainWindow.focus();
              void this.activateAccount(acct.id);
            }
          });
          n.show();
        }
      }
    }
    if (updated) {
      this.emitSnapshot();
    }
  }

  public async setAccountCooldown(
    accountId: string,
    minutes: number | null,
    label?: string
  ): Promise<void> {
    if (!minutes || minutes <= 0) {
      this.store.updateAccount(accountId, { cooldownUntil: null, cooldownLabel: '' });
    } else {
      this.store.updateAccount(accountId, {
        cooldownUntil: Date.now() + minutes * 60_000,
        cooldownLabel: label ?? `${minutes} 分钟`,
      });
    }
    this.emitSnapshot();
  }

  public async clearAccountSession(id: string): Promise<void> {
    const account = this.store.getAccount(id);
    if (!account) return;
    const ses = session.fromPartition(this.getPartition(id));
    await ses.clearStorageData();
    await ses.clearCache();
    const rt = this.runtime.get(id);
    if (rt) {
      rt.authExpired = false;
      rt.needsLogin = true;
      rt.profileSyncState = 'not_logged_in';
      rt.profileSyncing = false;
    }
    this.clearProfileSyncTimers(id);
    this.profileSyncAttempts.delete(id);
    this.lastNotLoggedInAt.set(id, Date.now());
    // Explicit user clear: avatar/name were synced from the old login;
    // drop the local cache (mere logout detection never does this).
    this.lastProfileSyncAt.delete(id);
    if (account.avatarUrl && !account.customAvatar) {
      this.store.updateAccount(id, {
        avatarUrl: undefined,
        accentHexLight: undefined,
        accentHexDark: undefined,
        profileAvatarConfidence: undefined,
        profileNameConfidence: account.customName
          ? account.profileNameConfidence
          : undefined,
      });
    }
    const activeTab = this.getActiveTab(id);
    if (activeTab && !activeTab.view.webContents.isDestroyed()) {
      activeTab.hadAuthenticatedPage = false;
      void activeTab.view.webContents.loadURL(normalizeUrl(account.url));
    }
    this.emitSnapshot();
  }

  /**
   * Import pasted cookies (Cookie header / Netscape cookies.txt / JSON
   * array) into ONLY this account's isolated partition, filtered to the
   * platform's domains. Cookie values are never persisted to config,
   * logged, or exported.
   */
  public async importAccountCookies(
    accountId: string,
    cookieText: string
  ): Promise<{ ok: boolean; count?: number; skipped?: number; error?: string }> {
    const account = this.store.getAccount(accountId);
    if (!account) return { ok: false, error: '账号不存在' };
    const platform = accountPlatform(account);
    const def = PLATFORM_REGISTRY.find((p) => p.id === platform);
    let homeUrl: string;
    try {
      const u = new URL(account.url);
      homeUrl = `${u.protocol}//${u.hostname}/`;
    } catch {
      return { ok: false, error: '账号网址无效，无法确定 Cookie 域名' };
    }
    const allowed = platformCookieDomains(platform, def?.cookieDomain ?? '', account.url);
    const { cookies, skipped } = parseCookies(cookieText, allowed);
    if (cookies.length === 0) {
      return {
        ok: false,
        skipped,
        error: skipped > 0
          ? `解析到的 ${skipped} 条 Cookie 域名不属于该平台，已全部跳过`
          : '未解析到 Cookie，请粘贴 Cookie 请求头、cookies.txt 或 JSON 数组',
      };
    }
    const ses = session.fromPartition(this.getPartition(accountId));
    let count = 0;
    for (const cookie of cookies) {
      try {
        const host = cookie.domain.replace(/^\./, '');
        await ses.cookies.set({
          url: `https://${host}/`,
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path || '/',
          secure: cookie.secure || homeUrl.startsWith('https:'),
          httpOnly: cookie.httpOnly,
          expirationDate:
            cookie.expirationDate ??
            Math.floor(Date.now() / 1000) + 180 * 24 * 3600,
        });
        count += 1;
      } catch { /* skip malformed cookie */ }
    }
    if (count === 0) return { ok: false, skipped, error: 'Cookie 写入失败，请检查格式' };
    const tab = this.getActiveTab(accountId);
    if (tab && !tab.view.webContents.isDestroyed()) {
      void tab.view.webContents.loadURL(normalizeUrl(account.url));
    }
    return { ok: true, count, skipped };
  }

  /**
   * Manual health check: probe each live view's login state (URL+DOM),
   * updating profile-sync state. Logged-in accounts also get a sync
   * attempt; not-logged-in accounts fetch nothing. Sleeping accounts
   * are not guessed.
   */
  public async checkAllLoginStatus(): Promise<LoginCheckResult> {
    let checked = 0;
    let needsLogin = 0;
    let sleeping = 0;
    const jobs: Promise<void>[] = [];
    for (const acct of this.store.getAccounts()) {
      const tab = this.getActiveTab(acct.id);
      if (!tab || tab.view.webContents.isDestroyed()) {
        sleeping += 1;
        continue;
      }
      checked += 1;
      jobs.push(
        (async () => {
          const probe = await probeLoginState(
            tab.view.webContents,
            accountPlatform(acct)
          );
          if (probe.verdict === 'not_logged_in') {
            needsLogin += 1;
            this.applyNotLoggedIn(acct.id, tab);
          } else if (probe.verdict === 'logged_in') {
            void this.checkLoginAndSync(acct.id, false);
          }
        })()
      );
    }
    await Promise.all(jobs);
    this.emitSnapshot();
    return { checked, needsLogin, sleeping };
  }

  public addNote(draft: NoteDraft): NoteItem {
    const note = this.store.addNote(draft);
    this.emitSnapshot();
    return note;
  }

  public updateNote(id: string, patch: Partial<NoteItem>): void {
    this.store.updateNote(id, patch);
    this.emitSnapshot();
  }

  public deleteNote(id: string): void {
    this.store.deleteNote(id);
    this.emitSnapshot();
  }

  private dirSizeBytes(dir: string): number {
    let total = 0;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return 0;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) total += this.dirSizeBytes(full);
        else if (entry.isFile()) total += fs.statSync(full).size;
      } catch { /* file vanished mid-scan */ }
    }
    return total;
  }

  public async getStorageUsage(): Promise<StorageUsage> {
    const totalBytes = this.dirSizeBytes(app.getPath('userData'));
    let cacheBytes = 0;
    try {
      cacheBytes += await session.defaultSession.getCacheSize();
    } catch { /* ignore */ }
    for (const acct of this.store.getAccounts()) {
      try {
        cacheBytes += await session.fromPartition(this.getPartition(acct.id)).getCacheSize();
      } catch { /* ignore */ }
    }
    return { totalBytes, cacheBytes };
  }

  /** Clear HTTP caches only; cookies / login state are kept. */
  public async clearAllCaches(): Promise<{ ok: boolean; freedBytes?: number; error?: string }> {
    try {
      const before = (await this.getStorageUsage()).cacheBytes;
      await session.defaultSession.clearCache();
      for (const acct of this.store.getAccounts()) {
        await session.fromPartition(this.getPartition(acct.id)).clearCache();
      }
      const after = (await this.getStorageUsage()).cacheBytes;
      return { ok: true, freedBytes: Math.max(0, before - after) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '清理缓存失败' };
    }
  }

  public async createAccount(draft: AccountDraft): Promise<Account> {
    const extracted = draft.avatarUrl
      ? extractAccentFromDataUrl(draft.avatarUrl)
      : null;
    const account = this.store.createAccount({
      ...draft,
      url: normalizeUrl(draft.url),
      ...(extracted
        ? { accentHexLight: extracted.lightHex, accentHexDark: extracted.darkHex }
        : {}),
    });
    this.runtime.set(account.id, this.createDefaultRuntime(account));
    await this.activateAccount(account.id);
    return account;
  }

  public async updateAccount(id: string, patch: Partial<Account>): Promise<void> {
    const prev = this.store.getAccount(id);
    const nextPatch: Partial<Account> = patch.url
      ? { ...patch, url: normalizeUrl(patch.url) }
      : { ...patch };
    // Sync confidence is main-process bookkeeping, never renderer input:
    // strip it and re-derive from what the user actually changed, so a
    // manual avatar/name is fully protected and a reset-to-auto-sync
    // (custom flags cleared, avatar removed) lets the next validated
    // candidate apply.
    delete nextPatch.profileAvatarConfidence;
    delete nextPatch.profileNameConfidence;
    if ('avatarUrl' in patch || 'customAvatar' in patch) {
      const nextAvatar = 'avatarUrl' in patch ? patch.avatarUrl : prev?.avatarUrl;
      const nextCustom = 'customAvatar' in patch
        ? patch.customAvatar : prev?.customAvatar;
      nextPatch.profileAvatarConfidence =
        nextAvatar && nextCustom ? 100 : nextAvatar ? prev?.profileAvatarConfidence : undefined;
    }
    if ('name' in patch || 'customName' in patch) {
      const nextCustom = 'customName' in patch ? patch.customName : prev?.customName;
      const renamed = 'name' in patch && patch.name !== prev?.name;
      nextPatch.profileNameConfidence = nextCustom && renamed
        ? 100
        : nextCustom ? prev?.profileNameConfidence : undefined;
    }
    if (patch.avatarUrl && patch.avatarUrl !== prev?.avatarUrl) {
      const extracted = extractAccentFromDataUrl(patch.avatarUrl);
      if (extracted) {
        nextPatch.accentHexLight = extracted.lightHex;
        nextPatch.accentHexDark = extracted.darkHex;
      }
    } else if (patch.avatarUrl === undefined && 'avatarUrl' in patch) {
      nextPatch.accentHexLight = undefined;
      nextPatch.accentHexDark = undefined;
    }
    const updated = this.store.updateAccount(id, nextPatch);
    if (!updated || !prev) return;

    const group = this.accountTabs.get(id);
    if (group) {
      if (prev.proxyUrl !== updated.proxyUrl) {
        await this.applyProxyForAccount(updated);
      }
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        if (prev.muted !== updated.muted) {
          tab.view.webContents.setAudioMuted(updated.muted);
        }
        if (prev.zoomFactor !== updated.zoomFactor) {
          tab.view.webContents.setZoomFactor(updated.zoomFactor || 1);
        }
      }
      if (prev.url !== updated.url) {
        const active = this.getActiveTab(id);
        if (active && !active.view.webContents.isDestroyed()) {
          void active.view.webContents.loadURL(updated.url);
        }
      }
    }
    this.emitSnapshot();
  }

  public async deleteAccount(id: string): Promise<void> {
    this.hibernateAccount(id);
    this.runtime.delete(id);
    this.store.deleteAccount(id);
    // Remove the account's login state too, so deleted accounts leave no
    // orphaned cookies on disk or in environment backups.
    try {
      const ses = session.fromPartition(this.getPartition(id));
      await ses.clearStorageData();
      await ses.clearCache();
    } catch {
      // Best effort: config is already deleted.
    }
    this.registeredSessions.delete(this.getPartition(id));
    const nextActive = this.store.getAll().activeAccountId;
    if (nextActive) {
      void this.activateAccount(nextActive);
    } else {
      this.syncLayout();
      this.emitSnapshot();
    }
  }

  public reorderAccounts(orderedIds: string[]): void {
    this.store.reorderAccounts(orderedIds);
    this.emitSnapshot();
  }

  private resolveTargetView(accountId?: string): { id: string; view: WebContentsView } | null {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return null;
    const activeTab = this.getActiveTab(targetId);
    if (!activeTab || activeTab.view.webContents.isDestroyed()) return null;
    return { id: targetId, view: activeTab.view };
  }

  public goBack(accountId?: string): void {
    const target = this.resolveTargetView(accountId);
    if (target && target.view.webContents.navigationHistory.canGoBack()) {
      target.view.webContents.navigationHistory.goBack();
    }
  }

  public goForward(accountId?: string): void {
    const target = this.resolveTargetView(accountId);
    if (target && target.view.webContents.navigationHistory.canGoForward()) {
      target.view.webContents.navigationHistory.goForward();
    }
  }

  public reload(accountId?: string, ignoreCache = false): void {
    const target = this.resolveTargetView(accountId);
    if (!target) {
      const targetId = accountId ?? this.getFocusedAccountId();
      if (targetId) void this.activateAccount(targetId);
      return;
    }
    if (ignoreCache) {
      target.view.webContents.reloadIgnoringCache();
    } else {
      target.view.webContents.reload();
    }
  }

  public navigate(url: string, accountId?: string): void {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const normalized = normalizeUrl(url);
    const activeTab = this.getActiveTab(targetId);
    if (activeTab && !activeTab.view.webContents.isDestroyed()) {
      void activeTab.view.webContents.loadURL(normalized);
    } else {
      this.store.updateAccount(targetId, { url: normalized });
      void this.activateAccount(targetId);
    }
  }

  public setZoom(mode: 'in' | 'out' | 'reset', accountId?: string): void {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;

    const current = account.zoomFactor || 1;
    const next =
      mode === 'reset'
        ? 1
        : mode === 'in'
          ? Math.min(2.0, Math.round((current + 0.1) * 10) / 10)
          : Math.max(0.5, Math.round((current - 0.1) * 10) / 10);

    this.store.updateAccount(targetId, { zoomFactor: next });
    const group = this.accountTabs.get(targetId);
    if (group) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.setZoomFactor(next);
        }
      }
    }
    this.emitSnapshot();
  }

  public toggleMute(accountId?: string): void {
    const targetId = accountId ?? this.getFocusedAccountId();
    if (!targetId) return;
    const account = this.store.getAccount(targetId);
    if (!account) return;
    const nextMuted = !account.muted;
    this.store.updateAccount(targetId, { muted: nextMuted });
    const group = this.accountTabs.get(targetId);
    if (group) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.setAudioMuted(nextMuted);
        }
      }
    }
    this.emitSnapshot();
  }

  public openDevTools(accountId?: string): void {
    const target = this.resolveTargetView(accountId);
    if (target) {
      target.view.webContents.openDevTools({ mode: 'detach' });
    }
  }

  public findInPage(text: string, options?: { forward?: boolean; findNext?: boolean }): void {
    const target = this.resolveTargetView();
    if (!target) return;
    if (!text) {
      target.view.webContents.stopFindInPage('clearSelection');
      return;
    }
    target.view.webContents.findInPage(text, {
      forward: options?.forward ?? true,
      findNext: options?.findNext ?? false,
    });
  }

  public stopFindInPage(): void {
    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.stopFindInPage('clearSelection');
        }
      }
    }
  }

  public async applyGlobalSettings(
    prevSettings: AppSettings,
    nextSettings: AppSettings
  ): Promise<void> {
    if (prevSettings.globalProxyUrl !== nextSettings.globalProxyUrl) {
      for (const acct of this.store.getAccounts()) {
        if (!acct.proxyUrl.trim() && this.accountTabs.has(acct.id)) {
          await this.applyProxyForAccount(acct);
        }
      }
    }
    this.enforceKeepalivePolicy();
    this.emitSnapshot();
  }

  public getSnapshot(): AppSnapshot {
    const all = this.store.getAll();
    const runtimeObj: Record<string, AccountRuntimeState> = {};
    for (const acct of all.accounts) {
      runtimeObj[acct.id] = this.getOrInitRuntime(acct);
    }
    const resolvedTheme: 'light' | 'dark' =
      all.settings.theme === 'system'
        ? nativeTheme.shouldUseDarkColors
          ? 'dark'
          : 'light'
        : all.settings.theme;

    const flags = this.getWindowFlags();

    return {
      accounts: all.accounts,
      runtime: runtimeObj,
      settings: all.settings,
      extensions: all.extensions ?? [],
      notes: all.notes ?? [],
      activeAccountId: all.activeAccountId,
      split: all.split,
      resolvedTheme,
      isMaximized: !this.mainWindow.isDestroyed() && this.mainWindow.isMaximized(),
      isAlwaysOnTop: flags.isAlwaysOnTop,
      isLocked: flags.isLocked,
      micaActive: flags.micaActive,
      isMiniMode: flags.isMiniMode,
      appVersion: app.getVersion(),
    };
  }

  public emitSnapshot(): void {
    // Coalesce bursts (navigation + loading + metrics) into one IPC push.
    if (this.snapshotTimer) return;
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = null;
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('app:snapshot', this.getSnapshot());
      }
      this.onStateChanged?.();
    }, 40);
  }

  public enforceKeepalivePolicy(): void {
    const settings = this.store.getSettings();
    if (settings.onlyKeepCurrentAlive) {
      const visible = new Set(this.getVisibleIds());
      for (const acct of this.store.getAccounts()) {
        if (!visible.has(acct.id) && !acct.pinned && this.accountTabs.has(acct.id)) {
          this.hibernateAccount(acct.id);
        }
      }
      return;
    }
    const cap = Math.min(12, Math.max(1, settings.maxActiveAccounts ?? 6));
    if (this.accountTabs.size <= cap) return;
    const visible = new Set(this.getVisibleIds());
    const candidates = this.store.getAccounts()
      .filter((a) => this.accountTabs.has(a.id) && !visible.has(a.id) && !a.pinned)
      .sort((a, b) => (this.runtime.get(a.id)?.lastActiveAt ?? 0) - (this.runtime.get(b.id)?.lastActiveAt ?? 0));
    for (const acct of candidates) {
      if (this.accountTabs.size <= cap) break;
      this.hibernateAccount(acct.id);
    }
  }

  private enforceLiveCap(exceptId: string): void {
    const settings = this.store.getSettings();
    const visibleCount = Math.max(1, this.getVisibleIds().length);
    const MAX_LIVE_ACCOUNTS = settings.onlyKeepCurrentAlive
      ? visibleCount
      : Math.min(12, Math.max(1, settings.maxActiveAccounts ?? 6));
    if (this.accountTabs.size < MAX_LIVE_ACCOUNTS) return;
    const visible = new Set(this.getVisibleIds());
    const candidates = this.store
      .getAccounts()
      .filter((a) => a.id !== exceptId && !visible.has(a.id) && !a.pinned && this.accountTabs.has(a.id))
      .sort((a, b) => (this.runtime.get(a.id)?.lastActiveAt ?? 0) - (this.runtime.get(b.id)?.lastActiveAt ?? 0));
    for (const acct of candidates) {
      if (this.accountTabs.size < MAX_LIVE_ACCOUNTS) break;
      this.hibernateAccount(acct.id);
    }
  }

  public dispose(): void {
    if (this.hibernateTimer) clearInterval(this.hibernateTimer);
    if (this.metricsTimer) clearInterval(this.metricsTimer);
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    if (this.profilePollTimer) clearInterval(this.profilePollTimer);
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    this.hibernateTimer = null;
    this.metricsTimer = null;
    this.cooldownTimer = null;
    this.profilePollTimer = null;
    for (const t of this.prewarmTimers) clearTimeout(t);
    this.prewarmTimers = [];
    for (const id of Array.from(this.profileSyncTimers.keys())) {
      this.clearProfileSyncTimers(id);
    }

    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        try {
          if (!tab.view.webContents.isDestroyed()) {
            tab.view.webContents.close();
          }
        } catch {
          // Ignore shutdown errors
        }
      }
    }
    this.accountTabs.clear();

    for (const win of this.popoutWindows) {
      try {
        if (!win.isDestroyed()) win.close();
      } catch {
        // Ignore
      }
    }
    this.popoutWindows.clear();
  }
}
