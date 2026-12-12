import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceReminder,
  backupDue,
  buildDeepLink,
  clampFontScale,
  clampZoom,
  collectTags,
  conversationToMarkdown,
  conversationToText,
  decodeShareConfig,
  diagnosticsText,
  dueReminders,
  encodeQrMatrix,
  encodeShareConfig,
  explainPrompt,
  extractVariables,
  feedbackIssueUrl,
  fillTemplate,
  formatBytes,
  formatDuration,
  healthScore,
  markdownToHtml,
  parseDeepLink,
  parseTags,
  pushClipboardHistory,
  pushRecentFile,
  qrCapacityBytes,
  rankBySearch,
  readingModeFilter,
  recordUsageOpen,
  recordUsageSeconds,
  safeFileName,
  searchScore,
  sortFavorites,
  summarizePrompt,
  t,
  themeByTime,
  toggleSelection,
  translateUrl,
  usageToCsv,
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

test('clipboard history dedups, caps, keeps pinned', () => {
  let list = [];
  list = pushClipboardHistory(list, 'one', 1, 3);
  list = pushClipboardHistory(list, 'two', 2, 3);
  list = pushClipboardHistory(list, 'one', 3, 3);
  assert.equal(list.length, 2);
  assert.equal(list[0].text, 'one');
  list = list.map((e) => (e.text === 'two' ? { ...e, pinned: true } : e));
  list = pushClipboardHistory(list, 'three', 4, 3);
  list = pushClipboardHistory(list, 'four', 5, 3);
  assert.ok(list.some((e) => e.text === 'two' && e.pinned));
  assert.ok(list.length <= 3);
  assert.equal(pushClipboardHistory(list, '   ', 6), list);
});

test('favorites sort pinned first then newest', () => {
  const sorted = sortFavorites([
    { id: 'a', pinned: false, createdAt: 30 },
    { id: 'b', pinned: true, createdAt: 10 },
    { id: 'c', pinned: false, createdAt: 20 },
  ]);
  assert.deepEqual(sorted.map((f) => f.id), ['b', 'a', 'c']);
});

test('usage stats accumulate and export csv', () => {
  let usage = {};
  usage = recordUsageOpen(usage, 'a1', 100);
  usage = recordUsageOpen(usage, 'a1', 200);
  usage = recordUsageSeconds(usage, 'a1', 90.4, 300);
  assert.deepEqual(usage.a1, { opens: 2, seconds: 90, lastAt: 300 });
  assert.equal(recordUsageSeconds(usage, 'a1', 0), usage);
  const csv = usageToCsv([{ name: '主力,号', opens: 2, seconds: 90 }]);
  assert.match(csv, /"主力,号",2,90,1\.5/);
  assert.equal(formatDuration(45), '45 秒');
  assert.equal(formatDuration(3660), '1 小时 1 分');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(0), '0 B');
});

test('reminders due and advance repeat', () => {
  const daily = { id: 'r1', accountId: 'a', accountName: 'A', text: 'x', dueAt: 1000, repeat: 'daily', done: false };
  const once = { ...daily, id: 'r2', repeat: 'none' };
  assert.equal(dueReminders([daily, once, { ...daily, id: 'r3', dueAt: 999999 }], 2000).length, 2);
  assert.equal(advanceReminder(once, 2000).done, true);
  const advanced = advanceReminder(daily, 1000 + 3 * 86400000);
  assert.ok(advanced.dueAt > 1000 + 3 * 86400000);
  assert.equal(advanced.done, false);
});

test('theme by time wraps midnight; zoom/font clamps', () => {
  assert.equal(themeByTime(20, 19, 7), 'dark');
  assert.equal(themeByTime(3, 19, 7), 'dark');
  assert.equal(themeByTime(12, 19, 7), 'light');
  assert.equal(themeByTime(7, 19, 7), 'light');
  assert.equal(clampZoom(3), 2);
  assert.equal(clampZoom(0.1), 0.5);
  assert.equal(clampZoom(1.13), 1.15);
  assert.equal(clampFontScale(2), 1.3);
  assert.equal(clampFontScale(0.5), 0.85);
});

test('translate/summarize/explain builders', () => {
  assert.match(translateUrl('hello world', 'zh-CN'), /tl=zh-CN&text=hello%20world/);
  const page = { title: 'T', url: 'https://x.example', text: 'body', selection: '' };
  assert.match(summarizePrompt(page), /总结下面这个页面（T）/);
  assert.match(explainPrompt('  abc '), /解释下面这段内容[\s\S]*abc/);
});

test('deep link round trip and rejection', () => {
  assert.equal(buildDeepLink('abc-123'), 'aipro://account/abc-123');
  assert.deepEqual(parseDeepLink('aipro://account/abc-123?x=1'), { accountId: 'abc-123' });
  assert.equal(parseDeepLink('https://example.com/account/abc'), null);
  assert.equal(parseDeepLink('aipro://settings'), null);
});

test('share config round trip with CJK and validation', () => {
  const code = encodeShareConfig({ v: 1, name: '主力号', url: 'https://muse.ai', platform: 'muse', tags: ['工作'], group: '工作组' });
  assert.match(code, /^AIPRO1\./);
  const decoded = decodeShareConfig(code);
  assert.equal(decoded.name, '主力号');
  assert.deepEqual(decoded.tags, ['工作']);
  assert.equal(decoded.group, '工作组');
  assert.equal(decodeShareConfig('AIPRO1.!!!'), null);
  assert.equal(decodeShareConfig('hello'), null);
  const evil = encodeShareConfig({ v: 1, name: 'x', url: 'javascript:alert(1)' });
  assert.equal(decodeShareConfig(evil), null);
});

test('diagnostics and feedback url', () => {
  const diag = diagnosticsText({ version: '1.8.0', platform: 'Win32', accountCount: 5, activeCount: 2, totalMemoryMB: 640, theme: 'dark' });
  assert.match(diag, /AI Pro 1\.8\.0/);
  assert.match(diag, /账号：5 个（在线 2）/);
  assert.match(feedbackIssueUrl(diag), /github\.com\/fuckhw-bot\/muse-desk-optimized\/issues\/new/);
});

test('health score penalizes login/memory/cooldown', () => {
  assert.equal(healthScore({ status: 'active', memoryMB: 200 }).score, 100);
  assert.ok(healthScore({ status: 'active', needsLogin: true }).score < 70);
  assert.ok(healthScore({ status: 'error', authExpired: true }).score <= 20);
  assert.equal(healthScore(undefined).label, '待机');
  assert.ok(healthScore({ status: 'active' }, Date.now() + 60000).score < 100);
});

test('reading filter, markdown safety, word count', () => {
  assert.equal(readingModeFilter('off'), '');
  assert.match(readingModeFilter('sepia'), /sepia/);
  const html = markdownToHtml('# 标题\n- **粗**\n<script>alert(1)</script>\n[链接](https://example.com) [坏](javascript:x)');
  assert.match(html, /<h3>标题<\/h3>/);
  assert.match(html, /<strong>粗<\/strong>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /href="https:\/\/example\.com"/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.equal(wordCount('你好 world 123'), 4);
});

test('recent files dedup/cap, backup due, batch selection, i18n', () => {
  let files = pushRecentFile([], { path: '/a', name: 'a', at: 1, kind: 'x' });
  files = pushRecentFile(files, { path: '/b', name: 'b', at: 2, kind: 'x' });
  files = pushRecentFile(files, { path: '/a', name: 'a', at: 3, kind: 'x' });
  assert.deepEqual(files.map((f) => f.path), ['/a', '/b']);
  assert.equal(backupDue(0, 1, 1000), true);
  assert.equal(backupDue(1000, 1, 1000 + 3600000), false);
  assert.equal(backupDue(0, 0, 1000), false);
  const sel = toggleSelection(new Set(['a']), 'b');
  assert.deepEqual([...sel].sort(), ['a', 'b']);
  assert.deepEqual([...toggleSelection(sel, 'a')], ['b']);
  assert.equal(t('en', 'discover'), 'Discover');
  assert.equal(t('zh', 'discover'), '发现');
  assert.equal(t('en', 'unknown-key'), 'unknown-key');
});

test('QR encoder: structure, format bits, capacity', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(qrCapacityBytes), [14, 26, 42, 62, 84, 106]);
  const grid = encodeQrMatrix('aipro://account/12345678-1234-1234-1234-123456789abc');
  assert.equal(grid.length, 33); // version 4
  // finder patterns in three corners
  for (const [ox, oy] of [[0, 0], [26, 0], [0, 26]]) {
    assert.equal(grid[oy][ox], true);
    assert.equal(grid[oy + 1][ox + 1], false);
    assert.equal(grid[oy + 3][ox + 3], true);
  }
  // timing pattern alternates
  assert.equal(grid[6][8], true);
  assert.equal(grid[6][9], false);
  // dark module
  assert.equal(grid[grid.length - 8][8], true);
  // format bits for EC-M mask 0 = 101010000010010 (bit14..bit0)
  const expected = 0b101010000010010;
  let first = 0;
  const positions = [];
  for (let i = 0; i <= 5; i++) positions.push([8, i]);
  positions.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i <= 14; i++) positions.push([14 - i, 8]);
  positions.forEach(([x, y], i) => { if (grid[y][x]) first |= 1 << i; });
  assert.equal(first, expected);
  // second copy agrees
  let second = 0;
  for (let i = 0; i <= 7; i++) if (grid[8][grid.length - 1 - i]) second |= 1 << i;
  for (let i = 8; i <= 14; i++) if (grid[grid.length - 15 + i][8]) second |= 1 << i;
  assert.equal(second, expected);
  // determinism + overflow
  assert.deepEqual(encodeQrMatrix('hello'), encodeQrMatrix('hello'));
  assert.equal(encodeQrMatrix('x'.repeat(107)), null);
  assert.equal(encodeQrMatrix('hi').length, 21);
});
