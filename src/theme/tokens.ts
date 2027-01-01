export interface ThemeColors {
  bg: string;
  bgTint: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentBorder: string;
  ctaBg: string;
  ctaText: string;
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
  bg: '#F6F8F7',
  bgTint: '#E8F5EE',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EEF3F0',
  border: '#E1E8E4',
  borderStrong: '#C8D6CE',
  ink: '#0C1712',
  inkSecondary: '#4D5E55',
  inkMuted: '#7E8F86',
  accent: '#008E48',
  accentPressed: '#086C3B',
  accentSoft: 'rgba(0, 142, 72, 0.10)',
  accentBorder: 'rgba(0, 142, 72, 0.26)',
  ctaBg: '#008E48',
  ctaText: '#FFFFFF',
  progressFill: '#16A34A',
  progressTrack: '#DCE8E1',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.10)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  success: '#008E48',
  successSoft: 'rgba(0, 142, 72, 0.10)',
  navBg: '#FFFFFF',
  navBorder: '#E1E8E4',
  navPill: '#E6F4ED',
  overlayBackdrop: 'rgba(12, 23, 18, 0.48)',
  badgeOverlay: 'rgba(12, 23, 18, 0.80)',
  badgeOverlayText: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  bg: '#0A0F0D',
  bgTint: '#0E1C15',
  surface: '#121916',
  surfaceElevated: '#17211C',
  surfaceMuted: '#1B2721',
  border: '#22312A',
  borderStrong: '#30453B',
  ink: '#F1F7F4',
  inkSecondary: '#94A99E',
  inkMuted: '#64796F',
  accent: '#22C55E',
  accentPressed: '#16A34A',
  accentSoft: 'rgba(34, 197, 94, 0.15)',
  accentBorder: 'rgba(34, 197, 94, 0.34)',
  ctaBg: '#16A34A',
  ctaText: '#FFFFFF',
  progressFill: '#22C55E',
  progressTrack: '#22312A',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.15)',
  navBg: '#0F1512',
  navBorder: '#1C2923',
  navPill: 'rgba(34, 197, 94, 0.16)',
  overlayBackdrop: 'rgba(0, 0, 0, 0.72)',
  badgeOverlay: 'rgba(10, 15, 13, 0.86)',
  badgeOverlayText: '#F1F7F4',
};

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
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
