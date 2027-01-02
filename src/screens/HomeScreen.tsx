import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowDownToLine,
  ChevronRight,
  ClipboardPaste,
  Film,
  Link2,
  Moon,
  Music2,
  Share2,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react-native';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { BOTTOM_BAR_CLEARANCE } from '@/components/BottomNav';
import { BrandMark } from '@/components/BrandMark';
import { DownloadCard } from '@/components/DownloadCard';
import { FormatPickerSheet } from '@/components/FormatPickerSheet';
import { ItemActionsSheet } from '@/components/ItemActionsSheet';
import { QuickPresetSheet } from '@/components/QuickPresetSheet';
import { useItemActions } from '@/hooks/use-item-actions';
import { interpolate, useI18n } from '@/messages';
import { extractFriendlyError, fetchMediaInfo, normalizeMediaUrl } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { useUpdateStore } from '@/store/use-update-store';
import { FONTS, RADIUS, SPACE, softShadow, TYPE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadMode, DownloadPresetId, MediaPreviewSession } from '@/types/media';
import {
  buildFormatOptionsFromInfo,
  formatBytes,
  getPresetById,
  platformLabel,
} from '@/utils/formatters';

interface ClipboardDetection {
  url: string;
  label: string;
  autoFilled: boolean;
}

export const HomeScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { t, num } = useI18n();
  const insets = useSafeAreaInsets();

  const toggleLightDark = useSettingsStore((s) => s.toggleLightDark);
  const defaultMode = useSettingsStore((s) => s.defaultMode);
  const defaultVideoPreset = useSettingsStore((s) => s.defaultVideoPreset);
  const defaultAudioPreset = useSettingsStore((s) => s.defaultAudioPreset);
  const stripTrackers = useSettingsStore((s) => s.stripTrackers);
  const autoDetectClipboard = useSettingsStore((s) => s.autoDetectClipboard);
  const askFormatBeforeDownload = useSettingsStore((s) => s.askFormatBeforeDownload);

  const records = useDownloadsStore((s) => s.records);
  const enqueueDownload = useDownloadsStore((s) => s.enqueueDownload);
  const availableUpdate = useUpdateStore((s) => s.availableUpdate);
  const dismissUpdate = useUpdateStore((s) => s.dismissUpdate);

  const setTab = useNavigationStore((s) => s.setTab);
  const homeScrollTick = useNavigationStore((s) => s.scrollTopTick.home);
  const quickPasteTick = useNavigationStore((s) => s.quickPasteTick);
  const setHomeScrollY = useNavigationStore((s) => s.setHomeScrollY);
  const pendingSharedUrl = useNavigationStore((s) => s.pendingSharedUrl);
  const setPendingSharedUrl = useNavigationStore((s) => s.setPendingSharedUrl);
  const showToast = useNavigationStore((s) => s.showToast);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastHandledClipboardRef = useRef<string>('');
  const urlInputRef = useRef<string>('');
  const fetchingRef = useRef(false);
  const lastQuickPasteTickRef = useRef(0);

  const [urlInput, setUrlInput] = useState('');
  const [mode, setMode] = useState<DownloadMode>(defaultMode);
  const [selectedPreset, setSelectedPreset] = useState<DownloadPresetId>(
    defaultMode === 'audio' ? defaultAudioPreset : defaultVideoPreset
  );
  const [fetching, setFetching] = useState(false);
  const [presetSheetOpen, setPresetSheetOpen] = useState(false);
  const [previewSession, setPreviewSession] = useState<MediaPreviewSession | null>(null);
  const [clipboardBanner, setClipboardBanner] = useState<ClipboardDetection | null>(null);

  const itemActions = useItemActions();

  useEffect(() => {
    urlInputRef.current = urlInput;
  }, [urlInput]);

  useEffect(() => {
    if (homeScrollTick > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [homeScrollTick]);

  useEffect(() => {
    setMode(defaultMode);
    setSelectedPreset(defaultMode === 'audio' ? defaultAudioPreset : defaultVideoPreset);
  }, [defaultMode, defaultVideoPreset, defaultAudioPreset]);

  const checkClipboardForLink = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text?.trim()) return;

      const analysis = await normalizeMediaUrl(text, stripTrackers);
      if (!analysis.valid) return;

      if (analysis.cleanedUrl === lastHandledClipboardRef.current) {
        return;
      }

      lastHandledClipboardRef.current = analysis.cleanedUrl;
      const label = platformLabel(analysis.platform);

      if (autoDetectClipboard && !urlInputRef.current.trim()) {
        setUrlInput(analysis.cleanedUrl);
        setClipboardBanner({ url: analysis.cleanedUrl, label, autoFilled: true });
        void Haptics.selectionAsync().catch(() => undefined);
      } else if (analysis.cleanedUrl !== urlInputRef.current.trim()) {
        setClipboardBanner({ url: analysis.cleanedUrl, label, autoFilled: false });
      }
    } catch {
      // Ignore restricted clipboard read
    }
  }, [autoDetectClipboard, stripTrackers]);

  // Auto-detect on launch, app foreground resume, and live clipboard events
  useEffect(() => {
    void checkClipboardForLink();

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkClipboardForLink();
      }
    });

    const clipSub = Clipboard.addClipboardListener(() => {
      void checkClipboardForLink();
    });

    return () => {
      appSub.remove();
      clipSub.remove();
    };
  }, [checkClipboardForLink]);

  const handleInspectOrDownload = useCallback(
    async (overrideUrl?: string) => {
      if (fetchingRef.current) return;
      const raw = (overrideUrl ?? urlInputRef.current).trim();
      if (!raw) {
        showToast(t.toasts.pasteFirst, 'error');
        return;
      }

      Keyboard.dismiss();
      const analysis = await normalizeMediaUrl(raw, stripTrackers);
      if (!analysis.valid) {
        showToast(t.toasts.invalidUrl, 'error');
        return;
      }

      lastHandledClipboardRef.current = analysis.cleanedUrl;
      setUrlInput(analysis.cleanedUrl);
      setClipboardBanner(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

      if (!askFormatBeforeDownload) {
        enqueueDownload({
          url: analysis.cleanedUrl,
          title: `${platformLabel(analysis.platform)} Media`,
          uploader: analysis.host || platformLabel(analysis.platform),
          platform: analysis.platform,
          thumbnail: '',
          duration: 0,
          presetId: selectedPreset,
        });
        setUrlInput('');
        showToast(
          interpolate(t.toasts.queuedDownload, {
            preset: num(getPresetById(selectedPreset).shortLabel),
          }),
          'success'
        );
        return;
      }

      fetchingRef.current = true;
      setFetching(true);
      try {
        const info = await fetchMediaInfo(analysis.cleanedUrl);
        const options = buildFormatOptionsFromInfo(info);
        setPreviewSession({
          cleanedUrl: analysis.cleanedUrl,
          platform: analysis.platform,
          info,
          options,
        });
      } catch (err) {
        showToast(extractFriendlyError(err, 'Could not fetch media details'), 'error');
      } finally {
        fetchingRef.current = false;
        setFetching(false);
      }
    },
    [askFormatBeforeDownload, enqueueDownload, num, selectedPreset, showToast, stripTrackers, t]
  );

  const handleInspectRef = useRef(handleInspectOrDownload);
  handleInspectRef.current = handleInspectOrDownload;

  // Handle Share → VidSave Android intents
  useEffect(() => {
    if (!pendingSharedUrl) return;
    const shared = pendingSharedUrl;
    setPendingSharedUrl(null);
    lastHandledClipboardRef.current = shared;
    setUrlInput(shared);
    void handleInspectRef.current(shared);
  }, [pendingSharedUrl, setPendingSharedUrl]);

  const handlePaste = useCallback(
    async (autoSubmit = false) => {
      try {
        const text = await Clipboard.getStringAsync();
        if (!text.trim()) {
          showToast(t.toasts.clipboardEmpty);
          return;
        }
        const analysis = await normalizeMediaUrl(text, stripTrackers);
        if (analysis.valid) {
          lastHandledClipboardRef.current = analysis.cleanedUrl;
          setUrlInput(analysis.cleanedUrl);
          setClipboardBanner(null);
          void Haptics.selectionAsync().catch(() => undefined);
          if (autoSubmit) {
            void handleInspectOrDownload(analysis.cleanedUrl);
            return;
          }
          showToast(
            interpolate(t.toasts.pastedLink, { platform: platformLabel(analysis.platform) })
          );
        } else {
          setUrlInput(text.trim());
          showToast(t.toasts.pastedText);
        }
      } catch {
        showToast(t.toasts.clipboardEmpty, 'error');
      }
    },
    [handleInspectOrDownload, showToast, stripTrackers, t]
  );

  const handlePasteRef = useRef(handlePaste);
  handlePasteRef.current = handlePaste;

  // Detached bottom nav Quick-Paste FAB trigger
  useEffect(() => {
    if (quickPasteTick > 0 && quickPasteTick !== lastQuickPasteTickRef.current) {
      lastQuickPasteTickRef.current = quickPasteTick;
      void handlePasteRef.current(true);
    }
  }, [quickPasteTick]);

  const handleModeSwitch = (nextMode: DownloadMode) => {
    void Haptics.selectionAsync().catch(() => undefined);
    setMode(nextMode);
    setSelectedPreset(nextMode === 'audio' ? defaultAudioPreset : defaultVideoPreset);
  };

  const handleConfirmFormat = (presetId: DownloadPresetId) => {
    if (!previewSession) return;
    enqueueDownload({
      url: previewSession.cleanedUrl,
      title: previewSession.info.title,
      uploader: previewSession.info.uploader,
      platform: previewSession.platform,
      thumbnail: previewSession.info.thumbnail,
      duration: previewSession.info.duration,
      presetId,
    });
    setPreviewSession(null);
    setUrlInput('');
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    showToast(
      interpolate(t.toasts.downloadingOffline, {
        preset: num(getPresetById(presetId).shortLabel),
      }),
      'success'
    );
  };

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setHomeScrollY(e.nativeEvent.contentOffset.y);
    },
    [setHomeScrollY]
  );

  const activePreset = getPresetById(selectedPreset);
  const recentRecords = useMemo(() => records.slice(0, 6), [records]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, SPACE.md) + SPACE.sm,
            paddingBottom: Math.max(insets.bottom, SPACE.md) + BOTTOM_BAR_CLEARANCE,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Open Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={32} />
            <AppText variant="display" weight="bold" forceLatin>
              VidSave
            </AppText>
          </View>

          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              toggleLightDark(isDark);
            }}
            accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            style={[styles.headerIconBtn, { backgroundColor: colors.surfaceMuted }]}
          >
            {isDark ? (
              <Sun size={18} color={colors.ink} strokeWidth={1.9} />
            ) : (
              <Moon size={18} color={colors.ink} strokeWidth={1.9} />
            )}
          </Pressable>
        </View>

        {/* Tactile Matte-Glass Hero Card */}
        <View style={[styles.heroShadowWrap, softShadow(isDark, 'md')]}>
          <LinearGradient
            colors={[colors.heroCardBg, colors.heroCardBgAlt]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroCard, { borderColor: colors.heroCardBorder }]}
          >
            <View pointerEvents="none" style={styles.heroSpecularLine} />

            <View style={styles.heroTopRow}>
              <View style={styles.heroTitleGroup}>
                <View style={styles.liveDot} />
                <AppText variant="meta" weight="semiBold" style={styles.heroEyebrow}>
                  {t.home.engineTag}
                </AppText>
              </View>

              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  setPresetSheetOpen(true);
                }}
                hitSlop={8}
                style={styles.heroQualityTag}
              >
                <AppText variant="meta" weight="semiBold" tabular style={styles.heroQualityText}>
                  {num(activePreset.shortLabel)}
                </AppText>
              </Pressable>
            </View>

            <View
              style={[
                styles.heroInputWell,
                {
                  backgroundColor: colors.heroInputBg,
                  borderColor: colors.heroInputBorder,
                },
              ]}
            >
              <Link2 size={17} color="rgba(242, 247, 244, 0.56)" strokeWidth={1.9} />
              <TextInput
                value={urlInput}
                onChangeText={setUrlInput}
                placeholder={t.home.inputPlaceholder}
                placeholderTextColor="rgba(242, 247, 244, 0.46)"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={() => void handleInspectOrDownload()}
                style={[styles.heroTextInput, { fontFamily: FONTS.regular }]}
              />
              {urlInput.length > 0 && (
                <Pressable
                  onPress={() => {
                    setUrlInput('');
                    setClipboardBanner(null);
                  }}
                  hitSlop={8}
                  accessibilityLabel="Clear link"
                  style={styles.heroClearBtn}
                >
                  <X size={13} color="#F2F7F4" strokeWidth={2.2} />
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => void handleInspectOrDownload()}
              disabled={fetching}
              style={({ pressed }) => [
                styles.heroCta,
                {
                  backgroundColor: pressed ? colors.accentPressed : colors.ctaBg,
                  opacity: fetching ? 0.86 : 1,
                },
              ]}
            >
              {fetching ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <AppText variant="body" weight="semiBold" tone="inverse">
                    {t.home.inspectingFormats}
                  </AppText>
                </>
              ) : (
                <>
                  <ArrowDownToLine size={17} color="#FFFFFF" strokeWidth={2.1} />
                  <AppText variant="body" weight="semiBold" tone="inverse">
                    {askFormatBeforeDownload
                      ? t.home.downloadOffline
                      : interpolate(t.home.savePresetOffline, {
                          preset: num(activePreset.shortLabel),
                        })}
                  </AppText>
                </>
              )}
            </Pressable>
          </LinearGradient>
        </View>

        {/* 4 Minimal Circular Soft-Shadow Quick Actions */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => void handlePaste(false)}
            style={styles.quickItem}
            accessibilityLabel="Paste link from clipboard"
          >
            <View
              style={[
                styles.quickCircle,
                softShadow(isDark, 'sm'),
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <ClipboardPaste size={20} color={colors.ink} strokeWidth={1.8} />
            </View>
            <AppText variant="meta" weight="medium" tone="secondary">
              {t.home.paste}
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => handleModeSwitch('video')}
            style={styles.quickItem}
            accessibilityLabel="Select video mode"
          >
            <View
              style={[
                styles.quickCircle,
                softShadow(isDark, 'sm'),
                {
                  backgroundColor: mode === 'video' ? colors.accentSoft : colors.surfaceMuted,
                  borderWidth: mode === 'video' ? 1 : 0,
                  borderColor: colors.accentBorder,
                },
              ]}
            >
              <Film
                size={20}
                color={mode === 'video' ? colors.accent : colors.ink}
                strokeWidth={1.8}
              />
            </View>
            <AppText
              variant="meta"
              weight={mode === 'video' ? 'semiBold' : 'medium'}
              tone={mode === 'video' ? 'accent' : 'secondary'}
            >
              {t.home.video}
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => handleModeSwitch('audio')}
            style={styles.quickItem}
            accessibilityLabel="Select audio mode"
          >
            <View
              style={[
                styles.quickCircle,
                softShadow(isDark, 'sm'),
                {
                  backgroundColor: mode === 'audio' ? colors.accentSoft : colors.surfaceMuted,
                  borderWidth: mode === 'audio' ? 1 : 0,
                  borderColor: colors.accentBorder,
                },
              ]}
            >
              <Music2
                size={20}
                color={mode === 'audio' ? colors.accent : colors.ink}
                strokeWidth={1.8}
              />
            </View>
            <AppText
              variant="meta"
              weight={mode === 'audio' ? 'semiBold' : 'medium'}
              tone={mode === 'audio' ? 'accent' : 'secondary'}
            >
              {t.home.audio}
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              setPresetSheetOpen(true);
            }}
            style={styles.quickItem}
            accessibilityLabel="Choose quality preset"
          >
            <View
              style={[
                styles.quickCircle,
                softShadow(isDark, 'sm'),
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <SlidersHorizontal size={20} color={colors.ink} strokeWidth={1.8} />
            </View>
            <AppText variant="meta" weight="medium" tone="secondary" tabular>
              {num(activePreset.shortLabel)}
            </AppText>
          </Pressable>
        </View>

        {/* Auto-Detected Clipboard Banner OR Active Offline Preset Strip */}
        {clipboardBanner ? (
          <Pressable
            onPress={() => {
              if (clipboardBanner.autoFilled) {
                void handleInspectOrDownload(clipboardBanner.url);
              } else {
                setUrlInput(clipboardBanner.url);
                setClipboardBanner(null);
                void Haptics.selectionAsync().catch(() => undefined);
              }
            }}
            style={[styles.contextStrip, { backgroundColor: colors.accentSoft }]}
          >
            <View style={[styles.stripBadge, { backgroundColor: colors.accent }]}>
              <AppText variant="meta" weight="bold" tone="inverse" style={styles.stripBadgeText}>
                {clipboardBanner.autoFilled ? t.home.autoBadge : t.home.linkBadge}
              </AppText>
            </View>
            <AppText
              variant="meta"
              weight="medium"
              tone="primary"
              numberOfLines={1}
              style={styles.flexOne}
            >
              {clipboardBanner.autoFilled
                ? interpolate(t.home.autoDetected, { platform: clipboardBanner.label })
                : interpolate(t.home.linkCopied, { platform: clipboardBanner.label })}
            </AppText>
            <Pressable
              onPress={() => setClipboardBanner(null)}
              hitSlop={8}
              accessibilityLabel="Dismiss detected link"
            >
              <X size={15} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              setPresetSheetOpen(true);
            }}
            style={[styles.contextStrip, { backgroundColor: colors.surfaceMuted }]}
          >
            <View style={[styles.stripBadge, { backgroundColor: colors.ink }]}>
              <AppText
                variant="meta"
                weight="bold"
                style={[styles.stripBadgeText, { color: colors.bg }]}
              >
                {mode === 'audio' ? 'AUDIO' : 'MP4'}
              </AppText>
            </View>
            <AppText variant="meta" tone="secondary" numberOfLines={1} style={styles.flexOne}>
              {activePreset.label} · {activePreset.subtitle}
            </AppText>
            <ChevronRight size={15} color={colors.inkMuted} strokeWidth={2} />
          </Pressable>
        )}

        {/* Dismissible App Update Available Banner */}
        {availableUpdate && (
          <View
            style={[
              styles.updateCard,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            <View style={[styles.updateIconWell, { backgroundColor: colors.accent }]}>
              <ArrowDownToLine size={16} color="#FFFFFF" strokeWidth={2.1} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="meta" weight="semiBold" numberOfLines={1}>
                {t.update.bannerTitle}
              </AppText>
              <AppText variant="meta" tone="secondary" tabular numberOfLines={1}>
                {availableUpdate.tagName}
                {availableUpdate.sizeBytes > 0
                  ? ` · ${num(formatBytes(availableUpdate.sizeBytes))}`
                  : ''}
              </AppText>
            </View>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                void Linking.openURL(availableUpdate.downloadUrl);
              }}
              style={({ pressed }) => [
                styles.updateCta,
                { backgroundColor: pressed ? colors.accentPressed : colors.ctaBg },
              ]}
            >
              <AppText variant="meta" weight="semiBold" tone="inverse">
                {t.update.downloadCta}
              </AppText>
            </Pressable>
            <Pressable
              onPress={dismissUpdate}
              hitSlop={8}
              accessibilityLabel="Dismiss update notice"
            >
              <X size={15} color={colors.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        )}

        {/* Open Hairline Recent Downloads List */}
        <View style={styles.sectionHeader}>
          <AppText variant="title" weight="bold">
            {t.home.recentDownloads}
          </AppText>
          <Pressable onPress={() => setTab('downloads')} hitSlop={8}>
            <AppText variant="meta" weight="semiBold" tone="accent">
              {t.home.seeAll}
            </AppText>
          </Pressable>
        </View>

        {recentRecords.length > 0 ? (
          <View>
            {recentRecords.map((item, idx) => (
              <DownloadCard
                key={item.id}
                item={item}
                showDivider={idx < recentRecords.length - 1}
                onPlay={itemActions.handlePlay}
                onCancel={itemActions.handleCancel}
                onRetry={itemActions.handleRetry}
                onMore={itemActions.openMenu}
                onDelete={itemActions.handleDelete}
              />
            ))}
          </View>
        ) : (
          <View style={[styles.emptyBlock, { borderTopColor: colors.hairline }]}>
            <View style={[styles.emptyIconWell, { backgroundColor: colors.surfaceMuted }]}>
              <Share2 size={18} color={colors.inkSecondary} strokeWidth={1.85} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="body" weight="semiBold">
                {t.home.emptyTitle}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {t.home.emptyBody}
              </AppText>
            </View>
          </View>
        )}
      </ScrollView>

      <QuickPresetSheet
        visible={presetSheetOpen}
        mode={mode}
        selectedPreset={selectedPreset}
        onSelectMode={handleModeSwitch}
        onSelectPreset={setSelectedPreset}
        onClose={() => setPresetSheetOpen(false)}
      />

      <FormatPickerSheet
        session={previewSession}
        initialMode={mode}
        initialVideoPreset={mode === 'video' ? selectedPreset : defaultVideoPreset}
        initialAudioPreset={mode === 'audio' ? selectedPreset : defaultAudioPreset}
        onClose={() => setPreviewSession(null)}
        onConfirm={handleConfirmFormat}
      />

      <ItemActionsSheet
        item={itemActions.menuItem}
        onClose={itemActions.closeMenu}
        onPlay={itemActions.handlePlay}
        onSaveToGallery={(item) => void itemActions.handleSaveToGallery(item)}
        onShare={(item) => void itemActions.handleShare(item)}
        onCopyUrl={(item) => void itemActions.handleCopyUrl(item)}
        onDelete={(item) => itemActions.handleDelete(item.id)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACE.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.md + 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroShadowWrap: {
    borderRadius: RADIUS.xl,
    marginBottom: SPACE.lg,
  },
  heroCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACE.md,
    gap: SPACE.md - 2,
    overflow: 'hidden',
  },
  heroSpecularLine: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  heroEyebrow: {
    color: 'rgba(242, 247, 244, 0.78)',
  },
  heroQualityTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.xs + 2,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroQualityText: {
    color: '#F2F7F4',
    fontSize: 12,
    lineHeight: 16,
  },
  heroInputWell: {
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACE.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  heroTextInput: {
    flex: 1,
    fontSize: TYPE.body,
    color: '#F2F7F4',
    paddingVertical: 0,
  },
  heroClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCta: {
    height: 46,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xs,
    marginBottom: SPACE.md + 4,
  },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    gap: SPACE.sm,
  },
  quickCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.sm + 4,
    paddingVertical: SPACE.sm + 3,
    borderRadius: RADIUS.md,
    gap: SPACE.sm + 2,
    marginBottom: SPACE.lg,
  },
  stripBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs - 1,
  },
  stripBadgeText: {
    fontSize: 10,
    lineHeight: 13,
  },
  updateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.sm + 4,
    paddingVertical: SPACE.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACE.sm + 2,
    marginBottom: SPACE.lg,
  },
  updateIconWell: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateCta: {
    paddingHorizontal: SPACE.sm + 4,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.sm,
  },
  emptyBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 4,
    paddingVertical: SPACE.md + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  emptyIconWell: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
});
