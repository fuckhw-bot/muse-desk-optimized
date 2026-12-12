/**
 * Renderer-local persistence for 1.8.0 toolbox data (localStorage).
 * Account-bound fields (tags/group/memo/zoom) live on the Account record
 * in the main-process store instead; everything here is shell-local.
 */
import {
  BUILTIN_PHRASES,
  BUILTIN_PROMPTS,
  pushClipboardHistory,
  pushRecentFile,
  type AvatarFrame,
  type ClipboardEntry,
  type FavoriteItem,
  type PromptTemplate,
  type QuickPhrase,
  type ReadingMode,
  type RecentFileItem,
  type ReminderItem,
  type SoundTheme,
  type UiLang,
  type UsageEntry,
} from './features';

const PREFIX = 'aipro18:';
export const PREFS_EVENT = 'aipro-prefs-changed';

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

// ---------------------------------------------------- clipboard history
export const loadClipboard = () => read<ClipboardEntry[]>('clipboard', []);
export const saveClipboard = (list: ClipboardEntry[]) => write('clipboard', list);
export function rememberClipboard(text: string): ClipboardEntry[] {
  return saveClipboard(pushClipboardHistory(loadClipboard(), text));
}

// ------------------------------------------------------------ reminders
export const loadReminders = () => read<ReminderItem[]>('reminders', []);
export const saveReminders = (list: ReminderItem[]) => write('reminders', list);

// ---------------------------------------------------------------- usage
export const loadUsage = () => read<Record<string, UsageEntry>>('usage', {});
export const saveUsage = (u: Record<string, UsageEntry>) => write('usage', u);

// ---------------------------------------------------------- recent files
export const loadRecentFiles = () => read<RecentFileItem[]>('recentFiles', []);
export function rememberRecentFile(item: RecentFileItem): RecentFileItem[] {
  return write('recentFiles', pushRecentFile(loadRecentFiles(), item));
}

// ------------------------------------------------------------ find history
export const loadFindHistory = () => read<string[]>('findHistory', []);
export function rememberFind(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadFindHistory();
  return write('findHistory', [clean, ...loadFindHistory().filter((t) => t !== clean)].slice(0, 12));
}

// ------------------------------------------------------------ shell prefs
export interface ShellPrefs {
  lang: UiLang;
  soundTheme: SoundTheme;
  avatarFrame: AvatarFrame;
  readingMode: ReadingMode;
  themeByTime: boolean;
  darkStart: number;
  darkEnd: number;
  autoBackupDays: number; // 0 = off
  lastAutoBackupAt: number;
  onboarded: boolean;
}
export const DEFAULT_SHELL_PREFS: ShellPrefs = {
  lang: 'zh',
  soundTheme: 'chime',
  avatarFrame: 'none',
  readingMode: 'off',
  themeByTime: false,
  darkStart: 19,
  darkEnd: 7,
  autoBackupDays: 0,
  lastAutoBackupAt: 0,
  onboarded: false,
};
export const loadShellPrefs = (): ShellPrefs => ({ ...DEFAULT_SHELL_PREFS, ...read('shell', {}) });
export const saveShellPrefs = (patch: Partial<ShellPrefs>): ShellPrefs =>
  write('shell', { ...loadShellPrefs(), ...patch });
