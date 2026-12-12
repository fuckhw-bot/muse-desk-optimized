import { app } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { accountPlatform } from '../src/types';
import { checkPersistedConfig } from '../src/lib/parsers';
import type { PromptTemplate } from '../src/lib/features';
import {
  normalizeKeepAliveLevel,
  sanitizeSession,
  type SessionState,
} from '../src/lib/keepAlive';
import { mergeSyncPayload, type SyncAccount, type SyncPayload } from '../src/lib/syncPayload';
import type {
  Account,
  AccountDraft,
  AppSettings,
  NoteDraft,
  NoteItem,
  SharedExtension,
  SharedExtensionDraft,
  SplitState,
  WindowBounds,
} from '../src/types';

export interface PersistedConfig {
  version: number;
  accounts: Account[];
  settings: AppSettings;
  extensions: SharedExtension[];
  notes: NoteItem[];
  prompts: PromptTemplate[];
  /** Last local change to syncable data (accounts/notes/prompts/settings). */
  dataUpdatedAt: number;
  activeAccountId: string | null;
  /** Local-only login-state sync bookkeeping (hash + change time per
   *  account; never exported, contains no cookie values). */
  sessionMeta?: Record<string, { updatedAt: number; hash: string }>;
  split: SplitState;
  windowBounds: WindowBounds;
  /** Local-only session restore state; never exported/synced. */
  session: SessionState;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  sidebarCollapsed: false,
  defaultUrl: 'https://muse.ai',
  globalProxyUrl: '',
  autoHibernateMinutes: 30,
  minimizeToTray: true,
  keepAliveLevel: 'standard',
  minimizeButtonToTray: false,
  restoreSession: true,
  globalShortcut: 'Alt+Shift+M',
  muteNotifications: false,
  autoCheckUpdates: true,
  enableMica: true,
  pinHash: '',
  autoLockMinutes: 0,
  preloadAccounts: true,
  dynamicAccent: true,
  maxActiveAccounts: 6,
  onlyKeepCurrentAlive: false,
  uiFontScale: 1,
  minimalCache: true,
  hideDiscoverTheater: false,
  hideDiscoverSkills: false,
  webdavUrl: '',
  webdavHost: 'yuanyiwei.top',
  webdavPort: 5005,
  webdavHttps: false,
  webdavPath: '/',
  webdavUser: '',
  webdavPassword: '',
  webdavPasswordEnc: '',
  syncPasswordEnc: '',
  webdavAutoSync: false,
  syncMode: 'webdav',
  nasServiceUrl: 'http://yuanyiwei.top:18787',
  nasTokenEnc: '',
  lastSyncAt: 0,
  lastSyncError: '',
  syncLoginStateEnabled: true,
  lastSyncNotice: '',
};

export const DEFAULT_SPLIT: SplitState = {
  enabled: false,
  primaryId: null,
  secondaryId: null,
  focusedPane: 'primary',
  ratio: 0.5,
};

function createStarterAccounts(): Account[] {
  const now = Date.now();
  return [
    {
      id: crypto.randomUUID(),
      platform: 'muse',
      name: 'Muse 1',
      url: 'https://muse.ai',
      color: 'sage',
      avatarText: '1',
      note: '',
      pinned: true,
      proxyUrl: '',
      zoomFactor: 1,
      muted: false,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      platform: 'muse',
      name: 'Muse 2',
      url: 'https://muse.ai',
      color: 'amber',
      avatarText: '2',
      note: '',
      pinned: false,
      proxyUrl: '',
      zoomFactor: 1,
      muted: false,
      createdAt: now + 1,
    },
  ];
}

export class ConfigStore {
  private filePath: string;
  private data: PersistedConfig;

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'musedesk-config.json');
    this.data = this.load();
  }

  private load(): PersistedConfig {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const check = checkPersistedConfig(raw);
        if (!check.ok) throw new Error(`config corrupt: ${check.reason}`);
        const parsed = check.parsed as Partial<PersistedConfig>;
        const accounts = (Array.isArray(parsed.accounts) ? parsed.accounts : []).map(
          (a) => ({ ...a, platform: accountPlatform(a) })
        );
        const settings: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
          keepAliveLevel: normalizeKeepAliveLevel(
            parsed.settings?.keepAliveLevel
          ),
        };
        const extensions: SharedExtension[] = Array.isArray(parsed.extensions)
          ? parsed.extensions
          : [];
        const notes: NoteItem[] = Array.isArray(parsed.notes) ? parsed.notes : [];
        const prompts: PromptTemplate[] = Array.isArray(parsed.prompts)
          ? parsed.prompts.filter(
              (x) => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.body === 'string'
            )
          : [];
        const split: SplitState = { ...DEFAULT_SPLIT, ...(parsed.split ?? {}) };
        const windowBounds: WindowBounds = {
          width: 1320,
          height: 840,
          ...(parsed.windowBounds ?? {}),
        };
        const activeAccountId =
          parsed.activeAccountId && accounts.some((a) => a.id === parsed.activeAccountId)
            ? parsed.activeAccountId
            : (accounts[0]?.id ?? null);
        return {
          version: 1,
          accounts,
          settings,
          session: sanitizeSession(
            (parsed as Partial<PersistedConfig>).session,
            new Set(accounts.map((a) => a.id))
          ),
          extensions,
          notes,
          prompts,
          dataUpdatedAt: typeof parsed.dataUpdatedAt === 'number' ? parsed.dataUpdatedAt : 0,
          sessionMeta: parsed.sessionMeta && typeof parsed.sessionMeta === 'object'
            ? parsed.sessionMeta : {},
          activeAccountId,
          split,
          windowBounds,
        };
      }
    } catch {
      // Preserve the corrupt file for recovery instead of silently wiping it.
      try {
        if (fs.existsSync(this.filePath)) {
          fs.renameSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}`);
        }
      } catch { /* ignore */ }
    }

    const starter = createStarterAccounts();
    const initial: PersistedConfig = {
      version: 1,
      accounts: starter,
      settings: { ...DEFAULT_SETTINGS },
      extensions: [],
      notes: [],
      prompts: [],
      dataUpdatedAt: Date.now(),
      activeAccountId: starter[0].id,
      split: { ...DEFAULT_SPLIT, primaryId: starter[0].id, secondaryId: starter[1].id },
      windowBounds: { width: 1320, height: 840 },
      session: { openAccountIds: [], tabs: {}, savedAt: 0 },
    };
    this.persist(initial);
    return initial;
  }

  /** Mark syncable data changed (drives WebDAV conflict/auto-sync). */
  touchData(): void {
    this.data.dataUpdatedAt = Date.now();
  }

  private persist(target: PersistedConfig = this.data): void {
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('Failed to persist MuseDesk config:', err);
    }
  }

  getAll(): PersistedConfig {
    return this.data;
  }

  getAccounts(): Account[] {
    return this.data.accounts;
  }

  getAccount(id: string): Account | undefined {
    return this.data.accounts.find((a) => a.id === id);
  }

  createAccount(draft: AccountDraft): Account {
    this.touchData();
    const account: Account = {
      ...draft,
      platform: accountPlatform(draft),
      id: crypto.randomUUID(),
      createdAt: Date.now(),
    };
    this.data.accounts = [...this.data.accounts, account];
    this.persist();
    return account;
  }

  updateAccount(id: string, patch: Partial<Account>): Account | undefined {
    this.touchData();
    let updated: Account | undefined;
    this.data.accounts = this.data.accounts.map((a) => {
      if (a.id !== id) return a;
      updated = { ...a, ...patch, platform: accountPlatform({ ...a, ...patch }), id: a.id, createdAt: a.createdAt };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  deleteAccount(id: string): boolean {
    this.touchData();
    const prevLen = this.data.accounts.length;
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    if (this.data.accounts.length === prevLen) return false;

    if (this.data.activeAccountId === id) {
      this.data.activeAccountId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.primaryId === id) {
      this.data.split.primaryId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.secondaryId === id) {
      this.data.split.secondaryId =
        this.data.accounts.find((a) => a.id !== this.data.split.primaryId)?.id ?? null;
      if (!this.data.split.secondaryId) {
        this.data.split.enabled = false;
      }
    }
    this.data.extensions = (this.data.extensions ?? []).map((ext) => ({
      ...ext,
      installedAccountIds: ext.installedAccountIds.filter((aid) => aid !== id),
    }));
    if (this.data.sessionMeta) delete this.data.sessionMeta[id];
    if (this.data.session) {
      this.data.session.openAccountIds =
        this.data.session.openAccountIds.filter((aid) => aid !== id);
      delete this.data.session.tabs[id];
    }
    this.persist();
    return true;
  }

  reorderAccounts(orderedIds: string[]): void {
    this.touchData();
    const map = new Map(this.data.accounts.map((a) => [a.id, a]));
    const reordered: Account[] = [];
    for (const id of orderedIds) {
      const item = map.get(id);
      if (item) {
        reordered.push(item);
        map.delete(id);
      }
    }
    for (const remaining of map.values()) {
      reordered.push(remaining);
    }
    this.data.accounts = reordered;
    this.persist();
  }

  setActiveAccountId(id: string | null): void {
    this.data.activeAccountId = id;
    this.persist();
  }

  getSettings(): AppSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const bookkeepingOnly = Object.keys(patch).every((k) =>
      ['lastSyncAt', 'lastSyncError', 'lastSyncNotice', 'webdavPasswordEnc', 'syncPasswordEnc', 'nasTokenEnc',
       'webdavPassword', 'hasWebdavPassword', 'hasSyncPassword'].includes(k)
    );
    if (!bookkeepingOnly) this.touchData();
    const { hasWebdavPassword: _h1, hasSyncPassword: _h2, hasNasToken: _h3, ...clean } = patch;
    this.data.settings = { ...this.data.settings, ...clean };
    this.persist();
    return this.data.settings;
  }

  getSplit(): SplitState {
    return this.data.split;
  }

  updateSplit(patch: Partial<SplitState>): SplitState {
    const nextRatio =
      typeof patch.ratio === 'number'
        ? Math.min(0.75, Math.max(0.25, patch.ratio))
        : this.data.split.ratio;
    this.data.split = { ...this.data.split, ...patch, ratio: nextRatio };
    this.persist();
    return this.data.split;
  }

  getWindowBounds(): WindowBounds {
    return this.data.windowBounds;
  }

  setWindowBounds(bounds: WindowBounds): void {
    this.data.windowBounds = bounds;
    this.persist();
  }

  getSession(): SessionState {
    return this.data.session ?? { openAccountIds: [], tabs: {}, savedAt: 0 };
  }

  /** Session is local bookkeeping: no touchData (never triggers sync). */
  setSession(session: SessionState): void {
    this.data.session = sanitizeSession(
      session,
      new Set(this.data.accounts.map((a) => a.id))
    );
    this.persist();
  }

  exportConfig(): string {
    const {
      webdavPassword: _s1, webdavPasswordEnc: _s2, syncPasswordEnc: _s3, nasTokenEnc: _s6,
      hasWebdavPassword: _s4, hasSyncPassword: _s5, hasNasToken: _s7, ...safeSettings
    } = this.data.settings;
    return JSON.stringify(
      {
        version: 1,
        accounts: this.data.accounts,
        settings: safeSettings,
        extensions: this.data.extensions ?? [],
        notes: this.data.notes ?? [],
        prompts: this.data.prompts ?? [],
      },
      null,
      2
    );
  }

  getNotes(): NoteItem[] {
    return this.data.notes ?? [];
  }

  addNote(draft: NoteDraft): NoteItem {
    this.touchData();
    const now = Date.now();
    const note: NoteItem = {
      title: draft.title ?? '',
      body: draft.body ?? '',
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      pinned: Boolean(draft.pinned),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.data.notes = [note, ...(this.data.notes ?? [])];
    this.persist();
    return note;
  }

  updateNote(id: string, patch: Partial<NoteItem>): NoteItem | undefined {
    this.touchData();
    let updated: NoteItem | undefined;
    this.data.notes = (this.data.notes ?? []).map((n) => {
      if (n.id !== id) return n;
      updated = { ...n, ...patch, id: n.id, createdAt: n.createdAt, updatedAt: Date.now() };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  deleteNote(id: string): boolean {
    this.touchData();
    const prev = this.data.notes?.length ?? 0;
    this.data.notes = (this.data.notes ?? []).filter((n) => n.id !== id);
    if (this.data.notes.length === prev) return false;
    this.persist();
    return true;
  }

  getExtensions(): SharedExtension[] {
    return this.data.extensions ?? [];
  }

  getExtension(id: string): SharedExtension | undefined {
    return (this.data.extensions ?? []).find((e) => e.id === id);
  }

  addExtension(draft: SharedExtensionDraft): SharedExtension {
    const now = Date.now();
    const ext: SharedExtension = {
      ...draft,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.data.extensions = [...(this.data.extensions ?? []), ext];
    this.persist();
    return ext;
  }

  updateExtension(
    id: string,
    patch: Partial<SharedExtension>
  ): SharedExtension | undefined {
    let updated: SharedExtension | undefined;
    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      if (ext.id !== id) return ext;
      updated = {
        ...ext,
        ...patch,
        id: ext.id,
        createdAt: ext.createdAt,
        updatedAt: Date.now(),
      };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  deleteExtension(id: string): boolean {
    const prev = this.data.extensions?.length ?? 0;
    this.data.extensions = (this.data.extensions ?? []).filter((e) => e.id !== id);
    if (this.data.extensions.length === prev) return false;
    this.persist();
    return true;
  }

  upsertExtensionsFromAudit(
    accountId: string,
    items: SharedExtensionDraft[]
  ): number {
    if (items.length === 0) return 0;
    const current = [...(this.data.extensions ?? [])];
    const now = Date.now();
    let count = 0;

    for (const draft of items) {
      const idx = current.findIndex(
        (e) =>
          e.kind === draft.kind &&
          e.name.trim().toLowerCase() === draft.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        const existing = current[idx];
        const mergedIds = Array.from(
          new Set([...existing.installedAccountIds, accountId])
        );
        current[idx] = {
          ...existing,
          description: draft.description || existing.description,
          mcpUrl: draft.mcpUrl || existing.mcpUrl,
          mcpTransport: draft.mcpTransport || existing.mcpTransport,
          mcpAuth: draft.mcpAuth || existing.mcpAuth,
          mcpCommand: draft.mcpCommand || existing.mcpCommand,
          skillContent: draft.skillContent || existing.skillContent,
          installedAccountIds: mergedIds,
          updatedAt: now,
        };
      } else {
        current.push({
          ...draft,
          id: crypto.randomUUID(),
          installedAccountIds: [accountId],
          sourceAccountId: accountId,
          createdAt: now,
          updatedAt: now,
        });
      }
      count += 1;
    }

    this.data.extensions = current;
    this.persist();
    return count;
  }

  getPrompts(): PromptTemplate[] {
    return this.data.prompts ?? [];
  }

  savePrompts(prompts: PromptTemplate[]): void {
    this.data.prompts = prompts.filter(
      (x) => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.body === 'string'
    );
    this.touchData();
    this.persist();
  }

  getDataUpdatedAt(): number {
    return this.data.dataUpdatedAt ?? 0;
  }

  /** Merge a decrypted WebDAV sync payload by id (never deletes local). */
  applySyncPayload(payload: SyncPayload): { added: number; updated: number; count: number } {
    const colors: Account['color'][] = ['sage', 'sky', 'iris', 'amber', 'rose', 'plum', 'coral', 'slate'];
    const merged = mergeSyncPayload(
      { accounts: this.data.accounts, prompts: this.getPrompts(), notes: this.getNotes() },
      payload,
      (sync: SyncAccount) => ({
        id: sync.id,
        platform: accountPlatform({ platform: sync.platform as Account['platform'], url: sync.url }),
        name: sync.name,
        url: sync.url,
        color: colors[this.data.accounts.length % colors.length],
        avatarText: sync.name.slice(0, 1).toUpperCase() || '?',
        note: sync.note,
        pinned: sync.pinned,
        proxyUrl: '',
        zoomFactor: 1,
        muted: false,
        tags: [...sync.tags],
        syncLoginState: Boolean(sync.syncLoginState),
        createdAt: Date.now(),
      })
    );
    this.data.accounts = merged.accounts;
    this.data.prompts = merged.prompts;
    this.data.notes = merged.notes;
    if (Object.keys(merged.settingsPatch).length > 0) {
      this.data.settings = { ...this.data.settings, ...merged.settingsPatch };
    }
    if (!this.data.activeAccountId || !merged.accounts.some((a) => a.id === this.data.activeAccountId)) {
      this.data.activeAccountId = merged.accounts[0]?.id ?? null;
    }
    this.touchData();
    this.persist();
    return { added: merged.addedAccounts, updated: merged.updatedAccounts, count: merged.accounts.length };
  }

  getSessionMeta(id: string): { updatedAt: number; hash: string } | undefined {
    return this.data.sessionMeta?.[id];
  }

  setSessionMeta(id: string, meta: { updatedAt: number; hash: string } | null): void {
    if (!this.data.sessionMeta) this.data.sessionMeta = {};
    if (meta) this.data.sessionMeta[id] = meta;
    else delete this.data.sessionMeta[id];
    this.persist();
  }

  importConfig(jsonText: string): { ok: boolean; count?: number; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as {
        accounts?: Partial<Account>[];
        settings?: Partial<AppSettings>;
        extensions?: SharedExtension[];
        notes?: NoteItem[];
      };
      if (!Array.isArray(parsed.accounts)) {
        return { ok: false, error: '配置文件中缺少 accounts 数组' };
      }
      const imported: Account[] = parsed.accounts.map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID(),
        platform: accountPlatform({
          platform: item.platform,
          url: typeof item.url === 'string' ? item.url : '',
        }),
        name: typeof item.name === 'string' && item.name ? item.name : `Muse ${idx + 1}`,
        url: typeof item.url === 'string' && item.url ? item.url : DEFAULT_SETTINGS.defaultUrl,
        color: (item.color as Account['color']) ?? 'sage',
        avatarText:
          typeof item.avatarText === 'string' && item.avatarText
            ? item.avatarText.slice(0, 2)
            : String(idx + 1),
        avatarUrl: typeof item.avatarUrl === 'string' ? item.avatarUrl : undefined,
        accentHexLight:
          typeof item.accentHexLight === 'string' ? item.accentHexLight : undefined,
        accentHexDark:
          typeof item.accentHexDark === 'string' ? item.accentHexDark : undefined,
        scheduledTasks: Array.isArray(item.scheduledTasks)
          ? item.scheduledTasks
          : undefined,
        customName: Boolean(item.customName),
        customAvatar: Boolean(item.customAvatar),
        profileNameConfidence:
          typeof item.profileNameConfidence === 'number' &&
          Number.isFinite(item.profileNameConfidence)
            ? Math.max(0, Math.min(100, item.profileNameConfidence))
            : undefined,
        profileAvatarConfidence:
          typeof item.profileAvatarConfidence === 'number' &&
          Number.isFinite(item.profileAvatarConfidence)
            ? Math.max(0, Math.min(100, item.profileAvatarConfidence))
            : undefined,
        note: typeof item.note === 'string' ? item.note : '',
        pinned: Boolean(item.pinned),
        proxyUrl: typeof item.proxyUrl === 'string' ? item.proxyUrl : '',
        zoomFactor: typeof item.zoomFactor === 'number' ? item.zoomFactor : 1,
        muted: Boolean(item.muted),
        tags: Array.isArray(item.tags)
          ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 12)
          : undefined,
        group: typeof item.group === 'string' ? item.group : undefined,
        memo: typeof item.memo === 'string' ? item.memo : undefined,
        syncLoginState: Boolean(item.syncLoginState),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now() + idx,
      }));
      this.data.accounts = imported;
      if (parsed.settings && typeof parsed.settings === 'object') {
        const {
          webdavPassword: _i1, webdavPasswordEnc: _i2, syncPasswordEnc: _i3, nasTokenEnc: _i7,
          hasWebdavPassword: _i4, hasSyncPassword: _i5, hasNasToken: _i8, pinHash: _i6,
          ...safeImported
        } = parsed.settings as AppSettings;
        this.data.settings = { ...this.data.settings, ...safeImported };
      }
      const importedPrompts = (parsed as { prompts?: unknown }).prompts;
      if (Array.isArray(importedPrompts)) {
        this.data.prompts = importedPrompts.filter(
          (x): x is PromptTemplate =>
            Boolean(x) && typeof x === 'object' &&
            typeof (x as PromptTemplate).id === 'string' &&
            typeof (x as PromptTemplate).title === 'string' &&
            typeof (x as PromptTemplate).body === 'string'
        );
      }
      this.touchData();
      if (Array.isArray(parsed.extensions)) {
        this.data.extensions = parsed.extensions;
      }
      if (Array.isArray(parsed.notes)) {
        this.data.notes = parsed.notes.filter(
          (n) => n && typeof n.title === 'string' && typeof n.body === 'string'
        ).map((n) => ({
          id: typeof n.id === 'string' && n.id ? n.id : crypto.randomUUID(),
          title: n.title,
          body: n.body,
          tags: Array.isArray(n.tags) ? n.tags.filter((t) => typeof t === 'string') : [],
          pinned: Boolean(n.pinned),
          createdAt: typeof n.createdAt === 'number' ? n.createdAt : Date.now(),
          updatedAt: typeof n.updatedAt === 'number' ? n.updatedAt : Date.now(),
        }));
      }
      this.data.session = { openAccountIds: [], tabs: {}, savedAt: 0 };
      this.data.activeAccountId = imported[0]?.id ?? null;
      this.data.split = {
        ...DEFAULT_SPLIT,
        primaryId: imported[0]?.id ?? null,
        secondaryId: imported[1]?.id ?? null,
      };
      this.persist();
      return { ok: true, count: imported.length };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'JSON 解析失败',
      };
    }
  }
}
