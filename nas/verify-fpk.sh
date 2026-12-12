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
         cmd/main cmd/install_init cmd/install_callback cmd/config_init \
         cmd/config_callback cmd/upgrade_init cmd/upgrade_callback \
         cmd/uninstall_init cmd/uninstall_callback \
         wizard/install wizard/config wizard/uninstall; do
    test -f "$WORK/$f" || { echo "ERROR: missing $f"; exit 1; }
done
echo "== manifest =="; cat "$WORK/manifest"
grep -q '^appname[[:space:]]*=[[:space:]]*ai-pro-sync' "$WORK/manifest"
grep -q '^service_port[[:space:]]*=[[:space:]]*18787' "$WORK/manifest"
grep -Eq '^version[[:space:]]*=[[:space:]]*[0-9]+\.[0-9]+\.[0-9]+' "$WORK/manifest" \
    || { echo "ERROR: manifest version not x.y.z"; exit 1; }
for kv in 'platform[[:space:]]*=[[:space:]]*all' 'source[[:space:]]*=[[:space:]]*thirdparty' \
          'checkport[[:space:]]*=[[:space:]]*true' 'ctl_stop[[:space:]]*=[[:space:]]*true' \
          'desktop_uidir[[:space:]]*=[[:space:]]*ui' \
          'desktop_applaunchname[[:space:]]*=[[:space:]]*ai-pro-sync.Application' \
          'install_dep_apps[[:space:]]*=.*python312'; do
    grep -Eq "^$kv" "$WORK/manifest" || { echo "ERROR: manifest missing $kv"; exit 1; }
done
MANIFEST_VERSION="$(grep '^version' "$WORK/manifest" | sed -E 's/.*=[[:space:]]*//' | tr -d '[:space:]')"
if [ -n "${EXPECT_VERSION:-}" ] && [ "$MANIFEST_VERSION" != "${EXPECT_VERSION#v}" ]; then
    echo "ERROR: manifest version $MANIFEST_VERSION != expected ${EXPECT_VERSION#v}"; exit 1
fi
declared="$(grep '^checksum' "$WORK/manifest" | sed -E 's/.*=[[:space:]]*//' | tr -d '[:space:]')"
actual="$(md5sum "$WORK/app.tgz" 2>/dev/null | awk '{print $1}' || md5 -q "$WORK/app.tgz")"
echo "checksum declared=$declared actual=$actual"
[ "$declared" = "$actual" ] || { echo "ERROR: checksum != md5(app.tgz)"; exit 1; }
mkdir -p "$WORK/inner"; tar -xzf "$WORK/app.tgz" -C "$WORK/inner"
echo "== app.tgz contents =="; (cd "$WORK/inner" && find . -type f | sort)
for f in server.py webui.html ui/config ui/images/icon_64.png ui/images/icon_256.png; do
    test -f "$WORK/inner/$f" || { echo "ERROR: app.tgz missing $f"; exit 1; }
done
python3 -c "import sys; compile(open(sys.argv[1]).read(), 'server.py', 'exec')" \
    "$WORK/inner/server.py" && echo "server.py compiles"
python3 - "$WORK" "$MANIFEST_VERSION" <<'EOF'
import json, os, re, struct, sys
w, manifest_version = sys.argv[1], sys.argv[2]
for p in ("config/privilege", "config/resource", "wizard/install",
          "wizard/config", "wizard/uninstall"):
    json.load(open(f"{w}/{p}"))
priv = json.load(open(f"{w}/config/privilege"))
assert priv.get("username") == "ai-pro-sync" and priv.get("groupname") == "ai-pro-sync", priv
assert priv.get("defaults", {}).get("run-as") == "package", priv
for name in ("install", "config"):
    fields = [i.get("field") for step in json.load(open(f"{w}/wizard/{name}"))
              for i in step.get("items", [])]
    assert "wizard_token" in fields, (name, fields)
fields = [i.get("field") for step in json.load(open(f"{w}/wizard/uninstall"))
          for i in step.get("items", [])]
assert "wizard_data_action" in fields, fields
ui = json.load(open(f"{w}/inner/ui/config"))
entry = ui[".url"]["ai-pro-sync.Application"]
assert entry["port"] == "18787" and entry["url"] == "/", entry
for p, want in (("ICON.PNG", 64), ("ICON_256.PNG", 256),
                ("inner/ui/images/icon_64.png", 64),
                ("inner/ui/images/icon_256.png", 256)):
    data = open(f"{w}/{p}", "rb").read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", p
    width, height = struct.unpack(">II", data[16:24])
    assert (width, height) == (want, want), (p, width, height)
# No runtime state/secrets or bytecode may ship inside the package.
for root, dirs, files in os.walk(w):
    assert "__pycache__" not in dirs, root
    for f in files:
        assert not f.endswith(".pyc"), f
        assert f not in ("token", "proxy.json", "accounts.json",
                         "settings.json", "ai-pro-sync.enc.json",
                         "ai-pro-sync.enc.json.bak", "sing-box.json",
                         "sing-box.log"), f
# In-package version fallbacks must agree with the manifest.
server = open(f"{w}/inner/server.py").read()
m = re.search(r'^VERSION = .*or "([0-9.]+)"', server, re.M)
assert m and m.group(1) == manifest_version, (m and m.group(1), manifest_version)
main = open(f"{w}/cmd/main").read()
assert "TRIM_APPVER:-%s" % manifest_version in main, "cmd/main fallback version"
webui = open(f"{w}/inner/webui.html", encoding="utf-8").read()
for needle in ("chat-frame", "四端同步中枢", "健康检查", "修复登录", "添加账号"):
    assert needle in webui, needle
manifest = open(f"{w}/manifest", encoding="utf-8").read()
assert "display_name" in manifest and "= AI Pro" in manifest, manifest
print("JSON configs + icons + webui + no-secrets + version consistency OK")
EOF
for s in "$WORK"/cmd/*; do
    test -x "$s" || { echo "ERROR: cmd script not executable: $s"; exit 1; }
    head -1 "$s" | grep -q '^#!/bin/bash' || { echo "ERROR: cmd script shebang: $s"; exit 1; }
    bash -n "$s" || { echo "ERROR: cmd script syntax: $s"; exit 1; }
done
if [ -f "$FPK.sha256" ]; then
    (cd "$(dirname "$FPK")" && { sha256sum -c "$(basename "$FPK").sha256" 2>/dev/null \
        || shasum -a 256 -c "$(basename "$FPK").sha256"; }) \
        || { echo "ERROR: sha256 sidecar mismatch"; exit 1; }
    echo "sha256 sidecar OK"
fi
echo "VERIFY OK: $FPK (version $MANIFEST_VERSION)"
