<p align="center">
  <img src="docs/social-preview.png" alt="VidSave — Offline Video & Audio Downloader for Android" width="100%" />
</p>

<p align="center">
  <img src="docs/logo.png" alt="VidSave Logo" width="84" />
</p>

<h1 align="center">VidSave</h1>

<p align="center">
  <strong>Open-source offline video &amp; audio downloader APK for Android.</strong><br />
  Powered by on-device <code>yt-dlp</code>, bundled <code>FFmpeg</code>, and a native <strong>Rust JNI</strong> core — zero backend server, zero ads, dual Light &amp; Dark Liquid Glass UI.
</p>

<p align="center">
  <a href="https://github.com/TajwarSaiyeed/video-audio-downloader-apk/releases/latest/download/vidsave.apk">
    <img src="https://img.shields.io/badge/Download-Android%20APK-008E48?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" />
  </a>
  <a href="https://github.com/TajwarSaiyeed/video-audio-downloader-apk/actions/workflows/android-release.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/TajwarSaiyeed/video-audio-downloader-apk/android-release.yml?branch=main&style=for-the-badge&label=APK%20Build" alt="Android APK Build Status" />
  </a>
  <a href="https://github.com/TajwarSaiyeed/video-audio-downloader-apk/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/TajwarSaiyeed/video-audio-downloader-apk/ci.yml?branch=dev&style=for-the-badge&label=CI%20Checks" alt="CI Checks" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-Free%20Non--Commercial-16A34A?style=for-the-badge" alt="Free Non-Commercial License" />
  </a>
</p>

---

## Highlights

- **100% On-Device `yt-dlp` + `FFmpeg`** (`io.github.junkfood02.youtubedl-android:0.18.1`): Supports YouTube, Shorts, Instagram Reels, TikTok, Facebook, X, SoundCloud, Vimeo, and 1,000+ sites directly on your phone.
- **Built for Small Offline Files**: Curated hardware-friendly H.264+AAC presets — `360p Saver`, `480p Compact` (default offline pick), `720p HD`, `1080p`, plus `MP3 128k`, `M4A 128k`, and `MP3 320k`.
- **In-App `yt-dlp` Self-Update**: Refresh extractors anytime from **Settings → Update yt-dlp extractors** without rebuilding the APK.
- **Native Rust JNI Core (`rust/vidsave-core`)**: Cross-compiled to `libvidsave_core.so` via `cargo-ndk` for URL extraction, tracker stripping (`si`, `igsh`, `fbclid`, `utm_*`), `yt-dlp` progress parsing, and Android-safe filename sanitization (automatically falls back to Kotlin when building without Rust).
- **Dual Light & Dark Liquid Glass UI**: Strict 8-point grid, 4-step `Plus Jakarta Sans` type scale with `tabular-nums`, frosted Liquid Glass floating dock (`expo-blur`), horizontal swipe-to-change-page navigation, automatic clipboard link detection, and zero OS emojis or fake paywalls.
- **Multi-Language Ready (`English`, `বাংলা`, `हिन्दी`, `العربية`)**: Zero-dependency typed message maps in `src/messages/` with instant switching in Settings and Bengali numeral formatting (`০–৯`).
- **Offline Playback & Android Share Sheet**: Built-in offline video modal (`expo-video`), floating offline audio mini-player (`expo-audio`), Android Gallery export, and **Share → VidSave** intent capture.

---

## Local Development & APK Builds

### 1. Preview UI in Expo Go
```bash
pnpm install
pnpm run start:clear
```
> Expo Go previews the full Light/Dark UI and navigation. Real on-device `yt-dlp` downloading requires the compiled Android APK / Development Build.

### 2. Build APK Locally (EAS Local)
```bash
pnpm run build:apk
```
Outputs `./vidsave.apk`.

### 3. Build APK Locally (Direct Gradle, no EAS login needed)
```bash
pnpm run build:apk:gradle
```

### 4. Compile Native Rust JNI Core Locally (Optional)
```bash
pnpm run build:rust
pnpm run build:apk
```

---

## CI/CD & Public Landing Page (Vercel)

### Automated GitHub Actions APK Releases
- **Never push directly to `main`** — develop on `dev` (or feature branches) and merge into `main` via Pull Request.
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs TypeScript, Biome, Expo config/autolinking verification, and Rust `cargo test` on every push to `dev` and PR.
- [`.github/workflows/android-release.yml`](.github/workflows/android-release.yml) runs **only** on merges to `main` (ignoring `landing/**` and Markdown docs), caches pnpm, Cargo, `cargo-ndk`, and Gradle (`--build-cache -PreactNativeArchitectures=arm64-v8a`), bundles `libvidsave_core.so` + `yt-dlp` + `FFmpeg`, and publishes `vidsave.apk` to GitHub Releases.

### Deploy Public Landing Page (`landing/`) to Vercel
1. Open [Vercel](https://vercel.com/new) and import `TajwarSaiyeed/video-audio-downloader-apk`.
2. Under **Root Directory**, click **Edit** and select **`landing`**.
3. Leave **Framework Preset** as **`Other`**, **Build Command** empty, and **Output Directory** empty (default).
4. Click **Deploy**.

**Zero wasted Vercel builds:** [`landing/vercel.json`](landing/vercel.json) configures Vercel's Ignored Build Step (`bash ./scripts/vercel-ignore.sh`). Whenever you push app/Android/Rust changes that do **not** touch `landing/`, Vercel automatically skips the deployment in seconds.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile UI | Expo SDK 58, React Native 0.88, React 19, TypeScript, Zustand, `expo-blur`, `lucide-react-native` |
| Native Media Engine | Kotlin Expo Module (`modules/ytdlp-bridge`) + `youtubedl-android` (`yt-dlp` + `FFmpeg`) |
| Native Utility Core | Rust (`rust/vidsave-core`) compiled via `cargo-ndk` (JNI) with Kotlin fallback |
| Offline Storage | `expo-file-system` (media files) + `@react-native-async-storage/async-storage` (metadata) |
| Public Landing | Zero-dependency static HTML/CSS/JS (`landing/`) on Vercel |
| Tooling | `pnpm`, Biome, GitHub Actions |

---

## License & Privacy

VidSave is released under the **[VidSave Free Non-Commercial Public License v1.0](LICENSE)**:
- **100% Free**: Anyone can download, install, study, and share the APK free of charge.
- **No Paid / Commercial Use**: Cannot be sold, placed behind paywalls/subscriptions, or bundled with ads without written permission.
- **Zero Data Collection & No Harm**: Runs strictly on-device with zero telemetry, zero tracking, and zero user data collection.

