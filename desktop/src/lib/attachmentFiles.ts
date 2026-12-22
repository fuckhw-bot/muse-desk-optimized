/**
 * Attachment file helpers (upstream v0.9.5 lessons, clean-room):
 * HEIC/HEIF detection, clipboard-file naming, drag/paste transfer
 * detection. Pure logic, unit-tested; browser conversion lives in
 * the components.
 */

const HEIC_MIMES = new Set([
  'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence',
]);

export function isHeicMimeOrName(name: string, mime: string): boolean {
  const m = (mime ?? '').trim().toLowerCase().split(';')[0].trim();
  if (HEIC_MIMES.has(m)) return true;
  const lower = (name ?? '').trim().toLowerCase();
  return lower.endsWith('.heic') || lower.endsWith('.heif');
}

/** photo.heic -> photo.jpg (converted output name). */
export function replaceExtWithJpg(name: string): string {
  const clean = (name ?? '').trim() || 'image';
  const dot = clean.lastIndexOf('.');
  return dot > 0 ? `${clean.slice(0, dot)}.jpg` : `${clean}.jpg`;
}

const MIME_EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif',
  'application/pdf': 'pdf', 'text/plain': 'txt',
};

/**
 * Normalize a clipboard/dropped file name: pasted screenshots often
 * arrive nameless or extension-less; give them a stable
 * pasted-<ts>-<idx>.<ext> name derived from the MIME type so the
 * document extractor and the UI can classify them.
 */
export function normalizePastedFileName(
  name: string, mime: string, index: number, now: number
): string {
  const trimmed = (name ?? '').trim();
  const hasExt = trimmed.includes('.') && !trimmed.endsWith('.');
  if (trimmed && hasExt) return trimmed;
  const m = (mime ?? '').trim().toLowerCase().split(';')[0].trim();
  const ext = MIME_EXT[m]
    || (m.split('/')[1] || 'png').replace(/[^a-z0-9]/g, '') || 'png';
  const base = trimmed.replace(/\.$/, '') || `pasted-${now}-${index}`;
  return `${base}.${ext === 'jpeg' ? 'jpg' : ext}`;
}

/** True when a drag/paste transfer actually carries files. */
export function hasTransferFiles(
  dt: { files?: { length: number } | null;
        items?: ArrayLike<{ kind: string }> | null;
        types?: ArrayLike<string> | null } | null | undefined
): boolean {
  if (!dt) return false;
  if (dt.files && dt.files.length > 0) return true;
  if (dt.items) {
    for (let i = 0; i < dt.items.length; i += 1) {
      if (dt.items[i]?.kind === 'file') return true;
    }
  }
  if (dt.types) {
    for (let i = 0; i < dt.types.length; i += 1) {
      if (dt.types[i] === 'Files') return true;
    }
  }
  return false;
}

/** Drop empty placeholder files some clipboards inject. */
export function isUsableTransferFile(
  file: { size: number; name: string }
): boolean {
  return file.size > 0 || (file.name ?? '').trim().length > 0;
}

/**
 * Total staged-attachment budget per batch (叠号 v0.9.8 dropped-
 * attachment staging cap lesson): per-file caps alone let ten
 * 50MB documents stage half a gigabyte in the renderer. Files
 * are admitted in order until the batch budget is exhausted.
 */
export const MAX_ATTACHMENT_BATCH_BYTES = 100 * 1024 * 1024;
export const MAX_ATTACHMENT_FILES = 10;

export function selectAttachmentBatch<T extends { size: number }>(
  files: readonly T[],
  existingCount: number,
  maxBytes: number = MAX_ATTACHMENT_BATCH_BYTES,
  maxFiles: number = MAX_ATTACHMENT_FILES
): { accepted: T[]; rejected: T[] } {
  const accepted: T[] = [];
  const rejected: T[] = [];
  let total = 0;
  for (const file of files) {
    if (existingCount + accepted.length >= maxFiles
      || total + Math.max(0, file.size) > maxBytes) {
      rejected.push(file);
    } else {
      accepted.push(file);
      total += Math.max(0, file.size);
    }
  }
  return { accepted, rejected };
}
