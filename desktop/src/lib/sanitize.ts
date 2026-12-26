/**
 * Pure sanitizers for untrusted structured input: imported config
 * files, decrypted sync payloads, and persisted config on load.
 * A shared/corrupt file must never crash the renderer (unknown accent
 * color), redirect sync credentials (endpoint keys are stripped by
 * callers), or blow up memory (counts/lengths are capped).
 * No Electron/DOM imports: unit-testable with node --strip-types.
 */

export const ACCOUNT_COLORS = [
  'sage', 'iris', 'amber', 'rose', 'sky', 'plum', 'coral', 'slate',
] as const;

export type AccountColor = (typeof ACCOUNT_COLORS)[number];

export function sanitizeColor(
  value: unknown, fallback: AccountColor = 'sage'
): AccountColor {
  return typeof value === 'string'
    && (ACCOUNT_COLORS as readonly string[]).includes(value)
    ? (value as AccountColor)
    : fallback;
}

export function clampZoom(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 1;
  return Math.min(3, Math.max(0.25, n));
}

export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Account home URL: http(s) only, else the platform/default fallback. */
export function sanitizeAccountUrl(value: unknown, fallback: string): string {
  return isHttpUrl(value) ? value : fallback;
}

export function capString(value: unknown, max: number, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

/** Dedupe by id (first wins) and cap count. Items without a string id drop. */
export function dedupeById<T extends { id: string }>(items: T[], cap: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= cap) break;
  }
  return out;
}

export const IMPORT_CAPS = {
  accounts: 200,
  prompts: 500,
  notes: 1000,
  extensions: 500,
  name: 120,
  note: 2000,
  memo: 20000,
  promptBody: 50000,
  noteBody: 262144,
} as const;

/**
 * Validate values of sync-safe settings (keys already whitelisted by
 * the caller). Invalid values are dropped, never applied.
 */
export function sanitizeSyncSettings(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    switch (key) {
      case 'theme':
        if (value === 'light' || value === 'dark' || value === 'system') out[key] = value;
        break;
      case 'uiFontScale':
        if (typeof value === 'number' && Number.isFinite(value)) {
          out[key] = Math.min(1.5, Math.max(0.8, value));
        }
        break;
      case 'muteNotifications':
      case 'minimalCache':
      case 'onlyKeepCurrentAlive':
      case 'preloadAccounts':
      case 'dynamicAccent':
        if (typeof value === 'boolean') out[key] = value;
        break;
      case 'autoHibernateMinutes':
        if (typeof value === 'number' && Number.isFinite(value)) {
          out[key] = Math.min(1440, Math.max(0, Math.round(value)));
        }
        break;
      case 'maxActiveAccounts':
        if (typeof value === 'number' && Number.isFinite(value)) {
          out[key] = Math.min(50, Math.max(1, Math.round(value)));
        }
        break;
      case 'defaultUrl':
        if (isHttpUrl(value)) out[key] = value;
        break;
      default:
        break; // unknown key: drop
    }
  }
  return out;
}

/**
 * Settings keys an imported config file may not set: sync endpoints
 * and credentials (a shared file must not redirect future sync —
 * with stored credentials — to someone else's server), the PIN hash,
 * and the global shortcut. Auto-backup restore uses the same import
 * path; the user's current endpoint settings survive a restore.
 */
export const IMPORT_FORBIDDEN_SETTING_KEYS = [
  'webdavUrl', 'webdavHost', 'webdavPort', 'webdavHttps', 'webdavPath',
  'webdavUser', 'webdavPassword', 'webdavPasswordEnc', 'syncPasswordEnc',
  'nasServiceUrl', 'nasToken', 'nasTokenEnc', 'syncMode',
  'pinHash', 'globalShortcut',
  // Auto-approve must be opted into on this device, never by a file.
  'autoApprove',
  'hasWebdavPassword', 'hasSyncPassword', 'hasNasToken',
] as const;

export function stripForbiddenImportedSettings(
  settings: Record<string, unknown>
): Record<string, unknown> {
  const out = { ...settings };
  for (const key of IMPORT_FORBIDDEN_SETTING_KEYS) delete out[key];
  return out;
}

/**
 * Avatar URL from untrusted input (叠号 v0.9.14
 * sanitize_custom_avatar_url, rewritten): https link ≤512 chars
 * with no whitespace, or an inline data:image (png/jpeg/webp/gif
 * base64) ≤260KB. Anything else (http, javascript:, oversized
 * data:) is dropped instead of persisted/rendered.
 */
export function sanitizeAvatarUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= 260 * 1024 ? value : undefined;
  }
  if (value.length > 512 || /\s/.test(value)) return undefined;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}
