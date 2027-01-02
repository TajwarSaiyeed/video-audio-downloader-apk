import { type EventSubscription, NativeModule, requireOptionalNativeModule } from 'expo';
import type {
  CompletedDownloadResult,
  DownloadProgressEvent,
  EngineStatus,
  EngineUpdateResult,
  GalleryExportResult,
  MediaInfoResult,
  QuickDownloadRecord,
  SharedUrlEvent,
  UrlAnalysis,
} from './YtDlpBridge.types';

export interface StartDownloadOptions {
  taskId: string;
  url: string;
  outputDirPath: string;
  titleBase: string;
  mode: 'video' | 'audio';
  formatSelector: string;
  sortSpec: string;
  audioFormat: string;
  audioBitrate: string;
  embedThumbnail: boolean;
}

type YtDlpBridgeEvents = {
  onDownloadProgress: (event: DownloadProgressEvent) => void;
  onSharedUrl: (event: SharedUrlEvent) => void;
};

declare class NativeYtDlpBridge extends NativeModule<YtDlpBridgeEvents> {
  initialize(): Promise<EngineStatus>;
  getEngineStatus(): Promise<EngineStatus>;
  getInitialSharedUrl(): Promise<string | null>;
  normalizeUrl(rawUrl: string): Promise<UrlAnalysis>;
  updateEngine(channel: 'stable' | 'nightly'): Promise<EngineUpdateResult>;
  fetchInfo(url: string): Promise<MediaInfoResult>;
  startDownload(options: StartDownloadOptions): Promise<CompletedDownloadResult>;
  cancelDownload(taskId: string): Promise<boolean>;
  saveToGallery(filePath: string, mode: 'video' | 'audio'): Promise<GalleryExportResult>;
  consumeQuickDownloads(): Promise<QuickDownloadRecord[]>;
  notifyAppUpdate(versionLabel: string, downloadUrl: string): Promise<void>;
}

const nativeModule = requireOptionalNativeModule<NativeYtDlpBridge>('YtDlpBridge');

export const isNativeYtDlpAvailable = nativeModule !== null;

export function addDownloadProgressListener(
  listener: (event: DownloadProgressEvent) => void
): EventSubscription | null {
  if (!nativeModule) return null;
  return nativeModule.addListener('onDownloadProgress', listener);
}

export function addSharedUrlListener(
  listener: (event: SharedUrlEvent) => void
): EventSubscription | null {
  if (!nativeModule) return null;
  return nativeModule.addListener('onSharedUrl', listener);
}

export default nativeModule;
