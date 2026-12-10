import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from './AppText';

interface CheckboxProps {
  checked: boolean;
  onToggle: () => void;
  label: ReactNode;
  disabled?: boolean;
}

export function Checkbox({ checked, onToggle, label, disabled }: CheckboxProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, opacity: disabled ? 0.5 : 1 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: radius.sm / 2,
          borderWidth: 1.5,
          borderColor: checked ? colors.accent : colors.borderStrong,
          backgroundColor: checked ? colors.accent : colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 1,
        }}
      >
        {checked ? <Ionicons name="checkmark" size={15} color={colors.background} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {typeof label === 'string' ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {label}
          </AppText>
        ) : (
          label
        )}
      </View>
    </Pressable>
  );
}
