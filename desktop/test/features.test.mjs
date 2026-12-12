import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backupDue,
  collectTags,
  conversationToMarkdown,
  conversationToText,
  diagnosticsText,
  explainPrompt,
  extractVariables,
  feedbackIssueUrl,
  fillTemplate,
  formatBytes,
  markdownToHtml,
  parseTags,
  rankBySearch,
  safeFileName,
  searchScore,
  sortFavorites,
  summarizePrompt,
  toggleSelection,
  wordCount,
} from '../src/lib/features.ts';

test('prompt template variables fill and keep missing placeholders', () => {
  assert.deepEqual(extractVariables('总结 {{内容}} 成 {{ 条数 }} 条 {{内容}}'), ['内容', '条数']);
  assert.equal(fillTemplate('把 {{内容}} 总结成 {{条数}} 条', { 内容: 'abc' }), '把 abc 总结成 {{条数}} 条');
  assert.equal(fillTemplate('无变量', {}), '无变量');
});

test('parseTags splits, dedups, strips hash, caps', () => {
  assert.deepEqual(parseTags('#工作 常用，工作、测试'), ['工作', '常用', '测试']);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`).join(' ')).length, 12);
  assert.deepEqual(collectTags([{ tags: ['a', 'b'] }, { tags: ['a'] }]), ['a', 'b']);
});

test('search scoring ranks exact > prefix > substring > fuzzy', () => {
  assert.ok(searchScore('Muse', ['Muse']) > searchScore('Muse', ['Muse 2']));
  assert.ok(searchScore('Muse', ['Muse 2']) > searchScore('Muse', ['my Muse acct']));
  assert.ok(searchScore('Muse', ['my Muse acct']) > searchScore('mse', ['Muse']));
  assert.equal(searchScore('zzz', ['Muse']), 0);
  const ranked = rankBySearch(
    [{ name: '备用 DeepSeek' }, { name: 'DeepSeek 主力' }, { name: 'Kimi' }],
    'deepseek',
    (x) => [x.name]
  );
  assert.deepEqual(ranked.map((x) => x.name), ['DeepSeek 主力', '备用 DeepSeek']);
});

test('conversation export formats carry title, account, url, body', () => {
  const page = { title: '对话一', url: 'https://muse.ai/x', text: '你好\n世界', selection: '' };
  const md = conversationToMarkdown(page, '主力号', new Date('2026-12-12T10:00:00'));
  assert.match(md, /^# 对话一/);
  assert.match(md, /账号：主力号/);
  assert.match(md, /你好\n世界/);
  const txt = conversationToText(page, '主力号');
  assert.match(txt, /来源：https:\/\/muse\.ai\/x/);
  assert.equal(safeFileName('a/b:c*d?e'), 'a b c d e');
  assert.equal(safeFileName('///'), 'ai-pro-export');
});

test('favorites sort pinned first then newest', () => {
  const sorted = sortFavorites([
    { id: 'a', pinned: false, createdAt: 30 },
    { id: 'b', pinned: true, createdAt: 10 },
    { id: 'c', pinned: false, createdAt: 20 },
  ]);
  assert.deepEqual(sorted.map((f) => f.id), ['b', 'a', 'c']);
});

test('formatBytes', () => {
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(0), '0 B');
});

test('summarize/explain builders', () => {
  const page = { title: 'T', url: 'https://x.example', text: 'body', selection: '' };
  assert.match(summarizePrompt(page), /总结下面这个页面（T）/);
  assert.match(explainPrompt('  abc '), /解释下面这段内容[\s\S]*abc/);
});

test('diagnostics and feedback url', () => {
  const diag = diagnosticsText({ version: '1.8.0', platform: 'Win32', accountCount: 5, activeCount: 2, totalMemoryMB: 640, theme: 'dark' });
  assert.match(diag, /AI Pro 1\.8\.0/);
  assert.match(diag, /账号：5 个（在线 2）/);
  assert.match(feedbackIssueUrl(diag), /github\.com\/fuckhw-bot\/muse-desk-optimized\/issues\/new/);
});

test('markdown safety, word count', () => {
  const html = markdownToHtml('# 标题\n- **粗**\n<script>alert(1)</script>\n[链接](https://example.com) [坏](javascript:x)');
  assert.match(html, /<h3>标题<\/h3>/);
  assert.match(html, /<strong>粗<\/strong>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /href="https:\/\/example\.com"/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.equal(wordCount('你好 world 123'), 4);
});

test('backup due, batch selection', () => {
  assert.equal(backupDue(0, 1, 1000), true);
  assert.equal(backupDue(1000, 1, 1000 + 3600000), false);
  assert.equal(backupDue(0, 0, 1000), false);
  const sel = toggleSelection(new Set(['a']), 'b');
  assert.deepEqual([...sel].sort(), ['a', 'b']);
  assert.deepEqual([...toggleSelection(sel, 'a')], ['b']);
});
