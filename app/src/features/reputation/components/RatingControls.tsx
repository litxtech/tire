import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { submitUserRating } from '../api';
import {
  NEGATIVE_TAGS,
  POSITIVE_TAGS,
  type RatingSubmitError,
  type ReputationTag,
  type RespectValue,
} from '../types';

type Tone = 'dark' | 'light';

interface TonePalette {
  bg: string;
  border: string;
  icon: string;
  text: string;
}

function optionPalette(option: RespectValue, selected: boolean, tone: Tone): TonePalette {
  if (selected) {
    if (tone === 'dark') {
      if (option === 1) {
        return { bg: 'rgba(74,222,128,0.2)', border: '#4ADE80', icon: '#4ADE80', text: '#4ADE80' };
      }
      if (option === -1) {
        return { bg: 'rgba(248,113,113,0.2)', border: '#F87171', icon: '#F87171', text: '#F87171' };
      }
      return {
        bg: 'rgba(255,255,255,0.24)',
        border: 'rgba(255,255,255,0.6)',
        icon: '#FFFFFF',
        text: '#FFFFFF',
      };
    }
    if (option === 1) {
      return { bg: colors.successSoft, border: colors.success, icon: colors.success, text: colors.success };
    }
    if (option === -1) {
      return { bg: colors.dangerSoft, border: colors.danger, icon: colors.danger, text: colors.danger };
    }
    return { bg: colors.surfaceStrong, border: colors.borderStrong, icon: colors.text, text: colors.text };
  }
  if (tone === 'dark') {
    return {
      bg: 'rgba(255,255,255,0.08)',
      border: 'rgba(255,255,255,0.14)',
      icon: 'rgba(255,255,255,0.72)',
      text: 'rgba(255,255,255,0.86)',
    };
  }
  return { bg: colors.surface, border: colors.border, icon: colors.textSecondary, text: colors.textSecondary };
}

/** Geniş görünümde seçenek düğmeleri: iyi (yeşil), orta (nötr) ve kötü (kırmızı)
 * seçilmeden önce bile renkleriyle ayırt edilir; seçilince zemin koyulaşır. */
function expandedOptionPalette(option: RespectValue, selected: boolean, tone: Tone): TonePalette {
  if (tone === 'dark') {
    if (option === 1) {
      return selected
        ? { bg: 'rgba(74,222,128,0.3)', border: '#4ADE80', icon: '#4ADE80', text: '#4ADE80' }
        : { bg: 'rgba(74,222,128,0.1)', border: 'rgba(74,222,128,0.42)', icon: '#4ADE80', text: '#4ADE80' };
    }
    if (option === -1) {
      return selected
        ? { bg: 'rgba(248,113,113,0.3)', border: '#F87171', icon: '#F87171', text: '#F87171' }
        : { bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.42)', icon: '#F87171', text: '#F87171' };
    }
    return selected
      ? { bg: 'rgba(255,255,255,0.26)', border: 'rgba(255,255,255,0.7)', icon: '#FFFFFF', text: '#FFFFFF' }
      : { bg: 'rgba(255,255,255,0.08)', border: 'rgba(255,255,255,0.2)', icon: 'rgba(255,255,255,0.78)', text: 'rgba(255,255,255,0.86)' };
  }
  if (option === 1) {
    return { bg: selected ? colors.successSoft : 'transparent', border: colors.success, icon: colors.success, text: colors.success };
  }
  if (option === -1) {
    return { bg: selected ? colors.dangerSoft : 'transparent', border: colors.danger, icon: colors.danger, text: colors.danger };
  }
  return selected
    ? { bg: colors.surfaceStrong, border: colors.borderStrong, icon: colors.text, text: colors.text }
    : { bg: 'transparent', border: colors.border, icon: colors.textSecondary, text: colors.textSecondary };
}

function tagPalette(negative: boolean, selected: boolean, tone: Tone): TonePalette {
  if (selected) {
    if (tone === 'dark') {
      return negative
        ? { bg: 'rgba(248,113,113,0.2)', border: '#F87171', icon: '#F87171', text: '#F87171' }
        : { bg: 'rgba(74,222,128,0.18)', border: '#4ADE80', icon: '#4ADE80', text: '#4ADE80' };
    }
    return negative
      ? { bg: colors.dangerSoft, border: colors.danger, icon: colors.danger, text: colors.danger }
      : { bg: colors.successSoft, border: colors.success, icon: colors.success, text: colors.success };
  }
  if (tone === 'dark') {
    return {
      bg: 'rgba(255,255,255,0.06)',
      border: 'rgba(255,255,255,0.14)',
      icon: 'rgba(255,255,255,0.72)',
      text: 'rgba(255,255,255,0.72)',
    };
  }
  return { bg: colors.surface, border: colors.border, icon: colors.textSecondary, text: colors.textSecondary };
}

const OPTIONS: {
  value: RespectValue;
  icon: keyof typeof Ionicons.glyphMap;
  iconOn: keyof typeof Ionicons.glyphMap;
  labelKey: TranslationKey;
  /** Geniş görünümde düğme üzerindeki kısa yön etiketi (İyi / Normal / Kötü). */
  shortKey: TranslationKey;
}[] = [
  { value: 1, icon: 'happy-outline', iconOn: 'happy', labelKey: 'reputation.respectful', shortKey: 'reputation.good' },
  { value: 0, icon: 'remove-outline', iconOn: 'remove', labelKey: 'reputation.neutral', shortKey: 'reputation.neutral' },
  { value: -1, icon: 'sad-outline', iconOn: 'sad', labelKey: 'reputation.disrespectful', shortKey: 'reputation.bad' },
];

const TAG_KEY: Record<ReputationTag, TranslationKey> = {
  polite: 'reputation.tag.polite',
  friendly: 'reputation.tag.friendly',
  good_chat: 'reputation.tag.good_chat',
  funny: 'reputation.tag.funny',
  rude: 'reputation.tag.rude',
  spam: 'reputation.tag.spam',
  fake: 'reputation.tag.fake',
};

interface RatingControlsProps {
  rateeId: string;
  initialRespect?: RespectValue | null;
  initialTags?: readonly ReputationTag[];
  /** 'dark' = tanıtım kartı (koyu cam yüzey), 'light' = görüşme sonu ekranı. */
  tone: Tone;
  title: string;
  /** Geniş görünüm: seçenekler simge + yazı (İyi / Normal / Kötü) olarak üç
   * renkli düğmedir; varsayılan kompakt kapsül korunur. */
  expanded?: boolean;
  /** İlk dokunuşta çağrılır; görüşme sonu ekranı otomatik kapanmayı durdurur. */
  onEngage?: () => void;
  onSubmitted?: (respect: RespectValue, tags: ReputationTag[]) => void;
}

/**
 * Tek satırlık kompakt saygı değerlendirmesi: ince cam kapsül içinde kısa
 * etiket + üç küçük ikon daire (Saygılı / Normal / Saygısız). İsteğe bağlı
 * etiketler yalnız seçimden sonra açılır; seçim anında kaydedilir, etiket
 * dokunuşları kaydı günceller. Kart düzenini büyütmemek için tek satırlık
 * 38 piksel kapsül kullanılır; ikonlar 32 piksel dairedir. Yetki (daha önce
 * arama / sohbet geçmişi) sunucuda doğrulanır.
 */
export const RatingControls = memo(function RatingControls({
  rateeId,
  initialRespect = null,
  initialTags = [],
  tone,
  title,
  expanded = false,
  onEngage,
  onSubmitted,
}: RatingControlsProps) {
  const { t } = useI18n();
  const [respect, setRespect] = useState<RespectValue | null>(initialRespect);
  const [tags, setTags] = useState<ReputationTag[]>(() => [...initialTags]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<RatingSubmitError | null>(null);
  const busyRef = useRef(false);

  const send = useCallback(
    async (value: RespectValue, nextTags: ReputationTag[]) => {
      busyRef.current = true;
      setBusy(true);
      const result = await submitUserRating(rateeId, value, nextTags);
      busyRef.current = false;
      setBusy(false);
      if (result.ok) {
        setTags(result.tags);
        setSaved(true);
        setError(null);
        onSubmitted?.(result.respect, result.tags);
      } else {
        setSaved(false);
        setError(result.error);
      }
    },
    [onSubmitted, rateeId]
  );

  const chooseRespect = useCallback(
    (value: RespectValue) => {
      onEngage?.();
      if (busyRef.current) return;
      if (value === respect && saved) return;
      // Yön değişince (ör. Saygılı → Saygısız) eski etiketler yeni yönle
      // çelişeceği için temizlenir.
      const nextTags = respect !== null && Math.sign(respect) === Math.sign(value) ? tags : [];
      setRespect(value);
      setTags(nextTags);
      setError(null);
      void send(value, nextTags);
    },
    [onEngage, respect, saved, send, tags]
  );

  const toggleTag = useCallback(
    (tag: ReputationTag) => {
      onEngage?.();
      if (busyRef.current || respect === null || respect === 0) return;
      const nextTags = tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag];
      setTags(nextTags);
      setError(null);
      void send(respect, nextTags);
    },
    [onEngage, respect, send, tags]
  );

  const tagOptions = respect === 1 ? POSITIVE_TAGS : respect === -1 ? NEGATIVE_TAGS : [];

  return (
    <View style={styles.root}>
      {expanded ? (
        <View
          style={[
            styles.expandedCard,
            tone === 'dark' ? styles.expandedCardDark : styles.expandedCardLight,
          ]}
        >
          <AppText
            style={[styles.expandedTitle, tone === 'dark' ? styles.titleDark : null]}
            numberOfLines={1}
          >
            {title}
          </AppText>
          <View style={styles.expandedRow}>
            {OPTIONS.map((option) => {
              const selected = respect === option.value;
              const palette = expandedOptionPalette(option.value, selected, tone);
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityLabel={t(option.labelKey)}
                  accessibilityState={{ selected }}
                  onPress={() => chooseRespect(option.value)}
                  style={({ pressed }) => [
                    styles.expandedOption,
                    { backgroundColor: palette.bg, borderColor: palette.border },
                    pressed ? { transform: [{ scale: 0.96 }] } : null,
                    busy ? { opacity: 0.7 } : null,
                  ]}
                >
                  <Ionicons
                    name={selected ? option.iconOn : option.icon}
                    size={20}
                    color={palette.icon}
                  />
                  <AppText style={[styles.expandedLabel, { color: palette.text }]} numberOfLines={1}>
                    {t(option.shortKey)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={[styles.capsule, tone === 'dark' ? styles.capsuleDark : styles.capsuleLight]}>
          <AppText
            style={[styles.title, tone === 'dark' ? styles.titleDark : null]}
            numberOfLines={1}
          >
            {title}
          </AppText>
          <View style={styles.buttonRow}>
            {OPTIONS.map((option) => {
              const selected = respect === option.value;
              const palette = optionPalette(option.value, selected, tone);
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityLabel={t(option.labelKey)}
                  accessibilityState={{ selected }}
                  onPress={() => chooseRespect(option.value)}
                  style={({ pressed }) => [
                    styles.circle,
                    { backgroundColor: palette.bg, borderColor: palette.border },
                    pressed ? { transform: [{ scale: 0.94 }] } : null,
                    busy ? { opacity: 0.7 } : null,
                  ]}
                >
                  <Ionicons
                    name={selected ? option.iconOn : option.icon}
                    size={17}
                    color={palette.icon}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {tagOptions.length > 0 ? (
        <View style={styles.tagRow}>
          {tagOptions.map((tag) => {
            const selected = tags.includes(tag);
            const negative = NEGATIVE_TAGS.includes(tag);
            const palette = tagPalette(negative, selected, tone);
            return (
              <Pressable
                key={tag}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => toggleTag(tag)}
                style={[
                  styles.tag,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                  busy ? { opacity: 0.7 } : null,
                ]}
              >
                <AppText style={[styles.tagText, { color: palette.text }]} numberOfLines={1}>
                  {t(TAG_KEY[tag])}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {error ? (
        <AppText style={[styles.feedback, { color: tone === 'dark' ? '#F87171' : colors.danger }]}>
          {t('reputation.rateError')}
        </AppText>
      ) : saved ? (
        <AppText style={[styles.feedback, { color: tone === 'dark' ? '#4ADE80' : colors.success }]}>
          {t('reputation.thanks')}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      gap: 6,
    },
    capsule: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: 38,
      paddingLeft: 14,
      paddingRight: 3,
      paddingVertical: 3,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    capsuleDark: {
      backgroundColor: 'rgba(255,255,255,0.06)',
      borderColor: 'rgba(255,255,255,0.1)',
    },
    capsuleLight: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    expandedCard: {
      gap: 8,
      padding: 10,
      borderRadius: 18,
      borderWidth: 1,
    },
    expandedCardDark: {
      backgroundColor: 'rgba(255,255,255,0.06)',
      borderColor: 'rgba(255,255,255,0.1)',
    },
    expandedCardLight: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    expandedTitle: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    expandedRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
    },
    expandedOption: {
      flex: 1,
      minHeight: 46,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 6,
      borderRadius: 14,
      borderWidth: 1.5,
    },
    expandedLabel: {
      fontSize: 13.5,
      fontWeight: '800',
    },
    title: {
      flex: 1,
      fontSize: 12,
      lineHeight: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    titleDark: {
      color: 'rgba(255,255,255,0.7)',
    },
    buttonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    circle: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    tagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 4,
    },
    tag: {
      height: 26,
      justifyContent: 'center',
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    tagText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
    },
    feedback: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '600',
      textAlign: 'right',
    },
  })
);
