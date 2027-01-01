import { Copy, FolderDown, Play, Share2, Trash2, X } from 'lucide-react-native';
import type React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/messages';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadRecord } from '@/types/media';
import { formatBytes } from '@/utils/formatters';
import { AppText } from './AppText';

interface ItemActionsSheetProps {
  item: DownloadRecord | null;
  onClose: () => void;
  onPlay: (item: DownloadRecord) => void;
  onSaveToGallery: (item: DownloadRecord) => void;
  onShare: (item: DownloadRecord) => void;
  onCopyUrl: (item: DownloadRecord) => void;
  onDelete: (item: DownloadRecord) => void;
}

export const ItemActionsSheet: React.FC<ItemActionsSheetProps> = ({
  item,
  onClose,
  onPlay,
  onSaveToGallery,
  onShare,
  onCopyUrl,
  onDelete,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  if (!item) return null;

  const actions = [
    {
      id: 'play',
      label: t.sheets.playOffline,
      icon: Play,
      danger: false,
      run: () => onPlay(item),
    },
    {
      id: 'gallery',
      label: item.mode === 'audio' ? t.sheets.saveAudioToStorage : t.sheets.saveToGallery,
      icon: FolderDown,
      danger: false,
      run: () => onSaveToGallery(item),
    },
    {
      id: 'share',
      label: t.sheets.shareFile,
      icon: Share2,
      danger: false,
      run: () => onShare(item),
    },
    {
      id: 'copy',
      label: t.sheets.copyLink,
      icon: Copy,
      danger: false,
      run: () => onCopyUrl(item),
    },
    {
      id: 'delete',
      label: t.sheets.deleteFromDevice,
      icon: Trash2,
      danger: true,
      run: () => onDelete(item),
    },
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlayBackdrop }]}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, SPACE.md),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="body" weight="semiBold" numberOfLines={1}>
                {item.title}
              </AppText>
              <AppText variant="meta" tone="secondary" tabular>
                {item.extension.toUpperCase()} · {item.qualityLabel} ·{' '}
                {formatBytes(item.fileSizeBytes)}
              </AppText>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <X size={16} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <Pressable
                  key={action.id}
                  onPress={() => {
                    onClose();
                    action.run();
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: pressed
                        ? action.danger
                          ? colors.dangerSoft
                          : colors.surfaceMuted
                        : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconWell,
                      { backgroundColor: action.danger ? colors.dangerSoft : colors.surfaceMuted },
                    ]}
                  >
                    <Icon
                      size={18}
                      color={action.danger ? colors.danger : colors.ink}
                      strokeWidth={1.85}
                    />
                  </View>
                  <AppText
                    variant="body"
                    weight="medium"
                    tone={action.danger ? 'danger' : 'primary'}
                  >
                    {action.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: SPACE.sm + 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingBottom: SPACE.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: SPACE.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 4,
    paddingVertical: SPACE.sm + 2,
    paddingHorizontal: SPACE.sm,
    borderRadius: RADIUS.md,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
