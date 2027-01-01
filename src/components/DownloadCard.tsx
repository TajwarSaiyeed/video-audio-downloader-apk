import { Image } from 'expo-image';
import {
  CheckCircle2,
  Film,
  MoreVertical,
  Music2,
  Play,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react-native';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadRecord } from '@/types/media';
import { formatBytes, formatDuration, formatEta, platformLabel } from '@/utils/formatters';
import { AppText } from './AppText';

interface DownloadCardProps {
  item: DownloadRecord;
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

function phaseText(item: DownloadRecord): string {
  if (item.status === 'queued') return 'Queued';
  if (item.status === 'preparing') return 'Connecting';
  if (item.status === 'merging') return 'Merging MP4';
  if (item.status === 'converting') return 'Converting audio';
  if (item.status === 'finalizing') return 'Finishing';
  const parts = [`${Math.round(item.progress)}%`];
  if (item.speed) parts.push(item.speed);
  else if (item.totalSizeText) parts.push(item.totalSizeText);
  const eta = formatEta(item.etaSeconds);
  if (eta) parts.push(eta);
  return parts.join(' · ');
}

export const DownloadCard: React.FC<DownloadCardProps> = ({
  item,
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

  const handleCardPress = () => {
    if (completed) {
      onPlay(item);
    } else if (failed) {
      onRetry(item.id);
    }
  };

  return (
    <Pressable
      onPress={handleCardPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed && (completed || failed) ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.thumbBox, { backgroundColor: colors.surfaceMuted }]}>
        {item.thumbnail ? (
          <Image
            source={{ uri: item.thumbnail }}
            style={styles.thumbImage}
            contentFit="cover"
            transition={160}
          />
        ) : item.mode === 'audio' ? (
          <Music2 size={22} color={colors.accent} strokeWidth={1.75} />
        ) : (
          <Film size={22} color={colors.inkMuted} strokeWidth={1.75} />
        )}

        {item.duration > 0 && (
          <View style={[styles.durationPill, { backgroundColor: colors.badgeOverlay }]}>
            <AppText
              variant="meta"
              weight="semiBold"
              tabular
              style={[styles.durationText, { color: colors.badgeOverlayText }]}
            >
              {formatDuration(item.duration)}
            </AppText>
          </View>
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          <AppText variant="body" weight="semiBold" numberOfLines={1} style={styles.title}>
            {item.title}
          </AppText>
          {completed && (
            <Pressable
              onPress={() => onMore(item)}
              hitSlop={10}
              accessibilityLabel="File actions"
              style={styles.iconHit}
            >
              <MoreVertical size={17} color={colors.inkMuted} strokeWidth={1.75} />
            </Pressable>
          )}
        </View>

        {active ? (
          <View style={styles.progressBlock}>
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
            <View style={styles.progressFooter}>
              <AppText
                variant="meta"
                weight="medium"
                tone="secondary"
                tabular
                numberOfLines={1}
                style={styles.flexOne}
              >
                {phaseText(item)}
              </AppText>
              <Pressable
                onPress={() => onCancel(item.id)}
                hitSlop={8}
                accessibilityLabel="Cancel download"
                style={[styles.circleAction, { backgroundColor: colors.surfaceMuted }]}
              >
                <X size={14} color={colors.inkSecondary} strokeWidth={2} />
              </Pressable>
            </View>
          </View>
        ) : failed ? (
          <View style={styles.failedRow}>
            <AppText variant="meta" tone="danger" numberOfLines={1} style={styles.flexOne}>
              {item.errorMessage || 'Download interrupted'}
            </AppText>
            <View style={styles.inlineActions}>
              <Pressable
                onPress={() => onRetry(item.id)}
                hitSlop={8}
                accessibilityLabel="Retry download"
                style={[styles.circleAction, { backgroundColor: colors.accentSoft }]}
              >
                <RotateCw size={14} color={colors.accent} strokeWidth={2} />
              </Pressable>
              <Pressable
                onPress={() => onDelete(item.id)}
                hitSlop={8}
                accessibilityLabel="Remove record"
                style={[styles.circleAction, { backgroundColor: colors.dangerSoft }]}
              >
                <Trash2 size={14} color={colors.danger} strokeWidth={1.9} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.completedFooter}>
            <View style={styles.metaStack}>
              <View style={styles.metaLine}>
                <View style={[styles.formatBadge, { backgroundColor: colors.surfaceMuted }]}>
                  <AppText
                    variant="meta"
                    weight="semiBold"
                    tone="primary"
                    style={styles.formatText}
                  >
                    {item.extension.toUpperCase()} · {item.qualityLabel}
                  </AppText>
                </View>
                <AppText variant="meta" weight="medium" tone="secondary" tabular>
                  {formatBytes(item.fileSizeBytes)}
                </AppText>
              </View>
              <View style={styles.uploaderRow}>
                <CheckCircle2 size={12} color={colors.success} strokeWidth={2.2} />
                <AppText variant="meta" tone="muted" numberOfLines={1} style={styles.flexOne}>
                  {item.uploader || platformLabel(item.platform)}
                </AppText>
              </View>
            </View>

            <Pressable
              onPress={() => onPlay(item)}
              hitSlop={8}
              accessibilityLabel={`Play ${item.title}`}
              style={[styles.playButton, { backgroundColor: colors.accentSoft }]}
            >
              <Play
                size={15}
                color={colors.accent}
                fill={colors.accent}
                style={{ marginLeft: 1.5 }}
              />
            </Pressable>
          </View>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACE.sm + 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACE.sm + 4,
  },
  thumbBox: {
    width: 96,
    height: 64,
    borderRadius: RADIUS.md - 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  durationPill: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  durationText: {
    fontSize: 11,
    lineHeight: 14,
  },
  content: {
    flex: 1,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
  },
  title: {
    flex: 1,
  },
  iconHit: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBlock: {
    gap: 6,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  failedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs + 2,
  },
  circleAction: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
  },
  metaStack: {
    flex: 1,
    gap: 4,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  formatBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  formatText: {
    fontSize: 11,
    lineHeight: 14,
  },
  uploaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  playButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
});
