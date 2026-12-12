#!/bin/sh
# Regression guard: Android vector drawables must use android:pathData.
# A plain d="..." attribute (SVG syntax) renders as an invisible icon.
# Also catches: malformed XML, empty pathData, fully transparent
# paint (invisible icon), missing viewport, and R.drawable references
# to icons that do not exist.
# NOTE: CI runs this with working-directory=android, so invoke as
# `sh check-icons.sh` (not android/check-icons.sh).
# Optional arg: drawable dir to check (used by fixture tests).
DIR="${1:-$(dirname "$0")/app/src/main/res/drawable}"
python3 - "$DIR" <<'PYEOF'
import glob, os, re, sys
import xml.etree.ElementTree as ET
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, "ic_*.xml")))
if not files:
    print(f"icon check FAILED: no ic_*.xml found in {d}")
    sys.exit(1)
bad = []
NS = "{http://schemas.android.com/apk/res/android}"
for f in files:
    text = open(f, encoding="utf-8", errors="ignore").read()
    if re.search(r'[\s]d="', text):
        bad.append(f"BAD d= attribute (SVG syntax, invisible icon): {f}")
    if "<path" in text and "android:pathData" not in text:
        bad.append(f"MISSING android:pathData: {f}")
    try:
        root = ET.fromstring(text)
    except Exception as e:
        bad.append(f"MALFORMED XML: {f}: {e}")
        continue
    if root.tag != "vector":
        continue
    if not root.get(NS + "viewportWidth") or not root.get(NS + "viewportHeight"):
        bad.append(f"MISSING viewport: {f}")
    paths = root.findall("path")
    if not paths:
        bad.append(f"NO <path>: {f}")
    for p in paths:
        data = (p.get(NS + "pathData") or "").strip()
        if not data:
            bad.append(f"EMPTY android:pathData: {f}")
        elif not re.match(r"^[Mm]", data):
            bad.append(f"pathData must start with moveto: {f}: {data[:24]}")
        fill = (p.get(NS + "fillColor") or "").upper()
        stroke = (p.get(NS + "strokeColor") or "").upper()
        def visible(c):
            # #AARRGGBB with alpha 00, or absent, paints nothing.
            return bool(c) and not (len(c) == 9 and c.startswith("#00"))
        if not visible(fill) and not visible(stroke):
            bad.append(f"INVISIBLE paint (transparent fill+stroke): {f}")
# Referenced icons must exist (only when run inside the repo layout;
# fixture dirs passed as $1 skip this).
java_root = os.path.join(os.path.dirname(os.path.abspath(d)), "..", "java")
if os.path.isdir(java_root):
    have = {os.path.splitext(os.path.basename(f))[0] for f in files}
    have |= {os.path.splitext(os.path.basename(f))[0]
             for f in glob.glob(os.path.join(d, "*.xml"))}
    for jf in glob.glob(os.path.join(java_root, "**", "*.java"), recursive=True):
        src = open(jf, encoding="utf-8", errors="ignore").read()
        for ref in re.findall(r"(?<!android\.)R\.drawable\.([a-z0-9_]+)", src):
            if ref not in have:
                bad.append(f"MISSING drawable R.drawable.{ref} referenced in {jf}")
if bad:
    print("icon check FAILED:")
    print("\n".join(sorted(set(bad))))
    sys.exit(1)
print(f"icon check OK ({len(files)} icons in {d})")
PYEOF
