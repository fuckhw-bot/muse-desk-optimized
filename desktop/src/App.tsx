import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Modals are lazy + mount-on-open: statically importing every modal
// put ~500KB in the first-paint bundle and ran their hooks while
// closed. Each chunk loads on first open instead.
const AccountModal = React.lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal })));
const CommandPalette = React.lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
import { DownloadBar } from './components/DownloadBar';
import { GoogleBlockBanner } from './components/GoogleBlockBanner';
import { FindBar } from './components/FindBar';
import { LockScreen } from './components/LockScreen';
const SettingsModal = React.lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
import { Sidebar } from './components/Sidebar';
import { SplitBar } from './components/SplitBar';
import { StagePlaceholder } from './components/StagePlaceholder';
import { TabStrip } from './components/TabStrip';
const TasksModal = React.lazy(() =>
  import('./components/TasksModal').then((m) => ({ default: m.TasksModal })));
const ExtensionsModal = React.lazy(() =>
  import('./components/ExtensionsModal').then((m) => ({ default: m.ExtensionsModal })));
const TheaterBar = React.lazy(() =>
  import('./components/TheaterBar').then((m) => ({ default: m.TheaterBar })));
const BroadcastModal = React.lazy(() =>
  import('./components/BroadcastModal').then((m) => ({ default: m.BroadcastModal })));
const NotesModal = React.lazy(() =>
  import('./components/NotesModal').then((m) => ({ default: m.NotesModal })));
import type { ToolboxTab } from './components/ToolboxModal';
const ToolboxModal = React.lazy(() =>
  import('./components/ToolboxModal').then((m) => ({ default: m.ToolboxModal })));
const OnboardingModal = React.lazy(() =>
  import('./components/ToolboxModal').then((m) => ({ default: m.OnboardingModal })));
import {
  backupDue, conversationToMarkdown, safeFileName,
} from './lib/features';
import { loadPrompts, loadShellPrefs, saveShellPrefs, PREFS_EVENT } from './lib/prefs';
import { sameProxyHibernateCandidates } from './lib/keepAlive';
import { nextAcceptedSeq, shouldAcceptSnapshot } from './lib/snapshotGuard';
import { TitleBar } from './components/TitleBar';
import { Loader2 } from 'lucide-react';
import { ACCENT_PALETTES } from './constants';
import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AppSettings,
  AppSnapshot,
  DownloadItem,
  ThemeMode,
  UpdateState,
} from './types';

const ModalLoading: React.FC = () => (
  <div role="status" aria-label="正在打开"
    className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px]">
    <span className="wf-glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] text-[var(--wf-secondary)]">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      正在打开…
    </span>
  </div>
);

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findMatchInfo, setFindMatchInfo] = useState({ activeMatchOrdinal: 0, matches: 0 });

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accountModalFocusCookie, setAccountModalFocusCookie] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string>('general');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tasksModalOpen, setTasksModalOpen] = useState(false);
  const [extensionsModalOpen, setExtensionsModalOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [toolboxTab, setToolboxTab] = useState<ToolboxTab>('prompts');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [dismissedGoogleBlockKey, setDismissedGoogleBlockKey] = useState<string | null>(null);
  const [backdropImage, setBackdropImage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '',
    canAutoInstall: false,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  // Newest accepted snapshot seq; guards against out-of-order delivery
  // between the getInitialSnapshot reply and onSnapshot pushes.
  const acceptedSeqRef = useRef<number | undefined>(undefined);
  const snapshotRef = useRef<AppSnapshot | null>(null);
  snapshotRef.current = snapshot;

  const anyOverlayOpen =
    accountModalOpen ||
    settingsModalOpen ||
    commandPaletteOpen ||
    tasksModalOpen ||
    extensionsModalOpen ||
    theaterOpen ||
    notesOpen ||
    broadcastOpen ||
    toolboxOpen ||
    onboardingOpen;

  // Apply resolved theme and Mica attributes to root element
  useEffect(() => {
    if (!snapshot) return;
    document.documentElement.setAttribute('data-theme', snapshot.resolvedTheme);
    document.documentElement.setAttribute('data-mica', snapshot.micaActive ? 'true' : 'false');
  }, [snapshot?.resolvedTheme, snapshot?.micaActive]);

  // UI font scale (3档) on renderer root
  useEffect(() => {
    const scale = snapshot?.settings.uiFontScale ?? 1;
    document.documentElement.style.fontSize = `${16 * scale}px`;
  }, [snapshot?.settings.uiFontScale]);

  // Toggle native WebContentsView visibility when any modal overlay or lock screen is open
  useEffect(() => {
    const hasOverlay = anyOverlayOpen || Boolean(snapshot?.isLocked);
    window.museDesk.setOverlayVisible(hasOverlay);
    if (!hasOverlay) {
      setBackdropImage(null);
    }
  }, [anyOverlayOpen, snapshot?.isLocked]);

  const openModalWithBackdrop = useCallback(async (opener: () => void) => {
    try {
      const img = await window.museDesk.captureStageSnapshot();
      if (img) setBackdropImage(img);
    } catch {
      // Proceed cleanly without backdrop if capture fails
    }
    opener();
  }, []);

  const anyOverlayRef = useRef(false);
  anyOverlayRef.current = anyOverlayOpen;
  const handleAccelerator = useCallback((cmd: AcceleratorCommand) => {
    const snap = snapshotRef.current;
    if (!snap) return;
    // Locked: no shortcut may act behind the lock screen (palette
    // included — it can switch accounts and export conversations).
    if (snap.isLocked) return;
    // A modal owns the keyboard: account/tab shortcuts must not fire
    // behind it. Palette toggle (close) and lock still work.
    if (anyOverlayRef.current && cmd.type !== 'command-palette' && cmd.type !== 'lock-app') return;

    switch (cmd.type) {
      case 'switch-index': {
        const target = snap.accounts[cmd.index];
        if (target) void window.museDesk.activateAccount(target.id);
        break;
      }
      case 'cycle-account': {
        if (snap.accounts.length < 2) break;
        const currentIdx = snap.accounts.findIndex((a) => a.id === snap.activeAccountId);
        const base = currentIdx === -1 ? 0 : currentIdx;
        const nextIdx =
          (base + cmd.delta + snap.accounts.length) % snap.accounts.length;
        void window.museDesk.activateAccount(snap.accounts[nextIdx].id);
        break;
      }
      case 'command-palette':
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else {
          void openModalWithBackdrop(() => setCommandPaletteOpen(true));
        }
        break;
      case 'find':
        setFindOpen((v) => !v);
        break;
      case 'toggle-split': {
        if (snap.split.enabled) {
          void window.museDesk.setSplitEnabled(false);
        } else if (snap.accounts.length >= 2) {
          const other = snap.accounts.find((a) => a.id !== snap.activeAccountId);
          if (other) void window.museDesk.setSplitEnabled(true, other.id);
        }
        break;
      }
      case 'reload':
        window.museDesk.reload(undefined, false);
        break;
      case 'zoom':
        window.museDesk.setZoom(cmd.mode);
        break;
      case 'new-account':
        setEditingAccount(null);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
        break;
      case 'open-settings':
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
        break;
      case 'new-tab':
        void window.museDesk.createTab();
        break;
      case 'close-tab': {
        const focusedId = snap.split.enabled
          ? snap.split.focusedPane === 'secondary' && snap.split.secondaryId
            ? snap.split.secondaryId
            : snap.split.primaryId
          : snap.activeAccountId;
        const rt = focusedId ? snap.runtime[focusedId] : undefined;
        if (focusedId && rt?.activeTabId && rt.tabs.length > 1) {
          void window.museDesk.closeTab(focusedId, rt.activeTabId);
        }
        break;
      }
      case 'lock-app':
        if (snap.settings.pinHash) {
          window.museDesk.lockApp();
        }
        break;
      case 'toggle-mini':
        void window.museDesk.toggleMiniMode();
        break;
    }
  }, [commandPaletteOpen, openModalWithBackdrop]);

  // Subscribe to Electron IPC events
  useEffect(() => {
    // Single entry point for every snapshot, whichever path delivered
    // it: drop anything older than the newest accepted seq so a late
    // invoke reply cannot roll the UI back over a fresher push.
    const acceptSnapshot = (next: AppSnapshot) => {
      if (!shouldAcceptSnapshot(acceptedSeqRef.current, next.stateSeq)) return;
      acceptedSeqRef.current = nextAcceptedSeq(acceptedSeqRef.current, next.stateSeq);
      setSnapshot(next);
    };
    void window.museDesk.getInitialSnapshot().then(acceptSnapshot).catch(() => {
      // Snapshot IPC failed: retry once shortly instead of hanging on
      // the preparing screen forever.
      setTimeout(() => {
        void window.museDesk.getInitialSnapshot()
          .then(acceptSnapshot)
          .catch(() => showToast('启动数据加载失败，请重启 AI Pro'));
      }, 800);
    });
    void window.museDesk.getUpdateState().then((state) => {
      setUpdateState(state);
    }).catch(() => { /* update state stays idle */ });

    const unsubSnapshot = window.museDesk.onSnapshot(acceptSnapshot);
    const unsubUpdate = window.museDesk.onUpdateState((next) => setUpdateState(next));
    const unsubDownload = window.museDesk.onDownloadUpdated((item) => {
      let isNew = false;
      setDownloads((prev) => {
        const exists = prev.some((d) => d.id === item.id);
        isNew = !exists;
        return exists
          ? prev.map((d) => (d.id === item.id ? item : d))
          : [item, ...prev];
      });
      // Only pop the bar open for a new download; progress ticks must
      // not reopen it after the user closed it.
      if (isNew) setDownloadsOpen(true);
    });
    const unsubAccel = window.museDesk.onAccelerator((cmd) => handleAccelerator(cmd));
    const unsubContext = window.museDesk.onContextAction((evt) => {
      const snap = snapshotRef.current;
      if (snap?.isLocked) return;
      if (evt.action === 'edit' && evt.accountId && snap) {
        const acct = snap.accounts.find((a) => a.id === evt.accountId) ?? null;
        setEditingAccount(acct);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
      } else if (evt.action === 'new-account') {
        setEditingAccount(null);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
      } else if (evt.action === 'open-settings') {
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
      } else if (evt.action === 'check-updates') {
        setSettingsSection('update');
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
        void window.museDesk.checkForUpdates();
      }
    });
    const unsubFind = window.museDesk.onFindResult((res) => setFindMatchInfo(res));
    const unsubGoogleBlock = window.museDesk.onGoogleLoginBlocked((evt) => {
      // Fresh block: un-dismiss so the alternatives banner shows.
      setDismissedGoogleBlockKey(null);
      const snap = snapshotRef.current;
      const acct = snap?.accounts.find((a) => a.id === evt.accountId);
      if (acct && snap && snap.activeAccountId !== evt.accountId && !snap.isLocked) {
        showToast(`「${acct.note?.trim() || acct.name}」Google 登录被拦截，打开该账号查看处理方式`);
      }
    });

    return () => {
      unsubSnapshot();
      unsubUpdate();
      unsubDownload();
      unsubAccel();
      unsubContext();
      unsubFind();
      unsubGoogleBlock();
    };
  }, [handleAccelerator, openModalWithBackdrop]);

  const openToolbox = useCallback((tab: ToolboxTab) => {
    setToolboxTab(tab);
    void openModalWithBackdrop(() => setToolboxOpen(true));
  }, [openModalWithBackdrop]);

  // First-run onboarding + auto-backup due check (once snapshot is ready)
  const bootChecksRef = useRef(false);
  useEffect(() => {
    if (!snapshot || bootChecksRef.current || snapshot.isLocked) return;
    bootChecksRef.current = true;
    const prefs = loadShellPrefs();
    // Migrate renderer-local prompts into the main-process store (sync).
    if ((snapshot.prompts ?? []).length === 0) {
      const local = loadPrompts();
      if (local.length > 0) void window.museDesk.savePrompts(local);
    }
    if (!prefs.onboarded && !snapshot.isLocked) setOnboardingOpen(true);
    if (backupDue(prefs.lastAutoBackupAt, prefs.autoBackupDays)) {
      void window.museDesk.autoBackupNow().then((res) => {
        if (res.ok) saveShellPrefs({ lastAutoBackupAt: Date.now() });
      });
    }
  }, [snapshot]);

  // Smart keepalive (Settings → 性能与存储）, renderer side:
  // - 协议直连 + 额度刷新间隔 live in shell prefs (UI source of
  //   truth); mirror them into AppSettings so the main-process
  //   quota sweep honors the same interval/switch. The sweep itself
  //   runs in main (viewManager) — no duplicate renderer timer.
  // - 同代理仅保活当前： on account switch / toggle-on, hibernate live
  //   accounts sharing the active account's proxy bucket.
  const [shellPrefs, setShellPrefs] = useState(loadShellPrefs);
  useEffect(() => {
    const onPrefs = () => setShellPrefs(loadShellPrefs());
    window.addEventListener(PREFS_EVENT, onPrefs);
    return () => window.removeEventListener(PREFS_EVENT, onPrefs);
  }, []);
  useEffect(() => {
    const settings = snapshot?.settings;
    if (!settings) return;
    if (settings.quotaIntervalMinutes !== shellPrefs.quotaIntervalMinutes
        || (settings.protocolDirectEnabled !== false)
          !== shellPrefs.protocolDirectEnabled) {
      void window.museDesk.updateSettings({
        quotaIntervalMinutes: shellPrefs.quotaIntervalMinutes,
        protocolDirectEnabled: shellPrefs.protocolDirectEnabled,
      });
    }
  }, [snapshot?.settings, shellPrefs.quotaIntervalMinutes,
    shellPrefs.protocolDirectEnabled]);
  const sameProxyKeyRef = useRef('');
  useEffect(() => {
    if (!snapshot || !shellPrefs.sameProxyKeepCurrentOnly || snapshot.isLocked) return;
    const visible = new Set<string>();
    if (snapshot.activeAccountId) visible.add(snapshot.activeAccountId);
    if (snapshot.split.enabled) {
      if (snapshot.split.primaryId) visible.add(snapshot.split.primaryId);
      if (snapshot.split.secondaryId) visible.add(snapshot.split.secondaryId);
    }
    const live = new Set(
      snapshot.accounts
        .filter((a) => {
          const st = snapshot.runtime[a.id]?.status;
          return st === 'active' || st === 'loading';
        })
        .map((a) => a.id)
    );
    const candidates = sameProxyHibernateCandidates(
      snapshot.accounts, snapshot.activeAccountId, visible, live,
      snapshot.settings.globalProxyUrl
    );
    // Hibernating emits a fresh snapshot; the key guard stops the
    // effect re-firing for the same candidate set before it settles.
    const key = `${snapshot.activeAccountId}:${candidates.join(',')}`;
    if (candidates.length === 0 || sameProxyKeyRef.current === key) return;
    sameProxyKeyRef.current = key;
    for (const id of candidates) {
      void window.museDesk.hibernateAccount(id).catch(() => undefined);
    }
  }, [snapshot, shellPrefs.sameProxyKeepCurrentOnly]);

  // Renderer-level keyboard shortcuts (for when focus is inside the shell UI)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isCtrl = (e.ctrlKey || e.metaKey) && !e.altKey;
      if (!isCtrl) return;
      // Never steal Ctrl/Cmd combos from a text field being edited
      // (settings inputs, search boxes): shortcuts fire only when
      // focus is not in an editable element.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'
          || t.tagName === 'SELECT' || t.isContentEditable)) return;

      if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'switch-index', index: Number(e.key) - 1 });
        return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'ArrowDown' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'cycle-account', delta: 1 });
      } else if (e.key === 'ArrowUp' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'cycle-account', delta: -1 });
      } else if (e.key === 'Tab') {
        e.preventDefault();
        handleAccelerator({ type: 'cycle-account', delta: e.shiftKey ? -1 : 1 });
      } else if (lower === 'k' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'command-palette' });
      } else if (lower === 'f' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'find' });
      } else if (lower === 't' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'new-tab' });
      } else if (lower === 'w' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'close-tab' });
      } else if (lower === 'l' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'lock-app' });
      } else if (lower === 'm' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'toggle-mini' });
      } else if (e.key === '\\' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'toggle-split' });
      } else if (lower === 'r' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'reload' });
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'in' });
      } else if (e.key === '-') {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'out' });
      } else if (e.key === '0' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'reset' });
      } else if (lower === 'n' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'new-account' });
      } else if (e.key === ',' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'open-settings' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAccelerator]);

  // Sync Stage bounds precisely with Electron WebContentsView
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const sendBounds = () => {
      const rect = el.getBoundingClientRect();
      window.museDesk.setStageBounds({
        x: rect.left + 1,
        y: rect.top + 1,
        width: Math.max(0, rect.width - 2),
        height: Math.max(0, rect.height - 2),
      });
    };

    sendBounds();
    const ro = new ResizeObserver(sendBounds);
    ro.observe(el);
    window.addEventListener('resize', sendBounds);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', sendBounds);
    };
  }, [
    snapshot !== null,
    findOpen,
    downloadsOpen,
    downloads.length,
    snapshot?.settings.sidebarCollapsed,
    snapshot?.activeAccountId,
    snapshot?.split.enabled,
    snapshot?.split.focusedPane,
    snapshot?.isMiniMode,
    theaterOpen,
    snapshot?.runtime,
    dismissedGoogleBlockKey,
  ]);

  const focusedAccount = useMemo(() => {
    if (!snapshot) return null;
    const focusedId = snapshot.split.enabled
      ? snapshot.split.focusedPane === 'secondary' && snapshot.split.secondaryId
        ? snapshot.split.secondaryId
        : snapshot.split.primaryId
      : snapshot.activeAccountId;
    return snapshot.accounts.find((a) => a.id === focusedId) ?? null;
  }, [snapshot]);

  const focusedRuntime =
    focusedAccount && snapshot ? snapshot.runtime[focusedAccount.id] ?? null : null;

  const totalMemoryMB = useMemo(() => {
    if (!snapshot) return 0;
    return Object.values(snapshot.runtime).reduce(
      (sum, rt) => sum + (rt.memoryMB ?? 0),
      0
    );
  }, [snapshot]);

  // Blue accent is fixed (60-30-10): no per-account accent drift.

  if (!snapshot) {
    return (
      <div className="h-screen w-screen flex items-center justify-center gap-2 bg-[var(--wf-canvas)] text-[var(--wf-secondary)] text-[13px]" role="status">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        正在准备 AI Pro…
      </div>
    );
  }

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(snapshot.settings.theme);
    const next = order[(idx + 1) % order.length];
    void window.museDesk.updateSettings({ theme: next });
  };

  const handleSaveAccount = async (draft: AccountDraft, editingId?: string) => {
    if (editingId) {
      await window.museDesk.updateAccount(editingId, draft);
      return snapshot?.accounts.find((a) => a.id === editingId);
    }
    return window.museDesk.createAccount(draft);
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) =>
    window.museDesk.updateSettings(patch);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--wf-canvas)] text-[var(--wf-ink)] overflow-hidden">
      <TitleBar
        accounts={snapshot.accounts}
        focusedAccount={focusedAccount}
        focusedRuntime={focusedRuntime}
        sidebarCollapsed={snapshot.settings.sidebarCollapsed}
        split={snapshot.split}
        isMaximized={snapshot.isMaximized}
        isAlwaysOnTop={snapshot.isAlwaysOnTop}
        isMiniMode={snapshot.isMiniMode}
        hasPin={Boolean(snapshot.settings.pinHash)}
        updateDownloadedVersion={
          updateState.status === 'downloaded' ? updateState.latestVersion : undefined
        }
        hasDownloads={downloads.length > 0}
        downloadsOpen={downloadsOpen}
        findOpen={findOpen}
        onToggleSidebar={() =>
          void window.museDesk.updateSettings({
            sidebarCollapsed: !snapshot.settings.sidebarCollapsed,
          })
        }
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
        onToggleFind={() => setFindOpen((v) => !v)}
        onToggleDownloads={() => setDownloadsOpen((v) => !v)}
        onOpenCommandPalette={() =>
          void openModalWithBackdrop(() => setCommandPaletteOpen(true))
        }
        onToggleSplit={(secondaryId) =>
          void window.museDesk.setSplitEnabled(!snapshot.split.enabled, secondaryId)
        }
        onCreateTab={() => void window.museDesk.createTab()}
        onToggleAlwaysOnTop={() => void window.museDesk.toggleAlwaysOnTop()}
        onToggleMiniMode={() => void window.museDesk.toggleMiniMode()}
        onLockApp={() => window.museDesk.lockApp()}
        onInstallUpdate={() => window.museDesk.installUpdate()}
      />

      <div className="flex-1 min-h-0 flex">
        {!snapshot.isMiniMode && (
          <Sidebar
            accounts={snapshot.accounts}
            runtime={snapshot.runtime}
            activeAccountId={snapshot.activeAccountId}
            split={snapshot.split}
            collapsed={snapshot.settings.sidebarCollapsed}
            theme={snapshot.settings.theme}
            totalMemoryMB={totalMemoryMB}
            hasUpdateAvailable={
              updateState.status === 'available' || updateState.status === 'downloaded'
            }
            onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
            onOpenInSplit={(id) => void window.museDesk.setSplitEnabled(true, id)}
            onReorderAccounts={(orderedIds) => void window.museDesk.reorderAccounts(orderedIds)}
            onAddAccount={() => {
              setEditingAccount(null);
              void openModalWithBackdrop(() => setAccountModalOpen(true));
            }}
            onSetTheme={(mode) => void window.museDesk.updateSettings({ theme: mode })}
            onOpenSettings={(section) => {
              if (typeof section === 'string' && section) setSettingsSection(section);
              void openModalWithBackdrop(() => setSettingsModalOpen(true));
            }}
            onOpenTasks={() =>
              void openModalWithBackdrop(() => setTasksModalOpen(true))
            }
            onOpenExtensions={() =>
              void openModalWithBackdrop(() => setExtensionsModalOpen(true))
            }
            onOpenNotes={() => void openModalWithBackdrop(() => setNotesOpen(true))}
            onOpenBroadcast={() =>
              void openModalWithBackdrop(() => setBroadcastOpen(true))
            }
            onOpenToolbox={openToolbox}
            onExpandSidebar={() => void window.museDesk.updateSettings({ sidebarCollapsed: false })}
          />
        )}

        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          <SplitBar
            accounts={snapshot.accounts}
            split={snapshot.split}
            theaterOpen={theaterOpen}
            onFocusPane={(pane) => void window.museDesk.setFocusedPane(pane)}
            onToggleTheater={() => {
              const ids = [snapshot.split.primaryId, snapshot.split.secondaryId];
              const bothMuse = ids.every((id) => {
                const a = snapshot.accounts.find((x) => x.id === id);
                return a && (a.platform ?? 'muse') === 'muse';
              });
              if (bothMuse) setTheaterOpen((v) => !v);
            }}
            onCloseSplit={() => {
              setTheaterOpen(false);
              void window.museDesk.setSplitEnabled(false);
            }}
          />

          {theaterOpen && (<React.Suspense fallback={<div role="status" className="flex items-center gap-2 px-4 py-3 text-[13px] text-[var(--wf-secondary)]"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />正在打开互动剧场…</div>}>
          <TheaterBar
            open={theaterOpen}
            accounts={snapshot.accounts}
            split={snapshot.split}
            onClose={() => setTheaterOpen(false)}
          />
          </React.Suspense>)}

          {focusedAccount && focusedRuntime && (
            <TabStrip
              accountId={focusedAccount.id}
              tabs={focusedRuntime.tabs}
              activeTabId={focusedRuntime.activeTabId}
              accentHex={ACCENT_PALETTES[focusedAccount.color].hex}
              onSwitchTab={(acctId, tabId) =>
                void window.museDesk.switchTab(acctId, tabId)
              }
              onCloseTab={(acctId, tabId) =>
                void window.museDesk.closeTab(acctId, tabId)
              }
              onCreateTab={(acctId) => void window.museDesk.createTab(acctId)}
            />
          )}

          <FindBar
            open={findOpen}
            matchInfo={findMatchInfo}
            onClose={() => setFindOpen(false)}
          />

          {focusedAccount && focusedRuntime?.googleLoginBlocked &&
            dismissedGoogleBlockKey !==
              `${focusedAccount.id}:${focusedRuntime.googleLoginBlocked.at}` && (
            <GoogleBlockBanner
              account={focusedAccount}
              loginUrl={focusedRuntime.googleLoginBlocked.loginUrl}
              onEmailLogin={() =>
                window.museDesk.navigate(
                  focusedRuntime.googleLoginBlocked!.loginUrl,
                  focusedAccount.id
                )
              }
              onSystemBrowserLogin={() => {
                window.museDesk.openExternal(
                  focusedRuntime.googleLoginBlocked!.loginUrl
                );
                showToast('已在系统浏览器打开登录页；登录后复制 Cookie，回到这里点「Cookie 导入」');
              }}
              onCookieImport={() => {
                setEditingAccount(focusedAccount);
                setAccountModalFocusCookie(true);
                void openModalWithBackdrop(() => setAccountModalOpen(true));
              }}
              onDismiss={() =>
                setDismissedGoogleBlockKey(
                  `${focusedAccount.id}:${focusedRuntime.googleLoginBlocked!.at}`
                )
              }
            />
          )}

          <StagePlaceholder
            accounts={snapshot.accounts}
            activeAccount={focusedAccount}
            activeRuntime={focusedRuntime}
            split={snapshot.split}
            backdropImage={backdropImage}
            overlayActive={anyOverlayOpen || snapshot.isLocked}
            stageRef={stageRef}
            onAddAccount={() => {
              setEditingAccount(null);
              void openModalWithBackdrop(() => setAccountModalOpen(true));
            }}
            onRetry={(accountId) => window.museDesk.reload(accountId, false)}
            onUpdateSplitRatio={(ratio) => void window.museDesk.setSplitRatio(ratio)}
          />

          <DownloadBar
            open={downloadsOpen}
            downloads={downloads}
            accounts={snapshot.accounts}
            onClose={() => setDownloadsOpen(false)}
            onClearCompleted={() =>
              setDownloads((prev) => prev.filter((d) => d.state === 'progressing'))
            }
          />
        </main>
      </div>

      {accountModalOpen && (<React.Suspense fallback={<ModalLoading />}>
      <AccountModal
        open={accountModalOpen}
        editingAccount={editingAccount}
        defaultUrl={snapshot.settings.defaultUrl}
        nextIndex={snapshot.accounts.length + 1}
        focusCookie={accountModalFocusCookie}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
          setAccountModalFocusCookie(false);
        }}
        onSave={handleSaveAccount}
      />
      </React.Suspense>)}

      {settingsModalOpen && (<React.Suspense fallback={<ModalLoading />}>
      <SettingsModal
        open={settingsModalOpen}
        initialSection={settingsSection}
        settings={snapshot.settings}
        accounts={snapshot.accounts ?? []}
        runtime={snapshot.runtime ?? {}}
        appVersion={snapshot.appVersion}
        totalMemoryMB={totalMemoryMB}
        updateState={updateState}
        onClose={() => setSettingsModalOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onHibernateInactive={() => window.museDesk.hibernateInactive()}
        onCheckUpdates={async () => {
          await window.museDesk.checkForUpdates();
        }}
        onDownloadUpdate={() => window.museDesk.downloadUpdate()}
        onInstallUpdate={() => window.museDesk.installUpdate()}
        onRepairLogin={(acct, mode) => {
          setSettingsModalOpen(false);
          if (mode === 'cookie') {
            setEditingAccount(acct);
            setAccountModalFocusCookie(true);
            void openModalWithBackdrop(() => setAccountModalOpen(true));
          } else {
            void window.museDesk.repairLogin(acct.id)
              .then((res) => { if (!res.ok) showToast(res.error || '修复登录失败'); });
          }
        }}
      />
      </React.Suspense>)}

      {commandPaletteOpen && (<React.Suspense fallback={<ModalLoading />}>
      <CommandPalette
        open={commandPaletteOpen}
        accounts={snapshot.accounts}
        split={snapshot.split}
        hasFocusedAccount={Boolean(focusedAccount)}
        hasPin={Boolean(snapshot.settings.pinHash)}
        isAlwaysOnTop={snapshot.isAlwaysOnTop}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
        onOpenInSplit={(id) => void window.museDesk.setSplitEnabled(true, id)}
        onAddAccount={() => {
          setEditingAccount(null);
          void openModalWithBackdrop(() => setAccountModalOpen(true));
        }}
        onCreateTab={() => void window.museDesk.createTab()}
        onToggleAlwaysOnTop={() => void window.museDesk.toggleAlwaysOnTop()}
        onToggleMiniMode={() => void window.museDesk.toggleMiniMode()}
        onOpenTasks={() =>
          void openModalWithBackdrop(() => setTasksModalOpen(true))
        }
        onOpenExtensions={() =>
          void openModalWithBackdrop(() => setExtensionsModalOpen(true))
        }
        onPopOutFocused={() => {
          if (focusedAccount) void window.museDesk.popOutAccount(focusedAccount.id);
        }}
        onLockApp={() => window.museDesk.lockApp()}
        onHibernateInactive={() => void window.museDesk.hibernateInactive()}
        onCycleTheme={cycleTheme}
        onOpenSettings={() =>
          void openModalWithBackdrop(() => setSettingsModalOpen(true))
        }
        onCheckUpdates={() => {
          setSettingsSection('update');
          void openModalWithBackdrop(() => setSettingsModalOpen(true));
          void window.museDesk.checkForUpdates();
        }}
        onOpenToolbox={openToolbox}
        onOpenNotes={() => void openModalWithBackdrop(() => setNotesOpen(true))}
        onOpenBroadcast={() => void openModalWithBackdrop(() => setBroadcastOpen(true))}
        onExportConversation={async () => {
          if (!focusedAccount) return;
          const page = await window.museDesk.extractPage(focusedAccount.id);
          if (!page) { showToast('导出失败：当前页面未就绪'); return; }
          const name = `${safeFileName(page.title || focusedAccount.name)}.md`;
          const res = await window.museDesk.saveTextFile(
            name,
            conversationToMarkdown(page, focusedAccount.note?.trim() || focusedAccount.name)
          );
          if (res.ok && res.path) {
            showToast(`对话已导出：${name}`);
          } else if (res.error && res.error !== '已取消') {
            showToast(`导出失败：${res.error}`);
          }
        }}
        onScreenshot={async () => {
          if (!focusedAccount) return;
          const res = await window.museDesk.captureAccountPng(focusedAccount.id);
          if (res.ok && res.path) {
            showToast('聊天截图已保存为 PNG');
          } else if (res.error && res.error !== '已取消') {
            showToast(`截图失败：${res.error}`);
          }
        }}
      />
      </React.Suspense>)}

      {tasksModalOpen && (<React.Suspense fallback={<ModalLoading />}>
      <TasksModal
        open={tasksModalOpen}
        accounts={snapshot.accounts}
        onClose={() => setTasksModalOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
      />
      </React.Suspense>)}

      {extensionsModalOpen && (<React.Suspense fallback={<ModalLoading />}>
      <ExtensionsModal
        open={extensionsModalOpen}
        accounts={snapshot.accounts}
        activeAccountId={snapshot.activeAccountId}
        extensions={snapshot.extensions ?? []}
        onClose={() => setExtensionsModalOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
      />
      </React.Suspense>)}

      {notesOpen && (<React.Suspense fallback={<ModalLoading />}>
      <NotesModal
        open={notesOpen}
        notes={snapshot.notes ?? []}
        activeAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
        activeAccountName={focusedAccount?.note?.trim() || focusedAccount?.name || ''}
        onClose={() => setNotesOpen(false)}
      />
      </React.Suspense>)}

      {broadcastOpen && (<React.Suspense fallback={<ModalLoading />}>
      <BroadcastModal
        open={broadcastOpen}
        accounts={snapshot.accounts ?? []}
        onClose={() => setBroadcastOpen(false)}
      />
      </React.Suspense>)}

      {toolboxOpen && (<React.Suspense fallback={<ModalLoading />}>
      <ToolboxModal
        open={toolboxOpen}
        initialTab={toolboxTab}
        accounts={snapshot.accounts}
        focusedAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
        settings={snapshot.settings}
        appVersion={snapshot.appVersion}
        totalMemoryMB={totalMemoryMB}
        activeCount={Object.values(snapshot.runtime ?? {}).filter((r) => r.status === 'active' || r.status === 'loading').length}
        onClose={() => setToolboxOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
        prompts={snapshot.prompts ?? []}
        onOpenOnboarding={() => { setToolboxOpen(false); setOnboardingOpen(true); }}
      />
      </React.Suspense>)}

      {onboardingOpen && (<React.Suspense fallback={<ModalLoading />}>
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
      </React.Suspense>)}

      {toast && !snapshot.isLocked && (
        <div role="status" className="fixed left-1/2 top-14 z-[70] -translate-x-1/2 max-w-[80vw] truncate rounded-full bg-[#2B2B2B]/85 backdrop-blur-[16px] backdrop-saturate-150 border border-white/15 px-4 py-2 text-[13px] text-white shadow-lg">
          {toast}
        </div>
      )}

      <LockScreen
        open={snapshot.isLocked}
        onUnlock={(pin) => window.museDesk.unlockApp(pin)}
      />
    </div>
  );
};

export default App;
