import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import { exportFileToGallery, shareOfflineFile } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { usePlayerStore } from '@/store/use-player-store';
import type { DownloadRecord } from '@/types/media';

export function useItemActions() {
  const [menuItem, setMenuItem] = useState<DownloadRecord | null>(null);
  const openVideo = usePlayerStore((s) => s.openVideo);
  const openAudio = usePlayerStore((s) => s.openAudio);
  const cancelTask = useDownloadsStore((s) => s.cancelTask);
  const retryTask = useDownloadsStore((s) => s.retryTask);
  const deleteRecord = useDownloadsStore((s) => s.deleteRecord);
  const showToast = useNavigationStore((s) => s.showToast);

  const handlePlay = useCallback(
    (item: DownloadRecord) => {
      if (!item.filePath) {
        showToast('Offline file is missing from device storage.', 'error');
        return;
      }
      void Haptics.selectionAsync().catch(() => undefined);
      if (item.mode === 'audio') {
        openAudio(item);
      } else {
        openVideo(item);
      }
    },
    [openAudio, openVideo, showToast]
  );

  const handleCancel = useCallback(
    (id: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      void cancelTask(id);
      showToast('Download cancelled');
    },
    [cancelTask, showToast]
  );

  const handleRetry = useCallback(
    (id: string) => {
      void Haptics.selectionAsync().catch(() => undefined);
      retryTask(id);
      showToast('Retrying download');
    },
    [retryTask, showToast]
  );

  const handleDelete = useCallback(
    (id: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      void deleteRecord(id);
      showToast('Deleted from offline storage');
    },
    [deleteRecord, showToast]
  );

  const handleSaveToGallery = useCallback(
    async (item: DownloadRecord) => {
      if (!item.filePath) return;
      try {
        await exportFileToGallery(item.filePath);
        showToast('Saved to phone gallery', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save to gallery', 'error');
      }
    },
    [showToast]
  );

  const handleShare = useCallback(
    async (item: DownloadRecord) => {
      if (!item.filePath) return;
      try {
        await shareOfflineFile(item.filePath, item.title);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not open share sheet', 'error');
      }
    },
    [showToast]
  );

  const handleCopyUrl = useCallback(
    async (item: DownloadRecord) => {
      await Clipboard.setStringAsync(item.url);
      showToast('Source link copied');
    },
    [showToast]
  );

  return {
    menuItem,
    openMenu: setMenuItem,
    closeMenu: () => setMenuItem(null),
    handlePlay,
    handleCancel,
    handleRetry,
    handleDelete,
    handleSaveToGallery,
    handleShare,
    handleCopyUrl,
  };
}
