import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { Gender } from '../types';

const OPTIONS: Gender[] = ['female', 'male', 'other'];

interface GenderSelectorProps {
  value: Gender | null;
  onChange: (value: Gender | null) => void;
  /** Varsayılan üç seçenek yerine özel seçenek listesi (ör. doğrulamada ikili). */
  options?: Gender[];
  /** Zorunlu alan: etikette "opsiyonel" yerine "zorunlu" gösterilir. */
  required?: boolean;
}

export function GenderSelector({
  value,
  onChange,
  options = OPTIONS,
  required = false,
}: GenderSelectorProps) {
  const { t } = useI18n();

  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {t('gender.label')} · {required ? t('gender.required') : t('gender.optional')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {options.map((option) => {
          const selected = value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(selected && !required ? null : option)}
              style={{
                flex: 1,
                height: 44,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText
                variant="body"
                color={selected ? colors.accent : colors.text}
                style={{ fontWeight: selected ? '600' : '400' }}
              >
                {t(`gender.${option}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
