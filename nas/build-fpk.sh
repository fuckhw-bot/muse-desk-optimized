#!/bin/bash
# Build dist/AI-Pro-Sync.fpk from nas/fpk/.
# Preferred: official fnpack (PATH, $FNPACK, or downloaded pinned release).
# Fallback: manual double-tar.gz replicating fnpack 1.2.3 output layout:
#   outer .fpk = tar.gz{ app.tgz, cmd/, config/, wizard/, manifest(+checksum), ICON*.PNG }
#   app.tgz    = tar.gz of app/ contents (+ config/ copy, as fnpack emits)
#   manifest checksum = md5(app.tgz)
# Usage: [VERSION=1.8.7] [FNPACK=/path/fnpack] bash nas/build-fpk.sh
set -euo pipefail
cd "$(dirname "$0")"
SRC="$PWD/fpk"
DIST="$PWD/dist"
mkdir -p "$DIST"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp -R "$SRC" "$WORK/pkg"
find "$WORK/pkg" -name .DS_Store -delete
find "$WORK/pkg" -name __pycache__ -type d -exec rm -rf {} + 2>/dev/null || true
find "$WORK/pkg" -name '*.pyc' -delete
# Never ship runtime state/secrets that may sit in a dev checkout.
rm -f "$WORK/pkg/app/token" "$WORK/pkg/app/proxy.json" \
      "$WORK/pkg/app/accounts.json" "$WORK/pkg/app/settings.json" \
      "$WORK/pkg/app/sing-box.json" "$WORK/pkg/app/sing-box.log" \
      "$WORK/pkg/app/ai-pro-sync.enc.json" "$WORK/pkg/app/ai-pro-sync.enc.json.bak"
chmod +x "$WORK/pkg/cmd/"*

if [ -n "${VERSION:-}" ]; then
    # Align package version with the release tag (v1.8.7 -> 1.8.7).
    ver="${VERSION#v}"
    case "$ver" in
        *[!0-9.]*|*..*|.*|*.) echo "ERROR: VERSION '$VERSION' is not x.y.z"; exit 1 ;;
    esac
    sed -i.bak -E "s/^version[[:space:]]*=.*/version               = $ver/" "$WORK/pkg/manifest"
    rm -f "$WORK/pkg/manifest.bak"
    # Keep in-package fallbacks in step too: TRIM_APPVER normally wins at
    # runtime, but a stale hardcoded default would misreport the version
    # (status page /health) wherever fnOS does not pass it.
    sed -i.bak -E "/^VERSION =/s/\"[0-9]+\.[0-9]+\.[0-9]+\"/\"$ver\"/" "$WORK/pkg/app/server.py"
    rm -f "$WORK/pkg/app/server.py.bak"
    sed -i.bak -E "s/TRIM_APPVER:-[0-9]+\.[0-9]+\.[0-9]+/TRIM_APPVER:-$ver/" "$WORK/pkg/cmd/main"
    rm -f "$WORK/pkg/cmd/main.bak"
    grep -q "version               = $ver" "$WORK/pkg/manifest" || { echo "ERROR: manifest version align failed"; exit 1; }
    grep -q "\"$ver\"" "$WORK/pkg/app/server.py" || { echo "ERROR: server.py version align failed"; exit 1; }
    grep -q "TRIM_APPVER:-$ver" "$WORK/pkg/cmd/main" || { echo "ERROR: cmd/main version align failed"; exit 1; }
fi

FNPACK_BIN="${FNPACK:-$(command -v fnpack || true)}"
[ -n "$FNPACK_BIN" ] && [ ! -x "$FNPACK_BIN" ] && FNPACK_BIN=""
if [ -z "$FNPACK_BIN" ] && [ "${FNPACK_DOWNLOAD:-1}" = "1" ]; then
    case "$(uname -s)-$(uname -m)" in
        Linux-x86_64)  asset=fnpack-1.2.3-linux-amd64 ;;
        Linux-aarch64) asset=fnpack-1.2.3-linux-arm64 ;;
        Darwin-arm64)  asset=fnpack-1.2.3-darwin-arm64 ;;
        Darwin-x86_64) asset=fnpack-1.2.3-darwin-amd64 ;;
        *) asset="" ;;
    esac
    if [ -n "$asset" ] && curl -fsSL --max-time 60 -o "$WORK/fnpack" \
            "https://static2.fnnas.com/fnpack/$asset" 2>/dev/null; then
        # No official checksum is published for fnpack; if the caller pins
        # one via FNPACK_SHA256 it is enforced, otherwise warn loudly.
        if [ -n "${FNPACK_SHA256:-}" ]; then
            echo "$FNPACK_SHA256  $WORK/fnpack" | { sha256sum -c - 2>/dev/null || shasum -a 256 -c -; } \
                || { echo "ERROR: downloaded fnpack sha256 mismatch"; exit 1; }
        else
            echo "WARNING: fnpack downloaded over HTTPS without a pinned checksum (set FNPACK_SHA256 to enforce)"
        fi
        chmod +x "$WORK/fnpack"
        FNPACK_BIN="$WORK/fnpack"
    fi
fi

OUT="$DIST/AI-Pro-Sync.fpk"
rm -f "$OUT"
if [ -n "$FNPACK_BIN" ]; then
    echo "Building with official fnpack: $FNPACK_BIN"
    (cd "$WORK/pkg" && "$FNPACK_BIN" build)
    built="$(ls "$WORK"/pkg/*.fpk | head -1)"
    [ -n "$built" ] && [ -s "$built" ] || { echo "ERROR: fnpack produced no .fpk"; exit 1; }
    cp "$built" "$OUT"
else
    echo "WARNING: fnpack unavailable, using manual tar.gz fallback (same layout, unverified vs fnOS installer)"
    mkdir -p "$WORK/stage/app"
    cp -R "$WORK/pkg/app/." "$WORK/stage/app/"
    cp -R "$WORK/pkg/config" "$WORK/stage/app/config"
    mkdir -p "$WORK/stage/app/server" "$WORK/stage/app/www"
    tar -czf "$WORK/stage/app.tgz" -C "$WORK/stage/app" .
    checksum="$(md5sum "$WORK/stage/app.tgz" 2>/dev/null | awk '{print $1}' || md5 -q "$WORK/stage/app.tgz")"
    grep -v '^checksum' "$WORK/pkg/manifest" > "$WORK/stage/manifest"
    printf 'checksum              = %s\n' "$checksum" >> "$WORK/stage/manifest"
    cp -R "$WORK/pkg/cmd" "$WORK/pkg/config" "$WORK/pkg/wizard" "$WORK/stage/"
    cp "$WORK/pkg/ICON.PNG" "$WORK/pkg/ICON_256.PNG" "$WORK/stage/"
    tar -czf "$OUT" -C "$WORK/stage" app.tgz cmd config wizard manifest ICON.PNG ICON_256.PNG
fi

test -s "$OUT"
(cd "$DIST" && { sha256sum AI-Pro-Sync.fpk > AI-Pro-Sync.fpk.sha256 2>/dev/null \
    || shasum -a 256 AI-Pro-Sync.fpk > AI-Pro-Sync.fpk.sha256; })
ls -lh "$OUT" "$OUT.sha256"
bash "$PWD/verify-fpk.sh" "$OUT"
