import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { BackHeader } from '@/components/ui/BackHeader';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { gateLink } from '@/features/appUpdate/config';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import {
  deleteNotifications,
  listNotifications,
  markNotificationsRead,
} from '@/features/notifications/api';
import { ImageLightbox } from '@/features/notifications/components/ImageLightbox';
import { NotificationRow } from '@/features/notifications/components/NotificationRow';
import { rememberNotificationEntry } from '@/features/notifications/detailCache';
import { adminAlertLink, notificationTarget } from '@/features/notifications/describe';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import type {
  NotificationEntry,
  NotificationItem,
} from '@/features/notifications/types';
import {
  dataString,
  entryIds,
  groupNotifications,
} from '@/features/notifications/utils';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { useI18n } from '@/i18n';

const PAGE_SIZE = 40;
// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const NOTIFICATIONS_REVALIDATE_MS = 10_000;

interface NotificationsSnapshot {
  items: NotificationItem[];
  hasMore: boolean;
  loadedAt: number;
}

// Bildirim listesi oturum içinde kullanıcıya göre saklanır; sekmeye dönüş anında çizilir.
const notificationsCache = new Map<string, NotificationsSnapshot>();

function writeNotificationsCache(userId: string, snapshot: NotificationsSnapshot): void {
  notificationsCache.delete(userId);
  notificationsCache.set(userId, snapshot);
  while (notificationsCache.size > 4) {
    const oldest = notificationsCache.keys().next().value;
    if (!oldest) break;
    notificationsCache.delete(oldest);
  }
}

export default function NotificationsScreen() {
  return (
    <FeatureGuard feature="tab.notifications">
      <NotificationsScreenInner />
    </FeatureGuard>
  );
}

function NotificationsScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const { setUnread, markAllRead, refresh } = useNotifications();
  // Yönetici hesaplar bildirim kanıtı alabilsin diye bu ekranda kilit yok.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  useScreenProtection(
    'notifications:inbox',
    Boolean(user) && !authLoading && !isAdminAccount,
    {
      surface: 'notifications',
    }
  );

  const userId = user?.id ?? null;
  const initialCache = userId ? notificationsCache.get(userId) ?? null : null;
  const [items, setItems] = useState<NotificationItem[]>(initialCache?.items ?? []);
  const [loading, setLoading] = useState(Boolean(userId) && !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialCache?.hasMore ?? true);
  const [failed, setFailed] = useState(false);
  const selectOn = useFeature('notifications.select_mode');
  const bulkDeleteOn = useFeature('notifications.bulk_delete');
  const settingsButtonOn = useFeature('notifications.settings_button');
  const settingsScreenOn = useFeature('notifications.settings_screen');
  const profileViewsOn = useFeature('notifications.profile_views');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionEntry, setActionEntry] = useState<NotificationEntry | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState(initialCache?.loadedAt ?? 0);

  const itemsRef = useRef<NotificationItem[]>(initialCache?.items ?? []);
  const loadingMoreRef = useRef(false);
  const lastLoadedAtRef = useRef(initialCache?.loadedAt ?? 0);
  const requestRef = useRef(0);
  const realtimeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hesap değişince önceki hesabın bildirimleri gösterilmez; önbellek varsa anında çizilir.
  const [cacheUserId, setCacheUserId] = useState<string | null>(userId);
  if (cacheUserId !== userId) {
    const next = userId ? notificationsCache.get(userId) ?? null : null;
    setCacheUserId(userId);
    setItems(next?.items ?? []);
    setHasMore(next?.hasMore ?? true);
    setLoadedAt(next?.loadedAt ?? 0);
    setLoading(Boolean(userId) && !next);
    setRefreshing(false);
    setLoadingMore(false);
    setFailed(false);
    setSelecting(false);
    setSelected(new Set());
    setActionEntry(null);
    setLightboxUrl(null);
  }

  useEffect(() => {
    itemsRef.current = items;
    lastLoadedAtRef.current = loadedAt;
    if (userId && loadedAt > 0) {
      writeNotificationsCache(userId, { items, hasMore, loadedAt });
    }
  }, [hasMore, items, loadedAt, userId]);

  useEffect(() => {
    // Hesap değişiminde önceki kullanıcının uçuştaki yanıtı yeni listeye yazılmasın.
    requestRef.current += 1;
  }, [userId]);

  const entries = useMemo(
    () =>
      groupNotifications(
        profileViewsOn ? items : items.filter((item) => item.kind !== 'profile_view')
      ),
    [items, profileViewsOn]
  );

  /** Okundu işaretlemesi başarılıysa listedeki satırlar da okundu görünmeli. */
  const markVisibleRead = useCallback(async () => {
    await markAllRead();
    setItems((prev) =>
      prev.map((item) =>
        item.readAt ? item : { ...item, readAt: new Date().toISOString() }
      )
    );
  }, [markAllRead]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      if (!userId) return;
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const page = await listNotifications(null, PAGE_SIZE);
        if (requestRef.current !== requestId) return;
        setItems(page.items);
        setHasMore(page.items.length >= PAGE_SIZE);
        setFailed(false);
        const now = Date.now();
        lastLoadedAtRef.current = now;
        setLoadedAt(now);
        if (mode !== 'quiet') void markVisibleRead();
      } catch {
        if (requestRef.current !== requestId) return;
        if (mode !== 'quiet') setFailed(true);
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        } else {
          // Daha yeni bir istek (ör. realtime tetikli sessiz tazeleme) bu
          // isteği geçersiz kıldıysa yükleme göstergesi sonsuza dek açık
          // kalmasın; sessiz tazeleme yükleme bayraklarını yönetmez.
          if (mode === 'initial') setLoading(false);
          if (mode === 'refresh') setRefreshing(false);
        }
      }
    },
    [markVisibleRead, userId]
  );

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || !hasMore || !userId) return;
    loadingMoreRef.current = true;
    const oldest = itemsRef.current[itemsRef.current.length - 1];
    if (!oldest) {
      loadingMoreRef.current = false;
      return;
    }
    setLoadingMore(true);
    try {
      const page = await listNotifications(oldest.createdAt, PAGE_SIZE);
      setHasMore(page.items.length >= PAGE_SIZE);
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
    } catch {
      setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, loading, userId]);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const cachedNow = notificationsCache.get(userId) ?? null;
      if (!cachedNow) {
        void load('initial');
        return;
      }
      // Önbellekteki liste anında görünür; yalnızca bayat veri arkada tazelenir.
      if (Date.now() - cachedNow.loadedAt > NOTIFICATIONS_REVALIDATE_MS) {
        void load('quiet').then(() => void markVisibleRead());
      } else if (cachedNow.items.some((item) => !item.readAt)) {
        // Önbellekten açılan listede okunmamış satır varsa da okundu işaretlenir.
        void markVisibleRead();
      }
    }, [load, markVisibleRead, userId])
  );

  // Sayfa açıkken gelen bildirim anında listeye ve rozete yansır.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const scheduleRefresh = (markRead = true) => {
        if (realtimeTimer.current) clearTimeout(realtimeTimer.current);
        realtimeTimer.current = setTimeout(() => {
          void load('quiet');
          if (markRead) void markVisibleRead();
        }, 800);
      };
      const channel = supabase
        .channel(realtimeTopic(`notifications-page:${userId}`))
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications' },
          (payload) => {
            const row = payload.new as { user_id?: string } | undefined;
            if (row?.user_id !== userId) return;
            scheduleRefresh();
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'notifications' },
          (payload) => {
            const row = payload.new as {
              user_id?: string;
              read_at?: string | null;
              data?: Record<string, unknown> | null;
            } | undefined;
            if (row?.user_id !== userId) return;
            // Okundu işaretlemesi zaten iyimser olarak uygulanır; okunmuş bir
            // yönetici kayıt bildiriminin verisi (cihaz/sürüm/güncelleme
            // durumu) sonradan zenginleştiğinde de satır yeşile dönebilsin.
            if (row.read_at && row.data?.source !== 'admin_alert') return;
            scheduleRefresh(!row.read_at);
          }
        )
        .subscribe();
      return () => {
        if (realtimeTimer.current) clearTimeout(realtimeTimer.current);
        void supabase.removeChannel(channel);
      };
    }, [load, markVisibleRead, userId])
  );

  const exitSelection = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);

  const toggleEntry = useCallback((key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const allSelected = entries.length > 0 && selected.size === entries.length;

  const toggleSelectAll = useCallback(() => {
    setSelected(allSelected ? new Set() : new Set(entries.map((entry) => entry.key)));
  }, [allSelected, entries]);

  const removeIds = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setBusy(true);
      try {
        const result = await deleteNotifications(ids);
        const removed = new Set(ids);
        setItems((prev) => prev.filter((item) => !removed.has(item.id)));
        setUnread(result.unread);
        // İkon rozeti ve mesaj sayacı silinen okunmamış satırlardan arınsın.
        void refresh();
        exitSelection();
      } catch {
        Alert.alert(t('errors.saveFailed'));
      } finally {
        setBusy(false);
      }
    },
    [exitSelection, refresh, setUnread, t]
  );

  const confirmBulkDelete = useCallback(() => {
    const ids = entries
      .filter((entry) => selected.has(entry.key))
      .flatMap(entryIds);
    if (ids.length === 0) return;
    Alert.alert(t('notifications.deleteTitle'), t('notifications.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => void removeIds(ids),
      },
    ]);
  }, [entries, removeIds, selected, t]);

  const openEntry = useCallback(
    (entry: NotificationEntry) => {
      const detailHref = {
        pathname: '/notification/[id]',
        params: { id: entry.items[0]?.id ?? entry.key },
      } as const;
      if (entry.kind === 'system') {
        // Yönetici olay bildirimleri (ör. "kullanıcı kayıt oldu") doğrudan
        // hedef ekranını açar; detay kartında ekstra "Aç" adımı yok.
        const adminLink = adminAlertLink(entry);
        if (adminLink) {
          router.push(gateLink(adminLink as Href, entry.data) as Href);
          return;
        }
        rememberNotificationEntry(entry);
        router.push(detailHref);
        return;
      }
      if (
        (entry.kind === 'friend_accept' ||
          entry.kind === 'profile_view' ||
          (entry.kind === 'friend_request' && dataString(entry.data, 'mode') === 'kind') ||
          (entry.kind === 'gift' && !dataString(entry.data, 'post_id'))) &&
        entry.actor
      ) {
        prefetchPublicProfile({ id: entry.actor.id, username: entry.actor.username });
      }
      const target = notificationTarget(entry);
      if (target) {
        // Bildirim yeni bir yapıma işaret ediyorsa hedef yerine güncelleme
        // karşılama ekranı açılır (features/appUpdate).
        router.push(gateLink(target, entry.data) as Href);
        return;
      }
      // Hedefi olmayan bildirim (ör. uzun metinli duyuru) detay sayfasında açılır.
      rememberNotificationEntry(entry);
      router.push(detailHref);
    },
    [router]
  );

  /** Tıklanan bildirim anında okundu görünür; sayaç sunucu yanıtıyla eşitlenir. */
  const markEntryRead = useCallback(
    (entry: NotificationEntry) => {
      const unreadIds = entry.items
        .filter((item) => !item.readAt)
        .map((item) => item.id);
      if (unreadIds.length === 0) return;
      const stamp = new Date().toISOString();
      const idSet = new Set(unreadIds);
      setItems((prev) =>
        prev.map((item) =>
          idSet.has(item.id) && !item.readAt ? { ...item, readAt: stamp } : item
        )
      );
      void markNotificationsRead(unreadIds)
        .then((remaining) => setUnread(remaining))
        .catch(() => undefined);
    },
    [setUnread]
  );

  const onPressEntry = useCallback(
    (entry: NotificationEntry) => {
      if (selecting) {
        toggleEntry(entry.key);
        return;
      }
      markEntryRead(entry);
      openEntry(entry);
    },
    [markEntryRead, openEntry, selecting, toggleEntry]
  );

  const onLongPressEntry = useCallback(
    (entry: NotificationEntry) => {
      if (selecting) return;
      setActionEntry(entry);
    },
    [selecting]
  );

  // Küçük görsele dokununca tam ekran görüntüleyici açılır; satır tıklamasıyla
  // aynı işleyici kullanıldığı için kimlik sabit kalır.
  const onImagePress = useCallback((_entry: NotificationEntry, url: string) => {
    setLightboxUrl(url);
  }, []);

  // Satır çizici referansı sabit: seçim durumu gibi değişimler tüm görünür
  // satırları yeniden çizmez; yalnızca ilgili satır güncellenir.
  const renderEntry = useCallback(
    ({ item }: { item: NotificationEntry }) => (
      <NotificationRow
        entry={item}
        selecting={selecting}
        selected={selected.has(item.key)}
        onPress={onPressEntry}
        onLongPress={onLongPressEntry}
        onImagePress={onImagePress}
      />
    ),
    [selecting, selected, onPressEntry, onLongPressEntry, onImagePress]
  );

  if (authLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, paddingHorizontal: spacing.xl }}>
          <BackHeader title={t('notifications.title')} subtitle={t('notifications.subtitle')} fallbackHref="/" />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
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
              <Ionicons name="notifications-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('messages.signInTitle')}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center', maxWidth: 280 }}
            >
              {t('messages.signInBody')}
            </AppText>
            <Button
              label={t('calls.signIn')}
              onPress={() => router.push('/login')}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={
            selecting
              ? t('notifications.selectedCount', { count: selected.size })
              : t('notifications.title')
          }
          subtitle={selecting ? undefined : t('notifications.subtitle')}
          fallbackHref="/"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              {selecting ? (
                <TextButton
                  label={allSelected ? t('notifications.clearSelection') : t('notifications.selectAll')}
                  onPress={toggleSelectAll}
                />
              ) : null}
              {selectOn ? (
                <TextButton
                  label={selecting ? t('notifications.done') : t('notifications.select')}
                  disabled={!selecting && entries.length === 0}
                  onPress={() => (selecting ? exitSelection() : setSelecting(true))}
                />
              ) : null}
              {settingsButtonOn && settingsScreenOn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('notifications.settings')}
                hitSlop={8}
                onPress={() => router.push('/notification-settings')}
                style={({ pressed }) => ({
                  width: 40,
                  height: 40,
                  borderRadius: radius.full,
                  backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                })}
              >
                <Ionicons name="settings-outline" size={20} color={colors.text} />
              </Pressable>
              ) : null}
            </View>
          }
        />
      </View>

      {failed ? (
        <View style={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}>
          <Notice tone="error" message={t('errors.loadFailed')} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => void load('initial')}
          />
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.lg }}>
          {[0, 1, 2, 3, 4, 5, 6].map((slot) => (
            <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface }} />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ width: '55%', height: 13, borderRadius: 7, backgroundColor: colors.surface }} />
                <View style={{ width: '35%', height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
              </View>
              <View style={{ width: 44, height: 56, borderRadius: radius.sm, backgroundColor: colors.surface }} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={entries}
          extraData={selecting ? selected : false}
          keyExtractor={(entry) => entry.key}
          contentContainerStyle={{
            paddingHorizontal: spacing.md,
            paddingBottom: selecting ? 110 : spacing.xl,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load('refresh')}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          updateCellsBatchingPeriod={40}
          renderItem={renderEntry}
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            failed ? undefined : (
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: spacing.sm,
                  paddingVertical: spacing.xxl,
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
                  <Ionicons name="notifications-outline" size={30} color={colors.muted} />
                </View>
                <AppText variant="heading" style={{ textAlign: 'center' }}>
                  {t('notifications.emptyTitle')}
                </AppText>
                <AppText
                  variant="caption"
                  color={colors.textSecondary}
                  style={{ textAlign: 'center', maxWidth: 280 }}
                >
                  {t('notifications.emptyBody')}
                </AppText>
              </View>
            )
          }
        />
      )}

      {selecting && selectOn && bulkDeleteOn && entries.length > 0 ? (
        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <Button
            label={t('notifications.deleteSelected', { count: selected.size })}
            variant="danger"
            disabled={selected.size === 0 || busy}
            loading={busy}
            onPress={confirmBulkDelete}
          />
        </View>
      ) : null}

      <ImageLightbox uri={lightboxUrl} onClose={() => setLightboxUrl(null)} />

      <BottomSheet
        visible={Boolean(actionEntry)}
        title={t('notifications.title')}
        onClose={() => setActionEntry(null)}
      >
        {actionEntry && bulkDeleteOn ? (
          <SheetAction
            icon="trash-outline"
            label={t('notifications.deleteOne')}
            tone="danger"
            onPress={() => {
              const ids = entryIds(actionEntry);
              setActionEntry(null);
              void removeIds(ids);
            }}
          />
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}
