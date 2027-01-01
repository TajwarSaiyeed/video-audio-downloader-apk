import * as Haptics from 'expo-haptics';
import { ArrowDownUp, FolderOpen, Search, Trash2, X } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { BOTTOM_BAR_CLEARANCE } from '@/components/BottomNav';
import { DownloadCard } from '@/components/DownloadCard';
import { ItemActionsSheet } from '@/components/ItemActionsSheet';
import { useItemActions } from '@/hooks/use-item-actions';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { FONTS, RADIUS, SPACE, TYPE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { DownloadRecord } from '@/types/media';
import { formatBytes, formatDateGroup } from '@/utils/formatters';

type FilterTab = 'all' | 'video' | 'audio' | 'active';
type SortMode = 'newest' | 'smallest' | 'largest';

const TICK_COUNT = 28;
const TICK_SLOTS = Array.from({ length: TICK_COUNT }, (_, idx) => `tick-${idx}`);

const FILTER_TABS: ReadonlyArray<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'active', label: 'Active' },
];

const SORT_LABELS: Record<SortMode, string> = {
  newest: 'Newest',
  smallest: 'Smallest',
  largest: 'Largest',
};

function isActiveRecord(r: DownloadRecord): boolean {
  return (
    r.status === 'queued' ||
    r.status === 'preparing' ||
    r.status === 'downloading' ||
    r.status === 'merging' ||
    r.status === 'converting' ||
    r.status === 'finalizing'
  );
}

export const DownloadsScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const records = useDownloadsStore((s) => s.records);
  const storageBytes = useDownloadsStore((s) => s.storageBytes);
  const storageFileCount = useDownloadsStore((s) => s.storageFileCount);
  const clearFailedAndCancelled = useDownloadsStore((s) => s.clearFailedAndCancelled);
  const downloadsScrollTick = useNavigationStore((s) => s.scrollTopTick.downloads);
  const showToast = useNavigationStore((s) => s.showToast);

  const listRef = useRef<SectionList<DownloadRecord>>(null);

  const [filter, setFilter] = useState<FilterTab>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const itemActions = useItemActions();

  useEffect(() => {
    if (downloadsScrollTick > 0) {
      const responder = listRef.current?.getScrollResponder() as
        | { scrollTo?: (opts: { y: number; animated?: boolean }) => void }
        | undefined;
      responder?.scrollTo?.({ y: 0, animated: true });
    }
  }, [downloadsScrollTick]);

  const storageBreakdown = useMemo(() => {
    let videoBytes = 0;
    let audioBytes = 0;
    for (const r of records) {
      if (r.status !== 'completed') continue;
      if (r.mode === 'audio') audioBytes += r.fileSizeBytes;
      else videoBytes += r.fileSizeBytes;
    }
    const total = Math.max(videoBytes + audioBytes, 1);
    const hasAny = videoBytes + audioBytes > 0;
    const videoTicks = hasAny ? Math.round((videoBytes / total) * TICK_COUNT) : 0;
    const audioTicks = hasAny
      ? Math.min(TICK_COUNT - videoTicks, Math.round((audioBytes / total) * TICK_COUNT))
      : 0;
    return { videoBytes, audioBytes, videoTicks, audioTicks, hasAny };
  }, [records]);

  const hasFailedItems = useMemo(
    () => records.some((r) => r.status === 'failed' || r.status === 'cancelled'),
    [records]
  );

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = records.filter((item) => {
      if (filter === 'video' && item.mode !== 'video') return false;
      if (filter === 'audio' && item.mode !== 'audio') return false;
      if (filter === 'active' && !isActiveRecord(item)) return false;
      if (q) {
        const hay = `${item.title} ${item.uploader} ${item.qualityLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortMode === 'smallest') {
        return (
          (a.fileSizeBytes || Number.MAX_SAFE_INTEGER) -
          (b.fileSizeBytes || Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortMode === 'largest') {
        return (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0);
      }
      return b.createdAt - a.createdAt;
    });

    if (sortMode !== 'newest') {
      return sorted.length > 0
        ? [{ title: `Sorted by ${SORT_LABELS[sortMode].toLowerCase()}`, data: sorted }]
        : [];
    }

    const groups = new Map<string, DownloadRecord[]>();
    for (const item of sorted) {
      const key = isActiveRecord(item) ? 'In progress' : formatDateGroup(item.createdAt);
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }

    return Array.from(groups.entries()).map(([title, data]) => ({ title, data }));
  }, [records, filter, query, sortMode]);

  const cycleSort = () => {
    void Haptics.selectionAsync().catch(() => undefined);
    const next: SortMode =
      sortMode === 'newest' ? 'smallest' : sortMode === 'smallest' ? 'largest' : 'newest';
    setSortMode(next);
    showToast(`Sorted by ${SORT_LABELS[next].toLowerCase()}`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, SPACE.md) + SPACE.sm }]}>
        <View style={styles.topRow}>
          <View style={styles.metricCol}>
            <AppText variant="meta" tone="secondary">
              Offline storage
            </AppText>
            <View style={styles.metricValueRow}>
              <AppText variant="display" weight="bold" tabular>
                {formatBytes(storageBytes)}
              </AppText>
              <AppText variant="meta" tone="muted" tabular>
                {storageFileCount} {storageFileCount === 1 ? 'file' : 'files'}
              </AppText>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setQuery('');
              }}
              accessibilityLabel="Search downloads"
              style={[
                styles.iconBtn,
                { backgroundColor: searchOpen ? colors.accentSoft : colors.surfaceMuted },
              ]}
            >
              <Search size={17} color={searchOpen ? colors.accent : colors.ink} strokeWidth={1.9} />
            </Pressable>

            <Pressable
              onPress={cycleSort}
              accessibilityLabel={`Sort downloads: ${SORT_LABELS[sortMode]}`}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <ArrowDownUp size={17} color={colors.ink} strokeWidth={1.9} />
            </Pressable>
          </View>
        </View>

        {/* Diegetic Storage Tick Meter (Smart-Home Glass Gauge Inspiration) */}
        <View style={styles.tickMeterWrap}>
          <View style={styles.tickRow}>
            {TICK_SLOTS.map((slotKey, index) => {
              const isVideoTick = index < storageBreakdown.videoTicks;
              const isAudioTick =
                !isVideoTick && index < storageBreakdown.videoTicks + storageBreakdown.audioTicks;
              const tickColor = isVideoTick
                ? colors.accent
                : isAudioTick
                  ? colors.ink
                  : colors.border;

              return (
                <View
                  key={slotKey}
                  style={[
                    styles.tickBar,
                    {
                      backgroundColor: tickColor,
                      height: isVideoTick || isAudioTick ? 16 : 10,
                    },
                  ]}
                />
              );
            })}
          </View>
          <View style={styles.tickLegend}>
            <AppText variant="meta" tone="muted" tabular>
              Video {formatBytes(storageBreakdown.videoBytes)}
            </AppText>
            <AppText variant="meta" tone="muted" tabular>
              Audio {formatBytes(storageBreakdown.audioBytes)}
            </AppText>
          </View>
        </View>

        {searchOpen && (
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Search size={16} color={colors.inkMuted} strokeWidth={1.9} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Filter offline library"
              placeholderTextColor={colors.inkMuted}
              autoFocus
              style={[styles.searchInput, { color: colors.ink, fontFamily: FONTS.regular }]}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={colors.inkMuted} strokeWidth={2} />
              </Pressable>
            )}
          </View>
        )}

        {/* Crisp Rectangular Action Tabs */}
        <View style={styles.filterRow}>
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  setFilter(tab.id);
                }}
                style={[
                  styles.filterTab,
                  {
                    backgroundColor: active
                      ? isDark
                        ? colors.ctaBg
                        : colors.ink
                      : colors.surfaceMuted,
                  },
                ]}
              >
                <AppText
                  variant="meta"
                  weight="semiBold"
                  style={{
                    color: active ? '#FFFFFF' : colors.inkSecondary,
                  }}
                >
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {hasFailedItems && (
          <Pressable
            onPress={() => {
              clearFailedAndCancelled();
              showToast('Cleared failed items');
            }}
            style={styles.clearRow}
          >
            <Trash2 size={14} color={colors.inkMuted} strokeWidth={1.85} />
            <AppText variant="meta" weight="medium" tone="muted">
              Clear failed &amp; cancelled
            </AppText>
          </Pressable>
        )}
      </View>

      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, SPACE.md) + BOTTOM_BAR_CLEARANCE },
        ]}
        renderSectionHeader={({ section }) => (
          <AppText variant="meta" weight="semiBold" tone="muted" style={styles.sectionTitle}>
            {section.title}
          </AppText>
        )}
        renderItem={({ item, index, section }) => (
          <DownloadCard
            item={item}
            showDivider={index < section.data.length - 1}
            onPlay={itemActions.handlePlay}
            onCancel={itemActions.handleCancel}
            onRetry={itemActions.handleRetry}
            onMore={itemActions.openMenu}
            onDelete={itemActions.handleDelete}
          />
        )}
        ListEmptyComponent={
          <View style={[styles.emptyState, { borderTopColor: colors.hairline }]}>
            <View style={[styles.emptyIconWell, { backgroundColor: colors.surfaceMuted }]}>
              <FolderOpen size={20} color={colors.inkSecondary} strokeWidth={1.8} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="body" weight="semiBold">
                {query.trim() ? 'No matching files' : 'No offline media yet'}
              </AppText>
              <AppText variant="meta" tone="secondary">
                {query.trim()
                  ? 'Try a different keyword or clear the active filter.'
                  : 'Swipe right to Home or tap the green paste button to save videos offline.'}
              </AppText>
            </View>
          </View>
        }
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
  headerWrap: {
    paddingHorizontal: SPACE.md,
    paddingBottom: SPACE.sm,
    gap: SPACE.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricCol: {
    gap: 2,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: SPACE.sm,
  },
  headerActions: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickMeterWrap: {
    gap: 6,
  },
  tickRow: {
    height: 18,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tickBar: {
    width: 3,
    borderRadius: 2,
  },
  tickLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  searchBar: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACE.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: TYPE.body,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  filterTab: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 6,
  },
  listContent: {
    paddingHorizontal: SPACE.md,
  },
  sectionTitle: {
    marginTop: SPACE.md,
    marginBottom: SPACE.xs,
  },
  emptyState: {
    marginTop: SPACE.md,
    paddingVertical: SPACE.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 4,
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
