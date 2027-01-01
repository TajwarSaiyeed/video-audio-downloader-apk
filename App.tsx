import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import YtDlpBridge, {
  addDownloadProgressListener,
  addSharedUrlListener,
} from '@modules/ytdlp-bridge';
import { useFonts } from 'expo-font';
import * as NativeSplash from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import type React from 'react';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomNav } from '@/components/BottomNav';
import { OfflineAudioBar } from '@/components/OfflineAudioBar';
import { OfflineVideoModal } from '@/components/OfflineVideoModal';
import { ToastBanner } from '@/components/ToastBanner';
import { DownloadsScreen } from '@/screens/DownloadsScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useDownloadsStore } from '@/store/use-downloads-store';
import { useNavigationStore } from '@/store/use-navigation-store';
import { usePlayerStore } from '@/store/use-player-store';
import { useSettingsStore } from '@/store/use-settings-store';
import { useTheme } from '@/theme/use-theme';

const AppShell: React.FC = () => {
  const { colors, isDark } = useTheme();
  const activeTab = useNavigationStore((s) => s.activeTab);
  const setTab = useNavigationStore((s) => s.setTab);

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
      if (useNavigationStore.getState().activeTab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [setTab]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.stage}>
        {activeTab === 'home' && <HomeScreen />}
        {activeTab === 'downloads' && <DownloadsScreen />}
        {activeTab === 'settings' && <SettingsScreen />}
      </View>
      <OfflineAudioBar />
      <BottomNav />
      <OfflineVideoModal />
      <ToastBanner />
    </View>
  );
};

export default function App() {
  const settingsReady = useSettingsStore((s) => s.ready);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    void useSettingsStore.getState().load();
    void useDownloadsStore.getState().load();
    void useDownloadsStore.getState().initEngine();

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
      progressSub?.remove();
      shareSub?.remove();
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded && settingsReady) {
      void NativeSplash.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, settingsReady]);

  if (!fontsLoaded || !settingsReady) {
    return <View style={styles.bootFallback} />;
  }

  return (
    <SafeAreaProvider>
      <AppShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  stage: {
    flex: 1,
  },
  bootFallback: {
    flex: 1,
    backgroundColor: '#0A0F0D',
  },
});
