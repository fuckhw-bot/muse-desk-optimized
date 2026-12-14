# QA 2.1.7

All channels 2.1.7 / Android 20107. Lockfile only top two version fields.

## Why turbopack was absent from 已试 (user diagnostic 21:43)

Page probe DID run (文本行 14, source 页面探针) — the account page was open.
But `__aiproTurbopackQuota` returned null on every failure stage and
quota.ts only pushed `turbopack-action:200` on success, so a failed
in-page path left no trace. The visible list was native
(auth/next-action/router/static48) + page raw POST (next-action:409).
Also the hook trigger was fire-and-forget: main waited a fixed 1.2s,
shorter than Turbopack timeouts, so its result could land after the
probe recorded no_signal.

叠号 trigger (exact): native protocol only — startup sweep, 15-min
silent_sync, manual refresh, login/import; no page/hidden WebView.
Raw POST / next-action is its only Muse path, so on this account it
would hit the same 409 unless its cookie/proxy shape differs.

## Fixes

- Turbopack failures return diag stage: `turbopack:no-runtime`,
  `no-ctx-<mods>m`, `no-subs-<mods>m<preload>p`, `invoke-empty-…`,
  `error`; probe endpoints list it first (not sliced away).
  Android QuotaHook twin synced.
- Hook trigger stores `__aiproQuotaTriggerPromise` + diag; manual
  (force) refresh awaits it (10s cap) instead of fixed 1.2s.
- Manual refresh on sleeping muse/hark account wakes its page in
  background (ensureAccountHasTab, layout unchanged), waits load
  ≤12s, then hook+probe.

## Verification

Desktop tests 187/187 (new: no-runtime diag recorded, wait resolves,
raw POST fallback), electron typecheck pass.
Real-device unverified: next diagnostic will show the exact
turbopack stage if quota still unknown.
