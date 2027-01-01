import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigationStore } from '@/store/use-navigation-store';
import { RADIUS, SPACE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';

export const ToastBanner: React.FC = () => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useNavigationStore((s) => s.toast);
  const clearToast = useNavigationStore((s) => s.clearToast);

  if (!toast) return null;

  const iconColor =
    toast.tone === 'success'
      ? colors.success
      : toast.tone === 'error'
        ? colors.danger
        : colors.accent;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { top: Math.max(insets.top, SPACE.md) + 8 }]}
    >
      <Pressable
        onPress={clearToast}
        style={[
          styles.pill,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.borderStrong,
          },
        ]}
      >
        {toast.tone === 'success' && <CheckCircle2 size={16} color={iconColor} strokeWidth={2.2} />}
        {toast.tone === 'error' && <AlertCircle size={16} color={iconColor} strokeWidth={2.2} />}
        {toast.tone === 'neutral' && <Info size={16} color={iconColor} strokeWidth={2.2} />}
        <AppText variant="meta" weight="medium" numberOfLines={2} style={styles.text}>
          {toast.text}
        </AppText>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: SPACE.md,
    right: SPACE.md,
    zIndex: 99,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  text: {
    flexShrink: 1,
  },
});
