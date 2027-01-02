import type React from 'react';
import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useSettingsStore } from '@/store/use-settings-store';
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
  forceLatin?: boolean;
}

const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;

function containsBengali(node: React.ReactNode): boolean {
  if (typeof node === 'string' || typeof node === 'number') {
    return BENGALI_CHAR_RE.test(String(node));
  }
  if (Array.isArray(node)) {
    return node.some(containsBengali);
  }
  return false;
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
  forceLatin = false,
  style,
  children,
  ...rest
}) => {
  const { colors } = useTheme();
  const language = useSettingsStore((s) => s.language);
  const useBanglaFont = language === 'bn' && !forceLatin && containsBengali(children);

  const colorMap: Record<TextTone, string> = {
    primary: colors.ink,
    secondary: colors.inkSecondary,
    muted: colors.inkMuted,
    accent: colors.accent,
    danger: colors.danger,
    success: colors.success,
    inverse: colors.ctaText,
  };

  const metrics = VARIANT_METRICS[variant];
  const fontFamily = useBanglaFont
    ? weight === 'bold' || weight === 'semiBold'
      ? 'Bornomala-Bold'
      : 'Bornomala-Regular'
    : WEIGHT_FONT[weight];

  const base: TextStyle = {
    ...metrics,
    lineHeight: useBanglaFont ? metrics.lineHeight + 3 : metrics.lineHeight,
    fontFamily,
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
