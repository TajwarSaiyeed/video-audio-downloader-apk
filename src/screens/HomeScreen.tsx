import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowRight,
  ClipboardPaste,
  Download,
  Film,
  Link2,
  Moon,
  Music2,
  Share2,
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
import { BrandMark } from '@/components/BrandMark';
import { DownloadCard } from '@/components/DownloadCard';
import { FormatPickerSheet } from '@/components/FormatPickerSheet';
import { ItemActionsSheet } from '@/components/ItemActionsSheet';
import { useItemActions } from '@/hooks/use-item-actions';
import { fetchMediaInfo, normalizeMediaUrl } from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { FONTS, RADIUS, SPACE, TYPE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadMode, DownloadPresetId, MediaPreviewSession } from '@/types/media';
import {
  analyzeUrlClient,
  buildFormatOptionsFromInfo,
  getPresetById,
  getPresetsByMode,
  platformLabel,
} from '@/utils/formatters';

const SUPPORTED_SOURCES = [
  'YouTube',
  'Instagram',
  'TikTok',
  'Facebook',
  'X',
  'SoundCloud',
  '1,000+ sites',
];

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

  // Auto-handle links arriving from Android's native Share → VidSave sheet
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
    if (nextMode === mode) return;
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

  const presets = useMemo(() => getPresetsByMode(mode), [mode]);
  const activePreset = getPresetById(selectedPreset);
  const recentRecords = useMemo(() => records.slice(0, 5), [records]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={[colors.bgTint, colors.bg]}
        locations={[0, 1]}
        style={styles.topWash}
        pointerEvents="none"
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: Math.max(insets.top, SPACE.md) + SPACE.sm },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={36} />
            <View>
              <AppText variant="title" weight="bold">
                VidSave
              </AppText>
              <AppText variant="meta" tone="secondary">
                Offline video & audio
              </AppText>
            </View>
          </View>

          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              toggleLightDark(isDark);
            }}
            accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            style={[
              styles.themeButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {isDark ? (
              <Sun size={19} color={colors.ink} strokeWidth={1.9} />
            ) : (
              <Moon size={19} color={colors.ink} strokeWidth={1.9} />
            )}
          </Pressable>
        </View>

        {/* Smart clipboard suggestion chip */}
        {clipboardHint && (
          <Pressable
            onPress={() => {
              setUrlInput(clipboardHint.url);
              setClipboardHint(null);
              void Haptics.selectionAsync().catch(() => undefined);
            }}
            style={[
              styles.clipboardBanner,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            <ClipboardPaste size={15} color={colors.accent} strokeWidth={2} />
            <AppText
              variant="meta"
              weight="semiBold"
              tone="accent"
              numberOfLines={1}
              style={styles.flexOne}
            >
              {clipboardHint.label} link copied · Tap to paste
            </AppText>
            <ArrowRight size={14} color={colors.accent} strokeWidth={2.2} />
          </Pressable>
        )}

        {/* Hero Link Capture Platter */}
        <View
          style={[
            styles.captureCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {/* URL Input */}
          <View
            style={[
              styles.inputWell,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Link2 size={18} color={colors.inkMuted} strokeWidth={1.85} />
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              placeholder="Paste video or audio link"
              placeholderTextColor={colors.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={() => void handleInspectOrDownload()}
              style={[styles.textInput, { color: colors.ink, fontFamily: FONTS.regular }]}
            />
            {urlInput.length > 0 ? (
              <Pressable
                onPress={() => setUrlInput('')}
                hitSlop={8}
                accessibilityLabel="Clear link"
                style={[styles.inlineClear, { backgroundColor: colors.border }]}
              >
                <X size={14} color={colors.inkSecondary} strokeWidth={2.2} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void handlePaste()}
                accessibilityLabel="Paste from clipboard"
                style={[
                  styles.pasteChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <ClipboardPaste size={14} color={colors.accent} strokeWidth={2} />
                <AppText variant="meta" weight="semiBold" tone="accent">
                  Paste
                </AppText>
              </Pressable>
            )}
          </View>

          {/* Mode Toggle: Video / Audio */}
          <View style={[styles.modeSegment, { backgroundColor: colors.surfaceMuted }]}>
            {(['video', 'audio'] as const).map((tab) => {
              const selected = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => handleModeSwitch(tab)}
                  style={[
                    styles.modeOption,
                    selected && {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  {tab === 'video' ? (
                    <Film
                      size={15}
                      color={selected ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  ) : (
                    <Music2
                      size={15}
                      color={selected ? colors.accent : colors.inkSecondary}
                      strokeWidth={1.9}
                    />
                  )}
                  <AppText
                    variant="body"
                    weight={selected ? 'semiBold' : 'medium'}
                    tone={selected ? 'primary' : 'secondary'}
                  >
                    {tab === 'video' ? 'Video' : 'Audio'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {/* Quality Presets Strip */}
          <View style={styles.presetBlock}>
            <View style={styles.presetRow}>
              {presets.map((preset) => {
                const selected = preset.id === selectedPreset;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => undefined);
                      setSelectedPreset(preset.id);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: selected ? colors.accentSoft : colors.bg,
                        borderColor: selected ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="meta"
                      weight={selected ? 'semiBold' : 'medium'}
                      tone={selected ? 'accent' : 'secondary'}
                      tabular
                    >
                      {preset.shortLabel}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="meta" tone="muted">
              {activePreset.label} · {activePreset.subtitle}
            </AppText>
          </View>

          {/* Primary Opaque CTA */}
          <Pressable
            onPress={() => void handleInspectOrDownload()}
            disabled={fetching}
            style={({ pressed }) => [
              styles.primaryCta,
              {
                backgroundColor: pressed ? colors.accentPressed : colors.ctaBg,
                opacity: fetching ? 0.85 : 1,
              },
            ]}
          >
            {fetching ? (
              <>
                <ActivityIndicator size="small" color={colors.ctaText} />
                <AppText variant="title" weight="semiBold" tone="inverse">
                  Fetching formats...
                </AppText>
              </>
            ) : (
              <>
                <Download size={18} color={colors.ctaText} strokeWidth={2.2} />
                <AppText variant="title" weight="semiBold" tone="inverse">
                  {askFormatBeforeDownload
                    ? 'Fetch & download'
                    : `Save ${activePreset.shortLabel} offline`}
                </AppText>
              </>
            )}
          </Pressable>
        </View>

        {/* Supported Sources Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sourcesRow}
        >
          {SUPPORTED_SOURCES.map((source) => (
            <View
              key={source}
              style={[
                styles.sourcePill,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText variant="meta" weight="medium" tone="secondary">
                {source}
              </AppText>
            </View>
          ))}
        </ScrollView>

        {/* Recent Downloads */}
        <View style={styles.sectionHeader}>
          <AppText variant="title" weight="bold">
            Recent downloads
          </AppText>
          {records.length > 0 && (
            <Pressable onPress={() => setTab('downloads')} hitSlop={8}>
              <AppText variant="meta" weight="semiBold" tone="accent">
                See all
              </AppText>
            </Pressable>
          )}
        </View>

        {recentRecords.length > 0 ? (
          <View style={styles.list}>
            {recentRecords.map((item) => (
              <DownloadCard
                key={item.id}
                item={item}
                onPlay={itemActions.handlePlay}
                onCancel={itemActions.handleCancel}
                onRetry={itemActions.handleRetry}
                onMore={itemActions.openMenu}
                onDelete={itemActions.handleDelete}
              />
            ))}
          </View>
        ) : (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIconWell, { backgroundColor: colors.accentSoft }]}>
              <Share2 size={20} color={colors.accent} strokeWidth={1.9} />
            </View>
            <AppText variant="body" weight="semiBold">
              Ready for offline saving
            </AppText>
            <AppText variant="meta" tone="secondary" style={styles.emptySubtitle}>
              Paste a link above, or tap Share → VidSave inside YouTube, Instagram, TikTok, or your
              browser.
            </AppText>
          </View>
        )}
      </ScrollView>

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
  topWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
  },
  scrollContent: {
    paddingHorizontal: SPACE.md,
    paddingBottom: SPACE.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.lg,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 4,
  },
  themeButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clipboardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACE.sm + 4,
  },
  captureCard: {
    borderRadius: RADIUS.xl - 4,
    borderWidth: 1,
    padding: SPACE.md,
    gap: SPACE.md,
    marginBottom: SPACE.md,
  },
  inputWell: {
    height: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingLeft: SPACE.md - 2,
    paddingRight: SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  textInput: {
    flex: 1,
    fontSize: TYPE.body,
    paddingVertical: 0,
  },
  pasteChip: {
    height: 34,
    paddingHorizontal: SPACE.sm + 4,
    borderRadius: RADIUS.sm + 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineClear: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md,
    gap: 4,
  },
  modeOption: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  presetBlock: {
    gap: SPACE.sm,
  },
  presetRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  presetChip: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCta: {
    height: 52,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  sourcesRow: {
    gap: SPACE.sm,
    paddingBottom: SPACE.lg,
  },
  sourcePill: {
    height: 32,
    paddingHorizontal: SPACE.sm + 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.sm + 4,
  },
  list: {
    gap: SPACE.sm + 2,
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACE.lg,
    alignItems: 'center',
    gap: SPACE.sm,
  },
  emptyIconWell: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.xs,
  },
  emptySubtitle: {
    textAlign: 'center',
    maxWidth: 280,
  },
  flexOne: {
    flex: 1,
  },
});
