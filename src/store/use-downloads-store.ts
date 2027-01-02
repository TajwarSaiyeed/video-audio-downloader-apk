import type { DownloadProgressEvent, EngineStatus, MediaPlatform } from '@modules/ytdlp-bridge';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { getMessages } from '@/messages';
import {
  calculateOfflineStorageBytes,
  cancelNativeDownload,
  cleanupPartialTempFiles,
  consumeNativeQuickDownloads,
  deleteLocalFile,
  executeMediaDownload,
  exportFileToGallery,
  extractFriendlyError,
  getNativeEngineStatus,
  initializeNativeEngine,
  updateNativeEngine,
  verifyLocalFileExists,
} from '@/services/ytdlp-service';
import type { DownloadPresetId, DownloadRecord } from '@/types/media';
import { getPresetById } from '@/utils/formatters';
import { useNavigationStore } from './use-navigation-store';
import { useSettingsStore } from './use-settings-store';

const STORAGE_KEY = '@vidsave_downloads_v1';

interface EnqueueInput {
  url: string;
  title: string;
  uploader: string;
  platform: MediaPlatform;
  thumbnail: string;
  duration: number;
  presetId: DownloadPresetId;
}

interface DownloadsState {
  records: DownloadRecord[];
  loaded: boolean;
  engineStatus: EngineStatus;
  engineInitializing: boolean;
  engineUpdating: boolean;
  storageBytes: number;
  storageFileCount: number;
  load: () => Promise<void>;
  initEngine: () => Promise<EngineStatus>;
  refreshEngineStatus: () => Promise<void>;
  updateEngine: (channel?: 'stable' | 'nightly') => Promise<string>;
  enqueueDownload: (input: EnqueueInput) => string;
  handleProgressEvent: (event: DownloadProgressEvent) => void;
  cancelTask: (id: string) => Promise<void>;
  retryTask: (id: string) => void;
  deleteRecord: (id: string) => Promise<void>;
  clearFailedAndCancelled: () => void;
  refreshStorageStats: () => void;
  syncQuickDownloads: () => Promise<void>;
}

const cancelledIds = new Set<string>();
let queueWorkerRunning = false;

function persistRecords(records: DownloadRecord[]): void {
  const sanitized = records.slice(0, 200);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized)).catch(() => undefined);
}

function makeTaskId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function runQueueWorker(): Promise<void> {
  if (queueWorkerRunning) return;
  queueWorkerRunning = true;

  try {
    while (true) {
      const next = useDownloadsStore.getState().records.find((r) => r.status === 'queued');
      if (!next) break;

      if (cancelledIds.has(next.id)) {
        cancelledIds.delete(next.id);
        continue;
      }

      const preset = getPresetById(next.presetId);
      const embedThumbnail = useSettingsStore.getState().embedThumbnail;

      useDownloadsStore.setState((state) => ({
        records: state.records.map((r) =>
          r.id === next.id ? { ...r, status: 'preparing', progress: 2, errorMessage: null } : r
        ),
      }));

      try {
        const result = await executeMediaDownload({
          taskId: next.id,
          url: next.url,
          titleBase: next.title,
          preset,
          embedThumbnail,
        });

        if (cancelledIds.has(next.id)) {
          deleteLocalFile(result.filePath);
          cancelledIds.delete(next.id);
          continue;
        }

        useDownloadsStore.setState((state) => {
          const updated = state.records.map((r) =>
            r.id === next.id
              ? {
                  ...r,
                  status: 'completed' as const,
                  progress: 100,
                  etaSeconds: 0,
                  speed: '',
                  filePath: result.filePath,
                  fileName: result.fileName,
                  fileSizeBytes: result.fileSizeBytes,
                  extension: result.extension || r.extension,
                  completedAt: Date.now(),
                  errorMessage: null,
                }
              : r
          );
          persistRecords(updated);
          return { records: updated };
        });
        useDownloadsStore.getState().refreshStorageStats();
        if (useSettingsStore.getState().autoSaveToGallery && result.filePath) {
          void exportFileToGallery(result.filePath, preset.mode)
            .then(() => {
              const lang = useSettingsStore.getState().language;
              useNavigationStore
                .getState()
                .showToast(getMessages(lang).toasts.savedToGallery, 'success');
            })
            .catch((err) => {
              console.warn('[VidSave] auto-save to gallery failed:', err);
            });
        }
      } catch (err) {
        if (cancelledIds.has(next.id)) {
          cancelledIds.delete(next.id);
          continue;
        }
        const message = extractFriendlyError(
          err,
          'Download failed. Check your connection and retry.'
        );
        useDownloadsStore.setState((state) => {
          const updated = state.records.map((r) =>
            r.id === next.id
              ? {
                  ...r,
                  status: 'failed' as const,
                  speed: '',
                  etaSeconds: 0,
                  errorMessage: message,
                }
              : r
          );
          persistRecords(updated);
          return { records: updated };
        });
      }
    }
  } finally {
    queueWorkerRunning = false;
  }
}

export const useDownloadsStore = create<DownloadsState>((set, get) => ({
  records: [],
  loaded: false,
  engineStatus: {
    ready: false,
    ytdlpVersion: 'initializing...',
    ffmpegReady: false,
    rustCoreActive: false,
    coreLabel: 'Initializing...',
  },
  engineInitializing: false,
  engineUpdating: false,
  storageBytes: 0,
  storageFileCount: 0,

  load: async () => {
    if (get().loaded) return;
    cleanupPartialTempFiles();
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: DownloadRecord[] = raw ? JSON.parse(raw) : [];
      const cleaned = Array.isArray(parsed)
        ? parsed
            .map((item) => {
              if (
                item.status === 'queued' ||
                item.status === 'preparing' ||
                item.status === 'downloading' ||
                item.status === 'merging' ||
                item.status === 'converting' ||
                item.status === 'finalizing'
              ) {
                return {
                  ...item,
                  status: 'failed' as const,
                  errorMessage: 'Interrupted when app closed. Tap retry to resume.',
                };
              }
              return item;
            })
            .filter((item) => {
              if (item.status === 'completed') {
                return verifyLocalFileExists(item.filePath);
              }
              return true;
            })
        : [];
      persistRecords(cleaned);
      const stats = calculateOfflineStorageBytes();
      set({
        records: cleaned,
        loaded: true,
        storageBytes: stats.totalBytes,
        storageFileCount: stats.fileCount,
      });
    } catch {
      set({ records: [], loaded: true });
    }
  },

  initEngine: async () => {
    if (get().engineInitializing) return get().engineStatus;
    set({ engineInitializing: true });
    try {
      const status = await initializeNativeEngine();
      set({ engineStatus: status, engineInitializing: false });
      return status;
    } catch (err) {
      const reason = extractFriendlyError(err, 'Init failed').slice(0, 64);
      const fallback: EngineStatus = {
        ready: false,
        ytdlpVersion: 'unavailable',
        ffmpegReady: false,
        rustCoreActive: false,
        coreLabel: reason,
      };
      set({ engineStatus: fallback, engineInitializing: false });
      return fallback;
    }
  },

  refreshEngineStatus: async () => {
    try {
      const status = await getNativeEngineStatus();
      set({ engineStatus: status });
    } catch {
      // Ignore transient status read errors
    }
  },

  updateEngine: async (channel = 'stable') => {
    set({ engineUpdating: true });
    try {
      const res = await updateNativeEngine(channel);
      set((state) => ({
        engineUpdating: false,
        engineStatus: {
          ...state.engineStatus,
          ready: true,
          ytdlpVersion: res.version || state.engineStatus.ytdlpVersion,
        },
      }));
      return res.status === 'DONE'
        ? `Updated yt-dlp to ${res.version}`
        : `yt-dlp is already up to date (${res.version})`;
    } finally {
      set({ engineUpdating: false });
    }
  },

  enqueueDownload: (input) => {
    const preset = getPresetById(input.presetId);
    const id = makeTaskId();
    const record: DownloadRecord = {
      id,
      url: input.url,
      title: input.title || 'Untitled Media',
      uploader: input.uploader || 'Unknown source',
      platform: input.platform,
      thumbnail: input.thumbnail,
      duration: input.duration,
      mode: preset.mode,
      presetId: preset.id,
      qualityLabel: preset.shortLabel,
      extension: preset.mode === 'audio' ? preset.audioFormat : 'mp4',
      status: 'queued',
      progress: 0,
      speed: '',
      etaSeconds: 0,
      totalSizeText: '',
      filePath: null,
      fileName: null,
      fileSizeBytes: 0,
      errorMessage: null,
      createdAt: Date.now(),
      completedAt: null,
    };

    set((state) => {
      const next = [record, ...state.records];
      persistRecords(next);
      return { records: next };
    });

    void runQueueWorker();
    return id;
  },

  handleProgressEvent: (event) => {
    set((state) => ({
      records: state.records.map((r) => {
        if (r.id !== event.taskId) return r;
        if (r.status === 'completed' || r.status === 'cancelled' || r.status === 'failed') {
          return r;
        }
        return {
          ...r,
          status: event.phase,
          progress: Math.max(r.progress, Math.min(99, Math.round(event.progress))),
          etaSeconds: event.etaSeconds > 0 ? event.etaSeconds : r.etaSeconds,
          speed: event.speed || r.speed,
          totalSizeText: event.totalSize || r.totalSizeText,
        };
      }),
    }));
  },

  cancelTask: async (id) => {
    cancelledIds.add(id);
    await cancelNativeDownload(id).catch(() => false);
    cleanupPartialTempFiles();
    set((state) => {
      const next = state.records.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'cancelled' as const,
              speed: '',
              etaSeconds: 0,
              errorMessage: 'Cancelled by user',
            }
          : r
      );
      persistRecords(next);
      return { records: next };
    });
  },

  retryTask: (id) => {
    cancelledIds.delete(id);
    set((state) => {
      const next = state.records.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'queued' as const,
              progress: 0,
              speed: '',
              etaSeconds: 0,
              errorMessage: null,
            }
          : r
      );
      persistRecords(next);
      return { records: next };
    });
    void runQueueWorker();
  },

  deleteRecord: async (id) => {
    const existing = get().records.find((r) => r.id === id);
    if (existing) {
      if (
        existing.status === 'queued' ||
        existing.status === 'preparing' ||
        existing.status === 'downloading' ||
        existing.status === 'merging' ||
        existing.status === 'converting'
      ) {
        cancelledIds.add(id);
        await cancelNativeDownload(id).catch(() => false);
      }
      deleteLocalFile(existing.filePath);
    }

    set((state) => {
      const next = state.records.filter((r) => r.id !== id);
      persistRecords(next);
      return { records: next };
    });
    get().refreshStorageStats();
  },

  clearFailedAndCancelled: () => {
    set((state) => {
      const next = state.records.filter((r) => r.status !== 'failed' && r.status !== 'cancelled');
      persistRecords(next);
      return { records: next };
    });
  },

  refreshStorageStats: () => {
    const stats = calculateOfflineStorageBytes();
    set({
      storageBytes: stats.totalBytes,
      storageFileCount: stats.fileCount,
    });
  },

  syncQuickDownloads: async () => {
    const pending = await consumeNativeQuickDownloads();
    if (pending.length === 0) return;

    let addedAny = false;
    set((state) => {
      const existingIds = new Set(state.records.map((r) => r.id));
      const newRecords: DownloadRecord[] = [];
      for (const item of pending) {
        if (!item.id || existingIds.has(item.id)) continue;
        if (!verifyLocalFileExists(item.filePath)) continue;
        existingIds.add(item.id);
        const mode: 'video' | 'audio' = item.mode === 'audio' ? 'audio' : 'video';
        const presetId = (
          item.presetId === 'video_360' ||
          item.presetId === 'video_480' ||
          item.presetId === 'video_720' ||
          item.presetId === 'video_1080' ||
          item.presetId === 'audio_mp3_128' ||
          item.presetId === 'audio_m4a_128' ||
          item.presetId === 'audio_mp3_320'
            ? item.presetId
            : mode === 'audio'
              ? 'audio_mp3_128'
              : 'video_480'
        ) as DownloadPresetId;
        newRecords.push({
          id: item.id,
          url: item.url,
          title: item.title || 'Untitled Media',
          uploader: item.uploader || 'Unknown source',
          platform: (item.platform || 'other') as MediaPlatform,
          thumbnail: item.thumbnail || '',
          duration: item.duration || 0,
          mode,
          presetId,
          qualityLabel: item.qualityLabel || (mode === 'audio' ? 'MP3 128k' : '480p'),
          extension: item.extension || (mode === 'audio' ? 'mp3' : 'mp4'),
          status: 'completed',
          progress: 100,
          speed: '',
          etaSeconds: 0,
          totalSizeText: '',
          filePath: item.filePath,
          fileName: item.fileName || null,
          fileSizeBytes: item.fileSizeBytes || 0,
          errorMessage: null,
          createdAt: item.createdAt || Date.now(),
          completedAt: item.completedAt || Date.now(),
        });
      }
      if (newRecords.length === 0) return state;
      addedAny = true;
      const merged = [...newRecords, ...state.records];
      persistRecords(merged);
      return { records: merged };
    });

    if (addedAny) {
      get().refreshStorageStats();
    }
  },
}));
