import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { AppText, Avatar, BackHeader, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, radius, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyCreatorEarningsBreakdown, fetchAgencyLiveMonitor } from '@/features/agency/api';
import { completionPercent, dateTimeLabel, durationClock, money, numericIsolate } from '@/features/agency/format';
import { errorKey, useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  LIVE_GOAL_STATUS_KEYS,
  LIVE_GOAL_STATUS_TONES,
  LIVE_SOURCE_KEYS,
  LIVE_STATUS_KEYS,
  LIVE_STATUS_TONES,
} from '@/features/agency/labels';
import type {
  AgencyCreatorEarningsBreakdown,
  AgencyLiveCreatorRow,
  AgencyLiveMonitor,
} from '@/features/agency/types';
import {
  ChoiceChip,
  ChipRail,
  Divider,
  EmptyState,
  ErrorBlock,
  InfoRow,
  LoadingBlock,
  Metric,
  MetricsGrid,
  PillButton,
  SearchField,
  SectionHeader,
  StatusBadge,
  StatusPill,
} from '@/features/agency/ui';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';

type Preset = 'today' | 'yesterday' | '7d' | '30d' | 'thisMonth' | 'lastMonth';
type ConnStatus = 'connecting' | 'live' | 'reconnecting';

const PAGE_SIZE = 50;
const RELOAD_DEBOUNCE_MS = 1200;
const FALLBACK_MS = 30_000;

const PRESETS: Preset[] = ['today', 'yesterday', '7d', '30d', 'thisMonth', 'lastMonth'];

const PRESET_LABEL_KEYS: Record<Preset, TranslationKey> = {
  today: 'agency.live.rangeToday',
  yesterday: 'agency.live.rangeYesterday',
  '7d': 'agency.live.range7d',
  '30d': 'agency.live.range30d',
  thisMonth: 'agency.live.rangeThisMonth',
  lastMonth: 'agency.live.rangeLastMonth',
};

const STATUS_FILTERS: { value: string | null; key: TranslationKey }[] = [
  { value: null, key: 'agency.live.statusAll' },
  { value: 'LIVE', key: 'agency.live.statusLive' },
  { value: 'PAUSED', key: 'agency.live.statusPaused' },
  { value: 'ONLINE', key: 'agency.live.statusOnline' },
  { value: 'OFFLINE', key: 'agency.live.statusOffline' },
  { value: 'COMPLETED', key: 'agency.live.statusCompleted' },
  { value: 'INCOMPLETE', key: 'agency.live.statusIncomplete' },
  { value: 'NOT_STARTED', key: 'agency.live.statusNotStarted' },
  { value: 'SUSPENDED', key: 'agency.live.statusSuspended' },
];

/** UTC gün anahtarı (YYYY-MM-DD); sunucu gün sınırlarıyla aynıdır. */
function isoDay(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

/** Gün anahtarını UTC takvimde kaydırır (yaz saati etkisi yok). */
function shiftDay(day: string, delta: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return isoDay(new Date(Date.UTC(year, month - 1, date + delta)));
}

function rangeForPreset(preset: Preset, anchor: string): { from: string; to: string } {
  switch (preset) {
    case 'yesterday': {
      const day = shiftDay(anchor, -1);
      return { from: day, to: day };
    }
    case '7d':
      return { from: shiftDay(anchor, -6), to: anchor };
    case '30d':
      return { from: shiftDay(anchor, -29), to: anchor };
    case 'thisMonth':
      return { from: `${anchor.slice(0, 7)}-01`, to: anchor };
    case 'lastMonth': {
      const lastDay = shiftDay(`${anchor.slice(0, 7)}-01`, -1);
      return { from: `${lastDay.slice(0, 7)}-01`, to: lastDay };
    }
    default:
      return { from: anchor, to: anchor };
  }
}

function creatorTitle(row: AgencyLiveCreatorRow): string {
  if (row.display_name && row.display_name.trim()) return row.display_name;
  if (row.username) return `@${row.username}`;
  return row.creator_user_id.slice(0, 8);
}

function creatorCaption(row: AgencyLiveCreatorRow): string {
  const parts: string[] = [];
  if (row.display_name && row.username) parts.push(`@${row.username}`);
  if (row.country_code) parts.push(row.country_code);
  return parts.join(' · ');
}

function BreakdownPanel({
  data,
  from,
  to,
}: {
  data: AgencyCreatorEarningsBreakdown;
  from: string;
  to: string;
}) {
  const { t, locale } = useI18n();
  const currency = data.currency || 'USD';
  const totals = data.totals;
  return (
    <Card style={{ gap: spacing.sm, backgroundColor: colors.surfaceStrong }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Ionicons name="layers-outline" size={14} color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
          {t('agency.live.breakdownRange')}: {from} – {to}
        </AppText>
      </View>
      {data.sources.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.live.breakdownEmpty')}
        </AppText>
      ) : (
        data.sources.map((source) => (
          <View
            key={source.entry_type}
            style={{
              gap: 4,
              paddingTop: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }}>
                {t(LIVE_SOURCE_KEYS[source.entry_type] ?? 'agency.live.source.other')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('agency.live.breakdownEntries')}: {source.entries}
              </AppText>
            </View>
            <InfoRow label={t('agency.earnings.gross')} value={money(source.gross_minor, currency, locale)} />
            <InfoRow
              label={t('agency.earnings.platformCommission')}
              value={money(source.platform_commission_minor, currency, locale)}
            />
            <InfoRow label={t('agency.earnings.memberNet')} value={money(source.net_minor, currency, locale)} />
            <InfoRow label={t('agency.earnings.pending')} value={money(source.pending_minor, currency, locale)} />
            <InfoRow label={t('agency.earnings.available')} value={money(source.available_minor, currency, locale)} />
            <InfoRow label={t('agency.earnings.paid')} value={money(source.paid_minor, currency, locale)} />
            <InfoRow
              label={t('agency.ledgerStatus.reversed')}
              value={money(source.reversed_minor, currency, locale)}
            />
          </View>
        ))
      )}
      <Divider />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Ionicons name="calculator-outline" size={14} color={colors.textSecondary} />
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          {t('agency.live.breakdownTotals')}
        </AppText>
      </View>
      <InfoRow label={t('agency.earnings.gross')} value={money(totals.gross_minor, currency, locale)} />
      <InfoRow
        label={t('agency.earnings.platformCommission')}
        value={money(totals.platform_commission_minor, currency, locale)}
      />
      <InfoRow label={t('agency.earnings.memberNet')} value={money(totals.net_minor, currency, locale)} />
      <InfoRow label={t('agency.earnings.pending')} value={money(totals.pending_minor, currency, locale)} />
      <InfoRow label={t('agency.earnings.available')} value={money(totals.available_minor, currency, locale)} />
      <InfoRow label={t('agency.earnings.paid')} value={money(totals.paid_minor, currency, locale)} />
      <InfoRow label={t('agency.ledgerStatus.reversed')} value={money(totals.reversed_minor, currency, locale)} />
      <InfoRow
        label={t('agency.earnings.agencyShare')}
        value={money(data.agency_commission_minor, currency, locale)}
      />
      {data.unpriced_entries > 0 ? (
        <InfoRow label={t('agency.live.breakdownUnpriced')} value={String(data.unpriced_entries)} />
      ) : null}
    </Card>
  );
}

export default function AgencyLiveMonitorScreen() {
  return (
    <FeatureGuard feature="agency.live">
      <AgencyLiveMonitorScreenInner />
    </FeatureGuard>
  );
}

function AgencyLiveMonitorScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const {
    agencyId,
    membership,
    capabilities,
    loading: meLoading,
    error: meError,
    reload: reloadMe,
  } = useAgencyContext(params.agencyId ?? null);
  const canView = Boolean(membership) && capabilities.viewDashboard;

  // Gün sınırları UTC'dir; "bugün" değeri odaklanınca ve uygulama öne gelince
  // tazelenir, böylece gece yarısı geçişinde aralık kendiliğinden kayar.
  const [anchorDay, setAnchorDay] = useState(() => isoDay(new Date()));
  const [preset, setPreset] = useState<Preset>('today');
  const [status, setStatus] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [connStatus, setConnStatus] = useState<ConnStatus>('connecting');

  const [breakdownKey, setBreakdownKey] = useState<string | null>(null);
  const [breakdowns, setBreakdowns] = useState<Record<string, AgencyCreatorEarningsBreakdown>>({});
  const [breakdownLoading, setBreakdownLoading] = useState<string | null>(null);
  const [breakdownError, setBreakdownError] = useState<TranslationKey | null>(null);

  const range = useMemo(() => rangeForPreset(preset, anchorDay), [preset, anchorDay]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 450);
    return () => clearTimeout(timer);
  }, [search]);

  const loader = useCallback(
    async (): Promise<AgencyLiveMonitor | null> =>
      canView && agencyId
        ? fetchAgencyLiveMonitor(agencyId, {
            from: range.from,
            to: range.to,
            status,
            search: debouncedSearch || null,
            limit: PAGE_SIZE,
            offset: 0,
          })
        : null,
    [canView, agencyId, range, status, debouncedSearch]
  );
  const { data, setData, loading, error, reload } = useAgencyResource(loader);

  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  // Sunucu olay akışı (agency_live_feed) ajansa özeldir; RLS yalnızca üye
  // rollere satır döndürür. Olay yağmurunda tek yenileme için 1,2 sn gecikme.
  useEffect(() => {
    if (!canView || !agencyId) return undefined;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let scheduled: ReturnType<typeof setTimeout> | null = null;

    const scheduleReload = () => {
      if (scheduled) clearTimeout(scheduled);
      scheduled = setTimeout(() => {
        scheduled = null;
        if (active) reloadRef.current();
      }, RELOAD_DEBOUNCE_MS);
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
      setConnStatus((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      channel = supabase
        .channel(realtimeTopic(`agency-live-feed-${agencyId}`))
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'agency_live_feed',
            filter: `agency_id=eq.${agencyId}`,
          },
          () => {
            if (!active) return;
            scheduleReload();
          }
        )
        .subscribe((subStatus) => {
          if (!active) return;
          if (subStatus === 'SUBSCRIBED') {
            setConnStatus('live');
            reloadRef.current();
          } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
            setConnStatus('reconnecting');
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
  }, [canView, agencyId]);

  // Yedek tazeleme: ekran odaktayken 30 saniyede bir; uygulama öne dönünce bir kez.
  useFocusEffect(
    useCallback(() => {
      setAnchorDay(isoDay(new Date()));
      if (!canView) return undefined;
      const tick = () => {
        if (AppState.currentState === 'active') {
          setAnchorDay(isoDay(new Date()));
          reloadRef.current();
        }
      };
      const timer = setInterval(tick, FALLBACK_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          setAnchorDay(isoDay(new Date()));
          reloadRef.current();
        }
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [canView])
  );

  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);

  const loadMore = async () => {
    if (!agencyId || !data || data.creators.length >= data.filtered_total) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await fetchAgencyLiveMonitor(agencyId, {
        from: range.from,
        to: range.to,
        status,
        search: debouncedSearch || null,
        limit: PAGE_SIZE,
        offset: data.creators.length,
      });
      setData({ ...next, creators: [...data.creators, ...next.creators] });
    } catch (err) {
      setMoreError(errorKey(err, 'agency.live.loadError'));
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleBreakdown = async (creatorId: string) => {
    const key = `${creatorId}|${range.from}|${range.to}`;
    setBreakdownError(null);
    if (breakdownKey === key) {
      setBreakdownKey(null);
      return;
    }
    setBreakdownKey(key);
    if (breakdowns[key] || !agencyId) return;
    setBreakdownLoading(key);
    try {
      const next = await fetchAgencyCreatorEarningsBreakdown(agencyId, creatorId, range.from, range.to);
      setBreakdowns((prev) => ({ ...prev, [key]: next }));
    } catch (err) {
      setBreakdownError(errorKey(err, 'agency.live.breakdownError'));
    } finally {
      setBreakdownLoading((current) => (current === key ? null : current));
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.live.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.live.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewDashboard) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.live.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  const summary = data?.summary ?? null;
  const rows = data?.creators ?? [];
  const connLabelKey: TranslationKey =
    connStatus === 'live'
      ? 'agency.live.connLive'
      : connStatus === 'reconnecting'
        ? 'agency.live.connReconnecting'
        : 'agency.live.connConnecting';

  return (
    <Screen scroll keyboardDismissMode="none">
      <BackHeader title={t('agency.live.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.live.subtitle')}
          </AppText>
          <StatusPill
            label={t(connLabelKey)}
            tone={connStatus === 'live' ? 'success' : 'warning'}
            icon={connStatus === 'live' ? 'wifi' : undefined}
            spinning={connStatus !== 'live'}
          />
        </View>

        <Notice tone="info" message={t('agency.live.note')} />

        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
            <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
              {range.from} – {range.to}
            </AppText>
            {data ? (
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {t('agency.live.serverTime')}: {dateTimeLabel(data.server_time, locale)}
              </AppText>
            ) : null}
          </View>
          <ChipRail>
            {PRESETS.map((value) => (
              <ChoiceChip
                key={value}
                label={t(PRESET_LABEL_KEYS[value])}
                active={preset === value}
                onPress={() => setPreset(value)}
              />
            ))}
          </ChipRail>
        </View>

        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('agency.live.searchPlaceholder')}
        />

        <ChipRail>
          {STATUS_FILTERS.map((item) => (
            <ChoiceChip
              key={item.value ?? 'all'}
              label={t(item.key)}
              active={status === item.value}
              onPress={() => setStatus(item.value)}
            />
          ))}
        </ChipRail>

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {moreError ? <ErrorBlock message={t(moreError)} onRetry={() => void loadMore()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {summary ? (
          <>
            <SectionHeader icon="stats-chart-outline" title={t('agency.live.overviewTitle')} />
            <MetricsGrid>
              <Metric label={t('agency.live.metricCreators')} value={String(summary.total_creators)} />
              <Metric label={t('agency.live.sumLiveNow')} value={String(summary.live_now)} tone="danger" />
              <Metric label={t('agency.live.sumPaused')} value={String(summary.paused_now)} tone="warning" />
              <Metric label={t('agency.live.sumOnline')} value={String(summary.online_now)} tone="accent" />
              <Metric label={t('agency.live.sumCompleted')} value={String(summary.completed_today)} tone="success" />
              <Metric label={t('agency.live.sumIncomplete')} value={String(summary.incomplete_today)} tone="warning" />
              <Metric label={t('agency.live.sumNotStarted')} value={String(summary.not_started_today)} />
              {summary.suspended_now > 0 ? (
                <Metric label={t('agency.live.sumSuspended')} value={String(summary.suspended_now)} tone="danger" />
              ) : null}
              <Metric label={t('agency.live.sumTodayDuration')} value={durationClock(summary.today_seconds_total, locale)} />
              <Metric label={t('agency.live.sumRangeDuration')} value={durationClock(summary.range_seconds_total, locale)} />
              <Metric label={t('agency.live.sumMonthDuration')} value={durationClock(summary.month_seconds_total, locale)} />
              <Metric
                label={t('agency.live.sumTodayNet')}
                value={money(summary.today_net_minor, data?.currency ?? 'USD', locale)}
                tone="success"
              />
              <Metric
                label={t('agency.live.sumMonthNet')}
                value={money(summary.month_net_minor, data?.currency ?? 'USD', locale)}
                tone="success"
              />
              <Metric
                label={t('agency.live.sumTodayCommission')}
                value={money(summary.today_agency_commission_minor, data?.currency ?? 'USD', locale)}
                tone="accent"
              />
              <Metric
                label={t('agency.live.sumMonthCommission')}
                value={money(summary.month_agency_commission_minor, data?.currency ?? 'USD', locale)}
                tone="accent"
              />
            </MetricsGrid>
          </>
        ) : null}

        {data ? (
          <>
            <SectionHeader
              icon="videocam-outline"
              title={t('agency.live.creatorsTitle')}
              subtitle={t('agency.live.creatorsTotal', { count: data.filtered_total })}
            />
            {rows.length === 0 && !loading ? (
              <EmptyState icon="people-outline" title={t('agency.live.empty')} />
            ) : null}

            {rows.map((row) => {
              const currency = row.currency || 'USD';
              const key = `${row.creator_user_id}|${range.from}|${range.to}`;
              const open = breakdownKey === key;
              const bps = Math.min(10000, Math.max(0, Number(row.today_completion_bps || 0)));
              const widthPct = Math.max(0, Math.min(100, Math.round(bps / 100)));
              const completed = row.goal_status === 'COMPLETED';
              const caption = creatorCaption(row);
              return (
                <Card key={row.creator_user_id} style={{ gap: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Avatar
                      uri={row.avatar_url}
                      name={row.display_name ?? row.username}
                      size={44}
                      userId={row.creator_user_id}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                        {creatorTitle(row)}
                      </AppText>
                      {caption ? (
                        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                          {caption}
                        </AppText>
                      ) : null}
                    </View>
                    <StatusBadge status={row.status} keys={LIVE_STATUS_KEYS} tones={LIVE_STATUS_TONES} />
                  </View>

                  {row.is_live ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
                      <StatusPill
                        label={`${t('agency.live.liveNow')} · ${durationClock(row.live_seconds_now, locale)}`}
                        icon="radio-button-on"
                        tone="danger"
                      />
                      {row.live_started_at ? (
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {t('agency.live.startedAt')}: {dateTimeLabel(row.live_started_at, locale)}
                        </AppText>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={{ gap: spacing.xs }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                        {t('agency.live.dailyGoal')}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={completed ? colors.success : colors.accent}
                        style={{ fontVariant: ['tabular-nums'], fontWeight: '700' }}
                      >
                        {completionPercent(row.today_completion_bps, locale)}
                      </AppText>
                      <StatusBadge
                        status={row.goal_status}
                        keys={LIVE_GOAL_STATUS_KEYS}
                        tones={LIVE_GOAL_STATUS_TONES}
                      />
                    </View>
                    <View
                      style={{
                        height: 8,
                        borderRadius: radius.full,
                        backgroundColor: colors.surfaceStrong,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          height: 8,
                          borderRadius: radius.full,
                          width: `${widthPct}%`,
                          backgroundColor: completed ? colors.success : colors.accent,
                        }}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
                      <AppText variant="small" color={colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>
                        {durationClock(row.today_seconds, locale)} / {durationClock(row.daily_target_seconds, locale)}
                      </AppText>
                      {row.today_remaining_seconds > 0 ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          {t('agency.live.remaining')}: {durationClock(row.today_remaining_seconds, locale)}
                        </AppText>
                      ) : null}
                      {row.today_extra_seconds > 0 ? (
                        <AppText variant="small" color={colors.success}>
                          {t('agency.live.extra')}: {durationClock(row.today_extra_seconds, locale)}
                        </AppText>
                      ) : null}
                    </View>
                  </View>

                  <View
                    style={{
                      gap: 5,
                      padding: spacing.md,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceStrong,
                    }}
                  >
                    <InfoRow label={t('agency.live.todayNet')} value={money(row.today_net_minor, currency, locale)} />
                    <InfoRow
                      label={t('agency.live.todayCommission')}
                      value={money(row.today_commission_minor, currency, locale)}
                      tone="accent"
                    />
                    <InfoRow label={t('agency.live.monthNet')} value={money(row.month_net_minor, currency, locale)} />
                    <InfoRow
                      label={t('agency.live.monthCommission')}
                      value={money(row.month_commission_minor, currency, locale)}
                      tone="accent"
                    />
                    <InfoRow label={t('agency.live.rangeDuration')} value={durationClock(row.range_seconds, locale)} />
                    <InfoRow
                      label={t('agency.live.weekDuration')}
                      value={`${durationClock(row.weekly_seconds, locale)} / ${durationClock(row.weekly_target_seconds, locale)}`}
                    />
                    <InfoRow
                      label={t('agency.live.monthDuration')}
                      value={numericIsolate(`${durationClock(row.monthly_seconds, locale)} / ${durationClock(row.monthly_target_seconds, locale)}`)
                        + ` · ${numericIsolate(completionPercent(row.month_completion_bps, locale))}`}
                    />
                    <InfoRow
                      label={t('agency.live.lastActivity')}
                      value={dateTimeLabel(row.last_activity_at, locale)}
                    />
                    <InfoRow label={t('agency.live.lastLive')} value={dateTimeLabel(row.last_live_at, locale)} />
                    <InfoRow label={t('agency.live.lastSeen')} value={dateTimeLabel(row.last_seen_at, locale)} />
                  </View>

                  <PillButton
                    label={open ? t('agency.live.breakdownClose') : t('agency.live.breakdownOpen')}
                    icon={open ? 'chevron-up' : 'chevron-down'}
                    loading={breakdownLoading === key}
                    onPress={() => void toggleBreakdown(row.creator_user_id)}
                    style={{ alignSelf: 'flex-start' }}
                  />

                  {open ? (
                    breakdowns[key] ? (
                      <BreakdownPanel data={breakdowns[key]} from={range.from} to={range.to} />
                    ) : breakdownError ? (
                      <ErrorBlock message={t(breakdownError)} />
                    ) : null
                  ) : null}
                </Card>
              );
            })}

            {data.creators.length < data.filtered_total ? (
              <View style={{ alignItems: 'center', paddingTop: spacing.xs }}>
                <PillButton
                  label={t('agency.live.loadMore')}
                  icon="chevron-down"
                  loading={loadingMore}
                  onPress={() => void loadMore()}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
