import * as Haptics from 'expo-haptics';
import { Download, House, SlidersHorizontal } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { AppTab } from '@/types/media';
import { AppText } from './AppText';

const PILL_WIDTH = 64;
const ROW_PADDING = 8;
export const BOTTOM_NAV_HEIGHT = 64;

const TABS: ReadonlyArray<{ id: AppTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'settings', label: 'Settings' },
];

export const BottomNav: React.FC = () => {
  const { colors } = useTheme();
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
    Animated.timing(position, {
      toValue: activeIndex,
      duration: 240,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: true,
    }).start();
  }, [activeIndex, position]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setRowWidth(event.nativeEvent.layout.width);
  };

  const slot = rowWidth > 0 ? (rowWidth - ROW_PADDING * 2) / TABS.length : 0;
  const translateX =
    slot > 0
      ? position.interpolate({
          inputRange: TABS.map((_, i) => i),
          outputRange: TABS.map((_, i) => ROW_PADDING + i * slot + (slot - PILL_WIDTH) / 2),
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
      style={[
        styles.container,
        {
          backgroundColor: colors.navBg,
          borderTopColor: colors.navBorder,
          paddingBottom: Math.max(insets.bottom, SPACE.sm),
        },
      ]}
    >
      <View style={styles.row} onLayout={handleLayout}>
        {slot > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingPill,
              {
                backgroundColor: colors.navPill,
                transform: [{ translateX }],
              },
            ]}
          />
        )}

        {TABS.map((tab) => {
          const selected = tab.id === activeTab;
          const iconColor = selected ? colors.accent : colors.inkMuted;
          const strokeWidth = selected ? 2.1 : 1.75;

          return (
            <Pressable
              key={tab.id}
              onPress={() => handlePress(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={tab.label}
              style={styles.tabButton}
            >
              <View style={styles.iconSlot}>
                {tab.id === 'home' && (
                  <House size={20} color={iconColor} strokeWidth={strokeWidth} />
                )}
                {tab.id === 'downloads' && (
                  <View>
                    <Download size={20} color={iconColor} strokeWidth={strokeWidth} />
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
                  <SlidersHorizontal size={20} color={iconColor} strokeWidth={strokeWidth} />
                )}
              </View>
              <AppText
                variant="meta"
                weight={selected ? 'semiBold' : 'medium'}
                tone={selected ? 'accent' : 'muted'}
              >
                {tab.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    height: BOTTOM_NAV_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: ROW_PADDING,
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    top: 8,
    width: PILL_WIDTH,
    height: 32,
    borderRadius: RADIUS.lg,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconSlot: {
    width: PILL_WIDTH,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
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
