export type AccentColorKey =
  | 'iris'
  | 'rose'
  | 'sage'
  | 'amber'
  | 'sky'
  | 'plum'
  | 'coral'
  | 'slate';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AccountPlatform = 'muse' | 'hark' | 'custom';

export const PLATFORM_HOME_URL: Record<AccountPlatform, string> = {
  muse: 'https://muse.ai',
  hark: 'https://hark.com',
  custom: 'https://example.com',
};

export interface PlatformDefinition {
  id: AccountPlatform;
  label: string;
  homeUrl: string;
  cookieDomain: string;
  museSpecificFeatures: boolean;
}

/** Extensible platform registry: add Cue/custom services here later. */
export const PLATFORM_REGISTRY: PlatformDefinition[] = [
  { id: 'muse', label: 'Muse', homeUrl: 'https://muse.ai', cookieDomain: '.muse.ai', museSpecificFeatures: true },
  { id: 'hark', label: 'Hark', homeUrl: 'https://hark.com', cookieDomain: '.hark.com', museSpecificFeatures: false },
  { id: 'custom', label: '自定义站点', homeUrl: 'https://example.com', cookieDomain: '', museSpecificFeatures: false },
];

export const PLATFORM_LABEL: Record<AccountPlatform, string> = {
  muse: 'Muse',
  hark: 'Hark',
  custom: '自定义',
};

export function accountPlatform(account: Pick<Account, 'platform' | 'url'>): AccountPlatform {
  if (account.platform === 'hark' || account.platform === 'muse' || account.platform === 'custom') return account.platform;
  try {
    const host = new URL(account.url).hostname.toLowerCase();
    if (host === 'hark.com' || host.endsWith('.hark.com')) return 'hark';
  } catch { /* default below */ }
  return 'muse';
}

export interface ScheduledTask {
  title: string;
  timeText: string;
  frequency?: string;
}

export interface SharedExtension {
  id: string;
  kind: 'skill' | 'mcp';
  name: string;
  description: string;
  mcpUrl?: string;
  mcpTransport?: 'streamable-http' | 'sse' | 'stdio';
  mcpAuth?: 'oauth' | 'api-key' | 'none';
  mcpCommand?: string;
  skillContent?: string;
  installedAccountIds: string[];
  sourceAccountId?: string;
  createdAt: number;
  updatedAt: number;
}

export type SharedExtensionDraft = Omit<
  SharedExtension,
  'id' | 'createdAt' | 'updatedAt'
>;

export interface Account {
  id: string;
  platform?: AccountPlatform;
  name: string;
  url: string;
  color: AccentColorKey;
  avatarText: string;
  avatarUrl?: string;
  accentHexLight?: string;
  accentHexDark?: string;
  scheduledTasks?: ScheduledTask[];
  customName?: boolean;
  customAvatar?: boolean;
  note: string;
  pinned: boolean;
  proxyUrl: string;
  zoomFactor: number;
  muted: boolean;
  cooldownUntil?: number | null;
  cooldownLabel?: string;
  createdAt: number;
}

export type AccountDraft = Omit<Account, 'id' | 'createdAt'>;

export interface AccountTab {
  id: string;
  title: string;
  url: string;
  loading: boolean;
}

export interface AccountRuntimeState {
  status: 'sleeping' | 'loading' | 'active' | 'error';
  currentUrl: string;
  pageTitle: string;
  canGoBack: boolean;
  canGoForward: boolean;
  hasUnread: boolean;
  lastActiveAt: number;
  tabs: AccountTab[];
  activeTabId: string | null;
  memoryMB?: number;
  authExpired: boolean;
  profileSyncing?: boolean;
  errorMessage?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  defaultUrl: string;
  globalProxyUrl: string;
  autoHibernateMinutes: number;
  minimizeToTray: boolean;
  globalShortcut: string;
  muteNotifications: boolean;
  autoCheckUpdates: boolean;
  enableMica: boolean;
  pinHash: string;
  autoLockMinutes: number;
  preloadAccounts: boolean;
  dynamicAccent: boolean;
  maxActiveAccounts?: number;
  onlyKeepCurrentAlive?: boolean;
}

export interface SplitState {
  enabled: boolean;
  primaryId: string | null;
  secondaryId: string | null;
  focusedPane: 'primary' | 'secondary';
  ratio: number;
}

export interface StageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DownloadItem {
  id: string;
  accountId: string;
  filename: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export interface AppSnapshot {
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  settings: AppSettings;
  extensions: SharedExtension[];
  activeAccountId: string | null;
  split: SplitState;
  resolvedTheme: 'light' | 'dark';
  isMaximized: boolean;
  isAlwaysOnTop: boolean;
  isLocked: boolean;
  micaActive: boolean;
  isMiniMode: boolean;
  appVersion: string;
}

export interface ProxyTestResult {
  ok: boolean;
  latencyMs?: number;
  ip?: string;
  region?: string;
  error?: string;
}

export interface UpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  downloadPercent?: number;
  bytesPerSecond?: number;
  canAutoInstall: boolean;
  errorMessage?: string;
  checkedAt?: number;
}

export type AcceleratorCommand =
  | { type: 'switch-index'; index: number }
  | { type: 'cycle-account'; delta: 1 | -1 }
  | { type: 'command-palette' }
  | { type: 'find' }
  | { type: 'toggle-split' }
  | { type: 'reload' }
  | { type: 'zoom'; mode: 'in' | 'out' | 'reset' }
  | { type: 'new-account' }
  | { type: 'open-settings' }
  | { type: 'new-tab' }
  | { type: 'close-tab' }
  | { type: 'lock-app' }
  | { type: 'toggle-mini' };

export interface ContextActionEvent {
  action: 'edit' | 'new-account' | 'open-settings' | 'check-updates';
  accountId?: string;
}

export interface MuseDeskAPI {
  getInitialSnapshot: () => Promise<AppSnapshot>;
  createAccount: (draft: AccountDraft) => Promise<Account>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  reorderAccounts: (orderedIds: string[]) => Promise<void>;
  activateAccount: (id: string, pane?: 'primary' | 'secondary') => Promise<void>;
  hibernateAccount: (id: string) => Promise<void>;
  hibernateInactive: () => Promise<void>;
  clearAccountSession: (id: string) => Promise<void>;
  syncAccountProfile: (accountId: string) => Promise<{ name?: string; avatarUrl?: string } | null>;
  importAccountCookies: (accountId: string, cookieHeader: string) => Promise<{ ok: boolean; count?: number; error?: string }>;

  setSplitEnabled: (enabled: boolean, secondaryId?: string | null) => Promise<void>;
  setFocusedPane: (pane: 'primary' | 'secondary') => Promise<void>;
  setSplitRatio: (ratio: number) => Promise<void>;

  setStageBounds: (bounds: StageBounds) => void;
  setOverlayVisible: (visible: boolean) => void;
  captureStageSnapshot: () => Promise<string | null>;

  createTab: (accountId?: string, url?: string) => Promise<void>;
  switchTab: (accountId: string, tabId: string) => Promise<void>;
  closeTab: (accountId: string, tabId: string) => Promise<void>;

  toggleAlwaysOnTop: () => Promise<boolean>;
  toggleMiniMode: () => Promise<boolean>;
  popOutAccount: (accountId: string) => Promise<void>;
  setAccountCooldown: (accountId: string, minutes: number | null, label?: string) => Promise<void>;

  theaterExtractLastReply: (accountId: string) => Promise<string | null>;
  theaterSendText: (accountId: string, text: string, autoSend: boolean) => Promise<boolean>;
  theaterNewSideChat: (accountId: string) => Promise<boolean>;

  addExtension: (draft: SharedExtensionDraft) => Promise<SharedExtension>;
  updateExtension: (id: string, patch: Partial<SharedExtension>) => Promise<void>;
  deleteExtension: (id: string) => Promise<void>;
  auditAccountExtensions: (accountId: string) => Promise<boolean>;
  importExtensionsFromReply: (
    accountId: string
  ) => Promise<{ ok: boolean; imported: number; error?: string }>;
  syncExtensionToAccount: (
    extensionId: string,
    targetAccountId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  syncAllExtensionsToAccount: (
    targetAccountId: string,
    kind?: 'all' | 'mcp' | 'skill'
  ) => Promise<{ ok: boolean; count: number; error?: string }>;

  testProxy: (proxyUrl: string) => Promise<ProxyTestResult>;

  setPin: (pin: string) => Promise<void>;
  clearPin: () => Promise<void>;
  lockApp: () => void;
  unlockApp: (pin: string) => Promise<boolean>;

  backupEnvironment: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  restoreEnvironment: () => Promise<{ ok: boolean; error?: string }>;

  goBack: (accountId?: string) => void;
  goForward: (accountId?: string) => void;
  reload: (accountId?: string, ignoreCache?: boolean) => void;
  navigate: (url: string, accountId?: string) => void;
  setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) => void;
  toggleMute: (accountId?: string) => void;
  openDevTools: (accountId?: string) => void;

  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) => void;
  stopFindInPage: () => void;

  updateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  exportConfig: () => Promise<string>;
  importConfig: (jsonText: string) => Promise<{ ok: boolean; count?: number; error?: string }>;
  exportEncryptedConfig: (password: string) => Promise<string>;
  importEncryptedConfig: (jsonText: string, password: string) => Promise<{ ok: boolean; count?: number; error?: string }>;

  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => void;
  openReleasesPage: (url?: string) => void;

  showAccountContextMenu: (accountId: string) => void;
  openDownloadFile: (savePath: string) => void;
  showDownloadInFolder: (savePath: string) => void;

  windowMinimize: () => void;
  windowToggleMaximize: () => void;
  windowClose: () => void;

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) => () => void;
  onDownloadUpdated: (cb: (item: DownloadItem) => void) => () => void;
  onAccelerator: (cb: (cmd: AcceleratorCommand) => void) => () => void;
  onContextAction: (cb: (evt: ContextActionEvent) => void) => () => void;
  onFindResult: (cb: (res: { activeMatchOrdinal: number; matches: number }) => void) => () => void;
  onUpdateState: (cb: (state: UpdateState) => void) => () => void;
}

declare global {
  interface Window {
    museDesk: MuseDeskAPI;
  }
}
