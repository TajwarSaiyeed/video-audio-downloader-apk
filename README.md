# VidSave — Offline Video & Audio Downloader (APK)

Open-source, on-device Android video & audio downloader built with **Expo SDK 58 (React Native 0.88)**, **`yt-dlp` + `FFmpeg`** (`youtubedl-android`), and a **Rust JNI** native core (`rust/vidsave-core`). Includes a static public landing page (`landing/`) ready for Vercel.

## Highlights
- **100% On-Device `yt-dlp` + `FFmpeg`**: Supports YouTube, Shorts, Instagram Reels, TikTok, Facebook, X, SoundCloud, Vimeo, and 1,000+ sites with zero backend server.
- **Small Offline Files First**: Curated `360p Saver`, `480p Compact` (default H.264+AAC MP4), `720p HD`, `1080p`, plus `MP3 128k`, `M4A 128k`, and `MP3 320k`.
- **In-App `yt-dlp` Self-Update**: One tap in **Settings → Update yt-dlp extractors** refreshes extractors without rebuilding the APK.
- **Dual Light & Dark Themes**: Harmonized forest-emerald palette matching the VidSave icon across Light, Dark, and System modes.
- **Offline Players & Share Integration**: Built-in offline video modal (`expo-video`), persistent docked audio mini-player (`expo-audio`), Android Gallery export, and **Share → VidSave** intent support.
- **Native Rust JNI Core**: `rust/vidsave-core` compiles via `cargo-ndk` into `libvidsave_core.so` for URL normalization, tracker stripping, `yt-dlp` stdout progress parsing, and filename sanitization (with automatic Kotlin fallback).

## Local Development & APK Builds

### Preview UI in Expo Go
```bash
pnpm install
pnpm run start:clear
```
*(Note: Expo Go previews the full Light/Dark UI and navigation; actual on-device `yt-dlp` downloads run inside the compiled Android APK.)*

### Build APK Locally (EAS Local)
```bash
pnpm run build:apk
```
Outputs `./vidsave.apk`.

### Build APK Locally (Direct Gradle, no EAS login needed)
```bash
pnpm run build:apk:gradle
```

### Compile Rust JNI Core Locally (Optional)
```bash
pnpm run build:rust
pnpm run build:apk
```

## CI/CD & Vercel Deployment

- **APK Release CI (`.github/workflows/android-release.yml`)**: Runs automatically when PRs merge into `main` (never on `dev`, and skipped via `paths-ignore` when only `landing/**` or Markdown docs change). Uses pnpm, Cargo/Rust, prebuilt `cargo-ndk`, and Gradle caches to build `arm64-v8a` `vidsave.apk` and publish it as the latest GitHub Release.
- **Landing Page on Vercel (`landing/`)**:
  1. Import `TajwarSaiyeed/video-audio-downloader-apk` in Vercel.
  2. Set **Root Directory** to `landing` and **Framework Preset** to `Other` (no build command needed).
  3. `landing/vercel.json` runs `bash ./scripts/vercel-ignore.sh` on every push — if no files inside `landing/` changed, Vercel cancels the build immediately so zero build resources are spent.
  4. Download buttons automatically link to `releases/latest/download/vidsave.apk` and hydrate live release version & APK size from the GitHub Releases API.
