/**
 * Renderer-local persistence for toolbox data (localStorage).
 * Account-bound fields (tags/group/memo/zoom) live on the Account record
 * in the main-process store instead; everything here is shell-local.
 *
 * Pruned features (clipboard history, reminders, usage stats, recent
 * files, favorites, sound themes, avatar frames, reading mode, shell
 * language, theme-by-time) left keys behind in older installs: they are deleted
 * once on load — clipboard history in particular must not linger as
 * plaintext — and unknown keys in the shell record are ignored.
 */
import {
  BUILTIN_PHRASES,
  BUILTIN_PROMPTS,
  type PromptTemplate,
  type QuickPhrase,
} from './features';
import {
  normalizeLightModeBackup,
  normalizeQuotaIntervalMinutes,
  type LightModeBackup,
} from './keepAlive';

const PREFIX = 'aipro18:';
export const PREFS_EVENT = 'aipro-prefs-changed';

const LEGACY_KEYS = ['clipboard', 'reminders', 'usage', 'recentFiles', 'favorites'];
try {
  for (const key of LEGACY_KEYS) localStorage.removeItem(PREFIX + key);
} catch { /* storage unavailable */ }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
function write<T>(key: string, value: T): T {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* quota / private mode: keep in-memory value */ }
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: key }));
  return value;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

// ------------------------------------------------------------ prompts
export function loadPrompts(): PromptTemplate[] {
  const stored = read<unknown>('prompts', null);
  // Corrupt/legacy storage must never crash the toolbox: validate shape.
  if (Array.isArray(stored)) {
    return stored.filter(
      (p): p is PromptTemplate =>
        Boolean(p) && typeof p === 'object'
        && typeof (p as PromptTemplate).id === 'string'
        && typeof (p as PromptTemplate).title === 'string'
        && typeof (p as PromptTemplate).body === 'string'
    ).slice(0, 500);
  }
  const seeded = BUILTIN_PROMPTS.map((p, i) => ({
    ...p,
    id: `builtin-${i}`,
    useCount: 0,
    updatedAt: Date.now(),
  }));
  write('prompts', seeded);
  return seeded;
}
export const savePrompts = (list: PromptTemplate[]) => write('prompts', list);
export const newPromptId = uid;

// ------------------------------------------------------------- phrases
export function loadPhrases(): QuickPhrase[] {
  const stored = read<unknown>('phrases', null);
  if (Array.isArray(stored)) {
    return stored.filter(
      (p): p is QuickPhrase =>
        Boolean(p) && typeof p === 'object'
        && typeof (p as QuickPhrase).id === 'string'
        && typeof (p as QuickPhrase).text === 'string'
    ).slice(0, 200);
  }
  const seeded = BUILTIN_PHRASES.map((text, i) => ({ id: `phrase-${i}`, text, useCount: 0 }));
  write('phrases', seeded);
  return seeded;
}
export const savePhrases = (list: QuickPhrase[]) => write('phrases', list);

// ------------------------------------------------------------ find history
export const loadFindHistory = (): string[] => {
  const stored = read<unknown>('findHistory', []);
  return Array.isArray(stored)
    ? stored.filter((t): t is string => typeof t === 'string').slice(0, 12)
    : [];
};
export function rememberFind(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadFindHistory();
  return write('findHistory', [clean, ...loadFindHistory().filter((t) => t !== clean)].slice(0, 12));
}

// ------------------------------------------------------------ shell prefs
export interface ShellPrefs {
  autoBackupDays: number; // 0 = off
  lastAutoBackupAt: number;
  onboarded: boolean;
  /** 协议直连： background quota refresh via the native protocol
   *  channel (cookie-direct usage APIs). Default on; off = no
   *  background protocol refresh (manual 一键刷新 still works, page
   *  probe still runs when an account is opened). Device-local. */
  protocolDirectEnabled: boolean;
  /** 笔记本 AI 读写： allow AI accounts to read/write the global
   *  notebook over the protocol channel. Default OFF (privacy);
   *  manual notebook use is unaffected either way. Device-local. */
  notebookReadWriteEnabled: boolean;
  /** 同代理仅保活当前： hibernate live accounts sharing the active
   *  account's proxy bucket (visible/pinned exempt). Default off. */
  sameProxyKeepCurrentOnly: boolean;
  /** Background quota-refresh interval minutes (0 = off, presets in
   *  keepAlive.ts). Mirrored to AppSettings; main-process sweep honors it. */
  quotaIntervalMinutes: number;
  /** Pre-light-mode settings snapshot for 一键恢复； null = not in
   *  light mode (or nothing to restore). */
  lightModeBackup: LightModeBackup | null;
}
export const DEFAULT_SHELL_PREFS: ShellPrefs = {
  autoBackupDays: 0,
  lastAutoBackupAt: 0,
  onboarded: false,
  protocolDirectEnabled: true,
  notebookReadWriteEnabled: false,
  sameProxyKeepCurrentOnly: false,
  quotaIntervalMinutes: 15,
  lightModeBackup: null,
};
export function loadShellPrefs(): ShellPrefs {
  // Pick known fields only: keys from removed features are ignored.
  const raw = read<unknown>('shell', {});
  const stored = (raw && typeof raw === 'object' ? raw : {}) as Partial<ShellPrefs>;
  return {
    autoBackupDays: typeof stored.autoBackupDays === 'number' ? stored.autoBackupDays : 0,
    lastAutoBackupAt: typeof stored.lastAutoBackupAt === 'number' ? stored.lastAutoBackupAt : 0,
    onboarded: stored.onboarded === true,
    protocolDirectEnabled: stored.protocolDirectEnabled !== false,
    notebookReadWriteEnabled: stored.notebookReadWriteEnabled === true,
    sameProxyKeepCurrentOnly: stored.sameProxyKeepCurrentOnly === true,
    quotaIntervalMinutes: normalizeQuotaIntervalMinutes(stored.quotaIntervalMinutes),
    lightModeBackup: normalizeLightModeBackup(stored.lightModeBackup),
  };
}
export const saveShellPrefs = (patch: Partial<ShellPrefs>): ShellPrefs =>
  write('shell', { ...loadShellPrefs(), ...patch });
