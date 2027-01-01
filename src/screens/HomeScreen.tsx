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
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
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
import { fetchMediaInfo, normalizeMediaUrl } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { FONTS, RADIUS, SPACE, softShadow, TYPE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadMode, DownloadPresetId, MediaPreviewSession } from '@/types/media';
import {
  analyzeUrlClient,
  buildFormatOptionsFromInfo,
  getPresetById,
  platformLabel,
} from '@/utils/formatters';

export const HomeScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const toggleLightDark = useSettingsStore((s) => s.toggleLightDark);
  const defaultMode = useSettingsStore((s) => s.defaultMode);
  const defaultVideoPreset = useSettingsStore((s) => s.defaultVideoPreset);
  const defaultAudioPreset = useSettingsStore((s) => s.defaultAudioPreset);
  const stripTrackers = useSettingsStore((s) => s.stripTrackers);
  const askFormatBeforeDownload = useSettingsStore((s) => s.askFormatBeforeDownload);

  const records = useDownloadsStore((s) => s.records);
  const enqueueDownload = useDownloadsStore((s) => s.enqueueDownload);

  const setTab = useNavigationStore((s) => s.setTab);
  const pendingSharedUrl = useNavigationStore((s) => s.pendingSharedUrl);
  const setPendingSharedUrl = useNavigationStore((s) => s.setPendingSharedUrl);
  const showToast = useNavigationStore((s) => s.showToast);

  const [urlInput, setUrlInput] = useState('');
  const [mode, setMode] = useState<DownloadMode>(defaultMode);
  const [selectedPreset, setSelectedPreset] = useState<DownloadPresetId>(
    defaultMode === 'audio' ? defaultAudioPreset : defaultVideoPreset
  );
  const [fetching, setFetching] = useState(false);
  const [presetSheetOpen, setPresetSheetOpen] = useState(false);
  const [previewSession, setPreviewSession] = useState<MediaPreviewSession | null>(null);
  const [clipboardHint, setClipboardHint] = useState<{ url: string; label: string } | null>(null);

  const itemActions = useItemActions();

  useEffect(() => {
    setMode(defaultMode);
    setSelectedPreset(defaultMode === 'audio' ? defaultAudioPreset : defaultVideoPreset);
  }, [defaultMode, defaultVideoPreset, defaultAudioPreset]);

  const inspectClipboard = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text) {
        setClipboardHint(null);
        return;
      }
      const analysis = analyzeUrlClient(text, stripTrackers);
      if (analysis.valid && analysis.cleanedUrl !== urlInput.trim()) {
        setClipboardHint({
          url: analysis.cleanedUrl,
          label: platformLabel(analysis.platform),
        });
      } else {
        setClipboardHint(null);
      }
    } catch {
      setClipboardHint(null);
    }
  }, [stripTrackers, urlInput]);

  useEffect(() => {
    void inspectClipboard();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void inspectClipboard();
      }
    });
    return () => sub.remove();
  }, [inspectClipboard]);

  const handleInspectOrDownload = useCallback(
    async (overrideUrl?: string) => {
      const raw = (overrideUrl ?? urlInput).trim();
      if (!raw) {
        showToast('Paste a video or audio link first', 'error');
        return;
      }

      Keyboard.dismiss();
      const analysis = await normalizeMediaUrl(raw, stripTrackers);
      if (!analysis.valid) {
        showToast('Enter a valid http:// or https:// media link', 'error');
        return;
      }

      setUrlInput(analysis.cleanedUrl);
      setClipboardHint(null);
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
        showToast(`Queued ${getPresetById(selectedPreset).shortLabel} offline download`, 'success');
        return;
      }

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
        showToast(err instanceof Error ? err.message : 'Could not fetch media details', 'error');
      } finally {
        setFetching(false);
      }
    },
    [askFormatBeforeDownload, enqueueDownload, selectedPreset, showToast, stripTrackers, urlInput]
  );

  useEffect(() => {
    if (!pendingSharedUrl) return;
    const shared = pendingSharedUrl;
    setPendingSharedUrl(null);
    setUrlInput(shared);
    void handleInspectOrDownload(shared);
  }, [pendingSharedUrl, setPendingSharedUrl, handleInspectOrDownload]);

  const handlePaste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        showToast('Clipboard is empty');
        return;
      }
      const analysis = await normalizeMediaUrl(text, stripTrackers);
      if (analysis.valid) {
        setUrlInput(analysis.cleanedUrl);
        setClipboardHint(null);
        void Haptics.selectionAsync().catch(() => undefined);
        if (analysis.strippedParams > 0) {
          showToast(
            `Pasted ${platformLabel(analysis.platform)} link · cleaned ${analysis.strippedParams} tracker${analysis.strippedParams > 1 ? 's' : ''}`
          );
        } else {
          showToast(`Pasted ${platformLabel(analysis.platform)} link`);
        }
      } else {
        setUrlInput(text.trim());
        showToast('Pasted text from clipboard');
      }
    } catch {
      showToast('Could not read clipboard', 'error');
    }
  };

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
    showToast(`Downloading ${getPresetById(presetId).shortLabel} offline`, 'success');
  };

  const activePreset = getPresetById(selectedPreset);
  const recentRecords = useMemo(() => records.slice(0, 6), [records]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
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
        {/* Minimal Open Header (RedotPay rhythm) */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={32} />
            <AppText variant="display" weight="bold">
              VidSave
            </AppText>
          </View>

          <View style={styles.headerActions}>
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
        </View>

        {/* Tactile Matte-Glass Hero Card (Crisp 16px corners, soft diffused shadow, zero clutter) */}
        <View style={[styles.heroShadowWrap, softShadow(isDark, 'md')]}>
          <LinearGradient
            colors={[colors.heroCardBg, colors.heroCardBgAlt]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroCard, { borderColor: colors.heroCardBorder }]}
          >
            <View pointerEvents="none" style={styles.heroSpecularLine} />

            {/* Card Top Bar */}
            <View style={styles.heroTopRow}>
              <View style={styles.heroTitleGroup}>
                <View style={styles.liveDot} />
                <AppText variant="meta" weight="semiBold" style={styles.heroEyebrow}>
                  Offline Engine · yt-dlp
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
                  {activePreset.shortLabel}
                </AppText>
              </Pressable>
            </View>

            {/* Glass URL Input Inside Card */}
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
                placeholder="Paste video or audio link"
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
                  onPress={() => setUrlInput('')}
                  hitSlop={8}
                  accessibilityLabel="Clear link"
                  style={styles.heroClearBtn}
                >
                  <X size={13} color="#F2F7F4" strokeWidth={2.2} />
                </Pressable>
              )}
            </View>

            {/* Clean Crisp Download CTA */}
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
                    Inspecting formats...
                  </AppText>
                </>
              ) : (
                <>
                  <ArrowDownToLine size={17} color="#FFFFFF" strokeWidth={2.1} />
                  <AppText variant="body" weight="semiBold" tone="inverse">
                    {askFormatBeforeDownload
                      ? 'Download offline'
                      : `Save ${activePreset.shortLabel} offline`}
                  </AppText>
                </>
              )}
            </Pressable>
          </LinearGradient>
        </View>

        {/* 4 Minimal Circular Soft-Shadow Actions (RedotPay Action Row) */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => void handlePaste()}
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
              Paste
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
              Video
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
              Audio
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
              {activePreset.shortLabel}
            </AppText>
          </Pressable>
        </View>

        {/* Sleek Single-Line Context Strip (Clipboard Detected OR Active Preset) */}
        {clipboardHint ? (
          <Pressable
            onPress={() => {
              setUrlInput(clipboardHint.url);
              setClipboardHint(null);
              void Haptics.selectionAsync().catch(() => undefined);
            }}
            style={[styles.contextStrip, { backgroundColor: colors.accentSoft }]}
          >
            <View style={[styles.stripBadge, { backgroundColor: colors.accent }]}>
              <AppText variant="meta" weight="bold" tone="inverse" style={styles.stripBadgeText}>
                LINK
              </AppText>
            </View>
            <AppText
              variant="meta"
              weight="medium"
              tone="primary"
              numberOfLines={1}
              style={styles.flexOne}
            >
              {clipboardHint.label} link copied · Tap to paste
            </AppText>
            <Pressable
              onPress={() => setClipboardHint(null)}
              hitSlop={8}
              accessibilityLabel="Dismiss clipboard hint"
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

        {/* Open Hairline Recent Downloads List (RedotPay Transactions Pattern) */}
        <View style={styles.sectionHeader}>
          <AppText variant="title" weight="bold">
            Recent downloads
          </AppText>
          <Pressable onPress={() => setTab('downloads')} hitSlop={8}>
            <AppText variant="meta" weight="semiBold" tone="accent">
              See all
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
                No offline files yet
              </AppText>
              <AppText variant="meta" tone="secondary">
                Paste any link above or tap Share → VidSave from YouTube, Instagram, TikTok, or X.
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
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
