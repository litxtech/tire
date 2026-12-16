import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import type { CountryOption } from '@/features/countries/data';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { fetchInCallUserIds } from '@/features/discover/api';
import { fetchCountryFeedPage, setFeedLike, toFeedError } from '@/features/feed/api';
import { ExploreMasonry } from '@/features/feed/components/ExploreMasonry';
import { consumeFeedDirty } from '@/features/feed/refreshFlag';
import type { FeedCursor, FeedPost } from '@/features/feed/types';
import { useCountryUploadDoneVersion } from '@/features/feed/uploadQueue';
import { fetchIdentityBadges, type IdentityBadge } from '@/features/profile/identityBadges';
import { formatClockTime, formatZoneOffset } from '@/features/worldClock/clock';
import { COUNTRY_TIMEZONES } from '@/features/worldClock/timezones';
import { useClockNow } from '@/features/worldClock/useClockNow';
import { useI18n, type TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';

interface CountrySnapshot {
  items: FeedPost[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  busyUserIds: Set<string>;
  identityBadges: Map<string, IdentityBadge>;
  loadedAt: number;
}

const countryCache = new Map<string, CountrySnapshot>();
const COUNTRY_CACHE_LIMIT = 8;
const COUNTRY_REVALIDATE_MS = 30_000;

function writeCountryCache(code: string, snapshot: CountrySnapshot) {
  countryCache.delete(code);
  countryCache.set(code, snapshot);
  while (countryCache.size > COUNTRY_CACHE_LIMIT) {
    const oldest = countryCache.keys().next().value;
    if (!oldest) break;
    countryCache.delete(oldest);
  }
}

const CountryClockHero = memo(function CountryClockHero({
  country,
  onUpload,
}: {
  country: CountryOption;
  onUpload: () => void;
}) {
  const { t, language, locale, timeFormat } = useI18n();
  const now = useClockNow();
  const timeZone = COUNTRY_TIMEZONES[country.code] ?? 'UTC';
  const time = formatClockTime(now, timeZone, locale, timeFormat);
  const offset = formatZoneOffset(now, timeZone, locale);
  const name = countryName(country, language);

  return (
    <LinearGradient
      colors={['#22D3EE', '#6366F1', '#EC4899', '#FB923C']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.heroFrame}
    >
      <LinearGradient
        colors={['#0B63F6', '#4F46E5', '#7C3AED']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.heroSheen}
        />
        <View pointerEvents="none" style={styles.heroWatermark}>
          <Ionicons name="earth" size={150} color="rgba(255,255,255,0.13)" />
        </View>
      <View style={styles.heroTop}>
        <View style={styles.heroBadge}>
          <Ionicons name="images-outline" size={14} color="rgba(255,255,255,0.9)" />
          <AppText variant="small" color="rgba(255,255,255,0.92)" style={{ fontWeight: '700' }}>
            {t('countryGallery.badge')}
          </AppText>
        </View>
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
            {t('worldClock.live')}
          </AppText>
        </View>
      </View>

      <View style={styles.heroBody}>
        <View style={styles.heroFlag}>
          <AppText style={{ fontSize: 34, lineHeight: 40 }}>{flagEmoji(country.code)}</AppText>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={styles.heroCountry} color="#FFFFFF" numberOfLines={2}>
            {name}
          </AppText>
          <AppText style={styles.heroTime} color="#FFFFFF">
            {time}
          </AppText>
          {offset ? (
            <AppText variant="small" color="rgba(255,255,255,0.84)">
              {offset}
            </AppText>
          ) : null}
        </View>
      </View>

      <AppText style={styles.heroPrompt} color="#FFFFFF">
        {t('countryGallery.prompt')}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('countryGallery.upload')}
        onPress={onUpload}
        style={({ pressed }) => [styles.heroCta, pressed ? { opacity: 0.88 } : null]}
      >
        <Ionicons name="cloud-upload-outline" size={18} color="#0C4A6E" />
        <AppText style={{ color: '#0C4A6E', fontWeight: '800', fontSize: 14.5 }}>
          {t('countryGallery.upload')}
        </AppText>
      </Pressable>
      </LinearGradient>
    </LinearGradient>
  );
});

function CountryGalleryBody({ country }: { country: CountryOption }) {
  const { t, language } = useI18n();
  const router = useRouter();
  const code = country.code;
  const cached = countryCache.get(code) ?? null;
  const [items, setItems] = useState<FeedPost[]>(cached?.items ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [busyUserIds, setBusyUserIds] = useState<Set<string>>(
    () => cached?.busyUserIds ?? new Set()
  );
  const [identityBadges, setIdentityBadges] = useState<Map<string, IdentityBadge>>(
    () => cached?.identityBadges ?? new Map()
  );
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loadedOnceRef = useRef(Boolean(cached));
  const loadedPagesRef = useRef(1);
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const itemsRef = useRef<FeedPost[]>(cached?.items ?? []);
  const cursorRef = useRef<FeedCursor | null>(cached?.cursor ?? null);
  const hasMoreRef = useRef(Boolean(cached?.hasMore));
  const busyRef = useRef<Set<string>>(cached?.busyUserIds ?? new Set());
  const badgesRef = useRef<Map<string, IdentityBadge>>(cached?.identityBadges ?? new Map());
  const likingRef = useRef<Set<string>>(new Set());
  const viewerOpenedRef = useRef(false);

  const doneVersion = useCountryUploadDoneVersion(code);
  const lastDoneVersionRef = useRef(doneVersion);

  const persistCache = useCallback(() => {
    writeCountryCache(code, {
      items: itemsRef.current,
      cursor: cursorRef.current,
      hasMore: hasMoreRef.current,
      busyUserIds: busyRef.current,
      identityBadges: badgesRef.current,
      loadedAt: loadedAtRef.current || Date.now(),
    });
  }, [code]);

  const fetchUserMeta = useCallback(
    (userIds: string[], requestId: number) => {
      if (userIds.length === 0) return;
      void Promise.all([fetchInCallUserIds(userIds), fetchIdentityBadges(userIds)])
        .then(([busy, badges]) => {
          if (requestRef.current !== requestId) return;
          const mergedBusy = new Set([...busyRef.current, ...busy]);
          const mergedBadges = new Map([...badgesRef.current, ...badges]);
          busyRef.current = mergedBusy;
          badgesRef.current = mergedBadges;
          setBusyUserIds(mergedBusy);
          setIdentityBadges(mergedBadges);
          persistCache();
        })
        .catch(() => undefined);
    },
    [persistCache]
  );

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      else if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'quiet') {
        setError(null);
        setMoreError(null);
      }
      try {
        const page = await fetchCountryFeedPage(code, null);
        if (requestRef.current !== requestId) return;
        if (mode === 'quiet' && loadedPagesRef.current > 1 && page.items.length > 0) {
          // Kullanıcı birkaç sayfa kaydırdıysa sessiz tazeleme listeyi kısaltmaz;
          // ilk sayfa tazelenir, sonraki sayfalar korunur ve silinen kartlar düşer.
          const fresh = new Map(page.items.map((item) => [item.id, item]));
          const previous = itemsRef.current;
          const lastFreshId = page.items[page.items.length - 1]?.id;
          const lastIndex = lastFreshId
            ? previous.findIndex((item) => item.id === lastFreshId)
            : -1;
          const boundary = lastIndex >= 0 ? lastIndex + 1 : 0;
          const tail = previous.slice(boundary).filter((item) => !fresh.has(item.id));
          const merged = [...page.items, ...tail];
          itemsRef.current = merged;
          setItems(merged);
        } else {
          itemsRef.current = page.items;
          cursorRef.current = page.nextCursor;
          hasMoreRef.current = Boolean(page.nextCursor);
          loadedPagesRef.current = 1;
          setItems(page.items);
        }
        loadedAtRef.current = Date.now();
        loadedOnceRef.current = true;
        setError(null);
        persistCache();
        fetchUserMeta(page.items.map((item) => item.userId), requestId);
      } catch (caught) {
        if (requestRef.current !== requestId) return;
        if (mode !== 'quiet' || itemsRef.current.length === 0) {
          setError(
            caught instanceof DataError
              ? caught.messageKey
              : toFeedError(caught, 'feed.errors.load').messageKey
          );
        }
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [code, fetchUserMeta, persistCache]
  );

  useFocusEffect(
    useCallback(() => {
      const dirty = consumeFeedDirty();
      const cachedNow = countryCache.get(code) ?? null;
      const jobFinished = doneVersion !== lastDoneVersionRef.current;
      if (jobFinished) lastDoneVersionRef.current = doneVersion;
      if (viewerOpenedRef.current) {
        viewerOpenedRef.current = false;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      if (!loadedOnceRef.current || dirty || jobFinished) {
        loadedOnceRef.current = true;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      if (!cachedNow || Date.now() - cachedNow.loadedAt > COUNTRY_REVALIDATE_MS) {
        void load('quiet');
      }
    }, [code, doneVersion, load])
  );

  const loadMore = useCallback(async () => {
    const startCursor = cursorRef.current;
    if (!hasMoreRef.current || !startCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(null);
    const requestId = requestRef.current;
    try {
      const page = await fetchCountryFeedPage(code, startCursor);
      if (requestRef.current !== requestId) return;
      const seen = new Set(itemsRef.current.map((item) => item.id));
      const appended = page.items.filter((item) => !seen.has(item.id));
      const next = appended.length > 0 ? [...itemsRef.current, ...appended] : itemsRef.current;
      itemsRef.current = next;
      cursorRef.current = page.nextCursor;
      hasMoreRef.current = Boolean(page.nextCursor);
      loadedPagesRef.current += 1;
      setItems(next);
      persistCache();
      fetchUserMeta(appended.map((item) => item.userId), requestId);
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      setMoreError(
        caught instanceof DataError
          ? caught.messageKey
          : toFeedError(caught, 'feed.errors.load').messageKey
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [code, fetchUserMeta, persistCache]);

  const applyPostPatch = useCallback(
    (postId: string, patch: Partial<Pick<FeedPost, 'likedByMe' | 'likeCount'>>) => {
      const next = itemsRef.current.map((item) =>
        item.id === postId ? { ...item, ...patch } : item
      );
      itemsRef.current = next;
      setItems(next);
      persistCache();
    },
    [persistCache]
  );

  const handleLikePost = useCallback(
    async (post: FeedPost) => {
      if (likingRef.current.has(post.id)) return;
      likingRef.current.add(post.id);
      const nextLiked = !post.likedByMe;
      const previous = { likedByMe: post.likedByMe, likeCount: post.likeCount };
      applyPostPatch(post.id, {
        likedByMe: nextLiked,
        likeCount: Math.max(0, post.likeCount + (nextLiked ? 1 : -1)),
      });
      try {
        const result = await setFeedLike(post.id, nextLiked);
        applyPostPatch(post.id, { likedByMe: result.liked, likeCount: result.likeCount });
      } catch {
        applyPostPatch(post.id, previous);
        Alert.alert(t('feed.errorTitle'), t('feed.errors.like'));
      } finally {
        likingRef.current.delete(post.id);
      }
    },
    [applyPostPatch, t]
  );

  const viewerQueue = useMemo(() => items.map((item) => item.id), [items]);

  const pushPostViewer = useCallback(
    (post: FeedPost, gift: boolean, comments = false) => {
      viewerOpenedRef.current = true;
      const media = post.media[0];
      const poster = media ? (media.kind === 'photo' ? media.url : media.thumbUrl) : null;
      const itemIndex = viewerQueue.indexOf(post.id);
      router.push({
        pathname: '/post/[id]',
        params: {
          id: post.id,
          poster: poster ?? '',
          url: media?.url ?? '',
          kind: media?.kind ?? '',
          ids: JSON.stringify(viewerQueue),
          index: String(itemIndex >= 0 ? itemIndex : 0),
          ...(gift ? { gift: '1' } : {}),
          ...(comments ? { comments: '1' } : {}),
        },
      });
    },
    [router, viewerQueue]
  );

  const openPost = useCallback((post: FeedPost) => pushPostViewer(post, false), [pushPostViewer]);
  const openComments = useCallback(
    (post: FeedPost) => pushPostViewer(post, false, true),
    [pushPostViewer]
  );
  const openGift = useCallback((post: FeedPost) => pushPostViewer(post, true), [pushPostViewer]);

  const openUpload = useCallback(() => {
    router.push({ pathname: '/feed/new', params: { country: code } });
  }, [code, router]);

  const hero = useMemo(
    () => (
      <View style={styles.heroWrap}>
        <CountryClockHero country={country} onUpload={openUpload} />
      </View>
    ),
    [country, openUpload]
  );

  const emptyState = loading ? (
    <View style={styles.stateBox}>
      <ActivityIndicator color={colors.accent} />
    </View>
  ) : error ? (
    <View style={styles.stateBox}>
      <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
      <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
        {t(error)}
      </AppText>
      <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
    </View>
  ) : (
    <View style={styles.emptyBox}>
      <View style={styles.emptyIcon}>
        <Ionicons name="images-outline" size={28} color={colors.accent} />
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {t('countryGallery.emptyTitle')}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {t('countryGallery.emptyBody', { country: countryName(country, language) })}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('countryGallery.upload')}
        onPress={openUpload}
        style={({ pressed }) => [styles.emptyCta, pressed ? { opacity: 0.86 } : null]}
      >
        <LinearGradient
          colors={['#0B63F6', '#4F46E5', '#7C3AED']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.emptyCtaGradient}
        >
          <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
          <AppText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14.5 }}>
            {t('countryGallery.upload')}
          </AppText>
        </LinearGradient>
      </Pressable>
    </View>
  );

  return (
    <ExploreMasonry
      header={hero}
      items={items}
      onPressPost={openPost}
      onGiftPost={openGift}
      onLikePost={(post) => void handleLikePost(post)}
      onCommentPost={openComments}
      busyUserIds={busyUserIds}
      identityBadges={identityBadges}
      refreshing={refreshing}
      onRefresh={() => void load('refresh')}
      onEndReached={() => void loadMore()}
      empty={emptyState}
      footer={
        loadingMore ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : moreError ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void loadMore()}
            style={{ paddingVertical: spacing.lg, alignItems: 'center', gap: 4 }}
          >
            <AppText variant="caption" color={colors.danger}>
              {t(moreError)}
            </AppText>
            <AppText variant="small" color={colors.accent}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        ) : null
      }
    />
  );
}

export default function CountryGalleryScreen() {
  const { t, language } = useI18n();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = typeof params.code === 'string' ? params.code.toUpperCase() : '';
  const country = useMemo(() => getCountry(code), [code]);

  return (
    <Screen padded={false}>
      <View style={styles.root}>
        <View style={styles.headerWrap}>
          <BackHeader
            title={
              country
                ? `${flagEmoji(country.code)} ${countryName(country, language)}`
                : t('worldClock.title')
            }
            subtitle={country ? t('countryGallery.badge') : t('worldClock.subtitle')}
            fallbackHref="/world-clock"
          />
        </View>
        {country ? (
          <CountryGalleryBody country={country} />
        ) : (
          <View style={styles.stateBox}>
            <Ionicons name="globe-outline" size={34} color={colors.muted} />
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t('worldClock.empty')}
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    headerWrap: {
      paddingHorizontal: spacing.xl,
    },
    heroWrap: {
      paddingHorizontal: 12,
      paddingBottom: spacing.md,
      paddingTop: 2,
    },
    heroFrame: {
      borderRadius: radius.xl,
      padding: 1.8,
      shadowColor: '#EC4899',
      shadowOpacity: 0.36,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 10 },
      elevation: 10,
    },
    hero: {
      borderRadius: radius.xl - 2,
      padding: spacing.lg,
      gap: spacing.sm,
      overflow: 'hidden',
    },
    heroSheen: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 72,
    },
    heroWatermark: {
      position: 'absolute',
      right: -20,
      bottom: -28,
    },
    heroTop: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      gap: spacing.sm,
    },
    heroBadge: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    liveBadge: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 5,
      height: 25,
      paddingHorizontal: 9,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.3)',
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    heroBody: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: spacing.md,
      marginTop: 2,
    },
    heroFlag: {
      width: 62,
      height: 62,
      borderRadius: radius.full,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.32)',
    },
    heroCountry: {
      fontSize: 19,
      fontWeight: '800',
      letterSpacing: -0.2,
    },
    heroTime: {
      fontSize: 30,
      lineHeight: 35,
      fontWeight: '800',
      letterSpacing: -0.5,
      fontVariant: ['tabular-nums'],
    },
    heroPrompt: {
      fontSize: 14,
      lineHeight: 19,
      fontWeight: '700',
      marginTop: 2,
    },
    heroCta: {
      alignSelf: 'flex-start',
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 7,
      height: 40,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: '#FFFFFF',
      marginTop: 2,
    },
    stateBox: {
      flex: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: spacing.md,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xxl,
    },
    emptyBox: {
      flex: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    emptyIcon: {
      width: 58,
      height: 58,
      borderRadius: radius.full,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: colors.accentSoft,
      marginBottom: 2,
    },
    emptyCta: {
      marginTop: spacing.sm,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    emptyCtaGradient: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 7,
      height: 44,
      paddingHorizontal: spacing.xl,
    },
  })
);
