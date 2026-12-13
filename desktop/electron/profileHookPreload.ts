import { ipcRenderer, webFrame } from 'electron';
import { PASSKEY_GUARD_SCRIPT } from '../src/lib/passkeyGuard';
import { IDENTITY_HOOK_SCRIPT } from '../src/lib/identityHook';
import { QUOTA_HOOK_SCRIPT } from '../src/lib/quotaHook';

// Suppress passkey autofill (conditional mediation) before any page
// script can start it: in Electron it degrades to the modal Windows
// passkey dialog on login-page load/focus. Explicit user-clicked
// passkey and password login pass through. Runs even on verification
// hosts (unlike the identity hook below) — it only touches
// navigator.credentials, and a challenge page must not pop it either.
try {
  void webFrame.executeJavaScript(PASSKEY_GUARD_SCRIPT);
} catch {
  // Non-fatal: login still works, autofill dialog may reappear.
}


try {
  // Main-world injection at preload time ≈ document-start, before the
  // app's own API calls resolve.
  void webFrame.executeJavaScript(IDENTITY_HOOK_SCRIPT);
} catch {
  // Non-fatal: DOM extraction strategies still apply after login.
}

try {
  // Quota network hook (muse/hark only, self-gating by host):
  // captures subscription/billing responses into
  // localStorage __muse_cached_quota__ for the quota probe.
  void webFrame.executeJavaScript(QUOTA_HOOK_SCRIPT);
} catch {
  // Non-fatal: native quota + probe endpoints still apply.
}

/**
 * New-reply observer (isolated world): watches for newly added message-like
 * DOM nodes and reports throttled activity to the main process, which
 * decides badge/notification by visibility + window focus. It never reads
 * message content beyond node text length, and ignores the composer,
 * menus, and the initial render burst.
 */
try {
  // Verification pages run untouched: no observer either.
  if (!/(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net)$/i.test((globalThis as any).location?.hostname || '')) {
  const startedAt = Date.now();
  let lastSent = 0;
  let pending = false;
  const MESSAGE_HINT =
    /message|assistant|response|reply|bubble|markdown|prose|chat-turn|model-response/i;
  const send = () => {
    const now = Date.now();
    if (now - lastSent < 15_000) {
      if (!pending) {
        pending = true;
        setTimeout(() => { pending = false; send(); }, 15_000 - (now - lastSent));
      }
      return;
    }
    lastSent = now;
    try { ipcRenderer.send('account:page-activity'); } catch { /* gone */ }
  };
  const looksLikeReply = (node: unknown): boolean => {
    const el = node as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!el || typeof el !== 'object' || !el.getBoundingClientRect) return false;
    if (el.closest('textarea, input, [contenteditable="true"], nav, header, [role="menu"], [role="dialog"]')) {
      return false;
    }
    const text = (el.textContent || '').trim();
    if (text.length < 24) return false;
    const hint = `${el.className || ''} ${el.getAttribute('data-testid') || ''} ${el.getAttribute('role') || ''}`;
    if (MESSAGE_HINT.test(hint)) return true;
    // Generic fallback: a sizeable new block in the main column.
    const r = el.getBoundingClientRect();
    return r.width > 200 && r.height > 24 && text.length > 60;
  };
  const start = () => {
    const doc = (globalThis as any).document;
    if (!doc?.documentElement) return;
    const observer = new (globalThis as any).MutationObserver((mutations: any[]) => {
      if (Date.now() - startedAt < 8_000) return;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (looksLikeReply(node)) { send(); return; }
        }
      }
    });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
  };
  const doc0 = (globalThis as any).document;
  if (doc0?.readyState === 'loading') {
    doc0.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
  }
} catch {
  // Non-fatal: title-change detection in the main process still applies.
}
