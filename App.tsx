import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import YtDlpBridge, {
  addDownloadProgressListener,
  addSharedUrlListener,
} from '@modules/ytdlp-bridge';
import { BlurTargetView } from 'expo-blur';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BlurTargetProvider } from '@/components/BlurTargetContext';
import { APP_TABS, BottomNav } from '@/components/BottomNav';
import { ExitConfirmDialog } from '@/components/ExitConfirmDialog';
import { OfflineAudioBar } from '@/components/OfflineAudioBar';
import { OfflineVideoModal } from '@/components/OfflineVideoModal';
import { SplashOverlay } from '@/components/SplashOverlay';
import { ToastBanner } from '@/components/ToastBanner';
import { DownloadsScreen } from '@/screens/DownloadsScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import {
  requestNotificationPermissionOnce,
  requestStoragePermissionOnce,
} from '@/services/ytdlp-service';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { usePlayerStore } from '@/store/use-player-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { useUpdateStore } from '@/store/use-update-store';
import { useTheme } from '@/theme/use-theme';

const AppShell: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const activeTab = useNavigationStore((s) => s.activeTab);
  const setTab = useNavigationStore((s) => s.setTab);

  const blurTargetRef = useRef<React.ComponentRef<typeof View>>(null);
  const pagerRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const currentIndexRef = useRef(0);

  const pageWidth = Math.max(width, 1);
  const scrollProgress = useMemo(() => Animated.divide(scrollX, pageWidth), [scrollX, pageWidth]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(APP_TABS.length - 1, index));
      currentIndexRef.current = clamped;
      const nextTab = APP_TABS[clamped].id;
      if (useNavigationStore.getState().activeTab !== nextTab) {
        setTab(nextTab);
      }
      pagerRef.current?.scrollTo({ x: clamped * pageWidth, y: 0, animated: true });
    },
    [pageWidth, setTab]
  );

  useEffect(() => {
    const targetIdx = APP_TABS.findIndex((t) => t.id === activeTab);
    if (targetIdx >= 0 && targetIdx !== currentIndexRef.current) {
      currentIndexRef.current = targetIdx;
      pagerRef.current?.scrollTo({ x: targetIdx * pageWidth, y: 0, animated: true });
    }
  }, [activeTab, pageWidth]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
  }, [colors.bg]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const player = usePlayerStore.getState();
      if (player.activeVideo) {
        player.closeVideo();
        return true;
      }

      const nav = useNavigationStore.getState();
      if (nav.exitDialogOpen) {
        // Handled by ExitConfirmDialog's double-back listener
        return true;
      }

      if (nav.activeTab !== 'home') {
        nav.triggerScrollTop('home');
        scrollToIndex(0);
        return true;
      }

      if (nav.homeScrollY > 36) {
        nav.triggerScrollTop('home');
        return true;
      }

      nav.setExitDialogOpen(true);
      return true;
    });
    return () => sub.remove();
  }, [scrollToIndex]);

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const settledIndex = Math.round(offsetX / pageWidth);
      const clamped = Math.max(0, Math.min(APP_TABS.length - 1, settledIndex));
      currentIndexRef.current = clamped;
      const settledTab = APP_TABS[clamped].id;
      if (useNavigationStore.getState().activeTab !== settledTab) {
        setTab(settledTab);
      }
    },
    [pageWidth, setTab]
  );

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX]
  );

  return (
    <BlurTargetProvider value={blurTargetRef}>
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        <BlurTargetView ref={blurTargetRef} style={styles.pager}>
          <Animated.ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            bounces={false}
            overScrollMode="never"
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onScroll}
            onMomentumScrollEnd={handleMomentumEnd}
            keyboardShouldPersistTaps="handled"
            style={styles.pager}
          >
            <View style={[styles.page, { width: pageWidth }]}>
              <HomeScreen />
            </View>
            <View style={[styles.page, { width: pageWidth }]}>
              <DownloadsScreen />
            </View>
            <View style={[styles.page, { width: pageWidth }]}>
              <SettingsScreen />
            </View>
          </Animated.ScrollView>
        </BlurTargetView>

        <OfflineAudioBar />
        <BottomNav scrollProgress={scrollProgress} onSelectIndex={scrollToIndex} />
        <OfflineVideoModal />
        <ExitConfirmDialog />
        <ToastBanner />
      </View>
    </BlurTargetProvider>
  );
};

export default function App() {
  const settingsReady = useSettingsStore((s) => s.ready);
  const storagePermCheckedRef = useRef(false);
  const [showSplash, setShowSplash] = useState(true);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    'Bornomala-Regular': require('./assets/fonts/Bornomala-Regular.ttf'),
    'Bornomala-Bold': require('./assets/fonts/Bornomala-Bold.ttf'),
  });

  useEffect(() => {
    void useSettingsStore.getState().load();
    void useDownloadsStore
      .getState()
      .load()
      .then(() => useDownloadsStore.getState().syncQuickDownloads());
    void useDownloadsStore.getState().initEngine();

    const engineRefreshTimer = setTimeout(() => {
      void useDownloadsStore.getState().refreshEngineStatus();
    }, 8000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void useDownloadsStore.getState().syncQuickDownloads();
        void useDownloadsStore.getState().refreshEngineStatus();
      }
    });

    const progressSub = addDownloadProgressListener((event) => {
      useDownloadsStore.getState().handleProgressEvent(event);
    });

    const shareSub = addSharedUrlListener((event) => {
      if (event.url) {
        useNavigationStore.getState().setPendingSharedUrl(event.url);
      }
    });

    if (YtDlpBridge) {
      void YtDlpBridge.getInitialSharedUrl()
        .then((url) => {
          if (url) {
            useNavigationStore.getState().setPendingSharedUrl(url);
          }
        })
        .catch(() => undefined);
    }

    return () => {
      clearTimeout(engineRefreshTimer);
      appStateSub.remove();
      progressSub?.remove();
      shareSub?.remove();
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded && settingsReady && !showSplash) {
      if (Platform.OS === 'android' && !storagePermCheckedRef.current) {
        storagePermCheckedRef.current = true;
        if (useSettingsStore.getState().autoSaveToGallery) {
          void requestStoragePermissionOnce()
            .then(() => requestNotificationPermissionOnce())
            .catch(() => undefined);
        } else {
          void requestNotificationPermissionOnce().catch(() => undefined);
        }
      }
      void useUpdateStore.getState().checkForUpdate(false);
    }
  }, [fontsLoaded, settingsReady, showSplash]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  if (!fontsLoaded || !settingsReady) {
    return <View style={styles.bootFallback} />;
  }

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <AppShell />
        {showSplash && <SplashOverlay onFinish={handleSplashFinish} />}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  bootFallback: {
    flex: 1,
    backgroundColor: '#0B0E0D',
  },
});
