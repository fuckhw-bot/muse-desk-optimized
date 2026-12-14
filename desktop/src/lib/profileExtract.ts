import type {
  AvatarCandidateSignals,
  NameCandidateSource,
} from './profileValidation';

/**
 * In-page profile candidate COLLECTION (no decisions in the page).
 *
 * The previous extractor picked a single "best" circular image from any
 * header/nav/aside/button/a chrome and took the name from that chrome's
 * aria-label/title. Conversation-list links and message attachments match
 * that shape, which is how an "MD" file icon and a chat title overwrote a
 * good cached avatar/name. This script instead returns every plausible
 * candidate with context signals (message / attachment / conversation-list
 * ancestry, source classification, geometry, alt/aria/class/src), and the
 * main process scores/rejects them in lib/profileValidation.ts.
 *
 * Name candidates are only emitted from profile signals: the Muse profile
 * card, an account/user-menu button label, or single-line text beside an
 * avatar candidate. Conversation titles, headings, page titles and message
 * text are never emitted as name candidates.
 */

export interface AvatarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawAvatarCandidate extends AvatarCandidateSignals {
  avatarDataUrl?: string;
  avatarRect?: AvatarRect;
}

export interface RawNameCandidate {
  text: string;
  source: NameCandidateSource;
}

export interface RawProfileExtraction {
  avatarCandidates: RawAvatarCandidate[];
  nameCandidates: RawNameCandidate[];
  scheduledTasks?: Array<{ title: string; timeText: string; frequency?: string }>;
  hookName?: string;
  hookEmail?: string;
  hookAvatarSrc?: string;
  hookCollectedAt?: number;
}

export const EXTRACT_PROFILE_SCRIPT = `(() => {
  const CLEAN = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const STATUS_RE = /^(已连接|未连接|连接中|在线|离线|Connected|Disconnected|Connecting|Online|Offline)$/i;

  // API-JSON hook (document-start preload) only COLLECTS identity; the
  // caller validates it and applies it only after login is confirmed and
  // the value is fresher than the last not-logged-in verdict.
  const hook = {};
  try {
    if (window.__aiproAvatar) hook.hookAvatarSrc = String(window.__aiproAvatar).slice(0, 2048);
    if (window.__aiproName) hook.hookName = String(window.__aiproName).slice(0, 80);
    if (window.__aiproEmail) hook.hookEmail = String(window.__aiproEmail).slice(0, 128);
    if (window.__aiproIdentityAt) hook.hookCollectedAt = window.__aiproIdentityAt;
  } catch {}

  const isVisibleEl = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const hasCircularRadius = (el, w, h) => {
    let cur = el;
    for (let i = 0; i < 4 && cur; i++) {
      const br = window.getComputedStyle(cur).borderRadius || '';
      if (br.includes('%')) {
        const pct = parseFloat(br);
        if (pct >= 40) return true;
      }
      const px = parseFloat(br);
      if (!Number.isNaN(px) && px >= Math.min(w, h) * 0.38) return true;
      cur = cur.parentElement;
    }
    return false;
  };

  const getBgImageUrl = (el) => {
    const bg = window.getComputedStyle(el).backgroundImage || '';
    const m = bg.match(/url\\(["']?([^"')]+)["']?\\)/i);
    if (!m) return '';
    try {
      return new URL(m[1], window.location.href).href;
    } catch {
      return m[1];
    }
  };

  const resolveSrc = (el) => {
    const tag = el.tagName.toLowerCase();
    let raw = '';
    if (tag === 'img') raw = el.currentSrc || el.getAttribute('src') || '';
    else if (tag !== 'canvas' && tag !== 'video') raw = getBgImageUrl(el);
    if (!raw) return '';
    try {
      return new URL(raw, window.location.href).href;
    } catch {
      return raw;
    }
  };

  // ---- context classification (the signals the validator judges) ----
  const MESSAGE_SEL = 'article, [role="article"], [data-message-author-role], ' +
    '[data-testid*="message" i], [class*="markdown" i], ' +
    '[class*="message-content" i], [class*="message-body" i], ' +
    '[class*="chat-message" i], [class*="msg-bubble" i], [class*="bubble" i]';
  // NB: bare [class*="file-card"] would also match "profile-card".
  const ATTACHMENT_SEL = '[class*="attachment" i], [data-testid*="attachment" i], ' +
    '[class^="file-card" i], [class*=" file-card" i], [class*="-file-card" i], ' +
    '[class^="file-item" i], [class*=" file-item" i], [class*="-file-item" i], ' +
    '[class*="upload-item" i], ' +
    '[aria-label*="附件"], [aria-label*="attachment" i]';
  const CONVERSATION_SEL = 'a[href*="/chat/"], a[href*="/c/"], a[href*="/app/"], ' +
    'a[href*="/conversation"], [data-testid*="conversation" i], ' +
    '[class*="conversation-item" i], [class*="chat-item" i], ' +
    '[class*="history-item" i], [class*="thread-item" i], [class*="session-item" i]';
  const USER_MENU_SEL = 'button[aria-label*="account" i], button[aria-label*="profile" i], ' +
    '[aria-label*="user menu" i], [aria-label*="个人中心"], [aria-label*="我的账号"], ' +
    '[aria-label*="账号设置"], [data-testid*="user-menu" i], ' +
    '[data-testid*="profile-button" i], [data-testid*="accounts-profile" i], ' +
    '[class*="user-menu" i], [class*="profile-button" i]';

  const contextFlags = (el) => ({
    inMessageContent: Boolean(el.closest(MESSAGE_SEL)),
    inAttachment: Boolean(el.closest(ATTACHMENT_SEL)),
    inConversationList: Boolean(el.closest(CONVERSATION_SEL)),
    inChrome: Boolean(el.closest('header, nav')),
    inSidebar: Boolean(el.closest('aside, nav')),
  });
  const isBadNameContext = (el) =>
    Boolean(el.closest('h1, h2, h3, h4, h5, h6, [role="heading"], a')) ||
    Boolean(el.closest(MESSAGE_SEL)) ||
    Boolean(el.closest(ATTACHMENT_SEL)) ||
    Boolean(el.closest(CONVERSATION_SEL));

  const pageTitle = CLEAN(document.title || '');
  const looksLikePageTitle = (text) => {
    if (!pageTitle || !text) return false;
    if (text === pageTitle) return true;
    // Chat pages title themselves "<chat title> - <platform>".
    const head = pageTitle.split(/\\s+[-|·—]\\s+/)[0];
    return head.length >= 4 && text === head;
  };

  const classifySource = (el, rect, hint) => {
    if (hint) return hint;
    if (el.closest(USER_MENU_SEL)) return 'user-menu';
    const sig = ((el.alt || '') + ' ' + (el.className || '') + ' ' +
      (el.getAttribute('aria-label') || '')).toLowerCase();
    const profileish = /avatar|profile|portrait|headshot/.test(sig);
    if (el.closest('header') || (rect.top < 80 && profileish)) return 'header';
    if (el.closest('aside, nav')) {
      const nearBottom = rect.bottom >= window.innerHeight - 140;
      const footerish = Boolean(el.closest(
        '[class*="user" i], [class*="profile" i], [class*="account" i], [class*="footer" i]'
      ));
      if (nearBottom || footerish) return 'sidebar-footer';
    }
    return 'generic-chrome';
  };

  const rowContextText = (el) => {
    const row = el.closest('a, button, [role="button"], li') || el.parentElement;
    if (!row) return '';
    const r = row.getBoundingClientRect();
    if (r.height > 96) return '';
    return CLEAN(row.textContent || '').slice(0, 160);
  };

  const toRectObj = (r) => ({
    x: Math.max(0, Math.round(r.left)),
    y: Math.max(0, Math.round(r.top)),
    width: Math.round(r.width),
    height: Math.round(r.height),
  });

  const captureMedia = (el, rect) => {
    const tag = el.tagName.toLowerCase();
    const avatarRect = toRectObj(rect);
    if (tag === 'img') {
      const rawSrc = el.currentSrc || el.getAttribute('src') || '';
      if (!rawSrc || rawSrc.startsWith('data:image/svg+xml')) return { avatarRect };
      if (el.complete && el.naturalWidth > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 128;
          canvas.height = 128;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const scale = Math.max(128 / el.naturalWidth, 128 / el.naturalHeight);
            const dw = el.naturalWidth * scale;
            const dh = el.naturalHeight * scale;
            ctx.drawImage(el, (128 - dw) / 2, (128 - dh) / 2, dw, dh);
            return { avatarDataUrl: canvas.toDataURL('image/jpeg', 0.9), avatarRect };
          }
        } catch {
          // Cross-origin tainted canvas: main process fetches src / captures rect
        }
      }
      return { avatarRect };
    }
    if (tag === 'canvas' || tag === 'video') {
      try {
        if (tag === 'video' && el.readyState < 2) return { avatarRect };
        const sw = tag === 'video' ? el.videoWidth : el.width;
        const sh = tag === 'video' ? el.videoHeight : el.height;
        if (!sw || !sh) return { avatarRect };
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const scale = Math.max(128 / sw, 128 / sh);
          const dw = sw * scale;
          const dh = sh * scale;
          ctx.drawImage(el, (128 - dw) / 2, (128 - dh) / 2, dw, dh);
          return { avatarDataUrl: canvas.toDataURL('image/jpeg', 0.9), avatarRect };
        }
      } catch {}
      return { avatarRect };
    }
    return { avatarRect };
  };

  // ---- candidate collection ----
  const avatarCandidates = [];
  const seenMedia = new Set();
  const nameCandidates = [];
  const seenNames = new Set();

  const addNameCandidate = (text, source, el) => {
    const t = CLEAN(text);
    if (!t || t.length > 40) return;
    if (el && isBadNameContext(el)) return;
    if (looksLikePageTitle(t)) return;
    const key = source + ':' + t;
    if (seenNames.has(key)) return;
    seenNames.add(key);
    nameCandidates.push({ text: t, source });
  };

  const addAvatarCandidate = (el, hint) => {
    if (!el || seenMedia.has(el) || !isVisibleEl(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 20 || r.height < 20 || r.width > 320 || r.height > 320) return null;
    const ratio = r.width / r.height;
    if (ratio < 0.65 || ratio > 1.55) return null;
    seenMedia.add(el);
    const tag = el.tagName.toLowerCase();
    const flags = contextFlags(el);
    const candidate = {
      el,
      rect: r,
      source: classifySource(el, r, hint),
      src: resolveSrc(el),
      alt: CLEAN(el.alt || ''),
      ariaLabel: CLEAN(el.getAttribute('aria-label') || ''),
      title: CLEAN(el.getAttribute('title') || ''),
      className: typeof el.className === 'string' ? el.className.slice(0, 200) : '',
      testId: el.getAttribute('data-testid') || '',
      contextText: rowContextText(el),
      width: Math.round(r.width),
      height: Math.round(r.height),
      naturalWidth: tag === 'img' ? el.naturalWidth || undefined : undefined,
      naturalHeight: tag === 'img' ? el.naturalHeight || undefined : undefined,
      circular: hasCircularRadius(el, r.width, r.height),
      hasCapture: tag === 'canvas' || tag === 'video',
      ...flags,
    };
    avatarCandidates.push(candidate);
    return candidate;
  };

  const collectMedia = (root, hint) => {
    const out = [];
    const nodes = root.querySelectorAll('img, canvas, video, [style*="background-image"]');
    for (const el of nodes) {
      const c = addAvatarCandidate(el, hint);
      if (c) out.push(c);
    }
    return out;
  };

  const collectTextNodes = (root) => {
    const items = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || !isVisibleEl(parent)) continue;
      const text = CLEAN(node.nodeValue);
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      items.push({ el: parent, text, rect });
    }
    return items;
  };

  const allTextNodes = collectTextNodes(document.body);

  // Scheduled tasks from the Muse right-hand panel (unchanged behaviour).
  let scheduledTasks = undefined;
  try {
    const taskHeader = allTextNodes.find((n) =>
      /^(\\d+\\s*项预定任务|预定任务|Scheduled\\s*tasks?)$/i.test(n.text)
    );
    if (taskHeader) {
      let panel = taskHeader.el.parentElement;
      for (let d = 0; d < 4 && panel; d++) {
        const pr = panel.getBoundingClientRect();
        if (pr.height >= 120 && pr.width <= 520) break;
        panel = panel.parentElement;
      }
      if (panel) {
        const sectionTexts = collectTextNodes(panel)
          .filter(
            (n) =>
              n.rect.top > taskHeader.rect.bottom + 2 &&
              n.rect.top < taskHeader.rect.bottom + 360 &&
              !/^(查看所有预定任务|今天|昨天|Today|Yesterday)$/i.test(n.text)
          )
          .sort((a, b) => a.rect.top - b.rect.top);
        const stopNode = collectTextNodes(panel).find((n) =>
          /^(查看所有预定任务|今天|Today)$/i.test(n.text)
        );
        const maxTop = stopNode ? stopNode.rect.top - 2 : taskHeader.rect.bottom + 320;
        const scoped = sectionTexts.filter((n) => n.rect.top < maxTop);
        const tasks = [];
        let current = null;
        for (const item of scoped) {
          const isTime = /(明天|今天|后天|周[一二三四五六日天]|\\d{1,2}:\\d{2}|\\d+月\\d+日|AM|PM)/i.test(item.text);
          const isFreq = /^(每日|每天|每周|每月|一次|工作日|Daily|Weekly|Monthly|Once)$/i.test(item.text);
          if (!isTime && !isFreq) {
            if (current && current.title) tasks.push(current);
            current = { title: item.text, timeText: '' };
          } else if (current) {
            if (isTime && !current.timeText) current.timeText = item.text;
            else if (isFreq && !current.frequency) current.frequency = item.text;
          }
          if (tasks.length >= 12) break;
        }
        if (current && current.title) tasks.push(current);
        scheduledTasks = tasks;
      }
    }
  } catch {}

  // Layout A: Muse profile panel anchored by status text ("已连接" …).
  // Collect ALL media in the card (validator rejects file/message images
  // that happen to share an ancestor) and name texts between the topmost
  // media and the status line, excluding links/headings/message text.
  try {
    for (const item of allTextNodes) {
      if (!STATUS_RE.test(item.text)) continue;
      let card = item.el.parentElement;
      for (let depth = 0; depth < 6 && card; depth++) {
        const cr = card.getBoundingClientRect();
        if (cr.width <= 560 && cr.height <= 520) {
          const media = collectMedia(card, 'profile-card')
            .filter((m) => m.rect.bottom <= item.rect.top + 12);
          if (media.length > 0) {
            const topMedia = media.slice().sort((a, b) => a.rect.top - b.rect.top)[0];
            const cardTexts = collectTextNodes(card)
              .filter(
                (n) =>
                  n.rect.top >= topMedia.rect.bottom - 8 &&
                  n.rect.bottom <= item.rect.top + 6 &&
                  !STATUS_RE.test(n.text)
              )
              .sort((a, b) => a.rect.top - b.rect.top);
            for (const n of cardTexts.slice(0, 3)) {
              addNameCandidate(n.text, 'profile-card', n.el);
            }
            break;
          }
        }
        card = card.parentElement;
      }
    }
  } catch {}

  // Layout B: split-screen header portrait + name pill (composer present).
  // The chat title also lives in this header — headings and page-title
  // text are excluded from name candidates.
  try {
    const hasComposer = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"], input')
    ).some((el) => {
      if (!isVisibleEl(el)) return false;
      const r = el.getBoundingClientRect();
      const ph = ((el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
      return r.top >= window.innerHeight * 0.45 && (el.tagName.toLowerCase() !== 'input' || /消息|message|ask|chat/i.test(ph));
    });
    if (hasComposer) {
      const centerX = window.innerWidth / 2;
      const headerMedia = collectMedia(document.body, undefined)
        .filter((m) => {
          if (m.rect.top < 0 || m.rect.top > 95) return false;
          const mCenter = m.rect.left + m.rect.width / 2;
          return Math.abs(mCenter - centerX) <= window.innerWidth * 0.28;
        });
      for (const m of headerMedia) {
        // Only a circular portrait-sized image is the header pill; other
        // top-centre media (file glyphs, banners) stay generic.
        if (m.source === 'generic-chrome' && m.circular &&
            m.width <= 96 && m.height <= 96) m.source = 'header';
        if (m.source !== 'header' && m.source !== 'user-menu' &&
            m.source !== 'profile-card') continue;
        const avatarCenterX = m.rect.left + m.rect.width / 2;
        for (const item of allTextNodes) {
          const dy = item.rect.top - m.rect.bottom;
          if (dy < -4 || dy > 44) continue;
          const itemCenterX = item.rect.left + item.rect.width / 2;
          if (Math.abs(itemCenterX - avatarCenterX) > 110) continue;
          if (STATUS_RE.test(item.text)) continue;
          addNameCandidate(item.text, 'near-avatar', item.el);
        }
      }
    }
  } catch {}

  // Layout C (all platforms): every remaining chrome image is a candidate
  // with its classified source; the validator scores them. Names come only
  // from account/user-menu labels or text beside a plausible avatar —
  // NEVER from a generic link/button label (that is the chat title).
  try {
    collectMedia(document.body, undefined);

    const parseAccountLabel = (label) => {
      const t = CLEAN(label);
      if (!t) return '';
      let m = t.match(/^Google Account:\\s*(.+?)(?:\\s*\\([^)]*\\))?$/i);
      if (m) return m[1];
      m = t.match(/^Google 账号[:：]\\s*(.+?)(?:\\s*\\([^)]*\\))?$/);
      if (m) return m[1];
      m = t.match(/^(.+?)的账号$/);
      if (m) return m[1];
      m = t.match(/^account(?: menu)? for (.+)$/i);
      if (m) return m[1];
      m = t.match(/^(.+?)['’]s account$/i);
      if (m) return m[1];
      return '';
    };

    for (const el of document.querySelectorAll(USER_MENU_SEL)) {
      if (!isVisibleEl(el)) continue;
      const label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      const parsed = parseAccountLabel(label);
      if (parsed) addNameCandidate(parsed, 'user-menu-label', null);
    }

    for (const c of avatarCandidates) {
      const flagged = c.inMessageContent || c.inAttachment || c.inConversationList;
      if (flagged) continue;
      // Alt text that encodes the account name (Gemini / Copilot / Grok).
      const fromAlt = parseAccountLabel(c.alt) || parseAccountLabel(c.ariaLabel);
      if (fromAlt) addNameCandidate(fromAlt, 'user-menu-label', null);
      else if (
        (c.source === 'user-menu' || c.source === 'sidebar-footer') &&
        c.alt && c.alt.length <= 32
      ) {
        addNameCandidate(c.alt, 'user-menu-label', null);
      }
      // Single-line text beside the avatar in its account row
      // (DeepSeek/Kimi/Doubao sidebar footer, Muse pill, …). The row must
      // be small and not a conversation/message/attachment container.
      if (c.source === 'generic-chrome') continue;
      const row = c.el.closest('button, [role="button"], li') ||
        (c.el.closest('a') && c.source !== 'generic-chrome' ? c.el.closest('a') : null) ||
        c.el.parentElement;
      if (!row) continue;
      const rr = row.getBoundingClientRect();
      if (rr.height > 80 || rr.width > 420) continue;
      if (row.closest(MESSAGE_SEL) || row.closest(ATTACHMENT_SEL) ||
          row.closest(CONVERSATION_SEL)) continue;
      for (const n of collectTextNodes(row)) {
        if (STATUS_RE.test(n.text)) continue;
        addNameCandidate(n.text, 'near-avatar', n.el);
      }
    }
  } catch {}

  // Prioritise plausible profile candidates for capture; flagged
  // (message/attachment/conversation) candidates go last so they can never
  // crowd out the real avatar, but they are still reported so the caller
  // can mark the sync uncertain when ONLY such candidates exist.
  const SOURCE_RANK = {
    'profile-card': 0, 'user-menu': 1, 'header': 2,
    'sidebar-footer': 3, 'generic-chrome': 4, 'unknown': 5,
  };
  avatarCandidates.sort((a, b) => {
    const fa = (a.inMessageContent || a.inAttachment || a.inConversationList) ? 1 : 0;
    const fb = (b.inMessageContent || b.inAttachment || b.inConversationList) ? 1 : 0;
    if (fa !== fb) return fa - fb;
    const ra = SOURCE_RANK[a.source] ?? 5;
    const rb = SOURCE_RANK[b.source] ?? 5;
    if (ra !== rb) return ra - rb;
    return (b.circular ? 1 : 0) - (a.circular ? 1 : 0);
  });

  const outAvatars = avatarCandidates.slice(0, 16).map((c, idx) => {
    const { el, rect, ...signals } = c;
    const captured = idx < 10 ? captureMedia(el, rect) : { avatarRect: toRectObj(rect) };
    return { ...signals, ...captured };
  });

  if (outAvatars.length === 0 && nameCandidates.length === 0 &&
      !scheduledTasks && !hook.hookAvatarSrc && !hook.hookName && !hook.hookEmail) {
    return null;
  }
  return {
    avatarCandidates: outAvatars,
    nameCandidates: nameCandidates.slice(0, 12),
    scheduledTasks,
    ...hook,
  };
})()`;
