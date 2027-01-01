import type { MediaInfoResult, MediaPlatform } from '@modules/ytdlp-bridge';

export type AppTab = 'home' | 'downloads' | 'settings';
export type ThemePreference = 'light' | 'dark' | 'system';
export type DownloadMode = 'video' | 'audio';

export type DownloadPresetId =
  | 'video_360'
  | 'video_480'
  | 'video_720'
  | 'video_1080'
  | 'audio_mp3_128'
  | 'audio_m4a_128'
  | 'audio_mp3_320';

export interface DownloadPreset {
  id: DownloadPresetId;
  mode: DownloadMode;
  label: string;
  shortLabel: string;
  subtitle: string;
  maxHeight?: number;
  formatSelector: string;
  sortSpec: string;
  audioFormat: string;
  audioBitrate: string;
  recommendedOffline?: boolean;
  approxBytesPerMin: number;
}

export type DownloadStatus =
  | 'queued'
  | 'preparing'
  | 'downloading'
  | 'merging'
  | 'converting'
  | 'finalizing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DownloadRecord {
  id: string;
  url: string;
  title: string;
  uploader: string;
  platform: MediaPlatform;
  thumbnail: string;
  duration: number;
  mode: DownloadMode;
  presetId: DownloadPresetId;
  qualityLabel: string;
  extension: string;
  status: DownloadStatus;
  progress: number;
  speed: string;
  etaSeconds: number;
  totalSizeText: string;
  filePath: string | null;
  fileName: string | null;
  fileSizeBytes: number;
  errorMessage: string | null;
  createdAt: number;
  completedAt: number | null;
}

export interface OfflineFormatOption {
  preset: DownloadPreset;
  estimatedBytes: number;
  estimatedLabel: string;
  available: boolean;
}

export interface MediaPreviewSession {
  cleanedUrl: string;
  platform: MediaPlatform;
  info: MediaInfoResult;
  options: OfflineFormatOption[];
}
