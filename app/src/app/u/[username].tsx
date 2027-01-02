import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { useScrollPresence } from '@/features/avatarBuilder/useScrollPresence';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdminProfilePanel,
  AdminProfileTriggerButton,
  useAdminProfileMe,
} from '@/features/admin/AdminProfilePanel';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { fetchCoinWallet } from '@/features/coins/api';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import type { CoinWallet } from '@/features/coins/types';
import { AgencyProfileTag } from '@/features/agencies/components/AgencyProfileTag';
import { AgencyProfileSection } from '@/features/agencies/components/AgencyProfileSection';
import { useAgencyProfile } from '@/features/agencies/useAgencyProfile';
import { CountryField } from '@/features/countries/CountryField';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { fetchProfilePresence } from '@/features/discover/api';
import type { ProfilePresence } from '@/features/discover/types';
import { formatLastSeen } from '@/features/discover/utils';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { GiftOverlay } from '@/features/gifts/GiftOverlay';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { sendProfileGiftWithRetry } from '@/features/gifts/api';
import type { ProfileGiftEvent } from '@/features/gifts/types';
import { PeerNetworkChip } from '@/features/network/PeerNetworkChip';
import { fetchProfileStats, setCoverCompanionHidden } from '@/features/profile/api';
import { patchMyProfileCache } from '@/features/profile/myProfileCache';
import {
  fetchPublicProfileDeduped,
  isPublicProfileFresh,
  patchPublicProfileCache,
  readPublicProfileCache,
  writePublicProfileCache,
  type PublicProfileSnapshot,
} from '@/features/profile/publicProfileCache';
import { OfficialSupportProfile } from '@/features/profile/components/OfficialSupportProfile';
import { ProfileHero } from '@/features/profile/components/ProfileHero';
import { ProfileRelations } from '@/features/profile/components/ProfileRelations';
import { fetchFeedPage, fetchFeedSettings, fetchFeedUserSummary } from '@/features/feed/api';
import { ProfilePostGrid } from '@/features/feed/components/FeedGrid';
import type { FeedPost, FeedSettings } from '@/features/feed/types';
import { fetchProfileLevel } from '@/features/frames/api';
import { ProfileLevelBar } from '@/features/frames/components/LevelBadge';
import { LevelDetailSheet } from '@/features/frames/components/LevelDetailSheet';
import type { ProfileLevelInfo } from '@/features/frames/types';
import {
  isFemaleBroadcasterGender,
  useBroadcasterLevel,
} from '@/features/broadcasterLevels/cache';
import { BroadcasterLevelBar } from '@/features/broadcasterLevels/BroadcasterLevelCard';
import { FriendButton } from '@/features/friends/FriendButton';
import type { FriendState } from '@/features/friends/types';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { recordProfileView } from '@/features/tasks/api';
import type { ProfileStats, PublicProfile } from '@/features/profile/types';
import { startDirectConversation } from '@/features/messages/api';
import { blockUser, isBlocked, unblockUser } from '@/features/safety/api';
import { StarProfileSection } from '@/features/star/StarProfileSection';
import { fetchCallAffordance, fetchSupporterTier } from '@/features/supporter/api';
import { CallAffordChip } from '@/features/supporter/components/CallAffordChip';
import { SupporterBadge } from '@/features/supporter/components/SupporterBadge';
import type { CallAffordance, SupporterTier } from '@/features/supporter/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { runWithRetry } from '@/services/retry';

/**
 * Rota parametresini her zaman tek metne indirger. Aynı sorgu anahtarı birden
 * çok kez gelirse (`?id=a&id=b`) expo-router dizi döndürür; dizi üzerinde
 * `.trim()` çağırmak çizim sırasında TypeError fırlatır.
 */
function firstRouteParam(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : '';
}

export default function PublicProfileScreen() {
  return (
    <FeatureGuard feature="profile.public_screen" fallback="/">
      <PublicProfileScreenInner />
    </FeatureGuard>
  );
}

function PublicProfileScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const adminMe = useAdminProfileMe(user?.id ?? null);
  const { startCall } = useCall();
  const canCallCallee = useCallableCallee();
  const coins = useCoinPurchaseSheet(user?.id);
  const giftOn = useFeature('profile.gift');
  const framesOn = useFeature('frames.screen');
  const networkSpeedOn = useFeature('app.network_speed');
  const params = useLocalSearchParams<{
    username?: string | string[];
    id?: string | string[];
  }>();
  const username = firstRouteParam(params.username).trim();
  const id = firstRouteParam(params.id).trim();

  const cacheKey = id || username;
  const cached = readPublicProfileCache(cacheKey);

  const [profile, setProfile] = useState<PublicProfile | null>(cached?.profile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(cached?.stats ?? null);
  const [presence, setPresence] = useState<ProfilePresence | null>(cached?.presence ?? null);
  const [loading, setLoading] = useState(!cached);
  const [blocked, setBlocked] = useState(cached?.blocked ?? false);
  // Arkadaşlık durumu hedef kullanıcıya bağlı tutulur; profil değişince eski
  // durum kendiliğinden geçersiz sayılır (effect içinde setState gerekmez).
  const [friendRelation, setFriendRelation] = useState<{
    userId: string;
    state: FriendState;
  } | null>(null);
  // Destekçi seviyesi + "arayabilir" göstergesi hedefe bağlı tutulur; sunucu
  // yalnızca kadın görüntüleyen → erkek hedef yönünde doldurur.
  const [supportInfo, setSupportInfo] = useState<{
    userId: string;
    tier: SupporterTier | null;
    affordance: CallAffordance | null;
  } | null>(null);
  const profileId = profile?.id ?? null;
  // Sigo resmî destek hesabı (@sigo): kişisel profil alanları (bayrak, karakter,
  // dakika ücreti, arama vb.) gösterilmez; modern destek profili çizilir.
  const isOfficialAccount = isOfficialSigoAccount(profileId);
  const broadcasterLevel = useBroadcasterLevel(profileId);
  // Kadın yayıncılarda eski coin seviyesi tamamen kapatılır; sunucu bayrağı
  // gelene kadar cinsiyet ipucuyla eski seviyenin bir an görünmesi engellenir.
  const isBroadcaster = broadcasterLevel
    ? broadcasterLevel.isBroadcaster
    : isFemaleBroadcasterGender(profile?.gender);
  const friendState =
    friendRelation && friendRelation.userId === (profileId ?? '') ? friendRelation.state : null;
  const handleFriendState = useCallback(
    (state: FriendState) => {
      if (!profileId) return;
      setFriendRelation({ userId: profileId, state });
    },
    [profileId]
  );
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
  // Açık yönetici paneli hedef profile bağlıdır; profil değişince kendiliğinden kapanır.
  const [adminPanelFor, setAdminPanelFor] = useState<string | null>(null);
  const adminPanelOpen = Boolean(profileId && adminPanelFor === profileId);
  // Karakter sahnesi görünürken canlı video oynar; aşağı kaydırınca durur.
  const heroPresence = useScrollPresence(420);

  // Ajans kimliği: kapak resmi profil kapağının yerine geçer, alt panel de aynı
  // nesneyi paylaşır. Ajans olmayan profilde RPC null döner; tek istek fazladan.
  const agencyPanelOn = useFeature('profile.agency_panel');
  const agencyProfile = useAgencyProfile(agencyPanelOn ? profile?.id ?? null : null, {
    enabled: agencyPanelOn,
  });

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

      const targetId = id || null;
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

  // Kendi profilim bu ekranda açıldıysa kapaktaki yan karakteri ilişkiyi
  // bozmadan kaldırabilirim (profil sekmesindeki "Kaldır" düğmesiyle aynı).
  const hideCoverCompanion = useCallback(() => {
    if (!profile || !user || user.id !== profile.id) return;
    const ownerId = user.id;
    Alert.alert(t('profile.companion.hideTitle'), t('profile.companion.hideBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.companion.hideConfirm'),
        style: 'destructive',
        onPress: () => {
          void setCoverCompanionHidden(true)
            .then((hidden) => {
              if (!hidden) return;
              setProfile((prev) => (prev ? { ...prev, coverCompanionHidden: true } : prev));
              patchMyProfileCache(ownerId, { coverCompanionHidden: true });
              patchPublicProfileCache(ownerId, { coverCompanionHidden: true });
            })
            .catch(() => {
              Alert.alert(t('profile.companion.hideError'));
            });
        },
      },
    ]);
  }, [profile, user, t]);
  useEffect(() => {
    if (!profileId || !user || profileId === user.id) return undefined;
    let active = true;
    void Promise.all([
      fetchSupporterTier(profileId).catch(() => null),
      fetchCallAffordance(profileId).catch(() => null),
    ]).then(([tier, affordance]) => {
      if (active) setSupportInfo({ userId: profileId, tier, affordance });
    });
    return () => {
      active = false;
    };
  }, [profileId, user]);
  const supportForProfile =
    supportInfo &&
    profileId &&
    supportInfo.userId === profileId &&
    user &&
    user.id !== profileId &&
    !blocked
      ? supportInfo
      : null;
  const agencyData = agencyPanelOn ? agencyProfile.agency : null;
  // Ajans etiketi ajans sahibi veya aktif üye/temsilci profillerinde; ajans
  // kimlik hesaplarının kendi vitrin kartı ve kapağı ise yalnız kimlik
  // profilinde çizilir.
  const showAgencyTag =
    Boolean(agencyData && (agencyData.isOwnerProfile || agencyData.isMemberProfile)) && !blocked;
  const agencyIsIdentityProfile = Boolean(agencyData && agencyData.agencyUserId === profile?.id);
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

  function refreshAdminProfile() {
    const pid = profile?.id;
    if (!pid) return;
    void fetchPublicProfileDeduped({ id: pid })
      .then((next) => {
        if (!next) return;
        setProfile(next);
        fetchProfilePresence(pid)
          .then((nextPresence) => {
            if (nextPresence) setPresence(nextPresence);
          })
          .catch(() => undefined);
        agencyProfile.refresh();
      })
      .catch(() => undefined);
  }

  function handleAdminDeleted() {
    setAdminPanelFor(null);
    const handle = profile?.username ? `@${profile.username}` : 'Kullanıcı';
    const leave = () => {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
    };
    setTimeout(() => {
      Alert.alert('Hesap silindi', `${handle} hesabı silindi; kurtarma arşivine taşındı.`, [
        { text: t('common.ok'), onPress: leave },
      ]);
    }, 160);
  }

  // Yalnızca kadınlar aranabilir (calls.women_only_callees); kural sunucuda
  // create_call içinde de denetlenir, burada yalnızca düğme gizlenir.
  const calleeCallable = profile ? canCallCallee(profile.gender) : true;

  function handleCall() {
    if (!profile || !calleeCallable) return;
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

  /** Resmî profildeki "Coin Satın Al" eylemi: aynı uygulama içi paket sayfası. */
  function handleBuyCoins() {
    if (!user) {
      router.push('/login');
      return;
    }
    coins.open();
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
    <View style={{ flex: 1 }}>
    <Screen
      scroll
      padded={false}
      onScroll={heroPresence.onScroll}
      scrollEventThrottle={64}
    >
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={profile ? `@${profile.username}` : t('profile.title')}
          right={
            profile && !isSelf && !loading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {adminMe ? (
                  <AdminProfileTriggerButton
                    variant="header"
                    onPress={() => {
                      setActionsOpen(false);
                      setAdminPanelFor(profileId);
                    }}
                  />
                ) : null}
                {!isOfficialAccount ? (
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
                ) : null}
              </View>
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
              {isOfficialAccount ? (
                <OfficialSupportProfile
                  profile={profile}
                  onMessage={() => void handleMessage()}
                  onBuyCoins={handleBuyCoins}
                  onHelp={() => router.push('/help')}
                  messaging={messaging}
                />
              ) : (
              <ProfileHero
                profile={profile}
                stats={stats}
                postCount={postCount}
                liveVideo={heroPresence.present}
                visitShow={!isSelf}
                showCharacterNotices={isSelf}
                onHideCompanion={isSelf ? hideCoverCompanion : undefined}
                online={presence ? presence.isOnline : false}
                verified={profile.identityVerified}
                badges={
                  isBroadcaster ? (
                    broadcasterLevel?.isBroadcaster ? (
                      <BroadcasterLevelBar info={broadcasterLevel} />
                    ) : null
                  ) : levelInfo && (levelInfo.level || levelInfo.nextLevel) ? (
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
                    {showAgencyTag && agencyData ? (
                      <AgencyProfileTag agency={agencyData} profileUserId={profile.id} />
                    ) : null}
                    {supportForProfile?.tier ? (
                      <SupporterBadge tier={supportForProfile.tier} size="sm" />
                    ) : null}
                    {supportForProfile?.affordance ? (
                      <CallAffordChip
                        affordable={supportForProfile.affordance.canAfford}
                        welcomeCall={supportForProfile.affordance.welcomeCall}
                      />
                    ) : null}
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
                    {!isSelf && networkSpeedOn && presence?.speedMbps != null ? (
                      <PeerNetworkChip mbps={presence.speedMbps} variant="themed" />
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
                    {!isOfficialSigoAccount(profile.id) ? (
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
                    ) : null}
                  </>
                }
              >
                {isSelf ? (
                  <Button pill label={t('public.editProfile')} onPress={() => router.push('/profile/edit')} />
                ) : blocked ? null : (
                  <>
                    {/* Buton düzeni: tam genişlik görüşme, altında yan yana
                        arkadaş + mesaj, en altta tam genişlik hediye. Arkadaşlık
                        durumu (istek gönderildi/gelen istek/arkadaş) uzun
                        etiketleriyle yarım genişliğe sığmadığı için o
                        durumlarda arkadaş kontrolleri tam satıra geçer. */}
                    {calleeCallable ? (
                      <Button pill label={t('discover.call')} onPress={handleCall} />
                    ) : null}
                    {friendState && friendState !== 'none' ? (
                      <>
                        <FriendButton
                          targetUserId={profile.id}
                          onChange={handleFriendState}
                        />
                        <Button
                          pill
                          label={t('messages.startChat')}
                          variant="secondary"
                          loading={messaging}
                          onPress={() => void handleMessage()}
                        />
                      </>
                    ) : (
                      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                        <FriendButton
                          targetUserId={profile.id}
                          onChange={handleFriendState}
                          containerStyle={{ flex: 1 }}
                        />
                        <Button
                          pill
                          label={t('messages.startChat')}
                          variant="secondary"
                          loading={messaging}
                          onPress={() => void handleMessage()}
                          style={{ flex: 1 }}
                        />
                      </View>
                    )}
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
                {!blocked ? (
                  <ProfileRelations
                    userId={profile.id}
                    ownerCharacter={profile.avatarCharacter}
                    ownerAvatarUrl={profile.avatarUrl}
                    ownerName={profile.username}
                  />
                ) : null}
              </ProfileHero>
              )}
            </View>
          </>
        )}

        {!loading && profile && user && !blocked && !isOfficialAccount ? (
          <>
            {/* Ajans kimliği için panel; kapılardan geçmezse hiç çizilmez. */}
            {agencyIsIdentityProfile && agencyData ? (
              <AgencyProfileSection
                userId={profile.id}
                agency={agencyData}
                onChanged={agencyProfile.refresh}
              />
            ) : null}
            <StarProfileSection userId={profile.id} />
          </>
        ) : null}
      </View>

      {!loading && profile && user && !blocked && !isOfficialAccount ? (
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
      {profile && levelInfo && !isBroadcaster ? (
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
    {adminMe && profile && !isSelf ? (
      <AdminProfilePanel
        key={profile.id}
        me={adminMe}
        target={{
          id: profile.id,
          username: profile.username,
          name:
            [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || null,
          avatarUrl: profile.avatarUrl,
        }}
        visible={adminPanelOpen}
        onClose={() => setAdminPanelFor(null)}
        onChanged={refreshAdminProfile}
        onDeleted={handleAdminDeleted}
      />
    ) : null}
    </View>
  );
}
