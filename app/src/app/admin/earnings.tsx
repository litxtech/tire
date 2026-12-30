import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime, fmtMoney, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import type { Tone } from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';
import { supabase } from '@/services/supabase';

/** Haftalık ödeme günü: ISO 1=Pazartesi ... 7=Pazar. */
const PAYOUT_WEEKDAY_NAMES: Record<number, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
};

interface CreatorOpenWithdrawal {
  id: string;
  amount_minor: number;
  status: string;
  requested_at: string;
}

interface CreatorEarningRow {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  updated_at: string;
  kyc_status: string;
  lifetime_net_minor: number;
  lifetime_entries: number;
  last_earning_at: string | null;
  open_withdrawal: CreatorOpenWithdrawal | null;
}

interface CreatorEarningsSummary {
  threshold_minor: number;
  min_withdrawal_minor: number;
  payout_cadence: 'weekly' | 'monthly';
  payout_weekday: number;
  payout_batch_day: number;
  next_payout_date: string;
  creators: number;
  available_minor: number;
  pending_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  ready_count: number;
  near_count: number;
  pending_count: number;
  open_requests: number;
  open_request_minor: number;
}

interface CreatorEarningsPage {
  summary: CreatorEarningsSummary;
  filter: string;
  total: number;
  limit: number;
  offset: number;
  rows: CreatorEarningRow[];
}

const LIMIT = 30;
const FALLBACK_MS = 30_000;

const FILTERS = [
  { value: 'all', label: 'Tümü' },
  { value: 'ready', label: 'Ödeme hazır' },
  { value: 'near', label: '$50 eşiği' },
  { value: 'pending', label: 'Bekleyen' },
  { value: 'request', label: 'Açık talep' },
];

const KYC_LABELS: Record<string, string> = {
  verified: 'KYC doğrulandı',
  pending: 'KYC inceleniyor',
  required: 'KYC gerekli',
  rejected: 'KYC reddedildi',
  resubmission_required: 'KYC yeniden gerekli',
};

type ConnStatus = 'connecting' | 'live' | 'reconnecting';

function rowState(
  row: CreatorEarningRow,
  minMinor: number,
  thresholdMinor: number
): { label: string; tone: Tone } {
  if (row.open_withdrawal) return { label: 'Çekimde', tone: 'warning' };
  if (row.available_minor >= minMinor) return { label: 'Ödeme hazır', tone: 'success' };
  if (row.available_minor >= thresholdMinor) return { label: '$50 eşiğinde', tone: 'accent' };
  if (row.pending_minor > 0) return { label: 'Birikiyor', tone: 'neutral' };
  return { label: 'Hareketsiz', tone: 'neutral' };
}

export default function AdminCreatorEarningsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ user_id?: string }>();
  const { has } = useAdmin();
  const canView = has('withdrawals.view');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [lastSignalAt, setLastSignalAt] = useState<string | null>(null);
  const [signalCount, setSignalCount] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<CreatorEarningsPage>('admin_list_creator_earnings', {
        p_search: debounced.trim() || null,
        p_filter: filter,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, filter, offset]
  );
  const query = useAdminQuery(load, canView);

  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  }, [query.reload]);

  // Cüzdan değişimleri Supabase Realtime üzerinden anlık gelir; gelen olaylar
  // kısa bir gecikmeyle tek seferde yenilenir (olay fırtınasında istek atmaz).
  useEffect(() => {
    if (!canView) return undefined;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let scheduled: ReturnType<typeof setTimeout> | null = null;

    const scheduleReload = () => {
      if (scheduled) clearTimeout(scheduled);
      scheduled = setTimeout(() => {
        scheduled = null;
        if (active) reloadRef.current();
      }, 800);
    };

    const cleanupChannel = () => {
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };

    const connect = () => {
      if (!active) return;
      cleanupChannel();
      setStatus((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      channel = supabase
        .channel(`admin-creator-earnings-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'earnings_wallets' },
          () => {
            if (!active) return;
            setLastSignalAt(new Date().toISOString());
            setSignalCount((count) => count + 1);
            scheduleReload();
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'earnings_wallets' },
          () => {
            if (!active) return;
            setLastSignalAt(new Date().toISOString());
            setSignalCount((count) => count + 1);
            scheduleReload();
          }
        )
        .subscribe((subStatus) => {
          if (!active) return;
          if (subStatus === 'SUBSCRIBED') {
            setStatus('live');
            reloadRef.current();
          } else if (
            subStatus === 'CHANNEL_ERROR' ||
            subStatus === 'TIMED_OUT' ||
            subStatus === 'CLOSED'
          ) {
            setStatus('reconnecting');
            if (retry) clearTimeout(retry);
            retry = setTimeout(() => {
              if (active) connect();
            }, 5_000);
          }
        });
    };

    connect();
    return () => {
      active = false;
      if (retry) clearTimeout(retry);
      if (scheduled) clearTimeout(scheduled);
      cleanupChannel();
    };
  }, [canView]);

  // Yedek tazeleme: ekran odaktayken 30 saniyede bir; uygulama öne dönünce bir kez.
  useFocusEffect(
    useCallback(() => {
      if (!canView) return undefined;
      const tick = () => {
        if (AppState.currentState === 'active') reloadRef.current();
      };
      const timer = setInterval(tick, FALLBACK_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') reloadRef.current();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [canView])
  );

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Yaratıcı Kazançları" subtitle="Canlı kazanç takibi" />
        <InfoBanner tone="danger">
          Kazanç takibi için çekim yönetimi (withdrawals.view) yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const data = query.data;
  const summary = data?.summary ?? null;
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const focusUserId = params.user_id ?? null;
  const focused = focusUserId ? rows.find((row) => row.user_id === focusUserId) ?? null : null;
  const thresholdMinor = summary?.threshold_minor ?? 1000;
  const minMinor = summary?.min_withdrawal_minor ?? 2000;
  const weeklyDayName = (day: number) => PAYOUT_WEEKDAY_NAMES[day] ?? `${day}. gün`;
  const payoutCycleText = summary
    ? summary.payout_cadence === 'weekly'
      ? `ödemeler her hafta ${weeklyDayName(summary.payout_weekday)} günü toplanır`
      : `ödemeler her ayın ${summary.payout_batch_day}. günü toplanır`
    : '';

  return (
    <AdminPage>
      <AdminHeader
        title="Yaratıcı Kazançları"
        subtitle="Çekilebilir bakiye, eşik geçişi ve canlı takip"
        fallbackHref="/admin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => query.reload()}
            disabled={query.loading}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.sm,
          }}
        >
          <Badge
            label={
              status === 'live'
                ? 'Canlı bağlantı aktif'
                : status === 'connecting'
                  ? 'Bağlanıyor…'
                  : 'Yeniden bağlanıyor…'
            }
            tone={status === 'live' ? 'success' : 'warning'}
          />
          <AppText variant="small" color={colors.muted}>
            {lastSignalAt
              ? `Son sinyal: ${fmtDateTime(lastSignalAt)} · ${signalCount} olay`
              : 'Sinyal bekleniyor'}
          </AppText>
        </View>

        <InfoBanner>
          Çekilebilir kazancı {fmtMoney(minMinor)} eşiğine ulaşan her yaratıcı
          için çekim yetkili yöneticilere bir kez bildirim gider. Bu ekran Supabase Realtime ile
          anlık güncellenir; bağlantı koparsa 30 saniyede bir yenilenir. Minimum çekim{' '}
          {fmtMoney(minMinor)}; {payoutCycleText}.
        </InfoBanner>

        {focusUserId ? (
          <SectionCard
            title="Bildirimden açıldı"
            subtitle={
              focused
                ? `@${focused.username ?? shortId(focused.user_id)} listede vurgulandı.`
                : 'Kullanıcı şu filtrenin ilk sayfasında değil; detayı doğrudan açabilirsiniz.'
            }
          >
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label="Kullanıcıyı aç"
                icon="person-outline"
                onPress={() => router.push(`/admin/users/${focusUserId}`)}
              />
            </View>
          </SectionCard>
        ) : null}

        {summary ? (
          <>
            <StatGrid>
              <StatTile
                label="Çekilebilir toplam"
                value={fmtMoney(summary.available_minor)}
                hint={`${fmtNumber(summary.creators)} yaratıcı`}
                tone="accent"
              />
              <StatTile
                label="Bekleyen kazanç"
                value={fmtMoney(summary.pending_minor)}
                hint={`${fmtNumber(summary.pending_count)} yaratıcıda`}
              />
              <StatTile
                label="Çekimde"
                value={fmtMoney(summary.in_transaction_minor)}
                hint={`${fmtNumber(summary.open_requests)} açık talep`}
                tone={summary.open_requests > 0 ? 'danger' : 'default'}
              />
              <StatTile
                label="Şimdiye kadar ödenen"
                value={fmtMoney(summary.withdrawn_minor)}
              />
            </StatGrid>
            <StatGrid>
              <StatTile
                label="Ödeme hazır"
                value={fmtNumber(summary.ready_count)}
                hint={`≥ ${fmtMoney(summary.min_withdrawal_minor)}`}
                tone={summary.ready_count > 0 ? 'success' : 'default'}
              />
              <StatTile
                label={`${fmtMoney(thresholdMinor)} üzeri`}
                value={fmtNumber(summary.near_count)}
                hint={`Sonraki ödeme: ${summary.next_payout_date}`}
                tone={summary.near_count > 0 ? 'accent' : 'default'}
              />
              <StatTile
                label="Açık talep tutarı"
                value={fmtMoney(summary.open_request_minor)}
              />
              <StatTile
                label="Ödeme günü"
                value={
                  summary.payout_cadence === 'weekly'
                    ? weeklyDayName(summary.payout_weekday)
                    : `${summary.payout_batch_day}. gün`
                }
                hint={
                  summary.payout_cadence === 'weekly'
                    ? 'Her hafta · Europe/Istanbul'
                    : 'Her ay · Europe/Istanbul'
                }
              />
            </StatGrid>
          </>
        ) : null}

        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adı ara…"
        />
        <ChipBar
          options={FILTERS}
          value={filter}
          onChange={(value) => {
            setFilter(value || 'all');
            setOffset(0);
          }}
        />

        {query.loading && !data ? <LoadingBlock label="Kazançlar yükleniyor…" /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {data && rows.length === 0 ? (
          <EmptyBlock
            title="Kazanç kaydı yok"
            hint={
              search.trim() || filter !== 'all'
                ? 'Arama veya filtreyle eşleşen yaratıcı bulunamadı.'
                : 'Henüz kazanç bakiyesi oluşan yaratıcı yok.'
            }
          />
        ) : null}

        {rows.length > 0 ? <SectionTitle>Yaratıcılar</SectionTitle> : null}

        {rows.map((row, index) => {
          const state = rowState(row, minMinor, thresholdMinor);
          const highlighted = focusUserId === row.user_id;
          const progress = minMinor > 0 ? Math.min(1, row.available_minor / minMinor) : 1;
          const remaining = Math.max(0, minMinor - row.available_minor);
          return (
            <Pressable
              // Aynı yaratıcı iki satırda dönerse bile React anahtarı tekil kalsın.
              key={`${row.user_id}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`@${row.username ?? shortId(row.user_id)} kullanıcısını aç`}
              onPress={() => router.push(`/admin/users/${row.user_id}`)}
              style={({ pressed }) => ({
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                borderWidth: highlighted ? 2 : 1,
                borderColor: highlighted ? colors.accent : colors.border,
                padding: spacing.lg,
                gap: spacing.sm,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Avatar uri={row.avatar_url} name={row.username} size={44} />
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    @{row.username ?? shortId(row.user_id)}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {KYC_LABELS[row.kyc_status] ?? row.kyc_status}
                    {row.last_earning_at
                      ? ` · Son kazanç ${fmtDateTime(row.last_earning_at)}`
                      : ' · Henüz kazanç yok'}
                  </AppText>
                </View>
                <Badge label={state.label} tone={state.tone} />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                <View style={{ minWidth: 96 }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    Çekilebilir
                  </AppText>
                  <AppText variant="heading" color={colors.accent}>
                    {fmtMoney(row.available_minor)}
                  </AppText>
                </View>
                <View style={{ minWidth: 96 }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    Bekleyen
                  </AppText>
                  <AppText variant="caption">{fmtMoney(row.pending_minor)}</AppText>
                </View>
                <View style={{ minWidth: 96 }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    Çekimde
                  </AppText>
                  <AppText variant="caption">{fmtMoney(row.in_transaction_minor)}</AppText>
                </View>
                <View style={{ minWidth: 96 }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    Toplam net
                  </AppText>
                  <AppText variant="caption">
                    {fmtMoney(row.lifetime_net_minor)} · {fmtNumber(row.lifetime_entries)} kayıt
                  </AppText>
                </View>
              </View>

              <View style={{ gap: 4 }}>
                <View
                  style={{
                    height: 6,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: `${Math.round(progress * 100)}%`,
                      height: '100%',
                      borderRadius: radius.full,
                      backgroundColor:
                        row.available_minor >= minMinor ? colors.success : colors.accent,
                    }}
                  />
                </View>
                <AppText variant="small" color={colors.muted}>
                  {remaining > 0
                    ? `Minimuma ${fmtMoney(remaining)} kaldı`
                    : 'Minimum çekim eşiği aşıldı'}
                  {` · Güncelleme ${fmtDateTime(row.updated_at)}`}
                </AppText>
              </View>

              {row.open_withdrawal ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <Ionicons name="hourglass-outline" size={14} color={colors.warning} />
                  <AppText variant="small" color={colors.warning}>
                    Açık talep: {fmtMoney(row.open_withdrawal.amount_minor)} ·{' '}
                    {row.open_withdrawal.status} · {fmtDateTime(row.open_withdrawal.requested_at)}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          );
        })}

        {data && rows.length > 0 ? (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
