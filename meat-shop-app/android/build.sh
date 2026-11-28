#!/usr/bin/env bash
# Builds the Gulzar Mutton Shop APK without Gradle:
#   aapt2 (resources) -> javac -> d8 (dex) -> zipalign -> apksigner
#
# Requirements:
#   * JDK 17           ($JAVA_HOME or ~/tools/jdk-17*)
#   * Android SDK      ($ANDROID_SDK_ROOT or ~/tools/android-sdk)
#       - platform-tools, platforms;android-34, build-tools;34.0.0
#
# Usage: ./build.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$HERE/../app"
ADMIN_DIR="$HERE"
OUT="$HERE/build"
DIST="$HERE/../dist"

SDK="${ANDROID_SDK_ROOT:-$HOME/tools/android-sdk}"
if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$(ls -d "$HOME"/tools/jdk-17* 2>/dev/null | head -1)"
fi
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAVA_HOME/bin/javac" "$JAVA_HOME/bin/keytool" "$ANDROID_JAR"; do
  if [ ! -e "$tool" ]; then
    echo "missing build dependency: $tool" >&2
    exit 1
  fi
done

VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0.0}"
KS_PASS="${KS_PASS:-gulzar-shop-2026}"
KEYSTORE="$ADMIN_DIR/keystore/gulzar-release.jks"
APK_NAME="Gulzar-Mutton-Shop-${VERSION_NAME}.apk"

rm -rf "$OUT"
mkdir -p "$OUT/assets" "$OUT/classes" "$OUT/dex" "$OUT/gen" "$DIST"

# ---------------------------------------------------------------- web assets
cp "$APP_DIR/index.html" "$OUT/assets/index.html"
cp "$APP_DIR/manifest.json" "$OUT/assets/manifest.json"
cp "$APP_DIR/cloud.js" "$OUT/assets/cloud.js"
mkdir -p "$OUT/assets/vendor"
cp -r "$APP_DIR/vendor/." "$OUT/assets/vendor/"

# Cloud config: only the publishable (public) key is baked into the APK.
if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_PUBLISHABLE_KEY:-}" ]; then
  python3 - "$OUT/assets/config.js" <<'PY'
import json, os, sys
cfg = {
    "url": os.environ["SUPABASE_URL"].rstrip("/"),
    "publishableKey": os.environ["SUPABASE_PUBLISHABLE_KEY"],
    "adminEmail": os.environ.get("SUPABASE_ADMIN_EMAIL", "admin@gulzar.shop"),
    "staffEmail": os.environ.get("SUPABASE_STAFF_EMAIL", "staff@gulzar.shop"),
}
with open(sys.argv[1], "w", encoding="utf-8") as fh:
    fh.write("window.GULZAR_SUPABASE = " + json.dumps(cfg, ensure_ascii=False) + ";\n")
PY
  echo "cloud config: enabled"
else
  cp "$APP_DIR/config.js" "$OUT/assets/config.js"
  echo "cloud config: offline build (no SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY)"
fi

# ---------------------------------------------------------------- resources
python3 "$ADMIN_DIR/make_icons.py" >/dev/null

"$BT/aapt2" compile --dir "$HERE/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/app-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$HERE/AndroidManifest.xml" \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 23 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  "$OUT/res.zip"

# ---------------------------------------------------------------- java -> dex
find "$HERE/java" "$OUT/gen" -name '*.java' -print > "$OUT/sources.txt"
"$JAVA_HOME/bin/javac" \
  -source 17 -target 17 \
  -classpath "$ANDROID_JAR" \
  -d "$OUT/classes" \
  @"$OUT/sources.txt" 2>&1 | grep -v "bootstrap class path" || true

if [ ! -d "$OUT/classes/com/gulzar/muttonshop" ]; then
  echo "java compilation failed" >&2
  exit 1
fi

# shellcheck disable=SC2046
"$BT/d8" --lib "$ANDROID_JAR" --release --min-api 23 \
  --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

( cd "$OUT/dex" && zip -q -X "$OUT/app-unsigned.apk" classes.dex )

# ---------------------------------------------------------------- sign
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  "$JAVA_HOME/bin/keytool" -genkeypair -v \
    -keystore "$KEYSTORE" -alias gulzar \
    -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -dname "CN=Gulzar Mutton Shop, OU=Operations, O=Gulzar Mutton Shop, L=Rawalpindi, ST=Punjab, C=PK" \
    >/dev/null 2>&1
fi

"$BT/zipalign" -f -p 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias gulzar \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --v1-signing-enabled true --v2-signing-enabled true \
  --out "$DIST/$APK_NAME" "$OUT/app-aligned.apk"

"$BT/apksigner" verify --print-certs "$DIST/$APK_NAME" >/dev/null
echo
echo "APK ready: $DIST/$APK_NAME"
ls -lh "$DIST/$APK_NAME"
