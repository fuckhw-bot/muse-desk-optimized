#!/bin/sh
# Regression guard: Android vector drawables must use android:pathData.
# A plain d="..." attribute (SVG syntax) renders as an invisible icon.
# NOTE: CI runs this with working-directory=android, so invoke as
# `sh check-icons.sh` (not android/check-icons.sh).
# Optional arg: drawable dir to check (used by fixture tests).
DIR="${1:-$(dirname "$0")/app/src/main/res/drawable}"
python3 - "$DIR" <<'PYEOF'
import glob, os, re, sys
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, "ic_*.xml")))
if not files:
    print(f"icon check FAILED: no ic_*.xml found in {d}")
    sys.exit(1)
bad = []
for f in files:
    text = open(f, encoding="utf-8", errors="ignore").read()
    if re.search(r'[\s]d="', text):
        bad.append(f"BAD d= attribute (SVG syntax, invisible icon): {f}")
    if "<path" in text and "android:pathData" not in text:
        bad.append(f"MISSING android:pathData: {f}")
if bad:
    print("icon check FAILED:")
    print("\n".join(bad))
    sys.exit(1)
print(f"icon check OK ({len(files)} icons in {d})")
PYEOF
