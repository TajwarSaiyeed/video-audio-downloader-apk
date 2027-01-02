# VidSave — Operational Guidelines

## Overview
Open-source offline video & audio downloader Android app (**Expo SDK 58**, **React Native 0.88**, **React 19**, **TypeScript**, **pnpm**, **Biome**, **Zustand**) with an on-device `yt-dlp` + `FFmpeg` Kotlin Expo module (`modules/ytdlp-bridge`), an optional **Rust JNI** native core (`rust/vidsave-core`), and a static public landing page (`landing/`) deployed to Vercel.

## Architecture & Conventions
- **Package Manager & Linter**: Always use `pnpm` and **Biome** (`biome.json`). Never add ESLint or Prettier.
- **Brand Palette** (derived from `assets/icon.png` Green Media Downloader logo, 90/10 neutral-to-accent):
  - Light: Canvas `#FFFFFF`, Surface `#FFFFFF`, Muted `#F3F6F4`, Ink `#0D1512`, Accent `#008E48` (`#086C3B` pressed), Soft `#E9F6EF`, Hero tactile dark card `#101815 -> #152820`.
  - Dark: Canvas `#0B0E0D`, Surface `#121816`, Muted `#1A231F`, Ink `#F2F7F4`, Accent `#22C55E` (`#16A34A` CTA/pressed).
- **Typography, Radii & Grid**:
  - `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) imported via weight subpaths so unused font files are excluded from the APK.
  - Strict 8pt spatial grid (`4 / 8 / 16 / 24 / 32px`), crisp architectural radii (`8 / 10 / 14 / 16px` — never bulbous overly curved boxes), soft ambient shadows (`softShadow`), and strict 4-step type scale (`28 / 17 / 15 / 13px`) with `tabular-nums` on every file size, duration, bitrate, speed, ETA, and percentage.
- **Navigation & Interaction**:
  - `SplashOverlay` (`src/components/SplashOverlay.tsx`) renders a Light/Dark serene sage-mint cold-launch screen (floating circular logo pedestal, orbiting emerald arc, transparent emblem, `Plus Jakarta Sans` brand wordmark, 29-bar breathing emerald waveform spectrum, status pill, and slim progress bar) matched 1:1 with `app.json`'s `expo-splash-screen` (`#EEF6F0` / `#0B120F`) before revealing `AppShell`.
  - Native-driven horizontal swipe-to-change-page pager (`Animated.ScrollView horizontal pagingEnabled` wrapped in Expo 58 `BlurTargetView` in `App.tsx`) across Home, Downloads, and Settings, synchronized 1:1 with the two-piece frosted Liquid Glass `BottomNav` (tab pill dock + detached circular Quick-Paste action button).
  - Tapping any bottom nav tab smoothly scrolls that page back to the top; pressing Android hardware back scrolls Home to top first, then opens the swipe-dismissible `ExitConfirmDialog` drawer (pressing back a second time exits immediately).
  - `GlassPlatter` uses `BlurView` with `blurTarget` + `blurMethod="dimezisBlurViewSdk31Plus"` on Android (zero Expo 58 deprecation or fallback warnings).
  - Home uses a sleek tactile dark hero card (URL input + Download CTA) with automatic copied-link detection on launch/foreground/clipboard change, paired with 4 soft-shadow circular quick actions (`Paste`, `Video`, `Audio`, `Quality` opening `QuickPresetSheet`), a single-line context strip, and open hairline-separated download rows (RedotPay-inspired rhythm).
  - Downloads includes a diegetic 28-tick Video vs Audio offline storage meter and crisp rectangular filter controls.
- **Multi-Language & Brand Assets**:
  - Typed zero-dependency i18n lives in `src/messages/` (`en`, `bn`) with live switching in Settings (persisted in `useSettingsStore`) and Bengali numeral localization (`০–৯`) via `localizeDigits`.
  - Bengali typography uses authentic **Bornomala** (`Bornomala-Regular.ttf`, `Bornomala-Bold.ttf`) across both the Android app (`App.tsx`, `src/components/AppText.tsx`) and the 2-language Vercel landing page (`landing/assets/fonts/`, `landing/i18n.js`, `landing/styles.css`).
  - Transparent-background PNG brand marks (`docs/logo.png`, `assets/logo-transparent.png`, `landing/assets/logo.png`) are extracted with clean edges and no outer white square; `docs/social-preview.png` serves as both the GitHub social preview (< 1 MB, 1280×640) and `README.md` banner.
- **Zero AI Slop, Privacy & Licensing**:
  - No purple/indigo gradients, no OS emojis in UI chrome (`lucide-react-native` stroke icons only), no fake paywalls, crowns, or marketing filler inside the app.
  - Strictly free, non-commercial, zero data collection (`LICENSE`).
  - `metro.config.js` pins `react`, `react-native`, and `react-native-svg` to single hoisted paths so `pnpm` never registers duplicate native views (`RNSVGCircle`).
  - `index.ts` guards `NativeSplash.setOptions` with `!isRunningInExpoGo()` so Expo Go emits zero splash warnings.
  - Every UI surface must work cleanly in both Light and Dark themes.

## Local Storage & Caching (Important — Expo SDK 58)
- Persistent metadata storage uses `@react-native-async-storage/async-storage`, while actual downloaded media files live on disk inside `Paths.document/vidsave-offline/` via `expo-file-system`.
- **Do NOT add `expo-sqlite` on Expo SDK 58**: on Android release builds with Expo SDK 58 / RN 0.88, `expo-sqlite`'s `NativeDatabase` fails native module registration and aborts the app at launch (`Cannot find native module 'ExpoSQLite'`), which JS `try/catch` cannot catch. Only reconsider SQLite after verifying on a real release APK (or via embedded `rusqlite` inside `rust/vidsave-core`).
- Remote thumbnails use `expo-image` with disk/memory caching.

## Native Engine (`yt-dlp` + `FFmpeg` + Rust JNI)
- `modules/ytdlp-bridge/` is a local autolinked Android Expo Module wrapping `io.github.junkfood02.youtubedl-android:library:0.18.1` and `:ffmpeg:0.18.1`, paired with fast native Kotlin extractors (`YouTubeExtractor.kt` using `IOS_PRODUCER` primary + `ANDROID`/`IOS` fallback + `&range=` chunked streaming + native Android `MediaMuxer`, and `FacebookExtractor.kt` for `/share/v/` & reel resolution), `MediaEngineHelper.kt` (silent 24h background `yt-dlp` auto-update + 1-time self-heal retry + plain-English errors + native `MediaStore` `Movies/VidSave` & `Music/VidSave` gallery export), and a translucent Android floating Share drawer (`QuickShareActivity.kt` + `QuickDownloadService.kt` + `QuickDownloadStore.kt`) so tapping **Share → VidSave** from YouTube/social apps downloads in the background over the source app and auto-syncs into VidSave's library.
- `plugins/with-ytdlp-android.js` sets `expo.useLegacyPackaging=true` and `android.enableBundleCompression=true` in `gradle.properties` (and defaults `useLegacyPackaging` to `true` in `app/build.gradle`, never explicit `android:extractNativeLibs="true"` in `AndroidManifest.xml`, which AGP 9 rejects at `:app:packageRelease`), plus JitPack/Maven Central repositories, `ACTION_SEND` (`text/plain`) Share intent support, and Android 15 text bounds safety.
- `modules/ytdlp-bridge/android/consumer-rules.pro` preserves `expo.modules.ytdlpbridge.**` (including `RustMediaCore` native JNI methods) and `com.yausername.**` under Expo SDK 58 R8 release minification.
- `rust/vidsave-core/` compiles to `libvidsave_core.so` via `cargo-ndk`. `RustMediaCore.kt` loads it automatically via JNI when present and seamlessly falls back to matching Kotlin code when not compiled, so `pnpm run build:apk` never breaks.
- Expo Go can preview the full Light/Dark UI and navigation, while actual on-device `yt-dlp` downloading requires the compiled Android APK / Development Build.

## Git & PR Workflow
- **Branches**: `dev` is the integration branch; `main` is the release branch.
- **Never commit or push directly to `main`**. Do all work on `dev` or short-lived feature branches (`feat/...`, `fix/...`, `chore/...`), open a PR into `dev` or promote `dev` -> `main` via PR merge (`gh pr merge --merge`, never `--delete-branch` on `dev`).
- **Commits**: Conventional Commits (`feat(scope): subject`, `fix(scope): subject`, `chore(ci): subject`). Never include AI co-author trailers or attribution lines in commit messages or PR descriptions.
- **Never commit build artifacts**: `.apk`, `android/`, `ios/`, `rust/vidsave-core/target/`, and `modules/ytdlp-bridge/android/src/main/jniLibs/` stay gitignored.

## CI/CD & Resource Discipline
- `.github/workflows/ci.yml`: Runs TypeScript, Biome lint, Expo config check, and Rust `cargo test` on PRs and pushes to `dev`.
- `.github/workflows/android-release.yml`: Triggers only on `push` to `main` with `paths-ignore: ['landing/**', '**.md', 'LICENSE']`. Caches pnpm, Cargo/Rust, `cargo-ndk`, and Gradle (`--build-cache -PreactNativeArchitectures=arm64-v8a`), compiles the Rust JNI core, builds `vidsave.apk`, and publishes it as the latest GitHub Release.
- **Landing Page (`landing/`)**: Deployed to Vercel with Root Directory set to `landing`. Both `landing/vercel.json` (`ignoreCommand: bash ./scripts/vercel-ignore.sh`) and `.github/workflows/deploy-landing.yml` (`paths: ['landing/**']`) ensure Vercel **only** builds when files inside `landing/` actually change.

## Verification Checklist
Before pushing any change:
1. `pnpm run typecheck` — 0 TypeScript errors.
2. `pnpm run lint` — 0 Biome errors.
3. `EXPO_NO_TELEMETRY=1 npx expo config --type introspect --json >/dev/null` — Expo config & Android plugin pass cleanly.
4. `npx expo export --platform android` — Metro bundles `index.ts` cleanly with zero unresolved imports.
5. Keep `AGENTS.md` updated whenever architecture, tooling, or workflows change.
