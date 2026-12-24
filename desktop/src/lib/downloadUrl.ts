/**
 * Decide whether a popup target is really a file download rather than
 * a page. Pure; unit-tested.
 *
 * Deliberately narrow: only https URLs whose path ends in a known
 * document / archive / media extension, or that carry an explicit
 * attachment disposition hint in the query. Executables (apk/dmg/exe/
 * msi) and renderable text (svg/txt/json/md/code) are excluded so
 * they keep their normal navigation / popup behaviour, and ordinary
 * login/OAuth URLs never match.
 */
const DOWNLOAD_EXTENSIONS = new Set([
  // Documents
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv',
  // Archives
  'zip', 'rar', '7z', 'tar', 'gz',
  // Images (svg intentionally excluded: it renders as a page)
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'image',
  // Audio / video
  'mp3', 'wav', 'm4a', 'mp4', 'm4v', 'mkv', 'avi', 'mov',
]);

const DISPOSITION_PARAMS = ['response-content-disposition', 'content-disposition'];

export function looksLikeFileDownload(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;

  // Byte-CDN media often has no extension but a mime_type hint
  // (叠号 v0.9.13 protocol_client classify_media_kind).
  const mimeHint = (url.searchParams.get('mime_type')
    || url.searchParams.get('mimeType') || '').toLowerCase();
  if (mimeHint.includes('video') || mimeHint.includes('image')
      || mimeHint.includes('audio')) return true;

  for (const param of DISPOSITION_PARAMS) {
    const value = url.searchParams.get(param);
    if (value && /attachment/i.test(value)) return true;
  }

  const lastSegment = url.pathname.split('/').pop() ?? '';
  const dot = lastSegment.lastIndexOf('.');
  if (dot <= 0 || dot === lastSegment.length - 1) return false;
  const ext = lastSegment.slice(dot + 1).toLowerCase();
  return DOWNLOAD_EXTENSIONS.has(ext);
}
