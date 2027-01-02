import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { resolveBadgeGender, VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { startDirectConversation } from '@/features/messages/api';
import { primeChatConversation } from '@/features/messages/useChat';
import { peerName } from '@/features/messages/utils';
import { UserName } from '@/features/nameBadges/components/UserName';
import { useI18n } from '@/i18n';
import {
  dismissFriendSuggestion,
  fetchFriendSuggestions,
  markFriendSuggestionClicked,
  type FriendSuggestion,
} from '../api';
import { useSuggestionsCollapsed } from '../visibility';

interface FriendSuggestionStripProps {
  /** Sohbet önbelleğini tohumlamak için oturumdaki kullanıcı kimliği. */
  viewerId: string;
  /** Aşağı çekip yenileme sayacı; değişince sunucudan yeni öneri ister. */
  reloadToken?: number;
}

interface SuggestionCardProps {
  suggestion: FriendSuggestion;
  starting: boolean;
  calling: boolean;
  disabled: boolean;
  onOpen: (suggestion: FriendSuggestion) => void;
  onStart: (suggestion: FriendSuggestion) => void;
  onCall: (suggestion: FriendSuggestion) => void;
  onPass: (suggestion: FriendSuggestion) => void;
}

/**
 * Tek öneri kartı. Kartın üst kısmı profili açar; arama düğmesi dakika
 * ücretini gösterir ("20/dk") ve doğrudan arama başlatır; "Mesaj gönder"
 * sohbeti açar; "Geç" kişiyi 30 gün boyunca listeden çıkarır.
 */
const SuggestionCard = memo(function SuggestionCard({
  suggestion,
  starting,
  calling,
  disabled,
  onOpen,
  onStart,
  onCall,
  onPass,
}: SuggestionCardProps) {
  const { t } = useI18n();
  const name = peerName(suggestion);
  const passDisabled = disabled;
  // Yalnızca kadınlar aranabilir (calls.women_only_callees): kadın olmayan
  // önerilerde arama düğmesi çizilmez; kural sunucudaki create_call'da da var.
  const canCallCallee = useCallableCallee();
  const isOfficialAccount = isOfficialSigoAccount(suggestion.id);
  const priceLabel = isOfficialAccount
    ? t('discover.new.call')
    : suggestion.pricePerMinute > 0
      ? t('discover.priceShort', { price: suggestion.pricePerMinute })
      : t('discover.new.call');

  return (
    <View
      style={{
        width: 156,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        gap: spacing.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        disabled={disabled}
        onPress={() => onOpen(suggestion)}
        style={({ pressed }) => ({
          alignItems: 'center',
          gap: 3,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ marginBottom: 3 }}>
          <Avatar uri={suggestion.avatarUrl} name={name} size={56} userId={suggestion.id} />
          {suggestion.isOnline ? (
            <View
              style={{
                position: 'absolute',
                right: 1,
                bottom: 1,
                width: 13,
                height: 13,
                borderRadius: 7,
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
          variant="body"
          numberOfLines={1}
          gap={4}
          style={{ fontWeight: '600', flexShrink: 1 }}
          rowStyle={{ justifyContent: 'center', maxWidth: '100%' }}
          trailing={
            suggestion.identityVerified ? (
              <VerifiedBadge gender={resolveBadgeGender(suggestion.gender)} size={13} />
            ) : null
          }
        />
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ maxWidth: '100%' }}
        >
          @{suggestion.username}
        </AppText>
        <View style={{ minHeight: 18, justifyContent: 'center', maxWidth: '100%' }}>
          {suggestion.mutual ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
              }}
            >
              <Ionicons name="heart" size={10} color={colors.accent} />
              <AppText
                variant="small"
                color={colors.accent}
                numberOfLines={1}
                style={{ fontSize: 10, fontWeight: '600' }}
              >
                {t('messages.suggestionMutual')}
              </AppText>
            </View>
          ) : suggestion.isOnline ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View
                style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }}
              />
              <AppText variant="small" color={colors.accent} numberOfLines={1}>
                {t('messages.online')}
              </AppText>
            </View>
          ) : null}
        </View>
      </Pressable>

      {canCallCallee(suggestion.gender) && !isOfficialAccount ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('discover.new.call')} · ${name} · ${priceLabel}`}
        accessibilityState={{ disabled: disabled, busy: calling }}
        disabled={disabled}
        onPress={() => onCall(suggestion)}
        style={({ pressed }) => ({
          height: 34,
          borderRadius: radius.full,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 5,
          paddingHorizontal: spacing.xs,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {calling ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons name="call" size={13} color={colors.onPrimary} />
            <AppText
              variant="small"
              color={colors.onPrimary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ fontSize: 12, fontWeight: '800' }}
            >
              {priceLabel}
            </AppText>
          </>
        )}
      </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('messages.startChat')} ${name}`}
        accessibilityState={{ disabled: disabled, busy: starting }}
        disabled={disabled}
        onPress={() => onStart(suggestion)}
        style={({ pressed }) => ({
          height: 32,
          borderRadius: radius.full,
          backgroundColor: colors.surfaceStrong,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 5,
          paddingHorizontal: spacing.xs,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {starting ? (
          <ActivityIndicator size="small" color={colors.text} />
        ) : (
          <>
            <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.text} />
            <AppText
              variant="small"
              color={colors.text}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ fontSize: 12, fontWeight: '700' }}
            >
              {t('messages.startChat')}
            </AppText>
          </>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('messages.suggestionPass')} ${name}`}
        accessibilityState={{ disabled: passDisabled }}
        disabled={passDisabled}
        hitSlop={8}
        onPress={() => onPass(suggestion)}
        style={{ alignItems: 'center', paddingVertical: 2, opacity: passDisabled ? 0.4 : 1 }}
      >
        <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
          {t('messages.suggestionPass')}
        </AppText>
      </Pressable>
    </View>
  );
});

/**
 * Mesajlar sekmesinin başındaki "Sigo önerileri" şeridi. Kartlar yatay kayar;
 * veri yüklenemezse veya aday yoksa hiç yer kaplamaz. Sunucu dönüşü
 * `get_friend_suggestions` adayları "sunuldu" işaretler, "Geç" ise kalıcıdır.
 *
 * Şeridin sağ üstündeki ok kullanıcının kendi tercihini kapatır: kapalıyken
 * başlık tek satıra iner, üstüne dokununca kartlar yeniden gelir. Bu karar
 * hesap bazında AsyncStorage'da durur (visibility.ts), yönetimin
 * `messages.friend_suggestions` anahtarından bağımsızdır; anahtar kapalıysa
 * şerit zaten hiç çizilmez.
 */
export function FriendSuggestionStrip({ viewerId, reloadToken = 0 }: FriendSuggestionStripProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { startCall } = useCall();
  const { sheet: coinSheet, alertCallError } = useCoinPurchaseSheet(viewerId);
  const { collapsed, ready, toggle } = useSuggestionsCollapsed(viewerId);
  const [items, setItems] = useState<FriendSuggestion[]>([]);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [callingId, setCallingId] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    // Kapalı şerit için aday istemiyoruz: RPC döndürdüğü kişileri "sunuldu"
    // diye işaretleyip havuzu çevirdiği için görünmeyen kartlar kota yer.
    if (collapsed) return undefined;
    let cancelled = false;
    fetchFriendSuggestions(5)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => {
        // İkincil yüzey: yükleme hatası sessizce gizlenir, eldeki liste korunur.
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId, reloadToken, collapsed]);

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

  const pass = useCallback(
    (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      const index = items.findIndex((entry) => entry.id === suggestion.id);
      setItems((prev) => prev.filter((entry) => entry.id !== suggestion.id));
      void dismissFriendSuggestion(suggestion.id).catch(() => {
        // Sunucuya yazılamadıysa kart yerine geri döner.
        setItems((prev) => {
          if (prev.some((entry) => entry.id === suggestion.id)) return prev;
          const next = [...prev];
          next.splice(Math.max(0, Math.min(index, next.length)), 0, suggestion);
          return next;
        });
      });
    },
    [items]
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
        setItems((prev) => prev.filter((entry) => entry.id !== suggestion.id));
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

  /**
   * Dakika ücretli arama: `startCall` görüşme ekranını iyimser olarak açar;
   * bakiye yetersizse satın alma sayfasını öneren uyarı gösterilir.
   */
  const callTarget = useCallback(
    async (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setCallingId(suggestion.id);
      void markFriendSuggestionClicked(suggestion.id).catch(() => undefined);
      try {
        await startCall(suggestion.id);
      } catch (error) {
        alertCallError(error);
      } finally {
        busyRef.current = false;
        setCallingId(null);
      }
    },
    [alertCallError, startCall]
  );

  // Tercih okunmadan bir satır bile çizmiyoruz; yoksa şerit önce açık görünüp
  // sonra tek satıra düşer.
  if (!ready) return null;

  if (collapsed) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('messages.friendSuggestionsShow')}
        hitSlop={8}
        onPress={toggle}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 5,
          marginTop: spacing.xs,
          marginBottom: spacing.sm,
          paddingVertical: 5,
          paddingHorizontal: spacing.sm,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Ionicons name="sparkles" size={12} color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
          {t('messages.friendSuggestions')}
        </AppText>
        <Ionicons name="chevron-down" size={13} color={colors.textSecondary} />
      </Pressable>
    );
  }

  if (items.length === 0) return null;

  return (
    <View style={{ marginTop: spacing.xs, marginBottom: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          marginBottom: spacing.sm,
        }}
      >
        <Ionicons name="sparkles" size={14} color={colors.accent} />
        <AppText
          variant="caption"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ fontWeight: '600', flex: 1 }}
        >
          {t('messages.friendSuggestions')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.friendSuggestionsHide')}
          hitSlop={10}
          onPress={toggle}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            paddingVertical: 3,
            paddingHorizontal: 6,
            borderRadius: radius.full,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
            {t('messages.friendSuggestionsHide')}
          </AppText>
          <Ionicons name="chevron-up" size={13} color={colors.textSecondary} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.xs }}
      >
        {items.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            starting={startingId === suggestion.id}
            calling={callingId === suggestion.id}
            disabled={Boolean(startingId || callingId)}
            onOpen={openProfile}
            onStart={(item) => void startChat(item)}
            onCall={(item) => void callTarget(item)}
            onPass={pass}
          />
        ))}
      </ScrollView>
      {coinSheet}
    </View>
  );
}
