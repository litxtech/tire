import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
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
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { AgencyShortcut } from '@/features/agency/AgencyShortcut';
import { fetchCoinWallet } from '@/features/coins/api';
import { publishCoinWallet } from '@/features/coins/walletStore';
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
import { profileVisuals } from '@/features/profile/profileVisuals';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import type { MyProfile, ProfileStats } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { consumeProfileDirty } from '@/features/profile/refreshFlag';
import { StarProfileSection } from '@/features/star/StarProfileSection';
import { useSupportUnread } from '@/features/support/unread';
import { useTheme } from '@/features/theme/ThemeProvider';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { DataError } from '@/services/dataErrors';
import { runWithRetry } from '@/services/retry';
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

const HEADER_GLASS = 'rgba(10,8,16,0.42)';
const HEADER_GLASS_BORDER = 'rgba(255,255,255,0.32)';

/** Kapak üzerindeki tüm üst düğmeler aynı buzlu cam dilini paylaşır. */
function HeaderButton({
  icon,
  label,
  onPress,
  hint,
  unread = false,
  size = 38,
  iconSize,
}: {
  icon:
    | 'add'
    | 'eye-outline'
    | 'settings-outline'
    | 'shield-checkmark-outline'
    | 'gift-outline'
    | 'headset-outline';
  label: string;
  onPress: () => void;
  hint?: string;
  unread?: boolean;
  size?: number;
  iconSize?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        // Açık kapak fotoğraflarında beyaz ikonlar kaybolmasın diye koyu cam zemin.
        backgroundColor: HEADER_GLASS,
        borderWidth: 1,
        borderColor: HEADER_GLASS_BORDER,
        shadowColor: '#000000',
        shadowOpacity: 0.24,
        shadowRadius: 7,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
        opacity: pressed ? 0.78 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Ionicons name={icon} size={iconSize ?? (icon === 'add' ? 21 : 18)} color="#FFFFFF" />
      {unread ? (
        <View
          style={{
            position: 'absolute',
            top: 4,
            end: 4,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: '#FF4FA0',
            borderWidth: 1.5,
            borderColor: '#FFFFFF',
          }}
        />
      ) : null}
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
  const previewOn = useFeature('profile.preview_card');
  return (
    <View
      style={{
        gap: 8,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <AppText
          color="#FFFFFF"
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 26,
            fontWeight: '900',
            letterSpacing: -0.4,
            textShadowColor: 'rgba(0,0,0,0.32)',
            textShadowRadius: 10,
            textShadowOffset: { width: 0, height: 1 },
          }}
        >
          {t('profile.title')}
        </AppText>
        {inviteOn ? (
          <HeaderButton
            icon="gift-outline"
            label={t('referral.card.title')}
            onPress={onInvite}
            iconSize={19}
          />
        ) : null}
        {supportOn ? (
          <HeaderButton
            icon="headset-outline"
            label={t('support.title')}
            hint={supportUnread > 0 ? t('support.newReplies', { count: supportUnread }) : undefined}
            onPress={onSupport}
            unread={supportUnread > 0}
            iconSize={19}
          />
        ) : null}
        {isAdmin && adminOn ? (
          <HeaderButton
            icon="shield-checkmark-outline"
            label={t('profile.adminPanel')}
            onPress={onAdmin}
          />
        ) : null}
        {previewOn ? (
          <HeaderButton icon="eye-outline" label={t('profile.previewCard')} onPress={onPreview} />
        ) : null}
        {settingsOn ? (
          <HeaderButton icon="settings-outline" label={t('settings.title')} onPress={onSettings} />
        ) : null}
      </View>
    </View>
  );
}

/** Profilsiz yedek görünümdeki üst kısayol düğmeleri. */
function SupportHeaderButton({
  onPress,
  unread,
}: {
  onPress: () => void;
  unread: number;
}) {
  const { t } = useI18n();
  return (
    <HeaderButton
      icon="headset-outline"
      label={t('support.title')}
      hint={unread > 0 ? t('support.newReplies', { count: unread }) : undefined}
      onPress={onPress}
      unread={unread > 0}
      iconSize={19}
    />
  );
}

/** Profilsiz yedek görünümdeki davet kısayolu. */
function InviteHeaderButton({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <HeaderButton
      icon="gift-outline"
      label={t('referral.card.title')}
      onPress={onPress}
      iconSize={19}
    />
  );
}

export default function ProfileScreen() {
  const { t, locale, isRTL } = useI18n();
  const tabBarBottom = useTabBarBottomInset(spacing.lg);
  const router = useRouter();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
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
  const framesOn = useFeature('frames.screen');
  const agencyOn = useFeature('profile.agency');
  const privatePhotosOn = useFeature('profile.private_photos');
  const levelCardOn = useFeature('profile.level_card');
  const starSectionOn = useFeature('profile.star_section');
  const postsOn = useFeature('profile.posts');
  const deleteOn = useFeature('post.delete');
  const hidePostOn = useFeature('post.hide_profile');
  const archivePostOn = useFeature('post.archive');
  const avatarCtaOn = useFeature('profile.avatar_cta');
  const verifyEmailOn = useFeature('profile.verify_email');
  const tabPostsOn = useFeature('profile.tab_posts');
  const tabHiddenOn = useFeature('profile.tab_hidden');
  const tabArchivedOn = useFeature('profile.tab_archived');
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
      fetchCoinWallet()
        .then((next) => {
          if (next.userId === user.id) publishCoinWallet(next);
        })
        .catch(() => {
          // Bakiye okunamazsa çip son değeriyle kalır.
        });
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
            runWithRetry(() => withTimeout(fetchFeedPage(null, user.id, 30)), {
              attempts: 2,
              timeoutMs: 8_000,
              delayMs: 500,
              fallback: 'feed.errors.load',
            })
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

      // Yardımcı bloklar profil satırını beklemez; soğuk açılışta da hepsi
      // eşzamanlı başlar, her blok kendi yanıtıyla ekrana gelir.
      startSecondary();

      runWithRetry(() => withTimeout(fetchMyProfile(user.id)), {
        attempts: 2,
        timeoutMs: 8_000,
        delayMs: 500,
        fallback: 'errors.loadFailed',
      })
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
          finishIfReady();
        });

      return () => {
        active = false;
      };
    }, [refreshNonce, user])
  );

  const visibleProfileTabs = [
    tabPostsOn ? { key: 'posts' as const, label: t('feed.profileTab.posts'), count: postCount } : null,
    tabHiddenOn ? { key: 'hidden' as const, label: t('feed.profileTab.hidden'), count: hiddenCount } : null,
    tabArchivedOn
      ? { key: 'archived' as const, label: t('feed.profileTab.archived'), count: archivedCount }
      : null,
  ].filter((item): item is { key: ProfileTab; label: string; count: number | null } => item !== null);
  const activeTab: ProfileTab = visibleProfileTabs.some((item) => item.key === profileTab)
    ? profileTab
    : visibleProfileTabs[0]?.key ?? 'posts';
  const showPostsSection = postsOn && visibleProfileTabs.length > 0;

  const activeItems =
    activeTab === 'posts' ? posts : activeTab === 'hidden' ? hiddenPosts : archivedPosts;
  const activeLoading =
    activeTab === 'posts'
      ? postsLoading
      : activeTab === 'hidden'
        ? !hiddenLoaded
        : !archivedLoaded;

  useEffect(() => {
    if (!user || !postsOn || activeTab === 'posts') return;
    if (activeTab === 'hidden' ? hiddenLoaded : archivedLoaded) return;
    let active = true;
    fetchFeedProfileTabList(activeTab, null, 30)
      .then((page) => {
        if (!active) return;
        if (activeTab === 'hidden') {
          setHiddenPosts(page.items);
          setHiddenLoaded(true);
        } else {
          setArchivedPosts(page.items);
          setArchivedLoaded(true);
        }
      })
      .catch((caught) => {
        if (!active) return;
        if (activeTab === 'hidden') setHiddenLoaded(true);
        else setArchivedLoaded(true);
        Alert.alert(
          t('feed.errorTitle'),
          t(toFeedError(caught, 'feed.errors.load').messageKey)
        );
      });
    return () => {
      active = false;
    };
  }, [activeTab, archivedLoaded, hiddenLoaded, postsOn, t, user]);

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
        mediaId: media?.id ?? '',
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
      isRich: profile.isRich === true,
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
              pill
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
              <>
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
            {framesOn && framesLive.newFrameIds.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('frames.newReward')} (${framesLive.newFrameIds.length})`}
                onPress={() => router.push('/frames')}
                style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}
              >
                <LinearGradient
                  colors={
                    isDarkTheme(mode) ? ['#3A2A08', '#1E1503'] : ['#FFF3CF', '#FFE3A1']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: isDarkTheme(mode)
                      ? 'rgba(243,196,107,0.45)'
                      : '#F0C86A',
                  }}
                >
                  <LinearGradient
                    colors={['#FFE08A', '#D19A2A']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="gift" size={13} color="#5C3A00" />
                  </LinearGradient>
                  <AppText
                    numberOfLines={1}
                    color={isDarkTheme(mode) ? '#FDE68A' : '#7A4A00'}
                    style={{ flex: 1, fontSize: 12.5, fontWeight: '800' }}
                  >
                    {t('frames.newReward')}
                  </AppText>
                  <View
                    style={{
                      minWidth: 20,
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                      borderRadius: radius.full,
                      backgroundColor: isDarkTheme(mode)
                        ? 'rgba(255,224,138,0.2)'
                        : 'rgba(255,255,255,0.75)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText
                      color={isDarkTheme(mode) ? '#FFE08A' : '#7A4A00'}
                      style={{ fontSize: 11, fontWeight: '800' }}
                    >
                      {framesLive.newFrameIds.length}
                    </AppText>
                  </View>
                  <Ionicons
                    name={isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={14}
                    color={isDarkTheme(mode) ? '#FDE68A' : '#7A4A00'}
                  />
                </LinearGradient>
              </Pressable>
            ) : null}
          </ProfileHero>

          {!profile.avatarUrl && avatarCtaOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('profile.avatar.ctaTitle')} · ${t('profile.avatar.ctaButton')}`}
              onPress={() => router.push('/profile/edit')}
              style={({ pressed }) => ({
                marginTop: spacing.md,
                marginHorizontal: spacing.xl,
                opacity: pressed ? 0.88 : 1,
              })}
            >
              <LinearGradient
                colors={[visual.brandSoft, colors.surface]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 9,
                  paddingHorizontal: 10,
                  borderRadius: radius.md + 4,
                  borderWidth: 1,
                  borderColor: visual.brandBorder,
                  shadowColor: '#FF1685',
                  shadowOpacity: 0.1,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 2,
                }}
              >
                <LinearGradient
                  colors={visual.brandGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="camera" size={16} color="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText
                    numberOfLines={1}
                    style={{ fontSize: 13.5, lineHeight: 17, fontWeight: '800' }}
                  >
                    {t('profile.avatar.ctaTitle')}
                  </AppText>
                  <AppText
                    variant="small"
                    color={colors.textSecondary}
                    numberOfLines={2}
                    style={{ lineHeight: 14 }}
                  >
                    {avatarRewardOn
                      ? t('profile.avatar.ctaBodyReward', { count: String(FIRST_AVATAR_REWARD_COINS) })
                      : t('profile.avatar.ctaBody')}
                  </AppText>
                </View>
                <LinearGradient
                  colors={visual.brandGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={14}
                    color="#FFFFFF"
                  />
                </LinearGradient>
              </LinearGradient>
            </Pressable>
          ) : null}

          {!emailVerified && verifyEmailOn ? (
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
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xxl }}>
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
              <Button pill label={t('profile.edit')} variant="secondary" onPress={() => router.push('/profile/edit')} />
            ) : null}
          </Card>
        </View>
      )}

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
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

        {showPostsSection ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: spacing.lg,
                marginBottom: 10,
              }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.accentSoft,
                }}
              >
                <Ionicons name="grid-outline" size={14} color={colors.accent} />
              </View>
              <AppText style={{ flex: 1, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 }}>
                {t('feed.posts')}
              </AppText>
              <View
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                }}
              >
                <AppText
                  variant="small"
                  color={colors.textSecondary}
                  style={{ fontWeight: '700' }}
                >
                  {postCount === null ? '—' : t('feed.postCount', { count: postCount })}
                </AppText>
              </View>
            </View>
            {visibleProfileTabs.length > 1 ? (
              <View
                style={{
                  flexDirection: 'row',
                  gap: 4,
                  padding: 4,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  marginBottom: spacing.md,
                }}
              >
                {visibleProfileTabs.map((item) => {
                  const selected = activeTab === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setProfileTab(item.key)}
                      style={({ pressed }) => ({
                        flex: 1,
                        height: 34,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 6,
                        borderRadius: radius.full,
                        backgroundColor: selected ? colors.background : 'transparent',
                        shadowColor: '#000000',
                        shadowOpacity: selected ? 0.1 : 0,
                        shadowRadius: 6,
                        shadowOffset: { width: 0, height: 2 },
                        elevation: selected ? 2 : 0,
                        opacity: pressed ? 0.82 : 1,
                      })}
                    >
                      <AppText
                        numberOfLines={1}
                        style={{
                          fontSize: 12,
                          lineHeight: 15,
                          color: selected ? colors.primary : colors.textSecondary,
                          fontWeight: selected ? '800' : '600',
                        }}
                      >
                        {item.label}
                        {item.count !== null ? ` (${item.count})` : ''}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {!showPostsSection ? null : activeLoading && activeItems.length === 0 ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: 4 }}>
          {[0, 1].map((row) => (
            <View key={row} style={{ flexDirection: 'row', gap: 4 }}>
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
      ) : activeTab === 'posts' && postsError && profile ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <View
            style={{
              paddingVertical: spacing.xl,
              paddingHorizontal: spacing.lg,
              alignItems: 'center',
              gap: spacing.sm,
              borderRadius: radius.xl,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.background,
              }}
            >
              <Ionicons name="cloud-offline-outline" size={22} color={colors.muted} />
            </View>
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t(postsError)}
            </AppText>
            <Button
              pill
              label={t('common.retry')}
              variant="secondary"
              onPress={() => setRefreshNonce((value) => value + 1)}
            />
          </View>
        </View>
      ) : activeItems.length > 0 ? (
        <ProfilePostGrid
          items={activeItems}
          horizontalPadding={spacing.lg}
          onPressPost={openPost}
          onLongPressPost={setActionPost}
        />
      ) : (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <View
            style={{
              paddingVertical: spacing.xl,
              alignItems: 'center',
              gap: 10,
              borderRadius: radius.xl,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.background,
              }}
            >
              <Ionicons
                name={
                  activeTab === 'posts'
                    ? 'images-outline'
                    : activeTab === 'hidden'
                      ? 'eye-off-outline'
                      : 'archive-outline'
                }
                size={22}
                color={colors.muted}
              />
            </View>
            <AppText variant="caption" color={colors.muted}>
              {activeTab === 'posts'
                ? t('feed.emptyProfile')
                : activeTab === 'hidden'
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
        {actionPost && activeTab === 'posts' ? (
          <>
            {hidePostOn ? (
              <SheetAction
                icon="eye-off-outline"
                label={t('feed.hideFromProfile')}
                onPress={() => runStateAction(actionPost, 'hidden', 'posts')}
              />
            ) : null}
            {archivePostOn ? (
              <SheetAction
                icon="archive-outline"
                label={t('feed.archivePost')}
                onPress={() => runStateAction(actionPost, 'archived', 'posts')}
              />
            ) : null}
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
        {actionPost && activeTab === 'hidden' ? (
          <>
            {hidePostOn ? (
              <SheetAction
                icon="eye-outline"
                label={t('feed.showOnProfile')}
                onPress={() => runStateAction(actionPost, 'visible', 'hidden')}
              />
            ) : null}
            {archivePostOn ? (
              <SheetAction
                icon="archive-outline"
                label={t('feed.archivePost')}
                onPress={() => runStateAction(actionPost, 'archived', 'hidden')}
              />
            ) : null}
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
        {actionPost && activeTab === 'archived' ? (
          <>
            {archivePostOn ? (
              <SheetAction
                icon="refresh-outline"
                label={t('feed.unarchivePost')}
                onPress={() => runStateAction(actionPost, 'visible', 'archived')}
              />
            ) : null}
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

      <View style={{ height: tabBarBottom }} />
    </Screen>
  );
}
