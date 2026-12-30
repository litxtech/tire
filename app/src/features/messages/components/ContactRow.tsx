import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { resolveBadgeGender, VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { formatLastSeen } from '@/features/discover/utils';
import { peerName } from '@/features/messages/utils';
import { UserName } from '@/features/nameBadges/components/UserName';
import { useI18n } from '@/i18n';
import type { MessageContact } from '../contacts';

interface ContactRowProps {
  contact: MessageContact;
  starting?: boolean;
  onPress: (contact: MessageContact) => void;
}

/**
 * "Yeni mesaj" listesindeki kişi satırı. Yalnızca sunucudan gelen herkese açık
 * alanlar gösterilir; çevrimiçi bilgisi iki dakikalık varlık penceresine dayanır.
 */
export const ContactRow = memo(function ContactRow({ contact, starting = false, onPress }: ContactRowProps) {
  const { t, locale } = useI18n();
  const name = peerName(contact);
  const lastSeen = !contact.isOnline ? formatLastSeen(contact.lastSeenAt, locale) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: starting }}
      disabled={starting}
      onPress={() => onPress(contact)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.sm,
        opacity: pressed || starting ? 0.7 : 1,
      })}
    >
      <Avatar uri={contact.avatarUrl} name={name} size={46} userId={contact.id} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UserName
          name={name}
          userId={contact.id}
          surface="message"
          badgeSize="sm"
          variant="body"
          numberOfLines={1}
          gap={4}
          style={{ fontWeight: '600', flexShrink: 1 }}
          rowStyle={{ flexShrink: 1, minWidth: 0 }}
          trailing={
            contact.identityVerified ? (
              <VerifiedBadge gender={resolveBadgeGender(contact.gender)} size={14} />
            ) : null
          }
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            @{contact.username}
          </AppText>
          {contact.isOnline ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
              <AppText variant="caption" color={colors.accent}>
                {t('messages.online')}
              </AppText>
            </View>
          ) : lastSeen ? (
            <AppText variant="caption" color={colors.muted} numberOfLines={1}>
              · {lastSeen}
            </AppText>
          ) : null}
        </View>
      </View>
      {contact.hasConversation ? (
        <View
          style={{
            paddingHorizontal: spacing.sm,
            paddingVertical: 3,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceStrong,
          }}
        >
          <AppText variant="caption" color={colors.textSecondary} style={{ fontSize: 11 }}>
            {t('messages.alreadyChatting')}
          </AppText>
        </View>
      ) : null}
      {starting ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.muted} />
      )}
    </Pressable>
  );
});
