/**
 * Local document -> text extraction for group chat attachments.
 *
 * Adapted from ldjx7/multi-agent-account-manager v0.9.0
 * `src-tauri/src/doc_extract.rs` (Apache License 2.0; see NOTICE):
 * same caps (36k chars/doc, 60k total, 50MB read), same
 * "[附件文档内容: name]" block shape and scanned-PDF notice.
 * Reimplemented dependency-free for Electron/Chromium + Node tests
 * (manual ZIP central-directory parse + DecompressionStream), and
 * extended with pptx/ods, GB18030 plain-text fallback and zip-bomb
 * guards the upstream does not have. Everything runs locally; the
 * extracted text is only injected into the accounts the user picked.
 */

import { sniffAttachmentKind } from './mediaSniff.ts';

export const DOC_MAX_BYTES = 50 * 1024 * 1024;
export const DOC_MAX_CHARS_PER_DOC = 36_000;
export const DOC_MAX_CHARS_TOTAL = 60_000;

const MAX_ZIP_ENTRIES = 2_000;
const MAX_ENTRY_BYTES = 24 * 1024 * 1024;
const MAX_SHEETS = 20;
const MAX_SHEET_ROWS = 400;
const MAX_SHEET_COLS = 40;

export interface ExtractedDoc {
  name: string;
  /** Extracted text, or null when nothing readable was found. */
  text: string | null;
}

const DOC_EXTS = new Set([
  'pdf', 'docx', 'pptx', 'xlsx', 'ods', 'csv', 'tsv', 'txt', 'md',
  'markdown', 'json', 'xml', 'yaml', 'yml', 'log', 'html', 'htm',
]);

export function docExt(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).trim().toLowerCase();
}

export function isDocumentName(name: string, mime = ''): boolean {
  const m = mime.trim().toLowerCase();
  if (
    m.startsWith('text/') ||
    m === 'application/pdf' ||
    m === 'application/json' ||
    m === 'application/xml' ||
    m.includes('wordprocessingml') ||
    m.includes('spreadsheetml') ||
    m.includes('presentationml') ||
    m.includes('opendocument')
  ) {
    return true;
  }
  return DOC_EXTS.has(docExt(name));
}

export function clipWithNotice(text: string, maxChars: number): string {
  const trimmed = text.trim();
  const chars = Array.from(trimmed);
  if (chars.length <= maxChars) return trimmed;
  return `${chars.slice(0, maxChars).join('')}\n...（内容过长已截断，共 ${chars.length} 字符）`;
}

/* ---------------- ZIP (docx/xlsx/pptx/ods containers) ---------------- */

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

function readZipDirectory(bytes: Uint8Array): ZipEntry[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory: scan the tail for signature 0x06054b50.
  const minPos = Math.max(0, bytes.length - 65_557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  if (count > MAX_ZIP_ENTRIES) return null;
  let pos = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) return null;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data: Uint8Array, format: 'deflate-raw' | 'deflate'): Promise<Uint8Array | null> {
  try {
    const stream = new Blob([data as BlobPart]).stream()
      .pipeThrough(new DecompressionStream(format));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function readZipEntry(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array | null> {
  if (entry.uncompressedSize > MAX_ENTRY_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pos = entry.localOffset;
  if (pos + 30 > bytes.length || view.getUint32(pos, true) !== 0x04034b50) return null;
  const nameLen = view.getUint16(pos + 26, true);
  const extraLen = view.getUint16(pos + 28, true);
  const start = pos + 30 + nameLen + extraLen;
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return data.slice();
  if (entry.method === 8) {
    const out = await inflateRaw(data, 'deflate-raw');
    // Zip-bomb guard: never trust the declared size alone.
    if (!out || out.length > MAX_ENTRY_BYTES) return null;
    return out;
  }
  return null;
}

/** Read the named entries (exact names, or predicate) as UTF-8 text. */
async function readZipTexts(
  bytes: Uint8Array,
  wanted: (name: string) => boolean,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const entries = readZipDirectory(bytes);
  if (!entries) return out;
  let total = 0;
  for (const entry of entries) {
    if (!wanted(entry.name)) continue;
    const data = await readZipEntry(bytes, entry);
    if (!data) continue;
    total += data.length;
    if (total > MAX_ENTRY_BYTES * 2) break;
    out.set(entry.name, new TextDecoder('utf-8').decode(data));
  }
  return out;
}

/* ---------------- XML helpers (regex, entity-aware) ---------------- */

export function decodeXmlEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeCodePoint(cp: number): string {
  try { return String.fromCodePoint(cp); } catch { return ''; }
}

/** All text runs of `<prefix:t>`-style elements, in document order. */
function xmlTextRuns(xml: string, localName: string): string[] {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[A-Za-z0-9_]+:)?${localName}>`,
    'g',
  );
  const runs: string[] = [];
  for (const m of xml.matchAll(re)) runs.push(decodeXmlEntities(m[1]));
  return runs;
}

/* ---------------- docx ---------------- */

function docxPartText(xml: string): string {
  // Tables first-class: rows become markdown rows; paragraphs become lines.
  // Token walk over tbl/tr/tc/p/t in order, mirroring upstream doc_extract.
  const tokenRe = /<(\/?)(?:[A-Za-z0-9_]+:)?(tbl|tr|tc|p|t|br|cr|tab)(?:\s[^>]*)?(\/?)>/g;
  let out = '';
  let inTable = 0;
  let inRow = false;
  let inCell = false;
  let inText = false;
  let cellBuf = '';
  let rowCells: string[] = [];
  let last = 0;
  const emitText = (raw: string) => {
    if (!inText || !raw) return;
    const text = decodeXmlEntities(raw);
    if (inCell) cellBuf += text; else out += text;
  };
  for (const m of xml.matchAll(tokenRe)) {
    emitText(xml.slice(last, m.index));
    last = m.index + m[0].length;
    const closing = m[1] === '/';
    const selfClose = m[3] === '/';
    const tag = m[2];
    if (tag === 'br' || tag === 'cr' || tag === 'tab') {
      const ch = tag === 'tab' ? '\t' : '\n';
      if (inCell) cellBuf += ch === '\n' ? ' ' : ch; else out += ch;
      continue;
    }
    if (!closing) {
      if (tag === 'tbl') inTable += 1;
      else if (tag === 'tr' && inTable > 0) { inRow = true; rowCells = []; }
      else if (tag === 'tc' && inRow) { inCell = true; cellBuf = ''; }
      else if (tag === 't' && !selfClose) inText = true;
    } else {
      if (tag === 'tbl') inTable = Math.max(0, inTable - 1);
      else if (tag === 't') inText = false;
      else if (tag === 'p') {
        if (inCell) { if (cellBuf && !cellBuf.endsWith(' ')) cellBuf += ' '; }
        else if (out && !out.endsWith('\n')) out += '\n';
      } else if (tag === 'tc' && inRow) {
        inCell = false;
        rowCells.push(cellBuf.trim().replace(/\|/g, '\\|'));
        cellBuf = '';
      } else if (tag === 'tr' && inTable > 0) {
        inRow = false;
        if (rowCells.some((c) => c)) out += `| ${rowCells.join(' | ')} |\n`;
        rowCells = [];
      }
    }
  }
  emitText(xml.slice(last));
  return out;
}

async function extractDocx(bytes: Uint8Array): Promise<string | null> {
  const parts = await readZipTexts(bytes, (n) =>
    n === 'word/document.xml' ||
    /^word\/(header|footer)\d*\.xml$/.test(n) ||
    n === 'word/footnotes.xml' || n === 'word/endnotes.xml');
  const main = parts.get('word/document.xml');
  if (!main) return null;
  const sections = [docxPartText(main)];
  for (const name of [...parts.keys()].filter((n) => n !== 'word/document.xml').sort()) {
    const text = docxPartText(parts.get(name)!).trim();
    if (text) sections.push(text);
  }
  const joined = sections.join('\n').trim();
  return joined || null;
}

/* ---------------- xlsx / ods ---------------- */

function xlsxSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const items: string[] = [];
  for (const m of xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) {
    items.push(xmlTextRuns(m[1], 't').join(''));
  }
  return items;
}

function xlsxSheetText(xml: string, shared: string[]): string {
  const lines: string[] = [];
  for (const rowMatch of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
    if (lines.length >= MAX_SHEET_ROWS) break;
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c(?:\s([^>]*))?>([\s\S]*?)<\/c>|<c(?:\s[^>]*)?\/>/g)) {
      if (cells.length >= MAX_SHEET_COLS) break;
      const attrs = cellMatch[1] ?? '';
      const inner = cellMatch[2] ?? '';
      const type = /\bt="([^"]*)"/.exec(attrs)?.[1] ?? '';
      let value = '';
      if (type === 'inlineStr') {
        value = xmlTextRuns(inner, 't').join('');
      } else {
        const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? '';
        const raw = decodeXmlEntities(v).trim();
        if (type === 's') value = shared[Number(raw)] ?? '';
        else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
        else value = raw;
      }
      cells.push(value.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' '));
    }
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    if (cells.some((c) => c)) lines.push(`| ${cells.join(' | ')} |`);
  }
  return lines.join('\n');
}

async function extractXlsx(bytes: Uint8Array): Promise<string | null> {
  const parts = await readZipTexts(bytes, (n) =>
    n === 'xl/workbook.xml' ||
    n === 'xl/_rels/workbook.xml.rels' ||
    n === 'xl/sharedStrings.xml' ||
    /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = xlsxSharedStrings(parts.get('xl/sharedStrings.xml'));
  // Sheet display names in workbook order, mapped through rels when present.
  const relTargets = new Map<string, string>();
  const rels = parts.get('xl/_rels/workbook.xml.rels') ?? '';
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/>/g)) {
    const id = /\bId="([^"]*)"/.exec(m[1])?.[1];
    const target = /\bTarget="([^"]*)"/.exec(m[1])?.[1];
    if (id && target) {
      relTargets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
    }
  }
  const sheetNames = new Map<string, string>();
  const workbook = parts.get('xl/workbook.xml') ?? '';
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/>/g)) {
    const name = decodeXmlEntities(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
    const rid = /\br:id="([^"]*)"/.exec(m[1])?.[1];
    const path = rid ? relTargets.get(rid) : undefined;
    if (name && path) sheetNames.set(path, name);
  }
  const sheetPaths = [...parts.keys()]
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(/(\d+)/.exec(a)?.[1] ?? 0) - Number(/(\d+)/.exec(b)?.[1] ?? 0))
    .slice(0, MAX_SHEETS);
  const sections: string[] = [];
  for (const path of sheetPaths) {
    const body = xlsxSheetText(parts.get(path)!, shared);
    if (!body) continue;
    const title = sheetNames.get(path);
    sections.push(title ? `### Sheet: ${title}\n${body}` : body);
  }
  return sections.join('\n\n').trim() || null;
}

async function extractOds(bytes: Uint8Array): Promise<string | null> {
  const parts = await readZipTexts(bytes, (n) => n === 'content.xml');
  const xml = parts.get('content.xml');
  if (!xml) return null;
  const lines: string[] = [];
  for (const rowMatch of xml.matchAll(/<(?:[A-Za-z0-9_]+:)?table-row(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?table-row>/g)) {
    if (lines.length >= MAX_SHEET_ROWS) break;
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<(?:[A-Za-z0-9_]+:)?table-cell(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?table-cell>/g)) {
      if (cells.length >= MAX_SHEET_COLS) break;
      const text = xmlTextRuns(cellMatch[1], 'p')
        .map((p) => decodeXmlEntities(p.replace(/<[^>]+>/g, '')))
        .join(' ')
        .trim();
      cells.push(text.replace(/\|/g, '\\|'));
    }
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    if (cells.some((c) => c)) lines.push(`| ${cells.join(' | ')} |`);
  }
  return lines.join('\n').trim() || null;
}

/* ---------------- pptx (beyond upstream) ---------------- */

async function extractPptx(bytes: Uint8Array): Promise<string | null> {
  const parts = await readZipTexts(bytes, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  const paths = [...parts.keys()]
    .sort((a, b) => Number(/(\d+)/.exec(a)?.[1] ?? 0) - Number(/(\d+)/.exec(b)?.[1] ?? 0))
    .slice(0, 100);
  const sections: string[] = [];
  paths.forEach((path, i) => {
    const xml = parts.get(path)!;
    const paras: string[] = [];
    for (const p of xml.matchAll(/<(?:[A-Za-z0-9_]+:)?p(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?p>/g)) {
      const text = xmlTextRuns(p[1], 't').join('').trim();
      if (text) paras.push(text);
    }
    if (paras.length) sections.push(`### 第 ${i + 1} 页\n${paras.join('\n')}`);
  });
  return sections.join('\n\n').trim() || null;
}

/* ---------------- PDF fallback (text-showing operators) ---------------- */

function decodePdfLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') { out += ch; continue; }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (next >= '0' && next <= '7') {
      let oct = next;
      while (oct.length < 3 && raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (next !== '\n' && next !== '\r') out += next;
  }
  return out;
}

function decodePdfHex(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  const bytes: number[] = [];
  for (let i = 0; i + 1 < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
  // UTF-16BE (common for CJK embedded fonts) when a BOM or NUL pattern shows.
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(new Uint8Array(bytes.slice(2)));
  }
  if (bytes.length >= 4 && bytes[0] === 0 && bytes[2] === 0) {
    return new TextDecoder('utf-16be').decode(new Uint8Array(bytes));
  }
  return String.fromCharCode(...bytes);
}

function pdfStreamText(content: string): string {
  const pieces: string[] = [];
  const tokenRe = /\((?:\\.|[^\\()])*\)|<([0-9a-fA-F\s]{4,})>|\b(Tj|TJ|'|")\b|\b(Td|TD|T\*)\b/g;
  let pending: string[] = [];
  for (const m of content.matchAll(tokenRe)) {
    if (m[2]) { // text-showing operator: flush pending strings
      if (pending.length) pieces.push(pending.join(''));
      pending = [];
      if (m[2] === "'" || m[2] === '"') pieces.push('\n');
    } else if (m[3]) {
      pieces.push('\n');
    } else if (m[1] !== undefined) {
      pending.push(decodePdfHex(m[1]));
    } else {
      pending.push(decodePdfLiteral(m[0].slice(1, -1)));
    }
  }
  return pieces.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

/** True latin1 (TextDecoder('latin1') is windows-1252 and corrupts bytes). */
function latin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return out;
}

function findBytes(haystack: Uint8Array, needle: string, from: number): number {
  outer: for (let i = from; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return i;
  }
  return -1;
}

async function extractPdf(bytes: Uint8Array): Promise<string | null> {
  const chunks: string[] = [];
  let pos = 0;
  while (pos < bytes.length) {
    const start = findBytes(bytes, 'stream', pos);
    if (start < 0) break;
    // Skip the 'stream' inside 'endstream'.
    if (start >= 3 && latin1(bytes.subarray(start - 3, start)) === 'end') {
      pos = start + 6;
      continue;
    }
    let dataStart = start + 6;
    if (bytes[dataStart] === 0x0d) dataStart += 1;
    if (bytes[dataStart] === 0x0a) dataStart += 1;
    const end = findBytes(bytes, 'endstream', dataStart);
    if (end < 0) break;
    let dataEnd = end;
    if (dataEnd > dataStart && bytes[dataEnd - 1] === 0x0a) dataEnd -= 1;
    if (dataEnd > dataStart && bytes[dataEnd - 1] === 0x0d) dataEnd -= 1;
    const rawBytes = bytes.subarray(dataStart, dataEnd);
    pos = end + 9;
    let content = latin1(rawBytes);
    if (!/\b(Tj|TJ)\b/.test(content)) {
      const inflated = await inflateRaw(rawBytes.slice(), 'deflate')
        ?? await inflateRaw(rawBytes.slice(), 'deflate-raw');
      if (!inflated || inflated.length > MAX_ENTRY_BYTES) continue;
      content = latin1(inflated);
    }
    if (/\b(Tj|TJ)\b/.test(content)) {
      const text = pdfStreamText(content).trim();
      if (text) chunks.push(text);
    }
    if (chunks.join('\n').length > DOC_MAX_CHARS_PER_DOC * 2) break;
  }
  const joined = chunks.join('\n').trim();
  // Garbage guard: mostly-control-char output means a custom encoding we
  // cannot map; report failure honestly instead of injecting mojibake.
  if (!joined) return null;
  const printable = Array.from(joined).filter((c) => c >= ' ' || c === '\n' || c === '\t').length;
  if (printable / joined.length < 0.85) return null;
  return joined;
}

/* ---------------- plain text / html ---------------- */

function decodePlain(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  const replacements = (utf8.match(/�/g) ?? []).length;
  if (replacements > Math.max(4, utf8.length * 0.01)) {
    try {
      const gb = new TextDecoder('gb18030').decode(bytes);
      if ((gb.match(/�/g) ?? []).length < replacements) return gb;
    } catch { /* keep utf8 */ }
  }
  return utf8;
}

function htmlToText(html: string): string {
  return decodeXmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n');
}

/* ---------------- entry points ---------------- */

export async function extractDocumentText(
  name: string,
  mime: string,
  bytes: Uint8Array,
): Promise<string | null> {
  if (!bytes.length || bytes.length > DOC_MAX_BYTES) return null;
  const ext = docExt(name);
  const m = mime.trim().toLowerCase();
  // Route by sniffed bytes first (叠号 v0.9.15 doc_extract):
  // renamed/octet-stream docs extract, fake PDFs that are really
  // text extract as text, real media/generic ZIPs are not forced
  // through a document parser. Declaration is the fallback.
  const sniffed = sniffAttachmentKind(bytes);
  let raw: string | null = null;
  try {
    if (sniffed === 'image' || sniffed === 'audio'
        || sniffed === 'video' || sniffed === 'zip') return null;
    else if (sniffed === 'docx') raw = await extractDocx(bytes);
    else if (sniffed === 'xlsx') raw = await extractXlsx(bytes);
    else if (sniffed === 'pptx') raw = await extractPptx(bytes);
    else if (sniffed === 'ods') raw = await extractOds(bytes);
    else if (sniffed === 'pdf') raw = await extractPdf(bytes);
    else if (sniffed === 'text' || sniffed === 'svg') {
      const plain = decodePlain(bytes);
      raw = sniffed === 'svg' || ext === 'html' || ext === 'htm'
        || m === 'text/html' ? htmlToText(plain) : plain;
    }
    else if (ext === 'docx' || m.includes('wordprocessingml')) raw = await extractDocx(bytes);
    else if (ext === 'xlsx' || m.includes('spreadsheetml')) raw = await extractXlsx(bytes);
    else if (ext === 'pptx' || m.includes('presentationml')) raw = await extractPptx(bytes);
    else if (ext === 'ods' || m.includes('opendocument.spreadsheet')) raw = await extractOds(bytes);
    else if (ext === 'pdf' || m === 'application/pdf') raw = await extractPdf(bytes);
    else if (isDocumentName(name, mime)) {
      const plain = decodePlain(bytes);
      raw = ext === 'html' || ext === 'htm' || m === 'text/html' ? htmlToText(plain) : plain;
    }
  } catch {
    return null;
  }
  if (!raw || !raw.trim()) return null;
  return clipWithNotice(raw, DOC_MAX_CHARS_PER_DOC);
}

/**
 * Format extracted docs as one prompt block (upstream shape), capped at
 * DOC_MAX_CHARS_TOTAL across all attachments. Unreadable PDFs get the
 * honest scanned/protected notice instead of silent omission.
 */
export function formatExtractedDocumentsBlock(docs: ExtractedDoc[]): string | null {
  const sections: string[] = [];
  let remaining = DOC_MAX_CHARS_TOTAL;
  for (const doc of docs) {
    if (remaining <= 0) break;
    if (doc.text) {
      const clipped = clipWithNotice(doc.text, Math.min(remaining, DOC_MAX_CHARS_PER_DOC));
      remaining -= Array.from(clipped).length;
      sections.push(`[附件文档内容: ${doc.name}]\n${clipped}`);
    } else if (docExt(doc.name) === 'pdf') {
      sections.push(
        `[附件文档: ${doc.name}]\n（未能提取到可选中文本，可能为扫描图片版 PDF 或受密码保护）`,
      );
    } else {
      sections.push(`[附件文档: ${doc.name}]\n（未能提取到文本内容）`);
    }
  }
  return sections.length ? sections.join('\n\n') : null;
}

/** Prompt + document block, either part may be empty (upstream semantics). */
export function promptWithDocuments(prompt: string, docs: ExtractedDoc[]): string {
  const block = formatExtractedDocumentsBlock(docs);
  const head = prompt.trim();
  if (!block) return head;
  return head ? `${head}\n\n${block}` : block;
}
