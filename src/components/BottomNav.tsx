import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Download, House, SlidersHorizontal } from 'lucide-react-native';
import type React from 'react';
import { useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  Platform,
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

const BAR_PADDING = 10;
export const BOTTOM_NAV_HEIGHT = 60;
export const BOTTOM_BAR_CLEARANCE = 88;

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
 * Clean frosted glass anchored bottom bar (RedotPay architectural rhythm)
 * whose sliding active indicator tracks horizontal page swipes 1:1 on the native thread.
 */
export const BottomNav: React.FC<BottomNavProps> = ({ scrollProgress, onSelectIndex }) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const activeTab = useNavigationStore((s) => s.activeTab);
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

  const slot = rowWidth > 0 ? (rowWidth - BAR_PADDING * 2) / APP_TABS.length : 0;
  const indicatorWidth = Math.max(0, slot - 16);
  const translateX =
    slot > 0
      ? scrollProgress.interpolate({
          inputRange: APP_TABS.map((_, i) => i),
          outputRange: APP_TABS.map((_, i) => BAR_PADDING + i * slot + 8),
          extrapolate: 'clamp',
        })
      : 0;

  const handlePress = (index: number, tab: AppTab) => {
    if (tab !== activeTab) {
      void Haptics.selectionAsync().catch(() => undefined);
    }
    onSelectIndex(index);
  };

  return (
    <View
      style={[
        styles.barOuter,
        {
          borderTopColor: colors.navBorder,
          paddingBottom: Math.max(insets.bottom, SPACE.sm),
        },
      ]}
    >
      <BlurView
        intensity={isDark ? 38 : 54}
        tint={isDark ? 'dark' : 'light'}
        experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.navBg }]}
      />

      <View style={styles.row} onLayout={handleLayout}>
        {slot > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingHighlight,
              {
                width: indicatorWidth,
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

          return (
            <Pressable
              key={tab.id}
              onPress={() => handlePress(index, tab.id)}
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
    </View>
  );
};

const styles = StyleSheet.create({
  barOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 30,
  },
  row: {
    height: BOTTOM_NAV_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BAR_PADDING,
  },
  slidingHighlight: {
    position: 'absolute',
    left: 0,
    top: 7,
    bottom: 7,
    borderRadius: RADIUS.md,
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
