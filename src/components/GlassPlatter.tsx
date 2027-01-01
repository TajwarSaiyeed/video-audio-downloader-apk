import { BlurView } from 'expo-blur';
import type React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/use-theme';

interface GlassPlatterProps {
  children: React.ReactNode;
  radius?: number;
  intensity?: number;
  style?: ViewStyle | ViewStyle[];
  contentStyle?: ViewStyle | ViewStyle[];
}

/**
 * Z1/Z3 Liquid Glass surface with concentric-ready radius, directional specular rim,
 * and WCAG-safe translucent fill across Light and Dark modes.
 */
export const GlassPlatter: React.FC<GlassPlatterProps> = ({
  children,
  radius = 28,
  intensity,
  style,
  contentStyle,
}) => {
  const { isDark } = useTheme();
  const blurIntensity = intensity ?? (isDark ? 34 : 48);

  const surfaceTint = isDark ? 'rgba(17, 25, 21, 0.76)' : 'rgba(255, 255, 255, 0.78)';
  const rimBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.88)';
  const topHighlight = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.95)';

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius: radius,
          borderColor: rimBorder,
          shadowColor: isDark ? '#000000' : '#0C1712',
          shadowOpacity: isDark ? 0.36 : 0.08,
        },
        style,
      ]}
    >
      <BlurView
        intensity={blurIntensity}
        tint={isDark ? 'dark' : 'light'}
        experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: surfaceTint, borderRadius: radius }]}
      />
      <View pointerEvents="none" style={[styles.specularTop, { backgroundColor: topHighlight }]} />
      <View style={contentStyle}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 6,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
  },
});
