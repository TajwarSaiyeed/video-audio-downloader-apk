import type React from 'react';
import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { FONTS, TYPE } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type TextVariant = 'display' | 'title' | 'body' | 'meta';
export type TextWeight = 'regular' | 'medium' | 'semiBold' | 'bold';
export type TextTone =
  'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'success' | 'inverse';

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  weight?: TextWeight;
  tone?: TextTone;
  tabular?: boolean;
}

const VARIANT_METRICS: Record<
  TextVariant,
  { fontSize: number; lineHeight: number; letterSpacing?: number }
> = {
  display: { fontSize: TYPE.display, lineHeight: 34, letterSpacing: -0.6 },
  title: { fontSize: TYPE.title, lineHeight: 23, letterSpacing: -0.2 },
  body: { fontSize: TYPE.body, lineHeight: 21 },
  meta: { fontSize: TYPE.meta, lineHeight: 18 },
};

const WEIGHT_FONT: Record<TextWeight, string> = {
  regular: FONTS.regular,
  medium: FONTS.medium,
  semiBold: FONTS.semiBold,
  bold: FONTS.bold,
};

export const AppText: React.FC<AppTextProps> = ({
  variant = 'body',
  weight = 'regular',
  tone = 'primary',
  tabular = false,
  style,
  children,
  ...rest
}) => {
  const { colors } = useTheme();

  const colorMap: Record<TextTone, string> = {
    primary: colors.ink,
    secondary: colors.inkSecondary,
    muted: colors.inkMuted,
    accent: colors.accent,
    danger: colors.danger,
    success: colors.success,
    inverse: colors.ctaText,
  };

  const base: TextStyle = {
    ...VARIANT_METRICS[variant],
    fontFamily: WEIGHT_FONT[weight],
    color: colorMap[tone],
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
    ...(tabular ? { fontVariant: ['tabular-nums'] } : null),
  };

  return (
    <RNText textBreakStrategy="simple" {...rest} style={[base, style]}>
      {children}
    </RNText>
  );
};
