import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { AdminLiveWatch } from '@/features/admin/AdminLiveWatch';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type CallRow, type Paged } from '@/features/admin/api';
import { fmtCoins, fmtDateTime } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';

const LIVE_LIMIT = 50;
const POLL_MS = 5000;
const MONITOR_ROLES = ['super_admin', 'admin', 'moderator'];

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export default function AdminLiveCallsScreen() {
  const { me, has } = useAdmin();
  const canMonitor =
    has('calls.view') && Boolean(me && MONITOR_ROLES.includes(me.role));
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CallRow | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const selectedRef = useRef<CallRow | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const load = useCallback(
    () =>
      adminRpc<Paged<CallRow>>('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: null,
        p_limit: LIVE_LIMIT,
        p_offset: 0,
      }),
    []
  );
  const query = useAdminQuery(load, canMonitor);
  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  }, [query.reload]);

  // Yalnızca ekran odaklıyken, uygulama ön plandayken ve izleme penceresi
  // kapalıyken 5 saniyede bir yenilenir.
  useFocusEffect(
    useCallback(() => {
      if (!canMonitor) return undefined;
      const tick = () => {
        if (AppState.currentState !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      };
      const timer = setInterval(tick, POLL_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      });
      const secondTimer = setInterval(() => {
        if (AppState.currentState === 'active') setNow(Date.now());
      }, 1000);
      return () => {
        clearInterval(timer);
        clearInterval(secondTimer);
        subscription.remove();
      };
    }, [canMonitor])
  );

  const rows = useMemo(() => {
    const list = query.data?.rows ?? [];
    const needle = search.trim().toLowerCase().replace(/^@/, '');
    if (!needle) return list;
    return list.filter((row) =>
      [row.caller_username, row.callee_username, row.room_name, row.id]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(needle))
    );
  }, [query.data, search]);

  if (!canMonitor) {
    return (
      <AdminPage>
        <AdminHeader title="Görüntülü Görüşenler" subtitle="Canlı görüşme denetimi" />
        <InfoBanner tone="danger">
          Canlı görüşme izleme yalnızca süper yönetici, yönetici ve moderatör rolleri için açıktır.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader
        title="Görüntülü Görüşenler"
        subtitle="Şu anda görüntülü görüşen kullanıcılar; seçip canlı izleyin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => query.reload()}
            disabled={query.loading}
            style={styles.refreshButton}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <View style={{ gap: spacing.sm }}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Kullanıcı adı, oda veya görüşme ID ara…"
            placeholderTextColor={colors.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.searchInput}
          />
          {search ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aramayı temizle"
              onPress={() => setSearch('')}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <InfoBanner tone="warning">
          İzlemeye başladığınızda taraflar bilgilendirilmez; ekranlarında herhangi bir uyarı veya
          rozet görünmez. İzleme başlangıcı denetim kaydına yazılır; canlı izleme sırasında görüntü
          veya ses kaydı alınmaz. Kayıtlar yalnızca “Görüşme Kayıtları” ekranında seçilen
          kullanıcılar için ayrıca alınır. Liste yalnızca bu ekran açıkken 5 saniyede bir yenilenir.
        </InfoBanner>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Aktif görüntülü görüşme yok"
            hint={
              search.trim()
                ? 'Aramayla eşleşen görüşme bulunamadı.'
                : 'Kullanıcılar görüntülü görüşmeye başladığında burada listelenir.'
            }
          />
        ) : null}
        {rows.map((row) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`@${row.caller_username} ve @${row.callee_username} görüşmesini izle`}
            onPress={() => setSelected(row)}
          >
            <SectionCard
              title={`@${row.caller_username} → @${row.callee_username}`}
              subtitle={`${fmtDateTime(row.answered_at ?? row.created_at)} · ${formatElapsed(
                row.answered_at,
                now
              )}`}
              right={<Badge label="Canlı" tone="success" />}
            >
              <View style={styles.cardFooter}>
                <AppText variant="small" color={colors.textSecondary}>
                  {fmtCoins(row.price_per_minute)} / dk
                </AppText>
                <View style={{ flex: 1 }} />
                <View style={styles.watchAction}>
                  <Ionicons name="eye-outline" size={15} color={colors.accent} />
                  <AppText variant="caption" color={colors.accent}>
                    İzle
                  </AppText>
                </View>
              </View>
            </SectionCard>
          </Pressable>
        ))}
      </ScrollView>

      {selected ? (
        <AdminLiveWatch
          key={selected.id}
          call={selected}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 0,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  watchAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
