import { localizeDigits, MESSAGES, SUPPORTED_LANGS } from './i18n.js';

const REPO = 'TajwarSaiyeed/video-audio-downloader-apk';
const FALLBACK_RELEASES_URL = `https://github.com/${REPO}/releases`;
const LATEST_APK_URL = `https://github.com/${REPO}/releases/latest/download/vidsave.apk`;
const STORAGE_LANG_KEY = 'vidsave-landing-lang';

const VIDEO_PRESETS = ['360p', '480p', '720p', '1080p'];
const AUDIO_PRESETS = ['MP3 128k', 'M4A 128k', 'MP3 320k'];
const TICK_COUNT = 28;
const VIDEO_TICKS = 18;
const AUDIO_TICKS = 5;

const state = {
  lang: 'en',
  phoneTheme: 'light',
  phoneScreen: 'home',
  phoneMode: 'video',
  presetIndex: 1,
  activeLayer: 0,
  durationMin: 10,
  releaseVersion: 'v1.0.0',
  apkSizeMb: null,
};

function getByPath(obj, path) {
  return path.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), obj);
}

function formatTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

function readInitialLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // Ignore restricted storage environments
  }
  const browserLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return SUPPORTED_LANGS.includes(browserLang) ? browserLang : 'en';
}

function buildPhoneTickMeter() {
  const tickRow = document.getElementById('phoneTickRow');
  if (!tickRow) return;
  tickRow.innerHTML = '';
  for (let i = 0; i < TICK_COUNT; i += 1) {
    const bar = document.createElement('span');
    bar.className = 'app-tick-bar';
    if (i < VIDEO_TICKS) {
      bar.classList.add('is-video');
    } else if (i < VIDEO_TICKS + AUDIO_TICKS) {
      bar.classList.add('is-audio');
    }
    tickRow.appendChild(bar);
  }
}

function renderPhoneState() {
  const phone = document.getElementById('phonePreview');
  if (!phone) return;

  phone.setAttribute('data-theme', state.phoneTheme);
  phone.setAttribute('data-screen', state.phoneScreen);
  phone.setAttribute('data-mode', state.phoneMode);

  for (const panel of phone.querySelectorAll('[data-screen-panel]')) {
    const active = panel.getAttribute('data-screen-panel') === state.phoneScreen;
    panel.classList.toggle('is-active', active);
  }

  for (const btn of document.querySelectorAll('[data-phone-screen]')) {
    const active = btn.getAttribute('data-phone-screen') === state.phoneScreen;
    btn.classList.toggle('is-active', active);
    if (btn.getAttribute('role') === 'tab') {
      btn.setAttribute('aria-selected', String(active));
    }
  }

  for (const btn of document.querySelectorAll('[data-preview-theme]')) {
    const active = btn.getAttribute('data-preview-theme') === state.phoneTheme;
    btn.classList.toggle('is-active', active);
    if (btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  for (const btn of phone.querySelectorAll('[data-phone-mode]')) {
    const active = btn.getAttribute('data-phone-mode') === state.phoneMode;
    btn.classList.toggle('is-selected', active);
  }

  const presets = state.phoneMode === 'audio' ? AUDIO_PRESETS : VIDEO_PRESETS;
  const activePreset = presets[state.presetIndex % presets.length];
  const localizedPreset = localizeDigits(activePreset, state.lang);

  const pillEl = document.getElementById('phoneQualityPill');
  const quickEl = document.getElementById('phoneQuickPreset');
  if (pillEl) pillEl.textContent = localizedPreset;
  if (quickEl) quickEl.textContent = localizedPreset;
}

function renderArchitecture() {
  const dict = MESSAGES[state.lang] || MESSAGES.en;
  const layers = dict.arch.layers;
  const active = layers[state.activeLayer] || layers[0];

  const layerButtons = document.querySelectorAll('[data-layer]');
  for (const btn of layerButtons) {
    const idx = Number(btn.getAttribute('data-layer'));
    const layerData = layers[idx];
    const selected = idx === state.activeLayer;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', String(selected));

    if (layerData) {
      const idxEl = btn.querySelector('.layer-index');
      const nameEl = btn.querySelector('.layer-name');
      const tagEl = btn.querySelector('.layer-tag');
      if (idxEl) idxEl.textContent = layerData.index;
      if (nameEl) nameEl.textContent = layerData.name;
      if (tagEl) tagEl.textContent = layerData.tag;
    }
  }

  const stepEl = document.getElementById('inspectorStep');
  const titleEl = document.getElementById('inspectorTitle');
  const descEl = document.getElementById('inspectorDesc');
  const specsEl = document.getElementById('inspectorSpecs');

  if (stepEl) {
    stepEl.textContent = formatTemplate(dict.arch.stepPrefix, {
      current: active.index,
      total: localizeDigits('04', state.lang),
    });
  }
  if (titleEl) titleEl.textContent = active.name;
  if (descEl) descEl.textContent = active.desc;
  if (specsEl) {
    specsEl.innerHTML = '';
    for (const spec of active.specs) {
      const li = document.createElement('li');
      li.textContent = spec;
      specsEl.appendChild(li);
    }
  }
}

function renderFootprints() {
  const dict = MESSAGES[state.lang] || MESSAGES.en;
  const container = document.getElementById('footprintList');
  if (!container) return;

  for (const btn of document.querySelectorAll('[data-duration]')) {
    const mins = Number(btn.getAttribute('data-duration'));
    const active = mins === state.durationMin;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = formatTemplate(dict.presets.minUnit, {
      min: localizeDigits(mins, state.lang),
    });
  }

  const maxMb = Math.max(...dict.presets.items.map((item) => item.mbPerMin * state.durationMin));
  container.innerHTML = '';

  for (const item of dict.presets.items) {
    const totalMb = item.mbPerMin * state.durationMin;
    const formattedMb = totalMb >= 100 ? Math.round(totalMb) : totalMb.toFixed(1);
    const pct = Math.max(6, Math.round((totalMb / maxMb) * 100));

    const row = document.createElement('div');
    row.className = `footprint-row${item.recommended ? ' is-pick' : ''}`;

    const info = document.createElement('div');
    info.className = 'fp-info';

    const titleLine = document.createElement('div');
    titleLine.className = 'fp-title-line';

    const name = document.createElement('span');
    name.className = 'fp-name';
    name.textContent = item.name;
    titleLine.appendChild(name);

    if (item.recommended) {
      const badge = document.createElement('span');
      badge.className = 'fp-badge';
      badge.textContent = dict.presets.pickBadge;
      titleLine.appendChild(badge);
    }

    const meta = document.createElement('span');
    meta.className = 'fp-meta';
    meta.textContent = `${item.codec} · ${item.note}`;

    info.appendChild(titleLine);
    info.appendChild(meta);

    const meter = document.createElement('div');
    meter.className = 'fp-meter';
    const track = document.createElement('div');
    track.className = 'fp-track';
    const fill = document.createElement('div');
    fill.className = 'fp-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);
    meter.appendChild(track);

    const size = document.createElement('div');
    size.className = 'fp-size tabular';
    size.textContent = formatTemplate(dict.presets.mbUnit, {
      mb: localizeDigits(formattedMb, state.lang),
    });

    row.appendChild(info);
    row.appendChild(meter);
    row.appendChild(size);
    container.appendChild(row);
  }
}

function renderInstallSteps() {
  const dict = MESSAGES[state.lang] || MESSAGES.en;
  const list = document.getElementById('installSteps');
  if (!list) return;

  list.innerHTML = '';
  for (const step of dict.install.steps) {
    const li = document.createElement('li');
    const num = document.createElement('span');
    num.className = 'step-num tabular';
    num.textContent = step.num;

    const bodyWrap = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = step.title;
    const para = document.createElement('p');
    para.textContent = step.body;

    bodyWrap.appendChild(heading);
    bodyWrap.appendChild(para);
    li.appendChild(num);
    li.appendChild(bodyWrap);
    list.appendChild(li);
  }
}

function renderReleaseMeta() {
  const dict = MESSAGES[state.lang] || MESSAGES.en;
  const versionEls = document.querySelectorAll('.js-release-version');
  const sizeEls = document.querySelectorAll('.js-release-size');
  const ctaLabels = document.querySelectorAll('.js-apk-cta-label');

  for (const el of versionEls) {
    el.textContent = localizeDigits(state.releaseVersion, state.lang);
  }

  if (state.apkSizeMb) {
    const localizedMb = localizeDigits(state.apkSizeMb, state.lang);
    for (const el of sizeEls) {
      el.textContent = formatTemplate(dict.hero.metaPackageSized, { mb: localizedMb });
    }
    for (const el of ctaLabels) {
      el.textContent = formatTemplate(dict.hero.downloadSized, { mb: localizedMb });
    }
  } else {
    for (const el of sizeEls) {
      el.textContent = dict.hero.metaPackageVal;
    }
    for (const el of ctaLabels) {
      el.textContent = dict.hero.downloadPrimary;
    }
  }
}

function applyLanguage(lang) {
  const next = SUPPORTED_LANGS.includes(lang) ? lang : 'en';
  state.lang = next;

  try {
    window.localStorage.setItem(STORAGE_LANG_KEY, next);
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  const dict = MESSAGES[next] || MESSAGES.en;
  document.documentElement.lang = next;
  document.documentElement.dir = dict.dir;
  document.title = dict.pageTitle;

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', dict.pageDescription);

  const monument = document.getElementById('heroMonument');
  if (monument) monument.textContent = dict.monument;

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    const translated = getByPath(dict, key);
    if (typeof translated === 'string') {
      el.textContent = translated;
    }
  }

  for (const btn of document.querySelectorAll('[data-lang]')) {
    const active = btn.getAttribute('data-lang') === next;
    btn.classList.toggle('is-active', active);
    if (btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  // Localize numeric phone figures cleanly
  const numMap = [
    ['.js-phone-time', '9:41'],
    ['.js-dur-1', '08:23'],
    ['.js-dur-2', '14:10'],
    ['.js-dur-3', '12:04'],
    ['.js-dur-4', '21:30'],
    ['.js-dl-total', '186.4 MB'],
  ];
  for (const [selector, rawValue] of numMap) {
    const el = document.querySelector(selector);
    if (el) el.textContent = localizeDigits(rawValue, next);
  }

  renderPhoneState();
  renderArchitecture();
  renderFootprints();
  renderInstallSteps();
  renderReleaseMeta();
}

function bindEvents() {
  for (const btn of document.querySelectorAll('[data-lang]')) {
    btn.addEventListener('click', () => {
      applyLanguage(btn.getAttribute('data-lang') || 'en');
    });
  }

  for (const btn of document.querySelectorAll('[data-preview-theme]')) {
    btn.addEventListener('click', () => {
      state.phoneTheme = btn.getAttribute('data-preview-theme') || 'dark';
      renderPhoneState();
    });
  }

  const phoneThemeToggle = document.getElementById('phoneThemeToggle');
  if (phoneThemeToggle) {
    phoneThemeToggle.addEventListener('click', () => {
      state.phoneTheme = state.phoneTheme === 'dark' ? 'light' : 'dark';
      renderPhoneState();
    });
  }

  for (const btn of document.querySelectorAll('[data-phone-screen]')) {
    btn.addEventListener('click', () => {
      state.phoneScreen = btn.getAttribute('data-phone-screen') || 'home';
      renderPhoneState();
    });
  }

  for (const btn of document.querySelectorAll('[data-phone-mode]')) {
    btn.addEventListener('click', () => {
      state.phoneMode = btn.getAttribute('data-phone-mode') || 'video';
      state.presetIndex = state.phoneMode === 'audio' ? 0 : 1;
      renderPhoneState();
    });
  }

  const cyclePreset = () => {
    const list = state.phoneMode === 'audio' ? AUDIO_PRESETS : VIDEO_PRESETS;
    state.presetIndex = (state.presetIndex + 1) % list.length;
    renderPhoneState();
  };

  const pillEl = document.getElementById('phoneQualityPill');
  if (pillEl) pillEl.addEventListener('click', cyclePreset);

  for (const btn of document.querySelectorAll('[data-phone-action="preset"]')) {
    btn.addEventListener('click', cyclePreset);
  }

  for (const btn of document.querySelectorAll('[data-layer]')) {
    btn.addEventListener('click', () => {
      state.activeLayer = Number(btn.getAttribute('data-layer'));
      renderArchitecture();
    });
  }

  for (const btn of document.querySelectorAll('[data-duration]')) {
    btn.addEventListener('click', () => {
      state.durationMin = Number(btn.getAttribute('data-duration')) || 10;
      renderFootprints();
    });
  }
}

async function hydrateLatestRelease() {
  const apkLinks = document.querySelectorAll('.js-apk-link');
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
      state.releaseVersion = release.tag_name;
    }

    if (apkAsset) {
      state.apkSizeMb = (apkAsset.size / 1048576).toFixed(1);
      for (const link of apkLinks) {
        link.setAttribute('href', apkAsset.browser_download_url || LATEST_APK_URL);
      }
    }

    renderReleaseMeta();
  } catch {
    // Keep static direct release fallback links when offline or rate-limited
  }
}

buildPhoneTickMeter();
bindEvents();
applyLanguage(readInitialLanguage());
void hydrateLatestRelease();
