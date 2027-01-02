import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import { useI18n } from '@/messages';
import { exportFileToGallery, shareOfflineFile } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { usePlayerStore } from '@/store/use-player-store';
import type { DownloadRecord } from '@/types/media';

export function useItemActions() {
  const { t } = useI18n();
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
      showToast(t.toasts.cancelled);
    },
    [cancelTask, showToast, t]
  );

  const handleRetry = useCallback(
    (id: string) => {
      void Haptics.selectionAsync().catch(() => undefined);
      retryTask(id);
      showToast(t.toasts.retrying);
    },
    [retryTask, showToast, t]
  );

  const handleDelete = useCallback(
    (id: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      void deleteRecord(id);
      showToast(t.toasts.deleted);
    },
    [deleteRecord, showToast, t]
  );

  const handleSaveToGallery = useCallback(
    async (item: DownloadRecord) => {
      if (!item.filePath) return;
      try {
        await exportFileToGallery(item.filePath, item.mode);
        showToast(t.toasts.savedToGallery, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save to gallery', 'error');
      }
    },
    [showToast, t]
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
      showToast(t.toasts.copiedLink);
    },
    [showToast, t]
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
