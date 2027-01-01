import type { ViewStyle } from 'react-native';

export interface ThemeColors {
  bg: string;
  bgTint: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  hairline: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentBorder: string;
  ctaBg: string;
  ctaText: string;
  heroCardBg: string;
  heroCardBgAlt: string;
  heroCardBorder: string;
  heroInputBg: string;
  heroInputBorder: string;
  progressFill: string;
  progressTrack: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  navBg: string;
  navBorder: string;
  navPill: string;
  overlayBackdrop: string;
  badgeOverlay: string;
  badgeOverlayText: string;
}

export const LIGHT_COLORS: ThemeColors = {
  bg: '#FFFFFF',
  bgTint: '#F4F8F6',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F3F6F4',
  border: '#E6ECE9',
  borderStrong: '#CFD9D4',
  hairline: '#EEF2F0',
  ink: '#0D1512',
  inkSecondary: '#55635C',
  inkMuted: '#88968F',
  accent: '#008E48',
  accentPressed: '#086C3B',
  accentSoft: '#E9F6EF',
  accentBorder: 'rgba(0, 142, 72, 0.28)',
  ctaBg: '#008E48',
  ctaText: '#FFFFFF',
  heroCardBg: '#101815',
  heroCardBgAlt: '#152820',
  heroCardBorder: 'rgba(255, 255, 255, 0.12)',
  heroInputBg: 'rgba(255, 255, 255, 0.09)',
  heroInputBorder: 'rgba(255, 255, 255, 0.16)',
  progressFill: '#008E48',
  progressTrack: '#E3ECE7',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.10)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  success: '#008E48',
  successSoft: '#E9F6EF',
  navBg: 'rgba(255, 255, 255, 0.86)',
  navBorder: '#E9EFEC',
  navPill: '#EDF5F0',
  overlayBackdrop: 'rgba(12, 21, 17, 0.44)',
  badgeOverlay: 'rgba(12, 21, 17, 0.78)',
  badgeOverlayText: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  bg: '#0B0E0D',
  bgTint: '#0F1814',
  surface: '#121816',
  surfaceElevated: '#17201C',
  surfaceMuted: '#1A231F',
  border: '#212D28',
  borderStrong: '#2E3F37',
  hairline: '#1B2520',
  ink: '#F2F7F4',
  inkSecondary: '#94A69D',
  inkMuted: '#65786E',
  accent: '#22C55E',
  accentPressed: '#16A34A',
  accentSoft: 'rgba(34, 197, 94, 0.14)',
  accentBorder: 'rgba(34, 197, 94, 0.34)',
  ctaBg: '#16A34A',
  ctaText: '#FFFFFF',
  heroCardBg: '#121D18',
  heroCardBgAlt: '#172E23',
  heroCardBorder: 'rgba(255, 255, 255, 0.11)',
  heroInputBg: 'rgba(255, 255, 255, 0.07)',
  heroInputBorder: 'rgba(255, 255, 255, 0.13)',
  progressFill: '#22C55E',
  progressTrack: '#212D28',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.14)',
  navBg: 'rgba(14, 19, 17, 0.84)',
  navBorder: '#1D2823',
  navPill: 'rgba(34, 197, 94, 0.14)',
  overlayBackdrop: 'rgba(0, 0, 0, 0.70)',
  badgeOverlay: 'rgba(11, 14, 13, 0.86)',
  badgeOverlayText: '#F2F7F4',
};

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/** Crisp architectural radii (inspired by clean fintech card geometry — no overly curved bubbles). */
export const RADIUS = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 14,
  xl: 16,
  pill: 999,
} as const;

export const TYPE = {
  display: 28,
  title: 17,
  body: 15,
  meta: 13,
} as const;

export const FONTS = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export function softShadow(isDark: boolean, level: 'sm' | 'md' = 'sm'): ViewStyle {
  if (level === 'md') {
    return {
      shadowColor: isDark ? '#000000' : '#0B1712',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.36 : 0.09,
      shadowRadius: 24,
      elevation: isDark ? 6 : 4,
    };
  }
  return {
    shadowColor: isDark ? '#000000' : '#0B1712',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isDark ? 0.24 : 0.05,
    shadowRadius: 12,
    elevation: isDark ? 3 : 2,
  };
}
