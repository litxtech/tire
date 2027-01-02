import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { VipBadge } from '@/components/ui/VipBadge';
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage, fetchCallHistory, hideCallsFromHistory } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import type { CallHistoryEntry } from '@/features/calls/types';
import { formatCallRange, formatDuration, resolvedDuration } from '@/features/calls/utils';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import { displayName } from '@/features/profile/utils';
import { subscribeTabReset } from '@/features/tabs/tabReset';
import { useVipFlags } from '@/features/vip/flagsCache';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { getDateFormatter } from '@/i18n/formatting';

const PAGE_SIZE = 30;
// Çağrı geçmişi paneli tekrar açıldığında liste anında görünsün.
const CALL_HISTORY_REVALIDATE_MS = 15_000;

interface CallHistorySnapshot {
  entries: CallHistoryEntry[];
  hasMore: boolean;
  loadedAt: number;
}

const callHistoryCache = new Map<string, CallHistorySnapshot>();

function writeCallHistoryCache(userId: string, snapshot: CallHistorySnapshot): void {
  callHistoryCache.delete(userId);
  callHistoryCache.set(userId, snapshot);
  while (callHistoryCache.size > 4) {
    const oldest = callHistoryCache.keys().next().value;
    if (!oldest) break;
    callHistoryCache.delete(oldest);
  }
}

type CallFilter = 'all' | 'incoming' | 'outgoing' | 'missed';

const FILTERS: { key: CallFilter; label: TranslationKey; icon: 'call-outline' | 'arrow-down' | 'arrow-up' | 'close-circle-outline' }[] = [
  { key: 'all', label: 'calls.filterAll', icon: 'call-outline' },
  { key: 'incoming', label: 'calls.filterIncoming', icon: 'arrow-down' },
  { key: 'outgoing', label: 'calls.filterOutgoing', icon: 'arrow-up' },
  { key: 'missed', label: 'calls.filterMissed', icon: 'close-circle-outline' },
];

function historyStatusKey(entry: CallHistoryEntry): TranslationKey {
  const { call, direction } = entry;
  switch (call.status) {
    case 'ringing':
      return direction === 'incoming' ? 'calls.history.ringingIncoming' : 'calls.history.ringingOutgoing';
    case 'accepted':
      return 'calls.history.ongoing';
    case 'timeout':
      return direction === 'incoming' ? 'calls.history.missed' : 'calls.history.noAnswer';
    case 'rejected':
      return call.endReason === 'insufficient_balance'
        ? 'calls.history.insufficientBalance'
        : 'calls.history.declined';
    case 'cancelled':
      return direction === 'incoming' ? 'calls.history.missed' : 'calls.history.cancelled';
    case 'failed':
      return 'calls.history.failed';
    case 'ended':
      if (call.endReason === 'connection_lost') return 'calls.history.connectionLost';
      if (call.endReason === 'failed') return 'calls.history.failed';
      if (call.endReason === 'blocked') return 'calls.history.blocked';
      if (call.endReason === 'unavailable') return 'calls.history.unavailable';
      return 'calls.history.completed';
    default:
      return 'calls.result.completed';
  }
}

function statusTone(entry: CallHistoryEntry): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' {
  const { call } = entry;
  if (call.status === 'accepted' || call.status === 'ringing') return 'accent';
  if (call.status === 'ended' && call.endReason === 'completed') return 'success';
  if (call.status === 'timeout' || call.status === 'cancelled') return 'warning';
  if (call.status === 'failed' || call.status === 'rejected') return 'danger';
  return 'neutral';
}

function isMissed(entry: CallHistoryEntry): boolean {
  return (
    entry.direction === 'incoming' &&
    (entry.call.status === 'timeout' ||
      entry.call.status === 'cancelled' ||
      entry.call.status === 'rejected')
  );
}

function matchesFilter(entry: CallHistoryEntry, filter: CallFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'missed') return isMissed(entry);
  return entry.direction === filter;
}

function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDayLabel(iso: string, locale: string, t: (key: TranslationKey) => string): string {
  const date = new Date(iso);
  const now = new Date();
  if (dayKey(iso) === dayKey(now.toISOString())) return t('calls.today');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(yesterday.toISOString())) return t('calls.yesterday');
  try {
    return getDateFormatter(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

function HistoryRow({
  entry,
  selecting,
  selected,
  onOpen,
  onCall,
  onReport,
  onLongPress,
}: {
  entry: CallHistoryEntry;
  selecting: boolean;
  selected: boolean;
  onOpen: () => void;
  onCall: () => void;
  onReport: () => void;
  onLongPress: () => void;
}) {
  const { t, locale } = useI18n();
  const { call, peer, direction } = entry;
  // Yalnızca kadınlar aranabilir (calls.women_only_callees): kadın olmayan
  // geçmiş satırlarında "tekrar ara" düğmesi çizilmez.
  const canCallCallee = useCallableCallee();
  const vip = useVipFlags(peer?.id);
  const duration = resolvedDuration(call);
  const ongoing = call.status === 'ringing' || call.status === 'accepted';
  const title = peer ? displayName(peer) : t('common.user');
  const details = [formatCallRange(call.createdAt, call.endedAt, locale)];
  if (duration > 0) details.push(formatDuration(duration, locale));
  // Görüşmede hoş geldin dakikası kullanıldıysa satırda kısa not: kullanıcı
  // "bu arama bana bir şey düşmedi" gerçeğini geçmişte de görür.
  if (call.welcomeMinutes > 0) {
    details.push(t('calls.welcomeHistoryTag', { minutes: call.welcomeMinutes }));
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: selecting ? selected : undefined }}
      onPress={onOpen}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: selected ? colors.accent : colors.border,
          backgroundColor: selected ? colors.accentSoft : colors.surface,
        },
        pressed ? { opacity: 0.78 } : null,
      ]}
    >
      {selecting ? (
        <Ionicons
          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={selected ? colors.accent : colors.borderStrong}
        />
      ) : null}

      <View style={{ width: 52, height: 52 }}>
        <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={52} userId={peer?.id} />
        <View
          style={{
            position: 'absolute',
            end: -2,
            bottom: -2,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: direction === 'incoming' ? colors.accentSoft : colors.surfaceStrong,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        >
          <Ionicons
            name={direction === 'incoming' ? 'arrow-down' : 'arrow-up'}
            size={11}
            color={direction === 'incoming' ? colors.accent : colors.textSecondary}
          />
        </View>
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>
            {title}
          </AppText>
          {vip.showBadge ? <VipBadge size="xs" /> : null}
        </View>
        {peer ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            @{peer.username}
          </AppText>
        ) : null}
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {details.join(' · ')}
        </AppText>
      </View>

      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Badge label={t(historyStatusKey(entry))} tone={statusTone(entry)} />
        {!selecting && peer && !ongoing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('safety.reportAction')}
              hitSlop={6}
              onPress={(event) => {
                event.stopPropagation();
                onReport();
              }}
              style={({ pressed }) => [
                {
                  width: 30,
                  height: 30,
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <Ionicons name="ellipsis-horizontal" size={15} color={colors.textSecondary} />
            </Pressable>
            {canCallCallee(peer.gender) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('calls.callAgain')}
              hitSlop={6}
              onPress={(event) => {
                event.stopPropagation();
                onCall();
              }}
              style={({ pressed }) => [
                {
                  width: 30,
                  height: 30,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <Ionicons name="videocam" size={15} color={colors.accent} />
            </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export function CallHistoryPanel() {
  const { t, locale } = useI18n();
  const tabBarBottom = useTabBarBottomInset(spacing.lg);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();
  const canCallCallee = useCallableCallee();

  const userId = user?.id ?? null;
  const initialCache = userId ? callHistoryCache.get(userId) ?? null : null;
  const [entries, setEntries] = useState<CallHistoryEntry[]>(initialCache?.entries ?? []);
  const [loading, setLoading] = useState(Boolean(userId) && !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialCache?.hasMore ?? true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [filter, setFilter] = useState<CallFilter>('all');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionEntry, setActionEntry] = useState<CallHistoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState(initialCache?.loadedAt ?? 0);

  // Mesajlar sekmesinden başka sekmeye geçilince çağrı filtresi varsayılana döner.
  useEffect(
    () => subscribeTabReset('messages', () => setFilter('all')),
    []
  );

  const entriesRef = useRef<CallHistoryEntry[]>(initialCache?.entries ?? []);
  const requestRef = useRef(0);
  const hasMoreRef = useRef(initialCache?.hasMore ?? true);
  const loadingMoreRef = useRef(false);
  const hiddenCountRef = useRef(0);
  const lastLoadedAtRef = useRef(initialCache?.loadedAt ?? 0);

  // Hesap değişince önceki hesabın çağrıları gösterilmez; önbellek varsa anında çizilir.
  const [cacheUserId, setCacheUserId] = useState<string | null>(userId);
  if (cacheUserId !== userId) {
    const next = userId ? callHistoryCache.get(userId) ?? null : null;
    setCacheUserId(userId);
    setEntries(next?.entries ?? []);
    setHasMore(next?.hasMore ?? true);
    setLoadedAt(next?.loadedAt ?? 0);
    setLoading(Boolean(userId) && !next);
    setRefreshing(false);
    setLoadingMore(false);
    setError(null);
    setSelecting(false);
    setSelected(new Set());
    setActionEntry(null);
  }

  const applyEntries = useCallback((next: CallHistoryEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
  }, []);

  useEffect(() => {
    entriesRef.current = entries;
    hasMoreRef.current = hasMore;
    lastLoadedAtRef.current = loadedAt;
    if (userId && loadedAt > 0) {
      writeCallHistoryCache(userId, { entries, hasMore, loadedAt });
    }
  }, [entries, hasMore, loadedAt, userId]);

  useEffect(() => {
    // Hesap değişiminde uçuştaki geçmiş yanıtı yeni hesaba yazılmasın.
    requestRef.current += 1;
  }, [userId]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet' | 'more') => {
      if (!user) return;
      if (mode === 'more' && (loadingMoreRef.current || !hasMoreRef.current)) return;

      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'more') {
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }
      if (mode !== 'quiet') setError(null);

      try {
        const offset = mode === 'more' ? entriesRef.current.length + hiddenCountRef.current : 0;
        const page = await fetchCallHistory(PAGE_SIZE, offset);
        if (requestId !== requestRef.current) return;
        let next: CallHistoryEntry[];
        if (mode === 'more') {
          const seen = new Set(entriesRef.current.map((entry) => entry.call.id));
          next = [...entriesRef.current, ...page.filter((entry) => !seen.has(entry.call.id))];
        } else {
          hiddenCountRef.current = 0;
          next = page;
        }
        if (mode !== 'more') {
          const now = Date.now();
          lastLoadedAtRef.current = now;
          setLoadedAt(now);
        }
        applyEntries(next);
        hasMoreRef.current = page.length === PAGE_SIZE;
        setHasMore(hasMoreRef.current);
        if (mode !== 'quiet') setError(null);
      } catch (err) {
        if (
          requestId === requestRef.current &&
          (mode !== 'quiet' || entriesRef.current.length === 0)
        ) {
          setError(callErrorMessage(err));
        }
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
        if (mode === 'more') loadingMoreRef.current = false;
      }
    },
    [applyEntries, user]
  );

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        requestRef.current += 1;
        applyEntries([]);
        setHasMore(true);
        setLoading(false);
        setRefreshing(false);
        setError(null);
        return;
      }
      const cachedNow = callHistoryCache.get(user.id) ?? null;
      if (!cachedNow) {
        void loadRef.current('initial');
        return;
      }
      // Önbellekteki geçmiş anında görünür; bayatsa simge göstermeden tazelenir.
      if (Date.now() - cachedNow.loadedAt > CALL_HISTORY_REVALIDATE_MS) {
        void loadRef.current('quiet');
      }
    }, [applyEntries, authLoading, user])
  );

  const filteredEntries = useMemo(
    () => entries.filter((entry) => matchesFilter(entry, filter)),
    [entries, filter]
  );

  const exitSelection = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);

  const toggleEntry = useCallback((callId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(callId)) next.delete(callId);
      else next.add(callId);
      return next;
    });
  }, []);

  const allSelected = filteredEntries.length > 0 && selected.size === filteredEntries.length;

  const toggleSelectAll = useCallback(() => {
    setSelected(allSelected ? new Set() : new Set(filteredEntries.map((entry) => entry.call.id)));
  }, [allSelected, filteredEntries]);

  const removeCalls = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setBusy(true);
      try {
        await hideCallsFromHistory(ids);
        const removed = new Set(ids);
        applyEntries(entriesRef.current.filter((entry) => !removed.has(entry.call.id)));
        hiddenCountRef.current += ids.length;
        exitSelection();
      } catch (err) {
        Alert.alert(t('common.error'), t(callErrorMessage(err)));
      } finally {
        setBusy(false);
      }
    },
    [applyEntries, exitSelection, t]
  );

  const confirmBulkDelete = useCallback(() => {
    const ids = filteredEntries
      .filter((entry) => selected.has(entry.call.id))
      .map((entry) => entry.call.id);
    if (ids.length === 0) return;
    Alert.alert(t('calls.deleteTitle'), t('calls.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => void removeCalls(ids),
      },
    ]);
  }, [filteredEntries, removeCalls, selected, t]);

  const handleCall = useCallback(
    (entry: CallHistoryEntry) => {
      if (!entry.peer || !canCallCallee(entry.peer.gender)) return;
      startCall(entry.peer.id).catch((err) => {
        Alert.alert(t('calls.errorTitle'), t(callErrorMessage(err)));
      });
    },
    [canCallCallee, startCall, t]
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: spacing.xl, marginTop: spacing.xs }}>
        {selecting ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('calls.selectedCount', { count: selected.size })}
            </AppText>
            <TextButton
              label={allSelected ? t('calls.clearSelection') : t('calls.selectAll')}
              onPress={toggleSelectAll}
            />
            <TextButton label={t('calls.done')} onPress={exitSelection} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
            >
              {FILTERS.map((item) => {
                const selectedFilter = filter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedFilter }}
                    onPress={() => setFilter(item.key)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 8,
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: selectedFilter ? colors.accent : colors.border,
                      backgroundColor: selectedFilter ? colors.accent : colors.background,
                    }}
                  >
                    <Ionicons
                      name={item.icon}
                      size={13}
                      color={selectedFilter ? colors.onPrimary : colors.muted}
                    />
                    <AppText
                      variant="small"
                      color={selectedFilter ? colors.onPrimary : colors.text}
                      style={{ fontWeight: selectedFilter ? '600' : '400' }}
                    >
                      {t(item.label)}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextButton
              label={t('calls.select')}
              disabled={loading || filteredEntries.length === 0}
              onPress={() => setSelecting(true)}
            />
          </View>
        )}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="caption" color={colors.muted}>
            {t('common.loading')}
          </AppText>
        </View>
      ) : (
        <FlatList
          data={filteredEntries}
          keyExtractor={(entry) => entry.call.id}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: tabBarBottom,
            gap: spacing.sm,
            flexGrow: filteredEntries.length === 0 ? 1 : 0,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadRef.current('refresh')}
              tintColor={colors.accent}
            />
          }
          ListHeaderComponent={
            error ? (
              <View style={{ paddingBottom: spacing.md, gap: spacing.sm }}>
                <Notice tone="error" message={t(error)} />
                <Button label={t('common.retry')} variant="secondary" onPress={() => void loadRef.current('refresh')} />
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => {
            const previous = index > 0 ? filteredEntries[index - 1] : null;
            const showDay = !previous || dayKey(previous.call.createdAt) !== dayKey(item.call.createdAt);
            return (
              <View>
                {showDay ? (
                  <AppText
                    variant="small"
                    color={colors.muted}
                    style={{
                      fontWeight: '600',
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                      marginTop: index === 0 ? 0 : spacing.md,
                      marginBottom: spacing.xs,
                    }}
                  >
                    {formatDayLabel(item.call.createdAt, locale, t)}
                  </AppText>
                ) : null}
                <HistoryRow
                  entry={item}
                  selecting={selecting}
                  selected={selected.has(item.call.id)}
                  onOpen={() => {
                    if (selecting) {
                      toggleEntry(item.call.id);
                      return;
                    }
                    const ongoing = item.call.status === 'ringing' || item.call.status === 'accepted';
                    if (ongoing) {
                      router.push({ pathname: '/call/[id]', params: { id: item.call.id } });
                    } else if (item.peer) {
                      prefetchPublicProfile({ id: item.peer.id, username: item.peer.username });
                      router.push({
                        pathname: '/u/[username]',
                        params: { username: item.peer.username, id: item.peer.id },
                      });
                    }
                  }}
                  onLongPress={() => {
                    if (!selecting) setActionEntry(item);
                  }}
                  onCall={() => handleCall(item)}
                  onReport={() => {
                    if (item.peer) {
                      router.push({ pathname: '/report/[userId]', params: { userId: item.peer.id } });
                    }
                  }}
                />
              </View>
            );
          }}
          ListEmptyComponent={
            error ? undefined : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: spacing.sm,
                  }}
                >
                  <Ionicons name={filter === 'all' ? 'call-outline' : 'funnel-outline'} size={30} color={colors.muted} />
                </View>
                <AppText variant="heading" style={{ textAlign: 'center' }}>
                  {filter === 'all' ? t('calls.historyEmptyTitle') : t('calls.filterEmptyTitle')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
                  {filter === 'all' ? t('calls.historyEmptyBody') : t('calls.filterEmptyBody')}
                </AppText>
                {filter !== 'all' ? (
                  <Button
                    label={t('calls.filterAll')}
                    variant="secondary"
                    onPress={() => setFilter('all')}
                    style={{ marginTop: spacing.sm }}
                  />
                ) : null}
              </View>
            )
          }
          onEndReached={() => void loadRef.current('more')}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : !hasMore && filteredEntries.length > 0 ? (
              <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingVertical: spacing.lg }}>
                {t('calls.historyEnd')}
              </AppText>
            ) : undefined
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {selecting ? (
        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <Button
            label={t('calls.deleteSelected', { count: selected.size })}
            variant="danger"
            disabled={selected.size === 0 || busy}
            loading={busy}
            onPress={confirmBulkDelete}
          />
        </View>
      ) : null}

      <BottomSheet
        visible={Boolean(actionEntry)}
        title={t('calls.title')}
        onClose={() => setActionEntry(null)}
      >
        {actionEntry ? (
          <SheetAction
            icon="trash-outline"
            label={t('calls.deleteFromHistory')}
            tone="danger"
            onPress={() => {
              const entry = actionEntry;
              setActionEntry(null);
              if (entry) void removeCalls([entry.call.id]);
            }}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}
