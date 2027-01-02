import YtDlpBridge, {
  type CompletedDownloadResult,
  type EngineStatus,
  type EngineUpdateResult,
  isNativeYtDlpAvailable,
  type MediaInfoResult,
  type QuickDownloadRecord,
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
  requestNotificationPermissionOnce,
  requestStoragePermission,
} from './storage-permission';

export { requestNotificationPermissionOnce, requestStoragePermission };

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
  const lower = raw.toLowerCase();

  if (
    lower.includes('sign in') ||
    lower.includes('not a bot') ||
    lower.includes('cookies') ||
    lower.includes('login') ||
    lower.includes('private') ||
    lower.includes('authentication') ||
    lower.includes('account')
  ) {
    return 'This video is private or requires signing in on its app.';
  }

  if (
    lower.includes('geo') ||
    lower.includes('not available in your country') ||
    lower.includes('unavailable') ||
    lower.includes('removed') ||
    lower.includes('deleted') ||
    lower.includes('does not exist') ||
    lower.includes('404')
  ) {
    return 'This video is unavailable or restricted in your region.';
  }

  if (
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('unable to resolve host') ||
    lower.includes('network') ||
    lower.includes('connection') ||
    lower.includes('eof') ||
    lower.includes('reset by peer') ||
    lower.includes('ssl')
  ) {
    return 'Connection timed out. Check your internet and try again.';
  }

  if (
    lower.includes('unsupported url') ||
    lower.includes('no video formats') ||
    lower.includes('did not return media metadata') ||
    lower.includes('no suitable')
  ) {
    return 'Could not find a downloadable video on this link.';
  }

  if (
    lower.includes('403') ||
    lower.includes('forbidden') ||
    lower.includes('429') ||
    lower.includes('too many requests')
  ) {
    return 'This site temporarily blocked the request. Wait a moment and retry.';
  }

  if (lower.includes('no space') || lower.includes('enospc')) {
    return 'Not enough storage space on your device.';
  }

  const isCleanAppMessage =
    raw.length <= 140 &&
    !lower.includes('--') &&
    !lower.includes('warning:') &&
    !lower.includes('error:') &&
    !lower.includes('exception:') &&
    !lower.includes('httperror') &&
    !lower.includes('traceback') &&
    !lower.includes('caused by:') &&
    !lower.includes('[youtube]') &&
    !lower.includes('[facebook]') &&
    !lower.includes('stderr');

  if (isCleanAppMessage && raw.length > 0) {
    return raw;
  }

  return fallback;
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

export async function consumeNativeQuickDownloads(): Promise<QuickDownloadRecord[]> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) return [];
  try {
    return await YtDlpBridge.consumeQuickDownloads();
  } catch {
    return [];
  }
}

export async function notifyNativeAppUpdate(
  versionLabel: string,
  downloadUrl: string
): Promise<void> {
  if (!isNativeYtDlpAvailable || !YtDlpBridge) return;
  try {
    await YtDlpBridge.notifyAppUpdate(versionLabel, downloadUrl);
  } catch {
    // Ignore notification errors on unsupported builds
  }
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
