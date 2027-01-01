import * as Haptics from 'expo-haptics';
import { LogOut } from 'lucide-react-native';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  type LayoutChangeEvent,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { interpolate, useI18n } from '@/messages';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';

const ENTER_EASING = Easing.bezier(0.2, 0, 0, 1);
const EXIT_EASING = Easing.inOut(Easing.cubic);

/**
 * Calm slide-up exit drawer modeled after siraatul-mustaqim-app's ExitConfirmDialog.
 * Supports double-back to exit immediately, swipe-down to dismiss, and Light/Dark themes.
 */
export const ExitConfirmDialog: React.FC = () => {
  const { colors } = useTheme();
  const { t, num } = useI18n();
  const insets = useSafeAreaInsets();
  const isOpen = useNavigationStore((s) => s.exitDialogOpen);
  const setOpen = useNavigationStore((s) => s.setExitDialogOpen);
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

  const progress = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const isClosing = useRef(false);
  const [sheetHeight, setSheetHeight] = useState(300);

  const close = useCallback(() => {
    if (isClosing.current) return;
    isClosing.current = true;
    Animated.timing(progress, {
      toValue: 0,
      duration: 210,
      easing: EXIT_EASING,
      useNativeDriver: true,
    }).start(() => {
      dragY.setValue(0);
      isClosing.current = false;
      setOpen(false);
    });
  }, [progress, dragY, setOpen]);

  const handleExit = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setOpen(false);
    BackHandler.exitApp();
  }, [setOpen]);

  useEffect(() => {
    if (!isOpen) return;
    isClosing.current = false;
    dragY.setValue(0);
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: ENTER_EASING,
      useNativeDriver: true,
    }).start();
  }, [isOpen, progress, dragY]);

  // Pressing Back a second time while the exit drawer is open exits immediately (double-back)
  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleExit();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, handleExit]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        !isClosing.current && g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onMoveShouldSetPanResponder: (_, g) =>
        !isClosing.current && g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragY.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        dragY.setValue(Math.max(g.dy, 0));
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.9) {
          close();
        } else {
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 70,
            friction: 12,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 70,
          friction: 12,
        }).start();
      },
    })
  ).current;

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - sheetHeight) > 1) {
      setSheetHeight(h);
    }
  };

  if (!isOpen) return null;

  const translateY = Animated.add(
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [sheetHeight, 0],
    }),
    dragY
  );

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={handleExit}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[styles.backdrop, { backgroundColor: colors.overlayBackdrop, opacity: progress }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>

        <Animated.View
          onLayout={handleLayout}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(20, insets.bottom + 12),
              transform: [{ translateY }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

          <View style={[styles.iconCircle, { backgroundColor: colors.dangerSoft }]}>
            <LogOut size={22} color={colors.danger} strokeWidth={2} />
          </View>

          <AppText variant="title" weight="bold" numberOfLines={1} style={styles.title}>
            {t.exit.title}
          </AppText>

          <AppText variant="body" tone="secondary" style={styles.message}>
            {activeCount > 0
              ? interpolate(t.exit.activeMessage, { count: num(activeCount) })
              : t.exit.idleMessage}
          </AppText>

          <View style={styles.buttonRow}>
            <Pressable
              onPress={close}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: colors.surfaceMuted,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <AppText variant="body" weight="semiBold" tone="primary" numberOfLines={1}>
                {t.exit.stay}
              </AppText>
            </Pressable>

            <Pressable
              onPress={handleExit}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: colors.danger,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <AppText variant="body" weight="semiBold" tone="inverse" numberOfLines={1}>
                {t.exit.exit}
              </AppText>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl + 4,
    borderTopRightRadius: RADIUS.xl + 4,
    borderTopWidth: 1,
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.sm + 4,
    alignItems: 'center',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: SPACE.md + 4,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.md,
  },
  title: {
    textAlign: 'center',
    marginBottom: SPACE.sm,
  },
  message: {
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: SPACE.lg,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACE.sm + 4,
    width: '100%',
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
