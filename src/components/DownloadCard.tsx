import { Image } from 'expo-image';
import { Film, MoreHorizontal, Music2, RotateCw, Trash2, X } from 'lucide-react-native';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadRecord } from '@/types/media';
import { formatBytes, formatDuration, formatEta, platformLabel } from '@/utils/formatters';
import { AppText } from './AppText';

interface DownloadCardProps {
  item: DownloadRecord;
  showDivider?: boolean;
  onPlay: (item: DownloadRecord) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onMore: (item: DownloadRecord) => void;
  onDelete: (id: string) => void;
}

function isInFlight(status: DownloadRecord['status']): boolean {
  return (
    status === 'queued' ||
    status === 'preparing' ||
    status === 'downloading' ||
    status === 'merging' ||
    status === 'converting' ||
    status === 'finalizing'
  );
}

function phaseLabel(item: DownloadRecord): string {
  if (item.status === 'queued') return 'Queued';
  if (item.status === 'preparing') return 'Connecting';
  if (item.status === 'merging') return 'Merging MP4';
  if (item.status === 'converting') return 'Extracting';
  if (item.status === 'finalizing') return 'Finishing';
  return item.speed || formatEta(item.etaSeconds) || 'Downloading';
}

/**
 * Clean RedotPay-inspired transaction row for media items:
 * Open breathable layout with crisp left media thumbnail, title + format/source subtitle,
 * right-aligned tabular file size + green Saved / live progress status, and whisper hairline divider.
 */
export const DownloadCard: React.FC<DownloadCardProps> = ({
  item,
  showDivider = true,
  onPlay,
  onCancel,
  onRetry,
  onMore,
  onDelete,
}) => {
  const { colors } = useTheme();
  const active = isInFlight(item.status);
  const failed = item.status === 'failed' || item.status === 'cancelled';
  const completed = item.status === 'completed';

  const handlePress = () => {
    if (completed) {
      onPlay(item);
    } else if (failed) {
      onRetry(item.id);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={() => completed && onMore(item)}
      style={({ pressed }) => [
        styles.row,
        showDivider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
        },
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={[styles.thumbBox, { backgroundColor: colors.surfaceMuted }]}>
        {item.thumbnail ? (
          <Image
            source={{ uri: item.thumbnail }}
            style={styles.thumbImage}
            contentFit="cover"
            transition={140}
          />
        ) : item.mode === 'audio' ? (
          <Music2 size={20} color={colors.accent} strokeWidth={1.85} />
        ) : (
          <Film size={20} color={colors.inkSecondary} strokeWidth={1.85} />
        )}
      </View>

      <View style={styles.middle}>
        <AppText variant="body" weight="semiBold" numberOfLines={1}>
          {item.title}
        </AppText>

        {active ? (
          <View style={styles.progressWrap}>
            <View style={[styles.progressTrack, { backgroundColor: colors.progressTrack }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: colors.progressFill,
                    width: `${Math.max(4, Math.min(100, item.progress))}%`,
                  },
                ]}
              />
            </View>
            <AppText variant="meta" tone="secondary" tabular numberOfLines={1}>
              {phaseLabel(item)}
            </AppText>
          </View>
        ) : failed ? (
          <AppText variant="meta" tone="danger" numberOfLines={1}>
            {item.errorMessage || 'Download interrupted'}
          </AppText>
        ) : (
          <AppText variant="meta" tone="muted" tabular numberOfLines={1}>
            {[
              `${item.extension.toUpperCase()} ${item.qualityLabel}`,
              item.duration > 0 ? formatDuration(item.duration) : null,
              item.uploader || platformLabel(item.platform),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        )}
      </View>

      <View style={styles.right}>
        {active ? (
          <View style={styles.rightInline}>
            <AppText variant="body" weight="semiBold" tone="accent" tabular>
              {Math.round(item.progress)}%
            </AppText>
            <Pressable
              onPress={() => onCancel(item.id)}
              hitSlop={8}
              accessibilityLabel="Cancel download"
              style={[styles.iconAction, { backgroundColor: colors.surfaceMuted }]}
            >
              <X size={14} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        ) : failed ? (
          <View style={styles.rightInline}>
            <Pressable
              onPress={() => onRetry(item.id)}
              hitSlop={8}
              accessibilityLabel="Retry download"
              style={[styles.iconAction, { backgroundColor: colors.accentSoft }]}
            >
              <RotateCw size={14} color={colors.accent} strokeWidth={2} />
            </Pressable>
            <Pressable
              onPress={() => onDelete(item.id)}
              hitSlop={8}
              accessibilityLabel="Remove record"
              style={[styles.iconAction, { backgroundColor: colors.dangerSoft }]}
            >
              <Trash2 size={14} color={colors.danger} strokeWidth={1.9} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => onMore(item)}
            hitSlop={8}
            accessibilityLabel={`Options for ${item.title}`}
            style={styles.rightColumn}
          >
            <View style={styles.sizeRow}>
              <AppText variant="body" weight="semiBold" tabular>
                {formatBytes(item.fileSizeBytes)}
              </AppText>
              <MoreHorizontal size={15} color={colors.inkMuted} strokeWidth={1.8} />
            </View>
            <AppText variant="meta" weight="medium" tone="success">
              Saved
            </AppText>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACE.sm + 6,
    paddingHorizontal: SPACE.xs,
    gap: SPACE.sm + 4,
    borderRadius: RADIUS.sm,
  },
  thumbBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  middle: {
    flex: 1,
    gap: 4,
  },
  progressWrap: {
    gap: 4,
    marginTop: 2,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightColumn: {
    alignItems: 'flex-end',
    gap: 2,
  },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rightInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  iconAction: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
