import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface PriceStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

export function PriceStepper({ label, value, min, max, step = 5, suffix, onChange }: PriceStepperProps) {
  const { t } = useI18n();
  const canDecrease = value > min;
  const canIncrease = value < max;

  const button = (direction: 'down' | 'up') => {
    const enabled = direction === 'down' ? canDecrease : canIncrease;
    const next = direction === 'down' ? Math.max(min, value - step) : Math.min(max, value + step);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={direction === 'down' ? t('common.decrease') : t('common.increase')}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        hitSlop={8}
        onPress={() => onChange(next)}
        style={({ pressed }) => ({
          width: 32,
          height: 32,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.surface : colors.background,
          opacity: enabled ? 1 : 0.35,
        })}
      >
        <Ionicons name={direction === 'down' ? 'remove' : 'add'} size={16} color={colors.text} />
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        {button('down')}
        <View style={{ alignItems: 'center' }}>
          <AppText style={{ fontSize: 16, fontWeight: '800', lineHeight: 20 }}>{value}</AppText>
          {suffix ? (
            <AppText variant="small" color={colors.muted}>
              {suffix}
            </AppText>
          ) : null}
        </View>
        {button('up')}
      </View>
    </View>
  );
}
