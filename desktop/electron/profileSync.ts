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
import {
  EXTRACT_PROFILE_SCRIPT,
  type AvatarRect,
  type RawAvatarCandidate,
  type RawProfileExtraction,
} from '../src/lib/profileExtract';
import {
  scoreAvatarCandidate,
  validateAvatarImageDimensions,
  validateDisplayName,
} from '../src/lib/profileValidation';

/**
 * Login-gated profile extraction. The in-page script only collects
 * candidates with context signals (lib/profileExtract.ts); every
 * candidate is scored/rejected here (lib/profileValidation.ts) so file
 * icons, placeholders, message/conversation images and chat titles can
 * never become the account avatar/name. The caller additionally applies
 * decideProfileUpdate so a weaker candidate cannot overwrite a good cache.
 */

function centerCropSquare(img: Electron.NativeImage): Electron.NativeImage {
  const { width, height } = img.getSize();
  const side = Math.min(width, height);
  if (side <= 0 || width === height) return img;
  return img.crop({
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    width: side,
    height: side,
  });
}

function toAvatarDataUrl(img: Electron.NativeImage): string | undefined {
  if (img.isEmpty()) return undefined;
  const resized = centerCropSquare(img).resize({ width: 128, height: 128 });
  const jpeg = resized.toJPEG(90);
  if (jpeg.length > 0) {
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  }
  return resized.toDataURL();
}

async function imageUrlToDataUrl(
  src: string,
  ses: Electron.Session
): Promise<string | undefined> {
  try {
    let img: Electron.NativeImage | null = null;
    if (src.startsWith('data:image/')) {
      if (/^data:image\/svg\+xml/i.test(src)) return undefined;
      img = nativeImage.createFromDataURL(src);
    } else if (src.startsWith('http://') || src.startsWith('https://')) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await ses.fetch(src, { signal: controller.signal });
        if (!res.ok) return undefined;
        const contentType = res.headers.get('content-type') ?? '';
        // SVG responses are glyphs/icons, not account photos.
        if (/image\/svg/i.test(contentType)) return undefined;
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength === 0 || arrBuf.byteLength > 5 * 1024 * 1024) {
          return undefined;
        }
        img = nativeImage.createFromBuffer(Buffer.from(arrBuf));
      } finally {
        clearTimeout(timer);
      }
    }
    if (!img || img.isEmpty()) return undefined;
    // Fetched bytes must look like an avatar: not a tiny favicon/glyph,
    // not a wide banner/logo that the DOM geometry could not reveal
    // (e.g. hook "picture" URLs pointing at attachments).
    const { width, height } = img.getSize();
    if (!validateAvatarImageDimensions(width, height).accepted) return undefined;
    return toAvatarDataUrl(img);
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
    return toAvatarDataUrl(img);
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
      'try{window.__aiproAvatar="";window.__aiproName="";window.__aiproEmail="";window.__aiproIdentityAt=0;}catch(e){}',
      true
    );
  } catch { /* page gone */ }
}

export interface ExtractedProfile {
  /** Account email from identity APIs (blank 备注 auto-fill). */
  email?: string;
  name?: string;
  nameConfidence?: number;
  avatarUrl?: string;
  avatarConfidence?: number;
  scheduledTasks?: ScheduledTask[];
  /** Candidates existed but none passed validation for some field:
   *  keep the cache and mark the sync uncertain, never "synced". */
  uncertain: boolean;
  rejectedReasons: string[];
}

/**
 * Extract avatar/name. CALLER MUST have confirmed login first
 * (state === logged_in_syncing); this function additionally refuses
 * login URLs and stale pre-login hook values. DOM and API-hook
 * candidates compete on validated confidence; rejected candidates are
 * reported, never applied.
 */
export async function extractAndSyncProfile(
  wc: Electron.WebContents,
  ses: Electron.Session,
  platform: AccountPlatform,
  lastNotLoggedInAt = 0
): Promise<ExtractedProfile | null> {
  if (wc.isDestroyed()) return null;
  // Defense in depth: never extract on a login page, whoever calls.
  if (isLoginUrl(platform, wc.getURL())) return null;
  try {
    const raw = (await wc.executeJavaScript(
      EXTRACT_PROFILE_SCRIPT,
      true
    )) as RawProfileExtraction | null;
    if (!raw) return null;

    const rejectedReasons: string[] = [];
    const hookFresh = isHookValueFresh(raw.hookCollectedAt, lastNotLoggedInAt);

    // ---- avatar: score every candidate, try accepted ones best-first ----
    const avatarPool: RawAvatarCandidate[] = [...(raw.avatarCandidates ?? [])];
    if (hookFresh && raw.hookAvatarSrc) {
      avatarPool.push({ source: 'api-hook', src: raw.hookAvatarSrc });
    }
    const scoredAvatars = avatarPool
      .map((candidate) => ({ candidate, scored: scoreAvatarCandidate(candidate) }))
      .sort((a, b) => b.scored.confidence - a.scored.confidence);
    for (const { candidate, scored } of scoredAvatars) {
      if (!scored.accepted) {
        rejectedReasons.push(
          `avatar:${candidate.source}:${scored.rejectReason ?? 'rejected'}`
        );
      }
    }
    let avatarUrl: string | undefined;
    let avatarConfidence: number | undefined;
    for (const { candidate, scored } of scoredAvatars) {
      if (!scored.accepted) continue;
      let obtained: string | undefined;
      if (candidate.avatarDataUrl) {
        // In-page canvas capture (128x128); geometry/src already scored.
        obtained = /^data:image\/(jpeg|png|webp);base64,/i.test(candidate.avatarDataUrl)
          ? candidate.avatarDataUrl
          : undefined;
      }
      if (!obtained && candidate.src) {
        obtained = await imageUrlToDataUrl(candidate.src, ses);
      }
      if (!obtained && candidate.avatarRect) {
        // Region capture is only ever used for an ACCEPTED candidate, so
        // it can no longer screenshot a file glyph into the avatar.
        obtained = await captureAvatarRegion(wc, candidate.avatarRect);
      }
      if (obtained) {
        avatarUrl = obtained;
        avatarConfidence = scored.confidence;
        break;
      }
      rejectedReasons.push(`avatar:${candidate.source}:unobtainable`);
    }

    // ---- name: validated profile signals only, best confidence wins ----
    const namePool = [...(raw.nameCandidates ?? [])];
    if (hookFresh && raw.hookName) {
      namePool.push({ text: raw.hookName, source: 'api-display-name' as const });
    }
    let name: string | undefined;
    let nameConfidence: number | undefined;
    for (const candidate of namePool) {
      const validated = validateDisplayName(candidate.text, candidate.source);
      if (!validated.accepted) {
        rejectedReasons.push(
          `name:${candidate.source}:${validated.rejectReason ?? 'rejected'}`
        );
        continue;
      }
      if (nameConfidence === undefined || validated.confidence > nameConfidence) {
        name = validated.name;
        nameConfidence = validated.confidence;
      }
    }

    const uncertain =
      (avatarPool.length > 0 && !avatarUrl) ||
      (namePool.length > 0 && !name);
    const email = hookFresh && raw.hookEmail
      && /^[^\s@]{1,64}@[^\s@]{1,64}\.[^\s@]{2,24}$/.test(raw.hookEmail.trim())
      ? raw.hookEmail.trim().slice(0, 128) : undefined;
    if (!name && !avatarUrl && !email && !raw.scheduledTasks && !uncertain) return null;
    return {
      email,
      name,
      nameConfidence,
      avatarUrl,
      avatarConfidence,
      scheduledTasks: raw.scheduledTasks,
      uncertain,
      rejectedReasons,
    };
  } catch {
    return null;
  }
}
