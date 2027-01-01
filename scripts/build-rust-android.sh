#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUST_DIR="$ROOT_DIR/rust/vidsave-core"
JNI_OUT="$ROOT_DIR/modules/ytdlp-bridge/android/src/main/jniLibs"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$HOME/Android/Sdk/ndk/27.1.12297006}"

if ! command -v cargo >/dev/null 2>&1; then
  echo "Error: cargo is not installed. Install Rust from https://rustup.rs"
  exit 1
fi

if ! rustup show active-toolchain >/dev/null 2>&1; then
  echo "Setting default Rust stable toolchain..."
  rustup default stable
fi

if ! command -v cargo-ndk >/dev/null 2>&1; then
  echo "Installing cargo-ndk..."
  cargo install cargo-ndk
fi

echo "Ensuring Android Rust targets are installed..."
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android

mkdir -p "$JNI_OUT"

echo "Cross-compiling vidsave-core (Rust -> Android JNI .so)..."
cd "$RUST_DIR"
cargo ndk \
  -t arm64-v8a \
  -t armeabi-v7a \
  -t x86_64 \
  --platform 24 \
  -o "$JNI_OUT" \
  build --release

echo "Rust JNI libraries ready in: $JNI_OUT"
ls -lh "$JNI_OUT"/*/*.so
