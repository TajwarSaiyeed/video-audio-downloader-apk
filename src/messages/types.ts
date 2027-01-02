export type AppLanguage = 'en' | 'bn';

export interface LanguageOption {
  code: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
}

export const LANGUAGE_OPTIONS: ReadonlyArray<LanguageOption> = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English' },
  { code: 'bn', nativeLabel: 'বাংলা', englishLabel: 'Bengali' },
];

export interface Messages {
  splash: {
    tagline: string;
    engineLine: string;
  };
  nav: {
    home: string;
    downloads: string;
    settings: string;
  };
  home: {
    engineTag: string;
    inputPlaceholder: string;
    downloadOffline: string;
    inspectingFormats: string;
    savePresetOffline: string;
    paste: string;
    video: string;
    audio: string;
    autoBadge: string;
    linkBadge: string;
    autoDetected: string;
    linkCopied: string;
    recentDownloads: string;
    seeAll: string;
    emptyTitle: string;
    emptyBody: string;
  };
  downloads: {
    offlineStorage: string;
    fileSingular: string;
    filePlural: string;
    videoLabel: string;
    audioLabel: string;
    searchPlaceholder: string;
    filterAll: string;
    filterVideo: string;
    filterAudio: string;
    filterActive: string;
    clearFailed: string;
    sortedBy: string;
    sortNewest: string;
    sortSmallest: string;
    sortLargest: string;
    inProgress: string;
    today: string;
    yesterday: string;
    noMatchesTitle: string;
    noMatchesBody: string;
    emptyTitle: string;
    emptyBody: string;
  };
  card: {
    queued: string;
    connecting: string;
    merging: string;
    extracting: string;
    finishing: string;
    downloading: string;
    saved: string;
    interrupted: string;
  };
  sheets: {
    presetTitle: string;
    presetSubtitle: string;
    formatTitle: string;
    videoMp4: string;
    audioOnly: string;
    offlinePick: string;
    saveOffline: string;
    playOffline: string;
    saveToGallery: string;
    saveAudioToStorage: string;
    shareFile: string;
    copyLink: string;
    deleteFromDevice: string;
  };
  exit: {
    title: string;
    idleMessage: string;
    activeMessage: string;
    stay: string;
    exit: string;
  };
  settings: {
    title: string;
    subtitle: string;
    appearance: string;
    light: string;
    dark: string;
    system: string;
    language: string;
    offlineDefaults: string;
    defaultVideoSize: string;
    defaultAudioQuality: string;
    autoSaveGalleryTitle: string;
    autoSaveGallerySub: string;
    autoDetectTitle: string;
    autoDetectSub: string;
    showFormatTitle: string;
    showFormatSub: string;
    embedArtTitle: string;
    embedArtSub: string;
    stripTrackersTitle: string;
    stripTrackersSub: string;
    mediaEngine: string;
    ytdlpEngine: string;
    ffmpegMuxer: string;
    ready: string;
    bundledInApk: string;
    parserCore: string;
    updateExtractors: string;
    updatingExtractors: string;
    offlineStorage: string;
    savedOnDevice: string;
    cleanTemp: string;
    clearFailed: string;
    privacyTitle: string;
    privacyBody: string;
  };
  update: {
    bannerTitle: string;
    bannerSub: string;
    downloadCta: string;
    sectionTitle: string;
    currentVersion: string;
    checkUpdates: string;
    checking: string;
    upToDate: string;
    updateFound: string;
    checkFailed: string;
  };
  toasts: {
    pasteFirst: string;
    invalidUrl: string;
    clipboardEmpty: string;
    pastedLink: string;
    pastedText: string;
    queuedDownload: string;
    downloadingOffline: string;
    cancelled: string;
    retrying: string;
    deleted: string;
    savedToGallery: string;
    copiedLink: string;
    clearedFailed: string;
    noTempFiles: string;
    cleanedTemp: string;
  };
}
