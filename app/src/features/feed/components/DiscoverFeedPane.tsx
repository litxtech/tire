import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  View,
  type FlatList,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchInCallUserIds } from '@/features/discover/api';
import { fetchIdentityBadges, type IdentityBadge } from '@/features/profile/identityBadges';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { fetchFeedPage, fetchFeedSettings, setFeedLike, toFeedError } from '../api';
import { useFeedAdminAccess, useHiddenFeedWindows } from '../adminAccess';
import { FeedAdminSheet, HiddenWindowsSheet } from './FeedAdminSheet';
import { ExploreMasonry } from './ExploreMasonry';
import { consumeFeedDirty, markFeedDirty } from '../refreshFlag';
import type { FeedCursor, FeedPage, FeedPost, FeedSettings } from '../types';
import { fetchPrivatePhotosPage, toPrivatePhotoError } from '@/features/privatePhotos/api';
import {
  consumePrivatePhotosDirty,
  isPrivatePhotosDirty,
} from '@/features/privatePhotos/refreshFlag';
import { PrivatePhotoGrid } from '@/features/privatePhotos/components/PrivatePhotoGrid';
import type { PrivatePhoto, PrivatePhotoCursor } from '@/features/privatePhotos/types';
import { subscribeDiscoverScrollToTop } from '@/features/discover/scrollToTop';

type FeedCategory = 'all' | 'video' | 'photo' | 'popular' | 'private';

const FEED_CATEGORIES: {
  key: FeedCategory;
  label: TranslationKey;
  icon: 'grid-outline' | 'play-circle-outline' | 'image-outline' | 'flame-outline' | 'lock-closed-outline';
}[] = [
  { key: 'all', label: 'discover.all', icon: 'grid-outline' },
  { key: 'video', label: 'feed.video', icon: 'play-circle-outline' },
  { key: 'photo', label: 'messages.previewPhoto', icon: 'image-outline' },
  { key: 'popular', label: 'wallet.popular', icon: 'flame-outline' },
  { key: 'private', label: 'privatePhotos.category', icon: 'lock-closed-outline' },
];

/** Video/Fotoğraf sekmesinde ilk açılışta yeterli içerik görünene kadar sayfa tamamlanır. */
const MIN_CATEGORY_FILL = 8;
const MAX_CATEGORY_FILL_PAGES = 4;

function matchesCategory(post: FeedPost, category: FeedCategory): boolean {
  if (category === 'all' || category === 'popular') return true;
  if (category === 'private') return false;
  const media = post.media[0];
  return Boolean(media && media.kind === category);
}

function visibleCountFor(items: FeedPost[], category: FeedCategory): number {
  if (category === 'all' || category === 'popular' || category === 'private') return items.length;
  return items.filter((post) => matchesCategory(post, category)).length;
}

function popularityScore(post: FeedPost): number {
  return post.likeCount * 2 + post.commentCount * 3 + post.starRatingCount * 4 + post.viewCount * 0.01;
}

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
/** Askıda kalan ağ isteği akışı sonsuz iskelette bırakmasın diye tekil istek süresi. */
const FEED_REQUEST_DEADLINE_MS = 12_000;
/** İlk deneme bu süreden uzun sürdüyse (bayat bağlantı) ikinci denemeyi beklemeden hata göster. */
const FEED_RETRY_MAX_ELAPSED_MS = 6_000;
/** Her şeye rağmen yükleme durumu bu süreden fazla açık kalamaz. */
const FEED_LOAD_WATCHDOG_MS = 25_000;

function withRequestDeadline<T>(promise: Promise<T>, ms = FEED_REQUEST_DEADLINE_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new DataError('errors.network', 'timeout'));
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** İlk açılışta simge yerine akışın iskeletini gösterir. */
function FeedSkeleton() {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: spacing.md,
        paddingTop: spacing.xs,
      }}
    >
      {[0, 1].map((column) => (
        <View key={column} style={{ flex: 1, gap: 10 }}>
          {[0, 1, 2].map((slot) => (
            <View
              key={slot}
              style={{
                aspectRatio: 1 / 1.25,
                borderRadius: 16,
                backgroundColor: colors.surface,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

interface DiscoverFeedPaneProps {
  onSearch?: () => void;
}

export function DiscoverFeedPane({ onSearch }: DiscoverFeedPaneProps) {
  const searchEnabled = useFeature('discover.search');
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
  const [category, setCategory] = useState<FeedCategory>('all');
  const restrictedContent = settings?.restrictedContent === true;
  const [busyUserIds, setBusyUserIds] = useState<Set<string>>(
    () => cached?.busyUserIds ?? new Set()
  );
  const [identityBadges, setIdentityBadges] = useState<Map<string, IdentityBadge>>(
    () => cached?.identityBadges ?? new Map()
  );
  const adminAccess = useFeedAdminAccess(userId);
  const {
    entries: hiddenEntries,
    hiddenIds: hiddenPostIds,
    hideWindow: hideWindowLocal,
    hideUserWindows: hideUserWindowsLocal,
    restoreWindow: restoreWindowLocal,
    restoreAll: restoreAllLocal,
  } = useHiddenFeedWindows(userId);
  const [adminPost, setAdminPost] = useState<FeedPost | null>(null);
  const [hiddenSheetOpen, setHiddenSheetOpen] = useState(false);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loadedOnceRef = useRef(Boolean(cached));
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const itemsRef = useRef<FeedPost[]>(cached?.items ?? []);
  const cursorRef = useRef<FeedCursor | null>(cached?.cursor ?? null);
  const hasMoreRef = useRef<boolean>(cached?.hasMore ?? false);
  const categoryRef = useRef<FeedCategory>('all');
  const restrictedRef = useRef(cached?.settings?.restrictedContent === true);
  useEffect(() => {
    restrictedRef.current = restrictedContent;
    if (restrictedContent && categoryRef.current === 'private') {
      categoryRef.current = 'all';
      setCategory('all');
    }
  }, [restrictedContent]);
  const categories = useMemo(
    () => FEED_CATEGORIES.filter((entry) => entry.key !== 'private' || !restrictedContent),
    [restrictedContent]
  );
  const loadingMoreHandlerRef = useRef<() => void>(() => undefined);
  const fillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const likingRef = useRef<Set<string>>(new Set());
  const masonryRef = useRef<FlatList<FeedPost> | null>(null);
  const privateGridRef = useRef<FlatList<PrivatePhoto> | null>(null);

  useEffect(
    () =>
      subscribeDiscoverScrollToTop(() => {
        masonryRef.current?.scrollToOffset({ offset: 0, animated: true });
        privateGridRef.current?.scrollToOffset({ offset: 0, animated: true });
      }),
    []
  );

  // Özel Koleksiyon sekmesi kendi sayfalı listesini kullanır; normal akış verisini etkilemez.
  const [privateItems, setPrivateItems] = useState<PrivatePhoto[]>([]);
  const [privateLoading, setPrivateLoading] = useState(false);
  const [privateRefreshing, setPrivateRefreshing] = useState(false);
  const [privateLoadingMore, setPrivateLoadingMore] = useState(false);
  const [privateError, setPrivateError] = useState<TranslationKey | null>(null);
  const [privateMoreError, setPrivateMoreError] = useState<TranslationKey | null>(null);
  const privateRequestRef = useRef(0);
  const privateLoadedRef = useRef(false);
  const privateItemsRef = useRef<PrivatePhoto[]>([]);
  const privateCursorRef = useRef<PrivatePhotoCursor | null>(null);
  const privateHasMoreRef = useRef(false);
  const privateLoadingMoreRef = useRef(false);

  const loadPrivatePhotos = useCallback(async (mode: 'initial' | 'refresh' | 'quiet') => {
    if (restrictedRef.current) {
      setPrivateItems([]);
      setPrivateLoading(false);
      setPrivateRefreshing(false);
      return;
    }
    const requestId = ++privateRequestRef.current;
    if (mode === 'initial') setPrivateLoading(true);
    else if (mode === 'refresh') setPrivateRefreshing(true);
    if (mode !== 'quiet') {
      setPrivateError(null);
      setPrivateMoreError(null);
    }
    try {
      const page = await withRequestDeadline(fetchPrivatePhotosPage(null));
      if (privateRequestRef.current !== requestId) return;
      privateItemsRef.current = page.items;
      privateCursorRef.current = page.nextCursor;
      privateHasMoreRef.current = Boolean(page.nextCursor);
      setPrivateItems(page.items);
      setPrivateError(null);
      privateLoadedRef.current = true;
    } catch (caught) {
      if (privateRequestRef.current !== requestId) return;
      if (mode !== 'quiet' || privateItemsRef.current.length === 0) {
        setPrivateError(
          caught instanceof DataError
            ? caught.messageKey
            : toPrivatePhotoError(caught).messageKey
        );
      }
    } finally {
      if (privateRequestRef.current === requestId) {
        setPrivateLoading(false);
        setPrivateRefreshing(false);
      }
    }
  }, []);

  const loadMorePrivatePhotos = useCallback(async () => {
    const startCursor = privateCursorRef.current;
    if (!privateHasMoreRef.current || !startCursor || privateLoadingMoreRef.current) return;
    privateLoadingMoreRef.current = true;
    setPrivateLoadingMore(true);
    setPrivateMoreError(null);
    const requestId = privateRequestRef.current;
    try {
      const page = await withRequestDeadline(fetchPrivatePhotosPage(startCursor));
      if (privateRequestRef.current !== requestId) return;
      const seen = new Set(privateItemsRef.current.map((item) => item.id));
      const appended = page.items.filter((item) => !seen.has(item.id));
      const nextItems = appended.length > 0 ? [...privateItemsRef.current, ...appended] : privateItemsRef.current;
      privateItemsRef.current = nextItems;
      privateCursorRef.current = page.nextCursor;
      privateHasMoreRef.current = Boolean(page.nextCursor);
      setPrivateItems(nextItems);
    } catch (caught) {
      if (privateRequestRef.current !== requestId) return;
      setPrivateMoreError(
        caught instanceof DataError
          ? caught.messageKey
          : toPrivatePhotoError(caught).messageKey
      );
    } finally {
      privateLoadingMoreRef.current = false;
      setPrivateLoadingMore(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const privateDirty = consumePrivatePhotosDirty();
      if (!restrictedRef.current && (!privateLoadedRef.current || privateDirty || isPrivatePhotosDirty())) {
        if (categoryRef.current === 'private' || privateLoadedRef.current) {
          void loadPrivatePhotos(privateItemsRef.current.length === 0 ? 'initial' : 'quiet');
        }
      }
    }, [loadPrivatePhotos])
  );

  const scheduleCategoryFill = useCallback(() => {
    if (fillTimerRef.current) clearTimeout(fillTimerRef.current);
    fillTimerRef.current = setTimeout(() => {
      fillTimerRef.current = null;
      const active = categoryRef.current;
      if (active === 'all' || active === 'popular' || active === 'private') return;
      if (
        hasMoreRef.current &&
        visibleCountFor(itemsRef.current, active) < MIN_CATEGORY_FILL &&
        !loadingMoreRef.current
      ) {
        loadingMoreHandlerRef.current();
      }
    }, 0);
  }, []);

  useEffect(
    () => () => {
      if (fillTimerRef.current) clearTimeout(fillTimerRef.current);
    },
    []
  );

  // Güvenlik ağı: istek beklenmedik biçimde askıda kalsa bile iskelet yüklemesi
  // sonsuza kadar açık kalmaz; eski istek kimliği geçersiz kılınır ve hata/tekrar dene gösterilir.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      requestRef.current += 1;
      setLoading(false);
      setRefreshing(false);
      setError((prev) => prev ?? 'errors.network');
    }, FEED_LOAD_WATCHDOG_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  useEffect(() => {
    if (!adminNotice) return;
    const timer = setTimeout(() => setAdminNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [adminNotice]);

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
    const blank = itemsRef.current.length === 0;
    if (mode === 'initial' || (mode === 'quiet' && blank)) setLoading(true);
    else if (mode === 'refresh') setRefreshing(true);
    if (mode !== 'quiet' || blank) {
      setError(null);
      setMoreError(null);
    }
    try {
      const fetchLatest = async () => {
        const [pageResult, settingsResult] = await Promise.allSettled([
          withRequestDeadline(fetchFeedPage(null)),
          withRequestDeadline(fetchFeedSettings()),
        ]);
        if (pageResult.status === 'rejected') throw pageResult.reason;
        return {
          page: pageResult.value,
          config: settingsResult.status === 'fulfilled' ? settingsResult.value : null,
        };
      };
      let result: Awaited<ReturnType<typeof fetchLatest>>;
      const firstAttemptAt = Date.now();
      try {
        result = await fetchLatest();
      } catch (caught) {
        const mapped = caught instanceof DataError ? caught : toFeedError(caught, 'feed.errors.load');
        // iOS'ta kopan bağlantı "Load failed" gibi ağ hataları üretir; hızlı başarısız olan
        // ağ hatalarında sessizce bir kez tekrar dene. Zaman aşımına uğrayan (yavaş/askıda)
        // istekte tekrar denemek kullanıcıyı ikinci kez bekletir; doğrudan hatayı göster.
        if (
          mapped.messageKey !== 'errors.network' ||
          requestRef.current !== requestId ||
          Date.now() - firstAttemptAt >= FEED_RETRY_MAX_ELAPSED_MS
        ) {
          throw caught;
        }
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (requestRef.current !== requestId) return;
        result = await fetchLatest();
      }
      if (requestRef.current !== requestId) return;
      const { page, config } = result;
      // Kullanıcı birden fazla sayfa yüklediyse sessiz tazeleme listeyi kısaltmaz.
      if (mode === 'quiet' && itemsRef.current.length > page.items.length) {
        if (config) setSettings(config);
        loadedAtRef.current = Date.now();
        setLoading(false);
        setRefreshing(false);
        return;
      }
      setItems(page.items);
      itemsRef.current = page.items;
      setCursor(page.nextCursor);
      cursorRef.current = page.nextCursor;
      setHasMore(Boolean(page.nextCursor));
      hasMoreRef.current = Boolean(page.nextCursor);
      if (config) setSettings(config);
      loadedAtRef.current = Date.now();
      setError(null);
      // Akış içeriği hazır olur olmaz iskelet/spinner kalkar; çağrı ve rozet
      // bilgileri ayrı istekte paralel gelir, ilk boyamayı bekletmez.
      setLoading(false);
      setRefreshing(false);
      const activeCategory = categoryRef.current;
      if (
        activeCategory !== 'all' &&
        activeCategory !== 'popular' &&
        activeCategory !== 'private' &&
        page.nextCursor &&
        visibleCountFor(page.items, activeCategory) < MIN_CATEGORY_FILL
      ) {
        scheduleCategoryFill();
      }
      const userIds = page.items.map((item) => item.userId);
      void Promise.all([fetchInCallUserIds(userIds), fetchIdentityBadges(userIds)])
        .then(([busy, badges]) => {
          if (requestRef.current !== requestId) return;
          setBusyUserIds(busy);
          setIdentityBadges(badges);
        })
        .catch(() => undefined);
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      const mapped = caught instanceof DataError ? caught : toFeedError(caught, 'feed.errors.load');
      const cause = (mapped.cause ?? caught) as { message?: string; code?: string } | undefined;
      console.warn('[feed] load failed', mode, mapped.messageKey, cause?.code ?? '', cause?.message ?? '');
      // Elde veri varken sessiz yenileme hatası ekranı boşaltmaz.
      if (mode !== 'quiet' || itemsRef.current.length === 0) {
        setError(mapped.messageKey);
      }
    } finally {
      if (requestRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [scheduleCategoryFill]);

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
    const activeCategory = categoryRef.current;
    const startCursor = cursorRef.current;
    if (!hasMoreRef.current || !startCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(null);
    const requestId = requestRef.current;
    try {
      let localCursor: FeedCursor | null = startCursor;
      let localHasMore: boolean = hasMoreRef.current;
      const appended: FeedPost[] = [];
      const seen = new Set(itemsRef.current.map((item) => item.id));
      let pagesFetched = 0;
      do {
        if (!localCursor) break;
        const page: FeedPage = await withRequestDeadline(fetchFeedPage(localCursor));
        if (requestRef.current !== requestId) return;
        pagesFetched += 1;
        for (const item of page.items) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          appended.push(item);
        }
        localCursor = page.nextCursor;
        localHasMore = Boolean(page.nextCursor);
        const combined = [...itemsRef.current, ...appended];
        const enough =
          activeCategory === 'all' ||
          activeCategory === 'popular' ||
          activeCategory === 'private' ||
          visibleCountFor(combined, activeCategory) >= MIN_CATEGORY_FILL;
        if (enough || !localHasMore) break;
      } while (pagesFetched < MAX_CATEGORY_FILL_PAGES);

      cursorRef.current = localCursor;
      hasMoreRef.current = localHasMore;
      setCursor(localCursor);
      setHasMore(localHasMore);
      if (appended.length > 0) {
        const nextItems = [...itemsRef.current, ...appended];
        itemsRef.current = nextItems;
        setItems(nextItems);
        const userIds = appended.map((item) => item.userId);
        // Yeni sayfa hemen listeye girer; çağrı/rozet zenginleştirmesi arka planda tamamlanır.
        loadingMoreRef.current = false;
        setLoadingMore(false);
        void Promise.all([fetchInCallUserIds(userIds), fetchIdentityBadges(userIds)])
          .then(([busy, badges]) => {
            if (requestRef.current !== requestId) return;
            setBusyUserIds((prev) => new Set([...prev, ...busy]));
            setIdentityBadges((prev) => new Map([...prev, ...badges]));
          })
          .catch(() => undefined);
      }
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      setMoreError(caught instanceof DataError ? caught.messageKey : 'feed.errors.load');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadingMoreHandlerRef.current = () => void loadMore();
  }, [loadMore]);

  const handleSelectCategory = useCallback(
    (next: FeedCategory) => {
      if (next === categoryRef.current) return;
      if (next === 'private' && restrictedRef.current) return;
      categoryRef.current = next;
      setCategory(next);
      if (next === 'private') {
        if (!privateLoadedRef.current) {
          void loadPrivatePhotos('initial');
        } else if (isPrivatePhotosDirty()) {
          consumePrivatePhotosDirty();
          void loadPrivatePhotos('quiet');
        }
        return;
      }
      if (next === 'all' || next === 'popular') return;
      if (
        hasMoreRef.current &&
        visibleCountFor(itemsRef.current, next) < MIN_CATEGORY_FILL
      ) {
        scheduleCategoryFill();
      }
    },
    [loadPrivatePhotos, scheduleCategoryFill]
  );

  const applyPostPatch = useCallback((postId: string, patch: Partial<FeedPost>) => {
    const next = itemsRef.current.map((item) =>
      item.id === postId ? { ...item, ...patch } : item
    );
    itemsRef.current = next;
    setItems(next);
  }, []);

  const removePostLocal = useCallback((postId: string) => {
    const next = itemsRef.current.filter((item) => item.id !== postId);
    itemsRef.current = next;
    setItems(next);
    setAdminPost((current) => (current?.id === postId ? null : current));
  }, []);

  const removeUserPostsLocal = useCallback((bannedUserId: string) => {
    const next = itemsRef.current.filter((item) => item.userId !== bannedUserId);
    itemsRef.current = next;
    setItems(next);
    setAdminPost((current) => (current?.userId === bannedUserId ? null : current));
  }, []);

  const handleAdminHideWindow = useCallback(
    (post: FeedPost) => {
      hideWindowLocal(post);
      setAdminNotice('Pencere sadece senden gizlendi.');
    },
    [hideWindowLocal]
  );

  const handleAdminHideUserWindows = useCallback(
    (post: FeedPost) => {
      hideUserWindowsLocal(itemsRef.current.filter((item) => item.userId === post.userId));
      setAdminNotice(`@${post.username} pencereleri sadece senden gizlendi.`);
    },
    [hideUserWindowsLocal]
  );

  const handleAdminBanned = useCallback(
    (bannedUserId: string) => {
      removeUserPostsLocal(bannedUserId);
      setAdminNotice('Kullanıcı askıya alındı.');
    },
    [removeUserPostsLocal]
  );

  const openAdminForPost = useCallback((post: FeedPost) => {
    setAdminPost(post);
  }, []);

  const closeAdmin = useCallback(() => {
    setAdminPost(null);
  }, []);

  const openHiddenFromAdmin = useCallback(() => {
    setAdminPost(null);
    setHiddenSheetOpen(true);
  }, []);

  const closeHiddenSheet = useCallback(() => {
    setHiddenSheetOpen(false);
  }, []);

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

  const visibleItems = useMemo(() => {
    const base =
      hiddenPostIds.size > 0 ? items.filter((item) => !hiddenPostIds.has(item.id)) : items;
    if (category === 'all') return base;
    if (category === 'popular') {
      return [...base].sort(
        (a, b) =>
          popularityScore(b) - popularityScore(a) ||
          b.createdAt.localeCompare(a.createdAt) ||
          b.id.localeCompare(a.id)
      );
    }
    return base.filter((post) => matchesCategory(post, category));
  }, [items, category, hiddenPostIds]);

  // Tam ekran izleyici ızgaradaki sırayı izler: alt sıradaki bir gönderiye
  // tıklanınca aşağı kaydırarak kalan tüm gönderiler sırayla izlenebilir.
  const viewerQueue = useMemo(() => visibleItems.map((item) => item.id), [visibleItems]);

  const pushPostViewer = useCallback(
    (post: FeedPost, gift: boolean, comments = false) => {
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

  const openPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, false),
    [pushPostViewer]
  );

  const openCommentsForPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, false, true),
    [pushPostViewer]
  );

  const openGiftForPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, true),
    [pushPostViewer]
  );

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

  const categoryBar = (
    <View
      style={[
        styles.categoryRow,
        Platform.OS === 'android' ? { paddingTop: spacing.sm, paddingBottom: spacing.sm } : null,
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={styles.categoryRail}
      >
        {categories.map((entry) => {
          const active = category === entry.key;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => handleSelectCategory(entry.key)}
              style={({ pressed }) => [
                styles.categoryChip,
                active ? styles.categoryChipActive : null,
                pressed ? { opacity: 0.85 } : null,
              ]}
            >
              <Ionicons
                name={entry.icon}
                size={15}
                color={active ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="caption"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={{ fontWeight: active ? '700' : '600', fontSize: 12.5 }}
              >
                {t(entry.label)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      {adminAccess.available && hiddenEntries.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sizden gizlenen içerikler"
          hitSlop={6}
          onPress={() => setHiddenSheetOpen(true)}
          style={({ pressed }) => [styles.hiddenChip, pressed ? { opacity: 0.8 } : null]}
        >
          <Ionicons name="eye-off-outline" size={14} color={colors.accent} />
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {`Sizden gizlenen · ${hiddenEntries.length}`}
          </AppText>
        </Pressable>
      ) : null}
      {onSearch && searchEnabled ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.search')}
          hitSlop={6}
          onPress={onSearch}
          style={({ pressed }) => [styles.searchButton, pressed ? { opacity: 0.8 } : null]}
        >
          <Ionicons name="search" size={18} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );

  // Android'de kategori/arama çubuğu ızgaranın başlığı olarak akışa katılır;
  // aşağı kaydırınca içerikle birlikte yumuşakça katlanır. iOS'ta sabit kalır.
  const collapseToolbar = Platform.OS === 'android';
  const gridHeader = collapseToolbar ? categoryBar : undefined;

  return (
    <View style={{ flex: 1 }}>
      {collapseToolbar ? null : categoryBar}
      {category === 'private' && !restrictedContent ? (
        <View style={{ flex: 1, paddingTop: collapseToolbar ? 0 : spacing.xs }}>
          <PrivatePhotoGrid
            listRef={privateGridRef}
            header={gridHeader}
            items={privateItems}
            loading={privateLoading && privateItems.length === 0}
            error={privateError}
            refreshing={privateRefreshing}
            loadingMore={privateLoadingMore}
            moreError={privateMoreError}
            onRefresh={() => void loadPrivatePhotos('refresh')}
            onRetry={() => void loadPrivatePhotos('initial')}
            onEndReached={() => void loadMorePrivatePhotos()}
            onPressPhoto={(photo) => router.push(`/private-photos/${photo.id}`)}
            emptyTitle={t('privatePhotos.empty.title')}
            emptyBody={t('privatePhotos.empty.body')}
            emptyActionLabel={t('privatePhotos.sell.cta')}
            onEmptyAction={() => router.push('/private-photos/new')}
            emptyIcon="lock-closed-outline"
          />
        </View>
      ) : loading ? (
        <>
          {collapseToolbar ? categoryBar : null}
          <View style={{ flex: 1, marginTop: spacing.xs }}>
            <FeedSkeleton />
          </View>
        </>
      ) : error ? (
        <>
          {collapseToolbar ? categoryBar : null}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl }}>
            <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t(error)}
            </AppText>
            <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
          </View>
        </>
      ) : (
        <ExploreMasonry
          listRef={masonryRef}
          header={gridHeader}
          items={visibleItems}
          onPressPost={openPost}
          onGiftPost={openGiftForPost}
          onLikePost={(post) => void handleLikePost(post)}
          onCommentPost={openCommentsForPost}
          adminEnabled={adminAccess.available}
          onAdminPress={openAdminForPost}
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
      )}
      {adminNotice ? (
        <View pointerEvents="none" style={styles.adminNoticeWrap}>
          <View style={styles.adminNotice}>
            <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} />
            <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
              {adminNotice}
            </AppText>
          </View>
        </View>
      ) : null}
      <FeedAdminSheet
        visible={Boolean(adminPost)}
        post={adminPost}
        access={adminAccess}
        currentUserId={userId}
        hiddenCount={hiddenEntries.length}
        onClose={closeAdmin}
        onPostPatched={(postId, patch) => {
          applyPostPatch(postId, patch);
          markFeedDirty();
          setAdminNotice(
            patch.status === 'visible'
              ? 'Gönderi yeniden yayına alındı.'
              : 'Gönderi incelemeye alındı.'
          );
        }}
        onPostRemoved={(postId) => {
          removePostLocal(postId);
          markFeedDirty();
          setAdminNotice('Gönderi herkesten gizlendi.');
        }}
        onUserBanned={handleAdminBanned}
        onHideWindow={handleAdminHideWindow}
        onHideUserWindows={handleAdminHideUserWindows}
        onOpenHidden={openHiddenFromAdmin}
      />
      <HiddenWindowsSheet
        visible={hiddenSheetOpen}
        entries={hiddenEntries}
        onClose={closeHiddenSheet}
        onRestore={restoreWindowLocal}
        onRestoreAll={restoreAllLocal}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  categoryRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  categoryRail: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  categoryChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  searchButton: {
    width: 36,
    height: 36,
    marginEnd: spacing.md,
    marginStart: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  hiddenChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    height: 34,
    paddingHorizontal: 10,
    marginStart: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  adminNoticeWrap: {
    position: 'absolute' as const,
    start: 0,
    end: 0,
    bottom: 84,
    alignItems: 'center' as const,
  },
  adminNotice: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
}));
