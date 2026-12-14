#!/bin/bash
# Manual APK build without Gradle (for restricted-network VMs).
# Signs with the unified release key in ../.signing/ when present (same key
# CI uses, so in-app updates install over); otherwise falls back to a local
# debug key with a warning. Normal builds should use Gradle (see README).
set -euo pipefail
cd "$(dirname "$0")"
TC="$PWD/toolchain"
BT="$TC/sdk/build-tools/34.0.0"
PLATFORM="$TC/sdk/platforms/android-34/android.jar"
export JAVA_HOME="${JAVA_HOME:-$TC/jdk}"
export PATH="$JAVA_HOME/bin:$PATH"
OUT="$PWD/build-manual"
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"
# dependency: AndroidX WebKit AAR (classes.jar)
mkdir -p "$OUT/webkit" && cd "$OUT/webkit" && unzip -oq "$TC/dl/webkit.aar" && cd "$OLDPWD"
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/res.zip"
# -A bundles app/src/main/assets (platform-icons/*.png); Gradle does
# this by default, the manual aapt2 link must be told explicitly or
# the APK ships without the bundled platform icons.
"$BT/aapt2" link -o "$OUT/app-unsigned.apk" -I "$PLATFORM" \
  --manifest app/src/main/AndroidManifest.xml \
  -A app/src/main/assets \
  --java "$OUT/gen" --min-sdk-version 26 --target-sdk-version 34 \
  "$OUT/res.zip"
find app/src/main/java "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -encoding UTF-8 -source 17 -target 17 -cp "$PLATFORM:$OUT/webkit/classes.jar:$TC/dl/annotation.jar" \
  -d "$OUT/classes" @"$OUT/sources.txt"
"$BT/d8" --lib "$PLATFORM" --min-api 26 --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class') "$OUT/webkit/classes.jar"
cd "$OUT/dex" && zip -q ../app-unsigned.apk classes.dex && cd "$OLDPWD"
"$BT/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"
SIGNING_DIR="$PWD/../.signing"
mkdir -p dist ../dist
if [ -f "$SIGNING_DIR/mh-release.jks" ] && [ -f "$SIGNING_DIR/signing.properties" ]; then
  # shellcheck disable=SC1091
  set -a; . "$SIGNING_DIR/signing.properties"; set +a
  "$BT/apksigner" sign --ks "$SIGNING_DIR/mh-release.jks" \
    --ks-key-alias "$MH_KEY_ALIAS" \
    --ks-pass env:MH_KEYSTORE_PASSWORD --key-pass env:MH_KEY_PASSWORD \
    --out dist/AI-Pro-Android.apk "$OUT/app-aligned.apk"
  echo "Signed with unified release key (.signing/mh-release.jks)"
else
  echo "WARNING: ../.signing/ release key not found; signing with a local DEBUG key." >&2
  echo "WARNING: this APK will NOT install over release-signed builds (signature conflict). Do not publish it." >&2
  if [ ! -f "$TC/debug.keystore" ]; then
    keytool -genkeypair -keystore "$TC/debug.keystore" -storepass android \
      -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
      -validity 10000 -dname "CN=Android Debug,O=MuseDesk,C=CN" >/dev/null 2>&1
  fi
  "$BT/apksigner" sign --ks "$TC/debug.keystore" --ks-pass pass:android \
    --out dist/AI-Pro-Android.apk "$OUT/app-aligned.apk"
fi
cp dist/AI-Pro-Android.apk ../dist/AI-Pro-Android.apk
echo "APK: $PWD/../dist/AI-Pro-Android.apk"
