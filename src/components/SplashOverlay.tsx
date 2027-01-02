import * as NativeSplash from 'expo-splash-screen';
import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useI18n } from '@/messages';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const LOGO_CONTAINER_SIZE = 176;
const HALO_SIZE = 148;
const LOGO_SIZE = 96;
const RING_RADIUS = 84;
const RING_CENTER = LOGO_CONTAINER_SIZE / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const ARC_DASH = `${RING_CIRCUMFERENCE * 0.22}, ${RING_CIRCUMFERENCE}`;
const PROGRESS_WIDTH = 136;
const HOLD_MS = 1400;
const FADE_OUT_MS = 240;
const ORBIT_MS = 2400;
const HALO_BREATHE_MS = 1500;
const NATIVE_HIDE_FALLBACK_MS = 500;

interface SplashOverlayProps {
  onFinish: () => void;
}

export const SplashOverlay: React.FC<SplashOverlayProps> = ({ onFinish }) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  const nativeHiddenRef = useRef(false);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const haloProgress = useRef(new Animated.Value(0)).current;
  const orbitProgress = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0)).current;

  const hideNative = useCallback(() => {
    if (nativeHiddenRef.current) return;
    nativeHiddenRef.current = true;
    void NativeSplash.hideAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(hideNative, NATIVE_HIDE_FALLBACK_MS);

    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloProgress, {
          toValue: 1,
          duration: HALO_BREATHE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(haloProgress, {
          toValue: 0,
          duration: HALO_BREATHE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const orbitLoop = Animated.loop(
      Animated.timing(orbitProgress, {
        toValue: 1,
        duration: ORBIT_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const progressAnim = Animated.timing(barProgress, {
      toValue: 1,
      duration: HOLD_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    let fadeAnim: Animated.CompositeAnimation | null = null;
    const holdTimer = setTimeout(() => {
      fadeAnim = Animated.timing(containerOpacity, {
        toValue: 0,
        duration: FADE_OUT_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      fadeAnim.start(({ finished }) => {
        if (finished && !finishedRef.current) {
          finishedRef.current = true;
          onFinishRef.current();
        }
      });
    }, HOLD_MS);

    haloLoop.start();
    orbitLoop.start();
    progressAnim.start();

    return () => {
      clearTimeout(fallbackTimer);
      clearTimeout(holdTimer);
      haloLoop.stop();
      orbitLoop.stop();
      progressAnim.stop();
      fadeAnim?.stop();
    };
  }, [barProgress, containerOpacity, haloProgress, hideNative, orbitProgress]);

  const haloScale = haloProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.05],
  });
  const haloOpacity = haloProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0.78],
  });
  const orbitRotate = orbitProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const barTranslateX = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-PROGRESS_WIDTH, 0],
  });

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          backgroundColor: colors.bg,
          opacity: containerOpacity,
        },
      ]}
    >
      <View style={styles.hero}>
        <View style={styles.logoContainer}>
          <Animated.View
            style={[
              styles.halo,
              {
                backgroundColor: colors.accentSoft,
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />

          <Svg
            width={LOGO_CONTAINER_SIZE}
            height={LOGO_CONTAINER_SIZE}
            style={styles.svgLayer}
            pointerEvents="none"
          >
            <Circle
              cx={RING_CENTER}
              cy={RING_CENTER}
              r={RING_RADIUS}
              fill="none"
              stroke={colors.accent}
              strokeOpacity={0.14}
              strokeWidth={1.5}
            />
          </Svg>

          <Animated.View
            pointerEvents="none"
            style={[styles.svgLayer, { transform: [{ rotate: orbitRotate }] }]}
          >
            <Svg width={LOGO_CONTAINER_SIZE} height={LOGO_CONTAINER_SIZE}>
              <Circle
                cx={RING_CENTER}
                cy={RING_CENTER}
                r={RING_RADIUS}
                fill="none"
                stroke={colors.accent}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={ARC_DASH}
                transform={`rotate(-90 ${RING_CENTER} ${RING_CENTER})`}
              />
            </Svg>
          </Animated.View>

          <Image
            source={require('../../assets/logo-transparent.png')}
            style={styles.logo}
            resizeMode="contain"
            fadeDuration={0}
            onLoadEnd={hideNative}
          />
        </View>

        <AppText variant="display" weight="bold" forceLatin style={styles.brand}>
          VidSave
        </AppText>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          <View style={[styles.dividerDot, { backgroundColor: colors.accent }]} />
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        </View>

        <AppText variant="body" weight="medium" tone="secondary" style={styles.tagline}>
          {t.splash.tagline}
        </AppText>

        <AppText variant="meta" tone="muted" forceLatin style={styles.engineLine}>
          {t.splash.engineLine}
        </AppText>
      </View>

      <View
        style={[
          styles.footer,
          {
            bottom: Math.max(insets.bottom, SPACE.lg) + SPACE.xl,
          },
        ]}
      >
        <View style={[styles.progressTrack, { backgroundColor: colors.accentSoft }]}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.accent,
                transform: [{ translateX: barTranslateX }],
              },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
  },
  logoContainer: {
    width: LOGO_CONTAINER_SIZE,
    height: LOGO_CONTAINER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: HALO_SIZE,
    height: HALO_SIZE,
    borderRadius: HALO_SIZE / 2,
  },
  svgLayer: {
    ...StyleSheet.absoluteFill,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  brand: {
    marginTop: SPACE.lg,
    letterSpacing: -0.6,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginVertical: SPACE.md,
  },
  dividerLine: {
    width: 40,
    height: StyleSheet.hairlineWidth * 2,
  },
  dividerDot: {
    width: 5,
    height: 5,
    borderRadius: RADIUS.pill,
  },
  tagline: {
    textAlign: 'center',
  },
  engineLine: {
    marginTop: SPACE.xs,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  progressTrack: {
    width: PROGRESS_WIDTH,
    height: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  progressFill: {
    width: PROGRESS_WIDTH,
    height: 3,
    borderRadius: RADIUS.pill,
  },
});
