import {
  BrowserWindow,
  Notification,
  WebContentsView,
  app,
  nativeTheme,
  net,
  session,
  shell,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  accountFingerprintChanged,
  accountPlatform,
  buildPresetUserAgent,
  PLATFORM_REGISTRY,
  resolveAccountFingerprint,
} from '../src/types';
import { normalizeAccountUrl } from '../src/lib/urlNormalize.ts';
import { looksLikeFileDownload } from '../src/lib/downloadUrl.ts';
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
import {
  cookieDomainAllowed,
  parseCookies,
  platformCookieDomains,
  type ParsedCookie,
} from '../src/lib/parsers';
import {
  canonicalSessionCookies,
  cookieWriteShape,
  shouldApplySyncSession,
  shouldCollectSyncSession,
  SYNC_SESSION_LIMITS,
  type SyncCookie,
  type SyncLocalStorage,
  type SyncSession,
} from '../src/lib/syncPayload';
import {
  canFetchProfile,
  isIdentityComplete,
  isLoginUrl,
  isPlaceholderAccountName,
  nextProfileSyncState,
  PROFILE_MAX_ATTEMPTS,
  profileRetryDelayMs,
  shouldAutoSyncIdentity,
  type ProfileSyncEvent,
} from '../src/lib/loginState';
import { decideProfileUpdate } from '../src/lib/profileValidation';
import { parseAccountTimezone } from '../src/lib/timezone';
import { autoApproveSetScript } from '../src/lib/autoApprove';
import { normalizeProxyRules } from '../src/lib/proxyRules';
import { loadTimeoutMs, loadWatchdogShouldFire } from '../src/lib/loadWatchdog.ts';
import {
  isLocalProxyBridgeAlive,
  resolveLocalHttpProxy,
} from './proxyBridge';
import {
  diagnoseQuotaProbe,
  isQuotaLabel,
  parseHookQuotaResult,
  parseQuotaProbe,
  quotaAlertLevel,
  QUOTA_PROBE_SCRIPT,
  shouldForceQuotaAfterLogin,
  type QuotaDiagnostics,
  type QuotaProbeResult,
} from '../src/lib/quota';
import {
  DESKTOP_QUOTA_BRIDGE_SCRIPT,
  QUOTA_HOOK_SCRIPT,
  quotaTriggerScript,
} from '../src/lib/quotaHook';
import {
  buildEntryCookieHeader,
  fetchNativeQuota,
  isNativeQuotaPlatform,
  MUSE_QUOTA_409_REPAIR_MARKER,
  NATIVE_QUOTA_ORIGIN,
  selectDeploymentAffinityCookies,
  shouldAutoRepairMuseQuota409,
  type NativeQuotaResult,
} from '../src/lib/nativeQuota.ts';
import {
  detectGoogleBlock,
  GOOGLE_BLOCK_PROBE_SCRIPT,
  isGoogleAccountsHost,
  isGoogleBlockUrl,
  platformLoginUrl,
  preferredInitialUrl,
} from '../src/lib/googleBlock';
import {
  clampKeepAliveCap,
  normalizeKeepAliveLevel,
  normalizeQuotaIntervalMinutes,
  quotaSweepDue,
  shouldAutoHibernate,
  shouldThrottleBackground,
  shouldWakeTab,
  type KeepAliveLevel,
  type SessionState,
} from '../src/lib/keepAlive';
import {
  alignClientHintHeaders,
  chromeVersionFromUa,
  cleanUserAgent,
  isVerificationUrl,
} from '../src/lib/userAgent';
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
  spawnedAt: number;
  view: WebContentsView;
  title: string;
  url: string;
  loading: boolean;
  hadAuthenticatedPage: boolean;
  navSynced?: boolean;
  /** Last bounds actually pushed to this tab's view (syncLayout
   *  dedup). Lives on the tab instance, so a rebuilt view starts
   *  uncached and always gets its first setBounds. */
  lastBounds?: { x: number; y: number; width: number; height: number };
  /** Last wakeTab dispatch (focus-jitter dedup, see keepAlive). */
  loadGen?: number;
  watchdogFiredGen?: number;
  lastWakeAt?: number;
  lastWakeFocused?: boolean;
}

interface AccountTabGroup {
  tabs: TabInstance[];
  activeTabId: string;
}

/** Embedded-page dark fallback: sites with their own dark mode get it via
 *  prefers-color-scheme (nativeTheme.themeSource); sites without one at
 *  least paint the page shell #111 instead of flashing white. Removed
 *  again in light mode so it never leaks into a light page. */
const DARK_WEB_CSS =
  ':root { color-scheme: dark !important; } ' +
  'html, body { background-color: #111111 !important; }';
const WEB_BG_DARK = '#111111';
const WEB_BG_LIGHT = '#ffffff';

function normalizeUrl(raw: string): string {
  return normalizeAccountUrl(raw);
}

function accountQuotaChanged(
  account: Account | undefined, label: string
): boolean {
  return Boolean(account) && account!.quotaLabel !== label;
}

export class ViewManager {
  private mainWindow: BrowserWindow;
  private store: ConfigStore;
  private accountTabs = new Map<string, AccountTabGroup>();
  private runtime = new Map<string, AccountRuntimeState>();
  private registeredSessions = new Set<string>();
  /** Fingerprint state per partition: the ORIGINAL raw Electron UA
   *  (captured before any preset is applied, so switching back to
   *  'auto' restores the real platform) + currently applied UA. */
  private sessionRawUa = new Map<string, string>();
  private sessionAppliedUa = new Map<string, string>();
  private lastQuotaSweepAt = 0;
  private appliedProxies = new Map<string, string>();
  /** Proxy-auth credentials per partition (memory only, from the
   *  account/global proxy URL userinfo; answered on `login` events). */
  private proxyCredentials = new Map<
    string, { username: string; password: string }>();
  private profileSyncTimers = new Map<string, NodeJS.Timeout[]>();
  private lastProfileSyncAt = new Map<string, number>();
  /** Extraction attempts since login was confirmed (reset on success/logout). */
  private profileSyncAttempts = new Map<string, number>();
  /** Last not-logged-in verdict time; hook values older than this are stale. */
  private lastNotLoggedInAt = new Map<string, number>();
  private profileSyncInFlight = new Set<string>();
  private lastNotifyAt = new Map<string, number>();
  private lastActivityCountAt = new Map<string, number>();
  /** Last SUCCESSFUL quota reading per account (freshness clock).
   *  Failures never touch this — see record() in refreshQuota. */
  private lastQuotaAt = new Map<string, number>();
  /** Last quota attempt (throttles non-forced re-probes). */
  private lastQuotaAttemptAt = new Map<string, number>();
  /** In-flight quota check per account; concurrent callers join it
   *  instead of getting undefined / starting a duplicate. */
  private quotaInFlight = new Map<
    string, Promise<QuotaDiagnostics | undefined>>();
  /** Force-refresh requested while a check was in flight (cookie
   *  import / session sync landed mid-check): rerun once after. */
  private quotaPendingForce = new Set<string>();
  private quotaRetryTimers = new Map<string, NodeJS.Timeout>();
  private quotaSweepInFlight = false;
  /** Last automatic Muse 409 affinity repair per account (~15m throttle). */
  private lastQuota409RepairAt = new Map<string, number>();
  /** Last Google-block URL probed per webContents (dedupe text probes). */
  private googleBlockProbed = new Map<number, string>();
  private lastCacheClearAt = new Map<string, number>();
  /** Login-state sync: debounce cookie-change checks per account. */
  private sessionCheckTimers = new Map<string, NodeJS.Timeout>();
  /** Accounts whose cookies we are applying from sync (no echo upload). */
  private applyingSessions = new Set<string>();
  private lastProfileCheckAt = new Map<string, number>();
  private prewarmTimers: NodeJS.Timeout[] = [];
  private prewarmTriggered = false;
  private popoutWindows = new Set<BrowserWindow>();
  private popoutAccountByWindow = new Map<BrowserWindow, string>();
  private tabSpawnInFlight = new Map<string, Promise<TabInstance>>();
  /** Save paths of downloads this app actually started (download:open
   *  must never open an arbitrary renderer-supplied path/executable). */
  private knownDownloadPaths = new Set<string>();

  public isKnownDownload(savePath: string): boolean {
    return Boolean(savePath) && this.knownDownloadPaths.has(savePath);
  }
  /** Every embedded webContents (account tabs, popouts, auth popups) that
   *  must follow the app theme; darkCssKeys tracks its injected fallback. */
  private themedContents = new Set<Electron.WebContents>();
  private darkCssKeys = new Map<number, string>();
  private darkCssPending = new Set<number>();
  /** Bumped on every main-frame navigation: an insertCSS that resolves
   *  after navigation belongs to the old document and must not be kept. */
  private darkCssGen = new Map<number, number>();
  private stageBounds: StageBounds = { x: 0, y: 0, width: 0, height: 0 };
  private overlayVisible = false;
  private hibernateTimer: NodeJS.Timeout | null = null;
  private quotaAllTimer: NodeJS.Timeout | null = null;
  private metricsTimer: NodeJS.Timeout | null = null;
  private cooldownTimer: NodeJS.Timeout | null = null;
  private profilePollTimer: NodeJS.Timeout | null = null;
  private snapshotTimer: NodeJS.Timeout | null = null;
  /** Monotonic snapshot sequence (AppSnapshot.stateSeq), bumped in
   *  getSnapshot so every constructed/emitted snapshot is ordered. */
  private snapshotSeq = 0;
  /** Last zoom factor pushed per webContents (setZoomFactor dedup).
   *  WeakMap keyed by the instance: a rebuilt view / popout window
   *  starts uncached, and entries die with their webContents. */
  private lastZoomByContents = new WeakMap<Electron.WebContents, number>();
  private sessionTimer: NodeJS.Timeout | null = null;
  private lastPersistedSession = '';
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
    }
    // Accent extraction decodes each avatar data URL on the main
    // thread; doing every account in the constructor froze first
    // paint. Defer past startup, one account per tick.
    const accentQueue = this.store.getAccounts().filter(
      (a) => a.avatarUrl && (!a.accentHexLight || !a.accentHexDark)
    );
    accentQueue.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        const cur = this.store.getAccount(acct.id);
        if (!cur?.avatarUrl || (cur.accentHexLight && cur.accentHexDark)) return;
        const extracted = extractAccentFromDataUrl(cur.avatarUrl);
        if (extracted) {
          this.store.updateAccount(acct.id, {
            accentHexLight: extracted.lightHex,
            accentHexDark: extracted.darkHex,
          });
          this.emitSnapshot();
        }
      }, 6_000 + idx * 120);
      timer.unref?.();
      this.prewarmTimers.push(timer);
    });

    this.hibernateTimer = setInterval(() => this.runAutoHibernate(), 60_000);
    this.metricsTimer = setInterval(() => this.refreshMemoryMetrics(), 30_000);
    this.cooldownTimer = setInterval(() => this.checkCooldowns(), 30_000);
    this.profilePollTimer = setInterval(() => this.pollVisibleAccountProfiles(), 30_000);
    // 叠号 model: native quota for every account in the background
    // (cookie-direct, works for sleeping accounts), not only the
    // visible one — list subtitles were 额度未知 until opened.
    // Sweep cadence honors the user's 额度刷新间隔 + 协议直连 prefs
    // (mirrored into AppSettings by the renderer): tick every minute
    // and run only when due, so changing the interval (incl. off)
    // takes effect without a restart. Startup kickoff still fills
    // subtitles promptly when the sweep is enabled.
    const quotaAll = () => {
      const settings = this.store.getSettings();
      const interval = normalizeQuotaIntervalMinutes(
        settings.quotaIntervalMinutes);
      if (!quotaSweepDue({
        now: Date.now(),
        lastSweepAt: this.lastQuotaSweepAt,
        intervalMinutes: interval,
        protocolDirectEnabled: settings.protocolDirectEnabled !== false,
      })) return;
      this.lastQuotaSweepAt = Date.now();
      void this.refreshAllNativeQuota(interval);
    };
    const quotaKickoff = setTimeout(quotaAll, 5_000);
    quotaKickoff.unref?.();
    this.quotaAllTimer = setInterval(quotaAll, 60_000);
    this.quotaAllTimer.unref?.();
    // Embedded pages follow the app theme from the first load: themeSource
    // drives prefers-color-scheme inside every WebContentsView.
    this.applyNativeThemeSource();
    nativeTheme.on('updated', () => {
      // App theme switch, or OS flip while theme === 'system': re-theme
      // every open view live (background + injected fallback CSS).
      this.applyThemeToAllViews();
      this.emitSnapshot();
    });
  }

  private resolvedTheme(): 'light' | 'dark' {
    const theme = this.store.getSettings().theme;
    if (theme === 'system') return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    return theme;
  }

  private webBackground(): string {
    return this.resolvedTheme() === 'dark' ? WEB_BG_DARK : WEB_BG_LIGHT;
  }

  private applyNativeThemeSource(): void {
    const theme = this.store.getSettings().theme;
    if (nativeTheme.themeSource !== theme) nativeTheme.themeSource = theme;
  }

  /** Inject/remove the dark fallback CSS on one embedded page. Idempotent:
   *  the stored key dedupes repeat calls (dom-ready + in-page nav + switch). */
  private applyThemeToContents(wc: Electron.WebContents): void {
    if (wc.isDestroyed()) return;
    // Never restyle a human-verification page (Cloudflare/hCaptcha):
    // injected CSS there can break the widget and looks like tampering.
    if (isVerificationUrl(wc.getURL())) {
      const key = this.darkCssKeys.get(wc.id);
      if (key) {
        this.darkCssKeys.delete(wc.id);
        void wc.removeInsertedCSS(key).catch(() => undefined);
      }
      return;
    }
    if (this.resolvedTheme() === 'dark') {
      if (this.darkCssKeys.has(wc.id) || this.darkCssPending.has(wc.id)) return;
      const gen = this.darkCssGen.get(wc.id) ?? 0;
      this.darkCssPending.add(wc.id);
      wc.insertCSS(DARK_WEB_CSS)
        .then((key) => {
          this.darkCssPending.delete(wc.id);
          if (
            wc.isDestroyed() ||
            this.resolvedTheme() !== 'dark' ||
            (this.darkCssGen.get(wc.id) ?? 0) !== gen
          ) {
            // Theme flipped / navigated / view died while injecting: undo,
            // and let dom-ready re-inject into the current document.
            if (!wc.isDestroyed()) {
              void wc.removeInsertedCSS(key).catch(() => undefined);
              if (this.resolvedTheme() === 'dark') this.applyThemeToContents(wc);
            }
            return;
          }
          this.darkCssKeys.set(wc.id, key);
        })
        .catch(() => {
          this.darkCssPending.delete(wc.id); // mid-navigation; dom-ready retries
        });
    } else {
      const key = this.darkCssKeys.get(wc.id);
      if (!key) return;
      this.darkCssKeys.delete(wc.id);
      void wc.removeInsertedCSS(key).catch(() => undefined);
    }
  }

  /** Track an embedded webContents so theme + fallback CSS stay applied
   *  across navigations and live theme switches. */
  private registerThemedContents(wc: Electron.WebContents): void {
    if (this.themedContents.has(wc)) return;
    this.themedContents.add(wc);
    wc.once('destroyed', () => {
      this.themedContents.delete(wc);
      this.darkCssKeys.delete(wc.id);
      this.darkCssPending.delete(wc.id);
      this.darkCssGen.delete(wc.id);
    });
    // New document: the old document's inserted CSS is gone with it, so
    // forget the key; dom-ready re-injects into the fresh page.
    wc.on('did-navigate', () => {
      this.darkCssKeys.delete(wc.id);
      this.darkCssGen.set(wc.id, (this.darkCssGen.get(wc.id) ?? 0) + 1);
    });
    wc.on('dom-ready', () => this.applyThemeToContents(wc));
    wc.on('did-navigate-in-page', () => this.applyThemeToContents(wc));
    this.applyThemeToContents(wc);
  }

  /** Re-theme everything already open: view/window backgrounds (no white
   *  flash behind a loading or switching page) + fallback CSS. */
  private applyThemeToAllViews(): void {
    const bg = this.webBackground();
    for (const group of this.accountTabs.values()) {
      for (const tab of group.tabs) {
        try { tab.view.setBackgroundColor(bg); } catch { /* view gone */ }
      }
    }
    for (const win of this.popoutWindows) {
      if (!win.isDestroyed()) win.setBackgroundColor(bg);
    }
    if (!this.mainWindow.isDestroyed() && !this.getWindowFlags().micaActive) {
      this.mainWindow.setBackgroundColor(
        this.resolvedTheme() === 'dark' ? WEB_BG_DARK : '#EDEDED'
      );
    }
    for (const wc of this.themedContents) this.applyThemeToContents(wc);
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
      quotaLabel: account.quotaLabel,
      quotaCheckedAt: account.quotaCheckedAt,
      quotaDiag: account.quotaDiag ?? (account.quotaUnknownReason
        ? {
            at: account.quotaCheckedAt ?? 0,
            reason: account.quotaUnknownReason,
            payloadCount: 0,
            lineCount: 0,
            endpointsTried: [],
          }
        : undefined),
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

  private minimalCacheEnabled(): boolean {
    return this.store.getSettings().minimalCache !== false;
  }

  public keepAliveLevel(): KeepAliveLevel {
    return normalizeKeepAliveLevel(this.store.getSettings().keepAliveLevel);
  }

  /**
   * Apply the keepalive throttling policy to every live account view:
   * 标准/强 keep hidden views unthrottled so streaming replies and
   * new-reply detection continue while minimized/in tray; 关 lets
   * Chromium throttle hidden views to save battery.
   */
  public applyKeepAlivePolicy(): void {
    const level = this.keepAliveLevel();
    for (const [acctId, group] of this.accountTabs.entries()) {
      const visible = this.isAccountVisible(acctId);
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        try {
          tab.view.webContents.setBackgroundThrottling(
            shouldThrottleBackground(level, visible && tab.id === group.activeTabId)
          );
        } catch { /* ignore */ }
      }
    }
  }

  /** Window hidden to tray / minimized: flush session, keep policy. */
  public onWindowHidden(): void {
    this.applyKeepAlivePolicy();
    this.flushSession();
  }

  // ------------------------------------------------ session restore
  // Persist open accounts + tab URLs (local only) so relaunch restores
  // the workspace: active/split/bounds already persist in the store;
  // this adds the background accounts and each account's tabs.

  private schedulePersistSession(): void {
    if (this.sessionTimer) return;
    this.sessionTimer = setTimeout(() => {
      this.sessionTimer = null;
      this.flushSession();
    }, 1000);
  }

  public flushSession(): void {
    if (this.sessionTimer) {
      clearTimeout(this.sessionTimer);
      this.sessionTimer = null;
    }
    const prev = this.store.getSession();
    const tabs: SessionState['tabs'] = { ...prev.tabs };
    for (const [acctId, group] of this.accountTabs.entries()) {
      const urls = group.tabs
        .map((t) => (t.view.webContents.isDestroyed()
          ? t.url
          : t.view.webContents.getURL() || t.url))
        .filter((u) => /^https?:\/\//i.test(u));
      if (urls.length === 0) continue;
      const activeIndex = Math.max(
        0,
        group.tabs.findIndex((t) => t.id === group.activeTabId)
      );
      tabs[acctId] = { urls, activeIndex: Math.min(activeIndex, urls.length - 1) };
    }
    const session: SessionState = {
      openAccountIds: [...this.accountTabs.keys()],
      tabs,
      savedAt: Date.now(),
    };
    const fingerprint = JSON.stringify({
      openAccountIds: session.openAccountIds,
      tabs: session.tabs,
    });
    if (fingerprint === this.lastPersistedSession) return;
    this.lastPersistedSession = fingerprint;
    this.store.setSession(session);
  }

  /**
   * Restore previously-open background accounts (staggered). Returns
   * true when a session existed, so the caller can skip generic
   * prewarm and honor exactly what was open before quit.
   */
  public restoreSession(): boolean {
    const settings = this.store.getSettings();
    if (settings.restoreSession === false) return false;
    if (this.keepAliveLevel() === 'off') return false;
    const session = this.store.getSession();
    const visible = new Set(this.getVisibleIds());
    const cap = settings.onlyKeepCurrentAlive
      ? visible.size
      : clampKeepAliveCap(settings.maxActiveAccounts);
    const candidates = session.openAccountIds
      .filter((id) => !visible.has(id) && !this.accountTabs.has(id))
      .map((id) => this.store.getAccount(id))
      .filter((a): a is Account => Boolean(a))
      .filter((a) => !settings.onlyKeepCurrentAlive || a.pinned)
      .slice(0, Math.max(0, cap - Math.max(this.accountTabs.size, visible.size)));
    candidates.forEach((acct, idx) => {
      const timer = setTimeout(() => {
        if (this.mainWindow.isDestroyed()) return;
        if (this.store.getSettings().restoreSession === false) return;
        if (!this.accountTabs.has(acct.id)) {
          void this.ensureAccountHasTab(acct).then(() => {
            this.applyKeepAlivePolicy();
            this.emitSnapshot();
          });
        }
      }, 2500 + idx * 3000);
      this.prewarmTimers.push(timer);
    });
    return session.openAccountIds.length > 0;
  }

  /** Clear HTTP + code cache only; cookies/localStorage (login) are kept. */
  private async clearSessionCache(accountId: string): Promise<void> {
    const ses = session.fromPartition(this.getPartition(accountId));
    await ses.clearCache().catch(() => undefined);
    await ses.clearCodeCaches({}).catch(() => undefined);
    this.lastCacheClearAt.set(accountId, Date.now());
  }

  private maybeClearCacheOnSwitch(previousIds: string[], nextId: string): void {
    if (!this.minimalCacheEnabled()) return;
    for (const id of previousIds) {
      if (id === nextId) continue;
      if (Date.now() - (this.lastCacheClearAt.get(id) ?? 0) < 60_000) continue;
      void this.clearSessionCache(id);
    }
  }

  /** Make a just-shown view paint immediately: unthrottle, resize +
   *  visibility/focus events so SPA layout/streaming resumes at once. */
  private wakeTab(tab: TabInstance, focus: boolean): void {
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return;
    const now = Date.now();
    if (!shouldWakeTab({
      now,
      lastWakeAt: tab.lastWakeAt ?? 0,
      lastWakeFocused: tab.lastWakeFocused === true,
      focus,
    })) return;
    tab.lastWakeAt = now;
    tab.lastWakeFocused = focus;
    try { wc.setBackgroundThrottling(false); } catch { /* ignore */ }
    if (focus) { try { wc.focus(); } catch { /* ignore */ } }
    void wc.executeJavaScript(
      `(() => { try {
        window.dispatchEvent(new Event('resize'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      } catch {} })()`,
      true
    ).catch(() => undefined);
  }

  public wakeVisible(focus = false): void {
    this.syncLayout();
    for (const id of this.getVisibleIds()) {
      const tab = this.getActiveTab(id);
      // Never pull keyboard focus into a (hidden) account view while
      // a modal overlay owns the screen: typing then goes to the
      // hidden page and dialog inputs look dead (backup password).
      if (tab) this.wakeTab(tab, focus && !this.overlayVisible
        && id === this.getFocusedAccountId());
    }
  }

  /** Window shown/focused/restored: repaint visible views, clear unread. */
  public onWindowShown(): void {
    for (const id of this.getVisibleIds()) this.clearUnread(id);
    this.wakeVisible(false);
    this.emitSnapshot();
  }

  private clearUnread(accountId: string): void {
    const rt = this.runtime.get(accountId);
    if (rt && (rt.hasUnread || (rt.unreadCount ?? 0) > 0)) {
      rt.hasUnread = false;
      rt.unreadCount = 0;
      this.updateOsBadge();
    }
  }

  /** Total unread across non-muted accounts (sidebar badge semantics). */
  public totalUnread(): number {
    let total = 0;
    for (const acct of this.store.getAccounts()) {
      if (acct.muted) continue;
      total += this.runtime.get(acct.id)?.unreadCount ?? 0;
    }
    return total;
  }

  /** macOS dock / Linux launcher badge; Windows uses tray tooltip+flash. */
  private updateOsBadge(): void {
    try {
      app.setBadgeCount(this.totalUnread());
    } catch { /* unsupported platform */ }
  }

  /** Lock: hide popout windows so account pages aren't visible unlocked. */
  public setPopoutsVisible(visible: boolean): void {
    for (const win of this.popoutWindows) {
      if (win.isDestroyed()) continue;
      if (visible) win.show();
      else win.hide();
    }
  }

  /**
   * New-reply activity (DOM observer via preload, or title change).
   * Visible + focused window: no badge. Otherwise unread count + badge,
   * plus a system Notification when the window is unfocused/hidden or
   * the account is in the background (respecting mute settings).
   */
  public notePageActivity(accountId: string, tab?: TabInstance): void {
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const activeTab = tab ?? this.getActiveTab(accountId);
    if (!activeTab || activeTab.loading) return;
    // Ignore the initial render burst right after spawn/navigation load.
    if (Date.now() - activeTab.spawnedAt < 8_000) return;
    const windowFocused =
      !this.mainWindow.isDestroyed() &&
      this.mainWindow.isVisible() &&
      this.mainWindow.isFocused();
    if (this.isAccountVisible(accountId) && windowFocused) {
      this.clearUnread(accountId);
      return;
    }
    const now = Date.now();
    if (now - (this.lastActivityCountAt.get(accountId) ?? 0) < 20_000) return;
    this.lastActivityCountAt.set(accountId, now);
    rt.hasUnread = true;
    // Cap well above 99 so the badge can actually reach its '99+' state.
    rt.unreadCount = Math.min(999, (rt.unreadCount ?? 0) + 1);
    this.updateOsBadge();
    if (process.platform === 'win32' && !windowFocused
        && !this.mainWindow.isDestroyed()) {
      this.mainWindow.flashFrame(true);
    }
    this.emitSnapshot();

    const settings = this.store.getSettings();
    // Locked: badge counts still accrue, but no notification may leak
    // account names onto the lock screen / notification centre.
    if (this.getWindowFlags().isLocked) return;
    if (settings.muteNotifications || account.muted) return;
    if (now - (this.lastNotifyAt.get(accountId) ?? 0) < 60_000) return;
    this.lastNotifyAt.set(accountId, now);
    if (!Notification.isSupported()) return;
    const name = account.note?.trim() || account.name;
    const n = new Notification({
      title: `${name} 有新回复`,
      body: '点击打开该账号查看',
      silent: false,
    });
    n.on('click', () => {
      if (this.mainWindow.isDestroyed()) return;
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      void this.activateAccount(accountId);
    });
    n.show();
  }

  /** Preload DOM-observer entry: identify account by sender webContents. */
  public handlePageActivity(webContentsId: number): void {
    for (const [accountId, group] of this.accountTabs.entries()) {
      const tab = group.tabs.find(
        (t) => !t.view.webContents.isDestroyed() && t.view.webContents.id === webContentsId
      );
      if (tab) {
        this.notePageActivity(accountId, tab);
        return;
      }
    }
  }

  /**
   * Quota-hook capture forwarded by the account-view preload bridge
   * (AiProBridge -> postMessage -> IPC). This is the path that was
   * missing on desktop: the hook published into the void, so a
   * subscription/billing response the page itself fetched never
   * reached the subtitle. Attributed by sender webContents (account
   * tab or popout), label re-validated, muse/hark only.
   */
  public handleQuotaHookResult(webContentsId: number, raw: unknown): void {
    const parsed = parseHookQuotaResult(raw);
    if (!parsed) return;
    let accountId: string | undefined;
    for (const [id, group] of this.accountTabs.entries()) {
      if (group.tabs.some(
        (t) => !t.view.webContents.isDestroyed()
          && t.view.webContents.id === webContentsId
      )) { accountId = id; break; }
    }
    if (!accountId) {
      for (const [win, id] of this.popoutAccountByWindow.entries()) {
        if (!win.isDestroyed() && win.webContents.id === webContentsId) {
          accountId = id;
          break;
        }
      }
    }
    if (!accountId) return;
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const platform = accountPlatform(account);
    if (platform !== 'muse' && platform !== 'hark') return;
    // A cached label republished at page load carries its capture
    // time: it may fill an empty subtitle (with its real age, so the
    // 24h stale rule still applies) but must not refresh the
    // freshness clock of an identical existing reading.
    // Placeholder （额度充足） never overwrites a real reading.
    const existingHookLabel = rt.quotaLabel ?? account.quotaLabel;
    if (parsed.label === '额度充足' && existingHookLabel
        && existingHookLabel !== '额度充足') return;
    const capturedAt = parsed.cachedAt ?? Date.now();
    const ageMs = Date.now() - capturedAt;
    if (ageMs > 24 * 3600_000) return;
    const labelChanged = accountQuotaChanged(account, parsed.label)
      || rt.quotaLabel !== parsed.label;
    if (!labelChanged && ageMs > 15 * 60_000) return;
    if (!labelChanged && rt.quotaDiag?.reason === 'ok'
        && Date.now() - (rt.quotaCheckedAt ?? 0) < 60_000) return;
    rt.quotaLabel = parsed.label;
    rt.quotaCheckedAt = capturedAt;
    rt.quotaDiag = {
      at: capturedAt,
      reason: 'ok',
      payloadCount: 1,
      lineCount: 0,
      endpointsTried: [],
      source: 'page',
      detail: '页面额度探针（hook）',
    };
    this.lastQuotaAt.set(accountId, capturedAt);
    const patch: Partial<Account> = { quotaCheckedAt: capturedAt, quotaDiag: rt.quotaDiag };
    if (accountQuotaChanged(account, parsed.label)) {
      patch.quotaLabel = parsed.label;
    }
    if (account.quotaUnknownReason) patch.quotaUnknownReason = undefined;
    this.store.updateAccount(accountId, patch, {
      touch: Boolean(patch.quotaLabel),
    });
    if (patch.quotaLabel) this.maybeQuotaAlert(account, parsed.label);
    this.emitSnapshot();
  }

  /**
   * Make sure the in-page quota hook exists in this tab and replay
   * the page's own subscription/billing fetch. The preload normally
   * installs the hook at document-start, but (a) it is silently
   * skipped when profileHookPreload.js is missing (unbuilt dev
   * tree), (b) webFrame.executeJavaScript from preload is async, so
   * the page's first quota fetch can beat the wrap, and (c) the
   * hook's one self-trigger at +3.5s is spent if the user was still
   * logging in. Nobody called __aiproTriggerQuota from the main
   * process before. Muse/hark only; never on a login page.
   */
  private async ensureQuotaHookAndTrigger(
    accountId: string,
    force = false
  ): Promise<boolean> {
    const account = this.store.getAccount(accountId);
    if (!account) return false;
    const platform = accountPlatform(account);
    if (platform !== 'muse' && platform !== 'hark') return false;
    const tab = this.getActiveTab(accountId);
    if (!tab || tab.view.webContents.isDestroyed()) return false;
    const wc = tab.view.webContents;
    const url = wc.getURL();
    if (!/^https?:/i.test(url) || isLoginUrl(platform, url)) return false;
    try {
      const hooked = await wc.executeJavaScript(
        'typeof window.__aiproTriggerQuota === "function"', true
      ) as boolean;
      if (!hooked) {
        await wc.executeJavaScript(
          `${DESKTOP_QUOTA_BRIDGE_SCRIPT};${QUOTA_HOOK_SCRIPT}`, true
        );
      }
      if (wc.isDestroyed()) return false;
      return Boolean(await wc.executeJavaScript(
        quotaTriggerScript(force, force), true
      ));
    } catch {
      return false; // page navigating; next load/login re-triggers
    }
  }

  /**
   * Muse 409 auto-repair clearing: deployment-affinity cookies for
   * muse.ai only (auth/session cookies are never selected — see
   * selectDeploymentAffinityCookies) plus the partition's HTTP
   * cache, code caches, service workers and Cache Storage for the
   * Muse origin. Login cookies/localStorage are preserved.
   */
  private async clearMuseDeploymentAffinity(
    ses: Electron.Session
  ): Promise<void> {
    const cookies = await ses.cookies.get({}).catch(() => []);
    const stale = selectDeploymentAffinityCookies(cookies, 'muse.ai');
    await Promise.allSettled(stale.map((cookie) => {
      const host = (cookie.domain ?? 'muse.ai').replace(/^\./, '');
      const path = cookie.path && cookie.path.startsWith('/')
        ? cookie.path : '/';
      return ses.cookies.remove(`https://${host}${path}`, cookie.name);
    }));
    await Promise.allSettled([
      ses.clearCache(),
      ses.clearCodeCaches({}),
      ses.clearStorageData({
        origin: NATIVE_QUOTA_ORIGIN.muse,
        storages: ['serviceworkers', 'cachestorage'],
      }),
    ]);
  }

  /**
   * Native quota: protocol HTTP from the main process with this
   * account partition's own cookies (session.fromPartition(...)
   * cookies across every provider cookie host) via net.request on
   * the account session with credentials omitted, so the
   * per-account proxy applies but only the manual Cookie header is
   * sent （叠号 reqwest model). Muse server
   * action / Hark billing summary / ChatGPT backend-api (see
   * lib/nativeQuota.ts). Cookie values never leave the header.
   * Returns null for platforms without a native flow.
   */
  private async fetchNativeQuotaForAccount(
    account: Account
  ): Promise<NativeQuotaResult | null> {
    const platform = accountPlatform(account);
    if (!isNativeQuotaPlatform(platform)) return null;
    const origin = NATIVE_QUOTA_ORIGIN[platform];
    // Register the session first so the UA hook exists to strip the
    // quota marker header (sleeping accounts may never have loaded
    // a view, and the marker must never reach the server).
    this.ensureDownloadListener(account.id);
    // Fail-closed proxy （叠号）: an account with a configured proxy
    // must never silently fall back to a direct connection (wrong
    // exit region -> WAF/403, and the account IP leaks). A proxy
    // that cannot be applied fails this check with a clear detail.
    const effectiveProxy = account.proxyUrl.trim()
      || this.store.getSettings().globalProxyUrl.trim();
    try {
      await this.applyProxyForAccount(account);
    } catch (err) {
      if (effectiveProxy) {
        return {
          label: null,
          endpointsTried: [],
          cookieCount: 0,
          detail: `代理不可用，已阻止直连：${
            err instanceof Error ? err.message : String(err)}`,
        };
      }
    }
    const ses = session.fromPartition(this.getPartition(account.id));
    const attempt = async (): Promise<NativeQuotaResult> => {
      // 叠号-desktop cookie source: the cookies a browser would send
      // to the entry URL, duplicate names kept, longer paths first
      // (buildEntryCookieHeader). Read the whole partition jar and
      // match locally — cookies.get({url}) pre-filtering hid the
      // deep-path duplicates whose order matters.
      const cookies = await ses.cookies.get({}).catch(() => []);
      const { header, count } = buildEntryCookieHeader(
        cookies, `${origin}/`, Math.floor(Date.now() / 1000)
      );
      return fetchNativeQuota({
        platform,
        cookieHeader: header,
        cookieCount: count,
        userAgent: this.sessionAppliedUa.get(this.getPartition(account.id))
          ?? this.accountUserAgent(account, ses.getUserAgent()),
        fetchFn: (url, init) => new Promise((resolve, reject) => {
          // net.request on the account session (per-account proxy
          // applies) with credentials omitted: ONLY the manual Cookie
          // header above is sent, exactly like 叠号's reqwest client
          // (no cookie jar). ses.fetch additionally attached the
          // partition's own cookies, so the server saw a merged/
          // duplicated Cookie header that could shadow the session.
          let finalUrl = url;
          const req = net.request({
            method: init?.method ?? 'GET',
            url,
            session: ses,
            credentials: 'omit',
            redirect: 'follow',
          });
          for (const [k, v] of Object.entries(init?.headers ?? {})) {
            try { req.setHeader(k, v); } catch { /* bad header */ }
          }
          const timer = setTimeout(() => {
            req.abort();
            reject(new Error('quota request timeout'));
          }, 15_000); // 叠号 protocol client timeout (connect 10s)
          req.on('login', (authInfo, callback) => {
            const cred = this.proxyCredentials.get(
              this.getPartition(account.id));
            if (authInfo.isProxy && cred) {
              callback(cred.username, cred.password);
            } else {
              callback();
            }
          });
          req.on('redirect', (_status, _method, redirectUrl) => {
            finalUrl = redirectUrl;
          });
          req.on('response', (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (chunk: Buffer) => chunks.push(chunk));
            res.on('end', () => {
              clearTimeout(timer);
              const body = Buffer.concat(chunks).toString('utf8');
              resolve({
                status: res.statusCode ?? 0,
                url: finalUrl,
                text: async () => body,
              });
            });
            res.on('error', (err: Error) => {
              clearTimeout(timer);
              reject(err);
            });
          });
          req.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
          if (init?.body) req.write(init.body);
          req.end();
        }),
      });
    };
    const first = await attempt();
    // Muse 409 with no label: a stale Vercel deployment-affinity
    // pin (__vdpl/skew) can keep the subscription action bound to a
    // dead deployment. Clear ONLY affinity cookies (never auth/
    // session) plus HTTP/code/service-worker/cache-storage, then
    // retry native exactly once. Throttled per account (~15m) so a
    // persistent 409 cannot clear caches on every sweep; the login
    // itself is untouched.
    if (!shouldAutoRepairMuseQuota409(
      platform, first, this.lastQuota409RepairAt.get(account.id) ?? 0,
      Date.now()
    )) {
      return first;
    }
    this.lastQuota409RepairAt.set(account.id, Date.now());
    await this.clearMuseDeploymentAffinity(ses).catch(() => undefined);
    const retry = await attempt();
    return {
      ...retry,
      actionFound: retry.actionFound ?? first.actionFound,
      endpointsTried: [
        ...first.endpointsTried,
        MUSE_QUOTA_409_REPAIR_MARKER,
        ...retry.endpointsTried,
      ].slice(0, 32),
      detail: [
        '已自动清理部署亲和 Cookie/缓存并重试一次（409 修复）',
        retry.detail,
      ].filter(Boolean).join('；'),
    };
  }

  /**
   * Quota/reset label, native protocol HTTP first (muse/hark/
   * chatgpt, cookie-direct from the main process — reliable even
   * when the page never exposes quota, and works for a sleeping
   * account on manual 重新检测）, in-page probe as fallback for
   * every platform. Absent = unknown with recorded diagnostics
   * (reason/counts/endpoints/source) so the UI can show
   * 额度未知·未登录/探针无信号/… and settings can debug it.
   * `force` = manual 重新检测 (settings) or the one scheduled retry.
   * Returns the diagnostics (also pushed to the renderer via the
   * snapshot + the account:refresh-quota IPC result).
   */
  public async refreshQuota(
    accountId: string,
    force = false,
    isRetry = false
  ): Promise<QuotaDiagnostics | undefined> {
    // Join an in-flight check instead of returning undefined (the
    // manual 重新检测 UI used to report done instantly) or starting
    // a duplicate sweep/manual race for the same account.
    const inFlight = this.quotaInFlight.get(accountId);
    if (inFlight) return inFlight;
    // The page probe is heavy in-page (innerText layout + endpoint
    // fetches + Muse chunk scan) and native fetch is real traffic:
    // never run either for hidden/restored accounts unless forced,
    // and at most every 15 minutes per account unless forced.
    if (!force && !this.isAccountVisible(accountId)) return undefined;
    const now = Date.now();
    if (!force
        && now - (this.lastQuotaAttemptAt.get(accountId) ?? 0) < 900_000) {
      return undefined;
    }
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return undefined;
    const run = this.doRefreshQuota(accountId, account, rt, force, isRetry);
    this.quotaInFlight.set(accountId, run);
    try {
      return await run;
    } finally {
      if (this.quotaInFlight.get(accountId) === run) {
        this.quotaInFlight.delete(accountId);
      }
      // A trigger (cookie import / maam / session sync) landed
      // mid-check with fresher cookies than this run used: rerun.
      if (this.quotaPendingForce.delete(accountId)
          && this.store.getAccount(accountId)) {
        void this.refreshQuota(accountId, true);
      }
    }
  }

  /**
   * Force a quota re-check after the login state changed under us
   * (cookie import, 叠号 import, synced session applied). Clears
   * the attempt throttle; joins/queues behind an in-flight check.
   */
  public triggerQuotaRefresh(accountId: string): void {
    const timer = this.quotaRetryTimers.get(accountId);
    if (timer) {
      clearTimeout(timer);
      this.quotaRetryTimers.delete(accountId);
    }
    this.lastQuotaAttemptAt.delete(accountId);
    if (this.quotaInFlight.has(accountId)) {
      this.quotaPendingForce.add(accountId);
      return;
    }
    void this.refreshQuota(accountId, true).catch(() => undefined);
  }

  private async doRefreshQuota(
    accountId: string,
    account: Account,
    rt: AccountRuntimeState,
    force: boolean,
    isRetry: boolean
  ): Promise<QuotaDiagnostics | undefined> {
    const now = Date.now();
    const platform = accountPlatform(account);
    let tab = this.getActiveTab(accountId);
    const record = (diag: QuotaDiagnostics, label: string | null) => {
      // Strict whitelist at the storage boundary: whatever the
      // native/page/hook path produced, a non-quota label (chat
      // preview mis-captured by a visible-text scan) is never
      // stored, and a previously stored bad label is cleared below
      // instead of lingering in the subtitle/diagnostics/sync.
      if (label && !isQuotaLabel(label)) {
        label = null;
        if (diag.reason === 'ok') diag = { ...diag, reason: 'no_signal' };
      }
      const stored = this.store.getAccount(accountId);
      const rtBadLabel = Boolean(rt.quotaLabel)
        && !isQuotaLabel(rt.quotaLabel);
      const storedBadLabel = Boolean(stored?.quotaLabel)
        && !isQuotaLabel(stored?.quotaLabel);
      // 叠号 apply_detected_metadata: a 额度充足 placeholder never
      // overwrites a real reading (and does not advance its
      // freshness clock). A bad existing label is not a reading to
      // protect, so it does not block the placeholder either.
      const existingLabel = (!rtBadLabel ? rt.quotaLabel : undefined)
        ?? (!storedBadLabel ? stored?.quotaLabel : undefined);
      if (label && label === '额度充足'
          && existingLabel && existingLabel !== label
          && existingLabel !== '额度充足') {
        label = null;
        if (diag.reason === 'ok') diag = { ...diag, reason: 'no_signal' };
      }
      rt.quotaDiag = diag;
      const patch: Partial<Account> = { quotaDiag: diag };
      let clearedBadLabel = false;
      const labelChanged = Boolean(label)
        && accountQuotaChanged(stored, label!);
      if (label) {
        // Freshness clock advances ONLY on a real reading. A failed
        // probe used to stamp quotaCheckedAt=now, making a stale
        // label look fresh for 24h and winning four-end sync merges
        // over another end's good reading.
        rt.quotaCheckedAt = diag.at;
        this.lastQuotaAt.set(accountId, diag.at);
        if (rt.quotaLabel !== label) rt.quotaLabel = label;
        patch.quotaCheckedAt = diag.at;
        if (labelChanged) patch.quotaLabel = label;
        if (account.quotaUnknownReason) patch.quotaUnknownReason = undefined;
      } else if (rtBadLabel || storedBadLabel) {
        // Clear the mis-captured label (runtime and/or stored) and
        // its freshness clock: it was never a real reading, so it
        // must not win sync merges or look fresh. A good stored
        // label under a bad runtime one is kept (runtime falls
        // back to it); only the bad copies are removed.
        if (rtBadLabel) {
          rt.quotaLabel = undefined;
          rt.quotaCheckedAt = undefined;
        }
        if (storedBadLabel) {
          patch.quotaLabel = undefined;
          patch.quotaCheckedAt = undefined;
        }
        clearedBadLabel = storedBadLabel;
        if (!existingLabel) patch.quotaUnknownReason = diag.reason;
      } else if (!rt.quotaLabel && !account.quotaLabel
          && account.quotaUnknownReason !== diag.reason) {
        // No reading to protect: record why. With a cached label,
        // keep it (and its reason-free state) untouched.
        patch.quotaUnknownReason = diag.reason;
      }
      // Quota syncs four-end: a changed reading marks data dirty so
      // auto-sync uploads it; an unchanged re-probe does not churn.
      if (Object.keys(patch).length > 0) {
        this.store.updateAccount(accountId, patch, {
          // Clearing a bad stored label must sync too, so other
          // ends drop the mis-captured chat text as well.
          touch: labelChanged || clearedBadLabel,
        });
      }
      if (labelChanged) this.maybeQuotaAlert(account, label!);
      this.emitSnapshot();
      return diag;
    };
    // One delayed retry also for no_signal (native+page both came
    // back empty): SPA/session data often lands seconds later.
    const finish = (diag: QuotaDiagnostics, label: string | null) => {
      const recorded = record(diag, label);
      const effectiveLabel = label && isQuotaLabel(label) ? label : null;
      if (!effectiveLabel && recorded.reason === 'no_signal' && !isRetry) {
        this.scheduleQuotaRetry(accountId);
      }
      return recorded;
    };
    const currentUrl = tab && !tab.view.webContents.isDestroyed()
      ? tab.view.webContents.getURL()
      : rt.currentUrl;
    const knownLoggedOut =
      rt.profileSyncState === 'not_logged_in' ||
      rt.needsLogin ||
      isLoginUrl(platform, currentUrl);
    // Known not-logged-in and not forced: probing would only collect
    // guest-page noise; record the precise reason. A forced manual
    // re-check still tries native first — cookies may have just been
    // imported while the login verdict is stale.
    if (knownLoggedOut && !force) {
      this.lastQuotaAttemptAt.set(accountId, now);
      return finish(
        diagnoseQuotaProbe(null, null, { at: now, loggedIn: false }), null
      );
    }
    this.lastQuotaAttemptAt.set(accountId, now);
    try {
      // 1) Native protocol HTTP (preferred).
      const native = await this.fetchNativeQuotaForAccount(account)
        .catch((): NativeQuotaResult | null => null);
      if (native?.label) {
        return finish(
          {
            at: Date.now(),
            reason: 'ok',
            payloadCount: 1,
            lineCount: 0,
            endpointsTried: native.endpointsTried,
            actionFound: native.actionFound,
            source: 'native',
            detail: native.detail,
          },
          native.label
        );
      }
      const nativeDiag = native
        ? {
            endpointsTried: native.endpointsTried,
            actionFound: native.actionFound,
            detail: native.detail,
          }
        : null;
      // Native says unauthenticated and we already believed logged
      // out: precise 未登录， no page-probe noise.
      if (native?.unauthenticated && knownLoggedOut) {
        return finish(
          {
            at: Date.now(),
            reason: 'not_logged_in',
            payloadCount: 0,
            lineCount: 0,
            endpointsTried: native.endpointsTried,
            actionFound: native.actionFound,
            source: 'native',
            detail: native.detail,
          },
          null
        );
      }
      // Manual refresh on a sleeping account: wake its page in the
      // background (layout stays on the current account) so the
      // in-page Turbopack/hook path can run — native raw POST alone
      // now answers 409. 叠号 triggers are native-only (startup /
      // 15-min sweep / manual, no page); this wake is our fallback
      // for when that protocol call is refused.
      if (force && (platform === 'muse' || platform === 'hark')
          && (!tab || tab.view.webContents.isDestroyed())) {
        tab = await this.ensureAccountHasTab(account).catch(() => tab);
        const deadline = Date.now() + 12_000;
        while (tab && tab.loading && Date.now() < deadline
            && !tab.view.webContents.isDestroyed()) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
      // 2) In-page probe fallback (needs a live, loaded tab).
      if (!tab || tab.loading || tab.view.webContents.isDestroyed()) {
        if (!isRetry && !native?.unauthenticated) {
          this.scheduleQuotaRetry(accountId);
        }
        return finish(
          {
            ...diagnoseQuotaProbe(null, null, {
              at: Date.now(),
              loggedIn: native?.unauthenticated ? false : null,
            }),
            ...(nativeDiag
              ? {
                  endpointsTried: nativeDiag.endpointsTried,
                  actionFound: nativeDiag.actionFound,
                  source: 'native' as const,
                  detail: nativeDiag.detail,
                }
              : {}),
          },
          null
        );
      }
      // Replay the page's own quota fetch through the hook first:
      // its capture lands via the bridge (subtitle updates even if
      // this probe still finds nothing) and in the hook cache the
      // probe reads as fallback. Brief wait only on this
      // native-failed path, and only when a trigger actually fired.
      if (platform === 'muse' || platform === 'hark') {
        const triggered = await this.ensureQuotaHookAndTrigger(
          accountId, force
        );
        if (triggered && !tab.view.webContents.isDestroyed()) {
          await new Promise((r) => setTimeout(r, force ? 300 : 1200));
        }
        if (tab.view.webContents.isDestroyed()) {
          return finish(
            diagnoseQuotaProbe(null, null, { at: Date.now() }), null
          );
        }
      }
      const probe = (await tab.view.webContents.executeJavaScript(
        QUOTA_PROBE_SCRIPT, true
      )) as QuotaProbeResult;
      const label = parseQuotaProbe(probe);
      const loggedIn = rt.profileSyncState === 'synced' ||
        rt.profileSyncState === 'logged_in_syncing' ? true : null;
      const diag = diagnoseQuotaProbe(probe, label, {
        at: Date.now(),
        loggedIn,
      });
      if (!label && native?.unauthenticated && diag.reason === 'no_signal') {
        diag.reason = 'not_logged_in';
      }
      return finish(
        {
          ...diag,
          source: 'page',
          // Keep the native attempt visible in diagnostics.
          endpointsTried: [
            ...diag.endpointsTried.filter(
              (e) => e.startsWith('turbopack')),
            ...(nativeDiag?.endpointsTried ?? []),
            ...diag.endpointsTried.filter(
              (e) => !e.startsWith('turbopack')),
          ].slice(0, 20),
          actionFound: diag.actionFound ?? nativeDiag?.actionFound,
          detail: label
            ? diag.detail
            : [nativeDiag?.detail, diag.detail].filter(Boolean).join('；')
              || undefined,
        },
        label
      );
    } catch (err) {
      if (!isRetry) this.scheduleQuotaRetry(accountId);
      return finish(
        diagnoseQuotaProbe(null, null, {
          at: Date.now(),
          error: err instanceof Error ? err.message : String(err),
        }),
        null
      );
    }
  }

  /** One delayed retry after page-not-ready / probe error / no_signal. */
  private scheduleQuotaRetry(accountId: string): void {
    if (this.quotaRetryTimers.has(accountId)) return;
    const timer = setTimeout(() => {
      this.quotaRetryTimers.delete(accountId);
      if (this.mainWindow.isDestroyed()) return;
      // No visibility gate: native quota works for sleeping
      // accounts, and the background sweep's retries used to be
      // dropped here because the account was not on screen.
      if (this.quotaInFlight.has(accountId)) {
        this.quotaPendingForce.add(accountId);
        return;
      }
      void this.refreshQuota(accountId, true, true);
    }, 6_000);
    timer.unref?.();
    this.quotaRetryTimers.set(accountId, timer);
  }

  /**
   * After a login verdict, a pre-login diagnostic （未登录/页面未就绪）
   * must not suppress probing for 15 minutes: force one fresh probe.
   */
  /** Background native quota sweep over all native-platform accounts. */
  private async refreshAllNativeQuota(intervalMinutes = 15): Promise<void> {
    if (this.mainWindow.isDestroyed()) return;
    // Sweep in-flight guard: a slow sweep (many accounts x timeouts)
    // must not stack with the next 15-minute tick.
    if (this.quotaSweepInFlight) return;
    this.quotaSweepInFlight = true;
    try {
      const due = this.store.getAccounts().filter((acct) => {
        if (!isNativeQuotaPlatform(accountPlatform(acct))) return false;
        // Freshness = last success; a recent attempt (manual/retry)
        // also defers the sweep briefly instead of double-probing.
        const freshMs = Math.min(900_000, Math.max(60_000, intervalMinutes * 60_000));
        if (Date.now() - (this.lastQuotaAt.get(acct.id) ?? 0) < freshMs) {
          return false;
        }
        if (Date.now() - (this.lastQuotaAttemptAt.get(acct.id) ?? 0) < 60_000) {
          return false;
        }
        return true;
      });
      // Bounded concurrency: sequential sweeps over many accounts
      // took minutes; unbounded would hammer the platforms.
      let next = 0;
      const workers = Array.from(
        { length: Math.min(3, due.length) },
        async () => {
          while (next < due.length) {
            const acct = due[next];
            next += 1;
            if (this.mainWindow.isDestroyed()) return;
            // force=true bypasses the visible-only gate; native
            // fetch needs no live tab, page probe simply finds none.
            await this.refreshQuota(acct.id, true).catch(() => undefined);
          }
        }
      );
      await Promise.all(workers);
    } finally {
      this.quotaSweepInFlight = false;
    }
  }

  private refreshQuotaAfterLoginCheck(accountId: string): void {
    const rt = this.runtime.get(accountId);
    const account = this.store.getAccount(accountId);
    const reason = rt?.quotaDiag?.reason;
    const hasLabel = Boolean(rt?.quotaLabel ?? account?.quotaLabel);
    // Missing label forces a re-probe after login whatever the last
    // diagnostic (a guest-page no_signal used to suppress probing
    // for 15 minutes past the login transition). The hook trigger
    // runs alongside: the page is logged in now, so its own
    // subscription/billing fetch can finally answer.
    const force = shouldForceQuotaAfterLogin(hasLabel, reason);
    // The profile poll calls this every 30s; forced re-probes are
    // throttled (1 min after a login verdict, 5 min while a logged-in
    // account keeps returning no_signal).
    const throttleMs = reason === 'no_signal' ? 300_000 : 60_000;
    if (force
        && Date.now() - (this.lastQuotaAttemptAt.get(accountId) ?? 0)
          < throttleMs) {
      return;
    }
    if (force) void this.ensureQuotaHookAndTrigger(accountId);
    void this.refreshQuota(accountId, force);
  }

  // ------------------------------------------ Google sign-in block

  /**
   * Google refused OAuth in the embedded view
   * ("此浏览器或应用可能不安全"). Flag the account so the renderer
   * shows the alternatives banner （邮箱密码登录 / 系统浏览器登录 /
   * Cookie导入）; cleared when the view navigates off the block page.
   */
  private noteGoogleLoginBlocked(accountId: string): void {
    const account = this.store.getAccount(accountId);
    const rt = this.runtime.get(accountId);
    if (!account || !rt) return;
    const loginUrl = platformLoginUrl(accountPlatform(account), account.url);
    if (rt.googleLoginBlocked?.loginUrl === loginUrl) return;
    rt.googleLoginBlocked = { at: Date.now(), loginUrl };
    rt.needsLogin = true;
    this.applyNotLoggedIn(accountId);
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('auth:google-blocked', {
        accountId,
        platform: accountPlatform(account),
        loginUrl,
        at: rt.googleLoginBlocked.at,
      });
    }
    this.emitSnapshot();
  }

  private clearGoogleLoginBlocked(accountId: string): void {
    const rt = this.runtime.get(accountId);
    if (rt?.googleLoginBlocked) {
      rt.googleLoginBlocked = undefined;
      this.emitSnapshot();
    }
  }

  /**
   * Check one webContents (account tab or auth popup) for the Google
   * block: URL marker first (no page access), then — only on
   * accounts.google.* — a visible-text probe, deduped per URL.
   * Returns true when blocked. Popups are closed by the caller so the
   * main-window banner is what the user sees.
   */
  private async checkGoogleBlock(
    accountId: string,
    wc: Electron.WebContents
  ): Promise<boolean> {
    if (wc.isDestroyed()) return false;
    const url = wc.getURL();
    if (isGoogleBlockUrl(url)) {
      this.noteGoogleLoginBlocked(accountId);
      return true;
    }
    let host = '';
    try { host = new URL(url).hostname; } catch { return false; }
    if (!isGoogleAccountsHost(host)) return false;
    if (this.googleBlockProbed.get(wc.id) === url) {
      return Boolean(this.runtime.get(accountId)?.googleLoginBlocked);
    }
    this.googleBlockProbed.set(wc.id, url);
    try {
      const text = (await wc.executeJavaScript(
        GOOGLE_BLOCK_PROBE_SCRIPT, true
      )) as string;
      if (!wc.isDestroyed() && detectGoogleBlock(wc.getURL(), text)) {
        this.noteGoogleLoginBlocked(accountId);
        return true;
      }
    } catch { /* page navigating; next nav re-checks */ }
    return false;
  }

  /**
   * Apply the account's effective proxy (account > global > system).
   * Throws on an unparseable/unsupported proxy URL or a setProxy
   * failure; the applied-cache is written only AFTER success, so a
   * failed apply is retried next time instead of being remembered
   * as applied forever (both were fail-open bugs: quota requests
   * silently went direct / via a stale proxy).
   */
  private async applyProxyForAccount(account: Account): Promise<void> {
    const partition = this.getPartition(account.id);
    const effectiveProxy =
      account.proxyUrl.trim() || this.store.getSettings().globalProxyUrl.trim();
    // Relay/skip only apply to the account's own landing proxy
    // (叠号 v0.9.13): a global-proxy account keeps system chaining.
    const bridgeOpts = account.proxyUrl.trim()
      ? { relayUrl: (account.proxyRelayUrl ?? '').trim() || undefined,
          skipSystemProxy: Boolean(account.proxySkipSystemProxy)
            && !(account.proxyRelayUrl ?? '').trim() }
      : {};
    const appliedKey = `${effectiveProxy}\n${bridgeOpts.relayUrl ?? ''}\n${bridgeOpts.skipSystemProxy ? 1 : 0}`;
    if (this.appliedProxies.get(partition) === appliedKey) {
      // 叠号 v0.8.0 proxy_bridge alive check: the cache key is the
      // proxy string, so a bridge listener that died (fatal accept
      // error) or was LRU-evicted is invisible here — the session
      // would keep pointing at a dead local port and every quota
      // request would fail until restart. Re-apply (recreate the
      // bridge, setProxy the new port) when it is not alive.
      const needsBridge = effectiveProxy
        && (normalizeProxyRules(effectiveProxy)?.needsBridge
          || bridgeOpts.relayUrl || bridgeOpts.skipSystemProxy);
      if (!needsBridge
          || isLocalProxyBridgeAlive(effectiveProxy, bridgeOpts)) {
        return;
      }
    }
    const ses = session.fromPartition(partition);
    if (effectiveProxy) {
      const normalized = normalizeProxyRules(effectiveProxy);
      if (!normalized) {
        throw new Error(`代理地址格式不支持：${effectiveProxy.slice(0, 64)}`);
      }
      // 叠号 proxy_bridge: http+auth / https / socks5(h) go through
      // a local HTTP bridge (Chromium proxyRules cannot carry
      // SOCKS5/auth credentials). Bridge start failure throws ->
      // fail-closed, never direct.
      let rules = normalized.rules;
      if (normalized.needsBridge || bridgeOpts.relayUrl
          || bridgeOpts.skipSystemProxy) {
        const bridge = (await resolveLocalHttpProxy(
          effectiveProxy, bridgeOpts))
          .replace(/^https?:\/\//, '');
        rules = `http=${bridge};https=${bridge}`;
      }
      await ses.setProxy({ proxyRules: rules });
      if (normalized.username) {
        this.proxyCredentials.set(partition, {
          username: normalized.username,
          password: normalized.password ?? '',
        });
      } else {
        this.proxyCredentials.delete(partition);
      }
    } else {
      await ses.setProxy({ mode: 'system' });
      this.proxyCredentials.delete(partition);
    }
    this.appliedProxies.set(partition, appliedKey);
  }

  /** Answer proxy-auth challenges for an embedded page from the
   *  account proxy URL's userinfo (Electron has no other lever). */
  private attachProxyAuth(wc: Electron.WebContents, accountId: string): void {
    wc.on('login', (event, _request, authInfo, callback) => {
      if (!authInfo.isProxy) return;
      const cred = this.proxyCredentials.get(this.getPartition(accountId));
      if (!cred) return;
      event.preventDefault();
      callback(cred.username, cred.password);
    });
  }

  /** UA for an account: custom override > preset (real Chrome
   *  version) > cleaned real UA. rawUa must be the pre-fingerprint
   *  Electron UA so 'auto' restores the true platform segment. */
  private accountUserAgent(
    account: Partial<Account> | undefined, rawUa: string
  ): string {
    const fp = resolveAccountFingerprint(account ?? {});
    return fp.customUserAgent
      ?? buildPresetUserAgent(fp.userAgentPreset, chromeVersionFromUa(rawUa))
      ?? cleanUserAgent(rawUa);
  }

  /** Apply the account's fingerprint UA + Accept-Language to its
   *  partition session (idempotent; safe before registration). */
  private applySessionFingerprint(accountId: string): void {
    const partition = this.getPartition(accountId);
    const ses = session.fromPartition(partition);
    if (!this.sessionRawUa.has(partition)) {
      this.sessionRawUa.set(partition, ses.getUserAgent());
    }
    const account = this.store.getAccount(accountId);
    const fp = resolveAccountFingerprint(account ?? {});
    const ua = this.accountUserAgent(account, this.sessionRawUa.get(partition)!);
    this.sessionAppliedUa.set(partition, ua);
    try {
      ses.setUserAgent(ua, fp.language);
    } catch { /* keep previous UA */ }
  }

  private ensureDownloadListener(accountId: string): void {
    const partition = this.getPartition(accountId);
    if (this.registeredSessions.has(partition)) return;
    this.registeredSessions.add(partition);

    const ses = session.fromPartition(partition);
    // Fingerprint UA + language session-wide, BEFORE any view in this
    // partition loads (callers register the session first): the raw
    // Electron UA carries an "AIPro/<version>" app token that
    // verification checks (Hark/Cloudflare, Google sign-in) reject as
    // an embedded client, so the default is the cleaned real UA; a
    // per-account preset/custom UA + language overrides it (preset
    // keeps the real Chromium version). Popups inherit the session UA.
    if (!this.sessionRawUa.has(partition)) {
      this.sessionRawUa.set(partition, ses.getUserAgent());
    }
    this.applySessionFingerprint(accountId);
    // Pin User-Agent + align Sec-CH-UA* with it on every request in
    // this account's partition (main frame, subresources, verification
    // iframes, popups), so no request can leak the raw Electron UA or
    // a client-hint version/platform that disagrees with the UA.
    // Referer and all other headers pass through untouched.
    try {
      ses.webRequest.onBeforeSendHeaders((details, callback) => {
        // Read the CURRENT applied UA so a fingerprint edit takes
        // effect without re-registering the session hook.
        const ua = this.sessionAppliedUa.get(partition)
          ?? cleanUserAgent(this.sessionRawUa.get(partition) ?? '');
        callback({
          requestHeaders: alignClientHintHeaders(details.requestHeaders, ua),
        });
      });
    } catch { /* session UA above still applies */ }
    // Deny device permissions by default; only notifications are
    // allowed. Note: WebAuthn/passkey is NOT in Electron 33's
    // permission union, so this cannot stop passkey-autofill dialogs
    // — that is suppressed in-page by src/lib/passkeyGuard.ts
    // (injected via the account-view and popup preloads). If a future
    // Electron adds a 'publickey-credentials-get' permission, it is
    // denied here by default like everything else.
    const notificationsAllowed = () => {
      const acct = this.store.getAccount(accountId);
      return !this.store.getSettings().muteNotifications && !acct?.muted
        && !this.getWindowFlags().isLocked;
    };
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === 'notifications' && notificationsAllowed());
    });
    ses.setPermissionCheckHandler(
      (_wc, permission) => permission === 'notifications' && notificationsAllowed()
    );
    // Login-state sync: a real cookie change on an opted-in account
    // marks syncable data dirty so auto-sync uploads the fresh session.
    // Hash comparison in refreshSessionMeta ignores tracker churn and
    // the echo of applying a synced session.
    ses.cookies.on('changed', () => {
      if (this.applyingSessions.has(accountId)) return;
      const acct = this.store.getAccount(accountId);
      if (!acct?.syncLoginState) return;
      if (this.store.getSettings().syncLoginStateEnabled === false) return;
      const prev = this.sessionCheckTimers.get(accountId);
      if (prev) clearTimeout(prev);
      this.sessionCheckTimers.set(accountId, setTimeout(() => {
        this.sessionCheckTimers.delete(accountId);
        void this.refreshSessionMeta(accountId);
      }, 5_000));
    });
    ses.on('will-download', (_event, item) => {
      const id = crypto.randomUUID();
      const sendUpdate = (state: DownloadItem['state']) => {
        const sp = item.getSavePath();
        if (sp) this.knownDownloadPaths.add(sp);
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
    wc.setWindowOpenHandler(({ url, features }) => {
      if (url.startsWith('mailto:') || url.startsWith('tel:')) {
        void shell.openExternal(url);
        return { action: 'deny' };
      }
      // File links opened via window.open would otherwise spawn a
      // blank popup window that never renders. Route them through
      // this webContents' own download path instead: same session
      // (cookies/proxy), and the existing will-download/DownloadBar
      // flow reports progress.
      if (looksLikeFileDownload(url)) {
        wc.downloadURL(url);
        return { action: 'deny' };
      }
      // Only web popups (plus about:blank, which OAuth/verification
      // flows open first and navigate afterwards). javascript:/data:
      // window.open targets are never legitimate here.
      if (!/^https?:\/\//i.test(url) && url !== 'about:blank') {
        return { action: 'deny' };
      }
      const isAuthLike =
        /oauth|login|signin|auth|accounts\.google|facebook|appleid|weixin|dingtalk|feishu|challenges\.cloudflare|hcaptcha|recaptcha/i.test(
          url
        );
      // Respect the size the page asked for (verification widgets are
      // sized deliberately); clamp to something usable. Ignoring
      // `features` entirely used to open every popup at a fixed size.
      const feat = (name: string): number | undefined => {
        const m = new RegExp(`(?:^|,)\\s*${name}=(\\d+)`).exec(features || '');
        return m ? Number(m[1]) : undefined;
      };
      const clamp = (v: number | undefined, lo: number, hi: number, dflt: number) =>
        Math.min(hi, Math.max(lo, v ?? dflt));
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: clamp(feat('width'), 360, 1400, isAuthLike ? 540 : 1120),
          height: clamp(feat('height'), 420, 1000, isAuthLike ? 720 : 780),
          show: true,
          autoHideMenuBar: true,
          backgroundColor: this.webBackground(),
          parent: ownerWindow,
          webPreferences: {
            // Same per-account partition: cookies/storage (incl. any
            // verification clearance cookie) stay inside this account,
            // and window.opener/postMessage keep working because this
            // is a real child window, not a re-navigation. No identity
            // hook in popups — auth/verification pages run untouched
            // except the passkey-autofill guard preload, without which
            // OAuth login popups pop the Windows passkey dialog on
            // load/focus (conditional mediation; see passkeyGuard.ts).
            partition,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: true,
            additionalArguments: this.timezoneArgs(
              this.store.getAccount(accountId) ?? ({} as Account)
            ),
            ...(fs.existsSync(path.join(__dirname, 'passkeyGuardPreload.js'))
              ? { preload: path.join(__dirname, 'passkeyGuardPreload.js') }
              : {}),
          },
        },
      };
    });

    wc.on('did-create-window', (popupWindow) => {
      popupWindow.setMenuBarVisibility(false);
      popupWindow.setBackgroundColor(this.webBackground());
      const popWc = popupWindow.webContents;
      popWc.setUserAgent(this.accountUserAgent(
        this.store.getAccount(accountId),
        this.sessionRawUa.get(partition) ?? popWc.getUserAgent()));
      this.registerThemedContents(popWc);
      this.popoutWindows.add(popupWindow);
      // Map auth/OAuth popups to the account too: they share its
      // partition, so 修复此账号 / 删除账号 must close them before
      // clearing that partition.
      this.popoutAccountByWindow.set(popupWindow, accountId);
      popupWindow.on('closed', () => {
        this.popoutWindows.delete(popupWindow);
        this.popoutAccountByWindow.delete(popupWindow);
      });
      this.configurePopupRouting(popWc, partition, popupWindow, accountId);
      this.attachProxyAuth(popWc, accountId);
      // Google OAuth often runs in this popup; when Google blocks the
      // embedded browser, close the dead-end popup and surface the
      // alternatives banner in the main window instead.
      const checkPopupBlock = () => {
        void this.checkGoogleBlock(accountId, popWc).then((blocked) => {
          if (blocked && !popupWindow.isDestroyed()) popupWindow.close();
        });
      };
      popWc.on('did-navigate', checkPopupBlock);
      popWc.on('did-stop-loading', checkPopupBlock);
      // OAuth login finishing in the popup often leaves the main tab
      // on the same URL (SPA state flip, no navigation): without
      // this, no login check — hence no identity fetch and no quota
      // re-probe — was ever scheduled after login.
      popupWindow.on('closed', () => {
        this.scheduleProfileCheck(accountId, 900);
      });
    });
  }

  /** Per-account timezone passed to the preload via argv so the
   *  override installs at document-start （叠号 initialization script). */
  private timezoneArgs(account: Account): string[] {
    const args: string[] = [];
    const tz = parseAccountTimezone(account.timezone);
    if (tz) args.push(`--aipro-timezone=${tz}`);
    // Fingerprint language for the preload's navigator override;
    // always passed (resolved default included) so JS matches the
    // session Accept-Language header.
    args.push(`--aipro-language=${resolveAccountFingerprint(account).language}`);
    return args;
  }

  /** Account-view preload args: timezone + auto-approve opt-in.
   *  Auth/OAuth popups use timezoneArgs only — consent prompts in a
   *  login popup are never auto-approved. */
  private accountViewArgs(account: Account): string[] {
    const args = this.timezoneArgs(account);
    if (this.store.getSettings().autoApprove === true) {
      args.push('--aipro-auto-approve=1');
    }
    return args;
  }

  private async spawnTabView(account: Account, targetUrl: string): Promise<TabInstance> {
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    // A bad proxy string must not brick opening the account; the
    // quota path re-applies and fails closed with a clear detail.
    await this.applyProxyForAccount(account).catch(() => undefined);

    // Document-start identity hook: collects only, applied after login.
    const hookPreload = path.join(__dirname, 'profileHookPreload.js');
    const view = new WebContentsView({
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
        additionalArguments: this.accountViewArgs(account),
        ...(fs.existsSync(hookPreload) ? { preload: hookPreload } : {}),
      },
    });

    const tab: TabInstance = {
      id: crypto.randomUUID(),
      spawnedAt: Date.now(),
      view,
      title: account.name,
      url: normalizeUrl(targetUrl),
      loading: true,
      hadAuthenticatedPage: false,
    };

    const wc = view.webContents;
    // Paint the stage in the app theme before first load / on switch, so a
    // dark app never flashes a white page area while the site loads.
    view.setBackgroundColor(this.webBackground());
    this.registerThemedContents(wc);
    wc.setUserAgent(this.accountUserAgent(
      account, this.sessionRawUa.get(partition) ?? wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    this.applyZoomFactor(wc, account.zoomFactor || 1);
    // Visible views load unthrottled; hidden restore/prewarm views
    // stay throttled during first load so a restore burst cannot
    // starve the account the user is looking at. did-stop-loading
    // then applies the keepalive policy.
    wc.setBackgroundThrottling(!this.isAccountVisible(account.id));

    this.configurePopupRouting(wc, partition, this.mainWindow, account.id);
    this.attachInputShortcuts(wc, account.id);
    this.attachProxyAuth(wc, account.id);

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
      // SPA in-page navigations fire repeatedly with the same URL
      // (streaming/history churn): no state change, no snapshot push,
      // no profile-check reschedule.
      if (currentUrl === tab.url && tab.navSynced) return;
      tab.navSynced = true;
      tab.url = currentUrl;
      // Google sign-in block: flag for the alternatives banner; any
      // navigation off Google accounts clears it (email login, home…).
      if (isGoogleBlockUrl(currentUrl)) {
        this.noteGoogleLoginBlocked(account.id);
      } else {
        let navHost = '';
        try { navHost = new URL(currentUrl).hostname; } catch { /* about:blank */ }
        if (navHost && !isGoogleAccountsHost(navHost)) {
          this.clearGoogleLoginBlocked(account.id);
        }
      }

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
      // Proxy load watchdog (叠号 v0.9.12 race lesson): proxied
      // first loads get a longer budget, and a timer armed for
      // an earlier navigation never fails a later/finished one.
      const armedGen = (tab.loadGen = (tab.loadGen ?? 0) + 1);
      const armedUrl = tab.url;
      const usesProxy = Boolean(
        (this.store.getAccount(account.id)?.proxyUrl ?? '').trim()
        || this.store.getSettings().globalProxyUrl.trim());
      setTimeout(() => {
        if (wc.isDestroyed() || !loadWatchdogShouldFire({
          armedGen, currentGen: tab.loadGen ?? 0,
          stillLoading: tab.loading, armedUrl, currentUrl: tab.url,
        })) return;
        tab.watchdogFiredGen = armedGen;
        const rtW = this.runtime.get(account.id);
        if (rtW && isActiveTab()) {
          rtW.status = 'error';
          rtW.errorMessage = usesProxy
            ? '页面加载超时（代理较慢或不可用），可重试或检查代理'
            : '页面加载超时，可重试或检查网络';
        }
        this.syncLayout();
        this.emitSnapshot();
      }, loadTimeoutMs(usesProxy));
      tab.navSynced = false; // a real (re)load re-runs nav sync once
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
      // A load that eventually arrives clears its own watchdog
      // error (never a real did-fail-load error).
      if (tab.watchdogFiredGen !== undefined
        && tab.watchdogFiredGen === tab.loadGen) {
        tab.watchdogFiredGen = undefined;
        const rtW = this.runtime.get(account.id);
        if (rtW && rtW.status === 'error'
          && /页面加载超时/.test(rtW.errorMessage ?? '')) {
          rtW.status = 'active';
          rtW.errorMessage = undefined;
        }
      }
      wc.setBackgroundThrottling(
        shouldThrottleBackground(
          this.keepAliveLevel(),
          this.isAccountVisible(account.id)
        )
      );
      if (this.isAccountVisible(account.id)) this.wakeTab(tab, false);
      const rt = this.runtime.get(account.id);
      if (rt && isActiveTab() && rt.status !== 'error') {
        rt.status = 'active';
      }
      this.applyZoomFactor(wc, this.store.getAccount(account.id)?.zoomFactor || 1);
      syncNav(); // schedules the login check; fetch is login-gated
      void this.checkGoogleBlock(account.id, wc);
      // Quota hook: preload injection is async and its one
      // self-trigger may have been spent pre-login. When the
      // subtitle has no (fresh) label, ensure the hook is installed
      // and replay the page's quota fetch now that the page loaded.
      const rtQuota = this.runtime.get(account.id);
      const quotaStale = !rtQuota?.quotaLabel
        || Date.now() - (rtQuota.quotaCheckedAt ?? 0) > 15 * 60_000;
      if (quotaStale && isActiveTab()) {
        void this.ensureQuotaHookAndTrigger(account.id);
      }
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
      // Hide the native view so the renderer's error/retry
      // placeholder is actually visible (not covered by a blank page).
      this.syncLayout();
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
      if (changed && tab.title && !/^(gemini|chatgpt|claude|muse|hark|deepseek|豆包|kimi)$/i.test(tab.title.trim())) {
        this.notePageActivity(account.id, tab);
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
    void wc.loadURL(tab.url).catch(() => { /* did-fail-load shows error UI */ });
    return tab;
  }

  private async ensureAccountHasTab(
    account: Account,
    freshUrl?: string
  ): Promise<TabInstance> {
    // Concurrent callers (activate + prewarm + split) must share one
    // spawn; two spawns leak the first group's views in contentView.
    const inFlight = this.tabSpawnInFlight.get(account.id);
    if (inFlight) return inFlight;
    const promise = this.spawnAccountTabs(account, freshUrl).finally(() => {
      this.tabSpawnInFlight.delete(account.id);
    });
    this.tabSpawnInFlight.set(account.id, promise);
    return promise;
  }

  private async spawnAccountTabs(
    account: Account,
    freshUrl?: string
  ): Promise<TabInstance> {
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

    // Session restore: reopen this account's saved tabs (login URLs
    // fall back to the account home; identity/login gating unchanged).
    // freshUrl (修复此账号 reopen): start at the account home, never
    // restore the cleared login's saved tab URLs.
    const saved = freshUrl || this.store.getSettings().restoreSession === false
      ? undefined
      : this.store.getSession().tabs[account.id];
    const savedUrls = (saved?.urls ?? []).filter(
      (u) => !isLoginUrl(accountPlatform(account), u)
    );
    const urls = freshUrl
      ? [freshUrl]
      : savedUrls.length > 0
        ? savedUrls
        : [preferredInitialUrl(accountPlatform(account), account.url, {
          // Initial-URL choice only needs "looks logged in" (name+
          // avatar present); the stricter identityComplete would
          // send established Hark accounts back to the login page.
          identityComplete: Boolean(account.avatarUrl)
            && !isPlaceholderAccountName(account.name),
        })];
    const tabs: TabInstance[] = [];
    for (const url of urls) {
      tabs.push(await this.spawnTabView(account, url));
    }
    const activeIndex = Math.min(
      tabs.length - 1,
      Math.max(0, saved?.activeIndex ?? 0)
    );
    const firstTab = tabs[activeIndex];
    this.accountTabs.set(account.id, {
      tabs,
      activeTabId: firstTab.id,
    });
    this.applyKeepAlivePolicy();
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
      }, 6000 + idx * 4000);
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
      // Subtitle precision: unknown quota while logged out is 未登录，
      // not whatever an earlier guest-page probe concluded.
      if (!rt.quotaLabel && rt.quotaDiag?.reason !== 'not_logged_in') {
        rt.quotaDiag = {
          at: Date.now(),
          reason: 'not_logged_in',
          payloadCount: rt.quotaDiag?.payloadCount ?? 0,
          lineCount: rt.quotaDiag?.lineCount ?? 0,
          endpointsTried: rt.quotaDiag?.endpointsTried ?? [],
          actionFound: rt.quotaDiag?.actionFound,
        };
        const acct = this.store.getAccount(accountId);
        if (acct && acct.quotaUnknownReason !== 'not_logged_in') {
          // Reason only — a logout verdict is not a quota reading
          // and must not advance quotaCheckedAt freshness.
          this.store.updateAccount(
            accountId,
            { quotaUnknownReason: 'not_logged_in' },
            { touch: false }
          );
        }
      }
    }
    this.setProfileSyncState(accountId, 'not_logged_in');
    const active = tab ?? this.getActiveTab(accountId);
    if (active && !active.view.webContents.isDestroyed()) {
      void clearHookIdentity(active.view.webContents);
    }
    this.emitSnapshot();
  }

  /**
   * Identity already fetched once after login (or fully customized):
   * no auto re-fetch. Name+avatar merely being present is not enough
   * (import/sync/typed-at-creation) — see isIdentityComplete.
   */
  private identityComplete(acct: Account): boolean {
    return isIdentityComplete(acct);
  }

  /** No auto identity work left: Muse identity fetched once, or a
   *  non-Muse platform (identity auto-refresh is Muse-only). */
  private identityAutoDone(acct: Account): boolean {
    return !shouldAutoSyncIdentity(accountPlatform(acct), acct);
  }

  /** Debounced login check (navigation / open / SPA login transition). */
  private scheduleProfileCheck(accountId: string, delayMs: number, force = false, resetCustom = false): void {
    const acct = this.store.getAccount(accountId);
    if (!acct || accountPlatform(acct) === 'custom') return;
    // Identity once: a fetched/custom identity is only refreshed
    // manually. The shortcut is taken only after a logged-in verdict
    // this session (state 'synced'): it used to also fire from
    // 'unknown', marking the account synced + not-needs-login with
    // no login check at all, so the first post-login fetch (and the
    // quota re-probe keyed off it) never happened.
    const rt0 = this.runtime.get(accountId);
    if (!force && this.identityAutoDone(acct)
        && rt0?.profileSyncState === 'synced') {
      rt0.needsLogin = false;
      this.refreshQuotaAfterLoginCheck(accountId);
      return;
    }
    this.clearProfileSyncTimers(accountId);
    const timer = setTimeout(
      () => void this.checkLoginAndSync(accountId, force, resetCustom),
      delayMs
    );
    this.profileSyncTimers.set(accountId, [timer]);
  }

  private pollVisibleAccountProfiles(): void {
    if (this.mainWindow.isDestroyed() || !this.mainWindow.isVisible()) return;
    for (const id of this.getVisibleIds()) {
      const acct = this.store.getAccount(id);
      if (!acct || accountPlatform(acct) === 'custom') continue;
      const rt = this.runtime.get(id);
      const state = rt?.profileSyncState ?? 'unknown';
      if (this.identityAutoDone(acct) && state === 'synced') {
        this.refreshQuotaAfterLoginCheck(id);
        continue;
      }
      if (state === 'checking' || state === 'logged_in_syncing') continue;
      const tab = this.getActiveTab(acct.id);
      if (!tab || tab.loading || tab.view.webContents.isDestroyed()) continue;
      // Not logged in: no identity fetch, but DO re-check the verdict
      // at a slow cadence when the tab is no longer on a login URL.
      // Login can complete without any main-tab navigation (OAuth
      // popup, SPA state flip, cookie import into a sleeping tab);
      // the poll used to skip not_logged_in forever, so identity and
      // quota never refreshed after such a login.
      if (state === 'not_logged_in') {
        const url = tab.view.webContents.getURL();
        if (!/^https?:/i.test(url)
            || isLoginUrl(accountPlatform(acct), url)) continue;
        if (Date.now() - (this.lastProfileCheckAt.get(id) ?? 0) < 60_000) {
          continue;
        }
        void this.checkLoginAndSync(acct.id, false);
        continue;
      }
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
      // Legacy account (good name+avatar, no sync record) whose one
      // re-fetch keeps failing: re-check on the 10-minute cadence,
      // not every poll — the displayed identity is already whole.
      if ((state === 'sync_failed' || state === 'sync_uncertain') &&
          acct.avatarUrl && !isPlaceholderAccountName(acct.name) &&
          Date.now() - lastCheck < 10 * 60_000) continue;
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
    force = false,
    resetCustom = false
  ): Promise<{ name?: string; avatarUrl?: string } | null> {
    return this.checkLoginAndSync(accountId, force, resetCustom);
  }

  private async checkLoginAndSync(
    accountId: string,
    force: boolean,
    resetCustom = false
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
          this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts), force, resetCustom);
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

      this.refreshQuotaAfterLoginCheck(accountId);
      // Identity auto-refresh is Muse-only, once after first login:
      // other platforms keep their platform icon / existing name and
      // are never auto-fetched (manual 同步形象 with force still can).
      if (!force && platform !== 'muse') {
        this.profileSyncAttempts.delete(accountId);
        this.setProfileSyncState(accountId, 'sync_succeeded');
        this.emitSnapshot();
        return { name: account.name, avatarUrl: account.avatarUrl };
      }
      // A fetched/custom identity is never auto re-fetched; manual
      // refresh only. (Name+avatar present but never synced does NOT
      // count — that was the name-never-refreshes bug.)
      // Blank 备注 also needs one extraction pass (auto-fill email,
      // 叠号 auto_alias) even when name/avatar are already synced.
      if (!force && this.identityComplete(account)
          && account.note?.trim()) {
        this.profileSyncAttempts.delete(accountId);
        if (!account.profileSyncedAt) {
          this.store.updateAccount(accountId, { profileSyncedAt: Date.now() });
        }
        this.setProfileSyncState(accountId, 'sync_succeeded');
        return { name: account.name, avatarUrl: account.avatarUrl };
      }
      void wasSynced;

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
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(0), force, resetCustom);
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
        { force: resetCustom }
      );
      const patch: Partial<Account> = {};
      if (decision.applyName && profile?.name) {
        if (profile.name !== fresh.name) {
          patch.name = profile.name;
          patch.avatarText = profile.name.slice(0, 1).toUpperCase();
        }
        patch.profileNameConfidence = decision.nameConfidence;
        if (resetCustom) patch.customName = false;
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
        if (resetCustom) patch.customAvatar = false;
      }
      // 备注 blank -> auto-fill the account email once （叠号
      // auto_alias). A user-written remark is never overwritten.
      if (profile?.email && !fresh.note?.trim()) {
        patch.note = profile.email;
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
        this.store.updateAccount(accountId, { profileSyncedAt: Date.now() });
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
        this.scheduleProfileCheck(accountId, profileRetryDelayMs(attempts), force, resetCustom);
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
    this.wakeTab(tab, false);
    if (await injectTheaterMessage(tab.view.webContents, text, autoSend)) return true;
    // Composer may mount late on a just-woken background account: retry once.
    await new Promise<void>((r) => setTimeout(r, 1500));
    if (tab.view.webContents.isDestroyed()) return false;
    this.wakeTab(tab, false);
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
          void active.view.webContents.loadURL(normalizeUrl(url)).catch(() => { /* did-fail-load shows error UI */ });
        }
      }
      return;
    }

    if (group.tabs.length >= 12) {
      // Cap: each tab is a full Chromium view; unbounded tabs OOM.
      group.activeTabId = group.tabs[group.tabs.length - 1].id;
      this.syncLayout();
      this.emitSnapshot();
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
    this.wakeVisible(true);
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

  /** setBounds dedup: syncLayout runs on every stage/overlay/split
   *  change, usually with identical geometry; skip the native call
   *  (and the relayout it triggers) when nothing moved. The cache
   *  lives on the tab instance, so view rebuilds start uncached. */
  private applyTabBounds(
    tab: TabInstance,
    bounds: { x: number; y: number; width: number; height: number }
  ): void {
    const last = tab.lastBounds;
    if (last && last.x === bounds.x && last.y === bounds.y
        && last.width === bounds.width && last.height === bounds.height) {
      return;
    }
    tab.view.setBounds(bounds);
    tab.lastBounds = { ...bounds };
  }

  /** setZoomFactor dedup, same idea: spawn/load-complete/popout and
   *  explicit zoom changes all funnel through here so the per-
   *  webContents cache never goes stale against the live factor. */
  private applyZoomFactor(wc: Electron.WebContents, factor: number): void {
    if (this.lastZoomByContents.get(wc) === factor) return;
    wc.setZoomFactor(factor);
    this.lastZoomByContents.set(wc, factor);
  }

  public syncLayout(): void {
    const visibleIds = new Set(this.getVisibleIds());
    const split = this.store.getSplit();
    const { x, y, width, height } = this.stageBounds;
    const canShow = !this.overlayVisible && width > 40 && height > 40;

    for (const [acctId, group] of this.accountTabs.entries()) {
      const rt = this.runtime.get(acctId);
      const acctVisible = canShow && visibleIds.has(acctId)
        && rt?.status !== 'error';
      for (const tab of group.tabs) {
        const isActiveTab = tab.id === group.activeTabId;
        if (!acctVisible || !isActiveTab) {
          tab.view.setVisible(false);
          if (!tab.view.webContents.isDestroyed()) {
            try {
              tab.view.webContents.setBackgroundThrottling(
                shouldThrottleBackground(this.keepAliveLevel(), false)
              );
            } catch { /* ignore */ }
          }
          continue;
        }
        if (!tab.view.webContents.isDestroyed()) {
          try { tab.view.webContents.setBackgroundThrottling(false); } catch { /* ignore */ }
        }

        if (
          split.enabled &&
          split.primaryId &&
          split.secondaryId &&
          split.primaryId !== split.secondaryId
        ) {
          const dividerGap = 8;
          const ratio = Math.min(0.8, Math.max(0.2,
            Number.isFinite(split.ratio) ? split.ratio : 0.5));
          const usable = Math.max(0, width - dividerGap);
          const leftWidth = Math.min(usable,
            Math.max(Math.min(160, usable), Math.floor(usable * ratio)));
          const rightWidth = Math.max(0, usable - leftWidth);
          if (acctId === split.primaryId) {
            this.applyTabBounds(tab, { x, y, width: leftWidth, height });
          } else {
            this.applyTabBounds(tab, { x: x + leftWidth + dividerGap, y, width: rightWidth, height });
          }
        } else {
          this.applyTabBounds(tab, { x, y, width, height });
        }
        tab.view.setVisible(true);
      }
    }
  }

  public setStageBounds(bounds: StageBounds): void {
    const finite = (v: number, fallback: number) =>
      Number.isFinite(v) ? Math.round(v) : fallback;
    this.stageBounds = {
      x: finite(bounds.x, this.stageBounds.x),
      y: finite(bounds.y, this.stageBounds.y),
      width: Math.max(0, finite(bounds.width, this.stageBounds.width)),
      height: Math.max(0, finite(bounds.height, this.stageBounds.height)),
    };
    this.syncLayout();
  }

  public setOverlayVisible(visible: boolean): void {
    this.overlayVisible = visible;
    this.syncLayout();
    if (visible) {
      // Hiding a WebContentsView does not move keyboard focus: the
      // hidden account page kept it, so dialog inputs (settings
      // backup password etc.) received no keystrokes even though
      // clicks worked. Hand focus to the shell renderer explicitly.
      if (!this.mainWindow.isDestroyed()) {
        try { this.mainWindow.webContents.focus(); } catch { /* ignore */ }
      }
    } else {
      this.wakeVisible(false);
    }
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

  public async popOutAccount(accountId: string): Promise<void> {
    const account = this.store.getAccount(accountId);
    if (!account) return;
    const partition = this.getPartition(account.id);
    this.ensureDownloadListener(account.id);
    await this.applyProxyForAccount(account).catch(() => undefined);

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
      backgroundColor: this.webBackground(),
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
        additionalArguments: this.accountViewArgs(account),
        ...(fs.existsSync(path.join(__dirname, 'profileHookPreload.js'))
          ? { preload: path.join(__dirname, 'profileHookPreload.js') }
          : {}),
      },
    });

    const wc = win.webContents;
    this.registerThemedContents(wc);
    wc.setUserAgent(this.accountUserAgent(
      account, this.sessionRawUa.get(partition) ?? wc.getUserAgent()));
    wc.setAudioMuted(account.muted);
    this.applyZoomFactor(wc, account.zoomFactor || 1);
    this.configurePopupRouting(wc, partition, win, account.id);
    this.attachProxyAuth(wc, account.id);

    wc.on('context-menu', (_e, params) => {
      if (!win.isDestroyed()) {
        showWebContextMenu(win, this, account.id, wc, params, false);
      }
    });

    this.popoutWindows.add(win);
    this.popoutAccountByWindow.set(win, account.id);
    win.on('closed', () => {
      this.popoutWindows.delete(win);
      this.popoutAccountByWindow.delete(win);
    });
    wc.on('did-navigate', () => {
      const url = wc.isDestroyed() ? '' : wc.getURL();
      if (isGoogleBlockUrl(url)) this.noteGoogleLoginBlocked(account.id);
    });
    wc.on('did-stop-loading', () => void this.checkGoogleBlock(account.id, wc));
    void win.loadURL(normalizeUrl(targetUrl)).catch(() => { /* error UI in window */ });
  }

  public async activateAccount(id: string, pane?: 'primary' | 'secondary'): Promise<void> {
    const account = this.store.getAccount(id);
    if (!account) return;
    const previousVisible = this.getVisibleIds();

    const split = this.store.getSplit();
    if (pane === 'secondary') {
      const primaryId =
        split.primaryId && split.primaryId !== id
          ? split.primaryId
          : this.store.getAll().activeAccountId;
      if (!primaryId || primaryId === id) {
        // Only one account: split with itself is meaningless.
        this.store.setActiveAccountId(id);
        this.store.updateSplit({ enabled: false, primaryId: id, secondaryId: null });
      } else {
        this.store.updateSplit({
          enabled: true,
          primaryId,
          secondaryId: id,
          focusedPane: 'secondary',
        });
      }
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
    this.clearUnread(id);
    rt.lastActiveAt = Date.now();
    // Immediate render: show the existing view + paint before any await,
    // and push the snapshot now so the shell never sits blank/stale.
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();

    await this.ensureAccountHasTab(account);
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
    this.maybeClearCacheOnSwitch(previousVisible, id);
    // Account open: confirm login, then sync identity once if needed.
    this.scheduleProfileCheck(id, 900);
    // No quota label yet: force past the 15-minute attempt throttle
    // (opening the account is the user asking), but not more than
    // once a minute across rapid account switching.
    const quotaForce = !rt.quotaLabel
      && Date.now() - (this.lastQuotaAttemptAt.get(id) ?? 0) > 60_000;
    void this.refreshQuota(id, quotaForce);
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
    this.syncLayout();
    if (primaryAcct) await this.ensureAccountHasTab(primaryAcct);
    if (secondaryAcct) await this.ensureAccountHasTab(secondaryAcct);
    this.syncLayout();
    this.wakeVisible(true);
    this.emitSnapshot();
  }

  public async setFocusedPane(pane: 'primary' | 'secondary'): Promise<void> {
    this.store.updateSplit({ focusedPane: pane });
    const focusedId = this.getFocusedAccountId();
    if (focusedId) {
      const rt = this.runtime.get(focusedId);
      if (rt) rt.lastActiveAt = Date.now();
      this.clearUnread(focusedId);
    }
    this.wakeVisible(true);
    this.emitSnapshot();
  }

  public async setSplitRatio(ratio: number): Promise<void> {
    const clamped = Number.isFinite(ratio)
      ? Math.min(0.8, Math.max(0.2, ratio)) : 0.5;
    this.store.updateSplit({ ratio: clamped });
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
    if (this.minimalCacheEnabled()) void this.clearSessionCache(id);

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
    // 强 keepalive: open accounts are never auto-hibernated.
    if (!shouldAutoHibernate(this.keepAliveLevel(), minutes)) return;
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
      // Working-set jitter of a few MB is not worth a full snapshot
      // IPC + renderer re-render every tick.
      if (rt && totalMB > 0 && Math.abs((rt.memoryMB ?? 0) - totalMB) >= 5) {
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
        this.store.updateAccount(acct.id, { cooldownUntil: null, cooldownLabel: '' }, { touch: false });
        updated = true;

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

  /**
   * Destroy every live surface bound to one account's partition:
   * embedded tab views plus popout/auth-popup windows. Awaits the
   * actual destroyed/closed events (bounded) so no old page can
   * write cookies/storage back while the partition is cleared.
   * Split/active state is NOT touched here (unlike hibernate).
   */
  private async destroyAccountViewsAndPopouts(id: string): Promise<void> {
    // A spawn already in flight would otherwise land a fresh old-
    // session view after the clear; let it finish, then destroy it.
    const spawning = this.tabSpawnInFlight.get(id);
    if (spawning) await spawning.catch(() => undefined);
    const waits: Promise<void>[] = [];
    const group = this.accountTabs.get(id);
    this.accountTabs.delete(id);
    for (const tab of group?.tabs ?? []) {
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
      } catch { /* view already detached */ }
      const wc = tab.view.webContents;
      if (wc.isDestroyed()) continue;
      waits.push(new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3_000);
        timer.unref?.();
        wc.once('destroyed', () => {
          clearTimeout(timer);
          resolve();
        });
      }));
      try {
        wc.close({ waitForBeforeUnload: false });
      } catch { /* already closing */ }
    }
    for (const [win, acctId] of [...this.popoutAccountByWindow.entries()]) {
      if (acctId !== id) continue;
      this.popoutAccountByWindow.delete(win);
      this.popoutWindows.delete(win);
      if (win.isDestroyed()) continue;
      waits.push(new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3_000);
        timer.unref?.();
        win.once('closed', () => {
          clearTimeout(timer);
          resolve();
        });
      }));
      try {
        win.destroy();
      } catch { /* already closing */ }
    }
    await Promise.all(waits);
  }

  /**
   * 修复此账号（清缓存分区）: destroy the account's old views/
   * popouts first, then clear its FULL partition (all storage
   * types incl. cookies/localStorage/IndexedDB/service workers/
   * Cache Storage, HTTP cache, code caches, auth cache). Only this
   * account is logged out. Split/active are preserved exactly; a
   * visible account reopens fresh at its home URL, a background
   * account stays sleeping.
   */
  public async clearAccountSession(id: string): Promise<void> {
    const account = this.store.getAccount(id);
    if (!account) return;
    const splitBefore = { ...this.store.getSplit() };
    const activeBefore = this.store.getAll().activeAccountId;
    const wasVisible = this.getVisibleIds().includes(id);
    // Stop pending quota/profile/session work for the old login so
    // nothing re-probes or re-syncs it mid-clear.
    this.quotaPendingForce.delete(id);
    const quotaTimer = this.quotaRetryTimers.get(id);
    if (quotaTimer) {
      clearTimeout(quotaTimer);
      this.quotaRetryTimers.delete(id);
    }
    this.clearProfileSyncTimers(id);
    const sessionTimer = this.sessionCheckTimers.get(id);
    if (sessionTimer) {
      clearTimeout(sessionTimer);
      this.sessionCheckTimers.delete(id);
    }
    this.applyingSessions.delete(id);

    await this.destroyAccountViewsAndPopouts(id);

    const ses = session.fromPartition(this.getPartition(id));
    // Sequential + individually guarded: every store is attempted
    // even if one clear rejects.
    await ses.clearStorageData().catch(() => undefined);
    await ses.clearCache().catch(() => undefined);
    await ses.clearCodeCaches({}).catch(() => undefined);
    await ses.clearAuthCache().catch(() => undefined);
    await ses.cookies.flushStore().catch(() => undefined);
    this.lastCacheClearAt.set(id, Date.now());
    this.lastQuota409RepairAt.delete(id);

    this.store.setSessionMeta(id, null);
    if (account.sessionLastSyncedAt) {
      this.store.updateAccount(id, { sessionLastSyncedAt: undefined });
    }
    const rt = this.runtime.get(id);
    if (rt) {
      rt.status = 'sleeping';
      rt.currentUrl = account.url;
      rt.pageTitle = account.name;
      rt.canGoBack = false;
      rt.canGoForward = false;
      rt.tabs = [];
      rt.activeTabId = null;
      rt.memoryMB = undefined;
      rt.errorMessage = undefined;
      rt.authExpired = false;
      rt.needsLogin = true;
      rt.profileSyncState = 'not_logged_in';
      rt.profileSyncing = false;
      // The old login's quota reading is gone with its session:
      // subtitle must say 额度未知·未登录， not a stale percent.
      rt.quotaLabel = undefined;
      rt.quotaCheckedAt = undefined;
      rt.quotaDiag = {
        at: Date.now(),
        reason: 'not_logged_in',
        payloadCount: 0,
        lineCount: 0,
        endpointsTried: [],
      };
    }
    this.lastQuotaAt.delete(id);
    this.lastQuotaAttemptAt.delete(id);
    this.store.updateAccount(id, {
      quotaLabel: undefined,
      quotaCheckedAt: undefined,
      quotaUnknownReason: 'not_logged_in',
    }, { touch: false });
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
      });
    }
    // Non-custom name confidence belongs to the cleared login too:
    // leaving it (when there was no avatar to clear) made
    // isIdentityComplete keep short-circuiting the name fetch after
    // the next login.
    if (!account.customName && account.profileNameConfidence != null) {
      this.store.updateAccount(
        id, { profileNameConfidence: undefined }, { touch: false }
      );
    }
    this.store.updateAccount(id, { profileSyncedAt: undefined }, { touch: false });
    // Drop the cleared login's saved tab URLs so a later restore
    // cannot resurrect its routes; keep the open-account list only
    // for a visible account (it reopens below).
    const savedSession = this.store.getSession();
    if (savedSession.tabs[id] || !wasVisible) {
      const tabs = { ...savedSession.tabs };
      delete tabs[id];
      this.store.setSession({
        ...savedSession,
        tabs,
        openAccountIds: wasVisible
          ? savedSession.openAccountIds
          : savedSession.openAccountIds.filter((x) => x !== id),
      });
    }
    // Preserve split/active exactly (destroying views must not
    // collapse a split or switch the active account).
    if (JSON.stringify(this.store.getSplit()) !== JSON.stringify(splitBefore)) {
      this.store.updateSplit(splitBefore);
    }
    if (this.store.getAll().activeAccountId !== activeBefore) {
      this.store.setActiveAccountId(activeBefore);
    }
    this.syncLayout();
    this.emitSnapshot();
    if (wasVisible) {
      const fresh = this.store.getAccount(id) ?? account;
      await this.ensureAccountHasTab(
        fresh, normalizeUrl(fresh.url)
      ).catch(() => undefined);
      this.syncLayout();
      this.wakeVisible(true);
      this.emitSnapshot();
    }
  }

  // ------------------------------------------------ login-state sync
  // NAS sync: opt-in per account (Account.syncLoginState) + master
  // gate (settings.syncLoginStateEnabled). Explicit encrypted
  // export/import bypasses both (all accounts, force restore).
  // Sessions ride the encrypted sync envelope; cookie values are
  // never written to plain config/logs.

  private sessionSyncEnabled(account: Account): boolean {
    return Boolean(account.syncLoginState)
      && this.store.getSettings().syncLoginStateEnabled !== false;
  }

  private allowedCookieDomains(account: Account): string[] {
    const platform = accountPlatform(account);
    const def = PLATFORM_REGISTRY.find((p) => p.id === platform);
    return platformCookieDomains(platform, def?.cookieDomain ?? '', account.url);
  }

  /** Platform-domain cookies of one account partition (full attrs). */
  private async readAccountCookies(account: Account): Promise<SyncCookie[]> {
    const ses = session.fromPartition(this.getPartition(account.id));
    const allowed = this.allowedCookieDomains(account);
    const nowSec = Math.floor(Date.now() / 1000);
    const all = await ses.cookies.get({}).catch(() => []);
    return all
      .filter((c) => c.name && c.domain && cookieDomainAllowed(c.domain, allowed))
      .filter((c) => !c.expirationDate || c.expirationDate > nowSec)
      .slice(0, SYNC_SESSION_LIMITS.cookiesPerSession)
      .map((c) => ({
        name: c.name,
        value: c.value,
        domain: (c.domain ?? '').toLowerCase(),
        path: c.path || '/',
        ...(c.expirationDate ? { expires: Math.floor(c.expirationDate) } : {}),
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        ...(c.sameSite ? { sameSite: c.sameSite } : {}),
      }));
  }

  private sessionHash(cookies: SyncCookie[]): string {
    return crypto.createHash('sha256')
      .update(canonicalSessionCookies(cookies)).digest('hex');
  }

  /** Cookie change -> bump session updatedAt + dirty flag if content
   *  really changed (drives auto-sync upload of the fresh login). */
  private async refreshSessionMeta(accountId: string): Promise<void> {
    const account = this.store.getAccount(accountId);
    if (!account || !this.sessionSyncEnabled(account)) return;
    const cookies = await this.readAccountCookies(account);
    if (cookies.length === 0) return;
    const hash = this.sessionHash(cookies);
    const meta = this.store.getSessionMeta(accountId);
    if (meta?.hash === hash) return;
    this.store.setSessionMeta(accountId, { updatedAt: Date.now(), hash });
    this.store.touchData();
  }

  /** localStorage dump from the live tab when it sits on a platform
   *  origin (best effort; sleeping accounts sync cookies only). */
  private async readAccountLocalStorage(
    account: Account
  ): Promise<SyncLocalStorage[]> {
    const tab = this.getActiveTab(account.id);
    if (!tab || tab.view.webContents.isDestroyed()) return [];
    let origin: string;
    try {
      const u = new URL(tab.view.webContents.getURL());
      if (!cookieDomainAllowed(u.hostname, this.allowedCookieDomains(account))) {
        return [];
      }
      origin = u.origin;
    } catch { return []; }
    try {
      const items = await tab.view.webContents.executeJavaScript(
        `(() => { const out = {}; let total = 0;
           try { for (let i = 0; i < localStorage.length; i++) {
             const k = localStorage.key(i); if (!k) continue;
             const v = localStorage.getItem(k) || '';
             if (v.length > 65536) continue;
             total += k.length + v.length;
             if (total > 262144) break;
             out[k] = v;
           } } catch {}
           return out; })()`,
        true
      ) as Record<string, string>;
      return items && Object.keys(items).length > 0
        ? [{ origin, items }] : [];
    } catch { return []; }
  }

  /**
   * Collect sessions. NAS sync (force=false): master gate +
   * per-account opt-in. Explicit encrypted export (force=true, via
   * collectExportSessions): EVERY account, gates bypassed — the
   * user asked for a full login-state backup. Cookie domain
   * filtering (readAccountCookies) always applies. updatedAt only
   * advances when cookie content changed, so re-uploading never
   * makes a stale session look fresh on other devices.
   */
  public async collectSyncedSessions(): Promise<SyncSession[]> {
    return this.collectSessions(false);
  }

  /** All accounts' sessions for explicit encrypted export. */
  public async collectExportSessions(): Promise<SyncSession[]> {
    return this.collectSessions(true);
  }

  private async collectSessions(force: boolean): Promise<SyncSession[]> {
    const masterEnabled =
      this.store.getSettings().syncLoginStateEnabled !== false;
    const sessions: SyncSession[] = [];
    for (const account of this.store.getAccounts()) {
      if (!shouldCollectSyncSession({
        force,
        masterEnabled,
        optedIn: Boolean(account.syncLoginState),
      })) continue;
      const cookies = await this.readAccountCookies(account);
      if (cookies.length === 0) continue;
      const hash = this.sessionHash(cookies);
      const meta = this.store.getSessionMeta(account.id);
      const updatedAt = meta?.hash === hash && meta.updatedAt > 0
        ? meta.updatedAt : Date.now();
      if (meta?.hash !== hash) {
        this.store.setSessionMeta(account.id, { updatedAt, hash });
      }
      const localStorage = await this.readAccountLocalStorage(account);
      sessions.push({
        accountId: account.id,
        platform: accountPlatform(account),
        updatedAt,
        cookies,
        ...(localStorage.length > 0 ? { localStorage } : {}),
      });
    }
    return sessions;
  }

  /** After a successful upload, stamp per-account last-synced time. */
  public markSessionsSynced(accountIds: string[]): void {
    const now = Date.now();
    for (const id of accountIds) {
      if (this.store.getAccount(id)) {
        this.store.updateAccount(id, { sessionLastSyncedAt: now });
      }
    }
  }

  /**
   * Apply remote sessions. NAS sync (force=false): opt-in + master
   * gate + newer-wins, so a fresher local login is never
   * overwritten by an older remote session. Explicit import
   * (force=true, via applyImportedSessions): gates and newer-wins
   * are bypassed so the backup restores login cross-device.
   * Platform-domain + expiry filtering always applies. Applied
   * accounts reload if live.
   */
  public async applySyncedSessions(
    sessions: SyncSession[]
  ): Promise<{ applied: string[]; skipped: number; cookies: number }> {
    return this.applySessions(sessions, false);
  }

  /** Force-apply imported sessions (explicit backup import). */
  public async applyImportedSessions(
    sessions: SyncSession[]
  ): Promise<{ applied: string[]; skipped: number; cookies: number }> {
    return this.applySessions(sessions, true);
  }

  private async applySessions(
    sessions: SyncSession[],
    force: boolean
  ): Promise<{ applied: string[]; skipped: number; cookies: number }> {
    const applied: string[] = [];
    const appliedIds: string[] = [];
    let skipped = 0;
    let cookieCount = 0;
    const masterEnabled =
      this.store.getSettings().syncLoginStateEnabled !== false;
    for (const syncSession of sessions) {
      const account = this.store.getAccount(syncSession.accountId);
      if (!account) { skipped += 1; continue; }
      const meta = this.store.getSessionMeta(account.id);
      if (!shouldApplySyncSession({
        force,
        masterEnabled,
        optedIn: Boolean(account.syncLoginState),
        localUpdatedAt: meta?.updatedAt ?? 0,
        remoteUpdatedAt: syncSession.updatedAt,
      })) {
        skipped += 1;
        continue;
      }
      const allowed = this.allowedCookieDomains(account);
      const ses = session.fromPartition(this.getPartition(account.id));
      const nowSec = Math.floor(Date.now() / 1000);
      // Identical-cookie guard (叠号 v0.9.15 cloud_sync): when the
      // incoming session is byte-identical to what this device
      // already has, skip the write and the page reload entirely.
      if (!force && meta?.hash) {
        const incoming = syncSession.cookies
          .filter((c) => cookieDomainAllowed(c.domain, allowed))
          .filter((c) => !c.expires || c.expires > nowSec)
          .map((c) => ({
            ...c,
            domain: c.domain.toLowerCase(),
            path: c.path || '/',
          }));
        if (incoming.length > 0
            && this.sessionHash(incoming) === meta.hash) {
          skipped += 1;
          continue;
        }
      }
      let count = 0;
      this.applyingSessions.add(account.id);
      try {
        for (const cookie of syncSession.cookies) {
          if (!cookieDomainAllowed(cookie.domain, allowed)) continue;
          if (cookie.expires && cookie.expires <= nowSec) continue;
          try {
            const host = cookie.domain.replace(/^\./, '');
            // __Host- must stay host-only/Secure/Path=/ or
            // Chromium rejects the write (see cookieWriteShape).
            const shape = cookieWriteShape(cookie);
            await ses.cookies.set({
              url: `https://${host}${shape.path}`,
              name: cookie.name,
              value: cookie.value,
              ...(shape.domain ? { domain: shape.domain } : {}),
              path: shape.path,
              secure: shape.secure,
              httpOnly: cookie.httpOnly,
              ...(cookie.sameSite ? { sameSite: cookie.sameSite } : {}),
              expirationDate: cookie.expires
                ?? nowSec + 180 * 24 * 3600,
            });
            count += 1;
          } catch { /* skip malformed cookie */ }
        }
        if (count > 0) {
          const written = await this.readAccountCookies(account);
          this.store.setSessionMeta(account.id, {
            updatedAt: syncSession.updatedAt,
            hash: this.sessionHash(written),
          });
          this.store.updateAccount(account.id, {
            sessionLastSyncedAt: Date.now(),
          }, { touch: false });
          await this.applySyncedLocalStorage(account, syncSession);
          const tab = this.getActiveTab(account.id);
          const rtBefore = this.runtime.get(account.id);
          // Authenticated live view guard (叠号 v0.9.15): a sync
          // must not reload a page that is already logged in —
          // that interrupts whatever the user is doing and can
          // look like a logout. Only (re)load when the live page
          // was not authenticated.
          const wasAuthenticated = Boolean(
            tab?.hadAuthenticatedPage
            && rtBefore && !rtBefore.needsLogin && !rtBefore.authExpired
          );
          if (tab && !tab.view.webContents.isDestroyed()
              && !wasAuthenticated) {
            tab.hadAuthenticatedPage = false;
            void tab.view.webContents.loadURL(normalizeUrl(account.url)).catch(() => { /* did-fail-load shows error UI */ });
          }
          const rt = this.runtime.get(account.id);
          if (rt) { rt.needsLogin = false; rt.authExpired = false; }
          applied.push(account.note?.trim() || account.name);
          appliedIds.push(account.id);
          cookieCount += count;
        } else {
          skipped += 1;
        }
      } finally {
        // Grace period so our own writes don't echo as a local change.
        setTimeout(() => this.applyingSessions.delete(account.id), 2_000);
      }
    }
    if (applied.length > 0) {
      this.emitSnapshot();
      // Fresh synced cookies = fresh quota: re-check each applied
      // account instead of waiting for the 15-minute sweep.
      for (const id of appliedIds) {
        this.triggerQuotaRefresh(id);
        this.scheduleProfileCheck(id, 1500);
      }
    }
    return { applied, skipped, cookies: cookieCount };
  }

  /** localStorage import only into a live tab on the same origin. */
  private async applySyncedLocalStorage(
    account: Account,
    syncSession: SyncSession
  ): Promise<void> {
    if (!syncSession.localStorage?.length) return;
    const tab = this.getActiveTab(account.id);
    if (!tab || tab.view.webContents.isDestroyed()) return;
    let currentOrigin = '';
    try {
      currentOrigin = new URL(tab.view.webContents.getURL()).origin;
    } catch { return; }
    const entry = syncSession.localStorage.find((l) => l.origin === currentOrigin);
    if (!entry) return;
    try {
      await tab.view.webContents.executeJavaScript(
        `(() => { const items = ${JSON.stringify(entry.items)};
           try { for (const [k, v] of Object.entries(items)) {
             try { localStorage.setItem(k, v); } catch {}
           } } catch {} })()`,
        true
      );
    } catch { /* page not ready; cookies already applied */ }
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
    try {
      new URL(account.url);
    } catch {
      return { ok: false, error: '账号网址无效，无法确定 Cookie 域名' };
    }
    const allowed = platformCookieDomains(platform, def?.cookieDomain ?? '', account.url);
    let fallbackHost = '';
    try { fallbackHost = new URL(account.url).hostname; } catch { /* checked above */ }
    const { cookies, skipped } = parseCookies(cookieText, allowed, fallbackHost);
    if (cookies.length === 0) {
      return {
        ok: false,
        skipped,
        error: skipped > 0
          ? `解析到的 ${skipped} 条 Cookie 域名不属于该平台，已全部跳过`
          : '未解析到 Cookie，请粘贴 Cookie 请求头、cookies.txt 或 JSON 数组',
      };
    }
    const count = await this.applyImportedCookies(accountId, cookies);
    if (count === 0) return { ok: false, skipped, error: 'Cookie 写入失败，请检查格式' };
    return { ok: true, count, skipped };
  }

  /**
   * Write already-parsed, domain-filtered cookies into ONLY this
   * account's isolated partition (叠号 .maam import). Values are never
   * persisted to config, logged, or exported. Reloads a live tab so
   * the imported login state takes effect immediately.
   */
  public async applyImportedCookies(
    accountId: string,
    cookies: ParsedCookie[]
  ): Promise<number> {
    const account = this.store.getAccount(accountId);
    if (!account || cookies.length === 0) return 0;
    const ses = session.fromPartition(this.getPartition(accountId));
    let count = 0;
    for (const cookie of cookies) {
      try {
        const host = cookie.domain.replace(/^\./, '');
        // Full-fidelity write （叠号 browser capture): keep the
        // exported domain/hostOnly/path/secure/httpOnly/sameSite/
        // expiry exactly; only header pastes (no attrs) get the
        // https + long-expiry defaults.
        const isDomainCookie = cookie.hostOnly === false
          || cookie.domain.startsWith('.');
        const shape = cookieWriteShape({
          name: cookie.name,
          domain: isDomainCookie
            ? (cookie.domain.startsWith('.')
              ? cookie.domain : `.${host}`)
            : host,
          path: cookie.path,
          secure: cookie.secure || cookie.sameSite === 'no_restriction',
        });
        await ses.cookies.set({
          url: `${shape.secure || account.url.startsWith('https:')
            ? 'https' : 'http'}://${host}${shape.path}`,
          name: cookie.name,
          value: cookie.value,
          ...(shape.domain ? { domain: shape.domain } : {}),
          path: shape.path,
          secure: shape.secure,
          httpOnly: cookie.httpOnly,
          ...(cookie.sameSite ? { sameSite: cookie.sameSite } : {}),
          ...(cookie.session ? {} : {
            expirationDate: cookie.expirationDate
              ?? Math.floor(Date.now() / 1000) + 180 * 24 * 3600,
          }),
        });
        count += 1;
      } catch { /* skip malformed cookie */ }
    }
    if (count > 0) {
      const tab = this.getActiveTab(accountId);
      if (tab && !tab.view.webContents.isDestroyed()) {
        void tab.view.webContents.loadURL(normalizeUrl(account.url)).catch(() => { /* did-fail-load shows error UI */ });
      }
      // Imported cookies (manual import or 叠号 .maam) change the
      // login state: refresh quota now, not at the next sweep.
      // Also clear a stale not-logged-in verdict so the subtitle
      // does not keep saying 未登录 over a working session.
      const rt = this.runtime.get(accountId);
      if (rt) { rt.needsLogin = false; rt.authExpired = false; }
      this.triggerQuotaRefresh(accountId);
      // Imported login = first login for identity purposes: fetch
      // name/avatar once (Muse, custom protected). Explicitly
      // scheduled — the reload above may be same-URL/sleeping-tab
      // and produce no navigation trigger.
      this.scheduleProfileCheck(accountId, 1500);
    }
    return count;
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

  /** Quota alert: notify once per transition into low/exhausted
   *  (label changed), respecting mute + lock like reply notices. */
  private maybeQuotaAlert(account: Account, label: string): void {
    const level = quotaAlertLevel(label);
    if (!level) return;
    if (quotaAlertLevel(account.quotaLabel) === level) return;
    if (this.getWindowFlags().isLocked) return;
    if (this.store.getSettings().muteNotifications || account.muted) return;
    if (!Notification.isSupported()) return;
    const name = account.note?.trim() || account.name;
    const n = new Notification({
      title: level === 'exhausted' ? `${name} 额度已用尽` : `${name} 额度偏低`,
      body: label,
      silent: false,
    });
    n.on('click', () => {
      if (this.mainWindow.isDestroyed()) return;
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      void this.activateAccount(account.id);
    });
    n.show();
  }

  /** Login repair: wake the account and land on its platform login
   *  page (email/phone path; Hark/Google-blocked callers route to
   *  Cookie import in the renderer instead). */
  public async repairLogin(accountId: string): Promise<{ ok: boolean; error?: string }> {
    const account = this.store.getAccount(accountId);
    if (!account) return { ok: false, error: '账号不存在' };
    await this.activateAccount(accountId);
    const loginUrl = platformLoginUrl(accountPlatform(account), account.url);
    this.navigate(loginUrl, accountId);
    return { ok: true };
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

  /** Async recursive size: the old sync walk of the whole userData
   *  tree (every account partition's cache, thousands of files) ran
   *  on the main thread at startup and froze the window for seconds. */
  private async dirSizeBytes(dir: string): Promise<number> {
    let total = 0;
    const stack = [dir];
    while (stack.length > 0) {
      const batch = stack.splice(0, 16);
      const listings = await Promise.all(batch.map(async (d) => {
        try {
          return await fs.promises.readdir(d, { withFileTypes: true });
        } catch { return [] as fs.Dirent[]; }
      }));
      const files: string[] = [];
      listings.forEach((entries, i) => {
        for (const entry of entries) {
          const full = path.join(batch[i], entry.name);
          if (entry.isDirectory()) stack.push(full);
          else if (entry.isFile()) files.push(full);
        }
      });
      for (let i = 0; i < files.length; i += 64) {
        const sizes = await Promise.all(files.slice(i, i + 64).map(async (f) => {
          try { return (await fs.promises.stat(f)).size; } catch { return 0; }
        }));
        total += sizes.reduce((a, b) => a + b, 0);
      }
    }
    return total;
  }

  private async cacheBytesOnly(): Promise<number> {
    let cacheBytes = 0;
    try {
      cacheBytes += await session.defaultSession.getCacheSize();
    } catch { /* ignore */ }
    for (const acct of this.store.getAccounts()) {
      try {
        cacheBytes += await session.fromPartition(this.getPartition(acct.id)).getCacheSize();
      } catch { /* ignore */ }
    }
    return cacheBytes;
  }

  public async getStorageUsage(): Promise<StorageUsage> {
    const [totalBytes, cacheBytes] = await Promise.all([
      this.dirSizeBytes(app.getPath('userData')),
      this.cacheBytesOnly(),
    ]);
    return { totalBytes, cacheBytes };
  }

  /** Startup hygiene: per-account partitions duplicate each AI site's
   * JS/HTTP cache; auto-clear HTTP caches (login kept) past 500MB. */
  public async autoCleanCacheIfHuge(): Promise<void> {
    try {
      const cacheBytes = await this.cacheBytesOnly();
      const cap = this.minimalCacheEnabled() ? 100 * 1024 * 1024 : 500 * 1024 * 1024;
      if (cacheBytes > cap) await this.clearAllCaches();
    } catch { /* best effort */ }
  }

  /** Clear HTTP caches only; cookies / login state are kept. */
  public async clearAllCaches(): Promise<{ ok: boolean; freedBytes?: number; error?: string }> {
    try {
      const before = await this.cacheBytesOnly();
      await session.defaultSession.clearCache();
      for (const acct of this.store.getAccounts()) {
        await this.clearSessionCache(acct.id);
      }
      const after = await this.cacheBytesOnly();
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
      if (prev.proxyUrl !== updated.proxyUrl
          || (prev.proxyRelayUrl ?? '') !== (updated.proxyRelayUrl ?? '')
          || Boolean(prev.proxySkipSystemProxy)
            !== Boolean(updated.proxySkipSystemProxy)) {
        await this.applyProxyForAccount(updated).catch(() => undefined);
        // New exit IP: quota verdicts from the old proxy are stale.
        this.triggerQuotaRefresh(id);
      }
      for (const tab of group.tabs) {
        if (tab.view.webContents.isDestroyed()) continue;
        if (prev.muted !== updated.muted) {
          tab.view.webContents.setAudioMuted(updated.muted);
        }
        if (prev.zoomFactor !== updated.zoomFactor) {
          this.applyZoomFactor(tab.view.webContents, updated.zoomFactor || 1);
        }
      }
      if (prev.url !== updated.url) {
        const active = this.getActiveTab(id);
        if (active && !active.view.webContents.isDestroyed()) {
          void active.view.webContents.loadURL(updated.url).catch(() => { /* did-fail-load shows error UI */ });
        }
      }
    }
    this.emitSnapshot();
    // Platform/URL change invalidates the old quota reading's source.
    if (prev.url !== updated.url || prev.platform !== updated.platform) {
      this.triggerQuotaRefresh(id);
    }
    // Fingerprint UA/language live on the partition session: re-apply
    // immediately; the respawn below (shared with timezone, which
    // rides additionalArguments fixed at view creation) makes live
    // pages pick up the new UA/language/timezone.
    const fingerprintChanged = accountFingerprintChanged(prev, updated);
    if (fingerprintChanged) this.applySessionFingerprint(id);
    if (((prev.timezone ?? '') !== (updated.timezone ?? '')
        || fingerprintChanged)
        && this.accountTabs.has(id)) {
      const wasVisible = this.isAccountVisible(id);
      this.hibernateAccount(id);
      if (wasVisible) void this.activateAccount(id);
    }
  }

  public async deleteAccount(id: string): Promise<void> {
    // Popouts use the account partition: close them before clearing it.
    for (const [win, acctId] of [...this.popoutAccountByWindow.entries()]) {
      if (acctId === id && !win.isDestroyed()) win.close();
    }
    this.hibernateAccount(id);
    this.runtime.delete(id);
    this.lastQuotaAt.delete(id);
    this.lastQuotaAttemptAt.delete(id);
    this.quotaPendingForce.delete(id);
    const quotaTimer = this.quotaRetryTimers.get(id);
    if (quotaTimer) {
      clearTimeout(quotaTimer);
      this.quotaRetryTimers.delete(id);
    }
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
      void activeTab.view.webContents.loadURL(normalized).catch(() => { /* did-fail-load shows error UI */ });
    } else {
      // Sleeping account: wake it, then load the typed URL in the tab.
      // Never overwrite the account's saved home URL with a search.
      void this.activateAccount(targetId).then(() => {
        const tab = this.getActiveTab(targetId);
        if (tab && !tab.view.webContents.isDestroyed()) {
          void tab.view.webContents.loadURL(normalized).catch(() => {});
        }
      });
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

    this.store.updateAccount(targetId, { zoomFactor: next }, { touch: false });
    const group = this.accountTabs.get(targetId);
    if (group) {
      for (const tab of group.tabs) {
        if (!tab.view.webContents.isDestroyed()) {
          this.applyZoomFactor(tab.view.webContents, next);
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
    this.store.updateAccount(targetId, { muted: nextMuted }, { touch: false });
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
    if (prevSettings.theme !== nextSettings.theme) {
      // Live-apply to open views; nativeTheme 'updated' also fires and
      // re-applies (idempotent), this covers themeSource already matching.
      this.applyNativeThemeSource();
      this.applyThemeToAllViews();
    }
    if (prevSettings.globalProxyUrl !== nextSettings.globalProxyUrl) {
      for (const acct of this.store.getAccounts()) {
        if (!acct.proxyUrl.trim()) {
          if (this.accountTabs.has(acct.id)) {
            await this.applyProxyForAccount(acct).catch(() => undefined);
          }
          // Re-check quota through the new global proxy (sweep is
          // bounded-parallel; clearing freshness makes it due).
          this.lastQuotaAt.delete(acct.id);
          this.lastQuotaAttemptAt.delete(acct.id);
        }
      }
      void this.refreshAllNativeQuota();
    }
    if ((prevSettings.autoApprove === true)
        !== (nextSettings.autoApprove === true)) {
      // Live-apply to open account pages (new views get the flag via
      // additionalArguments at creation). Turning it on scans once,
      // so a prompt already waiting is resolved immediately.
      const script = autoApproveSetScript(
        nextSettings.autoApprove === true);
      for (const group of this.accountTabs.values()) {
        for (const tab of group.tabs) {
          const wc = tab.view.webContents;
          if (!wc.isDestroyed()) {
            void wc.executeJavaScript(script).catch(() => undefined);
          }
        }
      }
      for (const win of this.popoutWindows) {
        if (!win.isDestroyed()) {
          void win.webContents.executeJavaScript(script)
            .catch(() => undefined);
        }
      }
    }
    this.enforceKeepalivePolicy();
    this.applyKeepAlivePolicy();
    this.emitSnapshot();
  }

  public getSnapshot(): AppSnapshot {
    const all = this.store.getAll();
    const runtimeObj: Record<string, AccountRuntimeState> = {};
    for (const acct of all.accounts) {
      runtimeObj[acct.id] = this.getOrInitRuntime(acct);
    }
    const resolvedTheme = this.resolvedTheme();

    const flags = this.getWindowFlags();

    const { webdavPasswordEnc, syncPasswordEnc, nasTokenEnc, pinHash, ...restSettings } = all.settings;
    return {
      // Every constructed snapshot (initial fetch + each emitSnapshot
      // push) carries the next sequence number, so the renderer can
      // drop anything older than what it already applied.
      stateSeq: ++this.snapshotSeq,
      accounts: all.accounts,
      runtime: runtimeObj,
      settings: {
        ...restSettings,
        webdavPassword: '',
        webdavPasswordEnc: '',
        syncPasswordEnc: '',
        nasTokenEnc: '',
        hasWebdavPassword: Boolean(webdavPasswordEnc || all.settings.webdavPassword),
        hasSyncPassword: Boolean(syncPasswordEnc),
        hasNasToken: Boolean(nasTokenEnc),
        // Renderer only needs to know a PIN exists, never its hash
        // (a 4-digit PIN hash is trivially brute-forced offline).
        pinHash: pinHash ? 'set' : '',
      },
      extensions: all.extensions ?? [],
      notes: all.notes ?? [],
      prompts: all.prompts ?? [],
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
    this.schedulePersistSession();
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
    const cap = clampKeepAliveCap(settings.maxActiveAccounts);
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
      : clampKeepAliveCap(settings.maxActiveAccounts);
    // Cap live TABS too, not just accounts: 6 accounts x 6 saved tabs
    // restored 36 heavy AI-SPA renderers at launch. Visible/pinned
    // accounts are exempt; LRU hidden accounts hibernate first.
    const MAX_LIVE_TABS = Math.min(48, Math.max(6, MAX_LIVE_ACCOUNTS * 2));
    const liveTabs = () => [...this.accountTabs.values()]
      .reduce((n, g) => n + g.tabs.length, 0);
    if (this.accountTabs.size < MAX_LIVE_ACCOUNTS
        && liveTabs() < MAX_LIVE_TABS) return;
    const visible = new Set(this.getVisibleIds());
    const candidates = this.store
      .getAccounts()
      .filter((a) => a.id !== exceptId && !visible.has(a.id) && !a.pinned && this.accountTabs.has(a.id))
      .sort((a, b) => (this.runtime.get(a.id)?.lastActiveAt ?? 0) - (this.runtime.get(b.id)?.lastActiveAt ?? 0));
    for (const acct of candidates) {
      if (this.accountTabs.size < MAX_LIVE_ACCOUNTS
          && liveTabs() < MAX_LIVE_TABS) break;
      this.hibernateAccount(acct.id);
    }
  }

  public dispose(): void {
    this.flushSession();
    if (this.sessionTimer) clearTimeout(this.sessionTimer);
    this.sessionTimer = null;
    if (this.hibernateTimer) clearInterval(this.hibernateTimer);
    if (this.metricsTimer) clearInterval(this.metricsTimer);
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    if (this.profilePollTimer) clearInterval(this.profilePollTimer);
    if (this.quotaAllTimer) clearInterval(this.quotaAllTimer);
    for (const t of this.quotaRetryTimers.values()) clearTimeout(t);
    this.quotaRetryTimers.clear();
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
