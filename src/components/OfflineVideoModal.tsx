import { useVideoPlayer, VideoView } from 'expo-video';
import { FolderDown, Share2, X } from 'lucide-react-native';
import type React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { exportFileToGallery, shareOfflineFile } from '@/services/ytdlp-service';
import { useNavigationStore } from '@/store/use-navigation-store';
import { usePlayerStore } from '@/store/use-player-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import type { DownloadRecord } from '@/types/media';
import { formatBytes } from '@/utils/formatters';
import { AppText } from './AppText';

const VideoStage: React.FC<{ record: DownloadRecord; onClose: () => void }> = ({
  record,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const showToast = useNavigationStore((s) => s.showToast);

  const player = useVideoPlayer(record.filePath ?? '', (instance) => {
    instance.loop = false;
    instance.play();
  });

  const handleExport = async () => {
    if (!record.filePath) return;
    try {
      await exportFileToGallery(record.filePath, record.mode);
      showToast('Saved video to phone gallery', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleShare = async () => {
    if (!record.filePath) return;
    try {
      await shareOfflineFile(record.filePath, record.title);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Share failed', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, SPACE.md) }]}>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityLabel="Close video player"
          style={styles.topButton}
        >
          <X size={20} color="#F3F6FC" strokeWidth={2} />
        </Pressable>

        <View style={styles.titleBlock}>
          <AppText variant="body" weight="semiBold" numberOfLines={1} style={styles.lightText}>
            {record.title}
          </AppText>
          <AppText variant="meta" tabular style={styles.mutedLightText}>
            {record.qualityLabel} · {formatBytes(record.fileSizeBytes)} · Offline
          </AppText>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={handleExport}
            hitSlop={8}
            accessibilityLabel="Save to gallery"
            style={styles.topButton}
          >
            <FolderDown size={18} color="#F3F6FC" strokeWidth={1.9} />
          </Pressable>
          <Pressable
            onPress={handleShare}
            hitSlop={8}
            accessibilityLabel="Share video"
            style={styles.topButton}
          >
            <Share2 size={18} color="#F3F6FC" strokeWidth={1.9} />
          </Pressable>
        </View>
      </View>

      <View style={styles.videoWrap}>
        <VideoView
          player={player}
          style={styles.video}
          contentFit="contain"
          nativeControls
          allowsPictureInPicture={false}
        />
      </View>
    </View>
  );
};

export const OfflineVideoModal: React.FC = () => {
  const activeVideo = usePlayerStore((s) => s.activeVideo);
  const closeVideo = usePlayerStore((s) => s.closeVideo);

  return (
    <Modal
      visible={activeVideo !== null}
      animationType="fade"
      onRequestClose={closeVideo}
      statusBarTranslucent
    >
      {activeVideo && <VideoStage record={activeVideo} onClose={closeVideo} />}
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07090D',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.md,
    paddingBottom: SPACE.sm + 4,
    gap: SPACE.sm + 2,
  },
  topButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  lightText: {
    color: '#F3F6FC',
  },
  mutedLightText: {
    color: '#98A4B8',
  },
  topActions: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  videoWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
  },
});
