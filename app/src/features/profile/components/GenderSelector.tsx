import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { GENDER_OPTIONS } from '../genders';
import type { Gender } from '../types';

const GLASS_BORDER_IDLE = 'rgba(255,255,255,0.16)';
const GLASS_SURFACE = 'rgba(255,255,255,0.06)';
const GLASS_TEXT = 'rgba(255,255,255,0.82)';
const GLASS_ACCENT = '#8B5CF6';

interface GenderSelectorProps {
  value: Gender | null;
  onChange: (value: Gender | null) => void;
  /** Varsayılan tüm seçenekler yerine özel seçenek listesi (ör. doğrulamada ikili). */
  options?: Gender[];
  /** Zorunlu alan: etikette "opsiyonel" yerine "zorunlu" gösterilir. */
  required?: boolean;
  /** Koyu cam lobi zemini üzerinde kullanılan görünüm. */
  variant?: 'default' | 'glass';
  /** Seçim boşken teşvik kutusunu gizler. */
  showEncouragement?: boolean;
}

/**
 * Modern, çip tabanlı cinsiyet seçici. Uzun etiketler ve 10 seçenek için
 * satır atlayan bir düzendedir; seçim boşken kullanıcıyı seçime teşvik eder.
 */
export function GenderSelector({
  value,
  onChange,
  options,
  required = false,
  variant = 'default',
  showEncouragement = true,
}: GenderSelectorProps) {
  const { t } = useI18n();
  const glass = variant === 'glass';
  const visibleOptions = options
    ? GENDER_OPTIONS.filter((option) => options.includes(option.value))
    : GENDER_OPTIONS;
  const showCallout = showEncouragement && !required && !value;

  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption" color={glass ? 'rgba(255,255,255,0.62)' : colors.textSecondary}>
        {t('gender.label')} · {required ? t('gender.required') : t('gender.optional')}
      </AppText>

      {showCallout ? (
        <View
          accessibilityRole="alert"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: glass ? 'rgba(245,166,35,0.16)' : colors.warningSoft,
            borderWidth: 1,
            borderColor: glass ? 'rgba(245,166,35,0.55)' : colors.warning + '55',
          }}
        >
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.warning,
            }}
          >
            <Ionicons name="alert-circle" size={15} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText
              variant="caption"
              color={glass ? '#FDE68A' : colors.text}
              style={{ fontWeight: '800' }}
            >
              {t('gender.bannerTitle')}
            </AppText>
            <AppText
              variant="caption"
              color={glass ? 'rgba(255,255,255,0.72)' : colors.textSecondary}
              style={{ fontSize: 12, lineHeight: 16 }}
            >
              {t('gender.bannerBody')}
            </AppText>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {visibleOptions.map((option) => {
          const selected = value === option.value;
          const label = t(option.labelKey);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onChange(selected && !required ? null : option.value)}
              style={{
                minHeight: 34,
                borderRadius: radius.full,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 4,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                borderColor: selected
                  ? glass
                    ? GLASS_ACCENT
                    : colors.accent
                  : glass
                    ? GLASS_BORDER_IDLE
                    : colors.border,
                backgroundColor: selected
                  ? glass
                    ? GLASS_ACCENT
                    : colors.accent
                  : glass
                    ? GLASS_SURFACE
                    : colors.surface,
              }}
            >
              {selected ? (
                <Ionicons
                  name="checkmark"
                  size={12}
                  color={glass ? '#FFFFFF' : colors.onPrimary}
                />
              ) : null}
              <AppText
                variant="caption"
                color={
                  selected
                    ? glass
                      ? '#FFFFFF'
                      : colors.onPrimary
                    : glass
                      ? GLASS_TEXT
                      : colors.text
                }
                style={{ fontSize: 13, fontWeight: selected ? '700' : '500' }}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
