import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AppLanguage } from '@/messages/types';
import type { DownloadMode, DownloadPresetId, ThemePreference } from '@/types/media';

const STORAGE_KEY = '@vidsave_settings_v1';

interface PersistedSettings {
  themeMode: ThemePreference;
  language: AppLanguage;
  defaultMode: DownloadMode;
  defaultVideoPreset: DownloadPresetId;
  defaultAudioPreset: DownloadPresetId;
  embedThumbnail: boolean;
  stripTrackers: boolean;
  autoDetectClipboard: boolean;
  askFormatBeforeDownload: boolean;
  autoSaveToGallery: boolean;
}

interface SettingsState extends PersistedSettings {
  ready: boolean;
  load: () => Promise<void>;
  setThemeMode: (mode: ThemePreference) => void;
  setLanguage: (language: AppLanguage) => void;
  toggleLightDark: (currentlyDark: boolean) => void;
  setDefaultMode: (mode: DownloadMode) => void;
  setDefaultVideoPreset: (preset: DownloadPresetId) => void;
  setDefaultAudioPreset: (preset: DownloadPresetId) => void;
  setEmbedThumbnail: (enabled: boolean) => void;
  setStripTrackers: (enabled: boolean) => void;
  setAutoDetectClipboard: (enabled: boolean) => void;
  setAskFormatBeforeDownload: (enabled: boolean) => void;
  setAutoSaveToGallery: (enabled: boolean) => void;
}

const DEFAULTS: PersistedSettings = {
  themeMode: 'system',
  language: 'en',
  defaultMode: 'video',
  defaultVideoPreset: 'video_480',
  defaultAudioPreset: 'audio_mp3_128',
  embedThumbnail: true,
  stripTrackers: true,
  autoDetectClipboard: true,
  askFormatBeforeDownload: true,
  autoSaveToGallery: true,
};

function persist(next: PersistedSettings): void {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
}

function snapshot(state: SettingsState): PersistedSettings {
  return {
    themeMode: state.themeMode,
    language: state.language,
    defaultMode: state.defaultMode,
    defaultVideoPreset: state.defaultVideoPreset,
    defaultAudioPreset: state.defaultAudioPreset,
    embedThumbnail: state.embedThumbnail,
    stripTrackers: state.stripTrackers,
    autoDetectClipboard: state.autoDetectClipboard,
    askFormatBeforeDownload: state.askFormatBeforeDownload,
    autoSaveToGallery: state.autoSaveToGallery,
  };
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULTS,
  ready: false,

  load: async () => {
    if (get().ready) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
        const language: AppLanguage = parsed.language === 'bn' ? 'bn' : 'en';
        set({
          ...DEFAULTS,
          ...parsed,
          autoSaveToGallery:
            typeof parsed.autoSaveToGallery === 'boolean' ? parsed.autoSaveToGallery : true,
          language,
          ready: true,
        });
        return;
      }
    } catch {
      // Fallback to defaults
    }
    set({ ready: true });
  },

  setThemeMode: (themeMode) => {
    set({ themeMode });
    persist({ ...snapshot(get()), themeMode });
  },

  setLanguage: (language) => {
    set({ language });
    persist({ ...snapshot(get()), language });
  },

  toggleLightDark: (currentlyDark) => {
    const next: ThemePreference = currentlyDark ? 'light' : 'dark';
    set({ themeMode: next });
    persist({ ...snapshot(get()), themeMode: next });
  },

  setDefaultMode: (defaultMode) => {
    set({ defaultMode });
    persist({ ...snapshot(get()), defaultMode });
  },

  setDefaultVideoPreset: (defaultVideoPreset) => {
    set({ defaultVideoPreset });
    persist({ ...snapshot(get()), defaultVideoPreset });
  },

  setDefaultAudioPreset: (defaultAudioPreset) => {
    set({ defaultAudioPreset });
    persist({ ...snapshot(get()), defaultAudioPreset });
  },

  setEmbedThumbnail: (embedThumbnail) => {
    set({ embedThumbnail });
    persist({ ...snapshot(get()), embedThumbnail });
  },

  setStripTrackers: (stripTrackers) => {
    set({ stripTrackers });
    persist({ ...snapshot(get()), stripTrackers });
  },

  setAutoDetectClipboard: (autoDetectClipboard) => {
    set({ autoDetectClipboard });
    persist({ ...snapshot(get()), autoDetectClipboard });
  },

  setAskFormatBeforeDownload: (askFormatBeforeDownload) => {
    set({ askFormatBeforeDownload });
    persist({ ...snapshot(get()), askFormatBeforeDownload });
  },

  setAutoSaveToGallery: (autoSaveToGallery) => {
    set({ autoSaveToGallery });
    persist({ ...snapshot(get()), autoSaveToGallery });
  },
}));
