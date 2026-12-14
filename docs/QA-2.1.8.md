# QA 2.1.8

All channels 2.1.8 / Android 20108. Lockfile only top two version fields.

## Android launcher icon: white card removed for good
- User screenshot: launcher still showed a white card (3 dots + lines)
  after the blue-bubble resources shipped in 2.1.0+. Audit: that icon
  exists nowhere in the repo (all launcher PNGs/XML, desktop icon
  png/svg/ico/icns, NAS icons are the chosen flat-blue #0660BA +
  white bubble + blue spark; pixel scan blue-dominant everywhere).
  The launcher was serving a stale cached icon under the old
  `ic_launcher` resource name.
- Fix: launcher resources renamed to a never-shipped name
  `aipro_launcher` / `aipro_launcher_round` /
  `aipro_launcher_foreground` / `aipro_launcher_background`;
  every `ic_launcher*` file deleted (14 files: adaptive xml x2,
  foreground, monochrome, 5 densities x2 PNGs); legacy PNGs
  regenerated from desktop/assets/icon.png (round = circular mask).
- Monochrome/themed layer removed: themed launchers fall back to
  the full-color icon instead of substituting/tinting it.
- Manifest icon/roundIcon and dynamic-shortcut icon updated.
- check-icons.sh guard: any `ic_launcher*` file in res, a
  `<monochrome>` layer, missing aipro resources, or a legacy PNG
  that is not blue-dominant (blue >= 40% opaque and > white) fails CI.

## Verification (local, extracted APK)
- `sh android/check-icons.sh` OK.
- Manual unified-signing APK built: dist/AI-Pro-Android.apk,
  badging 2.1.8 / 20108.
- APK entries: only `aipro_launcher*` launcher resources
  (adaptive xml x2, foreground, 5 densities x2 PNGs);
  zero `ic_launcher` entries; resources.arsc contains
  `aipro_launcher`, not `ic_launcher`.
- Extracted PNGs: blue 0.64-0.70 of opaque, white 0.26-0.30
  (bubble) at every density, square and round.
- Preview: docs/icon-preview-2.1.8.png.
- Not verified: user's launcher after install (new resource name
  should force a fresh read; if the old pinned shortcut remains,
  removing/re-adding the shortcut clears it).
