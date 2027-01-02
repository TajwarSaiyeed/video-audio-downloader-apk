import { LinearGradient } from 'expo-linear-gradient';
import * as NativeSplash from 'expo-splash-screen';
import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useI18n } from '@/messages';
import { RADIUS, SPACE, softShadow } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const LOGO_CONTAINER_SIZE = 176;
const AURA_SIZE = 156;
const PEDESTAL_SIZE = 124;
const LOGO_SIZE = 84;
const RING_RADIUS = 84;
const RING_CENTER = LOGO_CONTAINER_SIZE / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const ARC_DASH = `${RING_CIRCUMFERENCE * 0.2}, ${RING_CIRCUMFERENCE}`;
const PROGRESS_WIDTH = 136;
const HOLD_MS = 1450;
const FADE_OUT_MS = 240;
const ORBIT_MS = 3200;
const AURA_BREATHE_MS = 1700;
const WAVE_HALF_CYCLE_MS = 680;
const NATIVE_HIDE_FALLBACK_MS = 500;

const WAVE_BAR_COUNT = 29;
const WAVE_CENTER = (WAVE_BAR_COUNT - 1) / 2;

const WAVE_BARS = Array.from({ length: WAVE_BAR_COUNT }, (_, index) => {
  const distNorm = Math.abs(index - WAVE_CENTER) / WAVE_CENTER;
  const bell = Math.cos(distNorm * Math.PI * 0.5) ** 1.6;
  const ripple = 0.84 + 0.16 * Math.cos((index - WAVE_CENTER) * 1.15);
  const height = Math.round(10 + 34 * bell * ripple);
  const opacity = 0.26 + 0.74 * bell;
  const group = index % 3;
  return { index, height, opacity, group };
});

interface SplashOverlayProps {
  onFinish: () => void;
}

export const SplashOverlay: React.FC<SplashOverlayProps> = ({ onFinish }) => {
  const { colors, isDark } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  const nativeHiddenRef = useRef(false);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const auraProgress = useRef(new Animated.Value(0)).current;
  const orbitProgress = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0)).current;
  const waveGroup0 = useRef(new Animated.Value(0)).current;
  const waveGroup1 = useRef(new Animated.Value(0)).current;
  const waveGroup2 = useRef(new Animated.Value(0)).current;

  const hideNative = useCallback(() => {
    if (nativeHiddenRef.current) return;
    nativeHiddenRef.current = true;
    void NativeSplash.hideAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(hideNative, NATIVE_HIDE_FALLBACK_MS);

    const auraLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraProgress, {
          toValue: 1,
          duration: AURA_BREATHE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(auraProgress, {
          toValue: 0,
          duration: AURA_BREATHE_MS,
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

    const makeWaveLoop = (value: Animated.Value, delayMs: number) =>
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.loop(
          Animated.sequence([
            Animated.timing(value, {
              toValue: 1,
              duration: WAVE_HALF_CYCLE_MS,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(value, {
              toValue: 0,
              duration: WAVE_HALF_CYCLE_MS,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ])
        ),
      ]);

    const waveLoop0 = makeWaveLoop(waveGroup0, 0);
    const waveLoop1 = makeWaveLoop(waveGroup1, 180);
    const waveLoop2 = makeWaveLoop(waveGroup2, 360);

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

    auraLoop.start();
    orbitLoop.start();
    waveLoop0.start();
    waveLoop1.start();
    waveLoop2.start();
    progressAnim.start();

    return () => {
      clearTimeout(fallbackTimer);
      clearTimeout(holdTimer);
      auraLoop.stop();
      orbitLoop.stop();
      waveLoop0.stop();
      waveLoop1.stop();
      waveLoop2.stop();
      progressAnim.stop();
      fadeAnim?.stop();
    };
  }, [
    auraProgress,
    barProgress,
    containerOpacity,
    hideNative,
    orbitProgress,
    waveGroup0,
    waveGroup1,
    waveGroup2,
  ]);

  const auraScale = auraProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.07],
  });
  const auraOpacity = auraProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.92],
  });
  const orbitRotate = orbitProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const barTranslateX = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-PROGRESS_WIDTH, 0],
  });

  const waveScales = [
    waveGroup0.interpolate({ inputRange: [0, 1], outputRange: [0.64, 1.08] }),
    waveGroup1.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1.12] }),
    waveGroup2.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.04] }),
  ];

  const canvasBg = isDark ? '#0B120F' : '#EEF6F0';
  const pedestalBg = isDark ? '#141E1A' : '#FFFFFF';
  const pedestalBorder = isDark ? 'rgba(34, 197, 94, 0.16)' : 'rgba(0, 142, 72, 0.08)';
  const auraColor = isDark ? 'rgba(34, 197, 94, 0.14)' : 'rgba(0, 142, 72, 0.10)';
  const waveColor = isDark ? '#22C55E' : '#008E48';
  const progressTrackBg = isDark ? 'rgba(34, 197, 94, 0.18)' : 'rgba(0, 142, 72, 0.14)';

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          backgroundColor: canvasBg,
          opacity: containerOpacity,
        },
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={
          isDark
            ? ['rgba(34, 197, 94, 0.12)', 'rgba(11, 18, 15, 0)', 'rgba(11, 18, 15, 0.4)']
            : ['rgba(0, 142, 72, 0.10)', 'rgba(238, 246, 240, 0)', 'rgba(255, 255, 255, 0.65)']
        }
        locations={[0, 0.5, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.hero}>
        <View style={styles.logoContainer}>
          <Animated.View
            style={[
              styles.aura,
              {
                backgroundColor: auraColor,
                opacity: auraOpacity,
                transform: [{ scale: auraScale }],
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
              strokeOpacity={isDark ? 0.16 : 0.12}
              strokeWidth={1.25}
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
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray={ARC_DASH}
                transform={`rotate(-90 ${RING_CENTER} ${RING_CENTER})`}
              />
            </Svg>
          </Animated.View>

          <View
            style={[
              styles.pedestal,
              softShadow(isDark, 'md'),
              {
                backgroundColor: pedestalBg,
                borderColor: pedestalBorder,
              },
            ]}
          >
            <Image
              source={require('../../assets/logo-transparent.png')}
              style={styles.logo}
              resizeMode="contain"
              fadeDuration={0}
              onLoadEnd={hideNative}
            />
          </View>
        </View>

        <AppText variant="display" weight="bold" forceLatin style={styles.brand}>
          VidSave
        </AppText>

        <AppText variant="body" weight="medium" tone="secondary" style={styles.tagline}>
          {t.splash.tagline}
        </AppText>

        <View style={styles.waveformRow} accessible={false}>
          {WAVE_BARS.map((bar) => (
            <Animated.View
              key={bar.index}
              style={[
                styles.waveBar,
                {
                  height: bar.height,
                  backgroundColor: waveColor,
                  opacity: bar.opacity,
                  transform: [{ scaleY: waveScales[bar.group] }],
                },
              ]}
            />
          ))}
        </View>

        <View
          style={[
            styles.statusPill,
            softShadow(isDark, 'sm'),
            {
              backgroundColor: pedestalBg,
              borderColor: pedestalBorder,
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: waveColor }]} />
          <AppText variant="meta" tone="secondary" forceLatin style={styles.engineLine}>
            {t.splash.engineLine}
          </AppText>
        </View>
      </View>

      <View
        style={[
          styles.footer,
          {
            bottom: Math.max(insets.bottom, SPACE.lg) + SPACE.xl,
          },
        ]}
      >
        <View style={[styles.progressTrack, { backgroundColor: progressTrackBg }]}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: waveColor,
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
  aura: {
    position: 'absolute',
    width: AURA_SIZE,
    height: AURA_SIZE,
    borderRadius: AURA_SIZE / 2,
  },
  svgLayer: {
    ...StyleSheet.absoluteFill,
  },
  pedestal: {
    width: PEDESTAL_SIZE,
    height: PEDESTAL_SIZE,
    borderRadius: PEDESTAL_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  brand: {
    marginTop: SPACE.lg,
    letterSpacing: -0.6,
  },
  tagline: {
    marginTop: SPACE.sm,
    textAlign: 'center',
  },
  waveformRow: {
    marginTop: SPACE.lg,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  waveBar: {
    width: 3,
    borderRadius: RADIUS.pill,
  },
  statusPill: {
    marginTop: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
  },
  engineLine: {
    textAlign: 'center',
    letterSpacing: 0.15,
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
