import type { Ionicons } from '@expo/vector-icons';
import type { TranslationKey } from '@/i18n';
import type { Gender } from './types';

type IconName = keyof typeof Ionicons.glyphMap;

export interface GenderOption {
  value: Gender;
  labelKey: TranslationKey;
  icon: IconName;
}

/**
 * Profilde seçilebilen tüm cinsiyetler. Görünürlük kuralı yalnızca 'female'
 * ve 'male' seçimlerini ikili eşleştirmeye dahil eder; diğer tüm kimlikler
 * herkesi görür ve herkese görünür.
 */
export const GENDER_OPTIONS: GenderOption[] = [
  { value: 'male', labelKey: 'gender.male', icon: 'male' },
  { value: 'female', labelKey: 'gender.female', icon: 'female' },
  { value: 'gay', labelKey: 'gender.gay', icon: 'heart-outline' },
  { value: 'lesbian', labelKey: 'gender.lesbian', icon: 'heart-outline' },
  { value: 'bisexual', labelKey: 'gender.bisexual', icon: 'contrast-outline' },
  { value: 'trans_woman', labelKey: 'gender.transWoman', icon: 'transgender-outline' },
  { value: 'trans_man', labelKey: 'gender.transMan', icon: 'transgender-outline' },
  { value: 'non_binary', labelKey: 'gender.nonBinary', icon: 'contrast-outline' },
  { value: 'other', labelKey: 'gender.other', icon: 'ellipse-outline' },
  { value: 'prefer_not_to_say', labelKey: 'gender.preferNotToSay', icon: 'help-circle-outline' },
];

export function genderOption(value: Gender | string | null | undefined): GenderOption | null {
  if (!value) return null;
  return GENDER_OPTIONS.find((option) => option.value === value) ?? null;
}
