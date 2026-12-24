import { contextBridge, ipcRenderer } from 'electron';
import type { PromptTemplate } from '../src/lib/features';
import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AppSettings,
  AppSnapshot,
  ContextActionEvent,
  GoogleBlockEvent,
  DownloadItem,
  ImChannelDraft,
  MuseDeskAPI,
  NoteDraft,
  NoteItem,
  SharedExtension,
  SharedExtensionDraft,
  StageBounds,
  UpdateState,
} from '../src/types';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: MuseDeskAPI = {
  getInitialSnapshot: () => ipcRenderer.invoke('app:get-snapshot'),
  createAccount: (draft: AccountDraft) => ipcRenderer.invoke('account:create', draft),
  updateAccount: (id: string, patch: Partial<Account>) =>
    ipcRenderer.invoke('account:update', id, patch),
  deleteAccount: (id: string) => ipcRenderer.invoke('account:delete', id),
  reorderAccounts: (orderedIds: string[]) =>
    ipcRenderer.invoke('account:reorder', orderedIds),
  activateAccount: (id: string, pane?: 'primary' | 'secondary') =>
    ipcRenderer.invoke('account:activate', id, pane),
  hibernateAccount: (id: string) => ipcRenderer.invoke('account:hibernate', id),
  hibernateInactive: () => ipcRenderer.invoke('account:hibernate-inactive'),
  clearAccountSession: (id: string) => ipcRenderer.invoke('account:clear-session', id),
  syncAccountProfile: (accountId: string, resetCustom?: boolean) =>
    ipcRenderer.invoke('account:sync-profile', accountId, resetCustom),
  importAccountCookies: (accountId: string, cookieText: string) =>
    ipcRenderer.invoke('account:import-cookies', accountId, cookieText),
  checkAllLoginStatus: () => ipcRenderer.invoke('account:check-login-status'),
  refreshQuota: (accountId: string) =>
    ipcRenderer.invoke('account:refresh-quota', accountId),
  repairLogin: (accountId: string) =>
    ipcRenderer.invoke('account:repair-login', accountId),
  addNote: (draft: NoteDraft) => ipcRenderer.invoke('notes:add', draft),
  updateNote: (id: string, patch: Partial<NoteItem>) =>
    ipcRenderer.invoke('notes:update', id, patch),
  deleteNote: (id: string) => ipcRenderer.invoke('notes:delete', id),
  getStorageUsage: () => ipcRenderer.invoke('storage:usage'),
  clearCache: () => ipcRenderer.invoke('storage:clear-cache'),
  fetchProxySubscription: (url: string) =>
    ipcRenderer.invoke('proxy:fetch-subscription', url),
  webdavTest: () => ipcRenderer.invoke('webdav:test'),
  syncNow: (syncPassword: string) => ipcRenderer.invoke('sync:now', syncPassword),
  webdavSyncUp: (syncPassword: string, force?: boolean) => ipcRenderer.invoke('webdav:sync-up', syncPassword, force),
  webdavSyncDown: (syncPassword: string, force?: boolean) =>
    ipcRenderer.invoke('webdav:sync-down', syncPassword, force),
  savePrompts: (prompts: PromptTemplate[]) => ipcRenderer.invoke('prompts:save', prompts),

  setSplitEnabled: (enabled: boolean, secondaryId?: string | null) =>
    ipcRenderer.invoke('split:set-enabled', enabled, secondaryId),
  setFocusedPane: (pane: 'primary' | 'secondary') =>
    ipcRenderer.invoke('split:set-focused-pane', pane),
  setSplitRatio: (ratio: number) => ipcRenderer.invoke('split:set-ratio', ratio),

  setStageBounds: (bounds: StageBounds) => ipcRenderer.send('stage:set-bounds', bounds),
  setOverlayVisible: (visible: boolean) =>
    ipcRenderer.send('stage:set-overlay-visible', visible),
  captureStageSnapshot: () => ipcRenderer.invoke('stage:capture-snapshot'),

  createTab: (accountId?: string, url?: string) =>
    ipcRenderer.invoke('tab:create', accountId, url),
  switchTab: (accountId: string, tabId: string) =>
    ipcRenderer.invoke('tab:switch', accountId, tabId),
  closeTab: (accountId: string, tabId: string) =>
    ipcRenderer.invoke('tab:close', accountId, tabId),

  toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
  toggleMiniMode: () => ipcRenderer.invoke('window:toggle-mini'),
  popOutAccount: (accountId: string) => ipcRenderer.invoke('account:popout', accountId),
  setAccountCooldown: (accountId: string, minutes: number | null, label?: string) =>
    ipcRenderer.invoke('account:set-cooldown', accountId, minutes, label),

  theaterExtractLastReply: (accountId: string) =>
    ipcRenderer.invoke('theater:extract-reply', accountId),
  theaterSendText: (accountId: string, text: string, autoSend: boolean) =>
    ipcRenderer.invoke('theater:send-text', accountId, text, autoSend),
  theaterNewSideChat: (accountId: string) =>
    ipcRenderer.invoke('theater:new-side-chat', accountId),

  addExtension: (draft: SharedExtensionDraft) =>
    ipcRenderer.invoke('extensions:add', draft),
  updateExtension: (id: string, patch: Partial<SharedExtension>) =>
    ipcRenderer.invoke('extensions:update', id, patch),
  deleteExtension: (id: string) => ipcRenderer.invoke('extensions:delete', id),
  auditAccountExtensions: (accountId: string) =>
    ipcRenderer.invoke('extensions:audit', accountId),
  importExtensionsFromReply: (accountId: string) =>
    ipcRenderer.invoke('extensions:import-reply', accountId),
  syncExtensionToAccount: (extensionId: string, targetAccountId: string) =>
    ipcRenderer.invoke('extensions:sync', extensionId, targetAccountId),
  syncAllExtensionsToAccount: (
    targetAccountId: string,
    kind?: 'all' | 'mcp' | 'skill'
  ) => ipcRenderer.invoke('extensions:sync-all', targetAccountId, kind),

  testProxy: (proxyUrl: string, relayUrl?: string, skipSystemProxy?: boolean) => ipcRenderer.invoke('proxy:test', proxyUrl, relayUrl, skipSystemProxy),

  setPin: (pin: string, currentPin?: string) =>
    ipcRenderer.invoke('privacy:set-pin', pin, currentPin) as Promise<{ ok: boolean; error?: string }>,
  clearPin: (currentPin?: string) =>
    ipcRenderer.invoke('privacy:clear-pin', currentPin) as Promise<{ ok: boolean; error?: string }>,
  lockApp: () => ipcRenderer.send('privacy:lock'),
  unlockApp: (pin: string) => ipcRenderer.invoke('privacy:unlock', pin),

  backupEnvironment: () => ipcRenderer.invoke('env:backup'),
  restoreEnvironment: () => ipcRenderer.invoke('env:restore'),

  goBack: (accountId?: string) => ipcRenderer.send('nav:back', accountId),
  goForward: (accountId?: string) => ipcRenderer.send('nav:forward', accountId),
  reload: (accountId?: string, ignoreCache = false) =>
    ipcRenderer.send('nav:reload', accountId, ignoreCache),
  navigate: (url: string, accountId?: string) =>
    ipcRenderer.send('nav:goto', url, accountId),
  setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) =>
    ipcRenderer.send('view:zoom', mode, accountId),
  toggleMute: (accountId?: string) => ipcRenderer.send('view:toggle-mute', accountId),
  openDevTools: (accountId?: string) => ipcRenderer.send('view:devtools', accountId),

  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) =>
    ipcRenderer.send('view:find', text, options),
  stopFindInPage: () => ipcRenderer.send('view:stop-find'),

  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', patch),
  exportConfig: () => ipcRenderer.invoke('config:export'),
  importConfig: (jsonText: string, password?: string) =>
    ipcRenderer.invoke('config:import', jsonText, password ?? ''),
  exportEncryptedConfig: (password: string) =>
    ipcRenderer.invoke('config:export-encrypted', password),
  importEncryptedConfig: (jsonText: string, password: string) =>
    ipcRenderer.invoke('config:import-encrypted', jsonText, password),
  importMaamConfig: (fileText: string, password: string) =>
    ipcRenderer.invoke('config:import-maam', fileText, password),

  getUpdateState: () => ipcRenderer.invoke('update:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.send('update:install'),
  openReleasesPage: (url?: string) => ipcRenderer.send('update:open-releases', url),

  showAccountContextMenu: (accountId: string) =>
    ipcRenderer.send('context:account', accountId),
  openDownloadFile: (savePath: string) => ipcRenderer.send('download:open', savePath),
  showDownloadInFolder: (savePath: string) => ipcRenderer.send('download:show', savePath),

  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  windowClose: () => ipcRenderer.send('window:close'),

  extractPage: (accountId?: string) => ipcRenderer.invoke('toolbox:extract-page', accountId),
  captureAccountPng: (accountId?: string) => ipcRenderer.invoke('toolbox:capture-png', accountId),
  saveTextFile: (defaultName: string, content: string) =>
    ipcRenderer.invoke('toolbox:save-text', defaultName, content),
  pingHosts: (hosts: string[]) => ipcRenderer.invoke('toolbox:ping-hosts', hosts),
  accountStorage: () => ipcRenderer.invoke('toolbox:account-storage'),
  clearAccountCache: (accountId: string) =>
    ipcRenderer.invoke('toolbox:clear-account-cache', accountId),
  getAutoStart: () => ipcRenderer.invoke('toolbox:get-auto-start'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('toolbox:set-auto-start', enabled),
  openExternal: (url: string) => ipcRenderer.send('toolbox:open-external', url),
  clipboardWrite: (text: string) => ipcRenderer.send('toolbox:clipboard-write', text),
  autoBackupNow: () => ipcRenderer.invoke('toolbox:auto-backup-now'),
  listAutoBackups: () => ipcRenderer.invoke('toolbox:list-auto-backups'),
  restoreAutoBackup: (path: string) => ipcRenderer.invoke('toolbox:restore-auto-backup', path),

  getBrowserBridgeStatus: () => ipcRenderer.invoke('bridge:status'),
  updateBrowserBridge: (patch: { enabled?: boolean; port?: number }) =>
    ipcRenderer.invoke('bridge:update', patch),
  ensureBrowserBridgeKey: () => ipcRenderer.invoke('bridge:ensure-key'),
  regenerateBrowserBridgeKey: () => ipcRenderer.invoke('bridge:regenerate-key'),
  prepareBrowserExtension: () => ipcRenderer.invoke('bridge:prepare-extension'),
  openBrowserExtensionDir: () => ipcRenderer.invoke('bridge:open-extension-dir'),
  listImChannels: () => ipcRenderer.invoke('im:list'),
  addImChannel: (draft: ImChannelDraft) => ipcRenderer.invoke('im:add', draft),
  updateImChannel: (
    id: string,
    patch: Partial<ImChannelDraft> & {
      clearWechatBotToken?: boolean;
      clearQqClientSecret?: boolean;
    }
  ) => ipcRenderer.invoke('im:update', id, patch),
  removeImChannel: (id: string) => ipcRenderer.invoke('im:remove', id),

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) =>
    subscribe<AppSnapshot>('app:snapshot', cb),
  onDownloadUpdated: (cb: (item: DownloadItem) => void) =>
    subscribe<DownloadItem>('download:updated', cb),
  onAccelerator: (cb: (cmd: AcceleratorCommand) => void) =>
    subscribe<AcceleratorCommand>('app:accelerator', cb),
  onContextAction: (cb: (evt: ContextActionEvent) => void) =>
    subscribe<ContextActionEvent>('context:action', cb),
  onFindResult: (cb: (res: { activeMatchOrdinal: number; matches: number }) => void) =>
    subscribe<{ activeMatchOrdinal: number; matches: number }>('find:result', cb),
  onUpdateState: (cb: (state: UpdateState) => void) =>
    subscribe<UpdateState>('update:state', cb),
  onGoogleLoginBlocked: (cb: (evt: GoogleBlockEvent) => void) =>
    subscribe<GoogleBlockEvent>('auth:google-blocked', cb),
};

contextBridge.exposeInMainWorld('museDesk', api);
