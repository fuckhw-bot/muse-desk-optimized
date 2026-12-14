# QA 2.1.0

## Regression ledger
| Issue | Root cause | Fix | Evidence |
|---|---|---|---|
| Desktop quota 探针无信号 | Hook publish only to Android bridge (undefined on desktop); trigger never called by main; no_signal suppressed 15min; cache order masked fresh Hark | Desktop bridge postMessage→IPC, main-process trigger on load/login/probe, force re-probe, hookLabel last | desktop tests 163/163, typecheck, build:electron |
| Diehao quota diff | Protocol identical; desktop proxy fail-open, cookie dedup path order reversed, ses.fetch wire headers, 403 veto | Fail-closed proxy+auth, entry cookie header long-path first, net.request credentials omit, 403 discovery | docs/diehao-quota-diff.md, proxyTimezone tests |
| Name not auto-refresh | Desktop: non-placeholder+avatar short-circuited; Android: identityFetched set on avatar-only | Per-field completeness both ends, triggers popup/import/sync, Muse-only once, custom preserved | loginState tests, PureLogicTest 321 |
| Android icon unchanged/contacts-card | Inverted pale design in resources | Chosen flat blue + white bubble + blue spark all densities/adaptive/round/monochrome, guard in check-icons | APK-extracted verification, docs/icon-preview-2.1.0.png, check-icons OK |
| Remark/proxy/timezone/cookie | Diehao parity | Blank remark auto email, per-account proxy+timezone injection, cookie import retained | proxyTimezone tests |

## Verification
- Desktop npm test 163/163, typecheck pass
- Android check-icons OK, unified-signed APK built dist/AI-Pro-Android.apk 2.1.0/20100
- NAS 36 tests OK, fpk verify 2.1.0
- Real-device unverified: quota numbers, name fetch, launcher icon (cache may need reinstall/restart)
