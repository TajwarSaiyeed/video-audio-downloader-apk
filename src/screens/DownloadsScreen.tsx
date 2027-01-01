import * as Haptics from 'expo-haptics';
import { ArrowDownUp, FolderOpen, Search, Trash2, X } from 'lucide-react-native';
import type React from 'react';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { FLOATING_DOCK_CLEARANCE } from '@/components/BottomNav';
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
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const records = useDownloadsStore((s) => s.records);
  const storageBytes = useDownloadsStore((s) => s.storageBytes);
  const storageFileCount = useDownloadsStore((s) => s.storageFileCount);
  const clearFailedAndCancelled = useDownloadsStore((s) => s.clearFailedAndCancelled);
  const showToast = useNavigationStore((s) => s.showToast);

  const [filter, setFilter] = useState<FilterTab>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const itemActions = useItemActions();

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
          <View>
            <AppText variant="display" weight="bold">
              Downloads
            </AppText>
            <AppText variant="meta" tone="secondary" tabular>
              {storageFileCount} offline {storageFileCount === 1 ? 'file' : 'files'} ·{' '}
              {formatBytes(storageBytes)}
            </AppText>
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
                {
                  backgroundColor: searchOpen ? colors.accentSoft : colors.surface,
                  borderColor: searchOpen ? colors.accent : colors.border,
                },
              ]}
            >
              <Search size={18} color={searchOpen ? colors.accent : colors.ink} strokeWidth={1.9} />
            </Pressable>

            <Pressable
              onPress={cycleSort}
              accessibilityLabel={`Sort downloads: ${SORT_LABELS[sortMode]}`}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ArrowDownUp size={18} color={colors.ink} strokeWidth={1.9} />
            </Pressable>
          </View>
        </View>

        {searchOpen && (
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.surface, borderColor: colors.border },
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

        {/* Filter Pills */}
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
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <AppText variant="meta" weight="semiBold" tone={active ? 'inverse' : 'secondary'}>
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
              Clear failed & cancelled
            </AppText>
          </Pressable>
        )}
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, SPACE.md) + FLOATING_DOCK_CLEARANCE },
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderSectionHeader={({ section }) => (
          <AppText variant="meta" weight="semiBold" tone="secondary" style={styles.sectionTitle}>
            {section.title}
          </AppText>
        )}
        renderItem={({ item }) => (
          <DownloadCard
            item={item}
            onPlay={itemActions.handlePlay}
            onCancel={itemActions.handleCancel}
            onRetry={itemActions.handleRetry}
            onMore={itemActions.openMenu}
            onDelete={itemActions.handleDelete}
          />
        )}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyState,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIconWell, { backgroundColor: colors.surfaceMuted }]}>
              <FolderOpen size={22} color={colors.inkMuted} strokeWidth={1.75} />
            </View>
            <AppText variant="body" weight="semiBold">
              {query.trim() ? 'No matching files' : 'No offline media yet'}
            </AppText>
            <AppText variant="meta" tone="secondary" style={styles.emptySubtitle}>
              {query.trim()
                ? 'Try a different keyword or clear the active filter.'
                : 'Downloaded videos and audio tracks will appear here for offline playback.'}
            </AppText>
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
    paddingBottom: SPACE.sm + 4,
    gap: SPACE.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  filterPill: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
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
    paddingBottom: SPACE.xl,
  },
  sectionTitle: {
    marginTop: SPACE.sm,
    marginBottom: SPACE.sm,
  },
  separator: {
    height: SPACE.sm + 2,
  },
  emptyState: {
    marginTop: SPACE.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACE.lg,
    alignItems: 'center',
    gap: SPACE.sm,
  },
  emptyIconWell: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.xs,
  },
  emptySubtitle: {
    textAlign: 'center',
    maxWidth: 260,
  },
});
