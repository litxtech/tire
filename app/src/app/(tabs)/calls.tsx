import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage, fetchCallHistory } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import type { CallHistoryEntry } from '@/features/calls/types';
import { formatCallRange, formatDuration, resolvedDuration } from '@/features/calls/utils';
import { displayName } from '@/features/profile/utils';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const PAGE_SIZE = 30;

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

function HistoryRow({
  entry,
  onOpen,
  onCall,
}: {
  entry: CallHistoryEntry;
  onOpen: () => void;
  onCall: () => void;
}) {
  const { t, locale } = useI18n();
  const { call, peer, direction } = entry;
  const duration = resolvedDuration(call);
  const ongoing = call.status === 'ringing' || call.status === 'accepted';
  const title = peer ? displayName(peer) : t('common.user');
  const details = [formatCallRange(call.createdAt, call.endedAt, locale)];
  if (duration > 0) details.push(formatDuration(duration, locale));

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        pressed ? { opacity: 0.76 } : null,
      ]}
    >
      <View style={{ width: 52, height: 52 }}>
        <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={52} />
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
            borderColor: colors.background,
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
        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
          {title}
        </AppText>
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
        {peer && !ongoing ? (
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
    </Pressable>
  );
}

export default function CallsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();

  const [entries, setEntries] = useState<CallHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);

  const entriesRef = useRef<CallHistoryEntry[]>([]);
  const requestRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingMoreRef = useRef(false);

  const applyEntries = useCallback((next: CallHistoryEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
  }, []);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'more') => {
      if (!user) return;
      if (mode === 'more' && (loadingMoreRef.current || !hasMoreRef.current)) return;

      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'more') {
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }
      setError(null);

      try {
        const offset = mode === 'more' ? entriesRef.current.length : 0;
        const page = await fetchCallHistory(PAGE_SIZE, offset);
        if (requestId !== requestRef.current) return;
        const next = mode === 'more' ? [...entriesRef.current, ...page] : page;
        applyEntries(next);
        hasMoreRef.current = page.length === PAGE_SIZE;
        setHasMore(hasMoreRef.current);
      } catch (err) {
        if (requestId === requestRef.current) setError(callErrorMessage(err));
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
        loadingMoreRef.current = false;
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
        setLoading(false);
        setRefreshing(false);
        setError(null);
        return;
      }
      void loadRef.current(entriesRef.current.length > 0 ? 'refresh' : 'initial');
    }, [applyEntries, authLoading, user])
  );

  const handleCall = useCallback(
    (entry: CallHistoryEntry) => {
      if (!entry.peer) return;
      startCall(entry.peer.id).catch((err) => {
        Alert.alert(t('calls.errorTitle'), t(callErrorMessage(err)));
      });
    },
    [startCall, t]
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
          <PageHeader title={t('calls.title')} subtitle={t('calls.subtitle')} />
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
              <Ionicons name="videocam-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('calls.signInTitle')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
              {t('calls.signInBody')}
            </AppText>
            <Button label={t('calls.signIn')} onPress={() => router.push('/login')} style={{ marginTop: spacing.sm }} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <PageHeader title={t('calls.title')} subtitle={t('calls.subtitle')} />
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
          data={entries}
          keyExtractor={(entry) => entry.call.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xxl,
            flexGrow: entries.length === 0 ? 1 : 0,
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
                  <Ionicons name="call-outline" size={30} color={colors.muted} />
                </View>
                <AppText variant="heading" style={{ textAlign: 'center' }}>
                  {t('calls.historyEmptyTitle')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
                  {t('calls.historyEmptyBody')}
                </AppText>
              </View>
            )
          }
          renderItem={({ item }) => (
            <HistoryRow
              entry={item}
              onOpen={() => {
                const ongoing = item.call.status === 'ringing' || item.call.status === 'accepted';
                if (ongoing) {
                  router.push({ pathname: '/call/[id]', params: { id: item.call.id } });
                } else if (item.peer) {
                  router.push(`/u/${item.peer.username}`);
                }
              }}
              onCall={() => handleCall(item)}
            />
          )}
          onEndReached={() => void loadRef.current('more')}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : !hasMore && entries.length > 0 ? (
              <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingVertical: spacing.lg }}>
                {t('calls.historyEnd')}
              </AppText>
            ) : undefined
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}
