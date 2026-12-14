import { Ionicons } from '@expo/vector-icons';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { fetchFeedPage, fetchFeedSettings, fetchFeedUserSummary } from '@/features/feed/api';
import { ProfilePostGrid } from '@/features/feed/components/FeedGrid';
import { isFeedDirty } from '@/features/feed/refreshFlag';
import type { FeedPost, FeedSettings } from '@/features/feed/types';
import { fetchAvatarFrameStore } from '@/features/frames/api';
import { ProfileLevelCard } from '@/features/frames/components/LevelBadge';
import type { AvatarFrameStore } from '@/features/frames/types';
import { fetchMyProfile, fetchProfileStats } from '@/features/profile/api';
import { ProfileFinanceShortcuts } from '@/features/profile/components/ProfileFinanceShortcuts';
import { ProfileHero } from '@/features/profile/components/ProfileHero';
import { ProfileHeroActions } from '@/features/profile/components/ProfileHeroActions';
import type { MyProfile, ProfileStats } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { consumeProfileDirty } from '@/features/profile/refreshFlag';
import { StarProfileSection } from '@/features/star/StarProfileSection';
import { useSupportUnread } from '@/features/support/unread';
import { useTheme } from '@/features/theme/ThemeProvider';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { useI18n } from '@/i18n';

interface ProfileSnapshot {
  profile: MyProfile | null;
  stats: ProfileStats | null;
  posts: FeedPost[];
  postCount: number | null;
  feedSettings: FeedSettings | null;
  frameStore: AvatarFrameStore | null;
  loadedAt: number;
}

// Profil sekmesi verisi sekme geçişlerinde anında görünür; ağ yalnızca bayatta çalışır.
const profileCache = new Map<string, ProfileSnapshot>();
const PROFILE_REVALIDATE_MS = 30_000;

function HeaderButton({
  icon,
  label,
  onPress,
}: {
  icon: 'add' | 'settings-outline' | 'shield-checkmark-outline' | 'gift-outline';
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
  onAdd,
  onSettings,
  onSupport,
  onInvite,
  supportUnread,
  isAdmin,
  onAdmin,
}: {
  onAdd: () => void;
  onSettings: () => void;
  onSupport: () => void;
  onInvite: () => void;
  supportUnread: number;
  isAdmin: boolean;
  onAdmin: () => void;
}) {
  const { t } = useI18n();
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
      <HeaderButton icon="add" label={t('feed.create')} onPress={onAdd} />
      <InviteHeaderButton onPress={onInvite} />
      <SupportHeaderButton onPress={onSupport} unread={supportUnread} />
      {isAdmin ? (
        <HeaderButton
          icon="shield-checkmark-outline"
          label={t('profile.adminPanel')}
          onPress={onAdmin}
        />
      ) : null}
      <HeaderButton icon="settings-outline" label={t('settings.title')} onPress={onSettings} />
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

  // Listeye eklenmemiş ama sunucuda yetkili yöneticiler de paneli görebilsin.
  const adminCheck = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), [])
  );
  const isAdmin = isListedAdmin || adminCheck.data !== null;

  const { snapshot: vipStatus } = useVipStatusState();
  const supportUnread = useSupportUnread();
  const initialUserId = user?.id ?? null;
  const initialCache = initialUserId ? profileCache.get(initialUserId) ?? null : null;

  const [profile, setProfile] = useState<MyProfile | null>(initialCache?.profile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(initialCache?.stats ?? null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [posts, setPosts] = useState<FeedPost[]>(initialCache?.posts ?? []);
  const [postCount, setPostCount] = useState<number | null>(initialCache?.postCount ?? null);
  const [feedSettings, setFeedSettings] = useState<FeedSettings | null>(
    initialCache?.feedSettings ?? null
  );
  const [postsLoading, setPostsLoading] = useState(false);
  const [frameStore, setFrameStore] = useState<AvatarFrameStore | null>(
    initialCache?.frameStore ?? null
  );
  const [overCover, setOverCover] = useState(true);
  const requestRef = useRef(0);
  const loadedAtRef = useRef(initialCache?.loadedAt ?? 0);

  // Hesap değişince önceki hesabın önbelleği gösterilmez (render sırasında senkronlanır).
  const currentUserId = user?.id ?? null;
  const [cacheUserId, setCacheUserId] = useState<string | null>(currentUserId);
  if (cacheUserId !== currentUserId) {
    const next = currentUserId ? profileCache.get(currentUserId) ?? null : null;
    setCacheUserId(currentUserId);
    setProfile(next?.profile ?? null);
    setStats(next?.stats ?? null);
    setPosts(next?.posts ?? []);
    setPostCount(next?.postCount ?? null);
    setFeedSettings(next?.feedSettings ?? null);
    setFrameStore(next?.frameStore ?? null);
  }

  // Ref'ler yalnızca render dışında yazılır; hesap değişiminde önbellek tazeliği sıfırlanır.
  useEffect(() => {
    loadedAtRef.current = currentUserId ? profileCache.get(currentUserId)?.loadedAt ?? 0 : 0;
  }, [currentUserId]);

  // Kapak kaydırılıp yukarı çıkınca durum çubuğu simgeleri zemin rengine döner.
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setOverCover(event.nativeEvent.contentOffset.y < 120);
  }, []);

  // Başarılı çekimler sonraki açılışlar için önbelleğe yazılır (state tetiklemez).
  useEffect(() => {
    if (!user?.id || !profile) return;
    profileCache.delete(user.id);
    profileCache.set(user.id, {
      profile,
      stats,
      posts,
      postCount,
      feedSettings,
      frameStore,
      loadedAt: loadedAtRef.current || Date.now(),
    });
    while (profileCache.size > 4) {
      const oldest = profileCache.keys().next().value;
      if (!oldest) break;
      profileCache.delete(oldest);
    }
  }, [feedSettings, frameStore, postCount, posts, profile, stats, user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadVipStatus();
      const cachedNow = profileCache.get(user.id) ?? null;
      const stale =
        !cachedNow ||
        consumeProfileDirty() ||
        isFeedDirty() ||
        Date.now() - loadedAtRef.current > PROFILE_REVALIDATE_MS;
      if (!stale) return;

      let active = true;
      const requestId = ++requestRef.current;
      // Önbellek varsa simge gösterilmez; hata olursa eldeki profil korunur.
      const silent = Boolean(cachedNow);
      if (!silent) {
        setProfileLoading(true);
        setPostsLoading(true);
      }

      void (async () => {
        const [profileResult, statsResult, postsResult, countResult, settingsResult, framesResult] =
          await Promise.allSettled([
            fetchMyProfile(user.id),
            fetchProfileStats(user.id),
            fetchFeedPage(null, user.id, 30),
            fetchFeedUserSummary(user.id),
            fetchFeedSettings(),
            fetchAvatarFrameStore(),
          ]);
        if (!active || requestId !== requestRef.current) return;

        if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
        else if (!silent) setProfile(null);
        if (statsResult.status === 'fulfilled') setStats(statsResult.value);
        else if (!silent) setStats(null);
        if (postsResult.status === 'fulfilled') setPosts(postsResult.value.items);
        else if (!silent) setPosts([]);
        if (countResult.status === 'fulfilled') setPostCount(countResult.value.postCount);
        else if (!silent) setPostCount(null);
        if (settingsResult.status === 'fulfilled') setFeedSettings(settingsResult.value);
        else if (!silent) setFeedSettings(null);
        if (framesResult.status === 'fulfilled') setFrameStore(framesResult.value);
        else if (!silent) setFrameStore(null);

        if (profileResult.status === 'fulfilled') loadedAtRef.current = Date.now();
        setProfileLoading(false);
        setPostsLoading(false);
      })();

      return () => {
        active = false;
      };
    }, [user])
  );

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
        ids: JSON.stringify(posts.map((item) => item.id)),
        index: String(index >= 0 ? index : 0),
      },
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
                onAdd={() => router.push('/feed/new')}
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
            <HeaderButton
              icon="add"
              label={t('feed.create')}
              onPress={() => router.push('/feed/new')}
            />
            <InviteHeaderButton onPress={() => router.push('/invite')} />
            <SupportHeaderButton
              onPress={() => router.push('/help')}
              unread={supportUnread}
            />
            {isAdmin ? (
              <HeaderButton
                icon="shield-checkmark-outline"
                label={t('profile.adminPanel')}
                onPress={() => router.push('/admin')}
              />
            ) : null}
            <HeaderButton
              icon="settings-outline"
              label={t('settings.title')}
              onPress={() => router.push('/settings')}
            />
          </View>
          <Card style={{ alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm }}>
            <Avatar uri={null} name={user.email} size={64} userId={user.id} />
            <AppText variant="caption" color={colors.textSecondary}>
              {user.email ?? t('common.user')}
            </AppText>
            <Button label={t('profile.edit')} variant="secondary" onPress={() => router.push('/profile/edit')} />
          </Card>
        </View>
      )}

      <View style={{ paddingHorizontal: spacing.xl }}>
        <ProfileFinanceShortcuts
          isVip={Boolean(vipStatus?.isVip)}
          onBuyCoins={() =>
            router.push({ pathname: '/wallet', params: { tab: 'packages' } })
          }
          onTasks={() => router.push('/tasks')}
          onWallet={() => router.push('/wallet')}
          onVip={() => router.push(vipStatus?.isVip ? '/vip/manage' : '/vip')}
        />

        <AgencyShortcut />

        {profile ? <ProfileLevelCard store={frameStore} onPress={() => router.push('/frames')} /> : null}

        {profile ? <StarProfileSection userId={profile.id} /> : null}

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
      </View>

      {postsLoading && posts.length === 0 ? (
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
      ) : posts.length > 0 ? (
        <ProfilePostGrid items={posts} previewSeconds={previewSeconds} onPressPost={openPost} />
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
    </Screen>
  );
}
