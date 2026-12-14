import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchInCallUserIds } from '@/features/discover/api';
import { fetchIdentityBadges, type IdentityBadge } from '@/features/profile/identityBadges';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { fetchFeedPage, fetchFeedSettings, toFeedError } from '../api';
import { ExploreMasonry } from './ExploreMasonry';
import { consumeFeedDirty } from '../refreshFlag';
import type { FeedCursor, FeedPost, FeedSettings } from '../types';

interface FeedPaneSnapshot {
  items: FeedPost[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  settings: FeedSettings | null;
  busyUserIds: Set<string>;
  identityBadges: Map<string, IdentityBadge>;
  loadedAt: number;
}

const feedPaneCache = new Map<string, FeedPaneSnapshot>();
const FEED_REVALIDATE_MS = 30_000;
const FEED_CACHE_LIMIT = 4;

/** İlk açılışta simge yerine akışın iskeletini gösterir. */
function FeedSkeleton() {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        paddingHorizontal: spacing.sm,
        paddingTop: spacing.xs,
      }}
    >
      {[0, 1].map((column) => (
        <View key={column} style={{ flex: 1, gap: spacing.sm }}>
          {[0, 1, 2].map((slot) => (
            <View
              key={slot}
              style={{
                height: slot === 1 ? 220 : 260,
                borderRadius: radius.xl,
                backgroundColor: colors.surface,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function DiscoverFeedPane() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const cached = userId ? feedPaneCache.get(userId) ?? null : null;
  const [items, setItems] = useState<FeedPost[]>(cached?.items ?? []);
  const [cursor, setCursor] = useState<FeedCursor | null>(cached?.cursor ?? null);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [settings, setSettings] = useState<FeedSettings | null>(cached?.settings ?? null);
  const [busyUserIds, setBusyUserIds] = useState<Set<string>>(
    () => cached?.busyUserIds ?? new Set()
  );
  const [identityBadges, setIdentityBadges] = useState<Map<string, IdentityBadge>>(
    () => cached?.identityBadges ?? new Map()
  );
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loadedOnceRef = useRef(Boolean(cached));
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const itemsRef = useRef<FeedPost[]>(cached?.items ?? []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Hesap değişirse önceki hesabın akışı gösterilmez (render sırasında senkronlanır).
  const [cacheUserId, setCacheUserId] = useState(userId);
  if (cacheUserId !== userId) {
    const next = userId ? feedPaneCache.get(userId) ?? null : null;
    setCacheUserId(userId);
    setItems(next?.items ?? []);
    setCursor(next?.cursor ?? null);
    setHasMore(next?.hasMore ?? false);
    setSettings(next?.settings ?? null);
    setBusyUserIds(next?.busyUserIds ?? new Set());
    setIdentityBadges(next?.identityBadges ?? new Map());
    setLoading(!next);
    setError(null);
    setMoreError(null);
  }

  // Ref'ler yalnızca render dışında yazılır; hesap değişiminde önbellek tazeliği sıfırlanır.
  useEffect(() => {
    const next = userId ? feedPaneCache.get(userId) ?? null : null;
    loadedAtRef.current = next?.loadedAt ?? 0;
    loadedOnceRef.current = Boolean(next);
  }, [userId]);

  useEffect(() => {
    if (!userId || items.length === 0) return;
    feedPaneCache.delete(userId);
    feedPaneCache.set(userId, {
      items,
      cursor,
      hasMore,
      settings,
      busyUserIds,
      identityBadges,
      loadedAt: loadedAtRef.current || Date.now(),
    });
    while (feedPaneCache.size > FEED_CACHE_LIMIT) {
      const oldest = feedPaneCache.keys().next().value;
      if (!oldest) break;
      feedPaneCache.delete(oldest);
    }
  }, [busyUserIds, cursor, hasMore, identityBadges, items, settings, userId]);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'quiet') => {
    const requestId = ++requestRef.current;
    if (mode === 'initial') setLoading(true);
    else if (mode === 'refresh') setRefreshing(true);
    if (mode !== 'quiet') {
      setError(null);
      setMoreError(null);
    }
    try {
      const [page, config] = await Promise.all([fetchFeedPage(null), fetchFeedSettings()]);
      if (requestRef.current !== requestId) return;
      // Kullanıcı birden fazla sayfa yüklediyse sessiz tazeleme listeyi kısaltmaz.
      if (mode === 'quiet' && itemsRef.current.length > page.items.length) {
        setSettings(config);
        loadedAtRef.current = Date.now();
        return;
      }
      setItems(page.items);
      setCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      setSettings(config);
      // Rozetler ve çağrı durumu birbirini beklemeden paralel çözülür.
      const [busy, badges] = await Promise.all([
        fetchInCallUserIds(page.items.map((item) => item.userId)),
        fetchIdentityBadges(page.items.map((item) => item.userId)),
      ]);
      if (requestRef.current !== requestId) return;
      setBusyUserIds(busy);
      setIdentityBadges(badges);
      loadedAtRef.current = Date.now();
      setError(null);
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      // Elde veri varken sessiz yenileme hatası ekranı boşaltmaz.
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
  }, []);

  useFocusEffect(
    useCallback(() => {
      const dirty = consumeFeedDirty();
      const cachedNow = userId ? feedPaneCache.get(userId) ?? null : null;
      if (dirty) {
        loadedOnceRef.current = true;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      if (!loadedOnceRef.current) {
        loadedOnceRef.current = true;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      // Yeni veri varsa simge göstermeden arka planda tazelenir.
      if (!cachedNow || Date.now() - cachedNow.loadedAt > FEED_REVALIDATE_MS) {
        void load('quiet');
      }
    }, [load, userId])
  );

  // Uygulama arka plandan dönünce veri bayatsa sessizce tazelenir.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        loadedOnceRef.current &&
        Date.now() - loadedAtRef.current > FEED_REVALIDATE_MS
      ) {
        void load('quiet');
      }
    });
    return () => subscription.remove();
  }, [load, userId]);

  const loadMore = useCallback(async () => {
    if (!hasMore || !cursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await fetchFeedPage(cursor);
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      const busy = await fetchInCallUserIds(page.items.map((item) => item.userId));
      const badges = await fetchIdentityBadges(page.items.map((item) => item.userId));
      setBusyUserIds((prev) => new Set([...prev, ...busy]));
      setIdentityBadges((prev) => new Map([...prev, ...badges]));
    } catch (caught) {
      setMoreError(caught instanceof DataError ? caught.messageKey : 'feed.errors.load');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [cursor, hasMore]);

  // Tam ekran izleyici ızgaradaki sırayı izler: alt sıradaki bir gönderiye
  // tıklanınca aşağı kaydırarak kalan tüm gönderiler sırayla izlenebilir.
  const viewerQueue = useMemo(() => items.map((item) => item.id), [items]);

  const pushPostViewer = useCallback(
    (post: FeedPost, gift: boolean) => {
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
        },
      });
    },
    [router, viewerQueue]
  );

  const openPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, false),
    [pushPostViewer]
  );

  const openGiftForPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, true),
    [pushPostViewer]
  );

  if (loading) {
    return (
      <View style={{ flex: 1, marginTop: spacing.sm }}>
        <FeedSkeleton />
      </View>
    );
  }

  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl }}>
        <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t(error)}
        </AppText>
        <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
      </View>
    );
  }

  if (settings && !settings.enabled) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl }}>
        <Ionicons name="lock-closed-outline" size={34} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('feed.disabled')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, marginTop: spacing.sm }}>
      <ExploreMasonry
        items={items}
        onPressPost={openPost}
        onGiftPost={openGiftForPost}
        previewSeconds={settings?.previewSeconds ?? 3}
        busyUserIds={busyUserIds}
        identityBadges={identityBadges}
        refreshing={refreshing}
        onRefresh={() => void load('refresh')}
        onEndReached={() => void loadMore()}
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
        empty={
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.xl,
              paddingTop: 72,
            }}
          >
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="images-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('feed.emptyTitle')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
              {t('feed.emptyBody')}
            </AppText>
            <Button
              label={t('feed.create')}
              onPress={() => router.push('/feed/new')}
              style={{ marginTop: spacing.md }}
            />
          </View>
        }
      />
    </View>
  );
}
