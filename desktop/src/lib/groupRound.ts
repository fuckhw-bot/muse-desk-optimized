/**
 * Group-round status summary (叠号 v0.9.3 compact round bar, adapted):
 * one line — 本轮 done/total plus 进行中/受阻 counts — instead of
 * scanning every account row. Pure; unit-tested.
 */
export type GroupRoundStatus =
  | 'waiting'
  | 'sending'
  | 'polling'
  | 'done'
  | 'timeout'
  | 'failed';

export interface GroupRoundSummary {
  total: number;
  done: number;
  active: number;
  blocked: number;
}

export function summarizeGroupRound(
  rows: ReadonlyArray<{ status: GroupRoundStatus }>
): GroupRoundSummary {
  let done = 0;
  let active = 0;
  let blocked = 0;
  for (const row of rows) {
    if (row.status === 'done') done += 1;
    else if (row.status === 'failed' || row.status === 'timeout') blocked += 1;
    else active += 1;
  }
  return { total: rows.length, done, active, blocked };
}

export function groupRoundSummaryText(summary: GroupRoundSummary): string {
  const parts = [`本轮 ${summary.done}/${summary.total}`];
  if (summary.active > 0) parts.push(`${summary.active} 进行中`);
  if (summary.blocked > 0) parts.push(`${summary.blocked} 受阻`);
  return parts.join(' · ');
}

/**
 * Group-reply settle heuristics (original implementation): a stable
 * reply is not always a finished reply. When the account promises
 * asynchronously generated media, polling should keep waiting; when
 * it asks the user to pick an option, polling should stop at once
 * instead of waiting for a follow-up that cannot come. Pure;
 * unit-tested.
 */
export type GroupMediaKind = 'video' | 'image' | 'audio';

/** Extended polling budgets for async media generation. */
export const GROUP_POLL_VIDEO_MS = 420_000;
export const GROUP_POLL_MEDIA_MS = 180_000;

// Strong commitment wording only. Generic filler such as 请稍等 /
// 处理中 / 稍等一下 says nothing about pending media and must not
// keep a round polling for minutes.
const ASYNC_MEDIA_PROMISE_PATTERNS: RegExp[] = [
  /正在(为你|为您|给你)?(生成|绘制|渲染|制作|出图|出片)/,
  /(这就|马上|立刻|现在就)(为你|为您|给你)?(生成|绘制|渲染|制作|出图|出片)/,
  /(我来|我会|我将|接下来)(为你|为您|给你)?(生成|绘制|渲染|制作|出图|出片)/,
  /生成中[，,、\s]*(请)?(稍候|稍等|耐心等待)[^。！？\n]*(出图|出片|视频|图片|图像|音频|音乐)/,
  /(渲染|生成|制作)完成后/,
  /(出片|出图)后(就|会|再)?(发|给|呈现|展示)/,
  /完成后(就|会)?(发给你|发给您|给你|给您|呈现|展示)/,
  /\b(generating|rendering|creating)\s+(your|the|a|an)\s+(video|image|picture|photo|audio|song|music|clip)\b/i,
  /\b(i'?ll|i will|let me)\s+(generate|create|render|make)\b[^.!?\n]*\b(video|image|picture|photo|audio|song|music|clip)\b/i,
  /\bonce\s+(it'?s|the\s+\w+\s+is)\s+(ready|done|finished)\b/i,
];

export function replyPromisesAsyncMedia(text: string): boolean {
  if (!text) return false;
  return ASYNC_MEDIA_PROMISE_PATTERNS.some((re) => re.test(text));
}

const MEDIA_KIND_PATTERNS: Array<{ kind: GroupMediaKind; re: RegExp }> = [
  { kind: 'video', re: /视频|短片|影片|出片|\bvideo\b|\bclip\b|\bmp4\b/i },
  { kind: 'image', re: /图片|图像|插图|海报|出图|\bimage\b|\bpicture\b|\bphoto\b|\bpng\b|\bjpg\b/i },
  { kind: 'audio', re: /音频|语音|音乐|歌曲|配音|\baudio\b|\bmusic\b|\bsong\b|\bmp3\b/i },
];

function mediaKindIn(text: string): GroupMediaKind | null {
  let best: { kind: GroupMediaKind; index: number } | null = null;
  for (const { kind, re } of MEDIA_KIND_PATTERNS) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.index)) best = { kind, index: m.index };
  }
  return best?.kind ?? null;
}

/** Which media the reply (first) or the prompt (fallback) talks about. */
export function replyMentionsMediaKind(
  text: string,
  prompt?: string | null
): GroupMediaKind | null {
  return mediaKindIn(text || '') ?? (prompt ? mediaKindIn(prompt) : null);
}

const CHOICE_WORDS =
  /选择|选一个|选哪|哪一个|哪一种|哪个|哪种|哪款|还是|要不要|是否需要|prefer|which\s+(one|option|style)|choose|pick\s+one/i;

/** The reply is waiting on the user to pick: it cannot settle further. */
export function replyAsksChoice(text: string): boolean {
  if (!text) return false;
  if (!/[?？]/.test(text)) return false;
  return CHOICE_WORDS.test(text);
}

/**
 * Polling budget (ms from poll start) for one account: the base
 * budget unless the stable reply promises async media, in which case
 * video gets ~420s and image/audio (or an unspecified promise) ~180s.
 * Never shrinks below the base budget.
 */
const REFUSAL_OR_ERROR_PATTERNS: RegExp[] = [
  /无法(生成|绘制|制作|创建|完成|处理|提供|帮助)/,
  /(抱歉|对不起)[^。！？\n]{0,40}(无法|不能|失败|出错)/,
  /(生成|请求|操作|处理)(失败|出错|出现错误|遇到问题)/,
  /\b(i (?:can'?t|cannot|am unable to)|sorry,? (?:i|but))\b[^.!?\n]{0,60}\b(generate|create|make|complete|help)\b/i,
  /\b(generation|request) (?:failed|error)\b/i,
  /\bsomething went wrong\b/i,
];

/**
 * The reply already refused or errored: no async media is coming,
 * so polling must not sit on the extended media budget waiting
 * for it (叠号 v0.9.8+ settle lesson, original word lists).
 */
export function replyLooksRefusalOrError(text: string): boolean {
  if (!text) return false;
  return REFUSAL_OR_ERROR_PATTERNS.some((re) => re.test(text));
}

export function groupPollDeadlineMs(
  prompt: string,
  replySoFar: string,
  baseMs: number
): number {
  // A choice question, an interactive widget placeholder, or a
  // refusal/error settles the round: the promised media cannot
  // arrive without the user, or at all.
  if (replyAsksChoice(replySoFar)
    || replyLooksRefusalOrError(replySoFar)
    || /\[\[(?:hatch_widget|muse_options)/.test(replySoFar)) {
    return baseMs;
  }
  if (!replyPromisesAsyncMedia(replySoFar)) return baseMs;
  const kind = replyMentionsMediaKind(replySoFar, prompt);
  const extended = kind === 'video' ? GROUP_POLL_VIDEO_MS : GROUP_POLL_MEDIA_MS;
  return Math.max(baseMs, extended);
}

/**
 * Remove internal widget placeholders (e.g. [[hatch_widget:...]])
 * from extracted reply text and collapse the blank lines they leave.
 */
/** Media filenames a reply claims to have produced (deduped, capped). */
export function relayMediaNames(reply: string): string[] {
  const names: string[] = [];
  const re = /[\w\-\u4e00-\u9fff]+\.(?:mp4|mov|webm|mkv|png|jpe?g|webp|gif|mp3|wav|m4a|ogg|pdf|zip)/gi;
  for (const m of (reply || '').matchAll(re)) {
    if (!names.includes(m[0])) names.push(m[0]);
    if (names.length >= 8) break;
  }
  return names;
}

/**
 * Relay note (叠号 v0.9.12 group video relay lesson): the next
 * account only receives text, so name the produced media files
 * explicitly instead of letting it assume the video/image itself
 * was attached. Empty when the reply produced no named media.
 */
const MEDIA_EXT_KIND: Record<string, string> = {
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image',
  gif: 'image', mp3: 'audio', wav: 'audio', m4a: 'audio',
  ogg: 'audio', pdf: 'file', zip: 'file',
};

/** "name (kind)" summary so the next member knows a video/image
 *  was produced, not just a filename (叠号 v0.9.13 group_chat). */
export function relayMediaSummary(reply: string): string {
  return relayMediaNames(reply).map((name) => {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    const kind = MEDIA_EXT_KIND[ext];
    return kind ? `${name} (${kind})` : name;
  }).join(', ');
}

export function relayMediaNote(reply: string): string {
  const summary = relayMediaSummary(reply);
  return summary ? `[上一位已产出文件（未随文本传递）: ${summary}]` : '';
}

export function stripWidgetPlaceholders(text: string): string {
  if (!text) return text;
  return text
    .replace(/\[\[hatch_widget(?::[^\]]*)?\]\]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
