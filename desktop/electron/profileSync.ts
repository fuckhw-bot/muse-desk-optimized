import { nativeImage } from 'electron';
import type { AccountPlatform, ScheduledTask } from '../src/types';
import {
  classifyLogin,
  EMPTY_LOGIN_SIGNALS,
  isHookValueFresh,
  isLoginUrl,
  loginSpec,
  type LoginClassification,
  type LoginSignals,
} from '../src/lib/loginState';

interface AvatarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RawProfileMatch {
  name?: string;
  avatarDataUrl?: string;
  avatarSrc?: string;
  avatarRect?: AvatarRect;
  scheduledTasks?: ScheduledTask[];
  hookName?: string;
  hookAvatarSrc?: string;
  hookCollectedAt?: number;
}

const EXTRACT_PROFILE_SCRIPT = `(() => {
  const BAD_NAME_RE = /^(muse|muse\\s*ai|musedam|home|settings|profile|account|login|sign\\s*in|sign\\s*up|register|welcome|chat|new\\s*chat|connected|disconnected|connecting|online|offline|已连接|未连接|连接中|在线|离线|聊天|通话|邀请|消息|登录|注册|首页|设置|个人中心|账号|我的|整理邮件|写一封邮件|总结文档|翻译|润色)$/i;
  const SLOGAN_RE = /^(muse[\\s,，\\-·:：]|.*助你办妥|.*personal\\s*ai)/i;
  const STATUS_RE = /^(已连接|未连接|连接中|在线|离线|Connected|Disconnected|Connecting|Online|Offline)$/i;

  const CLEAN = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const isValidName = (s) => {
    const t = CLEAN(s);
    if (!t || t.length < 1 || t.length > 28) return false;
    if (BAD_NAME_RE.test(t) || SLOGAN_RE.test(t)) return false;
    if (/[，。！？!?]/.test(t)) return false;
    if (/^https?:\\/\\//i.test(t)) return false;
    if (/^\\d+$/.test(t)) return false;
    return true;
  };

  // API-JSON hook (document-start preload) only COLLECTS identity; it is
  // read here, and the caller applies it only after login is confirmed
  // and the value is fresher than the last not-logged-in verdict.
  const hook = {};
  try {
    if (window.__aiproAvatar) hook.hookAvatarSrc = window.__aiproAvatar;
    if (window.__aiproName && isValidName(window.__aiproName)) hook.hookName = window.__aiproName;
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
      let resolvedSrc = rawSrc;
      try {
        resolvedSrc = new URL(rawSrc, window.location.href).href;
      } catch {}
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
          // Cross-origin tainted canvas: fall back to main-process fetch or capturePage
        }
      }
      return { avatarSrc: resolvedSrc, avatarRect };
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
    const bgUrl = getBgImageUrl(el);
    if (bgUrl && !bgUrl.startsWith('data:image/svg+xml')) {
      return { avatarSrc: bgUrl, avatarRect };
    }
    return { avatarRect };
  };

  const getMediaCandidates = (root, minSize = 40, maxSize = 280) => {
    const out = [];
    const nodes = root.querySelectorAll('img, canvas, video, [style*="background-image"]');
    for (const el of nodes) {
      if (!isVisibleEl(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < minSize || r.height < minSize || r.width > maxSize || r.height > maxSize) continue;
      const ratio = r.width / r.height;
      if (ratio < 0.7 || ratio > 1.4) continue;
      const sig = ((el.alt || '') + ' ' + (el.className || '') + ' ' + (el.getAttribute('src') || '')).toLowerCase();
      if (/favicon|brand-logo|site-logo|wordmark|qr-code|qrcode/i.test(sig)) continue;
      const circular = hasCircularRadius(el, r.width, r.height);
      const area = r.width * r.height;
      out.push({ el, rect: r, circular, area });
    }
    return out;
  };

  // Enumerate all visible text nodes via TreeWalker (handles siblings like <svg> + "已连接")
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

  // Extract scheduled tasks from right-hand panel ("2项预定任务" / "Scheduled tasks")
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

        // Stop if we hit "查看所有预定任务" or "今天"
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

  // Layout A: Wide right profile panel anchored by status text ("已连接" / "Connected" etc.)
  for (const item of allTextNodes) {
    if (!STATUS_RE.test(item.text)) continue;
    let card = item.el.parentElement;
    for (let depth = 0; depth < 6 && card; depth++) {
      const cr = card.getBoundingClientRect();
      if (cr.width <= 560 && cr.height <= 520) {
        const media = getMediaCandidates(card, 44, 260)
          .filter((m) => m.rect.bottom <= item.rect.top + 12)
          .sort((a, b) => (b.circular ? 1 : 0) - (a.circular ? 1 : 0) || b.area - a.area);

        if (media.length > 0) {
          const bestAvatar = media[0];
          const captured = captureMedia(bestAvatar.el, bestAvatar.rect);

          const cardTexts = collectTextNodes(card)
            .filter(
              (n) =>
                n.rect.top >= bestAvatar.rect.bottom - 8 &&
                n.rect.bottom <= item.rect.top + 6 &&
                isValidName(n.text)
            )
            .sort((a, b) => a.rect.top - b.rect.top);

          const matchedName = cardTexts[0]?.text || '';
          if (captured || matchedName || scheduledTasks) {
            return {
              name: matchedName || undefined,
              scheduledTasks,
              ...hook,
              ...(captured || {}),
            };
          }
        }
      }
      card = card.parentElement;
    }
  }

  // Layout B: Split-Screen / narrow header portrait + name pill (only when chat composer is present)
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
    const headerMedia = getMediaCandidates(document.body, 32, 96)
      .filter((m) => {
        if (!m.circular) return false;
        if (m.rect.top < 0 || m.rect.top > 95) return false;
        const mCenter = m.rect.left + m.rect.width / 2;
        return Math.abs(mCenter - centerX) <= window.innerWidth * 0.28;
      })
      .sort((a, b) => b.area - a.area);

    if (headerMedia.length > 0) {
      const best = headerMedia[0];
      const captured = captureMedia(best.el, best.rect);
      const avatarCenterX = best.rect.left + best.rect.width / 2;

      let bestName = '';
      let bestDist = Infinity;
      for (const item of allTextNodes) {
        if (!isValidName(item.text)) continue;
        const dy = item.rect.top - best.rect.bottom;
        if (dy < -4 || dy > 44) continue;
        const itemCenterX = item.rect.left + item.rect.width / 2;
        const dx = Math.abs(itemCenterX - avatarCenterX);
        if (dx > 110) continue;
        const dist = dy + dx * 0.5;
        if (dist < bestDist) {
          bestDist = dist;
          bestName = item.text;
        }
      }

      if (captured || bestName || scheduledTasks) {
        return {
          name: bestName || undefined,
          scheduledTasks,
          ...hook,
          ...(captured || {}),
        };
      }
    }
  }

  // Layout C (generic, non-Muse platforms): scored account avatar in
  // header/nav/sidebar/button chrome. Runs only behind the login gate,
  // so guest-page logos/testimonials are never harvested. Assistant
  // avatars in the chat stream are excluded by the chrome/position rule.
  try {
    const generic = getMediaCandidates(document.body, 24, 160)
      .map((m) => {
        const el = m.el;
        const sig = ((el.alt || '') + ' ' + (el.className || '') + ' ' +
          (el.getAttribute('aria-label') || '') + ' ' +
          (el.getAttribute('src') || '')).toLowerCase();
        const chrome = el.closest('header, nav, aside, button, a, [role="button"]');
        let score = 0;
        if (m.circular) score += 40;
        if (/avatar|profile|portrait|headshot|user[-_ ]?pic/.test(sig)) score += 50;
        if (chrome) score += 30;
        if (m.rect.top < 160) score += 20;
        if (m.rect.left < 340) score += 10;
        if (!chrome && m.rect.top >= 160) score -= 60;
        if (/logo|favicon|brand|icon[-_ ]?\d|emoji/.test(sig)) score -= 80;
        return { ...m, score, chrome, sig };
      })
      .filter((m) => m.score >= 70)
      .sort((a, b) => b.score - a.score || b.area - a.area);
    if (generic.length > 0) {
      const best = generic[0];
      const captured = captureMedia(best.el, best.rect);
      let genericName = '';
      const labelEl = best.chrome;
      const label = labelEl
        ? CLEAN(labelEl.getAttribute('aria-label') || labelEl.getAttribute('title') || '')
        : '';
      if (isValidName(label) && !/account|profile|settings|账号|个人|设置/i.test(label)) {
        genericName = label;
      }
      if (captured.avatarDataUrl || captured.avatarSrc || genericName) {
        return { name: genericName || undefined, scheduledTasks, ...hook, ...captured };
      }
    }
  } catch {}

  if (scheduledTasks || hook.hookAvatarSrc || hook.hookName) {
    return { scheduledTasks, ...hook };
  }

  return null;
})()`;

async function imageUrlToDataUrl(
  src: string,
  ses: Electron.Session
): Promise<string | undefined> {
  try {
    let img: Electron.NativeImage | null = null;
    if (src.startsWith('data:image/')) {
      img = nativeImage.createFromDataURL(src);
    } else if (src.startsWith('http://') || src.startsWith('https://')) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await ses.fetch(src, { signal: controller.signal });
        if (!res.ok) return undefined;
        const arrBuf = await res.arrayBuffer();
        img = nativeImage.createFromBuffer(Buffer.from(arrBuf));
      } finally {
        clearTimeout(timer);
      }
    }

    if (!img || img.isEmpty()) return undefined;
    const resized = img.resize({ width: 128, height: 128 });
    const jpeg = resized.toJPEG(90);
    if (jpeg.length > 0) {
      return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    }
    return resized.toDataURL();
  } catch {
    return undefined;
  }
}

async function captureAvatarRegion(
  wc: Electron.WebContents,
  rect: AvatarRect
): Promise<string | undefined> {
  if (wc.isDestroyed() || rect.width < 24 || rect.height < 24) return undefined;
  try {
    const img = await wc.capturePage({
      x: Math.max(0, Math.round(rect.x)),
      y: Math.max(0, Math.round(rect.y)),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
    if (img.isEmpty()) return undefined;
    const resized = img.resize({ width: 128, height: 128 });
    const jpeg = resized.toJPEG(90);
    if (jpeg.length > 0) {
      return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    }
    return resized.toDataURL();
  } catch {
    return undefined;
  }
}

/**
 * In-page login probe: collects visibility-checked DOM signals only.
 * It never reads identity; classification happens in loginState.ts.
 */
export function buildLoginProbeScript(platform: AccountPlatform): string {
  const spec = loginSpec(platform);
  const loggedIn = JSON.stringify(spec.loggedInSelectors);
  const composers = JSON.stringify(spec.composerSelectors);
  return `(() => {
    const out = {
      hasPasswordField: false, hasLoginForm: false, hasLoginCta: false,
      hasComposer: false, hasUserMenu: false, hasAccountAvatar: false,
      hasPlatformSignal: false, hasConnectedStatus: false,
    };
    const vis = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const anyVis = (sel) => {
      try { return Array.from(document.querySelectorAll(sel)).some(vis); }
      catch { return false; }
    };
    try {
      out.hasPasswordField = anyVis('input[type="password"]');
      out.hasLoginForm = Array.from(document.querySelectorAll('form')).some((f) =>
        vis(f) && (f.querySelector('input[type="password"]') ||
          /login|signin|sign-in|passport/i.test(f.getAttribute('action') || '')));
      // Login CTA: exact-ish visible button/link text (guest-mode tell).
      const ctaRe = /^(登录|立即登录|登录\\/注册|注册\\/登录|免费登录|log\\s*in|sign\\s*in|sign\\s*up|continue with|使用.*登录)$/i;
      out.hasLoginCta = Array.from(
        document.querySelectorAll('button, a, [role="button"]')
      ).some((el) => {
        if (!vis(el)) return false;
        const t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (t.length > 24) return false;
        if (ctaRe.test(t)) return true;
        const href = el.getAttribute('href') || '';
        return t.length <= 12 && /\\/(login|signin|sign-in|sign_in)\\b/i.test(href);
      });
      const composerSels = ${composers};
      out.hasComposer = composerSels.some((sel) => anyVis(sel)) ||
        Array.from(document.querySelectorAll(
          'textarea, [contenteditable="true"], [role="textbox"]'
        )).some((el) => {
          if (!vis(el)) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 120 || r.height < 20) return false;
          const ph = ((el.getAttribute('placeholder') || '') + ' ' +
            (el.getAttribute('aria-label') || '')).toLowerCase();
          if (/search|搜索|password|密码|email|邮箱|phone|手机|验证码/.test(ph)) return false;
          return true;
        });
      out.hasUserMenu = anyVis(
        'button[aria-label*="account" i], button[aria-label*="profile" i],' +
        '[aria-label*="user menu" i], [aria-label*="个人中心"],' +
        '[aria-label*="我的账号"], [aria-label*="账号设置"],' +
        '[data-testid*="user-menu" i], [data-testid*="profile-button" i],' +
        '[data-testid*="accounts-profile" i]'
      );
      out.hasAccountAvatar = Array.from(document.querySelectorAll(
        'img[alt*="avatar" i], img[alt*="profile" i], img[class*="avatar" i],' +
        'img[src*="avatar" i]'
      )).some((el) => {
        if (!vis(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.width > 96 || r.height < 20 || r.height > 96) return false;
        // Chrome only: header/nav/sidebar/button, or top strip. Chat-stream
        // assistant avatars must not count as the account avatar.
        return Boolean(el.closest('header, nav, aside, button, a')) || r.top < 100;
      });
      const platformSels = ${loggedIn};
      out.hasPlatformSignal = platformSels.some((sel) => anyVis(sel));
      const bodyText = document.body ? document.body.innerText || '' : '';
      out.hasConnectedStatus = /(^|\\n)\\s*(已连接|Connected)\\s*(\\n|$)/.test(bodyText);
    } catch {}
    return out;
  })()`;
}

export interface LoginProbeResult extends LoginClassification {
  signals: LoginSignals;
  url: string;
}

/** Probe the live page and classify. Never fetches identity. */
export async function probeLoginState(
  wc: Electron.WebContents,
  platform: AccountPlatform
): Promise<LoginProbeResult> {
  const url = wc.isDestroyed() ? '' : wc.getURL();
  let signals: LoginSignals = { ...EMPTY_LOGIN_SIGNALS };
  if (!wc.isDestroyed() && /^https?:/i.test(url)) {
    try {
      const raw = (await wc.executeJavaScript(
        buildLoginProbeScript(platform),
        true
      )) as Partial<LoginSignals> | null;
      if (raw) signals = { ...EMPTY_LOGIN_SIGNALS, ...raw };
    } catch {
      // Page mid-navigation: URL-only classification below.
    }
  }
  return { ...classifyLogin(platform, url, signals), signals, url };
}

/** Drop hook-collected identity (logout / account switch in same view). */
export async function clearHookIdentity(wc: Electron.WebContents): Promise<void> {
  if (wc.isDestroyed()) return;
  try {
    await wc.executeJavaScript(
      'try{window.__aiproAvatar="";window.__aiproName="";window.__aiproIdentityAt=0;}catch(e){}',
      true
    );
  } catch { /* page gone */ }
}

/**
 * Extract avatar/name. CALLER MUST have confirmed login first
 * (state === logged_in_syncing); this function additionally refuses
 * login URLs and stale pre-login hook values. DOM strategies run
 * first, then the API-JSON hook, then generic scored media (in-script).
 */
export async function extractAndSyncProfile(
  wc: Electron.WebContents,
  ses: Electron.Session,
  platform: AccountPlatform,
  lastNotLoggedInAt = 0
): Promise<{
  name?: string;
  avatarUrl?: string;
  scheduledTasks?: ScheduledTask[];
} | null> {
  if (wc.isDestroyed()) return null;
  // Defense in depth: never extract on a login page, whoever calls.
  if (isLoginUrl(platform, wc.getURL())) return null;
  try {
    const raw = (await wc.executeJavaScript(
      EXTRACT_PROFILE_SCRIPT,
      true
    )) as RawProfileMatch | null;
    if (!raw) return null;

    const hookFresh = isHookValueFresh(raw.hookCollectedAt, lastNotLoggedInAt);
    let avatarUrl = raw.avatarDataUrl;
    if (!avatarUrl && raw.avatarSrc) {
      avatarUrl = await imageUrlToDataUrl(raw.avatarSrc, ses);
    }
    if (!avatarUrl && hookFresh && raw.hookAvatarSrc) {
      avatarUrl = await imageUrlToDataUrl(raw.hookAvatarSrc, ses);
    }
    if (!avatarUrl && raw.avatarRect) {
      avatarUrl = await captureAvatarRegion(wc, raw.avatarRect);
    }
    const name = raw.name || (hookFresh ? raw.hookName : undefined);

    if (!name && !avatarUrl && !raw.scheduledTasks) return null;
    return { name, avatarUrl, scheduledTasks: raw.scheduledTasks };
  } catch {
    return null;
  }
}
