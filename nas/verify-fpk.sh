#!/bin/bash
# Verify an .fpk: outer layout, manifest fields, checksum == md5(app.tgz),
# inner app contents, executable cmd scripts, icon sizes.
set -euo pipefail
FPK="${1:?usage: verify-fpk.sh <file.fpk>}"
test -s "$FPK" || { echo "ERROR: $FPK missing/empty"; exit 1; }
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
tar -xzf "$FPK" -C "$WORK"
echo "== outer contents =="; (cd "$WORK" && find . -type f | sort)
for f in app.tgz manifest ICON.PNG ICON_256.PNG config/privilege config/resource \
         cmd/main cmd/install_callback cmd/config_callback cmd/uninstall_callback \
         wizard/install wizard/config wizard/uninstall; do
    test -f "$WORK/$f" || { echo "ERROR: missing $f"; exit 1; }
done
echo "== manifest =="; cat "$WORK/manifest"
grep -q '^appname[[:space:]]*=[[:space:]]*ai-pro-sync' "$WORK/manifest"
grep -q '^service_port[[:space:]]*=[[:space:]]*18787' "$WORK/manifest"
declared="$(grep '^checksum' "$WORK/manifest" | sed -E 's/.*=[[:space:]]*//' | tr -d '[:space:]')"
actual="$(md5sum "$WORK/app.tgz" 2>/dev/null | awk '{print $1}' || md5 -q "$WORK/app.tgz")"
echo "checksum declared=$declared actual=$actual"
[ "$declared" = "$actual" ] || { echo "ERROR: checksum != md5(app.tgz)"; exit 1; }
mkdir -p "$WORK/inner"; tar -xzf "$WORK/app.tgz" -C "$WORK/inner"
echo "== app.tgz contents =="; (cd "$WORK/inner" && find . -type f | sort)
for f in server.py ui/config ui/images/icon_64.png ui/images/icon_256.png; do
    test -f "$WORK/inner/$f" || { echo "ERROR: app.tgz missing $f"; exit 1; }
done
python3 -m py_compile "$WORK/inner/server.py" && echo "server.py compiles"
python3 - "$WORK" <<'EOF'
import json, struct, sys
w = sys.argv[1]
for p in ("config/privilege", "config/resource", "wizard/install",
          "wizard/config", "wizard/uninstall"):
    json.load(open(f"{w}/{p}"))
json.load(open(f"{w}/inner/ui/config"))
for p, want in (("ICON.PNG", 64), ("ICON_256.PNG", 256)):
    data = open(f"{w}/{p}", "rb").read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", p
    width, height = struct.unpack(">II", data[16:24])
    assert (width, height) == (want, want), (p, width, height)
print("JSON configs + icon sizes OK")
EOF
for s in "$WORK"/cmd/*; do test -x "$s" || { echo "ERROR: cmd script not executable: $s"; exit 1; }; done
echo "VERIFY OK: $FPK"
