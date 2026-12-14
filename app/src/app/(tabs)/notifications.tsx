import { Ionicons } from '@expo/vector-icons';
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
import { PageHeader } from '@/components/ui/PageHeader';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import {
  deleteNotifications,
  listNotifications,
} from '@/features/notifications/api';
import { NotificationRow } from '@/features/notifications/components/NotificationRow';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import type {
  NotificationEntry,
  NotificationItem,
} from '@/features/notifications/types';
import {
  dataString,
  entryIds,
  groupNotifications,
} from '@/features/notifications/utils';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { supabase } from '@/services/supabase';
import { useI18n } from '@/i18n';

const PAGE_SIZE = 40;
// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const NOTIFICATIONS_REVALIDATE_MS = 10_000;

export default function NotificationsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const { setUnread, markAllRead, refresh } = useNotifications();
  useScreenProtection('notifications:inbox', Boolean(user) && !authLoading);

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionEntry, setActionEntry] = useState<NotificationEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const itemsRef = useRef<NotificationItem[]>([]);
  const loadingMoreRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  const realtimeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userId = user?.id ?? null;

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const entries = useMemo(() => groupNotifications(items), [items]);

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
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const page = await listNotifications(null, PAGE_SIZE);
        setItems(page.items);
        setHasMore(page.items.length >= PAGE_SIZE);
        setFailed(false);
        lastLoadedAtRef.current = Date.now();
        if (mode !== 'quiet') void markVisibleRead();
      } catch {
        if (mode !== 'quiet') setFailed(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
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
      if (itemsRef.current.length === 0) {
        void load('initial');
        return;
      }
      // Bayat veri simge gösterilmeden arka planda tazelenir.
      if (Date.now() - lastLoadedAtRef.current > NOTIFICATIONS_REVALIDATE_MS) {
        void load('quiet');
      }
    }, [load, userId])
  );

  // Sayfa açıkken gelen bildirim anında listeye ve rozete yansır.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const scheduleRefresh = () => {
        if (realtimeTimer.current) clearTimeout(realtimeTimer.current);
        realtimeTimer.current = setTimeout(() => {
          void load('quiet');
          void markVisibleRead();
        }, 800);
      };
      const channel = supabase
        .channel(`notifications-page:${userId}`)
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
            const row = payload.new as { user_id?: string; read_at?: string | null } | undefined;
            if (row?.user_id !== userId || row.read_at) return;
            scheduleRefresh();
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
      switch (entry.kind) {
        case 'like':
        case 'comment':
        case 'gift': {
          const postId = dataString(entry.data, 'post_id');
          if (postId) router.push({ pathname: '/post/[id]', params: { id: postId } });
          break;
        }
        case 'friend_request':
          router.push('/friends?tab=incoming' as Href);
          break;
        case 'friend_accept':
        case 'profile_view':
          if (entry.actor) {
            router.push({
              pathname: '/u/[username]',
              params: { username: entry.actor.username, id: entry.actor.id },
            });
          }
          break;
        case 'message': {
          const conversationId = dataString(entry.data, 'conversation_id');
          if (conversationId) {
            router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
          }
          break;
        }
        case 'missed_call':
          router.push('/calls');
          break;
        case 'task': {
          const taskKind = dataString(entry.data, 'task_kind') ?? '';
          const deepLink = dataString(entry.data, 'deep_link');
          if (deepLink && deepLink.startsWith('/task/')) {
            router.push(deepLink as Href);
          } else {
            router.push(taskKind.startsWith('referral_') ? '/invite' : '/tasks');
          }
          break;
        }
        case 'finance': {
          const financeKind = dataString(entry.data, 'finance_kind') ?? '';
          if (financeKind.startsWith('withdrawal_')) router.push('/earnings/withdrawals');
          else if (financeKind.startsWith('kyc_')) router.push('/earnings/kyc');
          else router.push('/wallet');
          break;
        }
        case 'system': {
          let deepLink = dataString(entry.data, 'deep_link');
          // Destek bildirimleri tarihsel olarak /support/<id> yazıyor; ekran /help/<id>.
          if (deepLink && deepLink.startsWith('/support/')) {
            deepLink = `/help/${deepLink.slice('/support/'.length)}`;
          }
          if (deepLink && deepLink.startsWith('/') && deepLink !== '/notifications') {
            router.push(deepLink as Href);
          }
          break;
        }
      }
    },
    [router]
  );

  const onPressEntry = useCallback(
    (entry: NotificationEntry) => {
      if (selecting) {
        toggleEntry(entry.key);
        return;
      }
      openEntry(entry);
    },
    [openEntry, selecting, toggleEntry]
  );

  const onLongPressEntry = useCallback(
    (entry: NotificationEntry) => {
      if (selecting) return;
      setActionEntry(entry);
    },
    [selecting]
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
          <PageHeader title={t('notifications.title')} subtitle={t('notifications.subtitle')} />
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
        <PageHeader
          title={
            selecting
              ? t('notifications.selectedCount', { count: selected.size })
              : t('notifications.title')
          }
          subtitle={selecting ? undefined : t('notifications.subtitle')}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              {selecting ? (
                <TextButton
                  label={allSelected ? t('notifications.clearSelection') : t('notifications.selectAll')}
                  onPress={toggleSelectAll}
                />
              ) : null}
              <TextButton
                label={selecting ? t('notifications.done') : t('notifications.select')}
                disabled={!selecting && entries.length === 0}
                onPress={() => (selecting ? exitSelection() : setSelecting(true))}
              />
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
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          updateCellsBatchingPeriod={40}
          renderItem={({ item }) => (
            <NotificationRow
              entry={item}
              selecting={selecting}
              selected={selected.has(item.key)}
              onPress={() => onPressEntry(item)}
              onLongPress={() => onLongPressEntry(item)}
            />
          )}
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

      {selecting && entries.length > 0 ? (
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

      <BottomSheet
        visible={Boolean(actionEntry)}
        title={t('notifications.title')}
        onClose={() => setActionEntry(null)}
      >
        {actionEntry ? (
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
