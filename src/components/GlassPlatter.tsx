import { BlurView } from 'expo-blur';
import type React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { RADIUS, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useBlurTarget } from './BlurTargetContext';

interface GlassPlatterProps {
  children: React.ReactNode;
  radius?: number;
  intensity?: number;
  tone?: 'auto' | 'dark';
  style?: ViewStyle | ViewStyle[];
  contentStyle?: ViewStyle | ViewStyle[];
}

/**
 * Crisp Liquid Glass surface using Expo SDK 58's BlurTargetView API on Android
 * (zero deprecation or fallback warnings) with soft diffused shadows and specular rim.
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
  const blurTarget = useBlurTarget();
  const darkSurface = tone === 'dark' || isDark;
  const blurIntensity = intensity ?? (darkSurface ? 32 : 44);

  const surfaceTint = darkSurface ? 'rgba(16, 25, 21, 0.78)' : 'rgba(255, 255, 255, 0.80)';
  const rimBorder = darkSurface ? 'rgba(255, 255, 255, 0.12)' : 'rgba(13, 21, 18, 0.07)';
  const topHighlight = darkSurface ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.94)';

  const canUseAndroidBlur = Platform.OS === 'android' && blurTarget !== null;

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
      {Platform.OS === 'ios' || canUseAndroidBlur ? (
        <BlurView
          intensity={blurIntensity}
          tint={darkSurface ? 'dark' : 'light'}
          blurTarget={canUseAndroidBlur ? blurTarget : undefined}
          blurMethod={canUseAndroidBlur ? 'dimezisBlurViewSdk31Plus' : undefined}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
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
