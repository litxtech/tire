import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { AgencyShortcut } from '@/features/agency/AgencyShortcut';
import { CountryField } from '@/features/countries/CountryField';
import {
  deleteFeedPost,
  fetchFeedPage,
  fetchFeedProfileTabList,
  fetchFeedSettings,
  fetchFeedUserSummary,
  setFeedPostState,
  toFeedError,
} from '@/features/feed/api';
import { ProfilePostGrid } from '@/features/feed/components/FeedGrid';
import { isFeedDirty, markFeedDirty } from '@/features/feed/refreshFlag';
import { useUploadJobs } from '@/features/feed/uploadQueue';
import type {
  FeedPost,
  FeedPostState,
  FeedProfileTab,
  FeedSettings,
} from '@/features/feed/types';
import { fetchAvatarFrameStore } from '@/features/frames/api';
import { ProfileLevelCard } from '@/features/frames/components/LevelBadge';
import { useFramesLiveState } from '@/features/frames/live';
import type { AvatarFrameStore } from '@/features/frames/types';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { fetchMyProfile, fetchProfileStats } from '@/features/profile/api';
import { publishMyAvatar } from '@/features/profile/avatarStore';
import { AVATAR_REWARD_FEATURE, FIRST_AVATAR_REWARD_COINS } from '@/features/profile/avatarReward';
import { ProfileFinanceShortcuts } from '@/features/profile/components/ProfileFinanceShortcuts';
import { PrivateCollectionShortcuts } from '@/features/privatePhotos/components/PrivateCollectionShortcuts';
import { ProfileHero } from '@/features/profile/components/ProfileHero';
import { ProfileHeroActions } from '@/features/profile/components/ProfileHeroActions';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import type { MyProfile, ProfileStats } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { consumeProfileDirty } from '@/features/profile/refreshFlag';
import { StarProfileSection } from '@/features/star/StarProfileSection';
import { useSupportUnread } from '@/features/support/unread';
import { useTheme } from '@/features/theme/ThemeProvider';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { DataError } from '@/services/dataErrors';
import { useI18n, type TranslationKey } from '@/i18n';

type ProfileTab = 'posts' | FeedProfileTab;

interface ProfileSnapshot {
  profile: MyProfile | null;
  stats: ProfileStats | null;
  posts: FeedPost[];
  postCount: number | null;
  hiddenPosts: FeedPost[];
  hiddenCount: number | null;
  hiddenLoaded: boolean;
  archivedPosts: FeedPost[];
  archivedCount: number | null;
  archivedLoaded: boolean;
  feedSettings: FeedSettings | null;
  frameStore: AvatarFrameStore | null;
  loadedAt: number;
  /** Profil ve yan blokların tamamı tamamlandı mı; yarım anlık görüntü taze sayılmaz. */
  ready: boolean;
}

// Profil sekmesi verisi sekme geçişlerinde anında görünür; ağ yalnızca bayatta çalışır.
const profileCache = new Map<string, ProfileSnapshot>();
const PROFILE_REVALIDATE_MS = 30_000;
// Ağ katmanındaki süre sınırına ek güvenlik: hiçbir istek profili sonsuza
// kadar iskelet halinde bırakmasın.
const PROFILE_REQUEST_TIMEOUT_MS = 20_000;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new DataError('errors.network')), PROFILE_REQUEST_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function sortPostsNewestFirst(items: FeedPost[]): FeedPost[] {
  return [...items].sort((a, b) => {
    const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return diff !== 0 ? diff : b.id.localeCompare(a.id);
  });
}

function HeaderButton({
  icon,
  label,
  onPress,
}: {
  icon:
    | 'add'
    | 'eye-outline'
    | 'settings-outline'
    | 'shield-checkmark-outline'
    | 'gift-outline';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        // Açık kapak fotoğraflarında beyaz ikonlar kaybolmasın diye koyu cam zemin.
        backgroundColor: 'rgba(10,8,16,0.42)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.38)',
        shadowColor: '#000000',
        shadowOpacity: 0.22,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
        opacity: pressed ? 0.78 : 1,
      })}
    >
      <Ionicons name={icon} size={icon === 'add' ? 21 : 18} color="#FFFFFF" />
    </Pressable>
  );
}

function ProfileHeader({
  onPreview,
  onSettings,
  onSupport,
  onInvite,
  supportUnread,
  isAdmin,
  onAdmin,
}: {
  onPreview: () => void;
  onSettings: () => void;
  onSupport: () => void;
  onInvite: () => void;
  supportUnread: number;
  isAdmin: boolean;
  onAdmin: () => void;
}) {
  const { t } = useI18n();
  const inviteOn = useFeature('profile.invite');
  const supportOn = useFeature('profile.support');
  const adminOn = useFeature('profile.admin');
  const settingsOn = useFeature('profile.settings');
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.sm,
        paddingBottom: spacing.sm,
      }}
    >
      <AppText
        color="#FFFFFF"
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: 24,
          fontWeight: '800',
          textShadowColor: 'rgba(0,0,0,0.28)',
          textShadowRadius: 8,
          textShadowOffset: { width: 0, height: 1 },
        }}
      >
        {t('profile.title')}
      </AppText>
      {inviteOn ? <InviteHeaderButton onPress={onInvite} /> : null}
      {supportOn ? <SupportHeaderButton onPress={onSupport} unread={supportUnread} /> : null}
      {isAdmin && adminOn ? (
        <HeaderButton
          icon="shield-checkmark-outline"
          label={t('profile.adminPanel')}
          onPress={onAdmin}
        />
      ) : null}
      <HeaderButton icon="eye-outline" label={t('profile.previewCard')} onPress={onPreview} />
      {settingsOn ? (
        <HeaderButton icon="settings-outline" label={t('settings.title')} onPress={onSettings} />
      ) : null}
    </View>
  );
}

/**
 * Destek Merkezi kısayolu. Kapak fotoğrafının üzerinde okunabilmesi için
 * markanın açık pembe yüzeyi ve fuşya simgesi kullanılır; okunmamış yanıt
 * varsa küçük bir nokta gösterilir (animasyonsuz).
 */
function SupportHeaderButton({
  onPress,
  unread,
}: {
  onPress: () => void;
  unread: number;
}) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('support.title')}
      accessibilityHint={
        unread > 0 ? t('support.newReplies', { count: unread }) : undefined
      }
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: SIGO_BRAND.soft,
        borderWidth: 1,
        borderColor: SIGO_BRAND.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name="headset-outline" size={19} color={SIGO_BRAND.primary} />
      {unread > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            width: 9,
            height: 9,
            borderRadius: 4.5,
            backgroundColor: SIGO_BRAND.primary,
            borderWidth: 1.5,
            borderColor: SIGO_BRAND.white,
          }}
        />
      ) : null}
    </Pressable>
  );
}

/**
 * Arkadaş daveti kısayolu. Profildeki büyük davet kartı başlığa taşındığı için
 * kısayol kartın pembe marka kimliğini korur ve doğrudan davet sayfasını açar.
 */
function InviteHeaderButton({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('referral.card.title')}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: SIGO_BRAND.soft,
        borderWidth: 1,
        borderColor: SIGO_BRAND.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name="gift-outline" size={19} color={SIGO_BRAND.primary} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const { user, loading, isAdmin: isListedAdmin } = useAuth();
  const { openUserPreview } = useUserPreview();
  const editOn = useFeature('profile.edit');
  const inviteOn = useFeature('profile.invite');
  const supportOn = useFeature('profile.support');
  const adminOn = useFeature('profile.admin');
  const settingsOn = useFeature('profile.settings');
  const buyCoinsOn = useFeature('profile.buy_coins');
  const walletOn = useFeature('profile.wallet');
  const tasksOn = useFeature('profile.tasks');
  const vipOn = useFeature('profile.vip');
  const agencyOn = useFeature('profile.agency');
  const privatePhotosOn = useFeature('profile.private_photos');
  const levelCardOn = useFeature('profile.level_card');
  const starSectionOn = useFeature('profile.star_section');
  const postsOn = useFeature('profile.posts');
  const deleteOn = useFeature('post.delete');
  const avatarRewardOn = useFeature(AVATAR_REWARD_FEATURE);

  const { snapshot: vipStatus } = useVipStatusState();
  const initialUserId = user?.id ?? null;
  const initialCache = initialUserId ? profileCache.get(initialUserId) ?? null : null;

  const [profile, setProfile] = useState<MyProfile | null>(initialCache?.profile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(initialCache?.stats ?? null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<TranslationKey | null>(null);
  const [profileReady, setProfileReady] = useState(Boolean(initialCache?.ready));
  const [posts, setPosts] = useState<FeedPost[]>(initialCache?.posts ?? []);
  const [postsError, setPostsError] = useState<TranslationKey | null>(null);
  const [postCount, setPostCount] = useState<number | null>(initialCache?.postCount ?? null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('posts');
  const [hiddenPosts, setHiddenPosts] = useState<FeedPost[]>(initialCache?.hiddenPosts ?? []);
  const [hiddenCount, setHiddenCount] = useState<number | null>(initialCache?.hiddenCount ?? null);
  const [hiddenLoaded, setHiddenLoaded] = useState(Boolean(initialCache?.hiddenLoaded));
  const [archivedPosts, setArchivedPosts] = useState<FeedPost[]>(
    initialCache?.archivedPosts ?? []
  );
  const [archivedCount, setArchivedCount] = useState<number | null>(
    initialCache?.archivedCount ?? null
  );
  const [archivedLoaded, setArchivedLoaded] = useState(Boolean(initialCache?.archivedLoaded));
  const [actionPost, setActionPost] = useState<FeedPost | null>(null);
  const [feedSettings, setFeedSettings] = useState<FeedSettings | null>(
    initialCache?.feedSettings ?? null
  );
  const [postsLoading, setPostsLoading] = useState(false);
  const [frameStore, setFrameStore] = useState<AvatarFrameStore | null>(
    initialCache?.frameStore ?? null
  );
  const [overCover, setOverCover] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const requestRef = useRef(0);
  const loadedAtRef = useRef(initialCache?.loadedAt ?? 0);
  const lastHandledNonceRef = useRef(0);
  const uploadJobs = useUploadJobs();

  // Profil satırı gelmeden yardımcı istekler başlamaz; ilk açılış yarışı azalır.
  // Listeye eklenmemiş ama sunucuda yetkili yöneticiler de paneli görebilsin.
  const adminCheck = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), []),
    Boolean(profile)
  );
  const isAdmin = isListedAdmin || adminCheck.data !== null;
  const supportUnread = useSupportUnread(Boolean(profile));

  // Hesap değişince önceki hesabın önbelleği gösterilmez (render sırasında senkronlanır).
  const currentUserId = user?.id ?? null;
  const framesLive = useFramesLiveState(currentUserId);
  const liveFrameStore = framesLive.store ?? frameStore;
  const [cacheUserId, setCacheUserId] = useState<string | null>(currentUserId);
  if (cacheUserId !== currentUserId) {
    const next = currentUserId ? profileCache.get(currentUserId) ?? null : null;
    setCacheUserId(currentUserId);
    setProfile(next?.profile ?? null);
    setStats(next?.stats ?? null);
    setPosts(next?.posts ?? []);
    setPostCount(next?.postCount ?? null);
    setProfileTab('posts');
    setHiddenPosts(next?.hiddenPosts ?? []);
    setHiddenCount(next?.hiddenCount ?? null);
    setHiddenLoaded(Boolean(next?.hiddenLoaded));
    setArchivedPosts(next?.archivedPosts ?? []);
    setArchivedCount(next?.archivedCount ?? null);
    setArchivedLoaded(Boolean(next?.archivedLoaded));
    setActionPost(null);
    setFeedSettings(next?.feedSettings ?? null);
    setFrameStore(next?.frameStore ?? null);
    setProfileReady(Boolean(next?.ready));
    setProfileError(null);
    setPostsError(null);
  }

  // Ref'ler yalnızca render dışında yazılır; hesap değişiminde önbellek tazeliği sıfırlanır.
  useEffect(() => {
    loadedAtRef.current = currentUserId ? profileCache.get(currentUserId)?.loadedAt ?? 0 : 0;
  }, [currentUserId]);

  // Arka planda tamamlanan gönderi yüklemesi profildeki gönderileri anında tazeler.
  const donePostKey = `${currentUserId ?? ''}|${uploadJobs
    .filter(
      (job) => job.userId === currentUserId && job.phase === 'done' && Boolean(job.postId)
    )
    .map((job) => job.postId)
    .join('|')}`;
  const seenDonePostKeyRef = useRef(donePostKey);
  useEffect(() => {
    const previous = seenDonePostKeyRef.current;
    if (previous === donePostKey) return;
    seenDonePostKeyRef.current = donePostKey;
    if (!currentUserId || !postsOn) return;
    if (!previous.startsWith(`${currentUserId}|`)) return;
    const previousIds = new Set(previous.split('|').slice(1));
    const nextIds = donePostKey.split('|').slice(1);
    if (!nextIds.some((id) => id && !previousIds.has(id))) return;
    setRefreshNonce((value) => value + 1);
  }, [currentUserId, donePostKey, postsOn]);

  // Uygulama öne gelince bayat ya da kirli profil verisi sessizce tazelenir.
  useEffect(() => {
    if (!currentUserId || !postsOn) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (isFeedDirty() || Date.now() - loadedAtRef.current > PROFILE_REVALIDATE_MS) {
        setRefreshNonce((value) => value + 1);
      }
    });
    return () => subscription.remove();
  }, [currentUserId, postsOn]);

  // Kapak kaydırılıp yukarı çıkınca durum çubuğu simgeleri zemin rengine döner.
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setOverCover(event.nativeEvent.contentOffset.y < 120);
  }, []);

  // Başarılı çekimler sonraki açılışlar için önbelleğe yazılır (state tetiklemez).
  useEffect(() => {
    if (!user?.id || !profile || !profileReady) return;
    profileCache.delete(user.id);
    profileCache.set(user.id, {
      profile,
      stats,
      posts,
      postCount,
      hiddenPosts,
      hiddenCount,
      hiddenLoaded,
      archivedPosts,
      archivedCount,
      archivedLoaded,
      feedSettings,
      frameStore,
      loadedAt: loadedAtRef.current || Date.now(),
      ready: true,
    });
    while (profileCache.size > 4) {
      const oldest = profileCache.keys().next().value;
      if (!oldest) break;
      profileCache.delete(oldest);
    }
  }, [
    archivedCount,
    archivedLoaded,
    archivedPosts,
    feedSettings,
    frameStore,
    hiddenCount,
    hiddenLoaded,
    hiddenPosts,
    postCount,
    posts,
    profile,
    profileReady,
    stats,
    user?.id,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadVipStatus();
      const cachedNow = profileCache.get(user.id) ?? null;
      const externallyRequested = refreshNonce !== lastHandledNonceRef.current;
      lastHandledNonceRef.current = refreshNonce;
      const profileDirty = consumeProfileDirty();
      const feedDirty = isFeedDirty() || externallyRequested;
      const stale =
        !cachedNow ||
        !cachedNow.ready ||
        profileDirty ||
        feedDirty ||
        Date.now() - loadedAtRef.current > PROFILE_REVALIDATE_MS;
      if (!stale) return;

      let active = true;
      const requestId = ++requestRef.current;
      const live = () => active && requestId === requestRef.current;
      // Önbellek varsa simge gösterilmez; hata olursa eldeki profil korunur.
      const silent = Boolean(cachedNow);
      if (!silent) {
        setProfileError(null);
        setPostsError(null);
        setProfileLoading(true);
        setPostsLoading(true);
        setProfileReady(false);
      }

      let profileSettled = false;
      let secondarySettled = false;
      let secondaryStarted = false;
      let profileFailed = false;
      let feedFailed = false;

      const finishIfReady = () => {
        if (!live() || !profileSettled || !secondarySettled) return;
        if (!profileFailed && !feedFailed) {
          loadedAtRef.current = Date.now();
          setProfileReady(true);
        }
        setProfileLoading(false);
        setPostsLoading(false);
      };

      const startSecondary = () => {
        if (secondaryStarted) return;
        secondaryStarted = true;
        const tasks: Promise<unknown>[] = [];

        tasks.push(
          withTimeout(fetchProfileStats(user.id))
            .then((value) => {
              if (live()) setStats(value);
            })
            .catch(() => {
              if (live() && !silent) setStats(null);
            })
        );

        if (!cachedNow || feedDirty) {
          if (feedDirty) {
            setHiddenLoaded(false);
            setArchivedLoaded(false);
          }
          tasks.push(
            withTimeout(fetchFeedPage(null, user.id, 30))
              .then((page) => {
                if (live()) {
                  setPosts(page.items);
                  setPostsError(null);
                }
              })
              .catch((caught) => {
                if (live() && !silent) {
                  feedFailed = true;
                  setPosts([]);
                  setPostsError(toFeedError(caught, 'feed.errors.load').messageKey);
                }
              })
              .finally(() => {
                if (live()) setPostsLoading(false);
              }),
            withTimeout(fetchFeedUserSummary(user.id))
              .then((value) => {
                if (live()) {
                  setPostCount(value.postCount);
                  setHiddenCount(value.hiddenCount);
                  setArchivedCount(value.archivedCount);
                }
              })
              .catch(() => {
                if (live() && !silent) {
                  setPostCount(null);
                  setHiddenCount(null);
                  setArchivedCount(null);
                }
              })
          );
        } else {
          setPostsLoading(false);
        }

        tasks.push(
          withTimeout(fetchFeedSettings())
            .then((value) => {
              if (live()) setFeedSettings(value);
            })
            .catch(() => {
              if (live() && !silent) setFeedSettings(null);
            })
        );

        // Çerçeve mağazası pahalı bir RPC'dir; yalnızca önbellekte yoksa
        // veya profil düzenleme/çerçeve değişikliği işaretlendiyse tazelenir.
        if (!cachedNow?.frameStore || profileDirty) {
          tasks.push(
            withTimeout(fetchAvatarFrameStore())
              .then((value) => {
                if (live()) setFrameStore(value);
              })
              .catch(() => {
                if (live() && !silent) setFrameStore(null);
              })
          );
        }

        void Promise.allSettled(tasks).then(() => {
          if (!live()) return;
          secondarySettled = true;
          finishIfReady();
        });
      };

      if (cachedNow) startSecondary();

      // Her blok kendi yanıtıyla çizilir: profil satırı bekletilmeden görünür,
      // gönderi/istatistik/çerçeve verileri soğuk açılışta ondan sonra istenir.
      withTimeout(fetchMyProfile(user.id))
        .then((value) => {
          if (!live()) return;
          setProfile(value);
          publishMyAvatar(user.id, value.avatarUrl);
          setProfileError(null);
        })
        .catch((caught) => {
          if (!live() || silent) return;
          profileFailed = true;
          setProfile(null);
          setProfileError(caught instanceof DataError ? caught.messageKey : 'errors.loadFailed');
        })
        .finally(() => {
          if (!live()) return;
          profileSettled = true;
          setProfileLoading(false);
          if (!cachedNow) {
            if (profileFailed) {
              // Profil satırı alınamadıysa ağ zaten sorunlu; yardımcı istekleri
              // başlatmadan yükleme durumunu kapat, kullanıcı tekrar denesin.
              setPostsLoading(false);
              secondarySettled = true;
            } else {
              startSecondary();
            }
          }
          finishIfReady();
        });

      return () => {
        active = false;
      };
    }, [refreshNonce, user])
  );

  const activeItems =
    profileTab === 'posts' ? posts : profileTab === 'hidden' ? hiddenPosts : archivedPosts;
  const activeLoading =
    profileTab === 'posts'
      ? postsLoading
      : profileTab === 'hidden'
        ? !hiddenLoaded
        : !archivedLoaded;

  useEffect(() => {
    if (!user || !postsOn || profileTab === 'posts') return;
    if (profileTab === 'hidden' ? hiddenLoaded : archivedLoaded) return;
    let active = true;
    fetchFeedProfileTabList(profileTab, null, 30)
      .then((page) => {
        if (!active) return;
        if (profileTab === 'hidden') {
          setHiddenPosts(page.items);
          setHiddenLoaded(true);
        } else {
          setArchivedPosts(page.items);
          setArchivedLoaded(true);
        }
      })
      .catch((caught) => {
        if (!active) return;
        if (profileTab === 'hidden') setHiddenLoaded(true);
        else setArchivedLoaded(true);
        Alert.alert(
          t('feed.errorTitle'),
          t(toFeedError(caught, 'feed.errors.load').messageKey)
        );
      });
    return () => {
      active = false;
    };
  }, [archivedLoaded, hiddenLoaded, postsOn, profileTab, t, user]);

  async function applyPostState(
    post: FeedPost,
    nextState: FeedPostState,
    source: ProfileTab
  ) {
    try {
      await setFeedPostState(post.id, nextState);
    } catch (caught) {
      Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.state').messageKey));
      return;
    }

    if (source === 'posts') {
      setPosts((prev) => prev.filter((item) => item.id !== post.id));
      setPostCount((prev) => Math.max(0, (prev ?? 0) - 1));
      if (nextState === 'hidden') {
        setHiddenCount((prev) => (prev ?? 0) + 1);
        if (hiddenLoaded) {
          setHiddenPosts((prev) => sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)]));
        }
      } else if (nextState === 'archived') {
        setArchivedCount((prev) => (prev ?? 0) + 1);
        if (archivedLoaded) {
          setArchivedPosts((prev) =>
            sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)])
          );
        }
        markFeedDirty();
      }
      return;
    }

    if (source === 'hidden') {
      setHiddenPosts((prev) => prev.filter((item) => item.id !== post.id));
      setHiddenCount((prev) => Math.max(0, (prev ?? 0) - 1));
      if (nextState === 'visible') {
        setPostCount((prev) => (prev ?? 0) + 1);
        setPosts((prev) => sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)]));
      } else if (nextState === 'archived') {
        setArchivedCount((prev) => (prev ?? 0) + 1);
        if (archivedLoaded) {
          setArchivedPosts((prev) =>
            sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)])
          );
        }
        markFeedDirty();
      }
      return;
    }

    setArchivedPosts((prev) => prev.filter((item) => item.id !== post.id));
    setArchivedCount((prev) => Math.max(0, (prev ?? 0) - 1));
    if (nextState === 'visible') {
      setPostCount((prev) => (prev ?? 0) + 1);
      setPosts((prev) => sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)]));
      markFeedDirty();
    } else if (nextState === 'hidden') {
      setHiddenCount((prev) => (prev ?? 0) + 1);
      if (hiddenLoaded) {
        setHiddenPosts((prev) => sortPostsNewestFirst([post, ...prev.filter((p) => p.id !== post.id)]));
      }
    }
  }

  function requestDeletePost(post: FeedPost, source: ProfileTab) {
    // Önce alt sayfa kapanır; iOS'ta modal kapanış animasyonu bitmeden uyarı açılmaz.
    setActionPost(null);
    setTimeout(() => {
      Alert.alert(t('feed.deleteTitle'), t('feed.deleteBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteFeedPost(post.id)
              .then(() => {
                markFeedDirty();
                if (source === 'posts') {
                  setPosts((prev) => prev.filter((item) => item.id !== post.id));
                  setPostCount((prev) => Math.max(0, (prev ?? 0) - 1));
                } else if (source === 'hidden') {
                  setHiddenPosts((prev) => prev.filter((item) => item.id !== post.id));
                  setHiddenCount((prev) => Math.max(0, (prev ?? 0) - 1));
                } else {
                  setArchivedPosts((prev) => prev.filter((item) => item.id !== post.id));
                  setArchivedCount((prev) => Math.max(0, (prev ?? 0) - 1));
                }
              })
              .catch((caught) =>
                Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.delete').messageKey))
              );
          },
        },
      ]);
    }, 250);
  }

  function runStateAction(post: FeedPost, nextState: FeedPostState, source: ProfileTab) {
    setActionPost(null);
    void applyPostState(post, nextState, source);
  }

  function openPost(post: FeedPost) {
    const media = post.media[0];
    const poster = media ? (media.kind === 'photo' ? media.url : media.thumbUrl) : null;
    const list = activeItems;
    const index = list.findIndex((item) => item.id === post.id);
    router.push({
      pathname: '/post/[id]',
      params: {
        id: post.id,
        poster: poster ?? '',
        url: media?.url ?? '',
        kind: media?.kind ?? '',
        ids: JSON.stringify(list.map((item) => item.id)),
        index: String(index >= 0 ? index : 0),
      },
    });
  }

  function openCardPreview() {
    if (!profile) return;
    openUserPreview({
      id: profile.id,
      username: profile.username,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatarUrl: profile.avatarUrl,
      bio: profile.bio,
      countryCode: profile.countryCode,
      identityVerified: profile.identityVerified,
      identityGender: profile.identityGender ?? null,
      pricePerMinute: profile.pricePerMinute,
      isVip: Boolean(vipStatus?.isVip),
      isOnline: true,
      lastSeenAt: new Date().toISOString(),
      inCall: false,
    });
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  // Oturum yokken bu sayfa gösterilmez; profil sekmesi doğrudan giriş ekranını açar.
  if (!user) {
    return <Redirect href="/login" />;
  }

  const completion = profile ? profileCompletion(profile) : 0;
  const emailVerified = Boolean(user.email_confirmed_at);
  const previewSeconds = feedSettings?.previewSeconds ?? 3;

  return (
    <Screen scroll padded={false} edges={[]} onScroll={handleScroll}>
      <StatusBar
        style={profile && overCover ? 'light' : isDarkTheme(mode) ? 'light' : 'dark'}
      />

      {profileLoading && !profile ? (
        <View
          style={{
            paddingTop: 150,
            paddingHorizontal: spacing.xl,
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <View style={{ width: 108, height: 108, borderRadius: 54, backgroundColor: colors.surfaceStrong }} />
          <View style={{ width: 150, height: 16, borderRadius: 8, backgroundColor: colors.surfaceStrong }} />
          <View style={{ width: 110, height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
          <View style={{ alignSelf: 'stretch', height: 60, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ alignSelf: 'stretch', height: 46, borderRadius: radius.full, backgroundColor: colors.surface }} />
        </View>
      ) : !profile && profileError ? (
        <View style={{ paddingTop: 120, paddingHorizontal: spacing.xl }}>
          <Card style={{ alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.md }}>
            <Ionicons name="cloud-offline-outline" size={30} color={colors.muted} />
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {t(profileError)}
            </AppText>
            <Button
              label={t('common.retry')}
              variant="secondary"
              onPress={() => setRefreshNonce((value) => value + 1)}
            />
          </Card>
        </View>
      ) : profile ? (
        <>
          <ProfileHero
            profile={profile}
            stats={stats}
            postCount={postCount}
            completion={completion}
            verified={profile.identityVerified}
            header={
              <ProfileHeader
                onPreview={openCardPreview}
                onSettings={() => router.push('/settings')}
                onSupport={() => router.push('/help')}
                onInvite={() => router.push('/invite')}
                supportUnread={supportUnread}
                isAdmin={isAdmin}
                onAdmin={() => router.push('/admin')}
              />
            }
            meta={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <CountryField code={profile.countryCode} />
                <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: colors.muted }} />
                <AppText variant="small" color={colors.muted}>
                  {t('public.joined', { date: formatDate(profile.createdAt, locale) })}
                </AppText>
              </View>
            }
            badges={
              profile.status !== 'active' ? (
                <Badge
                  label={t(`account.${profile.status}`)}
                  tone={profile.status === 'restricted' ? 'warning' : 'danger'}
                />
              ) : null
            }
          >
            <ProfileHeroActions
              onEdit={() => router.push('/profile/edit')}
              onFriends={() => router.push('/friends')}
            />
          </ProfileHero>

          {!profile.avatarUrl ? (
            <Card
              style={{
                marginTop: spacing.md,
                marginHorizontal: spacing.xl,
                gap: spacing.sm,
                borderWidth: 1,
                borderColor: colors.accent,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="camera-outline" size={18} color={colors.accent} />
                </View>
                <AppText variant="heading" style={{ fontSize: 16, flex: 1 }}>
                  {t('profile.avatar.ctaTitle')}
                </AppText>
              </View>
              <AppText variant="small" color={colors.textSecondary}>
                {avatarRewardOn
                  ? t('profile.avatar.ctaBodyReward', { count: String(FIRST_AVATAR_REWARD_COINS) })
                  : t('profile.avatar.ctaBody')}
              </AppText>
              <Button
                label={t('profile.avatar.ctaButton')}
                onPress={() => router.push('/profile/edit')}
                style={{ height: 40 }}
              />
            </Card>
          ) : null}

          {!emailVerified ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                marginTop: spacing.md,
                marginHorizontal: spacing.xl,
                padding: spacing.md,
                borderRadius: radius.md,
                backgroundColor: colors.dangerSoft,
              }}
            >
              <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
              <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
                {t('auth.login.unconfirmed')}
              </AppText>
              <TextButton
                label={t('auth.verify.check')}
                onPress={() =>
                  router.push({ pathname: '/verify-email', params: { email: user.email ?? '' } })
                }
              />
            </View>
          ) : null}
        </>
      ) : (
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xxl }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginBottom: spacing.lg,
            }}
          >
            <AppText variant="heading" style={{ flex: 1 }}>
              {t('profile.title')}
            </AppText>
            {inviteOn ? <InviteHeaderButton onPress={() => router.push('/invite')} /> : null}
            {supportOn ? (
              <SupportHeaderButton
                onPress={() => router.push('/help')}
                unread={supportUnread}
              />
            ) : null}
            {isAdmin && adminOn ? (
              <HeaderButton
                icon="shield-checkmark-outline"
                label={t('profile.adminPanel')}
                onPress={() => router.push('/admin')}
              />
            ) : null}
            {settingsOn ? (
              <HeaderButton
                icon="settings-outline"
                label={t('settings.title')}
                onPress={() => router.push('/settings')}
              />
            ) : null}
          </View>
          <Card style={{ alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm }}>
            <Avatar uri={null} name={user.email} size={64} userId={user.id} />
            <AppText variant="caption" color={colors.textSecondary}>
              {user.email ?? t('common.user')}
            </AppText>
            {editOn ? (
              <Button label={t('profile.edit')} variant="secondary" onPress={() => router.push('/profile/edit')} />
            ) : null}
          </Card>
        </View>
      )}

      <View style={{ paddingHorizontal: spacing.xl }}>
        {buyCoinsOn || walletOn || tasksOn || vipOn ? (
          <ProfileFinanceShortcuts
            isVip={Boolean(vipStatus?.isVip)}
            onBuyCoins={() =>
              router.push({ pathname: '/wallet', params: { tab: 'packages' } })
            }
            onTasks={() => router.push('/tasks')}
            onWallet={() => router.push('/wallet')}
            onVip={() => router.push(vipStatus?.isVip ? '/vip/manage' : '/vip')}
          />
        ) : null}

        {profile && agencyOn ? <AgencyShortcut /> : null}

        {profile && privatePhotosOn ? <PrivateCollectionShortcuts /> : null}

        {profile && levelCardOn ? (
          <ProfileLevelCard
            store={liveFrameStore}
            newFrameCount={framesLive.newFrameIds.length}
            onPress={() => router.push('/frames')}
          />
        ) : null}

        {profile && starSectionOn ? <StarProfileSection userId={profile.id} /> : null}

        {postsOn ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: spacing.lg,
                marginBottom: spacing.sm,
              }}
            >
              <Ionicons name="grid-outline" size={15} color={SIGO_BRAND.primary} />
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('feed.posts')}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {postCount === null ? '—' : t('feed.postCount', { count: postCount })}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md }}>
              {(
                [
                  { key: 'posts', label: t('feed.profileTab.posts'), count: postCount },
                  { key: 'hidden', label: t('feed.profileTab.hidden'), count: hiddenCount },
                  { key: 'archived', label: t('feed.profileTab.archived'), count: archivedCount },
                ] as const
              ).map((item) => {
                const selected = profileTab === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setProfileTab(item.key)}
                    style={({ pressed }) => ({
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingVertical: spacing.sm,
                      paddingHorizontal: spacing.xs,
                      borderRadius: radius.full,
                      backgroundColor: selected ? colors.primary : colors.surface,
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      opacity: pressed ? 0.82 : 1,
                    })}
                  >
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      style={{
                        color: selected ? colors.onPrimary : colors.textSecondary,
                        fontWeight: selected ? '700' : '500',
                      }}
                    >
                      {item.label}
                      {item.count !== null ? ` (${item.count})` : ''}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      {!postsOn ? null : activeLoading && activeItems.length === 0 ? (
        <View style={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}>
          {[0, 1].map((row) => (
            <View key={row} style={{ flexDirection: 'row', gap: spacing.sm }}>
              {[0, 1, 2].map((column) => (
                <View
                  key={column}
                  style={{
                    flex: 1,
                    aspectRatio: 1,
                    borderRadius: radius.md,
                    backgroundColor: colors.surface,
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      ) : profileTab === 'posts' && postsError && profile ? (
        <View style={{ paddingHorizontal: spacing.xl }}>
          <View
            style={{
              paddingVertical: spacing.xl,
              paddingHorizontal: spacing.lg,
              alignItems: 'center',
              gap: spacing.sm,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
            }}
          >
            <Ionicons name="cloud-offline-outline" size={24} color={colors.muted} />
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t(postsError)}
            </AppText>
            <Button
              label={t('common.retry')}
              variant="secondary"
              onPress={() => setRefreshNonce((value) => value + 1)}
            />
          </View>
        </View>
      ) : activeItems.length > 0 ? (
        <ProfilePostGrid
          items={activeItems}
          previewSeconds={previewSeconds}
          onPressPost={openPost}
          onLongPressPost={setActionPost}
        />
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
            <Ionicons
              name={
                profileTab === 'posts'
                  ? 'images-outline'
                  : profileTab === 'hidden'
                    ? 'eye-off-outline'
                    : 'archive-outline'
              }
              size={24}
              color={colors.muted}
            />
            <AppText variant="caption" color={colors.muted}>
              {profileTab === 'posts'
                ? t('feed.emptyProfile')
                : profileTab === 'hidden'
                  ? t('feed.profileTabHiddenEmpty')
                  : t('feed.profileTabArchivedEmpty')}
            </AppText>
          </View>
        </View>
      )}

      <BottomSheet
        visible={Boolean(actionPost)}
        title={t('feed.ownerMenu')}
        onClose={() => setActionPost(null)}
      >
        {actionPost && profileTab === 'posts' ? (
          <>
            <SheetAction
              icon="eye-off-outline"
              label={t('feed.hideFromProfile')}
              onPress={() => runStateAction(actionPost, 'hidden', 'posts')}
            />
            <SheetAction
              icon="archive-outline"
              label={t('feed.archivePost')}
              onPress={() => runStateAction(actionPost, 'archived', 'posts')}
            />
            {deleteOn ? (
              <SheetAction
                icon="trash-outline"
                label={t('common.delete')}
                tone="danger"
                onPress={() => requestDeletePost(actionPost, 'posts')}
              />
            ) : null}
          </>
        ) : null}
        {actionPost && profileTab === 'hidden' ? (
          <>
            <SheetAction
              icon="eye-outline"
              label={t('feed.showOnProfile')}
              onPress={() => runStateAction(actionPost, 'visible', 'hidden')}
            />
            <SheetAction
              icon="archive-outline"
              label={t('feed.archivePost')}
              onPress={() => runStateAction(actionPost, 'archived', 'hidden')}
            />
            {deleteOn ? (
              <SheetAction
                icon="trash-outline"
                label={t('common.delete')}
                tone="danger"
                onPress={() => requestDeletePost(actionPost, 'hidden')}
              />
            ) : null}
          </>
        ) : null}
        {actionPost && profileTab === 'archived' ? (
          <>
            <SheetAction
              icon="refresh-outline"
              label={t('feed.unarchivePost')}
              onPress={() => runStateAction(actionPost, 'visible', 'archived')}
            />
            {deleteOn ? (
              <SheetAction
                icon="trash-outline"
                label={t('common.delete')}
                tone="danger"
                onPress={() => requestDeletePost(actionPost, 'archived')}
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <View style={{ height: spacing.xl }} />
    </Screen>
  );
}
