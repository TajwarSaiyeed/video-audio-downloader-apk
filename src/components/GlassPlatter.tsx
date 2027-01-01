import { BlurView } from 'expo-blur';
import type React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { RADIUS, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

interface GlassPlatterProps {
  children: React.ReactNode;
  radius?: number;
  intensity?: number;
  tone?: 'auto' | 'dark';
  style?: ViewStyle | ViewStyle[];
  contentStyle?: ViewStyle | ViewStyle[];
}

/**
 * Crisp architectural frosted glass surface with soft diffused shadow
 * and delicate 1px specular top rim.
 */
export const GlassPlatter: React.FC<GlassPlatterProps> = ({
  children,
  radius = RADIUS.xl,
  intensity,
  tone = 'auto',
  style,
  contentStyle,
}) => {
  const { isDark } = useTheme();
  const darkSurface = tone === 'dark' || isDark;
  const blurIntensity = intensity ?? (darkSurface ? 32 : 44);

  const surfaceTint = darkSurface ? 'rgba(16, 25, 21, 0.80)' : 'rgba(255, 255, 255, 0.84)';
  const rimBorder = darkSurface ? 'rgba(255, 255, 255, 0.11)' : 'rgba(13, 21, 18, 0.06)';
  const topHighlight = darkSurface ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.92)';

  return (
    <View
      style={[
        styles.outer,
        softShadow(isDark, 'md'),
        {
          borderRadius: radius,
          borderColor: rimBorder,
        },
        style,
      ]}
    >
      <BlurView
        intensity={blurIntensity}
        tint={darkSurface ? 'dark' : 'light'}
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
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
});
