import * as Haptics from 'expo-haptics';
import { Download, House, SlidersHorizontal } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { AppTab } from '@/types/media';
import { AppText } from './AppText';
import { GlassPlatter } from './GlassPlatter';

const DOCK_PADDING = 6;
export const BOTTOM_NAV_HEIGHT = 64;
export const FLOATING_DOCK_CLEARANCE = 96;

const TABS: ReadonlyArray<{ id: AppTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'settings', label: 'Settings' },
];

export const BottomNav: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const activeTab = useNavigationStore((s) => s.activeTab);
  const setTab = useNavigationStore((s) => s.setTab);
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
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.id === activeTab)
  );
  const position = useRef(new Animated.Value(activeIndex)).current;

  useEffect(() => {
    Animated.spring(position, {
      toValue: activeIndex,
      stiffness: 380,
      damping: 30,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, position]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setRowWidth(event.nativeEvent.layout.width);
  };

  const slot = rowWidth > 0 ? (rowWidth - DOCK_PADDING * 2) / TABS.length : 0;
  const translateX =
    slot > 0
      ? position.interpolate({
          inputRange: TABS.map((_, i) => i),
          outputRange: TABS.map((_, i) => DOCK_PADDING + i * slot),
        })
      : 0;

  const handlePress = (tab: AppTab) => {
    if (tab !== activeTab) {
      void Haptics.selectionAsync().catch(() => undefined);
      setTab(tab);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.dockWrap, { bottom: Math.max(insets.bottom, SPACE.sm) + SPACE.sm }]}
    >
      <GlassPlatter radius={RADIUS.pill} intensity={isDark ? 42 : 56}>
        <View style={styles.row} onLayout={handleLayout}>
          {slot > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingCapsule,
                {
                  width: slot,
                  backgroundColor: colors.navPill,
                  transform: [{ translateX }],
                },
              ]}
            />
          )}

          {TABS.map((tab) => {
            const selected = tab.id === activeTab;
            const iconColor = selected ? colors.accent : colors.inkMuted;
            const strokeWidth = selected ? 2.15 : 1.75;

            return (
              <Pressable
                key={tab.id}
                onPress={() => handlePress(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={tab.label}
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
                            {activeCount > 9 ? '9+' : activeCount}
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
                  >
                    {tab.label}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </GlassPlatter>
    </View>
  );
};

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: SPACE.md,
    right: SPACE.md,
    zIndex: 30,
  },
  row: {
    height: BOTTOM_NAV_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: DOCK_PADDING,
  },
  slidingCapsule: {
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
});
