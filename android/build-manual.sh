#!/bin/bash
# Manual debug-APK build without Gradle (for restricted-network VMs).
# Normal builds should use ./gradlew assembleDebug (see README).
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
"$BT/aapt2" link -o "$OUT/app-unsigned.apk" -I "$PLATFORM" \
  --manifest app/src/main/AndroidManifest.xml \
  --java "$OUT/gen" --min-sdk-version 26 --target-sdk-version 34 \
  "$OUT/res.zip"
find app/src/main/java "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -encoding UTF-8 -source 17 -target 17 -cp "$PLATFORM:$OUT/webkit/classes.jar:$TC/dl/annotation.jar" \
  -d "$OUT/classes" @"$OUT/sources.txt"
"$BT/d8" --lib "$PLATFORM" --min-api 26 --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class') "$OUT/webkit/classes.jar"
cd "$OUT/dex" && zip -q ../app-unsigned.apk classes.dex && cd "$OLDPWD"
"$BT/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"
if [ ! -f "$TC/debug.keystore" ]; then
  keytool -genkeypair -keystore "$TC/debug.keystore" -storepass android \
    -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=Android Debug,O=MuseDesk,C=CN" >/dev/null 2>&1
fi
mkdir -p dist
"$BT/apksigner" sign --ks "$TC/debug.keystore" --ks-pass pass:android \
  --out dist/MuseDesk-Android-debug.apk "$OUT/app-aligned.apk"
echo "APK: $PWD/dist/MuseDesk-Android-debug.apk"
