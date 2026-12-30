import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Chips,
  Empty,
  ErrorBlock,
  Loading,
  Modal,
  PageHeader,
  Progress,
  Stat,
  TextInput,
} from '../components/ui';
import { Icon } from '../components/icons';
import { fetchAgencyCreatorEarningsBreakdown, fetchAgencyLiveMonitor } from '../lib/api';
import {
  completionPercent,
  dateTimeLabel,
  durationClock,
  money,
  numberLabel,
  timeOnlyLabel,
} from '../lib/format';
import { useAsync, useDebounced, useTicker } from '../lib/hooks';
import {
  LIVE_GOAL_STATUS,
  LIVE_SOURCE_LABELS,
  LIVE_STATUS,
  lookup,
} from '../lib/labels';
import { supabase } from '../lib/supabase';
import type { AgencyLiveCreatorRow, AgencyLiveMonitor } from '../lib/types';

type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'thisMonth' | 'lastMonth';

const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: 'today', label: 'Bugün' },
  { value: 'yesterday', label: 'Dün' },
  { value: '7d', label: 'Son 7 gün' },
  { value: '30d', label: 'Son 30 gün' },
  { value: 'thisMonth', label: 'Bu ay' },
  { value: 'lastMonth', label: 'Geçen ay' },
];

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Tümü' },
  { value: 'LIVE', label: 'Canlı' },
  { value: 'PAUSED', label: 'Duraklatıldı' },
  { value: 'ONLINE', label: 'Çevrimiçi' },
  { value: 'OFFLINE', label: 'Çevrimdışı' },
  { value: 'COMPLETED', label: 'Tamamlandı' },
  { value: 'INCOMPLETE', label: 'Eksik' },
  { value: 'NOT_STARTED', label: 'Başlamadı' },
  { value: 'SUSPENDED', label: 'Askıda' },
];

const PAGE_SIZE = 50;
const RELOAD_DEBOUNCE_MS = 1200;
const FALLBACK_MS = 30_000;

function dayBounds(d: Date): { from: string; to: string } {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

function rangeBounds(range: RangeKey): { from: string; to: string } {
  const now = new Date();
  if (range === 'today') return dayBounds(now);
  if (range === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return dayBounds(y);
  }
  if (range === '7d') {
    const s = new Date(now);
    s.setDate(s.getDate() - 6);
    return { from: dayBounds(s).from, to: dayBounds(now).to };
  }
  if (range === '30d') {
    const s = new Date(now);
    s.setDate(s.getDate() - 29);
    return { from: dayBounds(s).from, to: dayBounds(now).to };
  }
  if (range === 'thisMonth') {
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: dayBounds(s).from, to: dayBounds(now).to };
  }
  // lastMonth
  const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const e = new Date(now.getFullYear(), now.getMonth(), 0);
  return { from: dayBounds(s).from, to: dayBounds(e).to };
}

function BreakdownModal({
  agencyId,
  row,
  bounds,
  onClose,
}: {
  agencyId: string;
  row: AgencyLiveCreatorRow | null;
  bounds: { from: string; to: string };
  onClose: () => void;
}) {
  const enabled = Boolean(row);
  const query = useAsync(
    () =>
      row
        ? fetchAgencyCreatorEarningsBreakdown(agencyId, row.creator_user_id, bounds.from, bounds.to)
        : Promise.resolve(null),
    [agencyId, row?.creator_user_id, bounds.from, bounds.to],
    { enabled }
  );
  const data = query.data;
  return (
    <Modal
      open={Boolean(row)}
      onClose={onClose}
      wide
      title={row ? `Kazanç kırılımı — @${row.username ?? row.display_name ?? 'üretici'}` : 'Kazanç kırılımı'}
    >
      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!data && query.loading && <Loading />}
      {data && (
        <div className="stack">
          <Alert kind="info">
            Yalnızca doğrulanmış defter kayıtları (earnings_ledger) gösterilir. Coin hareketleri nakit kazanç olarak sayılmaz.
          </Alert>
          {data.sources.length === 0 ? (
            <Empty icon="card" title="Bu aralıkta doğrulanmış defter kaydı yok." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Kaynak</th>
                    <th className="num">Kayıt</th>
                    <th className="num">Brüt</th>
                    <th className="num">Platform payı</th>
                    <th className="num">Net</th>
                    <th className="num">Bekleyen</th>
                    <th className="num">Kullanılabilir</th>
                    <th className="num">Ödenen</th>
                    <th className="num">Ters</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((s) => (
                    <tr key={s.entry_type}>
                      <td>{LIVE_SOURCE_LABELS[s.entry_type] ?? s.entry_type}</td>
                      <td className="num">{numberLabel(s.entries)}</td>
                      <td className="num">{money(s.gross_minor, data.currency)}</td>
                      <td className="num">{money(s.platform_commission_minor, data.currency)}</td>
                      <td className="num">{money(s.net_minor, data.currency)}</td>
                      <td className="num">{money(s.pending_minor, data.currency)}</td>
                      <td className="num">{money(s.available_minor, data.currency)}</td>
                      <td className="num">{money(s.paid_minor, data.currency)}</td>
                      <td className="num">{money(s.reversed_minor, data.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>
                      <strong>Toplam</strong>
                    </td>
                    <td className="num">{numberLabel(data.totals.entries)}</td>
                    <td className="num">{money(data.totals.gross_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.platform_commission_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.net_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.pending_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.available_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.paid_minor, data.currency)}</td>
                    <td className="num">{money(data.totals.reversed_minor, data.currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <div className="kv-grid">
            <div className="kv">
              <span className="kv-label">Ajans komisyonu (aralık)</span>
              <span className="kv-value">{money(data.agency_commission_minor, data.currency)}</span>
            </div>
            <div className="kv">
              <span className="kv-label">Fiyatlanmamış kayıt</span>
              <span className="kv-value">{numberLabel(data.unpriced_entries)}</span>
            </div>
            <div className="kv">
              <span className="kv-label">Aralık</span>
              <span className="kv-value">
                {dateTimeLabel(data.from)} – {dateTimeLabel(data.to)}
              </span>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function CreatorCard({
  row,
  currency,
  elapsed,
  onBreakdown,
}: {
  row: AgencyLiveCreatorRow;
  currency: string;
  elapsed: number;
  onBreakdown: () => void;
}) {
  const cur = row.currency || currency;
  const statusInfo = lookup(LIVE_STATUS, row.status, LIVE_STATUS.OFFLINE);
  const goalInfo = lookup(LIVE_GOAL_STATUS, row.goal_status, LIVE_GOAL_STATUS.NOT_STARTED);
  const active = row.session_status === 'live';
  const liveSeconds = Math.max(0, Number(row.live_seconds_now ?? 0) + (active ? elapsed : 0));
  const todayPct = Math.min(100, Math.round(Number(row.today_completion_bps ?? 0) / 100));
  const monthPct = Math.min(100, Math.round(Number(row.month_completion_bps ?? 0) / 100));
  const name = row.display_name || row.username || 'Üretici';

  return (
    <div className={`live-card ${active ? 'live-card-active' : ''}`}>
      <div className="live-card-head">
        <Avatar src={row.avatar_url} name={name} size={42} />
        <div className="live-card-id">
          <div className="live-card-name">
            {name}
            {row.username && <span className="muted-sm"> @{row.username}</span>}
          </div>
          <div className="live-card-meta">
            {row.country_code && <span>{row.country_code}</span>}
            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
            <Badge tone={goalInfo.tone}>{goalInfo.label}</Badge>
          </div>
        </div>
        {active && (
          <div className="live-clock" title="Canlı yayın süresi (sunucu doğrulamalı)">
            <span className="live-dot" />
            <span className="mono">{durationClock(liveSeconds)}</span>
          </div>
        )}
        {row.status === 'PAUSED' && (
          <div className="live-clock live-clock-paused">
            <Icon name="clock" size={14} />
            <span className="mono">{durationClock(liveSeconds)}</span>
          </div>
        )}
      </div>

      <div className="live-goal">
        <div className="live-goal-row">
          <span className="kv-label">Günlük hedef</span>
          <span className="live-goal-val">
            <strong>{durationClock(row.today_seconds)}</strong> / {durationClock(row.daily_target_seconds)}{' '}
            <span className="muted-sm">({completionPercent(row.today_completion_bps)})</span>
          </span>
        </div>
        <Progress value={todayPct} tone={todayPct >= 100 ? 'success' : todayPct > 0 ? 'primary' : 'warning'} />
        <div className="live-goal-row live-goal-sub">
          <span>
            {Number(row.today_remaining_seconds ?? 0) > 0
              ? `Kalan: ${durationClock(row.today_remaining_seconds)}`
              : 'Hedef tamamlandı'}
          </span>
          {Number(row.today_extra_seconds ?? 0) > 0 && <span>Hedef üstü: +{durationClock(row.today_extra_seconds)}</span>}
        </div>
      </div>

      <div className="live-goal">
        <div className="live-goal-row">
          <span className="kv-label">Aylık hedef</span>
          <span className="live-goal-val">
            <strong>{durationClock(row.monthly_seconds)}</strong> / {durationClock(row.monthly_target_seconds)}{' '}
            <span className="muted-sm">({completionPercent(row.month_completion_bps)})</span>
          </span>
        </div>
        <Progress value={monthPct} tone={monthPct >= 100 ? 'success' : 'primary'} />
      </div>

      <div className="live-metrics">
        <div>
          <span className="kv-label">Bugün</span>
          <span>{durationClock(row.today_seconds)}</span>
        </div>
        <div>
          <span className="kv-label">Bu hafta</span>
          <span>{durationClock(row.weekly_seconds)}</span>
        </div>
        <div>
          <span className="kv-label">Bu ay</span>
          <span>{durationClock(row.monthly_seconds)}</span>
        </div>
        <div>
          <span className="kv-label">Aralıkta</span>
          <span>{durationClock(row.range_seconds)}</span>
        </div>
        <div>
          <span className="kv-label">Bugünkü net</span>
          <strong>{money(row.today_net_minor, cur)}</strong>
        </div>
        <div>
          <span className="kv-label">Bu ayki net</span>
          <strong>{money(row.month_net_minor, cur)}</strong>
        </div>
        <div>
          <span className="kv-label">Bugünkü ajans payı</span>
          <strong>{money(row.today_commission_minor, cur)}</strong>
        </div>
        <div>
          <span className="kv-label">Bu ayki ajans payı</span>
          <strong>{money(row.month_commission_minor, cur)}</strong>
        </div>
      </div>

      <div className="live-card-foot">
        <div className="live-times">
          <span>Son hareket: {row.last_activity_at ? dateTimeLabel(row.last_activity_at) : '—'}</span>
          <span>Son yayın: {row.last_live_at ? dateTimeLabel(row.last_live_at) : '—'}</span>
          <span>Son görülme: {row.last_seen_at ? dateTimeLabel(row.last_seen_at) : '—'}</span>
        </div>
        <Button variant="soft" size="sm" icon="chart" onClick={onBreakdown}>
          Kırılım
        </Button>
      </div>
    </div>
  );
}

/**
 * Canlı yayın izleme: sunucu doğrulamalı oturum durumları, hedefler ve
 * doğrulanmış defter kazançları. `agency_live_feed` Realtime akışı ajansa
 * özeldir; olay geldikçe 1,2 sn içinde tek yenileme yapılır, ayrıca 30 sn'lik
 * yedek tazeleme ve sekme görünür olduğunda yenileme vardır.
 */
export default function Live() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;
  const canView = capabilities.viewDashboard;

  const [range, setRange] = useState<RangeKey>('today');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 350);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [conn, setConn] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [breakdownRow, setBreakdownRow] = useState<AgencyLiveCreatorRow | null>(null);

  const bounds = useMemo(() => rangeBounds(range), [range]);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [range, status, debouncedSearch]);

  const monitor = useAsync<AgencyLiveMonitor>(
    () =>
      fetchAgencyLiveMonitor(agencyId, {
        from: bounds.from,
        to: bounds.to,
        status: status || null,
        search: debouncedSearch,
        limit,
        offset: 0,
      }),
    [agencyId, bounds.from, bounds.to, status, debouncedSearch, limit],
    { enabled: Boolean(activeAgencyId) && canView }
  );
  const data = monitor.data;

  // Sunucu saatiyle hizalı canlı sayaç (istemci saati tek başına güvenilmez).
  const clockRef = useRef<{ serverMs: number; localMs: number } | null>(null);
  const [, setClockReady] = useState(0);
  useEffect(() => {
    if (data?.server_time) {
      const serverMs = new Date(data.server_time).getTime();
      if (Number.isFinite(serverMs)) {
        clockRef.current = { serverMs, localMs: Date.now() };
        setClockReady((n) => n + 1);
      }
    }
  }, [data?.server_time]);
  useTicker(1000, canView);
  const elapsed = clockRef.current
    ? Math.max(0, Math.floor((Date.now() - clockRef.current.localMs) / 1000))
    : 0;

  const reloadRef = useRef(monitor.reload);
  useEffect(() => {
    reloadRef.current = monitor.reload;
  }, [monitor.reload]);

  // Realtime: agency_live_feed INSERT olayları + 30 sn yedek tazeleme.
  useEffect(() => {
    if (!agencyId || !canView) return undefined;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: number | null = null;
    let scheduled: number | null = null;

    const scheduleReload = () => {
      if (scheduled) window.clearTimeout(scheduled);
      scheduled = window.setTimeout(() => {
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
      setConn((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      channel = supabase
        .channel(`agency-live-feed-${agencyId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'agency_live_feed', filter: `agency_id=eq.${agencyId}` },
          () => {
            if (active) scheduleReload();
          }
        )
        .subscribe((subStatus) => {
          if (!active) return;
          if (subStatus === 'SUBSCRIBED') {
            setConn('live');
          } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
            setConn('reconnecting');
            if (retry) window.clearTimeout(retry);
            retry = window.setTimeout(() => {
              if (active) connect();
            }, 5000);
          }
        });
    };
    connect();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') reloadRef.current();
    }, FALLBACK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      if (retry) window.clearTimeout(retry);
      if (scheduled) window.clearTimeout(scheduled);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      cleanupChannel();
    };
  }, [agencyId, canView]);

  if (!activeAgencyId) return null;
  if (!canView) {
    return (
      <Alert kind="warning">Canlı yayın izleme yalnızca yönetici, müdür, finans ve izleyici rollerine açıktır.</Alert>
    );
  }

  const currency = data?.currency ?? 'USD';
  const s = data?.summary;
  const rows = data?.creators ?? [];
  const total = data?.filtered_total ?? 0;

  return (
    <div className="stack">
      <PageHeader
        title="Canlı Yayın İzleme"
        subtitle="Sunucu doğrulamalı canlı oturumlar, hedefler ve doğrulanmış üretici kazançları."
        actions={
          <>
            <span className={`conn-badge conn-${conn}`}>
              <span className="live-dot" />
              {conn === 'live' ? 'Canlı akış açık' : conn === 'reconnecting' ? 'Yeniden bağlanıyor…' : 'Bağlanıyor…'}
            </span>
            <Button variant="soft" icon="refresh" onClick={monitor.reload} loading={monitor.loading}>
              Yenile
            </Button>
          </>
        }
      />

      <Alert kind="info">
        Süreler sunucu tarafından doğrulanan olay ve kalp atışlarından ölçülür. Kazançlar yalnızca doğrulanmış defter
        kayıtlarından gösterilir; coin hareketleri nakit kazanç sayılmaz.
        {data?.server_time && <span className="muted-sm"> Sunucu saati: {timeOnlyLabel(data.server_time)}</span>}
      </Alert>

      <Card>
        <div className="filters">
          <Chips<RangeKey> value={range} onChange={setRange} options={RANGE_OPTIONS} />
          <div className="filter-search">
            <Icon name="search" size={16} />
            <TextInput
              placeholder="Üretici ara (kullanıcı adı)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Üretici ara"
            />
          </div>
        </div>
        <div className="filters filters-wrap">
          <Chips<string> value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        </div>
      </Card>

      {monitor.error && <ErrorBlock message={monitor.error} onRetry={monitor.reload} />}
      {!data && monitor.loading && <Loading />}

      {data && s && (
        <>
          <div className="stats-grid">
            <Stat label="Şu an canlı" value={numberLabel(s.live_now)} icon="live" tone="danger" />
            <Stat label="Duraklatılan" value={numberLabel(s.paused_now)} icon="clock" tone="warning" />
            <Stat label="Çevrimiçi" value={numberLabel(s.online_now)} icon="user" tone="accent" />
            <Stat label="Bugün tamamlayan" value={numberLabel(s.completed_today)} icon="check" tone="success" />
            <Stat label="Bugün eksik" value={numberLabel(s.incomplete_today)} icon="alert" tone="warning" />
            <Stat label="Başlamayan" value={numberLabel(s.not_started_today)} icon="clock" />
            <Stat label="Askıda" value={numberLabel(s.suspended_now)} icon="alert" tone="danger" />
            <Stat label="Toplam üretici" value={numberLabel(s.total_creators)} icon="users" hint={`${numberLabel(s.active_creators)} aktif`} />
          </div>

          <div className="stats-grid">
            <Stat label="Bugünkü canlı süre" value={durationClock(s.today_seconds_total)} icon="clock" tone="primary" />
            <Stat label="Aralıktaki canlı süre" value={durationClock(s.range_seconds_total)} icon="clock" />
            <Stat label="Bu ayki canlı süre" value={durationClock(s.month_seconds_total)} icon="clock" />
            <Stat label="Bugünkü doğrulanmış net" value={money(s.today_net_minor, currency)} icon="card" tone="success" />
            <Stat label="Bu ayki doğrulanmış net" value={money(s.month_net_minor, currency)} icon="card" tone="success" />
            <Stat label="Bugünkü ajans payı" value={money(s.today_agency_commission_minor, currency)} icon="bank" tone="accent" />
            <Stat label="Bu ayki ajans payı" value={money(s.month_agency_commission_minor, currency)} icon="bank" tone="accent" />
          </div>

          <div className="section-title">
            <h2>Üreticiler ({numberLabel(total)})</h2>
            <span className="muted-sm">Gösterilen: {rows.length}</span>
          </div>

          {rows.length === 0 ? (
            <Card>
              <Empty icon="live" title="Bu filtreye uyan üretici yok." body="Tarih aralığını veya durum filtresini değiştirin." />
            </Card>
          ) : (
            <div className="live-grid">
              {rows.map((row) => (
                <CreatorCard
                  key={row.creator_user_id}
                  row={row}
                  currency={currency}
                  elapsed={elapsed}
                  onBreakdown={() => setBreakdownRow(row)}
                />
              ))}
            </div>
          )}

          {rows.length < total && (
            <div className="center">
              <Button variant="soft" loading={monitor.loading} onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                Daha fazla yükle ({rows.length}/{total})
              </Button>
            </div>
          )}
        </>
      )}

      <BreakdownModal
        agencyId={agencyId}
        row={breakdownRow}
        bounds={bounds}
        onClose={() => setBreakdownRow(null)}
      />
    </div>
  );
}
