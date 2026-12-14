import { ipcRenderer, webFrame } from 'electron';
import { PASSKEY_GUARD_SCRIPT } from '../src/lib/passkeyGuard';
import { IDENTITY_HOOK_SCRIPT } from '../src/lib/identityHook';
import { timezoneOverrideScript } from '../src/lib/timezone';
import { languageOverrideScript } from '../src/lib/userAgent';
import { autoApproveScript } from '../src/lib/autoApprove';
import {
  DESKTOP_QUOTA_BRIDGE_SCRIPT,
  QUOTA_HOOK_SCRIPT,
} from '../src/lib/quotaHook';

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
  // Per-account timezone （叠号）: main passes --aipro-timezone=<IANA>
  // via additionalArguments; install the override at document-start.
  const arg = (process.argv || []).find((a) =>
    a.startsWith('--aipro-timezone='));
  const tz = arg ? arg.slice('--aipro-timezone='.length) : '';
  const script = tz ? timezoneOverrideScript(tz) : '';
  if (script) void webFrame.executeJavaScript(script);
  // Per-account fingerprint language: --aipro-language=<list> from
  // main; align navigator.language(s) with the session header.
  const langArg = (process.argv || []).find((a) =>
    a.startsWith('--aipro-language='));
  const langScript = langArg
    ? languageOverrideScript(langArg.slice('--aipro-language='.length))
    : '';
  if (langScript) void webFrame.executeJavaScript(langScript);
} catch {
  // Non-fatal: page keeps the system timezone.
}

try {
  // Auto-approve watcher （叠号 autoApprove, default off): main passes
  // --aipro-auto-approve=1 via additionalArguments only when the
  // user enabled it in Settings; the script self-gates by host and
  // prompt shape (see lib/autoApprove.ts). Live toggles reach open
  // pages via viewManager.applyGlobalSettings.
  let enabled = (process.argv || []).includes('--aipro-auto-approve=1');
  try {
    const current = ipcRenderer.sendSync('settings:auto-approve');
    if (typeof current === 'boolean') enabled = current;
  } catch { /* fall back to the creation-time arg */ }
  void webFrame.executeJavaScript(autoApproveScript(enabled));
} catch {
  // Non-fatal: prompts simply wait for a manual click.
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
  // localStorage __muse_cached_quota__ for the quota probe, and
  // publishes each reading through AiProBridge. That bridge only
  // existed on Android, so on desktop hook captures never reached
  // the main process (subtitle stuck at 探针无信号 until a probe
  // happened to read the cache). Install the desktop bridge in the
  // SAME injection, before the hook, so even the document-start
  // cached publish is forwarded; relay it to main over IPC. The
  // main process re-validates the label (page scripts can
  // postMessage too) and attributes it by sender webContents.
  const host = ((globalThis as any).location?.hostname || '').toLowerCase();
  if (/(^|\.)(muse\.ai|hark\.com)$/.test(host)) {
    (globalThis as any).addEventListener?.('message', (event: any) => {
      try {
        if (event.origin !== (globalThis as any).location?.origin) return;
        const payload = event.data?.__aiproQuotaResult;
        if (typeof payload !== 'string' || payload.length > 2000) return;
        ipcRenderer.send('account:quota-hook', payload);
      } catch { /* gone */ }
    });
  }
  void webFrame.executeJavaScript(
    `${DESKTOP_QUOTA_BRIDGE_SCRIPT};${QUOTA_HOOK_SCRIPT}`
  );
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
