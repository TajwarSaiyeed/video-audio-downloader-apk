import * as Haptics from 'expo-haptics';
import { Check, Film, Music2, X } from 'lucide-react-native';
import type React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/messages';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadMode, DownloadPresetId } from '@/types/media';
import { getPresetsByMode } from '@/utils/formatters';
import { AppText } from './AppText';

interface QuickPresetSheetProps {
  visible: boolean;
  mode: DownloadMode;
  selectedPreset: DownloadPresetId;
  onSelectMode: (mode: DownloadMode) => void;
  onSelectPreset: (presetId: DownloadPresetId) => void;
  onClose: () => void;
}

export const QuickPresetSheet: React.FC<QuickPresetSheetProps> = ({
  visible,
  mode,
  selectedPreset,
  onSelectMode,
  onSelectPreset,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const presets = getPresetsByMode(mode);

  if (!visible) return null;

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
              paddingBottom: Math.max(insets.bottom, SPACE.md) + SPACE.sm,
            },
          ]}
        >
          <View style={styles.header}>
            <View>
              <AppText variant="title" weight="bold">
                {t.sheets.presetTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.sheets.presetSubtitle}
              </AppText>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Close quality picker"
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <X size={16} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={[styles.modeRow, { backgroundColor: colors.surfaceMuted }]}>
            {(['video', 'audio'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => undefined);
                    onSelectMode(tab);
                  }}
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
                      size={15}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  ) : (
                    <Music2
                      size={15}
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

          <View style={styles.list}>
            {presets.map((preset) => {
              const selected = preset.id === selectedPreset;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => undefined);
                    onSelectPreset(preset.id);
                    onClose();
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted,
                      borderColor: selected ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  <View style={styles.rowCopy}>
                    <View style={styles.rowTitleLine}>
                      <AppText variant="body" weight="semiBold">
                        {preset.label}
                      </AppText>
                      {preset.recommendedOffline && (
                        <View style={[styles.tag, { backgroundColor: colors.surface }]}>
                          <AppText
                            variant="meta"
                            weight="semiBold"
                            tone="accent"
                            style={styles.tagText}
                          >
                            {t.sheets.offlinePick}
                          </AppText>
                        </View>
                      )}
                    </View>
                    <AppText variant="meta" tone="secondary">
                      {preset.subtitle}
                    </AppText>
                  </View>

                  <View
                    style={[
                      styles.checkBox,
                      {
                        borderColor: selected ? colors.accent : colors.borderStrong,
                        backgroundColor: selected ? colors.accent : 'transparent',
                      },
                    ]}
                  >
                    {selected && <Check size={12} color="#FFFFFF" strokeWidth={2.8} />}
                  </View>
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
    paddingTop: SPACE.md,
    gap: SPACE.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  list: {
    gap: SPACE.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm + 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACE.sm,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  tagText: {
    fontSize: 11,
    lineHeight: 14,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
