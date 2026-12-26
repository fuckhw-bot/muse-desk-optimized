/**
 * Media magic-number sniffing + URL classification (叠号 v0.9.13
 * media_cache.rs detect_media_mime_from_magic and
 * protocol_client.rs classify_media_kind, clean-room).
 *
 * CDNs often serve generated images/videos as
 * application/octet-stream or with no Content-Type, so the media
 * was treated as a generic file. Sniffing only fills in when the
 * declared MIME is missing/generic — a trustworthy declaration
 * is never overridden.
 */

const GENERIC_MIMES = new Set([
  '', 'application/octet-stream', 'binary/octet-stream',
  'application/download', 'application/x-download',
]);

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

function ascii(bytes: Uint8Array, offset: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && offset + i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

/** MIME from file-header magic, or null when unrecognized. */
export function sniffMediaMime(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 4) return null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (ascii(bytes, 0, 4) === 'GIF8') return 'image/gif';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') {
    return 'audio/wav';
  }
  if (ascii(bytes, 0, 4) === '%PDF') return 'application/pdf';
  if (ascii(bytes, 0, 3) === 'ID3' || startsWith(bytes, [0xff, 0xfb])
      || startsWith(bytes, [0xff, 0xf3]) || startsWith(bytes, [0xff, 0xf2])) {
    return 'audio/mpeg';
  }
  if (ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4).toLowerCase();
    if (brand.startsWith('heic') || brand.startsWith('heix')
        || brand.startsWith('hevc') || brand.startsWith('mif1')
        || brand.startsWith('msf1')) return 'image/heic';
    if (brand.startsWith('avif') || brand.startsWith('avis')) {
      return 'image/avif';
    }
    if (brand.startsWith('m4a') || brand.startsWith('m4b')) {
      return 'audio/mp4';
    }
    return 'video/mp4';
  }
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
  return null;
}

/** Declared MIME unless missing/generic, then the sniffed one. */
export function resolveMediaMime(
  declared: string, bytes: Uint8Array
): string {
  const m = (declared ?? '').trim().toLowerCase().split(';')[0].trim();
  if (!GENERIC_MIMES.has(m)) return m;
  return sniffMediaMime(bytes) ?? (m || 'application/octet-stream');
}

export type MediaUrlKind = 'video' | 'image' | 'audio' | 'file';

/**
 * Classify a media URL (叠号 v0.9.13): extension first (incl. the
 * byte-CDN ".image" suffix), then mime_type= query hints and
 * known CDN path markers. Pure; unit-tested.
 */
export function classifyMediaUrl(rawUrl: string): MediaUrlKind {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return 'file';
  }
  const path = url.pathname.toLowerCase();
  const ext = path.split('.').pop() ?? '';
  if (['mp4', 'm4v', 'mov', 'webm', 'mkv'].includes(ext)) return 'video';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'heif',
    'avif', 'image'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac'].includes(ext)) return 'audio';
  const hint = (url.searchParams.get('mime_type')
    || url.searchParams.get('mimeType') || '').toLowerCase();
  if (hint.includes('video')) return 'video';
  if (hint.includes('image')) return 'image';
  if (hint.includes('audio')) return 'audio';
  const hostPath = `${url.hostname.toLowerCase()}${path}`;
  if (/\/video\/tos\/|bytevod|douyinvod|vlabvod|flow-vod/.test(hostPath)) {
    return 'video';
  }
  if (/imagex|byteimg|image_skill/.test(hostPath)) return 'image';
  return 'file';
}

/**
 * Attachment kind from bytes alone (叠号 v0.9.15 doc_extract
 * sniff_mime_from_bytes, rewritten + pptx which upstream missed):
 * a renamed or octet-stream document still routes correctly, and
 * a fake ".pdf" that is really Markdown extracts as text instead
 * of failing PDF parsing. Declaration is only a fallback.
 */
export type AttachmentKind =
  | 'docx' | 'xlsx' | 'pptx' | 'ods' | 'pdf'
  | 'image' | 'audio' | 'video' | 'zip' | 'text' | 'svg' | 'unknown';

export function sniffAttachmentKind(bytes: Uint8Array): AttachmentKind {
  if (!bytes || !bytes.length) return 'unknown';
  const media = sniffMediaMime(bytes);
  if (media === 'application/pdf') return 'pdf';
  if (media?.startsWith('image/')) return 'image';
  if (media?.startsWith('audio/')) return 'audio';
  if (media?.startsWith('video/')) return 'video';
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // ZIP container: OOXML/ODF member names sit in local headers.
    const head = ascii(bytes, 0, Math.min(bytes.length, 262144));
    if (head.includes('word/document.xml') || head.includes('word/')) return 'docx';
    if (head.includes('xl/workbook.xml') || head.includes('xl/worksheets/')) return 'xlsx';
    if (head.includes('ppt/presentation.xml') || head.includes('ppt/slides/')) return 'pptx';
    if (head.includes('application/vnd.oasis.opendocument')) return 'ods';
    return 'zip';
  }
  // UTF-16 text with BOM.
  if (startsWith(bytes, [0xff, 0xfe]) || startsWith(bytes, [0xfe, 0xff])) {
    return 'text';
  }
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  let control = 0;
  for (const b of sample) {
    if (b === 0) return 'unknown';
    if (b < 0x09 || (b > 0x0d && b < 0x20)) control += 1;
  }
  if (control / sample.length > 0.05) return 'unknown';
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(sample).trimStart().toLowerCase();
  if (headText.startsWith('<svg')
      || (headText.startsWith('<?xml') && headText.includes('<svg'))) {
    return 'svg';
  }
  return 'text';
}
