import { useCallback, useMemo } from 'react';
import { useSettingsStore } from '@/store/use-settings-store';
import { ar } from './ar';
import { bn } from './bn';
import { en } from './en';
import { hi } from './hi';
import { type AppLanguage, LANGUAGE_OPTIONS, type Messages } from './types';

export { type AppLanguage, LANGUAGE_OPTIONS, type Messages };

const DICTIONARIES: Record<AppLanguage, Messages> = {
  en,
  bn,
  hi,
  ar,
};

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function getMessages(language: AppLanguage): Messages {
  return DICTIONARIES[language] ?? en;
}

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

/** Localizes digits to Bengali numerals when language is 'bn' (matching siraatul-mustaqim-app). */
export function localizeDigits(value: string | number, language: AppLanguage): string {
  const str = String(value);
  if (language !== 'bn') return str;
  return str.replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)]);
}

export function useI18n() {
  const language = useSettingsStore((s) => s.language);
  const t = DICTIONARIES[language] ?? en;
  const num = useCallback((value: string | number) => localizeDigits(value, language), [language]);
  return useMemo(() => ({ language, t, num }), [language, t, num]);
}
