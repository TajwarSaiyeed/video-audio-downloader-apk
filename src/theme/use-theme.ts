import { useColorScheme } from 'react-native';
import { useSettingsStore } from '@/store/use-settings-store';
import { DARK_COLORS, LIGHT_COLORS, type ThemeColors } from './tokens';

export interface ActiveTheme {
  colors: ThemeColors;
  isDark: boolean;
  preference: 'light' | 'dark' | 'system';
}

export function useTheme(): ActiveTheme {
  const systemScheme = useColorScheme();
  const preference = useSettingsStore((s) => s.themeMode);
  const isDark = preference === 'dark' || (preference === 'system' && systemScheme === 'dark');

  return {
    colors: isDark ? DARK_COLORS : LIGHT_COLORS,
    isDark,
    preference,
  };
}
