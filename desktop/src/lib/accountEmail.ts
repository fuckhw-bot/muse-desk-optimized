/**
 * Account email normalization (叠号 v0.9.12 account_email lesson):
 * sync/import payloads may carry the login email under
 * accountEmail/account_email or as an email-shaped alias. Accept
 * only a plain, bounded addr-spec; anything else is dropped
 * instead of being shown/stored as if it were an email. Pure.
 */
export function normalizeAccountEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120 || /\s/.test(trimmed)) return null;
  const at = trimmed.indexOf('@');
  if (at <= 0 || at !== trimmed.lastIndexOf('@')) return null;
  const domain = trimmed.slice(at + 1);
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) return null;
  return trimmed;
}

export function accountEmailFromRecord(
  rec: Record<string, unknown> | null | undefined
): string | null {
  if (!rec) return null;
  return normalizeAccountEmail(rec.accountEmail)
    ?? normalizeAccountEmail(rec.account_email)
    ?? normalizeAccountEmail(rec.alias);
}
