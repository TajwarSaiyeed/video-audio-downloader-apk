import * as Haptics from 'expo-haptics';
import {
  ArrowDownToLine,
  Check,
  Cpu,
  Globe,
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
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { BOTTOM_BAR_CLEARANCE } from '@/components/BottomNav';
import { interpolate, LANGUAGE_OPTIONS, useI18n } from '@/messages';
import { CURRENT_RELEASE_TAG } from '@/services/app-update-service';
import {
  cleanupPartialTempFiles,
  extractFriendlyError,
  requestStoragePermission,
} from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { useUpdateStore } from '@/store/use-update-store';
import { RADIUS, SPACE, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { ThemePreference } from '@/types/media';
import { formatBytes, getPresetsByMode } from '@/utils/formatters';
import appConfig from '../../app.json';

const THEME_OPTIONS: ReadonlyArray<{ id: ThemePreference; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

export const SettingsScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { t, num } = useI18n();
  const insets = useSafeAreaInsets();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const defaultVideoPreset = useSettingsStore((s) => s.defaultVideoPreset);
  const setDefaultVideoPreset = useSettingsStore((s) => s.setDefaultVideoPreset);
  const defaultAudioPreset = useSettingsStore((s) => s.defaultAudioPreset);
  const setDefaultAudioPreset = useSettingsStore((s) => s.setDefaultAudioPreset);
  const autoSaveToGallery = useSettingsStore((s) => s.autoSaveToGallery);
  const setAutoSaveToGallery = useSettingsStore((s) => s.setAutoSaveToGallery);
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

  const availableUpdate = useUpdateStore((s) => s.availableUpdate);
  const checkingUpdate = useUpdateStore((s) => s.checking);
  const checkForUpdate = useUpdateStore((s) => s.checkForUpdate);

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
      showToast(extractFriendlyError(err, 'Engine update failed'), 'error');
    }
  };

  const handleCleanTemp = () => {
    const removed = cleanupPartialTempFiles();
    refreshStorageStats();
    showToast(
      removed > 0
        ? interpolate(t.toasts.cleanedTemp, { count: num(removed) })
        : t.toasts.noTempFiles,
      removed > 0 ? 'success' : 'neutral'
    );
  };

  const handleCheckUpdate = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (availableUpdate) {
      await Linking.openURL(availableUpdate.downloadUrl);
      return;
    }
    const status = await checkForUpdate(true);
    if (status === 'available') {
      const latest = useUpdateStore.getState().availableUpdate;
      showToast(interpolate(t.update.updateFound, { version: latest?.tagName ?? '' }), 'success');
    } else if (status === 'up_to_date') {
      showToast(t.update.upToDate, 'success');
    } else {
      showToast(t.update.checkFailed, 'error');
    }
  };

  const versionLabel = `v${appConfig.expo.version}`;
  const shortTagLabel =
    CURRENT_RELEASE_TAG === 'dev'
      ? 'dev'
      : CURRENT_RELEASE_TAG.split('-').slice(1).join('-') || CURRENT_RELEASE_TAG;

  const themeLabels: Record<ThemePreference, string> = {
    light: t.settings.light,
    dark: t.settings.dark,
    system: t.settings.system,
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
            {t.settings.title}
          </AppText>
          <AppText variant="meta" tone="secondary">
            {t.settings.subtitle}
          </AppText>
        </View>

        {/* Appearance */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          {t.settings.appearance}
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
                    {themeLabels[opt.id]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Language */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          {t.settings.language}
        </AppText>
        <View
          style={[
            styles.card,
            softShadow(isDark, 'sm'),
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.languageGrid}>
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = language === opt.code;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => undefined);
                    setLanguage(opt.code);
                  }}
                  style={[
                    styles.languageOption,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted,
                      borderColor: selected ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  <View style={styles.languageLeft}>
                    <Globe
                      size={14}
                      color={selected ? colors.accent : colors.inkMuted}
                      strokeWidth={1.9}
                    />
                    <View>
                      <AppText
                        variant="body"
                        weight={selected ? 'semiBold' : 'medium'}
                        tone={selected ? 'accent' : 'primary'}
                      >
                        {opt.nativeLabel}
                      </AppText>
                      <AppText variant="meta" tone="muted" style={styles.languageSub}>
                        {opt.englishLabel}
                      </AppText>
                    </View>
                  </View>
                  {selected && <Check size={15} color={colors.accent} strokeWidth={2.4} />}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Offline Quality Defaults */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          {t.settings.offlineDefaults}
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
              {t.settings.defaultVideoSize}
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
                      {num(p.shortLabel)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.block}>
            <AppText variant="body" weight="semiBold">
              {t.settings.defaultAudioQuality}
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
                      {num(p.shortLabel)}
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
                {t.settings.autoSaveGalleryTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.settings.autoSaveGallerySub}
              </AppText>
            </View>
            <Switch
              value={autoSaveToGallery}
              onValueChange={(next) => {
                setAutoSaveToGallery(next);
                if (next) {
                  void requestStoragePermission().catch(() => undefined);
                }
              }}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <AppText variant="body" weight="medium">
                {t.settings.autoDetectTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.settings.autoDetectSub}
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
                {t.settings.showFormatTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.settings.showFormatSub}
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
                {t.settings.embedArtTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.settings.embedArtSub}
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
                {t.settings.stripTrackersTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.settings.stripTrackersSub}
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
          {t.settings.mediaEngine}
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
                {t.settings.ytdlpEngine}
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
              {t.settings.ffmpegMuxer}
            </AppText>
            <AppText
              variant="meta"
              weight="semiBold"
              tone={engineStatus.ffmpegReady ? 'success' : 'muted'}
            >
              {engineStatus.ffmpegReady ? t.settings.ready : t.settings.bundledInApk}
            </AppText>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.infoRow}>
            <AppText variant="body" tone="secondary">
              {t.settings.parserCore}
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
              {engineUpdating ? t.settings.updatingExtractors : t.settings.updateExtractors}
            </AppText>
          </Pressable>
        </View>

        {/* Offline Storage */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          {t.settings.offlineStorage}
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
                {t.settings.savedOnDevice}
              </AppText>
            </View>
            <AppText variant="body" weight="semiBold" tabular>
              {num(formatBytes(storageBytes))} ({num(storageFileCount)})
            </AppText>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <View style={styles.storageActions}>
            <Pressable
              onPress={handleCleanTemp}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <AppText variant="meta" weight="semiBold" tone="primary">
                {t.settings.cleanTemp}
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => {
                clearFailedAndCancelled();
                showToast(t.toasts.clearedFailed);
              }}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Trash2 size={14} color={colors.inkSecondary} strokeWidth={1.9} />
              <AppText variant="meta" weight="semiBold" tone="primary">
                {t.settings.clearFailed}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* App Updates */}
        <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionLabel}>
          {t.update.sectionTitle}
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
              <ArrowDownToLine size={17} color={colors.accent} strokeWidth={1.9} />
              <AppText variant="body" weight="medium">
                {t.update.currentVersion}
              </AppText>
            </View>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: availableUpdate ? colors.accentSoft : colors.surfaceMuted },
              ]}
            >
              <AppText
                variant="meta"
                weight="semiBold"
                tone={availableUpdate ? 'accent' : 'secondary'}
                tabular
              >
                {num(versionLabel)} · {shortTagLabel}
              </AppText>
            </View>
          </View>

          <Pressable
            onPress={() => void handleCheckUpdate()}
            disabled={checkingUpdate}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: availableUpdate
                  ? pressed
                    ? colors.accentPressed
                    : colors.ctaBg
                  : pressed
                    ? colors.accentSoft
                    : colors.surfaceMuted,
                borderColor: availableUpdate ? colors.ctaBg : colors.accentBorder,
              },
            ]}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={availableUpdate ? '#FFFFFF' : colors.accent} />
            ) : (
              <ArrowDownToLine
                size={16}
                color={availableUpdate ? '#FFFFFF' : colors.accent}
                strokeWidth={2}
              />
            )}
            <AppText variant="body" weight="semiBold" tone={availableUpdate ? 'inverse' : 'accent'}>
              {checkingUpdate
                ? t.update.checking
                : availableUpdate
                  ? `${t.update.downloadCta} (${availableUpdate.tagName})`
                  : t.update.checkUpdates}
            </AppText>
          </Pressable>
        </View>

        {/* Privacy & Free License Notice */}
        <View style={[styles.privacyCard, { backgroundColor: colors.surfaceMuted }]}>
          <ShieldCheck size={18} color={colors.accent} strokeWidth={1.9} />
          <View style={styles.privacyCopy}>
            <AppText variant="meta" weight="semiBold">
              {t.settings.privacyTitle}
            </AppText>
            <AppText variant="meta" tone="secondary">
              {t.settings.privacyBody}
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
  languageGrid: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  languageOption: {
    flex: 1,
    minHeight: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACE.sm + 4,
    paddingVertical: SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.xs,
  },
  languageLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  languageSub: {
    fontSize: 11,
    lineHeight: 14,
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
