/**
 * Renderer-local persistence for toolbox data (localStorage).
 * Account-bound fields (tags/group/memo/zoom) live on the Account record
 * in the main-process store instead; everything here is shell-local.
 *
 * Pruned features (clipboard history, reminders, usage stats, recent
 * files, sound themes, avatar frames, reading mode, shell language,
 * theme-by-time) left keys behind in older installs: they are deleted
 * once on load — clipboard history in particular must not linger as
 * plaintext — and unknown keys in the shell record are ignored.
 */
import {
  BUILTIN_PHRASES,
  BUILTIN_PROMPTS,
  type FavoriteItem,
  type PromptTemplate,
  type QuickPhrase,
} from './features';

const PREFIX = 'aipro18:';
export const PREFS_EVENT = 'aipro-prefs-changed';

const LEGACY_KEYS = ['clipboard', 'reminders', 'usage', 'recentFiles'];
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
  const stored = read<PromptTemplate[] | null>('prompts', null);
  if (stored) return stored;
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
  const stored = read<QuickPhrase[] | null>('phrases', null);
  if (stored) return stored;
  const seeded = BUILTIN_PHRASES.map((text, i) => ({ id: `phrase-${i}`, text, useCount: 0 }));
  write('phrases', seeded);
  return seeded;
}
export const savePhrases = (list: QuickPhrase[]) => write('phrases', list);

// ----------------------------------------------------------- favorites
export const loadFavorites = () => read<FavoriteItem[]>('favorites', []);
export const saveFavorites = (list: FavoriteItem[]) => write('favorites', list);

// ------------------------------------------------------------ find history
export const loadFindHistory = () => read<string[]>('findHistory', []);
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
}
export const DEFAULT_SHELL_PREFS: ShellPrefs = {
  autoBackupDays: 0,
  lastAutoBackupAt: 0,
  onboarded: false,
};
export function loadShellPrefs(): ShellPrefs {
  // Pick known fields only: keys from removed features are ignored.
  const stored = read<Partial<ShellPrefs>>('shell', {});
  return {
    autoBackupDays: typeof stored.autoBackupDays === 'number' ? stored.autoBackupDays : 0,
    lastAutoBackupAt: typeof stored.lastAutoBackupAt === 'number' ? stored.lastAutoBackupAt : 0,
    onboarded: stored.onboarded === true,
  };
}
export const saveShellPrefs = (patch: Partial<ShellPrefs>): ShellPrefs =>
  write('shell', { ...loadShellPrefs(), ...patch });
