import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import { fetchCoinWallet } from '@/features/coins/api';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import type { CoinWallet } from '@/features/coins/types';
import { CountryField } from '@/features/countries/CountryField';
import { fetchProfilePresence } from '@/features/discover/api';
import type { ProfilePresence } from '@/features/discover/types';
import { formatLastSeen } from '@/features/discover/utils';
import { useFeature } from '@/features/featureControls';
import { GiftOverlay } from '@/features/gifts/GiftOverlay';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { sendProfileGiftWithRetry } from '@/features/gifts/api';
import type { ProfileGiftEvent } from '@/features/gifts/types';
import { fetchProfileStats } from '@/features/profile/api';
import {
  fetchPublicProfileDeduped,
  isPublicProfileFresh,
  readPublicProfileCache,
  writePublicProfileCache,
  type PublicProfileSnapshot,
} from '@/features/profile/publicProfileCache';
import { ProfileHero } from '@/features/profile/components/ProfileHero';
import { fetchFeedPage, fetchFeedSettings, fetchFeedUserSummary } from '@/features/feed/api';
import { ProfilePostGrid } from '@/features/feed/components/FeedGrid';
import type { FeedPost, FeedSettings } from '@/features/feed/types';
import { fetchProfileLevel } from '@/features/frames/api';
import { ProfileLevelBar } from '@/features/frames/components/LevelBadge';
import { LevelDetailSheet } from '@/features/frames/components/LevelDetailSheet';
import type { ProfileLevelInfo } from '@/features/frames/types';
import { FriendButton } from '@/features/friends/FriendButton';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { recordProfileView } from '@/features/tasks/api';
import type { ProfileStats, PublicProfile } from '@/features/profile/types';
import { formatDate } from '@/features/profile/utils';
import { startDirectConversation } from '@/features/messages/api';
import { blockUser, isBlocked, unblockUser } from '@/features/safety/api';
import { StarProfileSection } from '@/features/star/StarProfileSection';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { runWithRetry } from '@/services/retry';

export default function PublicProfileScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const { startCall } = useCall();
  const coins = useCoinPurchaseSheet(user?.id);
  const giftOn = useFeature('profile.gift');
  const framesOn = useFeature('frames.screen');
  const { username, id } = useLocalSearchParams<{ username: string; id?: string }>();

  const cacheKey = id?.trim() ? id.trim() : username ?? '';
  const cached = readPublicProfileCache(cacheKey);

  const [profile, setProfile] = useState<PublicProfile | null>(cached?.profile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(cached?.stats ?? null);
  const [presence, setPresence] = useState<ProfilePresence | null>(cached?.presence ?? null);
  const [loading, setLoading] = useState(!cached);
  const [blocked, setBlocked] = useState(cached?.blocked ?? false);
  const [busy, setBusy] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftWallet, setGiftWallet] = useState<CoinWallet | null>(null);
  const [overlayGift, setOverlayGift] = useState<ProfileGiftEvent | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>(cached?.posts ?? []);
  const [postsReady, setPostsReady] = useState(
    Boolean(cached && (cached.ready || cached.posts.length > 0 || cached.postCount !== null))
  );
  const [postCount, setPostCount] = useState<number | null>(cached?.postCount ?? null);
  const [feedSettings, setFeedSettings] = useState<FeedSettings | null>(cached?.feedSettings ?? null);
  const [levelInfo, setLevelInfo] = useState<ProfileLevelInfo | null>(cached?.levelInfo ?? null);
  const [levelOpen, setLevelOpen] = useState(false);
  const [metricsReady, setMetricsReady] = useState(Boolean(cached?.ready));
  const [loadedAt, setLoadedAt] = useState(cached?.loadedAt ?? 0);

  useEffect(() => {
    if (!profile) return;
    const snapshot: PublicProfileSnapshot = {
      profile,
      stats,
      presence,
      posts,
      postCount,
      feedSettings,
      levelInfo,
      blocked,
      ready: metricsReady,
      loadedAt,
    };
    writePublicProfileCache(cacheKey, snapshot);
    if (profile.id !== cacheKey) writePublicProfileCache(profile.id, snapshot);
  }, [cacheKey, profile, stats, presence, posts, postCount, feedSettings, levelInfo, blocked, metricsReady, loadedAt]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const cachedNow = readPublicProfileCache(cacheKey);

      // Taze önbellekte ağ çalışmaz; sayfa anında açılır. Yalnızca çevrimiçi
      // durumu sessizce ve görüntülenme kaydı düşülür.
      if (isPublicProfileFresh(cachedNow) && cachedNow) {
        setLoading(false);
        fetchProfilePresence(cachedNow.profile.id)
          .then((next) => active && setPresence(next))
          .catch(() => undefined);
        if (user && user.id !== cachedNow.profile.id) {
          recordProfileView(cachedNow.profile.id).catch(() => undefined);
        }
        return () => {
          active = false;
        };
      }

      if (!cachedNow) {
        setLoading(true);
        setError(null);
      }

      const targetId = id?.trim() || null;
      // Dokunuşta başlayan ön yükleme varsa aynı isteğe katılınır (tek ağ turu).
      const target = fetchPublicProfileDeduped({ id: targetId, username });
      let metricsProfileId: string | null = null;
      let metricsGeneration = 0;

      /** Profil satırını beklemeden (önbellekten veya kimlikten) metrikler paralel çekilir. */
      const loadMetrics = (profileId: string) => {
        if (metricsProfileId === profileId) return;
        metricsProfileId = profileId;
        const generation = ++metricsGeneration;
        const live = () => active && generation === metricsGeneration;
        const tasks: Promise<unknown>[] = [
          fetchProfileStats(profileId)
            .then((next) => {
              if (live()) setStats(next);
            })
            .catch(() => {
              if (live() && !cachedNow) setStats(null);
            }),
          fetchProfilePresence(profileId)
            .then((next) => {
              if (live()) setPresence(next);
            })
            .catch(() => {
              if (live() && !cachedNow) setPresence(null);
            }),
        ];
        if (user) {
          tasks.push(
            runWithRetry(() => fetchFeedPage(null, profileId, 30), {
              attempts: 2,
              timeoutMs: 8_000,
              delayMs: 500,
              fallback: 'feed.errors.load',
            })
              .then((page) => {
                if (live()) setPosts(page.items);
              })
              .catch(() => {
                if (live() && !cachedNow) setPosts([]);
              })
              .finally(() => {
                if (live()) setPostsReady(true);
              }),
            fetchFeedUserSummary(profileId)
              .then((summary) => {
                if (live()) setPostCount(summary.postCount);
              })
              .catch(() => {
                if (live() && !cachedNow) setPostCount(null);
              }),
            fetchFeedSettings()
              .then((config) => {
                if (live()) setFeedSettings(config);
              })
              .catch(() => {
                if (live() && !cachedNow) setFeedSettings(null);
              }),
            fetchProfileLevel(profileId)
              .then((next) => {
                if (live()) setLevelInfo(next);
              })
              .catch(() => {
                if (live() && !cachedNow) setLevelInfo(null);
              }),
            isBlocked(profileId)
              .then((isBlockedNow) => {
                if (live()) setBlocked(isBlockedNow);
              })
              .catch(() => undefined)
          );
        }
        void Promise.allSettled(tasks).then(() => {
          if (!live()) return;
          // Önbellek ancak tüm metrikler denendikten sonra taze sayılır.
          setMetricsReady(true);
          setLoadedAt(Date.now());
        });
      };

      // Kimlik veya önbellekteki profil varsa profil satırını beklemeden başlat.
      const earlyMetricId = targetId ?? cachedNow?.profile.id ?? null;
      if (earlyMetricId) loadMetrics(earlyMetricId);

      target
        .then((data) => {
          if (!active) return;
          if (!data) {
            setProfile(null);
            return;
          }
          if (!cachedNow) {
            // Kimlikle erken başlatılan metrikler varsa onları sıfırlama.
            if (!earlyMetricId) {
              setPosts([]);
              setPostCount(null);
              setPostsReady(false);
            }
          } else if (cachedNow.profile.id !== data.id) {
            setStats(null);
            setPresence(null);
            setPosts([]);
            setPostCount(null);
            setLevelInfo(null);
            setPostsReady(false);
            setMetricsReady(false);
            setLoadedAt(0);
          }
          if (earlyMetricId && data.id !== earlyMetricId) {
            setStats(null);
            setPresence(null);
            setPosts([]);
            setPostCount(null);
            setLevelInfo(null);
            setPostsReady(false);
            setMetricsReady(false);
            setLoadedAt(0);
          }
          setProfile(data);
          // Profil satırı hazır olur olmaz iskelet kalkar; alt veriler sessizce dolar.
          setLoading(false);
          if (metricsProfileId !== data.id) loadMetrics(data.id);
          if (user && user.id !== data.id) recordProfileView(data.id).catch(() => undefined);
        })
        .catch(() => {
          if (active && !cachedNow) setError('errors.loadFailed');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
        metricsGeneration += 1;
      };
    }, [username, id, user, cacheKey])
  );

  const isSelf = Boolean(user && profile && user.id === profile.id);
  const lastSeenLabel =
    presence && !presence.isOnline && presence.lastSeenAt
      ? formatLastSeen(presence.lastSeenAt, locale)
      : null;
  const giftContextKey = `${profile?.id ?? 'none'}:${blocked ? 'blocked' : 'visible'}`;
  const [giftContext, setGiftContext] = useState(giftContextKey);
  if (giftContext !== giftContextKey) {
    setGiftContext(giftContextKey);
    setGiftOpen(false);
  }

  function refreshGiftWallet() {
    void fetchCoinWallet()
      .then(setGiftWallet)
      .catch(() => undefined);
  }

  function openGiftSheet() {
    if (!profile || isSelf || blocked) return;
    if (!user) {
      router.push('/login');
      return;
    }
    refreshGiftWallet();
    setGiftOpen(true);
  }

  async function handleGiftSend(giftId: string, quantity: number) {
    if (!profile) return;
    const event = await sendProfileGiftWithRetry(profile.id, giftId, quantity);
    setOverlayGift(event);
    refreshGiftWallet();
  }

  function handleCall() {
    if (!profile) return;
    startCall(profile.id).catch(coins.alertCallError);
  }

  async function handleMessage() {
    if (!profile) return;
    if (!user) {
      router.push('/login');
      return;
    }
    setMessaging(true);
    try {
      const conversationId = await startDirectConversation(profile.id);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
    } finally {
      setMessaging(false);
    }
  }

  async function handleBlockToggle() {
    if (!profile) return;
    if (busy) return;
    if (!user) {
      router.push('/login');
      return;
    }
    if (blocked) {
      setBusy(true);
      setNotice(null);
      try {
        await unblockUser(profile.id);
        setBlocked(false);
        setNotice('safety.unblockSuccess');
      } catch {
        setError('errors.unknown');
      } finally {
        setBusy(false);
      }
      return;
    }

    Alert.alert(t('safety.blockConfirmTitle'), t('safety.blockConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setNotice(null);
          try {
            await blockUser(profile.id);
            setBlocked(true);
            setNotice('safety.blockSuccess');
          } catch {
            setError('errors.unknown');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  function openPost(post: FeedPost) {
    const media = post.media[0];
    const poster = media ? (media.kind === 'photo' ? media.url : media.thumbUrl) : null;
    const index = posts.findIndex((item) => item.id === post.id);
    router.push({
      pathname: '/post/[id]',
      params: {
        id: post.id,
        poster: poster ?? '',
        url: media?.url ?? '',
        kind: media?.kind ?? '',
        mediaId: media?.id ?? '',
        ids: JSON.stringify(posts.map((item) => item.id)),
        index: String(index >= 0 ? index : 0),
      },
    });
  }

  return (
    <Screen scroll padded={false}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={profile ? `@${profile.username}` : t('profile.title')}
          right={
            profile && !isSelf && !loading ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('public.profileActions')}
                hitSlop={10}
                onPress={() => setActionsOpen(true)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="ellipsis-horizontal" size={19} color={colors.text} />
              </Pressable>
            ) : undefined
          }
        />

        {loading ? (
          <View style={{ paddingTop: spacing.lg, gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
              <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.surfaceStrong }} />
              <View style={{ flex: 1, gap: spacing.sm }}>
                <View style={{ height: 14, borderRadius: 7, backgroundColor: colors.surfaceStrong }} />
                <View style={{ width: '70%', height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
              </View>
            </View>
            <View style={{ width: 160, height: 14, borderRadius: 7, backgroundColor: colors.surfaceStrong }} />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: colors.surface }} />
              <View style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: colors.surface }} />
            </View>
          </View>
        ) : !profile ? (
          <Notice tone="error" message={t('public.notFound')} />
        ) : (
          <>
            {notice ? <Notice tone="success" message={t(notice)} /> : null}
            {error ? <Notice tone="error" message={t(error)} /> : null}
            {blocked ? (
              <View style={{ marginTop: spacing.sm }}>
                <Notice tone="info" message={t('public.blockedNotice')} />
              </View>
            ) : null}

            <View style={{ marginTop: spacing.sm }}>
              <ProfileHero
                profile={profile}
                stats={stats}
                postCount={postCount}
                rounded
                online={presence ? presence.isOnline : false}
                verified={profile.identityVerified}
                badges={
                  levelInfo && (levelInfo.level || levelInfo.nextLevel) ? (
                    <ProfileLevelBar
                      level={levelInfo.level}
                      nextLevel={levelInfo.nextLevel}
                      isMaxLevel={levelInfo.isMaxLevel}
                      totalCoins={levelInfo.totalPurchasedCoins}
                      onPress={() => setLevelOpen(true)}
                    />
                  ) : null
                }
                meta={
                  <>
                    {presence ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: radius.full,
                          backgroundColor: presence.isOnline ? colors.successSoft : colors.surface,
                          borderWidth: 1,
                          borderColor: presence.isOnline ? colors.successSoft : colors.border,
                        }}
                      >
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: presence.isOnline ? colors.success : colors.muted,
                          }}
                        />
                        <AppText
                          variant="small"
                          color={presence.isOnline ? colors.success : colors.muted}
                          style={{ fontWeight: '700' }}
                        >
                          {presence.isOnline ? t('discover.online') : t('discover.offline')}
                        </AppText>
                      </View>
                    ) : null}
                    {lastSeenLabel ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: radius.full,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                        }}
                      >
                        <Ionicons name="time-outline" size={12} color={colors.muted} />
                        <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                          {t('discover.lastSeen', { time: lastSeenLabel })}
                        </AppText>
                      </View>
                    ) : null}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: radius.full,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <CountryField code={profile.countryCode} />
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: radius.full,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <Ionicons name="calendar-outline" size={12} color={colors.muted} />
                      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                        {t('public.joined', { date: formatDate(profile.createdAt, locale) })}
                      </AppText>
                    </View>
                  </>
                }
              >
                {isSelf ? (
                  <Button pill label={t('public.editProfile')} onPress={() => router.push('/profile/edit')} />
                ) : blocked ? null : (
                  <>
                    <FriendButton targetUserId={profile.id} />
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Button pill label={t('discover.call')} onPress={handleCall} style={{ flex: 1 }} />
                      <Button
                        pill
                        label={t('messages.startChat')}
                        variant="secondary"
                        loading={messaging}
                        onPress={() => void handleMessage()}
                        style={{ flex: 1 }}
                      />
                    </View>
                    {giftOn ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('gifts.open')}
                        onPress={openGiftSheet}
                        style={({ pressed }) => ({
                          height: 50,
                          // Aynı aksiyon serisindeki pill butonlarla birebir (yarıçap = yükseklik / 2).
                          borderRadius: 25,
                          overflow: 'hidden',
                          opacity: pressed ? 0.86 : 1,
                        })}
                      >
                        <LinearGradient
                          colors={['#FF3DC8', '#A855F7']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: spacing.sm,
                          }}
                        >
                          <Ionicons name="gift" size={19} color="#FFFFFF" />
                          <AppText variant="heading" color="#FFFFFF">
                            {t('gifts.open')}
                          </AppText>
                        </LinearGradient>
                      </Pressable>
                    ) : null}
                  </>
                )}
              </ProfileHero>
            </View>
          </>
        )}

        {!loading && profile && user && !blocked ? (
          <StarProfileSection userId={profile.id} />
        ) : null}
      </View>

      {!loading && profile && user && !blocked ? (
        <>
          <View
            style={{
              paddingHorizontal: spacing.xl,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: spacing.lg,
              marginBottom: spacing.sm,
            }}
          >
            <Ionicons name="grid-outline" size={15} color={colors.muted} />
            <AppText variant="heading" style={{ flex: 1 }}>
              {t('feed.posts')}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {postCount === null ? '—' : t('feed.postCount', { count: postCount })}
            </AppText>
          </View>
          {posts.length > 0 ? (
            <ProfilePostGrid items={posts} onPressPost={openPost} />
          ) : !postsReady ? (
            // Ön yüklenmiş profilde gönderiler gelene kadar "boş" mesajı gösterme.
            <View style={{ paddingHorizontal: spacing.xl, flexDirection: 'row', gap: 3 }}>
              {[0, 1, 2].map((key) => (
                <View
                  key={key}
                  style={{
                    flex: 1,
                    aspectRatio: 1,
                    borderRadius: radius.sm,
                    backgroundColor: colors.surface,
                  }}
                />
              ))}
            </View>
          ) : (
            <View style={{ paddingHorizontal: spacing.xl }}>
              <View
                style={{
                  paddingVertical: spacing.xl,
                  alignItems: 'center',
                  gap: spacing.sm,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                }}
              >
                <Ionicons name="images-outline" size={24} color={colors.muted} />
                <AppText variant="caption" color={colors.muted}>
                  {t('feed.emptyProfile')}
                </AppText>
              </View>
            </View>
          )}
          <View style={{ height: spacing.xl }} />
        </>
      ) : null}

      {/* Bildir ve engelle işlemleri başlıktaki üç noktalı menüye taşındı. */}
      <BottomSheet
        visible={actionsOpen}
        title={t('public.profileActions')}
        onClose={() => setActionsOpen(false)}
      >
        <SheetAction
          icon="flag-outline"
          label={t('safety.report')}
          onPress={() => {
            setActionsOpen(false);
            if (!user) {
              router.push('/login');
              return;
            }
            if (profile) {
              router.push({ pathname: '/report/[userId]', params: { userId: profile.id } });
            }
          }}
        />
        <SheetAction
          icon={blocked ? 'ban-outline' : 'ban'}
          label={blocked ? t('safety.unblock') : t('safety.block')}
          tone={blocked ? 'default' : 'danger'}
          onPress={() => {
            setActionsOpen(false);
            if (blocked) {
              void handleBlockToggle();
              return;
            }
            // Kapanan modal ile aynı karede Alert açmak iOS'ta sessizce
            // yutulabiliyor; sheet'in solma süresi kadar beklenir.
            setTimeout(() => void handleBlockToggle(), 260);
          }}
        />
      </BottomSheet>

      {/* Seviye rozeti bakılan kullanıcının seviyesini açar; vitrin yalnızca kendi profilinde. */}
      {profile && levelInfo ? (
        <LevelDetailSheet
          visible={levelOpen}
          username={profile.username}
          info={levelInfo}
          onClose={() => setLevelOpen(false)}
          onOpenFrames={profile.id === user?.id && framesOn ? () => router.push('/frames') : undefined}
        />
      ) : null}

      {profile && user && giftOn ? (
        <Modal
          visible={giftOpen}
          transparent
          animationType="none"
          statusBarTranslucent
          onRequestClose={() => setGiftOpen(false)}
        >
          <GiftSheet
            visible={giftOpen}
            wallet={giftWallet}
            onClose={() => setGiftOpen(false)}
            onSend={handleGiftSend}
            onOpenCoinShop={() => {
              setGiftOpen(false);
              router.push({ pathname: '/wallet', params: { tab: 'packages' } });
            }}
            subtitleKey="gifts.sheet.subtitleProfile"
          />
        </Modal>
      ) : null}
      {overlayGift && user ? (
        <Modal visible transparent animationType="none" statusBarTranslucent>
          <GiftOverlay
            key={overlayGift.eventId}
            event={overlayGift}
            selfId={user.id}
            onDone={() => setOverlayGift(null)}
          />
        </Modal>
      ) : null}
      {coins.sheet}
    </Screen>
  );
}
