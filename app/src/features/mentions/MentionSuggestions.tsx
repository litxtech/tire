import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MentionCandidate } from './core';

interface MentionSuggestionsProps {
  candidates: MentionCandidate[];
  loading?: boolean;
  onSelect: (candidate: MentionCandidate) => void;
}

/**
 * Sohbet ve yorum girişinin üstünde açılan @ etiketleme öneri listesi.
 * Dokunma girişe odak kaybettirmeden kullanıcı adını yazar
 * (`keyboardShouldPersistTaps="always"`).
 */
export function MentionSuggestions({ candidates, loading = false, onSelect }: MentionSuggestionsProps) {
  const { t } = useI18n();
  if (candidates.length === 0 && !loading) return null;

  return (
    <View
      accessibilityLabel={t('mentions.suggestions')}
      style={{
        marginBottom: spacing.xs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      {candidates.length === 0 && loading ? (
        <View style={{ paddingVertical: spacing.sm, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: 196 }}
          contentContainerStyle={{ paddingVertical: 4 }}
        >
          {candidates.map((candidate) => {
            const label = candidate.displayName?.trim() || candidate.username;
            return (
              <Pressable
                key={candidate.id}
                accessibilityRole="button"
                accessibilityLabel={t('mentions.tagUser', { username: candidate.username })}
                onPress={() => onSelect(candidate)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 7,
                  backgroundColor: pressed ? colors.surfaceStrong : 'transparent',
                })}
              >
                <Avatar
                  uri={candidate.avatarUrl ?? null}
                  name={label}
                  size={30}
                  userId={candidate.id}
                  storyRing={false}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontSize: 14, fontWeight: '600' }}>
                    {label}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    @{candidate.username}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
