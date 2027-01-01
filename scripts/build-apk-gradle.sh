#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk-17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$HOME/Android/Sdk/ndk/27.1.12297006}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/Android/.gradle}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmake/3.22.1/bin:$PATH"

echo "1/3 Running Expo prebuild for Android..."
npx expo prebuild --platform android --no-install

echo "2/3 Compiling release APK with Gradle..."
cd "$ROOT_DIR/android"
./gradlew assembleRelease

APK_SOURCE="$ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk"
if [ ! -f "$APK_SOURCE" ]; then
  echo "Error: APK not found at $APK_SOURCE"
  exit 1
fi

cp "$APK_SOURCE" "$ROOT_DIR/vidsave.apk"
echo "3/3 Done! Local APK saved to: $ROOT_DIR/vidsave.apk"
ls -lh "$ROOT_DIR/vidsave.apk"
