import * as Haptics from 'expo-haptics';
import {
  Cpu,
  HardDrive,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react-native';
import type React from 'react';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { BOTTOM_BAR_CLEARANCE } from '@/components/BottomNav';
import { cleanupPartialTempFiles } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { RADIUS, SPACE, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { ThemePreference } from '@/types/media';
import { formatBytes, getPresetsByMode } from '@/utils/formatters';

const THEME_OPTIONS: ReadonlyArray<{ id: ThemePreference; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

export const SettingsScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const defaultVideoPreset = useSettingsStore((s) => s.defaultVideoPreset);
  const setDefaultVideoPreset = useSettingsStore((s) => s.setDefaultVideoPreset);
  const defaultAudioPreset = useSettingsStore((s) => s.defaultAudioPreset);
  const setDefaultAudioPreset = useSettingsStore((s) => s.setDefaultAudioPreset);
  const autoDetectClipboard = useSettingsStore((s) => s.autoDetectClipboard);
  const setAutoDetectClipboard = useSettingsStore((s) => s.setAutoDetectClipboard);
  const askFormatBeforeDownload = useSettingsStore((s) => s.askFormatBeforeDownload);
  const setAskFormatBeforeDownload = useSettingsStore((s) => s.setAskFormatBeforeDownload);
  const embedThumbnail = useSettingsStore((s) => s.embedThumbnail);
  const setEmbedThumbnail = useSettingsStore((s) => s.setEmbedThumbnail);
  const stripTrackers = useSettingsStore((s) => s.stripTrackers);
  const setStripTrackers = useSettingsStore((s) => s.setStripTrackers);

  const engineStatus = useDownloadsStore((s) => s.engineStatus);
  const engineUpdating = useDownloadsStore((s) => s.engineUpdating);
  const updateEngine = useDownloadsStore((s) => s.updateEngine);
  const storageBytes = useDownloadsStore((s) => s.storageBytes);
  const storageFileCount = useDownloadsStore((s) => s.storageFileCount);
  const refreshStorageStats = useDownloadsStore((s) => s.refreshStorageStats);
  const clearFailedAndCancelled = useDownloadsStore((s) => s.clearFailedAndCancelled);

  const settingsScrollTick = useNavigationStore((s) => s.scrollTopTick.settings);
  const showToast = useNavigationStore((s) => s.showToast);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (settingsScrollTick > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [settingsScrollTick]);

  const videoPresets = getPresetsByMode('video');
  const audioPresets = getPresetsByMode('audio');

  const handleUpdateEngine = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    try {
      const msg = await updateEngine('stable');
      showToast(msg, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Engine update failed', 'error');
    }
  };

  const handleCleanTemp = () => {
    const removed = cleanupPartialTempFiles();
    refreshStorageStats();
    showToast(
      removed > 0
        ? `Cleaned ${removed} temporary partial file${removed > 1 ? 's' : ''}`
        : 'No partial temp files found',
      removed > 0 ? 'success' : 'neutral'
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, SPACE.md) + SPACE.sm,
            paddingBottom: Math.max(insets.bottom, SPACE.md) + BOTTOM_BAR_CLEARANCE,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageHeader}>
          <AppText variant="display" weight="bold">
            Settings
          </AppText>
          <AppText variant="meta" tone="secondary">
            Theme, offline presets &amp; on-device engine
          </AppText>
        </View>

        {/* Appearance */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          Appearance
        </AppText>
        <View
          style={[
            styles.card,
            softShadow(isDark, 'sm'),
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.themeSegment, { backgroundColor: colors.surfaceMuted }]}>
            {THEME_OPTIONS.map((opt) => {
              const active = themeMode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => undefined);
                    setThemeMode(opt.id);
                  }}
                  style={[
                    styles.themeOption,
                    active && [
                      softShadow(isDark, 'sm'),
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                    ],
                  ]}
                >
                  {opt.id === 'light' && (
                    <Sun
                      size={15}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  )}
                  {opt.id === 'dark' && (
                    <Moon
                      size={15}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  )}
                  {opt.id === 'system' && (
                    <Monitor
                      size={15}
                      color={active ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  )}
                  <AppText
                    variant="meta"
                    weight={active ? 'semiBold' : 'medium'}
                    tone={active ? 'primary' : 'secondary'}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Offline Quality Defaults */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          Offline defaults
        </AppText>
        <View
          style={[
            styles.card,
            softShadow(isDark, 'sm'),
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.block}>
            <AppText variant="body" weight="semiBold">
              Default video size
            </AppText>
            <View style={styles.chipRow}>
              {videoPresets.map((p) => {
                const selected = defaultVideoPreset === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => undefined);
                      setDefaultVideoPreset(p.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted,
                        borderColor: selected ? colors.accent : 'transparent',
                      },
                    ]}
                  >
                    <AppText
                      variant="meta"
                      weight={selected ? 'semiBold' : 'medium'}
                      tone={selected ? 'accent' : 'secondary'}
                      tabular
                    >
                      {p.shortLabel}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.block}>
            <AppText variant="body" weight="semiBold">
              Default audio quality
            </AppText>
            <View style={styles.chipRow}>
              {audioPresets.map((p) => {
                const selected = defaultAudioPreset === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => undefined);
                      setDefaultAudioPreset(p.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted,
                        borderColor: selected ? colors.accent : 'transparent',
                      },
                    ]}
                  >
                    <AppText
                      variant="meta"
                      weight={selected ? 'semiBold' : 'medium'}
                      tone={selected ? 'accent' : 'secondary'}
                      tabular
                    >
                      {p.shortLabel}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <AppText variant="body" weight="medium">
                Auto-detect copied links
              </AppText>
              <AppText variant="meta" tone="secondary">
                Fill newly copied video links automatically on open
              </AppText>
            </View>
            <Switch
              value={autoDetectClipboard}
              onValueChange={setAutoDetectClipboard}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <AppText variant="body" weight="medium">
                Show format &amp; size sheet
              </AppText>
              <AppText variant="meta" tone="secondary">
                Preview estimated file sizes before downloading
              </AppText>
            </View>
            <Switch
              value={askFormatBeforeDownload}
              onValueChange={setAskFormatBeforeDownload}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <AppText variant="body" weight="medium">
                Embed artwork &amp; tags
              </AppText>
              <AppText variant="meta" tone="secondary">
                Attach cover thumbnail and metadata via FFmpeg
              </AppText>
            </View>
            <Switch
              value={embedThumbnail}
              onValueChange={setEmbedThumbnail}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <AppText variant="body" weight="medium">
                Strip tracking parameters
              </AppText>
              <AppText variant="meta" tone="secondary">
                Clean si, igsh, fbclid &amp; utm tags on paste
              </AppText>
            </View>
            <Switch
              value={stripTrackers}
              onValueChange={setStripTrackers}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Native yt-dlp + Rust Engine */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          Media engine
        </AppText>
        <View
          style={[
            styles.card,
            softShadow(isDark, 'sm'),
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.infoRow}>
            <View style={styles.infoLeft}>
              <Cpu size={17} color={colors.accent} strokeWidth={1.9} />
              <AppText variant="body" weight="medium">
                yt-dlp engine
              </AppText>
            </View>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: engineStatus.ready ? colors.successSoft : colors.warningSoft },
              ]}
            >
              <AppText
                variant="meta"
                weight="semiBold"
                tone={engineStatus.ready ? 'success' : 'secondary'}
                tabular
              >
                {engineStatus.ytdlpVersion}
              </AppText>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.infoRow}>
            <AppText variant="body" tone="secondary">
              FFmpeg audio &amp; MP4 muxer
            </AppText>
            <AppText
              variant="meta"
              weight="semiBold"
              tone={engineStatus.ffmpegReady ? 'success' : 'muted'}
            >
              {engineStatus.ffmpegReady ? 'Ready' : 'Bundled in APK'}
            </AppText>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.infoRow}>
            <AppText variant="body" tone="secondary">
              Parser &amp; URL core
            </AppText>
            <AppText variant="meta" weight="semiBold" tone="primary">
              {engineStatus.coreLabel}
            </AppText>
          </View>

          <Pressable
            onPress={() => void handleUpdateEngine()}
            disabled={engineUpdating}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: pressed ? colors.accentSoft : colors.surfaceMuted,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            {engineUpdating ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <RefreshCw size={16} color={colors.accent} strokeWidth={2} />
            )}
            <AppText variant="body" weight="semiBold" tone="accent">
              {engineUpdating ? 'Updating yt-dlp...' : 'Update yt-dlp extractors'}
            </AppText>
          </Pressable>
        </View>

        {/* Offline Storage */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          Offline storage
        </AppText>
        <View
          style={[
            styles.card,
            softShadow(isDark, 'sm'),
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.infoRow}>
            <View style={styles.infoLeft}>
              <HardDrive size={17} color={colors.inkSecondary} strokeWidth={1.9} />
              <AppText variant="body" weight="medium">
                Saved on device
              </AppText>
            </View>
            <AppText variant="body" weight="semiBold" tabular>
              {formatBytes(storageBytes)} ({storageFileCount})
            </AppText>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.storageActions}>
            <Pressable
              onPress={handleCleanTemp}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <AppText variant="meta" weight="semiBold" tone="primary">
                Clean temp files
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => {
                clearFailedAndCancelled();
                showToast('Cleared failed records');
              }}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Trash2 size={14} color={colors.inkSecondary} strokeWidth={1.9} />
              <AppText variant="meta" weight="semiBold" tone="primary">
                Clear failed
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Privacy & Free License Notice */}
        <View style={[styles.privacyCard, { backgroundColor: colors.surfaceMuted }]}>
          <ShieldCheck size={18} color={colors.accent} strokeWidth={1.9} />
          <View style={styles.privacyCopy}>
            <AppText variant="meta" weight="semiBold">
              Free &amp; Non-Commercial · Zero Data Collection
            </AppText>
            <AppText variant="meta" tone="secondary">
              Runs 100% on-device. No analytics, no ads, no accounts.
            </AppText>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACE.md,
  },
  pageHeader: {
    marginBottom: SPACE.lg,
    gap: 2,
  },
  sectionLabel: {
    marginBottom: SPACE.sm,
    marginTop: SPACE.xs,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACE.md,
    gap: SPACE.md,
    marginBottom: SPACE.md,
  },
  themeSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md,
    gap: 4,
  },
  themeOption: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  block: {
    gap: SPACE.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  chip: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  statusBadge: {
    paddingHorizontal: SPACE.sm + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.xs + 2,
  },
  actionButton: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  storageActions: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  secondaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacyCard: {
    borderRadius: RADIUS.lg,
    padding: SPACE.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 4,
    marginBottom: SPACE.sm,
  },
  privacyCopy: {
    flex: 1,
    gap: 2,
  },
});
