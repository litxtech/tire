import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { SupportSuggestion } from '../suggestions';

/**
 * Yönetici sohbetlerinde yazı alanının üstünde duran yatay öneri şeridi.
 * Çipe dokununca hazır yanıt taslağı yazı alanına eklenir.
 */
export function SuggestionBar({
  suggestions,
  onPick,
  title = 'Öneriler',
  disabled,
}: {
  suggestions: SupportSuggestion[];
  onPick: (suggestion: SupportSuggestion) => void;
  title?: string;
  disabled?: boolean;
}) {
  if (suggestions.length === 0) return null;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name="sparkles-outline" size={12} color={colors.accent} />
        <AppText
          variant="small"
          color={colors.accent}
          style={{ fontSize: 11, fontWeight: '700' }}
        >
          {title}
        </AppText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.xs, paddingEnd: spacing.sm }}
      >
        {suggestions.map((suggestion) => (
          <Pressable
            key={suggestion.id}
            accessibilityRole="button"
            accessibilityLabel={`Öneri: ${suggestion.label}`}
            disabled={disabled}
            onPress={() => onPick(suggestion)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingVertical: 6,
              paddingHorizontal: spacing.sm,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: pressed ? colors.accentSoft : colors.surface,
              opacity: disabled ? 0.5 : 1,
            })}
          >
            <AppText
              variant="small"
              color={colors.text}
              style={{ fontSize: 12, fontWeight: '600' }}
              numberOfLines={1}
            >
              {suggestion.label}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
