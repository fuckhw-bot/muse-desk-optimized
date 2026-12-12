/**
 * Pure logic for the 1.8.0 desktop feature set (toolbox).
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
export interface ClipboardEntry {
  id: string;
  text: string;
  pinned: boolean;
  createdAt: number;
}
export interface ReminderItem {
  id: string;
  accountId: string;
  accountName: string;
  text: string;
  dueAt: number;
  repeat: 'none' | 'daily' | 'weekly';
  done: boolean;
}
export interface UsageEntry {
  opens: number;
  seconds: number;
  lastAt: number;
}
export interface RecentFileItem {
  path: string;
  name: string;
  at: number;
  kind: string;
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

// ------------------------------------------------------- clipboard history
export function pushClipboardHistory(
  list: ClipboardEntry[],
  text: string,
  now = Date.now(),
  cap = 50
): ClipboardEntry[] {
  const clean = text.trim();
  if (!clean) return list;
  const existing = list.find((e) => e.text === clean);
  const entry: ClipboardEntry = existing
    ? { ...existing, createdAt: now }
    : { id: `clip-${now}-${Math.random().toString(36).slice(2, 8)}`, text: clean.slice(0, 4000), pinned: false, createdAt: now };
  const rest = list.filter((e) => e.text !== clean);
  const merged = [entry, ...rest];
  // pinned entries are never evicted by the cap
  const pinned = merged.filter((e) => e.pinned);
  const unpinned = merged.filter((e) => !e.pinned).slice(0, Math.max(0, cap - pinned.length));
  const keep = new Set([...pinned, ...unpinned].map((e) => e.id));
  return merged.filter((e) => keep.has(e.id)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
}

// -------------------------------------------------------------- favorites
export function sortFavorites(list: FavoriteItem[]): FavoriteItem[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
}

// ------------------------------------------------------------------ usage
export function recordUsageOpen(
  usage: Record<string, UsageEntry>,
  accountId: string,
  now = Date.now()
): Record<string, UsageEntry> {
  const prev = usage[accountId] ?? { opens: 0, seconds: 0, lastAt: 0 };
  return { ...usage, [accountId]: { opens: prev.opens + 1, seconds: prev.seconds, lastAt: now } };
}

export function recordUsageSeconds(
  usage: Record<string, UsageEntry>,
  accountId: string,
  seconds: number,
  now = Date.now()
): Record<string, UsageEntry> {
  if (seconds <= 0) return usage;
  const prev = usage[accountId] ?? { opens: 0, seconds: 0, lastAt: 0 };
  return { ...usage, [accountId]: { ...prev, seconds: prev.seconds + Math.round(seconds), lastAt: now } };
}

export function usageToCsv(rows: { name: string; opens: number; seconds: number }[]): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return ['账号,打开次数,使用秒数,使用分钟', ...rows.map((r) => `${esc(r.name)},${r.opens},${r.seconds},${(r.seconds / 60).toFixed(1)}`)].join('\n');
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} 秒`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

// -------------------------------------------------------------- reminders
export function dueReminders(list: ReminderItem[], now = Date.now()): ReminderItem[] {
  return list.filter((r) => !r.done && r.dueAt <= now);
}

export function advanceReminder(r: ReminderItem, now = Date.now()): ReminderItem {
  if (r.repeat === 'none') return { ...r, done: true };
  const step = r.repeat === 'daily' ? 86400000 : 7 * 86400000;
  let due = r.dueAt;
  while (due <= now) due += step;
  return { ...r, dueAt: due, done: false };
}

// ------------------------------------------------------------ theme / zoom
/** Dark when hour is in [darkStart, darkEnd) wrapping past midnight. */
export function themeByTime(hour: number, darkStart = 19, darkEnd = 7): 'light' | 'dark' {
  if (darkStart === darkEnd) return 'light';
  if (darkStart < darkEnd) return hour >= darkStart && hour < darkEnd ? 'dark' : 'light';
  return hour >= darkStart || hour < darkEnd ? 'dark' : 'light';
}

export function clampZoom(z: number): number {
  return Math.min(2, Math.max(0.5, Math.round(z * 20) / 20));
}
export function clampFontScale(s: number): number {
  return Math.min(1.3, Math.max(0.85, Math.round(s * 20) / 20));
}

// ------------------------------------------------- translate / summarize
export function translateUrl(text: string, target: 'zh-CN' | 'en' = 'zh-CN'): string {
  const q = encodeURIComponent(text.slice(0, 1800));
  return `https://translate.google.com/?sl=auto&tl=${target}&text=${q}&op=translate`;
}

export function summarizePrompt(page: PageExtract): string {
  const text = page.text.trim().slice(0, 6000);
  return `请总结下面这个页面（${page.title || page.url}）的核心内容：先一句话结论，再列不超过 5 条要点，最后给出值得追问的问题。\n\n${text}`;
}

export function explainPrompt(selection: string): string {
  return `请解释下面这段内容，说明它在说什么、为什么重要，并举一个例子：\n\n${selection.trim().slice(0, 4000)}`;
}

// ------------------------------------------------------------- deep link
export function buildDeepLink(accountId: string): string {
  return `aipro://account/${encodeURIComponent(accountId)}`;
}

export function parseDeepLink(url: string): { accountId: string } | null {
  const m = /^aipro:\/\/account\/([^/?#]+)/i.exec(url.trim());
  if (!m) return null;
  try {
    return { accountId: decodeURIComponent(m[1]) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------- share config
export interface ShareConfig {
  v: 1;
  name: string;
  url: string;
  platform?: string;
  tags?: string[];
  group?: string;
}

export function encodeShareConfig(cfg: ShareConfig): string {
  // Compact keys so the code fits a QR matrix (<=106 bytes) in typical cases.
  const json = JSON.stringify({
    v: 1, n: cfg.name, u: cfg.url, p: cfg.platform,
    t: cfg.tags?.length ? cfg.tags : undefined,
    g: cfg.group || undefined,
  });
  const b64 = typeof btoa === 'function'
    ? btoa(unescape(encodeURIComponent(json)))
    : Buffer.from(json, 'utf-8').toString('base64');
  return `AIPRO1.${b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export function decodeShareConfig(code: string): ShareConfig | null {
  const m = /^AIPRO1\.([A-Za-z0-9_-]+)$/.exec(code.trim());
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function'
      ? decodeURIComponent(escape(atob(b64)))
      : Buffer.from(b64, 'base64').toString('utf-8');
    const raw = JSON.parse(json) as Record<string, unknown>;
    const parsed: ShareConfig = {
      v: 1,
      name: (raw.name ?? raw.n) as string,
      url: (raw.url ?? raw.u) as string,
      platform: (raw.platform ?? raw.p) as string | undefined,
      tags: (raw.tags ?? raw.t) as string[] | undefined,
      group: (raw.group ?? raw.g) as string | undefined,
    };
    if (typeof parsed.name !== 'string' || typeof parsed.url !== 'string') return null;
    if (!/^https?:\/\//i.test(parsed.url)) return null;
    return { ...parsed, tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 12) : [] };
  } catch {
    return null;
  }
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

// ----------------------------------------------------------------- health
export function healthScore(rt: {
  status: string;
  needsLogin?: boolean;
  authExpired?: boolean;
  profileSyncState?: string;
  memoryMB?: number;
  lastActiveAt?: number;
} | undefined, cooldownUntil?: number | null, now = Date.now()): { score: number; label: string } {
  if (!rt) return { score: 50, label: '待机' };
  let score = 100;
  if (rt.status === 'error') score -= 50;
  if (rt.status === 'sleeping') score -= 10;
  if (rt.needsLogin || rt.profileSyncState === 'not_logged_in') score -= 35;
  if (rt.authExpired) score -= 40;
  if (rt.profileSyncState === 'sync_failed') score -= 10;
  if (rt.profileSyncState === 'sync_uncertain') score -= 5;
  if ((rt.memoryMB ?? 0) > 800) score -= 15;
  else if ((rt.memoryMB ?? 0) > 500) score -= 8;
  if (cooldownUntil && cooldownUntil > now) score -= 20;
  score = Math.max(0, Math.min(100, score));
  const label = score >= 85 ? '健康' : score >= 60 ? '注意' : score >= 35 ? '异常' : '需处理';
  return { score, label };
}

// ------------------------------------------------------------ reading mode
export type ReadingMode = 'off' | 'contrast' | 'sepia' | 'night';
export function readingModeFilter(mode: ReadingMode): string {
  switch (mode) {
    case 'contrast': return 'contrast(1.15) saturate(1.05)';
    case 'sepia': return 'sepia(0.35) contrast(1.02) brightness(0.98)';
    case 'night': return 'brightness(0.82) contrast(1.05) sepia(0.18)';
    default: return '';
  }
}

// -------------------------------------------------------------- sound theme
export type SoundTheme = 'none' | 'chime' | 'soft' | 'alert';
export const SOUND_THEMES: Record<SoundTheme, { label: string; notes: [number, number][] }> = {
  none: { label: '静音', notes: [] },
  chime: { label: '清脆铃声', notes: [[880, 0], [1318, 0.12]] },
  soft: { label: '柔和提示', notes: [[523, 0], [659, 0.16]] },
  alert: { label: '醒目提醒', notes: [[1046, 0], [1046, 0.14], [1568, 0.28]] },
};

// ------------------------------------------------------------ avatar frame
export type AvatarFrame = 'none' | 'blue' | 'gold' | 'round' | 'double';
export const AVATAR_FRAMES: Record<AvatarFrame, { label: string; style: Record<string, string> }> = {
  none: { label: '无边框', style: {} },
  blue: { label: '蓝色描边', style: { boxShadow: '0 0 0 2px #1677FF' } },
  gold: { label: '金色描边', style: { boxShadow: '0 0 0 2px #E0A526' } },
  round: { label: '圆形头像', style: { borderRadius: '9999px' } },
  double: { label: '双层描边', style: { boxShadow: '0 0 0 2px var(--wf-list), 0 0 0 4px #1677FF' } },
};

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

// ------------------------------------------------------------ recent files
export function pushRecentFile(list: RecentFileItem[], item: RecentFileItem, cap = 30): RecentFileItem[] {
  return [item, ...list.filter((f) => f.path !== item.path)].slice(0, cap);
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

// -------------------------------------------------------------------- i18n
export type UiLang = 'zh' | 'en';
export const I18N: Record<string, { zh: string; en: string }> = {
  messages: { zh: '消息', en: 'Chats' },
  contacts: { zh: '通讯录', en: 'Contacts' },
  discover: { zh: '发现', en: 'Discover' },
  me: { zh: '我的', en: 'Me' },
  settings: { zh: '设置', en: 'Settings' },
  search: { zh: '搜索', en: 'Search' },
  addFriend: { zh: '添加朋友', en: 'Add account' },
  toolbox: { zh: '工具箱', en: 'Toolbox' },
  prompts: { zh: '提示词库', en: 'Prompts' },
  favorites: { zh: '收藏夹', en: 'Favorites' },
  exportShare: { zh: '导出与分享', en: 'Export & Share' },
  accountTools: { zh: '账号工具', en: 'Account tools' },
  efficiency: { zh: '效率工具', en: 'Efficiency' },
  systemTools: { zh: '系统工具', en: 'System' },
};
export function t(lang: UiLang, key: string): string {
  return I18N[key]?.[lang] ?? I18N[key]?.zh ?? key;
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

// --------------------------------------------------------------- changelog
export const CHANGELOG_180: { version: string; items: string[] }[] = [
  {
    version: '1.8.3',
    items: [
      '修复头像同步误抓附件文件图标（MD/PDF 等）与会话标题覆盖账号形象/名称',
      '头像与名称候选可信度评分：弱候选不再覆盖已有形象，不确定时保留原形象并标记待确认',
    ],
  },
  {
    version: '1.8.2',
    items: [
      '修复安卓 19 个图标不显示（矢量 pathData 属性写错），全量图标审计+回归检查',
      '桌面端完整性审计：弹窗 Esc/焦点陷阱、死按钮与重复入口清理、对比度与键盘可达性修复、macOS 环境备份修复',
    ],
  },
  {
    version: '1.8.1',
    items: [
      '发现页新增工具箱：提示词库/快捷短语/剪贴板历史、收藏夹、导出与分享、账号工具、效率工具、系统工具',
      '对话导出 Markdown/TXT、聊天截图 PNG、分享卡片图、二维码分享与 aipro:// 深链',
      '账号标签/分组/备忘录、全局搜索、批量操作、健康看板、使用统计、定时提醒',
      '阅读模式、逐账号缩放滑杆、翻译选中、页面总结、查找历史',
      '网络诊断、逐账号缓存管理、存储分析、开机自启、自动备份、更新日志、反馈诊断',
      '新手引导、中英双语外壳、按时段自动深浅色、精细字号、提示音主题、头像框',
    ],
  },
  {
    version: '1.7.3',
    items: ['头像/名称登录后同步', '全面对标微信复查 39 项偏差修复'],
  },
  {
    version: '1.7.2',
    items: ['UI 设计评审修复：对比度、触控目标、字阶、弹窗圆角'],
  },
];

// ---------------------------------------------------------------------- QR
/**
 * Minimal QR encoder: byte mode, EC level M, versions 1–6, fixed mask 0
 * (any mask is valid; format bits declare it). Enough for deep links and
 * short share codes (≤106 bytes). Returns a boolean matrix (true = dark).
 */
const QR_TABLE: { total: number; ecPerBlock: number; blocks: number; align: number[] }[] = [
  { total: 26, ecPerBlock: 10, blocks: 1, align: [] },
  { total: 44, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { total: 70, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { total: 100, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  { total: 134, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  { total: 172, ecPerBlock: 16, blocks: 4, align: [6, 34] },
];

const GF_EXP = new Array<number>(512).fill(0);
const GF_LOG = new Array<number>(256).fill(0);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
}
function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}
function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= gfMul(poly[j], GF_EXP[i]);
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly; // coefficients, lowest degree first, leading coeff last = 1
}
function rsRemainder(data: number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const rem = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift()!;
    rem.push(0);
    for (let i = 0; i < degree; i += 1) {
      rem[i] ^= gfMul(gen[degree - 1 - i], factor);
    }
  }
  return rem;
}

export function qrCapacityBytes(version: number): number {
  const t = QR_TABLE[version - 1];
  return t.total - t.ecPerBlock * t.blocks - 2;
}

export function encodeQrMatrix(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 0;
  for (let v = 1; v <= 6; v += 1) {
    if (bytes.length <= qrCapacityBytes(v)) { version = v; break; }
  }
  if (!version) return null;
  const spec = QR_TABLE[version - 1];
  const dataCodewords = spec.total - spec.ecPerBlock * spec.blocks;

  // bitstream
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  const capacityBits = dataCodewords * 8;
  push(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  for (let pad = 0xec; data.length < dataCodewords; pad ^= 0xec ^ 0x11) data.push(pad);

  // blocks + interleave
  const perBlock = dataCodewords / spec.blocks;
  const blocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let i = 0; i < spec.blocks; i += 1) {
    const block = data.slice(i * perBlock, (i + 1) * perBlock);
    blocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
  }
  const finalBits: number[] = [];
  const pushByte = (b: number) => { for (let i = 7; i >= 0; i -= 1) finalBits.push((b >>> i) & 1); };
  for (let i = 0; i < perBlock; i += 1) for (const b of blocks) pushByte(b[i]);
  for (let i = 0; i < spec.ecPerBlock; i += 1) for (const b of ecBlocks) pushByte(b[i]);
  const remainderBits = version === 1 ? 0 : 7;
  for (let i = 0; i < remainderBits; i += 1) finalBits.push(0);

  // matrix
  const size = 17 + version * 4;
  const grid: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const setFunc = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) {
      grid[y][x] = dark;
      isFunc[y][x] = true;
    }
  };
  // timing
  for (let i = 0; i < size; i += 1) {
    setFunc(i, 6, i % 2 === 0);
    setFunc(6, i, i % 2 === 0);
  }
  // finders + separators
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  // alignment
  for (const cy of spec.align) {
    for (const cx of spec.align) {
      const nearFinder =
        (cx === spec.align[0] && cy === spec.align[0]) ||
        (cx === spec.align[0] && cy === spec.align[spec.align.length - 1]) ||
        (cx === spec.align[spec.align.length - 1] && cy === spec.align[0]);
      if (nearFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  // reserve format areas
  for (let i = 0; i < 9; i += 1) {
    if (!isFunc[8][i]) setFunc(i, 8, false);
    if (!isFunc[i][8]) setFunc(8, i, false);
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(size - 1 - i, 8, false);
    setFunc(8, size - 1 - i, false);
  }
  // data placement, mask 0: flip when (x+y) even
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunc[y][x]) {
          let dark = bitIdx < finalBits.length ? finalBits[bitIdx] === 1 : false;
          bitIdx += 1;
          if ((x + y) % 2 === 0) dark = !dark;
          grid[y][x] = dark;
        }
      }
    }
    upward = !upward;
  }
  // format bits: EC M (00) + mask 000
  const formatData = 0;
  let rem = formatData;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const formatBits = ((formatData << 10) | rem) ^ 0x5412;
  const getBit = (i: number) => ((formatBits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, getBit(i));
  setFunc(8, 7, getBit(6));
  setFunc(8, 8, getBit(7));
  setFunc(7, 8, getBit(8));
  for (let i = 9; i <= 14; i += 1) setFunc(14 - i, 8, getBit(i));
  for (let i = 0; i <= 7; i += 1) setFunc(size - 1 - i, 8, getBit(i));
  for (let i = 8; i <= 14; i += 1) setFunc(8, size - 15 + i, getBit(i));
  setFunc(8, size - 8, true); // dark module
  return grid;
}
