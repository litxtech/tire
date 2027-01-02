import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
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
  setPublisherRoomSuggestionsEnabled,
  setPublisherSuggestionHidden,
  type FriendSuggestion,
} from '../api';

interface PublisherSuggestionsStripProps {
  /** Sohbet önbelleğini tohumlamak için oturumdaki kullanıcı kimliği. */
  viewerId: string;
  /** Erkek yükleyen şeridi oda ayarında açık mı? */
  enabled: boolean;
  /** Platform yöneticisi ya da oda moderatörü/sahibi: gizle/kapat kontrolleri görünür. */
  canManage: boolean;
  /** Aç/kapat değişince oda politikasını tazelemek için. */
  onReloadRoom?: () => void;
}

const AVATAR_SIZE = 40;
const AVATAR_RING_SIZE = 48;
const CARD_WIDTH = 76;
const AVATAR_RING_COLORS = ['#C4B5FD', '#7DD3FC', '#F9A8D4'] as const;
const AVATAR_RING_HIDDEN_COLORS = ['#CBD5E1', '#94A3B8'] as const;

interface PublisherSuggestionAvatarProps {
  suggestion: FriendSuggestion;
  starting: boolean;
  hiddenBusy: boolean;
  disabled: boolean;
  canManage: boolean;
  onOpen: (suggestion: FriendSuggestion) => void;
  onMessage: (suggestion: FriendSuggestion) => void;
  onToggleHidden: (suggestion: FriendSuggestion) => void;
}

/**
 * Modern avatar kartı: ferah halka içinde büyük yuvarlak avatar, çevrimiçi
 * noktası, isim/@kullanıcıadı ve tek dokunuşluk "Mesaj" düğmesi. Yönetici için
 * sağ üstteki göz düğmesi kişiyi gizler / gizden çıkarır.
 */
const PublisherSuggestionAvatar = memo(function PublisherSuggestionAvatar({
  suggestion,
  starting,
  hiddenBusy,
  disabled,
  canManage,
  onOpen,
  onMessage,
  onToggleHidden,
}: PublisherSuggestionAvatarProps) {
  const { t } = useI18n();
  const name = peerName(suggestion);
  const hidden = suggestion.isHidden;

  return (
    <View
      style={{
        width: CARD_WIDTH,
        paddingHorizontal: 3,
        paddingTop: 5,
        paddingBottom: 5,
        borderRadius: radius.md,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: hidden ? colors.accent : colors.border,
        alignItems: 'center',
        gap: 2.5,
        opacity: hidden ? 0.74 : 1,
      }}
    >
      {canManage ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            hidden
              ? `${t('rooms.publisherSuggestionsUnhide')} ${name}`
              : `${t('rooms.publisherSuggestionsHide')} ${name}`
          }
          accessibilityState={{ busy: hiddenBusy }}
          disabled={disabled || hiddenBusy}
          hitSlop={8}
          onPress={() => onToggleHidden(suggestion)}
          style={({ pressed }) => ({
            position: 'absolute',
            top: 1,
            right: 1,
            zIndex: 2,
            width: 20,
            height: 20,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: hidden ? colors.accent : colors.background,
            borderWidth: 1,
            borderColor: hidden ? colors.accent : colors.border,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          {hiddenBusy ? (
            <ActivityIndicator size="small" color={hidden ? colors.onPrimary : colors.textSecondary} />
          ) : (
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={11}
              color={hidden ? colors.onPrimary : colors.textSecondary}
            />
          )}
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        disabled={disabled}
        onPress={() => onOpen(suggestion)}
        style={({ pressed }) => ({
          alignItems: 'center',
          gap: 3,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <View
          style={{
            width: AVATAR_RING_SIZE,
            height: AVATAR_RING_SIZE,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LinearGradient
            colors={hidden ? [...AVATAR_RING_HIDDEN_COLORS] : [...AVATAR_RING_COLORS]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: AVATAR_RING_SIZE,
              height: AVATAR_RING_SIZE,
              borderRadius: AVATAR_RING_SIZE / 2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: AVATAR_RING_SIZE - 4,
                height: AVATAR_RING_SIZE - 4,
                borderRadius: (AVATAR_RING_SIZE - 4) / 2,
                backgroundColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Avatar
                uri={suggestion.avatarUrl}
                name={name}
                size={AVATAR_SIZE}
                userId={suggestion.id}
                storyRing={false}
              />
            </View>
          </LinearGradient>
          {suggestion.isOnline ? (
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: colors.success,
                borderWidth: 1.5,
                borderColor: colors.background,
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
          gap={2}
          style={{ fontWeight: '700', flexShrink: 1, fontSize: 10.5 }}
          rowStyle={{ justifyContent: 'center', maxWidth: '100%' }}
          trailing={
            suggestion.identityVerified ? (
              <VerifiedBadge gender={resolveBadgeGender(suggestion.gender)} size={9} />
            ) : null
          }
        />
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ maxWidth: '100%', fontSize: 8.5 }}
        >
          @{suggestion.username}
        </AppText>

        {hidden ? (
          <View
            style={{
              paddingHorizontal: 5,
              paddingVertical: 0,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
            }}
          >
            <AppText
              variant="small"
              color={colors.accent}
              style={{ fontSize: 8, fontWeight: '800' }}
            >
              {t('rooms.publisherSuggestionsHiddenBadge')}
            </AppText>
          </View>
        ) : null}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('rooms.publisherSuggestionMessage')} ${name}`}
        accessibilityState={{ disabled: disabled, busy: starting }}
        disabled={disabled}
        onPress={() => onMessage(suggestion)}
        style={({ pressed }) => ({
          height: 22,
          width: '100%',
          borderRadius: radius.full,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 2,
          paddingHorizontal: 3,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {starting ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons name="chatbubble-ellipses-outline" size={10} color={colors.onPrimary} />
            <AppText
              variant="small"
              color={colors.onPrimary}
              numberOfLines={1}
              style={{ fontSize: 9, fontWeight: '800' }}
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
 * "Sigo Yayıncılar" grubunun en üstünde sabit duran modern erkek yükleyen
 * avatar şeridi.
 *
 * - Kadın yayıncılar: yalnız yönetici tarafından gizlenmemiş, son 30 günde
 *   yükleme yapan erkeklerin modern avatarlarını görür; şerit kapalıysa hiç
 *   çizilmez.
 * - Yönetici (platform izni ya da oda moderatörü/sahibi): tüm adayları görür;
 *   her avatardaki göz düğmesiyle kişiyi gizler/açar, başlıktaki düğmeyle tüm
 *   şeridi kapatır/açar. Şerit kapalıyken yöneticiye kompakt "kapalı" çubuğu
 *   görünür. Başlıktaki ok düğmesi sohbet alanını ferahlatmak için şeridi
 *   yalnızca başlık satırına toplar.
 */
export function PublisherSuggestionsStrip({
  viewerId,
  enabled,
  canManage,
  onReloadRoom,
}: PublisherSuggestionsStripProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState<FriendSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Şerit varsayılan olarak başlık satırına toplanır: sohbet alanı ilk açılışta
  // ferah kalır; tek dokunuşla avatarlar açılır. Başlıktaki küçük avatar
  // önizlemesi ve sayı, kapalıyken de şeridin kullanışlı kalmasını sağlar.
  const [collapsed, setCollapsed] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [hideBusyId, setHideBusyId] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchPublisherRoomSuggestions(10)
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setLoadError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId, enabled, canManage, reloadTick]);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    setReloadTick((value) => value + 1);
  }, []);

  const openProfile = useCallback(
    (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      if (!suggestion.isHidden) {
        void markFriendSuggestionClicked(suggestion.id).catch(() => undefined);
      }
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
      if (!suggestion.isHidden) {
        void markFriendSuggestionClicked(suggestion.id).catch(() => undefined);
      }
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

  const toggleHidden = useCallback(
    async (suggestion: FriendSuggestion) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setHideBusyId(suggestion.id);
      try {
        const hiddenIds = await setPublisherSuggestionHidden(suggestion.id, !suggestion.isHidden);
        const hiddenSet = new Set(hiddenIds);
        setItems((prev) =>
          prev
            .map((item) => ({ ...item, isHidden: hiddenSet.has(item.id) }))
            .sort((a, b) => Number(b.isHidden) - Number(a.isHidden))
        );
      } catch {
        Alert.alert(t('messages.errorTitle'), t('rooms.settingsFailed'));
      } finally {
        busyRef.current = false;
        setHideBusyId(null);
      }
    },
    [t]
  );

  const toggleEnabled = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setToggling(true);
    try {
      await setPublisherRoomSuggestionsEnabled(!enabled);
      if (!enabled) setLoading(true);
      onReloadRoom?.();
    } catch {
      Alert.alert(t('messages.errorTitle'), t('rooms.settingsFailed'));
    } finally {
      busyRef.current = false;
      setToggling(false);
    }
  }, [enabled, onReloadRoom, t]);

  // Şerit kapalı: normal kullanıcı hiçbir şey görmez; yönetici kompakt
  // "kapalı" çubuğundan tek dokunuşla yeniden açar.
  if (!enabled) {
    if (!canManage) return null;
    return (
      <View
        style={{
          marginTop: spacing.xs,
          marginBottom: spacing.xs,
          marginHorizontal: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: 8,
          paddingVertical: 5,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Ionicons name="eye-off-outline" size={13} color={colors.muted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="caption" style={{ fontWeight: '800', fontSize: 11.5 }} numberOfLines={1}>
            {t('rooms.publisherSuggestionsClosedTitle')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 9.5 }}>
            {t('rooms.publisherSuggestionsClosedHint')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('rooms.publisherSuggestionsReopen')}
          accessibilityState={{ busy: toggling }}
          disabled={toggling}
          hitSlop={6}
          onPress={() => void toggleEnabled()}
          style={({ pressed }) => ({
            paddingHorizontal: 9,
            height: 26,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 3,
            backgroundColor: colors.primary,
            opacity: pressed || toggling ? 0.8 : 1,
          })}
        >
          {toggling ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <>
              <Ionicons name="eye-outline" size={11} color={colors.onPrimary} />
              <AppText
                variant="small"
                color={colors.onPrimary}
                style={{ fontSize: 10, fontWeight: '800' }}
              >
                {t('rooms.publisherSuggestionsReopen')}
              </AppText>
            </>
          )}
        </Pressable>
      </View>
    );
  }

  if (!canManage && items.length === 0) return null;

  return (
    <View
      style={{
        marginTop: spacing.xs,
        marginBottom: spacing.xs,
        marginHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[colors.lobbyGlow, colors.lobbyGlowAlt]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 34, opacity: 0.06 }}
      />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 8,
          paddingTop: 5,
          paddingBottom: collapsed ? 5 : 2,
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accentSoft,
          }}
        >
          <Ionicons
            name={canManage ? 'people' : 'sparkles'}
            size={12}
            color={colors.accent}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ fontWeight: '800', fontSize: 11.5 }}
          >
            {canManage
              ? t('rooms.publisherSuggestionsAdminTitle')
              : t('rooms.publisherSuggestionsTitle')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 9.5 }}>
            {canManage
              ? t('rooms.publisherSuggestionsAdminHint')
              : t('rooms.publisherSuggestionsCount', { count: items.length })}
          </AppText>
        </View>
        {collapsed && items.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 1 }}>
            {items.slice(0, 3).map((suggestion, index) => (
              <View
                key={suggestion.id}
                style={{
                  marginLeft: index === 0 ? 0 : -7,
                  borderRadius: 11,
                  borderWidth: 1.5,
                  borderColor: colors.surface,
                  opacity: suggestion.isHidden ? 0.5 : 1,
                }}
              >
                <Avatar
                  uri={suggestion.avatarUrl}
                  name={peerName(suggestion)}
                  size={20}
                  userId={suggestion.id}
                  storyRing={false}
                />
              </View>
            ))}
          </View>
        ) : collapsed ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : null}
        {canManage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.publisherSuggestionsCloseAll')}
            accessibilityState={{ busy: toggling }}
            disabled={toggling}
            hitSlop={6}
            onPress={() => void toggleEnabled()}
            style={({ pressed }) => ({
              height: 24,
              paddingHorizontal: 7,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.background,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              opacity: pressed || toggling ? 0.75 : 1,
            })}
          >
            {toggling ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : (
              <Ionicons name="eye-off-outline" size={11} color={colors.textSecondary} />
            )}
            <AppText
              variant="small"
              color={colors.textSecondary}
              numberOfLines={1}
              style={{ fontSize: 9.5, fontWeight: '800' }}
            >
              {t('rooms.publisherSuggestionsCloseAll')}
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            collapsed
              ? t('rooms.publisherSuggestionsExpand')
              : t('rooms.publisherSuggestionsCollapse')
          }
          accessibilityState={{ expanded: !collapsed }}
          hitSlop={6}
          onPress={() => setCollapsed((value) => !value)}
          style={({ pressed }) => ({
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Ionicons
            name={collapsed ? 'chevron-down' : 'chevron-up'}
            size={13}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>

      {collapsed ? null : loading && items.length === 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: spacing.md,
            paddingBottom: 8,
            paddingTop: 1,
          }}
        >
          <ActivityIndicator size="small" color={colors.accent} />
          <AppText variant="small" color={colors.muted}>
            {t('common.loading')}
          </AppText>
        </View>
      ) : loadError && items.length === 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingBottom: 8,
            paddingTop: 1,
          }}
        >
          <Ionicons name="cloud-offline-outline" size={16} color={colors.muted} />
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }} numberOfLines={2}>
            {t('errors.loadFailed')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={retryLoad}
            hitSlop={6}
            style={({ pressed }) => ({
              height: 26,
              paddingHorizontal: 10,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      ) : items.length === 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: spacing.md,
            paddingBottom: 8,
            paddingTop: 1,
          }}
        >
          <Ionicons name="person-add-outline" size={15} color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            {t('rooms.publisherSuggestionsEmpty')}
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            gap: 8,
            paddingHorizontal: 8,
            paddingBottom: 8,
            paddingTop: 1,
          }}
        >
          {items.map((suggestion) => (
            <PublisherSuggestionAvatar
              key={suggestion.id}
              suggestion={suggestion}
              starting={startingId === suggestion.id}
              hiddenBusy={hideBusyId === suggestion.id}
              disabled={Boolean(startingId) || Boolean(hideBusyId)}
              canManage={canManage}
              onOpen={openProfile}
              onMessage={(item) => void startChat(item)}
              onToggleHidden={(item) => void toggleHidden(item)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
