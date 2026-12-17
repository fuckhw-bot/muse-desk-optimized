import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, deflateRawSync } from 'node:zlib';
import {
  extractDocumentText,
  formatExtractedDocumentsBlock,
  isDocumentName,
  promptWithDocuments,
  DOC_MAX_CHARS_PER_DOC,
} from '../src/lib/docExtract.ts';

/** Minimal ZIP writer (deflated entries) for docx/xlsx/pptx fixtures. */
function buildZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const compressed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, compressed);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt32LE(compressed.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, ...central, eocd]));
}

test('docx paragraphs and tables', async () => {
  const xml = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>
    <w:p><w:r><w:t>第一段正文 &amp; 实体</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>字段A</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>数值B</w:t></w:r></w:p></w:tc></w:tr>
    <w:tr><w:tc><w:p><w:r><w:t>项目1</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>100</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
    </w:body></w:document>`;
  const text = await extractDocumentText('demo.docx', '', buildZip([['word/document.xml', xml]]));
  assert.match(text, /第一段正文 & 实体/);
  assert.match(text, /\| 字段A \| 数值B \|/);
  assert.match(text, /\| 项目1 \| 100 \|/);
});

test('xlsx sheet names, shared strings, inline strings', async () => {
  const bytes = buildZip([
    ['xl/workbook.xml', '<workbook xmlns:r="x"><sheets><sheet name="销售表" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<sst><si><t>产品</t></si><si><t>销量</t></si></sst>'],
    ['xl/worksheets/sheet1.xml', '<worksheet><sheetData>'
      + '<row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row>'
      + '<row><c t="inlineStr"><is><t>叠号</t></is></c><c><v>42</v></c></row>'
      + '</sheetData></worksheet>'],
  ]);
  const text = await extractDocumentText('sales.xlsx', '', bytes);
  assert.match(text, /### Sheet: 销售表/);
  assert.match(text, /\| 产品 \| 销量 \|/);
  assert.match(text, /\| 叠号 \| 42 \|/);
});

test('pptx slides in order', async () => {
  const slide = (t) => `<p:sld xmlns:p="x" xmlns:a="y"><p:cSld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:cSld></p:sld>`;
  const bytes = buildZip([
    ['ppt/slides/slide2.xml', slide('第二页')],
    ['ppt/slides/slide1.xml', slide('第一页标题')],
  ]);
  const text = await extractDocumentText('deck.pptx', '', bytes);
  assert.ok(text.indexOf('第一页标题') < text.indexOf('第二页'));
  assert.match(text, /### 第 1 页/);
});

test('pdf flate stream Tj text, scanned pdf fails honestly', async () => {
  const content = 'BT /F1 12 Tf (Hello PDF) Tj (Second line) Tj ET';
  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj<</Length 99/Filter/FlateDecode>>stream\n'),
    deflateSync(Buffer.from(content)),
    Buffer.from('\nendstream endobj\n%%EOF'),
  ]);
  const text = await extractDocumentText('a.pdf', 'application/pdf', new Uint8Array(pdf));
  assert.match(text, /Hello PDF/);
  const scanned = await extractDocumentText('scan.pdf', '', new TextEncoder().encode('%PDF-1.4 no streams'));
  assert.equal(scanned, null);
  const block = formatExtractedDocumentsBlock([{ name: 'scan.pdf', text: null }]);
  assert.match(block, /扫描图片版 PDF/);
});

test('plain text, html strip, clip notice, total cap', async () => {
  const txt = await extractDocumentText('n.md', '', new TextEncoder().encode('# 标题\n正文'));
  assert.match(txt, /# 标题/);
  const html = await extractDocumentText('p.html', '', new TextEncoder().encode(
    '<html><style>.x{}</style><script>evil()</script><p>你好</p><p>世界</p></html>'));
  assert.match(html, /你好/);
  assert.doesNotMatch(html, /evil/);
  const long = await extractDocumentText('long.txt', '',
    new TextEncoder().encode('字'.repeat(DOC_MAX_CHARS_PER_DOC + 50)));
  assert.match(long, /内容过长已截断/);
  const block = formatExtractedDocumentsBlock([
    { name: 'a.txt', text: '甲'.repeat(40_000) },
    { name: 'b.txt', text: '乙'.repeat(40_000) },
  ]);
  assert.ok(Array.from(block).length < 62_000);
  assert.equal(promptWithDocuments('总结', []), '总结');
  assert.match(promptWithDocuments('', [{ name: 'a.txt', text: '正文' }]), /\[附件文档内容: a\.txt\]\n正文/);
});

test('isDocumentName gates unsupported files', () => {
  assert.equal(isDocumentName('a.docx'), true);
  assert.equal(isDocumentName('a.png', 'image/png'), false);
  assert.equal(isDocumentName('noext', 'text/plain'), true);
  assert.equal(isDocumentName('a.exe'), false);
});
