export type MediaPlatform =
  | 'youtube'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'x'
  | 'vimeo'
  | 'reddit'
  | 'soundcloud'
  | 'pinterest'
  | 'other'
  | 'unknown';

export interface UrlAnalysis {
  valid: boolean;
  cleanedUrl: string;
  platform: MediaPlatform;
  host: string;
  strippedParams: number;
}

export interface EngineStatus {
  ready: boolean;
  ytdlpVersion: string;
  ffmpegReady: boolean;
  rustCoreActive: boolean;
  coreLabel: string;
}

export interface RawFormatInfo {
  formatId: string;
  ext: string;
  height: number;
  width: number;
  vcodec: string;
  acodec: string;
  filesize: number;
  tbr: number;
  formatNote: string;
}

export interface MediaInfoResult {
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  webpageUrl: string;
  extractor: string;
  formats: RawFormatInfo[];
}

export interface DownloadProgressEvent {
  taskId: string;
  progress: number;
  etaSeconds: number;
  speed: string;
  totalSize: string;
  phase: 'preparing' | 'downloading' | 'merging' | 'converting' | 'finalizing';
}

export interface SharedUrlEvent {
  url: string;
}

export interface CompletedDownloadResult {
  filePath: string;
  fileName: string;
  fileSizeBytes: number;
  extension: string;
}

export interface EngineUpdateResult {
  status: string;
  version: string;
}

export interface GalleryExportResult {
  uri: string;
  location: string;
  fileName: string;
}

export interface QuickDownloadRecord {
  id: string;
  url: string;
  title: string;
  uploader: string;
  platform: string;
  thumbnail: string;
  duration: number;
  mode: string;
  presetId: string;
  qualityLabel: string;
  extension: string;
  filePath: string;
  fileName: string;
  fileSizeBytes: number;
  createdAt: number;
  completedAt: number;
}
