import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { CommandPalette } from './components/CommandPalette';
import { DownloadBar } from './components/DownloadBar';
import { FindBar } from './components/FindBar';
import { LockScreen } from './components/LockScreen';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SplitBar } from './components/SplitBar';
import { StagePlaceholder } from './components/StagePlaceholder';
import { TabStrip } from './components/TabStrip';
import { TasksModal } from './components/TasksModal';
import { ExtensionsModal } from './components/ExtensionsModal';
import { TheaterBar } from './components/TheaterBar';
import { BroadcastModal } from './components/BroadcastModal';
import { NotesModal } from './components/NotesModal';
import { OverviewModal } from './components/OverviewModal';
import { pickSmartSwitch } from './lib/parsers';
import { OnboardingModal, ToolboxModal, type ToolboxTab } from './components/ToolboxModal';
import {
  SOUND_THEMES, advanceReminder, backupDue, conversationToMarkdown,
  dueReminders, readingModeFilter, recordUsageOpen, recordUsageSeconds,
  safeFileName, summarizePrompt, themeByTime,
} from './lib/features';
import {
  loadReminders, loadShellPrefs, loadUsage, rememberRecentFile,
  saveReminders, saveShellPrefs, saveUsage, PREFS_EVENT,
} from './lib/prefs';
import { accountPlatform } from './types';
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

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findMatchInfo, setFindMatchInfo] = useState({ activeMatchOrdinal: 0, matches: 0 });

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string>('general');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tasksModalOpen, setTasksModalOpen] = useState(false);
  const [extensionsModalOpen, setExtensionsModalOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [toolboxTab, setToolboxTab] = useState<ToolboxTab>('prompts');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [backdropImage, setBackdropImage] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '1.8.3',
    canAutoInstall: false,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const snapshotRef = useRef<AppSnapshot | null>(null);
  snapshotRef.current = snapshot;

  const anyOverlayOpen =
    accountModalOpen ||
    settingsModalOpen ||
    commandPaletteOpen ||
    tasksModalOpen ||
    extensionsModalOpen ||
    overviewOpen ||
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

  // Notification sound: beep when a background account gains unread.
  const prevUnreadRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!snapshot) return;
    const nowUnread = new Set(
      Object.entries(snapshot.runtime ?? {})
        .filter(([, rt]) => rt?.hasUnread)
        .map(([id]) => id)
    );
    const gained = [...nowUnread].some((id) => !prevUnreadRef.current.has(id));
    prevUnreadRef.current = nowUnread;
    if (
      gained &&
      snapshot.settings.notificationSound &&
      !snapshot.settings.muteNotifications
    ) {
      try {
        const Ctx = window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          for (const [freq, delay] of SOUND_THEMES[loadShellPrefs().soundTheme].notes) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = freq;
            const start = ctx.currentTime + delay;
            gain.gain.setValueAtTime(0.08, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
            osc.connect(gain).connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.4);
          }
          setTimeout(() => void ctx.close(), 1200);
        }
      } catch { /* audio unavailable */ }
    }
  }, [snapshot]);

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
      case 'smart-switch': {
        const lastActive: Record<string, number> = {};
        for (const a of snap.accounts) lastActive[a.id] = snap.runtime[a.id]?.lastActiveAt ?? 0;
        const targetId = pickSmartSwitch(
          snap.accounts.map((a) => ({
            id: a.id,
            platform: accountPlatform(a),
            createdAt: a.createdAt,
            cooldownUntil: a.cooldownUntil,
          })),
          lastActive,
          snap.activeAccountId
        );
        if (targetId) void window.museDesk.activateAccount(targetId);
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
    void window.museDesk.getInitialSnapshot().then((initial) => {
      setSnapshot(initial);
    });
    void window.museDesk.getUpdateState().then((state) => {
      setUpdateState(state);
    });

    const unsubSnapshot = window.museDesk.onSnapshot((next) => setSnapshot(next));
    const unsubUpdate = window.museDesk.onUpdateState((next) => setUpdateState(next));
    const unsubDownload = window.museDesk.onDownloadUpdated((item) => {
      setDownloads((prev) => {
        const exists = prev.some((d) => d.id === item.id);
        return exists
          ? prev.map((d) => (d.id === item.id ? item : d))
          : [item, ...prev];
      });
      setDownloadsOpen(true);
    });
    const unsubAccel = window.museDesk.onAccelerator((cmd) => handleAccelerator(cmd));
    const unsubContext = window.museDesk.onContextAction((evt) => {
      const snap = snapshotRef.current;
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

    return () => {
      unsubSnapshot();
      unsubUpdate();
      unsubDownload();
      unsubAccel();
      unsubContext();
      unsubFind();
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
    if (!prefs.onboarded && !snapshot.isLocked) setOnboardingOpen(true);
    if (backupDue(prefs.lastAutoBackupAt, prefs.autoBackupDays)) {
      void window.museDesk.autoBackupNow().then((res) => {
        if (res.ok) saveShellPrefs({ lastAutoBackupAt: Date.now() });
      });
    }
  }, [snapshot]);

  // Deep link aipro://account/<id>
  useEffect(() => window.museDesk.onDeepLink((accountId) => {
    const snap = snapshotRef.current;
    if (snap?.accounts.some((a) => a.id === accountId)) {
      void window.museDesk.activateAccount(accountId);
    }
  }), []);

  // Local usage stats: opens + foreground seconds per account
  const usageFocusRef = useRef<{ id: string | null; since: number }>({ id: null, since: Date.now() });
  useEffect(() => {
    const activeId = snapshot?.activeAccountId ?? null;
    const prev = usageFocusRef.current;
    if (prev.id === activeId) return;
    let usage = loadUsage();
    if (prev.id) usage = recordUsageSeconds(usage, prev.id, (Date.now() - prev.since) / 1000);
    if (activeId) usage = recordUsageOpen(usage, activeId);
    saveUsage(usage);
    usageFocusRef.current = { id: activeId, since: Date.now() };
  }, [snapshot?.activeAccountId]);
  useEffect(() => {
    const id = setInterval(() => {
      const cur = usageFocusRef.current;
      if (!cur.id || document.hidden) return;
      saveUsage(recordUsageSeconds(loadUsage(), cur.id, (Date.now() - cur.since) / 1000));
      usageFocusRef.current = { id: cur.id, since: Date.now() };
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  // Scheduled reminders → system notification
  useEffect(() => {
    const check = () => {
      const list = loadReminders();
      const due = dueReminders(list);
      if (!due.length) return;
      for (const r of due) {
        window.museDesk.showNotification(`AI Pro 提醒 · ${r.accountName}`, r.text);
      }
      saveReminders(list.map((r) => (due.some((d) => d.id === r.id) ? advanceReminder(r) : r)));
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, []);

  // Dark/light by time of day
  useEffect(() => {
    const apply = () => {
      const prefs = loadShellPrefs();
      const snap = snapshotRef.current;
      if (!prefs.themeByTime || !snap) return;
      const wanted = themeByTime(new Date().getHours(), prefs.darkStart, prefs.darkEnd);
      if (snap.settings.theme !== wanted) {
        void window.museDesk.updateSettings({ theme: wanted });
      }
    };
    apply();
    const id = setInterval(apply, 60_000);
    window.addEventListener(PREFS_EVENT, apply);
    return () => { clearInterval(id); window.removeEventListener(PREFS_EVENT, apply); };
  }, [snapshot?.settings.theme]);

  // Re-apply reading mode when the focused account changes
  useEffect(() => {
    const mode = loadShellPrefs().readingMode;
    const activeId = snapshot?.activeAccountId;
    if (mode === 'off' || !activeId) return;
    const timer = setTimeout(() => {
      void window.museDesk.setReadingMode(activeId, readingModeFilter(mode));
    }, 900);
    return () => clearTimeout(timer);
  }, [snapshot?.activeAccountId]);

  // Renderer-level keyboard shortcuts (for when focus is inside the shell UI)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isCtrl = (e.ctrlKey || e.metaKey) && !e.altKey;
      if (!isCtrl) return;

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
      } else if (lower === 's' && e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'smart-switch' });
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

  // Dynamic Portrait Accent per focused Muse
  useEffect(() => {
    const rootStyle = document.documentElement.style;
    if (!snapshot || !snapshot.settings.dynamicAccent || !focusedAccount) {
      rootStyle.removeProperty('--wf-accent');
      rootStyle.removeProperty('--wf-accent-hover');
      rootStyle.removeProperty('--wf-accent-soft');
      return;
    }
    const isDark = snapshot.resolvedTheme === 'dark';
    const hex = isDark
      ? focusedAccount.accentHexDark
      : focusedAccount.accentHexLight;
    if (!hex) {
      rootStyle.removeProperty('--wf-accent');
      rootStyle.removeProperty('--wf-accent-hover');
      rootStyle.removeProperty('--wf-accent-soft');
      return;
    }
    rootStyle.setProperty('--wf-accent', hex);
    rootStyle.setProperty('--wf-accent-hover', hex);
    rootStyle.setProperty('--wf-accent-soft', `${hex}24`);
  }, [
    snapshot?.settings.dynamicAccent,
    snapshot?.resolvedTheme,
    focusedAccount?.id,
    focusedAccount?.accentHexLight,
    focusedAccount?.accentHexDark,
  ]);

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
            onOpenCommandPalette={() =>
              void openModalWithBackdrop(() => setCommandPaletteOpen(true))
            }
            onSmartSwitch={() => handleAccelerator({ type: 'smart-switch' })}
            onOpenOverview={() =>
              void openModalWithBackdrop(() => setOverviewOpen(true))
            }
            onOpenNotes={() => void openModalWithBackdrop(() => setNotesOpen(true))}
            onOpenBroadcast={() =>
              void openModalWithBackdrop(() => setBroadcastOpen(true))
            }
            onOpenToolbox={openToolbox}
            onExpandSidebar={() => void window.museDesk.updateSettings({ sidebarCollapsed: false })}
            hideDiscoverTheater={Boolean(snapshot.settings.hideDiscoverTheater)}
            hideDiscoverSkills={Boolean(snapshot.settings.hideDiscoverSkills)}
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

          <TheaterBar
            open={theaterOpen}
            accounts={snapshot.accounts}
            split={snapshot.split}
            onClose={() => setTheaterOpen(false)}
          />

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

      <AccountModal
        open={accountModalOpen}
        editingAccount={editingAccount}
        defaultUrl={snapshot.settings.defaultUrl}
        nextIndex={snapshot.accounts.length + 1}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
      />

      <SettingsModal
        open={settingsModalOpen}
        initialSection={settingsSection}
        settings={snapshot.settings}
        accounts={snapshot.accounts ?? []}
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
      />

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
        onOpenOverview={() => void openModalWithBackdrop(() => setOverviewOpen(true))}
        onExportConversation={async () => {
          if (!focusedAccount) return;
          const page = await window.museDesk.extractPage(focusedAccount.id);
          if (!page) { window.museDesk.showNotification('AI Pro', '导出失败：当前页面未就绪'); return; }
          const name = `${safeFileName(page.title || focusedAccount.name)}.md`;
          const res = await window.museDesk.saveTextFile(
            name,
            conversationToMarkdown(page, focusedAccount.note?.trim() || focusedAccount.name)
          );
          if (res.ok && res.path) {
            rememberRecentFile({ path: res.path, name, at: Date.now(), kind: '对话导出' });
            window.museDesk.showNotification('AI Pro', `对话已导出：${name}`);
          } else if (res.error && res.error !== '已取消') {
            window.museDesk.showNotification('AI Pro', `导出失败：${res.error}`);
          }
        }}
        onScreenshot={async () => {
          if (!focusedAccount) return;
          const res = await window.museDesk.captureAccountPng(focusedAccount.id);
          if (res.ok && res.path) {
            rememberRecentFile({
              path: res.path,
              name: res.path.split(/[\\/]/).pop() ?? 'screenshot.png',
              at: Date.now(),
              kind: '截图',
            });
            window.museDesk.showNotification('AI Pro', '聊天截图已保存为 PNG');
          } else if (res.error && res.error !== '已取消') {
            window.museDesk.showNotification('AI Pro', `截图失败：${res.error}`);
          }
        }}
        onSummarizePage={async () => {
          if (!focusedAccount) return;
          const page = await window.museDesk.extractPage(focusedAccount.id);
          if (page?.text.trim()) {
            const ok = await window.museDesk.theaterSendText(focusedAccount.id, summarizePrompt(page), false);
            window.museDesk.showNotification('AI Pro', ok ? '总结提示词已填入输入框（未发送）' : '填入失败：未找到输入框');
          } else {
            window.museDesk.showNotification('AI Pro', '总结失败：当前页面未就绪');
          }
        }}
      />

      <TasksModal
        open={tasksModalOpen}
        accounts={snapshot.accounts}
        onClose={() => setTasksModalOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
      />

      <ExtensionsModal
        open={extensionsModalOpen}
        accounts={snapshot.accounts}
        activeAccountId={snapshot.activeAccountId}
        extensions={snapshot.extensions ?? []}
        onClose={() => setExtensionsModalOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
      />

      <OverviewModal
        open={overviewOpen}
        accounts={snapshot.accounts ?? []}
        runtime={snapshot.runtime ?? {}}
        activeAccountId={snapshot.activeAccountId}
        onClose={() => setOverviewOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
      />

      <NotesModal
        open={notesOpen}
        notes={snapshot.notes ?? []}
        activeAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
        activeAccountName={focusedAccount?.note?.trim() || focusedAccount?.name || ''}
        onClose={() => setNotesOpen(false)}
      />

      <BroadcastModal
        open={broadcastOpen}
        accounts={snapshot.accounts ?? []}
        onClose={() => setBroadcastOpen(false)}
      />

      <ToolboxModal
        open={toolboxOpen}
        initialTab={toolboxTab}
        accounts={snapshot.accounts}
        runtime={snapshot.runtime ?? {}}
        focusedAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
        settings={snapshot.settings}
        appVersion={snapshot.appVersion}
        totalMemoryMB={totalMemoryMB}
        notes={snapshot.notes ?? []}
        onClose={() => setToolboxOpen(false)}
        onSelectAccount={(id) => void window.museDesk.activateAccount(id)}
        onUpdateSettings={handleUpdateSettings}
        onOpenOnboarding={() => { setToolboxOpen(false); setOnboardingOpen(true); }}
      />

      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />

      <LockScreen
        open={snapshot.isLocked}
        onUnlock={(pin) => window.museDesk.unlockApp(pin)}
      />
    </div>
  );
};

export default App;
