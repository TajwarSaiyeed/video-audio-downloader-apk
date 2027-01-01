const REPO = 'TajwarSaiyeed/video-audio-downloader-apk';
const FALLBACK_RELEASES_URL = `https://github.com/${REPO}/releases`;
const LATEST_APK_URL = `https://github.com/${REPO}/releases/latest/download/vidsave.apk`;

const LAYERS = [
  {
    step: 'Layer 01 / 04',
    title: 'React Native · Expo SDK 58',
    desc: 'Built on a strict 8-point grid and 4-step typography scale with instant Light, Dark, and System themes. Includes a built-in offline video player, persistent docked audio mini-player, and native Android Share sheet integration.',
    specs: [
      'Zero ads, zero trackers, zero fake premium upsells',
      'Native Share → VidSave intent capture from any browser or app',
      'Dedicated offline library with search, filter pills, and size sorting',
    ],
  },
  {
    step: 'Layer 02 / 04',
    title: 'Rust JNI Native Core (libvidsave_core.so)',
    desc: 'Compiled with cargo-ndk for arm64-v8a with size optimization (opt-level = "z", LTO). Handles hot-path parsing and normalization at native speed with zero JavaScript garbage collection pressure.',
    specs: [
      'Extracts URLs from messy share text and strips si, igsh, fbclid, and utm_* trackers',
      'Parses yt-dlp stdout progress, transfer speed, and ETA streams deterministically',
      'Sanitizes Android FAT32/exFAT filenames and ranks H.264+AAC offline formats',
    ],
  },
  {
    step: 'Layer 03 / 04',
    title: 'On-Device yt-dlp + FFmpeg',
    desc: 'Wrapped in a local Android Expo Kotlin module via youtubedl-android. Runs extractors and media muxing right on your phone without touching any third-party download server.',
    specs: [
      'Supports YouTube, Shorts, Instagram Reels, TikTok, Facebook, X, SoundCloud & 1,000+ sites',
      'Bundled FFmpeg merges DASH streams into playable MP4 and extracts MP3/M4A audio',
      '1-tap in-app yt-dlp binary update inside Settings keeps extractors fresh',
    ],
  },
  {
    step: 'Layer 04 / 04',
    title: 'Local Offline Media Vault',
    desc: 'Downloaded files live cleanly inside device storage for instant playback even in airplane mode, with 1-tap export to Android Gallery or the system share sheet.',
    specs: [
      'Verified startup disk reconciliation & partial temp-file cleanup',
      'Offline video playback via expo-video and background audio via expo-audio',
      'Export any saved file to Phone Gallery or share directly to WhatsApp/Telegram',
    ],
  },
];

// 1. Interactive Light / Dark Phone Preview Toggle
const phonePreview = document.getElementById('phonePreview');
const themeButtons = document.querySelectorAll('[data-preview-theme]');

for (const btn of themeButtons) {
  btn.addEventListener('click', () => {
    const nextTheme = btn.getAttribute('data-preview-theme') || 'dark';
    if (phonePreview) {
      phonePreview.setAttribute('data-theme', nextTheme);
    }
    for (const other of themeButtons) {
      other.classList.toggle('is-active', other === btn);
    }
  });
}

// 2. Interactive Exploded Architecture Inspector
const layerButtons = document.querySelectorAll('[data-layer]');
const inspectorStep = document.getElementById('inspectorStep');
const inspectorTitle = document.getElementById('inspectorTitle');
const inspectorDesc = document.getElementById('inspectorDesc');
const inspectorSpecs = document.getElementById('inspectorSpecs');

function renderLayer(index) {
  const layer = LAYERS[index];
  if (!layer) return;

  if (inspectorStep) inspectorStep.textContent = layer.step;
  if (inspectorTitle) inspectorTitle.textContent = layer.title;
  if (inspectorDesc) inspectorDesc.textContent = layer.desc;
  if (inspectorSpecs) {
    inspectorSpecs.innerHTML = '';
    for (const item of layer.specs) {
      const li = document.createElement('li');
      li.textContent = item;
      inspectorSpecs.appendChild(li);
    }
  }

  for (const btn of layerButtons) {
    const selected = Number(btn.getAttribute('data-layer')) === index;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', String(selected));
  }
}

for (const btn of layerButtons) {
  btn.addEventListener('click', () => {
    renderLayer(Number(btn.getAttribute('data-layer')));
  });
}

// 3. Hydrate Live Latest Release Metadata from GitHub Releases API
async function hydrateLatestRelease() {
  const versionEls = document.querySelectorAll('.js-release-version');
  const sizeEls = document.querySelectorAll('.js-release-size');
  const apkLinks = document.querySelectorAll('.js-apk-link');
  const ctaLabels = document.querySelectorAll('.js-apk-cta-label');

  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (!response.ok) {
      for (const link of apkLinks) {
        link.setAttribute('href', FALLBACK_RELEASES_URL);
      }
      return;
    }

    const release = await response.json();
    const apkAsset = Array.isArray(release.assets)
      ? release.assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.apk'))
      : null;

    if (release.tag_name) {
      for (const el of versionEls) el.textContent = release.tag_name;
    }

    if (apkAsset) {
      const mb = (apkAsset.size / 1048576).toFixed(1);
      for (const el of sizeEls) el.textContent = `${mb} MB · arm64 APK`;
      for (const link of apkLinks) {
        link.setAttribute('href', apkAsset.browser_download_url || LATEST_APK_URL);
      }
      for (const el of ctaLabels) {
        el.textContent = `Download APK (${mb} MB)`;
      }
    }
  } catch {
    // Keep static direct release fallback links when offline or rate-limited
  }
}

void hydrateLatestRelease();
