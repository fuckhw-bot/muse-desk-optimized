/**
 * Pure logic for the desktop toolbox (prompts / favorites / export /
 * account tools / system tools). Pruned: gimmick, duplicate and
 * half-baked features were removed rather than kept as dead entries.
 * No Electron / DOM imports so unit tests can load it directly with
 * `node --experimental-strip-types`.
 */

// ---------------------------------------------------------------- types
export interface PromptTemplate {
  id: string;
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  useCount: number;
  updatedAt: number;
}
export interface QuickPhrase {
  id: string;
  text: string;
  useCount: number;
}
export interface FavoriteItem {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  accountId: string;
  accountName: string;
  tags: string[];
  pinned: boolean;
  createdAt: number;
}

// ------------------------------------------------------- prompt templates
export function extractVariables(body: string): string[] {
  const seen: string[] = [];
  for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const name = m[1].trim();
    if (name && !seen.includes(name)) seen.push(name);
  }
  return seen;
}

export function fillTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_all, name: string) => {
    const v = values[name.trim()];
    return v === undefined || v === '' ? `{{${name.trim()}}}` : v;
  });
}

export const BUILTIN_PROMPTS: Omit<PromptTemplate, 'id' | 'useCount' | 'updatedAt'>[] = [
  { title: '总结要点', category: '效率', pinned: true, body: '请把下面内容总结成不超过 {{条数}} 条要点，每条一句话，并标注最重要的一条：\n\n{{内容}}' },
  { title: '润色改写', category: '写作', pinned: false, body: '请润色下面这段文字，语气{{语气}}，保持原意，不要扩写：\n\n{{原文}}' },
  { title: '代码评审', category: '编程', pinned: false, body: '请评审下面这段 {{语言}} 代码，指出 bug、性能问题和可读性问题，按严重程度排序并给出修改示例：\n\n```\n{{代码}}\n```' },
  { title: '翻译并解释', category: '翻译', pinned: false, body: '请把下面内容翻译成{{目标语言}}，并解释其中 3 个关键术语：\n\n{{原文}}' },
  { title: '头脑风暴', category: '效率', pinned: false, body: '围绕「{{主题}}」给我 10 个想法，从保守到大胆排序，每个想法一句话说明价值和风险。' },
  { title: '周报生成', category: '写作', pinned: false, body: '根据下面工作记录生成一份简洁周报（完成事项 / 进行中 / 下周计划 / 需要协助）：\n\n{{记录}}' },
];

export const BUILTIN_PHRASES: string[] = [
  '请继续',
  '请用中文回答',
  '请给出具体例子',
  '请一步步推理',
  '请简短回答，不要展开',
  '请把结论放在最前面',
  '还有其他方案吗？请对比优缺点',
  '请检查上面的回答有没有错误',
];

// ------------------------------------------------------------------ tags
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[,，、\s]+/)) {
    const t = raw.trim().replace(/^#/, '');
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 12);
}

export function collectTags(items: { tags?: string[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const it of items) for (const t of it.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

// ------------------------------------------------------------- searching
/** Score a haystack against a query: exact > prefix > substring > subsequence. */
export function searchScore(query: string, fields: (string | undefined)[]): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  let best = 0;
  for (const f of fields) {
    if (!f) continue;
    const s = f.toLowerCase();
    if (s === q) best = Math.max(best, 100);
    else if (s.startsWith(q)) best = Math.max(best, 80);
    else if (s.includes(q)) best = Math.max(best, 60);
    else {
      // subsequence match (fuzzy)
      let i = 0;
      for (const ch of s) if (ch === q[i]) i += 1;
      if (i === q.length) best = Math.max(best, 30);
    }
  }
  return best;
}

export function rankBySearch<T>(items: T[], query: string, fields: (item: T) => (string | undefined)[]): T[] {
  if (!query.trim()) return items;
  return items
    .map((item) => ({ item, score: searchScore(query, fields(item)) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);
}

// --------------------------------------------------------- export format
export interface PageExtract {
  title: string;
  url: string;
  text: string;
  selection: string;
}

export function conversationToMarkdown(page: PageExtract, accountName: string, at = new Date()): string {
  const body = page.text.trim();
  return [
    `# ${page.title || accountName || '对话导出'}`,
    '',
    `- 账号：${accountName || '—'}`,
    `- 来源：${page.url}`,
    `- 导出时间：${at.toLocaleString('zh-CN')}`,
    '',
    '---',
    '',
    body,
    '',
  ].join('\n');
}

export function conversationToText(page: PageExtract, accountName: string, at = new Date()): string {
  return [
    page.title || accountName || '对话导出',
    `账号：${accountName || '—'}  来源：${page.url}  导出：${at.toLocaleString('zh-CN')}`,
    '----------------------------------------',
    '',
    page.text.trim(),
    '',
  ].join('\n');
}

export function safeFileName(name: string, fallback = 'ai-pro-export'): string {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return clean || fallback;
}

// -------------------------------------------------------------- favorites
export function sortFavorites(list: FavoriteItem[]): FavoriteItem[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
}

// ------------------------------------------------------------------ bytes
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

// ----------------------------------------------------- summarize / explain
export function summarizePrompt(page: PageExtract): string {
  const text = page.text.trim().slice(0, 6000);
  return `请总结下面这个页面（${page.title || page.url}）的核心内容：先一句话结论，再列不超过 5 条要点，最后给出值得追问的问题。\n\n${text}`;
}

export function explainPrompt(selection: string): string {
  return `请解释下面这段内容，说明它在说什么、为什么重要，并举一个例子：\n\n${selection.trim().slice(0, 4000)}`;
}

// ------------------------------------------------------------ diagnostics
export function diagnosticsText(info: {
  version: string;
  platform: string;
  accountCount: number;
  activeCount: number;
  totalMemoryMB: number;
  theme: string;
  at?: Date;
}): string {
  return [
    `AI Pro ${info.version} 诊断信息`,
    `时间：${(info.at ?? new Date()).toLocaleString('zh-CN')}`,
    `系统：${info.platform}`,
    `账号：${info.accountCount} 个（在线 ${info.activeCount}）`,
    `内存占用：${info.totalMemoryMB} MB`,
    `主题：${info.theme}`,
  ].join('\n');
}

export function feedbackIssueUrl(diag: string): string {
  const title = encodeURIComponent('[反馈] ');
  const body = encodeURIComponent(`问题描述：\n\n\n---\n${diag}`);
  return `https://github.com/fuckhw-bot/muse-desk-optimized/issues/new?title=${title}&body=${body}`;
}

// --------------------------------------------------------- markdown (safe)
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Minimal safe markdown → HTML for per-account memos. Input is escaped first. */
export function markdownToHtml(md: string): string {
  const lines = escapeHtml(md).split('\n');
  const out: string[] = [];
  let inList = false;
  const inline = (s: string) =>
    s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  for (const line of lines) {
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^[-*]\s+(.*)$/.exec(line);
    if (li) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(li[1])}</li>`);
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }
    if (h) out.push(`<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

export function wordCount(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const words = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) ?? []).length;
  return cjk + words;
}

// ------------------------------------------------------------------ backup
export function backupDue(lastAt: number, intervalDays: number, now = Date.now()): boolean {
  if (intervalDays <= 0) return false;
  if (!lastAt) return true;
  return now - lastAt >= intervalDays * 86400000;
}

// ------------------------------------------------------------------- batch
export function toggleSelection(selected: Set<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

// --------------------------------------------------------------- shortcuts
export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Ctrl/Cmd + K', action: '命令面板（搜一搜）' },
  { keys: 'Ctrl/Cmd + 1…9', action: '切换到第 N 个账号' },
  { keys: 'Ctrl/Cmd + ↑ / ↓', action: '上一个 / 下一个账号' },
  { keys: 'Ctrl/Cmd + Tab', action: '循环切换账号' },
  { keys: 'Ctrl/Cmd + Shift + S', action: '智能切换（同平台最久未用）' },
  { keys: 'Ctrl/Cmd + F', action: '页面内查找' },
  { keys: 'Ctrl/Cmd + T / W', action: '新建 / 关闭子标签页' },
  { keys: 'Ctrl/Cmd + N', action: '添加朋友（新账号）' },
  { keys: 'Ctrl/Cmd + \\', action: '双账号分屏开关' },
  { keys: 'Ctrl/Cmd + M', action: '迷你伴侣小窗' },
  { keys: 'Ctrl/Cmd + L', action: '锁定应用（需先设 PIN）' },
  { keys: 'Ctrl/Cmd + ,', action: '打开设置' },
  { keys: 'Ctrl/Cmd + R', action: '刷新当前页面' },
  { keys: 'Ctrl/Cmd + + / − / 0', action: '页面放大 / 缩小 / 还原' },
  { keys: 'Alt + Shift + M（可改）', action: '全局显示 / 隐藏窗口' },
];

