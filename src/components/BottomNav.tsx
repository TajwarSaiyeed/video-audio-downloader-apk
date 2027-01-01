import * as Haptics from 'expo-haptics';
import { ClipboardPaste, Download, House, SlidersHorizontal } from 'lucide-react-native';
import type React from 'react';
import { useState } from 'react';
import { Animated, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/messages';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { RADIUS, SPACE, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { AppTab } from '@/types/media';
import { AppText } from './AppText';
import { GlassPlatter } from './GlassPlatter';

const DOCK_PADDING = 5;
export const BOTTOM_NAV_HEIGHT = 60;
export const BOTTOM_BAR_CLEARANCE = 96;

export const APP_TABS: ReadonlyArray<{ id: AppTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'settings', label: 'Settings' },
];

interface BottomNavProps {
  scrollProgress: Animated.AnimatedInterpolation<number>;
  onSelectIndex: (index: number) => void;
}

/**
 * Two-piece Liquid Glass navigation dock inspired by Motra & Reflections:
 * Left: frosted Liquid Glass tab capsule with native-driven sliding active highlight.
 * Right: detached circular emerald Quick-Paste action button.
 * Tapping any tab smoothly scrolls that screen back to the top.
 */
export const BottomNav: React.FC<BottomNavProps> = ({ scrollProgress, onSelectIndex }) => {
  const { colors, isDark } = useTheme();
  const { t, num } = useI18n();
  const insets = useSafeAreaInsets();
  const activeTab = useNavigationStore((s) => s.activeTab);
  const triggerScrollTop = useNavigationStore((s) => s.triggerScrollTop);
  const triggerQuickPaste = useNavigationStore((s) => s.triggerQuickPaste);

  const activeCount = useDownloadsStore(
    (s) =>
      s.records.filter(
        (r) =>
          r.status === 'queued' ||
          r.status === 'preparing' ||
          r.status === 'downloading' ||
          r.status === 'merging' ||
          r.status === 'converting' ||
          r.status === 'finalizing'
      ).length
  );

  const [rowWidth, setRowWidth] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    setRowWidth(event.nativeEvent.layout.width);
  };

  const slot = rowWidth > 0 ? (rowWidth - DOCK_PADDING * 2) / APP_TABS.length : 0;
  const translateX =
    slot > 0
      ? scrollProgress.interpolate({
          inputRange: APP_TABS.map((_, i) => i),
          outputRange: APP_TABS.map((_, i) => DOCK_PADDING + i * slot),
          extrapolate: 'clamp',
        })
      : 0;

  const handleTabPress = (index: number, tab: AppTab) => {
    void Haptics.selectionAsync().catch(() => undefined);
    triggerScrollTop(tab);
    onSelectIndex(index);
  };

  const handleQuickPaste = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    triggerQuickPaste();
    onSelectIndex(0);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.dockOuter, { bottom: Math.max(insets.bottom, SPACE.sm) + SPACE.sm }]}
    >
      <GlassPlatter radius={RADIUS.pill} intensity={isDark ? 42 : 58} style={styles.pillDock}>
        <View style={styles.row} onLayout={handleLayout}>
          {slot > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPill,
                {
                  width: slot,
                  backgroundColor: colors.navPill,
                  transform: [{ translateX }],
                },
              ]}
            />
          )}

          {APP_TABS.map((tab, index) => {
            const selected = tab.id === activeTab;
            const iconColor = selected ? colors.accent : colors.inkMuted;
            const strokeWidth = selected ? 2.15 : 1.75;
            const label = t.nav[tab.id];

            return (
              <Pressable
                key={tab.id}
                onPress={() => handleTabPress(index, tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                style={styles.tabButton}
              >
                <View style={styles.tabInner}>
                  {tab.id === 'home' && (
                    <House size={19} color={iconColor} strokeWidth={strokeWidth} />
                  )}
                  {tab.id === 'downloads' && (
                    <View>
                      <Download size={19} color={iconColor} strokeWidth={strokeWidth} />
                      {activeCount > 0 && (
                        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                          <AppText
                            variant="meta"
                            weight="bold"
                            tone="inverse"
                            tabular
                            style={styles.badgeText}
                          >
                            {activeCount > 9 ? `${num(9)}+` : num(activeCount)}
                          </AppText>
                        </View>
                      )}
                    </View>
                  )}
                  {tab.id === 'settings' && (
                    <SlidersHorizontal size={19} color={iconColor} strokeWidth={strokeWidth} />
                  )}
                  <AppText
                    variant="meta"
                    weight={selected ? 'semiBold' : 'medium'}
                    tone={selected ? 'accent' : 'muted'}
                    numberOfLines={1}
                    style={styles.tabLabel}
                  >
                    {label}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </GlassPlatter>

      {/* Detached Circular Quick-Paste Action Button (Motra / Reflections rhythm) */}
      <Pressable
        onPress={handleQuickPaste}
        accessibilityLabel="Paste link and download"
        style={({ pressed }) => [
          styles.fabButton,
          softShadow(isDark, 'md'),
          {
            backgroundColor: pressed ? colors.accentPressed : colors.ctaBg,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.65)',
          },
        ]}
      >
        <ClipboardPaste size={21} color="#FFFFFF" strokeWidth={2.05} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  dockOuter: {
    position: 'absolute',
    left: SPACE.md,
    right: SPACE.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
    zIndex: 30,
  },
  pillDock: {
    flex: 1,
  },
  row: {
    height: BOTTOM_NAV_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: DOCK_PADDING,
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    top: DOCK_PADDING,
    bottom: DOCK_PADDING,
    borderRadius: RADIUS.pill,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 12,
    lineHeight: 15,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 12,
  },
  fabButton: {
    width: BOTTOM_NAV_HEIGHT,
    height: BOTTOM_NAV_HEIGHT,
    borderRadius: BOTTOM_NAV_HEIGHT / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
