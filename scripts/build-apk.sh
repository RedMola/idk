#!/usr/bin/env bash
# Build a signed, sideloadable APK from the web game.
#
# Needs:
#   - JDK 17+ (JAVA_HOME, or javac/java/keytool on PATH)
#   - Android SDK with "platforms;android-34" and "build-tools;34.0.0"
#     (ANDROID_HOME or ANDROID_SDK_ROOT)
#
# Usage: npm run build:apk      (or: bash scripts/build-apk.sh)
# Output: release/emberblade-<version>.apk
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID="$ROOT/android"
APP="$ANDROID/app/src/main"
OUT="$ANDROID/build"
VERSION_NAME="2.1.0"
VERSION_CODE="7"
MIN_SDK="21"
TARGET_SDK="34"
BT_VERSION="34.0.0"
APK_NAME="emberblade-${VERSION_NAME}.apk"
KEYSTORE="$ANDROID/keystore/emberblade.jks"
KEY_ALIAS="emberblade"
KEY_PASS="emberblade"

if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ]; then
  JAVA_BIN="$JAVA_HOME/bin"
else
  JAVAC_PATH="$(command -v javac || true)"
  if [ -z "$JAVAC_PATH" ]; then
    echo "javac not found. Install JDK 17+ and set JAVA_HOME." >&2
    exit 1
  fi
  JAVA_BIN="$(cd "$(dirname "$JAVAC_PATH")" && pwd)"
  export JAVA_HOME="$(cd "$JAVA_BIN/.." && pwd)"
fi
export PATH="$JAVA_BIN:$PATH"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK" ]; then
  if command -v sdkmanager >/dev/null 2>&1; then
    SDK="$(cd "$(dirname "$(command -v sdkmanager)")/../../.." && pwd)"
  else
    echo "Android SDK not found. Set ANDROID_HOME." >&2
    exit 1
  fi
fi

BT="$SDK/build-tools/$BT_VERSION"
PLATFORM_JAR="$SDK/platforms/android-$TARGET_SDK/android.jar"
for tool in aapt2 d8 zipalign apksigner; do
  [ -x "$BT/$tool" ] || { echo "Missing $BT/$tool. Install build-tools;$BT_VERSION." >&2; exit 1; }
done
[ -f "$PLATFORM_JAR" ] || { echo "Missing $PLATFORM_JAR. Install platforms;android-$TARGET_SDK." >&2; exit 1; }

echo "[1/6] web build"
(cd "$ROOT" && npm run build)

echo "[2/6] copy web assets into APK assets"
rm -rf "$APP/assets/public"
mkdir -p "$APP/assets/public" "$OUT"
cp -R "$ROOT/dist/." "$APP/assets/public/"

echo "[3/6] compile resources"
rm -rf "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/classes.jar" "$OUT/res.zip" \
  "$OUT/base.apk" "$OUT/unsigned.apk" "$OUT/aligned.apk" "$OUT/$APK_NAME"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"
"$BT/aapt2" compile --dir "$APP/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$APP/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  --java "$OUT/gen" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$APP/assets" \
  --auto-add-overlay

echo "[4/6] compile Java and dex"
"$JAVA_BIN/javac" -encoding UTF-8 -Xlint:-options -source 8 -target 8 \
  -bootclasspath "$PLATFORM_JAR" \
  -d "$OUT/classes" \
  "$APP/java/com/emberblade/game/MainActivity.java" \
  "$OUT/gen/com/emberblade/game/R.java"
"$JAVA_BIN/jar" cf "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" --release --lib "$PLATFORM_JAR" --min-api "$MIN_SDK" --output "$OUT/dex" "$OUT/classes.jar"

echo "[5/6] package and align"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q -j "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "[6/6] sign"
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  "$JAVA_BIN/keytool" -genkeypair -noprompt \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KEY_PASS" -keypass "$KEY_PASS" \
    -dname "CN=Ember Blade, OU=Game, O=EmberBlade, C=KR"
fi
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT/$APK_NAME" \
  "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/$APK_NAME" | head -n 4

mkdir -p "$ROOT/release"
cp "$OUT/$APK_NAME" "$ROOT/release/$APK_NAME"
echo "APK: $ROOT/release/$APK_NAME"
ls -lh "$ROOT/release/$APK_NAME"
