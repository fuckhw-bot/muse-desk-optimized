import type { WebContents } from 'electron';
import { stripWidgetPlaceholders } from '../src/lib/groupRound.ts';

function buildExtractLastReplyScript(maxLength: number): string {
  return `(() => {
    const MAX_LEN = ${Math.max(200, Math.floor(maxLength))};
    const SKIP_RE = /^(聊天|通话|邀请|旁聊|新旁聊|主聊天|消息|搜索|分享我的新形象|我换新形象啦|已连接|未连接|连接中|选项\\d+|\\d{1,2}:\\d{2})$/i;
    const CLEAN = (s) => (s || '').replace(/\\s+/g, ' ').trim();

    const isVisible = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
        return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const isFilteredBubbleText = (text) => {
      if (!text || text.length < 1) return true;
      if (SKIP_RE.test(CLEAN(text))) return true;
      if (text.startsWith('[以下为双 Muse 趣味互动剧场') || text.startsWith('【来自 ')) return true;
      if (text.includes('我换新形象啦') && text.includes('分享我的新形象')) return true;
      return false;
    };

    const formatOut = (chosen) =>
      chosen.length > MAX_LEN ? chosen.slice(0, MAX_LEN) + '…' : chosen;

    // Tier 1: Exact muse.ai assistant bubble class
    const exactBubbles = Array.from(
      document.querySelectorAll('[class*="hatch-agent-bubble-bg"]')
    );
    const tier1 = [];
    for (let idx = 0; idx < exactBubbles.length; idx++) {
      const el = exactBubbles[idx];
      if (!el || el.tagName === 'BUTTON') continue;
      if (!isVisible(el)) continue;
      if (el.querySelector('textarea, input')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12) continue;
      const text = (el.innerText || '').trim();
      if (isFilteredBubbleText(text)) continue;
      tier1.push({ text, bottom: r.bottom, idx });
    }
    if (tier1.length > 0) {
      const inView = tier1.filter((item) => item.bottom > 60 && item.bottom <= window.innerHeight + 80);
      if (inView.length > 0) {
        inView.sort((a, b) => b.bottom - a.bottom || b.idx - a.idx);
        return formatOut(inView[0].text);
      }
      return formatOut(tier1[tier1.length - 1].text);
    }

    // Tier 2: Fallback heuristic bounded by composer column
    const hasVisibleBg = (el) => {
      const bg = window.getComputedStyle(el).backgroundColor;
      return Boolean(bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent');
    };

    let composerTop = window.innerHeight - 70;
    let colLeft = 0;
    let colRight = window.innerWidth;

    const composerCandidates = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"], input')
    )
      .filter((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        return r.top >= window.innerHeight * 0.45 && r.width > 40;
      })
      .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);

    const composerEl = composerCandidates[0];
    if (composerEl) {
      let box = composerEl;
      let boxRect = box.getBoundingClientRect();
      let cur = composerEl.parentElement;
      for (let i = 0; i < 4 && cur && cur !== document.body; i++) {
        const cr = cur.getBoundingClientRect();
        const st = window.getComputedStyle(cur);
        const radius = parseFloat(st.borderRadius) || 0;
        if (
          cr.width >= boxRect.width &&
          cr.width <= window.innerWidth &&
          cr.top >= window.innerHeight * 0.45 &&
          (radius > 0 || hasVisibleBg(cur))
        ) {
          box = cur;
          boxRect = cr;
        }
        cur = cur.parentElement;
      }
      composerTop = Math.min(composerTop, boxRect.top - 10);
      colLeft = Math.max(0, boxRect.left);
      colRight = Math.min(window.innerWidth, boxRect.right);
    }

    const colWidth = Math.max(120, colRight - colLeft);

    const isRightAlignedBubble = (r) => {
      const distLeft = Math.max(0, r.left - colLeft);
      const distRight = Math.max(0, colRight - r.right);
      return distRight < distLeft - 12 && r.left > colLeft + colWidth * 0.14;
    };

    const candidates = [];
    const blocks = document.querySelectorAll('div, article, section, p');
    for (const el of blocks) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 60 || r.top >= composerTop) continue;
      if (r.left < colLeft - 14 || r.right > colRight + 14) continue;
      if (r.width < 20 || r.width > colWidth * 0.96) continue;
      if (r.height < 20 || r.height > window.innerHeight * 0.85) continue;

      if (isRightAlignedBubble(r)) continue;

      const text = (el.innerText || '').trim();
      if (isFilteredBubbleText(text) || text.length > 4000) continue;
      if (el.querySelector('textarea, input')) continue;

      const descendants = el.querySelectorAll('div, article, section, p');
      let containsUserBubble = false;
      let wrapsSingleColoredBubble = false;
      const area = r.width * r.height;

      for (const c of descendants) {
        if (!isVisible(c) || !hasVisibleBg(c)) continue;
        const cr = c.getBoundingClientRect();
        if (cr.width >= 20 && isRightAlignedBubble(cr)) {
          containsUserBubble = true;
          break;
        }
        const ct = (c.innerText || '').trim();
        if (
          ct.length >= Math.max(1, text.length * 0.88) &&
          cr.width * cr.height < area * 0.96
        ) {
          wrapsSingleColoredBubble = true;
        }
      }
      if (containsUserBubble || wrapsSingleColoredBubble) continue;

      candidates.push({
        text,
        bottom: r.bottom,
        hasBubbleBg: hasVisibleBg(el),
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (Math.abs(b.bottom - a.bottom) > 20) {
        return b.bottom - a.bottom;
      }
      if (b.hasBubbleBg !== a.hasBubbleBg) {
        return (b.hasBubbleBg ? 1 : 0) - (a.hasBubbleBg ? 1 : 0);
      }
      return b.text.length - a.text.length;
    });

    return formatOut(candidates[0].text);
  })()`;
}

const FOCUS_COMPOSER_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 16;
  };
  const exact = document.querySelector('textarea[aria-label="消息"], textarea[aria-label="Message"]');
  if (exact && isVisible(exact)) {
    exact.focus();
    exact.click();
    return true;
  }
  const list = Array.from(
    document.querySelectorAll(
      'textarea, [contenteditable="true"], input[type="text"], input:not([type])'
    )
  );
  const visible = list
    .filter((el) => isVisible(el) && el.getBoundingClientRect().top >= window.innerHeight * 0.45)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
  const target = visible[0];
  if (!target) return false;
  target.focus();
  target.click();
  return true;
})()`;

const FALLBACK_CLICK_SEND_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const exact = document.querySelector('textarea[aria-label="消息"], textarea[aria-label="Message"]');
  const list = Array.from(
    document.querySelectorAll(
      'textarea, [contenteditable="true"], input[type="text"], input:not([type])'
    )
  )
    .filter((el) => isVisible(el) && el.getBoundingClientRect().top >= window.innerHeight * 0.45)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);

  const composer = exact && isVisible(exact) ? exact : list[0];
  if (!composer) return false;

  const val =
    typeof composer.value === 'string'
      ? composer.value.trim()
      : (composer.innerText || '').trim();
  if (!val) return true;

  let container = composer.parentElement;
  let composerRect = composer.getBoundingClientRect();
  for (let i = 0; i < 4 && container && container !== document.body; i++) {
    const cr = container.getBoundingClientRect();
    if (cr.width >= composerRect.width && cr.top >= window.innerHeight * 0.45) {
      composerRect = cr;
      if (container.querySelectorAll('button, [role="button"]').length > 0) {
        break;
      }
    }
    container = container.parentElement;
  }

  const scope = container || document.body;
  const btns = Array.from(scope.querySelectorAll('button, [role="button"]')).filter((btn) => {
    if (!isVisible(btn)) return false;
    const r = btn.getBoundingClientRect();
    return (
      r.top >= composerRect.top - 16 &&
      r.bottom <= composerRect.bottom + 16 &&
      r.left >= composerRect.left + composerRect.width * 0.6
    );
  });
  if (btns.length === 0) return false;
  btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
  const sendBtn = btns[0];
  if (typeof sendBtn.click === 'function') sendBtn.click();
  return true;
})()`;

const IS_EMPTY_NEW_SIDE_CHAT_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  let hasHeader = false;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = (node.nodeValue || '').trim();
    if (!/^(新旁聊|New\\s*side\\s*chat)$/i.test(t)) continue;
    const el = node.parentElement;
    if (!el || !isVisible(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width > 0 && r.top >= 0 && r.bottom <= 76) {
      hasHeader = true;
      break;
    }
  }
  return hasHeader;
})()`;

const TOP_LEFT_BACK_BTN_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const btns = Array.from(document.querySelectorAll('button'));
  for (const el of btns) {
    if (!isVisible(el)) continue;
    if (el.getAttribute('data-testid') === 'hatch-chat-switcher-trigger') continue;
    const r = el.getBoundingClientRect();
    if (r.top < 64 && r.left < 64 && r.width <= 48 && r.height <= 48) {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && (el.contains(topEl) || topEl.contains(el))) {
        return { x: cx, y: cy };
      }
    }
  }
  return null;
})()`;

async function sendRealClick(wc: WebContents, x: number, y: number): Promise<void> {
  if (wc.isDestroyed()) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  wc.sendInputEvent({ type: 'mouseDown', x: rx, y: ry, button: 'left', clickCount: 1 });
  await new Promise((r) => setTimeout(r, 25));
  if (wc.isDestroyed()) return;
  wc.sendInputEvent({ type: 'mouseUp', x: rx, y: ry, button: 'left', clickCount: 1 });
}

async function getClickableCenter(
  wc: WebContents,
  selector: string
): Promise<{ x: number; y: number } | null> {
  if (wc.isDestroyed()) return null;
  const script = `(() => {
    const els = document.querySelectorAll(${JSON.stringify(selector)});
    for (const el of els) {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
        continue;
      }
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && (el.contains(topEl) || topEl.contains(el))) {
        return { x: cx, y: cy };
      }
    }
    return null;
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as { x: number; y: number } | null;
  } catch {
    return null;
  }
}

export async function extractLastAssistantReply(
  wc: WebContents,
  maxLength = 1500
): Promise<string | null> {
  if (wc.isDestroyed()) return null;
  try {
    const res = (await wc.executeJavaScript(buildExtractLastReplyScript(maxLength), true)) as
      | string
      | null;
    // Strip internal widget placeholders so they never leak into
    // group-chat results / notes as raw [[hatch_widget:...]] text.
    const cleaned = res ? stripWidgetPlaceholders(res) : '';
    return cleaned ? cleaned : null;
  } catch {
    return null;
  }
}

export async function injectTheaterMessage(
  wc: WebContents,
  text: string,
  autoSend: boolean
): Promise<boolean> {
  if (wc.isDestroyed() || !text.trim()) return false;
  try {
    const focused = (await wc.executeJavaScript(FOCUS_COMPOSER_SCRIPT, true)) as boolean;
    if (!focused) return false;
    wc.focus();
    await wc.insertText(text);
    if (autoSend) {
      await new Promise((r) => setTimeout(r, 120));
      if (!wc.isDestroyed()) {
        wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
        wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
        await new Promise((r) => setTimeout(r, 180));
        if (!wc.isDestroyed()) {
          await wc.executeJavaScript(FALLBACK_CLICK_SEND_SCRIPT, true);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function clickNewSideChat(wc: WebContents): Promise<boolean> {
  if (wc.isDestroyed()) return false;
  try {
    const directCompose = await getClickableCenter(wc, '[data-testid="hatch-chat-compose"]');
    if (directCompose) {
      await sendRealClick(wc, directCompose.x, directCompose.y);
      return true;
    }

    const hasEmptyHeader = Boolean(
      await wc.executeJavaScript(IS_EMPTY_NEW_SIDE_CHAT_SCRIPT, true)
    );
    if (hasEmptyHeader) {
      const existing = await extractLastAssistantReply(wc, 400);
      if (!existing) return true;
    }

    let trigger = await getClickableCenter(wc, '[data-testid="hatch-chat-switcher-trigger"]');
    if (!trigger) {
      const backBtn = (await wc.executeJavaScript(TOP_LEFT_BACK_BTN_SCRIPT, true)) as {
        x: number;
        y: number;
      } | null;
      if (backBtn) {
        await sendRealClick(wc, backBtn.x, backBtn.y);
        await new Promise((r) => setTimeout(r, 380));
        if (wc.isDestroyed()) return false;
        trigger = await getClickableCenter(wc, '[data-testid="hatch-chat-switcher-trigger"]');
      }
    }

    if (!trigger) return false;
    await sendRealClick(wc, trigger.x, trigger.y);
    await new Promise((r) => setTimeout(r, 380));
    if (wc.isDestroyed()) return false;

    const compose = await getClickableCenter(wc, '[data-testid="hatch-chat-compose"]');
    if (compose) {
      await sendRealClick(wc, compose.x, compose.y);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
