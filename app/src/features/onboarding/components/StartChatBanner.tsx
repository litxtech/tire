import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { useFeature } from '@/features/featureControls';
import { startDirectConversation } from '@/features/messages/api';
import type { MessageContact } from '@/features/messages/contacts';
import { primeChatConversation } from '@/features/messages/useChat';
import { useI18n } from '@/i18n';
import { runWithRetry } from '@/services/retry';
import { fetchStartChatNudge } from '../api';

const DISMISS_KEY_PREFIX = 'sigo.start-chat.prompt.dismissed.v1.';
/** Bant yalnızca yeni hesaplarda görünür; eski hesaplar için hiç istek açılmaz. */
const NEW_ACCOUNT_WINDOW_DAYS = 7;
const CANDIDATE_COUNT = 4;
/** Odaklanma her değişimde ağ turu açılmaması için oturum içi kısa ömürlü bellek. */
const CACHE_TTL_MS = 5 * 60_000;
/** Öneri isteği için üst sınır: geç kalan yanıt bantı değil, boşluğu bekletir. */
const NUDGE_TIMEOUT_MS = 8_000;

let cache: { userId: string; at: number; candidates: MessageContact[] } | null = null;

/**
 * Kayıt sonrası ödül vaat etmeden yönlendiren bant: son günlerde aktif kişileri
 * gösterir (öneriler sunucuda karşı cins ve çevrimiçi öncelikliliğiyle sıralanır)
 * ve dokununca sohbeti anında açar. Kullanıcı ilk mesajını gönderdiğinde,
 * kapattığında veya hesap eskiyse bir daha görünmez.
 */
export function StartChatBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const bannerOn = useFeature('onboarding.start_chat');
  const [candidates, setCandidates] = useState<MessageContact[]>([]);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const requestedRef = useRef<string | null>(null);

  const load = useCallback(() => {
    if (!userId || !bannerOn) return;
    if (requestedRef.current === userId) return;
    requestedRef.current = userId;
    const fresh = cache && cache.userId === userId && Date.now() - cache.at < CACHE_TTL_MS;
    if (fresh) {
      setCandidates(cache?.candidates ?? []);
      return;
    }
    void (async () => {
      try {
        const [dismissed, nudge] = await Promise.all([
          AsyncStorage.getItem(`${DISMISS_KEY_PREFIX}${userId}`),
          // Süre sınırı olmadan asılı kalan istek, odağa dönüşte yenilenen
          // Keşfet ekranında boş bir alan bırakırdı; burada en geç 8 saniyede
          // hata döner ve bant hiç çizilmez.
          runWithRetry(() => fetchStartChatNudge(CANDIDATE_COUNT), {
            attempts: 1,
            timeoutMs: NUDGE_TIMEOUT_MS,
          }),
        ]);
        const next =
          dismissed === '1' || nudge.hasSent || nudge.accountAgeDays > NEW_ACCOUNT_WINDOW_DAYS
            ? []
            : nudge.candidates.slice(0, CANDIDATE_COUNT);
        cache = { userId, at: Date.now(), candidates: next };
        setCandidates(next);
        if (next.length > 0) trackAction('start_chat_shown', { count: next.length });
      } catch {
        // Ağ hatası: bant gösterilmez, sonraki odaklanmada yeniden denenir.
        requestedRef.current = null;
      }
    })();
  }, [bannerOn, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openChat = useCallback(
    async (contact: MessageContact) => {
      if (!userId || openingId) return;
      setOpeningId(contact.id);
      trackAction('start_chat_tapped', { candidateId: contact.id, online: contact.isOnline });
      try {
        const conversationId = await startDirectConversation(contact.id);
        primeChatConversation(userId, {
        kind: 'direct',
        room: null,
          id: conversationId,
          peer: {
            id: contact.id,
            username: contact.username,
            firstName: contact.firstName,
            lastName: contact.lastName,
            avatarUrl: contact.avatarUrl,
            countryCode: contact.countryCode,
            identityVerified: contact.identityVerified,
            identityGender: null,
            language: null,
          },
          online: contact.isOnline,
          lastSeenAt: contact.lastSeenAt,
          unreadCount: 0,
          pinned: false,
          archived: false,
          muted: false,
          lastReadAt: null,
          lastMessageAt: null,
          lastMessagePreview: null,
          lastMessageKind: null,
        });
        // Sohbet açık kaldığında bant bir daha görünmesin.
        cache = { userId, at: Date.now(), candidates: [] };
        setCandidates([]);
        router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
      } catch {
        Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
      } finally {
        setOpeningId(null);
      }
    },
    [openingId, router, t, userId]
  );

  const dismiss = useCallback(() => {
    setCandidates([]);
    if (userId) {
      cache = { userId, at: Date.now(), candidates: [] };
      void AsyncStorage.setItem(`${DISMISS_KEY_PREFIX}${userId}`, '1').catch(() => undefined);
    }
    trackAction('start_chat_dismissed', {});
  }, [userId]);

  if (!bannerOn || !userId) return null;
  if (candidates.length === 0) return null;

  return (
    <View style={[styles.card, style]}>
      <View style={styles.headRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>
            {t('onboarding.startChatTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('onboarding.startChatBody')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gender.bannerDismiss')}
          hitSlop={10}
          onPress={dismiss}
          style={{ padding: 2 }}
        >
          <Ionicons name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>

      <View style={styles.peopleRow}>
        {candidates.map((contact) => (
          <Pressable
            key={contact.id}
            accessibilityRole="button"
            accessibilityLabel={`${contact.firstName ?? contact.username}. ${t('onboarding.startChatCta')}`}
            disabled={openingId !== null}
            onPress={() => void openChat(contact)}
            style={({ pressed }) => [styles.person, pressed ? { opacity: 0.7 } : null]}
          >
            <View>
              <Avatar
                uri={contact.avatarUrl}
                name={contact.firstName ?? contact.username}
                size={46}
                userId={contact.id}
                frame={null}
              />
              {contact.isOnline ? (
                <View pointerEvents="none" style={styles.onlineDot} />
              ) : null}
              {openingId === contact.id ? (
                <View pointerEvents="none" style={styles.openingOverlay}>
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                </View>
              ) : null}
            </View>
            <AppText variant="small" color={colors.text} numberOfLines={1} style={styles.personName}>
              {contact.firstName ?? contact.username}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles: {
  card: ViewStyle;
  headRow: ViewStyle;
  peopleRow: ViewStyle;
  person: ViewStyle;
  onlineDot: ViewStyle;
  openingOverlay: ViewStyle;
  personName: TextStyle;
} = {
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent + '33',
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    minHeight: 96,
    justifyContent: 'center',
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    width: '100%',
  },
  peopleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'space-between',
    width: '100%',
  },
  person: {
    width: 54,
    alignItems: 'center',
    gap: 4,
  },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.accentSoft,
  },
  openingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: 'rgba(10,12,24,0.42)',
  },
  personName: {
    maxWidth: 54,
    textAlign: 'center',
    fontWeight: '600',
  },
};
