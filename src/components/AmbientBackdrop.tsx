import type React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/use-theme';

/**
 * Dual-tone directional ambient light blooms positioned behind Z1 Liquid Glass platters.
 * Derived strictly from the VidSave emerald brand palette — zero purple/neon slop.
 */
export const AmbientBackdrop: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Svg width="100%" height="360" viewBox="0 0 400 360" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="bloom_primary" cx="18%" cy="14%" r="58%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#16A34A' : '#008E48'}
              stopOpacity={isDark ? '0.24' : '0.13'}
            />
            <Stop offset="100%" stopColor={isDark ? '#0A0F0D' : '#F6F8F7'} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bloom_secondary" cx="88%" cy="32%" r="52%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#0D9488' : '#10B981'}
              stopOpacity={isDark ? '0.18' : '0.09'}
            />
            <Stop offset="100%" stopColor={isDark ? '#0A0F0D' : '#F6F8F7'} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="400" height="360" fill="url(#bloom_primary)" />
        <Rect width="400" height="360" fill="url(#bloom_secondary)" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 360,
  },
});
