import YtDlpBridge, {
  type CompletedDownloadResult,
  type EngineStatus,
  type EngineUpdateResult,
  isNativeYtDlpAvailable,
  type MediaInfoResult,
  type UrlAnalysis,
} from '@modules/ytdlp-bridge';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { DownloadPreset } from '@/types/media';
import { analyzeUrlClient } from '@/utils/formatters';
import {
  ensureLegacyWritePermission,
  hasStoragePermission,
  requestStoragePermission,
} from './storage-permission';

export { requestStoragePermission };

const OFFLINE_DIR_NAME = 'vidsave-offline';
const STORAGE_PERM_ASKED_KEY = '@vidsave_storage_perm_asked';

export function getOfflineDirectory(): Directory {
  const dir = new Directory(Paths.document, OFFLINE_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getOfflineDirectoryPath(): string {
  return getOfflineDirectory().uri;
}

export function verifyLocalFileExists(filePath: string | null): boolean {
  if (!filePath) return false;
  try {
    const file = new File(filePath);
    return file.exists && (file.size ?? 0) > 0;
  } catch {
    return false;
  }
}

export function deleteLocalFile(filePath: string | null): void {
  if (!filePath) return;
  try {
    const file = new File(filePath);
    if (file.exists) file.delete();
  } catch {
    // Ignore already-deleted files
  }
}

export function cleanupPartialTempFiles(): number {
  let removed = 0;
  try {
    const dir = getOfflineDirectory();
    for (const entry of dir.list()) {
      if (
        entry instanceof File &&
        (entry.name.endsWith('.part') ||
          entry.name.endsWith('.ytdl') ||
          entry.name.endsWith('.temp'))
      ) {
        try {
          entry.delete();
          removed += 1;
        } catch {
          // Ignore locked temp file
        }
      }
    }
  } catch {
    // Ignore missing directory
  }
  return removed;
}

export function calculateOfflineStorageBytes(): { totalBytes: number; fileCount: number } {
  let totalBytes = 0;
  let fileCount = 0;
  try {
    const dir = getOfflineDirectory();
    for (const entry of dir.list()) {
      if (entry instanceof File && !entry.name.endsWith('.part') && !entry.name.endsWith('.ytdl')) {
        totalBytes += entry.size ?? 0;
        fileCount += 1;
      }
    }
  } catch {
    // Ignore
  }
  return { totalBytes, fileCount };
}

export function extractFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const raw = err.message.trim();
  const caused =
    raw
      .split(/Caused by:\s*/i)
      .pop()
      ?.trim() || raw;
  const cleaned = caused
    .replace(/^[a-z0-9_.$]+Exception:\s*/i, '')
    .replace(/^ERROR:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 110) : fallback;
}

export async function initializeNativeEngine(): Promise<EngineStatus> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) {
    return {
      ready: false,
      ytdlpVersion: 'APK build required',
      ffmpegReady: false,
      rustCoreActive: false,
      coreLabel: 'Preview Fallback (Build Android APK)',
    };
  }
  return YtDlpBridge.initialize();
}

export async function getNativeEngineStatus(): Promise<EngineStatus> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) {
    return {
      ready: false,
      ytdlpVersion: 'APK build required',
      ffmpegReady: false,
      rustCoreActive: false,
      coreLabel: 'Preview Fallback (Build Android APK)',
    };
  }
  return YtDlpBridge.getEngineStatus();
}

export async function updateNativeEngine(
  channel: 'stable' | 'nightly' = 'stable'
): Promise<EngineUpdateResult> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) {
    throw new Error('yt-dlp self-update is available in the compiled Android APK.');
  }
  return YtDlpBridge.updateEngine(channel);
}

export async function normalizeMediaUrl(
  rawUrl: string,
  stripTrackers: boolean
): Promise<UrlAnalysis> {
  if (stripTrackers && isNativeYtDlpAvailable && YtDlpBridge) {
    try {
      return await YtDlpBridge.normalizeUrl(rawUrl);
    } catch {
      return analyzeUrlClient(rawUrl, stripTrackers);
    }
  }
  return analyzeUrlClient(rawUrl, stripTrackers);
}

export async function fetchMediaInfo(url: string): Promise<MediaInfoResult> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) {
    throw new Error(
      'On-device yt-dlp engine requires the local Android APK build. Run "pnpm run build:apk" to install on your phone.'
    );
  }
  return YtDlpBridge.fetchInfo(url);
}

export async function executeMediaDownload(params: {
  taskId: string;
  url: string;
  titleBase: string;
  preset: DownloadPreset;
  embedThumbnail: boolean;
}): Promise<CompletedDownloadResult> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) {
    throw new Error(
      'On-device yt-dlp engine requires the local Android APK build. Run "pnpm run build:apk" to install on your phone.'
    );
  }

  return YtDlpBridge.startDownload({
    taskId: params.taskId,
    url: params.url,
    outputDirPath: getOfflineDirectoryPath(),
    titleBase: params.titleBase,
    mode: params.preset.mode,
    formatSelector: params.preset.formatSelector,
    sortSpec: params.preset.sortSpec,
    audioFormat: params.preset.audioFormat,
    audioBitrate: params.preset.audioBitrate,
    embedThumbnail: params.embedThumbnail,
  });
}

export async function cancelNativeDownload(taskId: string): Promise<boolean> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) return false;
  return YtDlpBridge.cancelDownload(taskId);
}

export async function requestStoragePermissionOnce(): Promise<boolean> {
  const granted = await hasStoragePermission();
  if (granted) return true;

  const asked = await AsyncStorage.getItem(STORAGE_PERM_ASKED_KEY);
  if (asked === '1') return false;

  await AsyncStorage.setItem(STORAGE_PERM_ASKED_KEY, '1');
  return requestStoragePermission();
}

export async function exportFileToGallery(
  filePath: string,
  mode: 'video' | 'audio' = 'video'
): Promise<void> {
  if (Platform.OS === 'android' && isNativeYtDlpAvailable && YtDlpBridge) {
    const canWrite = await ensureLegacyWritePermission();
    if (!canWrite) {
      throw new Error('Storage permission is required to save media to your gallery.');
    }
    await YtDlpBridge.saveToGallery(filePath, mode);
    return;
  }

  let permission = await MediaLibrary.getPermissionsAsync(true);
  if (!permission.granted) {
    permission = await MediaLibrary.requestPermissionsAsync(true);
  }
  if (!permission.granted) {
    throw new Error('Storage permission is required to save media to your gallery.');
  }
  try {
    const asset = await MediaLibrary.createAssetAsync(filePath);
    const album = await MediaLibrary.getAlbumAsync('VidSave');
    if (album) {
      await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
    } else {
      await MediaLibrary.createAlbumAsync('VidSave', asset, false);
    }
  } catch {
    await MediaLibrary.saveToLibraryAsync(filePath);
  }
}

export async function shareOfflineFile(filePath: string, title: string): Promise<void> {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('System sharing is unavailable on this device.');
  }
  await Sharing.shareAsync(filePath, {
    dialogTitle: title,
  });
}
