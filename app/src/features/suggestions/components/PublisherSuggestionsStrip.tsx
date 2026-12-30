import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { resolveBadgeGender, VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { startDirectConversation } from '@/features/messages/api';
import { primeChatConversation } from '@/features/messages/useChat';
import { peerName } from '@/features/messages/utils';
import { UserName } from '@/features/nameBadges/components/UserName';
import { useI18n } from '@/i18n';
import {
  fetchPublisherRoomSuggestions,
  markFriendSuggestionClicked,
  type FriendSuggestion,
} from '../api';

interface PublisherSuggestionsStripProps {
  /** Sohbet önbelleğini tohumlamak için oturumdaki kullanıcı kimliği. */
  viewerId: string;
}

interface PublisherSuggestionCardProps {
  suggestion: FriendSuggestion;
  starting: boolean;
  disabled: boolean;
  onOpen: (suggestion: FriendSuggestion) => void;
  onMessage: (suggestion: FriendSuggestion) => void;
}

/**
 * Tek öneri kartı: yuvarlak avatar, isim, @kullanıcıadı ve "Mesaj" düğmesi.
 * Karta dokunmak profili açar; "Mesaj" doğrudan sohbeti başlatır.
 */
const PublisherSuggestionCard = memo(function PublisherSuggestionCard({
  suggestion,
  starting,
  disabled,
  onOpen,
  onMessage,
}: PublisherSuggestionCardProps) {
  const { t } = useI18n();
  const name = peerName(suggestion);

  return (
    <View
      style={{
        width: 138,
        padding: spacing.sm,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        gap: spacing.xs,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        disabled={disabled}
        onPress={() => onOpen(suggestion)}
        style={({ pressed }) => ({
          alignItems: 'center',
          gap: 2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ marginBottom: 3 }}>
          <Avatar uri={suggestion.avatarUrl} name={name} size={52} userId={suggestion.id} />
          {suggestion.isOnline ? (
            <View
              style={{
                position: 'absolute',
                right: 1,
                bottom: 1,
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: colors.accent,
                borderWidth: 2,
                borderColor: colors.surface,
              }}
            />
          ) : null}
        </View>
        <UserName
          name={name}
          userId={suggestion.id}
          surface="list"
          badgeSize="xs"
          variant="caption"
          numberOfLines={1}
          gap={3}
          style={{ fontWeight: '600', flexShrink: 1 }}
          rowStyle={{ justifyContent: 'center', maxWidth: '100%' }}
          trailing={
            suggestion.identityVerified ? (
              <VerifiedBadge gender={resolveBadgeGender(suggestion.gender)} size={12} />
            ) : null
          }
        />
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ maxWidth: '100%', fontSize: 11 }}
        >
          @{suggestion.username}
        </AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('rooms.publisherSuggestionMessage')} ${name}`}
        accessibilityState={{ disabled: disabled, busy: starting }}
        disabled={disabled}
        onPress={() => onMessage(suggestion)}
        style={({ pressed }) => ({
          height: 30,
          borderRadius: radius.full,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 4,
          paddingHorizontal: spacing.xs,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {starting ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.onPrimary} />
            <AppText
              variant="small"
              color={colors.onPrimary}
              numberOfLines={1}
              style={{ fontSize: 12, fontWeight: '700' }}
            >
              {t('rooms.publisherSuggestionMessage')}
            </AppText>
          </>
        )}
      </Pressable>
    </View>
  );
});

/**
 * "Sigo Yayıncılar" grubunun en üstünde sabit duran öneri şeridi. Yalnız
 * kadın yayıncılara gösterilir; sunucu erkek hesap veya üye değilse boş liste
 * döner ve şerit hiç çizilmez. Sıra sunucudan gelir: son 30 günde en son
 * yükleme yapan (coin yükleme → gönderi → story) erkekler önce.
 */
export function PublisherSuggestionsStrip({ viewerId }: PublisherSuggestionsStripProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState<FriendSuggestion[]>([]);
  const [startingId, setStartingId] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchPublisherRoomSuggestions(8)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => {
        // İkincil yüzey: hata sessizce gizlenir, şerit yer kaplamaz.
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId]);

  const openProfile = useCallback(
    (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      void markFriendSuggestionClicked(suggestion.id).catch(() => undefined);
      router.push({
        pathname: '/u/[username]',
        params: { username: suggestion.username, id: suggestion.id },
      });
    },
    [router]
  );

  const startChat = useCallback(
    async (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setStartingId(suggestion.id);
      void markFriendSuggestionClicked(suggestion.id).catch(() => undefined);
      try {
        const conversationId = await startDirectConversation(suggestion.id);
        primeChatConversation(viewerId, {
          kind: 'direct',
          room: null,
          id: conversationId,
          peer: {
            id: suggestion.id,
            username: suggestion.username,
            firstName: suggestion.firstName,
            lastName: suggestion.lastName,
            avatarUrl: suggestion.avatarUrl,
            countryCode: suggestion.countryCode,
            identityVerified: suggestion.identityVerified,
            identityGender: null,
            language: null,
          },
          online: suggestion.isOnline,
          lastSeenAt: suggestion.lastSeenAt,
          unreadCount: 0,
          pinned: false,
          archived: false,
          muted: false,
          lastReadAt: null,
          lastMessageAt: null,
          lastMessagePreview: null,
          lastMessageKind: null,
        });
        router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
      } catch {
        Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
      } finally {
        busyRef.current = false;
        setStartingId(null);
      }
    },
    [viewerId, router, t]
  );

  if (items.length === 0) return null;

  return (
    <View style={{ marginBottom: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          marginBottom: spacing.xs,
        }}
      >
        <Ionicons name="sparkles" size={14} color={colors.accent} />
        <AppText
          variant="caption"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ fontWeight: '600', flex: 1 }}
        >
          {t('rooms.publisherSuggestionsTitle')}
        </AppText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.xs }}
      >
        {items.map((suggestion) => (
          <PublisherSuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            starting={startingId === suggestion.id}
            disabled={Boolean(startingId)}
            onOpen={openProfile}
            onMessage={(item) => void startChat(item)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
