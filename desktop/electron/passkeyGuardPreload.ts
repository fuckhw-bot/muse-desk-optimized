import { webFrame } from 'electron';
import { PASSKEY_GUARD_SCRIPT } from '../src/lib/passkeyGuard';
import { timezoneOverrideScript } from '../src/lib/timezone';

/**
 * Popup-only preload: suppress passkey autofill (conditional
 * mediation) so OAuth/login popups don't pop the Windows passkey
 * dialog on load/focus. Deliberately nothing else — no identity
 * hook, no reply observer — auth/verification pages otherwise run
 * untouched. See src/lib/passkeyGuard.ts for why a JS guard is the
 * only lever Electron 33 offers here.
 */
try {
  void webFrame.executeJavaScript(PASSKEY_GUARD_SCRIPT);
} catch {
  // Non-fatal: explicit passkey/password login still works; only the
  // autofill-dialog suppression is lost for this popup.
}

try {
  // Per-account timezone （叠号）: main passes --aipro-timezone=<IANA>
  // via additionalArguments; install the override at document-start.
  const arg = (process.argv || []).find((a) =>
    a.startsWith('--aipro-timezone='));
  const tz = arg ? arg.slice('--aipro-timezone='.length) : '';
  const script = tz ? timezoneOverrideScript(tz) : '';
  if (script) void webFrame.executeJavaScript(script);
} catch {
  // Non-fatal: page keeps the system timezone.
}
