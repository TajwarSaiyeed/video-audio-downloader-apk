import { Image } from 'expo-image';
import { Check, Download, Film, Music2, X } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/messages';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadMode, DownloadPresetId, MediaPreviewSession } from '@/types/media';
import { formatDuration, platformLabel } from '@/utils/formatters';
import { AppText } from './AppText';

interface FormatPickerSheetProps {
  session: MediaPreviewSession | null;
  initialMode: DownloadMode;
  initialVideoPreset: DownloadPresetId;
  initialAudioPreset: DownloadPresetId;
  onClose: () => void;
  onConfirm: (presetId: DownloadPresetId) => void;
}

export const FormatPickerSheet: React.FC<FormatPickerSheetProps> = ({
  session,
  initialMode,
  initialVideoPreset,
  initialAudioPreset,
  onClose,
  onConfirm,
}) => {
  const { colors } = useTheme();
  const { t, num } = useI18n();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<DownloadMode>(initialMode);
  const [selectedPreset, setSelectedPreset] = useState<DownloadPresetId>(
    initialMode === 'audio' ? initialAudioPreset : initialVideoPreset
  );

  useEffect(() => {
    if (!session) return;
    setMode(initialMode);
    setSelectedPreset(initialMode === 'audio' ? initialAudioPreset : initialVideoPreset);
  }, [session, initialMode, initialVideoPreset, initialAudioPreset]);

  const filteredOptions = useMemo(() => {
    if (!session) return [];
    return session.options.filter((opt) => opt.preset.mode === mode);
  }, [session, mode]);

  const activeOption = useMemo(
    () => filteredOptions.find((o) => o.preset.id === selectedPreset) ?? filteredOptions[0],
    [filteredOptions, selectedPreset]
  );

  const handleModeChange = (nextMode: DownloadMode) => {
    setMode(nextMode);
    setSelectedPreset(nextMode === 'audio' ? initialAudioPreset : initialVideoPreset);
  };

  if (!session) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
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
            <AppText variant="title" weight="bold">
              {t.sheets.formatTitle}
            </AppText>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Close quality sheet"
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <X size={18} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={[styles.previewRow, { backgroundColor: colors.surfaceMuted }]}>
            <View style={[styles.previewThumb, { backgroundColor: colors.border }]}>
              {session.info.thumbnail ? (
                <Image
                  source={{ uri: session.info.thumbnail }}
                  style={styles.fill}
                  contentFit="cover"
                />
              ) : (
                <Film size={20} color={colors.inkMuted} />
              )}
            </View>
            <View style={styles.previewMeta}>
              <AppText variant="body" weight="semiBold" numberOfLines={2}>
                {session.info.title}
              </AppText>
              <AppText variant="meta" tone="secondary" tabular numberOfLines={1}>
                {[
                  session.info.uploader,
                  session.info.duration > 0 ? formatDuration(session.info.duration) : null,
                  platformLabel(session.platform),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          </View>

          <View style={[styles.modeTrack, { backgroundColor: colors.surfaceMuted }]}>
            {(['video', 'audio'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => handleModeChange(tab)}
                  style={[
                    styles.modeTab,
                    active && {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  {tab === 'video' ? (
                    <Film
                      size={16}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  ) : (
                    <Music2
                      size={16}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  )}
                  <AppText
                    variant="body"
                    weight={active ? 'semiBold' : 'medium'}
                    tone={active ? 'primary' : 'secondary'}
                  >
                    {tab === 'video' ? t.sheets.videoMp4 : t.sheets.audioOnly}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <ScrollView style={styles.optionsList} contentContainerStyle={styles.optionsContent}>
            {filteredOptions.map((opt) => {
              const selected = activeOption?.preset.id === opt.preset.id;
              return (
                <Pressable
                  key={opt.preset.id}
                  onPress={() => setSelectedPreset(opt.preset.id)}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.bg,
                      borderColor: selected ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <View style={styles.optionLeft}>
                    <View style={styles.optionTitleRow}>
                      <AppText variant="body" weight="semiBold">
                        {opt.preset.label}
                      </AppText>
                      {opt.preset.recommendedOffline && (
                        <View style={[styles.recBadge, { backgroundColor: colors.successSoft }]}>
                          <AppText
                            variant="meta"
                            weight="semiBold"
                            tone="success"
                            style={styles.recText}
                          >
                            {t.sheets.offlinePick}
                          </AppText>
                        </View>
                      )}
                    </View>
                    <AppText variant="meta" tone="secondary">
                      {opt.preset.subtitle}
                    </AppText>
                  </View>

                  <View style={styles.optionRight}>
                    <AppText variant="body" weight="semiBold" tabular>
                      {opt.estimatedLabel}
                    </AppText>
                    <View
                      style={[
                        styles.radioCircle,
                        {
                          borderColor: selected ? colors.accent : colors.borderStrong,
                          backgroundColor: selected ? colors.accent : 'transparent',
                        },
                      ]}
                    >
                      {selected && <Check size={12} color="#FFFFFF" strokeWidth={2.8} />}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={() => activeOption && onConfirm(activeOption.preset.id)}
            style={({ pressed }) => [
              styles.cta,
              {
                backgroundColor: pressed ? colors.accentPressed : colors.ctaBg,
              },
            ]}
          >
            <Download size={18} color={colors.ctaText} strokeWidth={2.1} />
            <AppText variant="title" weight="semiBold" tone="inverse" tabular>
              {activeOption
                ? `${t.sheets.saveOffline} · ${activeOption.preset.shortLabel} (${num(activeOption.estimatedLabel)})`
                : t.sheets.saveOffline}
            </AppText>
          </Pressable>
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
    maxHeight: '86%',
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
    justifyContent: 'space-between',
    marginBottom: SPACE.md,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACE.sm + 2,
    borderRadius: RADIUS.lg,
    gap: SPACE.sm + 4,
    marginBottom: SPACE.md,
  },
  previewThumb: {
    width: 84,
    height: 54,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  previewMeta: {
    flex: 1,
    gap: 4,
  },
  modeTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md + 2,
    marginBottom: SPACE.md,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.md - 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  optionsList: {
    maxHeight: 280,
    marginBottom: SPACE.md,
  },
  optionsContent: {
    gap: SPACE.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm + 4,
    borderRadius: RADIUS.md + 2,
    borderWidth: 1,
    gap: SPACE.sm,
  },
  optionLeft: {
    flex: 1,
    gap: 2,
  },
  optionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  recBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recText: {
    fontSize: 11,
    lineHeight: 14,
  },
  optionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    height: 52,
    borderRadius: RADIUS.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
});
