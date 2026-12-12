/**
 * Profile (avatar / display-name) candidate validation + overwrite policy.
 *
 * Regression this guards against (user screenshot): a Muse account whose
 * avatar/name had already synced correctly was overwritten by an "MD"
 * markdown-file icon and the chat title "聊天页加载反馈". The old extractor
 * took the single best-scoring circular image in any header/nav/aside/
 * button/a chrome — conversation-list links and message attachments are
 * exactly that shape — took the name from that chrome's aria-label/title
 * (i.e. the conversation title), and the caller overwrote the cache
 * unconditionally on every periodic refresh.
 *
 * Defence in depth, all pure and unit-tested (test/profileValidation):
 *  1. The in-page extractor (lib/profileExtract.ts) only *collects*
 *     candidates with context signals; it never decides.
 *  2. scoreAvatarCandidate / validateDisplayName hard-reject file &
 *     attachment icons, placeholders, tiny / strongly non-square images,
 *     anything inside message content / attachments / conversation lists,
 *     and names that come from conversation titles, headings, page titles
 *     or message text. Survivors get an explicit confidence score.
 *  3. decideProfileUpdate never overwrites a previously good avatar/name
 *     with a lower-confidence candidate. Confidence is persisted on the
 *     account (profileAvatarConfidence / profileNameConfidence) so the
 *     protection survives restarts; legacy caches without a stored score
 *     are treated as LEGACY_CONFIDENCE, so a weak generic candidate can
 *     never clobber them while a real profile candidate still can
 *     (which is also how an already-corrupted cache heals).
 */

export type AvatarCandidateSource =
  | 'api-hook' // identity JSON from a profile/me/account endpoint
  | 'profile-card' // Muse-style profile panel anchored by 已连接 status
  | 'user-menu' // account/profile/user-menu button chrome
  | 'header' // top header bar portrait (Muse split-screen pill, Gemini…)
  | 'sidebar-footer' // bottom-of-sidebar account row (DeepSeek/Kimi/…)
  | 'generic-chrome' // any other header/nav/aside/button image
  | 'unknown';

export interface AvatarCandidateSignals {
  source: AvatarCandidateSource;
  /** Resolved image URL ('' for canvas/video captures). */
  src?: string;
  alt?: string;
  ariaLabel?: string;
  title?: string;
  className?: string;
  testId?: string;
  /** Visible text around the image (file cards show "notes.md · 12 KB"). */
  contextText?: string;
  /** Displayed size in CSS px, when known. */
  width?: number;
  height?: number;
  /** Intrinsic size, when known (img naturalWidth/Height, fetched image). */
  naturalWidth?: number;
  naturalHeight?: number;
  circular?: boolean;
  /** Inside header/nav chrome. */
  inChrome?: boolean;
  /** Inside aside/sidebar (conversation lists live there too). */
  inSidebar?: boolean;
  /** Inside rendered message / markdown / article content. */
  inMessageContent?: boolean;
  /** Inside an attachment / file card. */
  inAttachment?: boolean;
  /** Inside a conversation-history list item / chat link. */
  inConversationList?: boolean;
  /** A canvas/video/background capture exists even without a src URL. */
  hasCapture?: boolean;
}

export interface ScoredCandidate {
  accepted: boolean;
  /** 0..98. Only meaningful when accepted. */
  confidence: number;
  reasons: string[];
  /** Machine-readable hard-reject reason, when rejected. */
  rejectReason?: string;
}

/** Minimum confidence to apply an avatar when there is no cache at all. */
export const AVATAR_MIN_CONFIDENCE = 60;
/** Minimum confidence to apply a name when there is no cache at all. */
export const NAME_MIN_CONFIDENCE = 55;
/**
 * Confidence assumed for a pre-existing cached avatar/name that was stored
 * before confidence persistence existed. Deliberately above what a generic
 * chrome candidate can reach, below a real profile-card / API candidate.
 */
export const LEGACY_CONFIDENCE = 75;

// ------------------------------------------------------------ file icons

const FILE_EXTS =
  'md|markdown|pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz|txt|csv|tsv|json|xml|html?|rtf|odt|ods|odp|epub|mp3|mp4|wav|mov|avi|apk|exe|dmg|iso|log|ya?ml|toml|ini|png|jpe?g|gif|webp|svg|bmp|tiff?';

/** Filename with a document/archive/media extension, e.g. "notes.md". */
const FILENAME_RE = new RegExp(
  `[^\\s/\\\\]+\\.(${FILE_EXTS})(?=$|[\\s"')\\]]|[?#])`,
  'i'
);
/** Basename that IS a file-type glyph: md.svg, icon-pdf.png, pdf-icon… */
const FILE_GLYPH_BASENAME_RE = new RegExp(
  `(^|/)(icon[-_])?(${FILE_EXTS})([-_]icon)?\\.(svg|png|webp|jpe?g|gif)([?#]|$)` +
    `|[-_](${FILE_EXTS})[-_]icon\\.(svg|png|webp|jpe?g|gif)([?#]|$)`,
  'i'
);
// Word-boundary anchored: "profile-card" / "profile-icon" contain the
// substring "file-card" / "file-icon" and must NOT be treated as files.
const FILE_SIGNAL_RE =
  /(^|[-_ /])(file|attachment|document|mime)[-_ ]?(icon|type|thumb|thumbnail|preview|card|glyph)|attachment/i;
/** alt/aria/title that is just a file-type label: "MD", "PDF file"… */
const FILE_LABEL_RE = new RegExp(
  `^(${FILE_EXTS})(\\s+(file|icon|document|文件|图标))?$`,
  'i'
);

function urlPath(src: string): string {
  try {
    return decodeURIComponent(new URL(src).pathname);
  } catch {
    return src.split(/[?#]/)[0];
  }
}

/**
 * True when any signal says "this is a file/attachment glyph, not a person".
 * Checked against src path, alt, aria-label, title, class, testid and the
 * surrounding visible text. Avatar URLs that merely contain a size token
 * like "/md/avatar.jpg" or "?size=md" do NOT match: only a basename that is
 * the file-type glyph itself, a document filename, or explicit
 * file/attachment wording counts.
 */
export function isFileOrAttachmentSignal(c: AvatarCandidateSignals): boolean {
  const labels = [c.alt, c.ariaLabel, c.title].filter(Boolean) as string[];
  for (const label of labels) {
    const t = label.trim();
    if (FILE_LABEL_RE.test(t)) return true;
    if (FILENAME_RE.test(t)) return true;
    if (/附件|attachment/i.test(t)) return true;
  }
  const meta = `${c.className ?? ''} ${c.testId ?? ''}`;
  if (FILE_SIGNAL_RE.test(meta)) return true;
  if (c.contextText) {
    if (FILENAME_RE.test(c.contextText)) return true;
    if (/附件|attachment/i.test(c.contextText)) return true;
  }
  if (c.src) {
    const path = urlPath(c.src);
    if (FILE_GLYPH_BASENAME_RE.test(path)) return true;
    if (/\/(attachments?|file[-_]?icons?|mime[-_]?types?)\//i.test(path)) return true;
    // A document URL itself (…/report.pdf) is never an avatar. Image
    // extensions are fine here; they are judged by the other signals.
    if (new RegExp(`\\.(${FILE_EXTS.replace(/\|png.*$/, '')})([?#]|$)`, 'i').test(path)) {
      return true;
    }
  }
  return false;
}

const PLACEHOLDER_RE =
  /placeholder|default[-_/ ]?(avatar|profile|user|pic)|generic[-_/ ]?avatar|no[-_ ]?avatar|blank[-_ ]?(avatar|profile)|anonymous|guest[-_ ]?(avatar|user)|silhouette|person[-_ ]?(outline|circle)|account[-_ ]?circle|avatar[-_ ]?placeholder|empty[-_ ]?avatar|unlogged|not[-_ ]?logged/i;
const BRAND_RE =
  /favicon|brand[-_ ]?logo|site[-_ ]?logo|wordmark|qr[-_ ]?code|qrcode|(^|[-_ /])logo([-_ /.]|$)|emoji|sticker/i;
const PROFILE_SIGNAL_RE =
  /avatar|profile|portrait|headshot|user[-_ ]?(pic|photo|image|menu)|account[-_ ]?(pic|photo|image|menu|button)|google account/i;

function hasProfileSignal(c: AvatarCandidateSignals): boolean {
  const sig = `${c.alt ?? ''} ${c.ariaLabel ?? ''} ${c.title ?? ''} ` +
    `${c.className ?? ''} ${c.testId ?? ''} ${c.src ? urlPath(c.src) : ''}`;
  return PROFILE_SIGNAL_RE.test(sig);
}

function reject(reason: string): ScoredCandidate {
  return { accepted: false, confidence: 0, reasons: [reason], rejectReason: reason };
}

/** Intrinsic-size gate for a fetched/decoded image (main process). */
export function validateAvatarImageDimensions(
  width: number,
  height: number
): ScoredCandidate {
  if (!width || !height) return reject('empty-image');
  if (Math.min(width, height) < 24) return reject('tiny-image');
  const ratio = width / height;
  if (ratio < 0.7 || ratio > 1.43) return reject('non-square-image');
  return { accepted: true, confidence: 0, reasons: ['dimensions-ok'] };
}

const AVATAR_SOURCE_BASE: Record<AvatarCandidateSource, number> = {
  'api-hook': 78,
  'profile-card': 72,
  'user-menu': 72,
  header: 58,
  'sidebar-footer': 56,
  'generic-chrome': 42,
  unknown: 25,
};

export function scoreAvatarCandidate(c: AvatarCandidateSignals): ScoredCandidate {
  // --- hard rejects: context -------------------------------------------
  if (c.inMessageContent) return reject('message-content');
  if (c.inAttachment) return reject('attachment-context');
  if (c.inConversationList) return reject('conversation-list');
  if (isFileOrAttachmentSignal(c)) return reject('file-or-attachment-icon');

  const meta = `${c.alt ?? ''} ${c.ariaLabel ?? ''} ${c.title ?? ''} ` +
    `${c.className ?? ''} ${c.testId ?? ''} ${c.src ? urlPath(c.src) : ''}`;
  if (PLACEHOLDER_RE.test(meta)) return reject('placeholder-avatar');
  if (BRAND_RE.test(meta)) return reject('brand-or-logo');

  const src = (c.src ?? '').trim();
  if (!src && !c.hasCapture) return reject('no-image-source');
  if (/^data:image\/svg\+xml/i.test(src)) return reject('svg-glyph');
  const isSvg = /\.svg([?#]|$)/i.test(src);
  const profileSignal = hasProfileSignal(c);
  // File/default glyphs are usually SVG; real account avatars almost never
  // are. An SVG is only trusted with an explicit profile signal or from
  // the identity API.
  if (isSvg && !profileSignal && c.source !== 'api-hook') return reject('svg-glyph');

  // --- hard rejects: geometry ------------------------------------------
  if (c.width !== undefined && c.height !== undefined) {
    if (c.width <= 0 || c.height <= 0) return reject('not-rendered');
    if (Math.min(c.width, c.height) < 24) return reject('tiny-image');
    if (Math.max(c.width, c.height) > 320) return reject('oversized-image');
    const ratio = c.width / c.height;
    if (ratio < 0.8 || ratio > 1.25) return reject('non-square-image');
  }
  if (c.naturalWidth !== undefined && c.naturalHeight !== undefined &&
      c.naturalWidth > 0 && c.naturalHeight > 0) {
    const dims = validateAvatarImageDimensions(c.naturalWidth, c.naturalHeight);
    if (!dims.accepted) return dims;
  }

  // --- scoring ----------------------------------------------------------
  const reasons: string[] = [`source:${c.source}`];
  let score = AVATAR_SOURCE_BASE[c.source] ?? 25;
  if (profileSignal) { score += 18; reasons.push('profile-signal'); }
  if (c.circular) { score += 10; reasons.push('circular'); }
  if (c.inChrome) { score += 8; reasons.push('chrome'); }
  if (c.inSidebar && c.source === 'generic-chrome') {
    // Sidebars host conversation lists; a generic sidebar image is suspect
    // unless it was classified as the account footer row.
    score -= 8; reasons.push('generic-sidebar');
  }
  if (c.width !== undefined && c.height !== undefined) {
    const ratio = c.width / c.height;
    if (ratio >= 0.92 && ratio <= 1.08) { score += 6; reasons.push('square'); }
    const size = Math.min(c.width, c.height);
    if (size >= 28 && size <= 160) score += 4;
    else if (size > 160) score -= 6;
  }
  if (isSvg) { score -= 25; reasons.push('svg-penalty'); }

  let confidence = Math.max(0, Math.min(98, Math.round(score)));
  if (c.source === 'generic-chrome') {
    // A generic chrome image may seed an empty cache and refresh itself,
    // but must never outrank a legacy cache (75) or any profile signal.
    confidence = Math.min(confidence, 69);
    reasons.push('generic-cap');
  }
  if (confidence < AVATAR_MIN_CONFIDENCE) {
    return {
      accepted: false,
      confidence,
      reasons,
      rejectReason: 'low-confidence',
    };
  }
  return { accepted: true, confidence, reasons };
}

// ------------------------------------------------------------------ names

export type NameCandidateSource =
  | 'api-display-name' // display_name/full_name from identity endpoint
  | 'profile-card' // text inside the Muse profile panel, near the avatar
  | 'user-menu-label' // parsed from an account/user-menu button label
  | 'near-avatar' // single-line text beside an accepted avatar candidate
  | 'generic-label' // aria-label/title of arbitrary chrome (chat links!)
  | 'conversation-title'
  | 'page-title'
  | 'heading'
  | 'message-text'
  | 'unknown';

const NAME_SOURCE_BASE: Partial<Record<NameCandidateSource, number>> = {
  'api-display-name': 88,
  'profile-card': 84,
  'user-menu-label': 78,
  'near-avatar': 62,
  'generic-label': 44,
};

const UI_LABEL_RE =
  /^(muse|muse\s*ai|hark|chatgpt|claude|gemini|grok|perplexity|copilot|poe|deepseek|doubao|kimi|home|settings|profile|account|login|sign\s*in|sign\s*up|register|welcome|chat|new\s*chat|history|search|menu|connected|disconnected|connecting|online|offline|已连接|未连接|连接中|在线|离线|聊天|新对话|新建对话|历史记录|对话记录|搜索|菜单|通话|邀请|消息|登录|注册|首页|设置|个人中心|账号|我的|整理邮件|写一封邮件|总结文档|翻译|润色|avatar|user avatar|profile picture|profile image|头像|用户头像|pro|plus|free|premium|升级|开通会员|免费版|专业版|分享|收藏|复制|编辑|删除|更多|返回|关闭|取消|确认|保存|发送|停止|重新生成|退出登录|帮助|关于|版本|会员|积分|余额|查看主页|编辑资料|个人主页|share|copy|edit|delete|more|back|close|cancel|save|send|stop|regenerate|log out|sign out|help|豆包|千问|文心|元宝|星火|海螺|阶跃)$/i;
/** Sentence / UI-phrase fragments that never appear in a display name. */
const UI_PHRASE_RE =
  /加载|反馈|页面|标题|对话记录|历史记录|新对话|新建对话|聊天页|消息列表|未读消息|正在|请稍候|点击|查看全部|loading|feedback|new chat|chat history|conversation|please wait|click to/i;
const SENTENCE_PUNCT_RE = /[，。！？!?；;：:、…]/;

export function cleanDisplayName(raw: string): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

export function validateDisplayName(
  raw: string,
  source: NameCandidateSource
): ScoredCandidate & { name: string } {
  const name = cleanDisplayName(raw);
  const fail = (reason: string) => ({ ...reject(reason), name });
  const base = NAME_SOURCE_BASE[source];
  if (base === undefined) return fail(`name-source:${source}`);
  if (!name) return fail('empty-name');
  // Length sanity. CJK display names are short; a long CJK string is a
  // chat title / sentence, not a name ("聊天页加载反馈" is caught by the
  // UI-phrase rule below, this catches its longer cousins).
  const cjk = (name.match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length;
  if (name.length > 32) return fail('name-too-long');
  if (cjk >= 4 && name.length > 16) return fail('name-too-long');
  if (name.split(' ').length > 4) return fail('sentence-like-name');
  if (SENTENCE_PUNCT_RE.test(name)) return fail('sentence-like-name');
  if (/^https?:\/\//i.test(name) || /@/.test(name)) return fail('url-or-email-name');
  if (FILENAME_RE.test(name)) return fail('filename-name');
  if (UI_LABEL_RE.test(name) || UI_PHRASE_RE.test(name)) return fail('ui-label-name');
  if (/[<>{}[\]|\\]/.test(name)) return fail('bad-charset-name');
  // Must contain at least one letter/digit/CJK; pure symbol/emoji strings
  // and long digit strings (ids, phone numbers) are not display names.
  // A single digit/letter IS allowed: real accounts are named e.g. "5".
  if (!/[\p{L}\p{N}]/u.test(name)) return fail('bad-charset-name');
  if (/^\d{7,}$/.test(name)) return fail('numeric-id-name');
  const symbols = (name.match(/[^\p{L}\p{N}\s\-_·.']/gu) ?? []).length;
  if (symbols > Math.max(1, name.length / 3)) return fail('bad-charset-name');

  let confidence = base;
  const reasons = [`source:${source}`];
  if (name.length >= 2 && name.length <= 16) { confidence += 4; reasons.push('name-length-ok'); }
  confidence = Math.max(0, Math.min(96, confidence));
  if (confidence < NAME_MIN_CONFIDENCE) {
    return { accepted: false, confidence, reasons, rejectReason: 'low-confidence', name };
  }
  return { accepted: true, confidence, reasons, name };
}

// ---------------------------------------------------------- overwrite policy

export interface ExistingProfile {
  name?: string;
  /** Stored name is an auto placeholder ("Muse 1"), not a synced name. */
  nameIsPlaceholder?: boolean;
  nameConfidence?: number;
  avatarUrl?: string;
  avatarConfidence?: number;
  customName?: boolean;
  customAvatar?: boolean;
}

export interface ProfileCandidate {
  name?: string;
  nameConfidence?: number;
  avatarUrl?: string;
  avatarConfidence?: number;
}

export interface ProfileUpdateDecision {
  applyName: boolean;
  applyAvatar: boolean;
  /** Confidence to persist when applying (or upgrading) each field. */
  nameConfidence?: number;
  avatarConfidence?: number;
  /** True when a candidate was present but refused: keep cache, mark
   *  the sync uncertain instead of claiming success. */
  uncertain: boolean;
  rejected: string[];
}

function effectiveConfidence(
  stored: number | undefined,
  hasValue: boolean,
  isCustom: boolean,
  force: boolean
): number {
  // A manual force-sync is the user explicitly discarding their custom
  // value; a validated candidate may then replace it. Without force a
  // custom value is untouchable.
  if (isCustom) return force ? 0 : 100;
  if (!hasValue) return 0;
  if (typeof stored === 'number' && Number.isFinite(stored)) {
    return Math.max(0, Math.min(100, stored));
  }
  return LEGACY_CONFIDENCE;
}

/**
 * Decide whether a freshly extracted candidate may replace the cache.
 * Name and avatar are decided independently. A candidate must clear the
 * minimum confidence AND be at least as confident as the value it would
 * replace. `force` (manual 同步形象) overrides custom name/avatar
 * protection only — it never bypasses validation or confidence, so even a
 * manual sync cannot install a file icon over a good avatar.
 */
export function decideProfileUpdate(
  existing: ExistingProfile,
  candidate: ProfileCandidate,
  opts: { force?: boolean } = {}
): ProfileUpdateDecision {
  const rejected: string[] = [];
  let uncertain = false;
  const decision: ProfileUpdateDecision = {
    applyName: false,
    applyAvatar: false,
    uncertain: false,
    rejected,
  };

  if (candidate.name) {
    const conf = candidate.nameConfidence ?? 0;
    if (existing.customName && !opts.force) {
      rejected.push('name:custom-protected');
    } else if (conf < NAME_MIN_CONFIDENCE) {
      rejected.push('name:low-confidence');
      uncertain = true;
    } else {
      const existingConf = effectiveConfidence(
        existing.nameConfidence,
        Boolean(existing.name) && !existing.nameIsPlaceholder,
        Boolean(existing.customName),
        Boolean(opts.force)
      );
      if (existing.name && !existing.nameIsPlaceholder && conf < existingConf) {
        rejected.push(`name:weaker-than-cache(${conf}<${existingConf})`);
        uncertain = true;
      } else {
        decision.applyName = true;
        decision.nameConfidence = conf;
      }
    }
  }

  if (candidate.avatarUrl) {
    const conf = candidate.avatarConfidence ?? 0;
    if (existing.customAvatar && !opts.force) {
      rejected.push('avatar:custom-protected');
    } else if (conf < AVATAR_MIN_CONFIDENCE) {
      rejected.push('avatar:low-confidence');
      uncertain = true;
    } else {
      const existingConf = effectiveConfidence(
        existing.avatarConfidence,
        Boolean(existing.avatarUrl),
        Boolean(existing.customAvatar),
        Boolean(opts.force)
      );
      if (existing.avatarUrl && conf < existingConf) {
        rejected.push(`avatar:weaker-than-cache(${conf}<${existingConf})`);
        uncertain = true;
      } else {
        decision.applyAvatar = true;
        decision.avatarConfidence = conf;
      }
    }
  }

  decision.uncertain = uncertain;
  return decision;
}
