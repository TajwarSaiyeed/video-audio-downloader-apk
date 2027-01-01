import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Music2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { usePlayerStore } from '@/store/use-player-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadRecord } from '@/types/media';
import { formatDuration } from '@/utils/formatters';
import { AppText } from './AppText';

const ActiveAudioSession: React.FC<{ track: DownloadRecord }> = ({ track }) => {
  const { colors } = useTheme();
  const openAudio = usePlayerStore((s) => s.openAudio);
  const closeAudio = usePlayerStore((s) => s.closeAudio);
  const records = useDownloadsStore((s) => s.records);

  const audioList = useMemo(
    () => records.filter((r) => r.status === 'completed' && r.mode === 'audio' && r.filePath),
    [records]
  );

  const player = useAudioPlayer(track.filePath ?? null, { updateInterval: 400 });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    }).catch(() => undefined);
    player.play();
  }, [player]);

  const currentIdx = audioList.findIndex((r) => r.id === track.id);
  const hasMultiple = audioList.length > 1 && currentIdx >= 0;

  const handlePrev = () => {
    if (!hasMultiple) return;
    const prevIdx = (currentIdx - 1 + audioList.length) % audioList.length;
    openAudio(audioList[prevIdx]);
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    const nextIdx = (currentIdx + 1) % audioList.length;
    openAudio(audioList[nextIdx]);
  };

  const togglePlay = () => {
    if (status.playing) {
      player.pause();
    } else {
      player.play();
    }
  };

  const duration = status.duration || track.duration || 0;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, status.currentTime / duration)) : 0;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={[styles.progressTrack, { backgroundColor: colors.progressTrack }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: colors.accent, width: `${ratio * 100}%` },
          ]}
        />
      </View>

      <View style={styles.row}>
        <View style={[styles.artWell, { backgroundColor: colors.accentSoft }]}>
          <Music2 size={18} color={colors.accent} strokeWidth={2} />
        </View>

        <View style={styles.meta}>
          <AppText variant="body" weight="semiBold" numberOfLines={1}>
            {track.title}
          </AppText>
          <AppText variant="meta" tone="secondary" tabular numberOfLines={1}>
            {formatDuration(status.currentTime)} / {formatDuration(duration)} · {track.qualityLabel}
          </AppText>
        </View>

        <View style={styles.controls}>
          {hasMultiple && (
            <Pressable onPress={handlePrev} hitSlop={8} style={styles.ctrlBtn}>
              <SkipBack size={16} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          )}
          <Pressable
            onPress={togglePlay}
            hitSlop={8}
            accessibilityLabel={status.playing ? 'Pause audio' : 'Play audio'}
            style={[styles.playBtn, { backgroundColor: colors.accent }]}
          >
            {status.playing ? (
              <Pause size={16} color="#FFFFFF" fill="#FFFFFF" />
            ) : (
              <Play size={16} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1.5 }} />
            )}
          </Pressable>
          {hasMultiple && (
            <Pressable onPress={handleNext} hitSlop={8} style={styles.ctrlBtn}>
              <SkipForward size={16} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          )}
          <Pressable
            onPress={closeAudio}
            hitSlop={8}
            accessibilityLabel="Close audio player"
            style={styles.ctrlBtn}
          >
            <X size={16} color={colors.inkMuted} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

export const OfflineAudioBar: React.FC = () => {
  const activeAudio = usePlayerStore((s) => s.activeAudio);
  if (!activeAudio) return null;
  return <ActiveAudioSession key={activeAudio.id} track={activeAudio} />;
};

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: SPACE.md,
    marginBottom: SPACE.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressTrack: {
    height: 3,
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.sm + 4,
    paddingVertical: SPACE.sm + 2,
    gap: SPACE.sm + 2,
  },
  artWell: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs + 2,
  },
  ctrlBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
