import { useCallback, useEffect, useRef, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { Card, ErrorBox, IconButton, Loading, Note, Badge } from '../../components/ui';
import { formatTimeInTz, useFinanceFilters } from './filters';
import { money, num, dt, DataTable, StatusBadge, Tiles, logFinanceAction } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const EVENT_TYPES: { value: string; label: string }[] = [
  { value: 'coin_purchase', label: 'Coin satın alma' },
  { value: 'payment_created', label: 'Ödeme oluşturuldu' },
  { value: 'payment_paid', label: 'Ödeme başarılı' },
  { value: 'payment_failed', label: 'Ödeme başarısız' },
  { value: 'payment_refunded', label: 'Ödeme iade edildi' },
  { value: 'payment_updated', label: 'Ödeme güncellendi' },
  { value: 'refund_recorded', label: 'İade kaydedildi' },
  { value: 'payment_fee_recorded', label: 'Ödeme kesintisi kaydedildi' },
  { value: 'coin_bonus', label: 'Bonus coin' },
  { value: 'coin_spend_call', label: 'Görüşme coin harcaması' },
  { value: 'coin_spend_gift', label: 'Hediye coin harcaması' },
  { value: 'coin_spend_frame', label: 'Çerçeve coin harcaması' },
  { value: 'coin_spend_private_photo', label: 'Özel fotoğraf coin harcaması' },
  { value: 'coin_call_voice_spend', label: 'Sesli görüşme coin harcaması' },
  { value: 'coin_earned_private_photo', label: 'Özel fotoğraf satış kazancı' },
  { value: 'coin_refund', label: 'Coin iadesi' },
  { value: 'coin_admin_adjustment', label: 'Yönetici coin düzeltmesi' },
  { value: 'coin_task_reward', label: 'Görev ödülü' },
  { value: 'coin_referral_reward', label: 'Davet ödülü' },
  { value: 'coin_welcome_bonus', label: 'Hoş geldin bonusu' },
  { value: 'coin_identity_reward', label: 'Kimlik doğrulama ödülü' },
  { value: 'coin_star_reward', label: 'Yıldız ödülü' },
  { value: 'payment_success', label: 'Ödeme başarılı' },
  { value: 'call_started', label: 'Görüşme başladı' },
  { value: 'call_answered', label: 'Görüşme cevaplandı' },
  { value: 'call_ended', label: 'Görüşme bitti' },
  { value: 'call_settled', label: 'Görüşme faturalandı' },
  { value: 'platform_commission', label: 'Platform komisyonu' },
  { value: 'creator_earning', label: 'Üretici kazancı' },
  { value: 'gift_sent', label: 'Hediye gönderildi' },
  { value: 'private_photo_purchase', label: 'Özel fotoğraf satışı' },
  { value: 'agency_commission', label: 'Ajans komisyonu' },
  { value: 'withdrawal_requested', label: 'Para çekme talebi' },
  { value: 'withdrawal_completed', label: 'Para çekme tamamlandı' },
  { value: 'withdrawal_failed', label: 'Para çekme başarısız' },
  { value: 'withdrawal_updated', label: 'Para çekme güncellendi' },
  { value: 'agency_payout_requested', label: 'Ajans ödeme talebi' },
  { value: 'agency_payout_paid', label: 'Ajans ödemesi yapıldı' },
  { value: 'agency_payout_failed', label: 'Ajans ödemesi başarısız' },
  { value: 'agency_payout_updated', label: 'Ajans ödemesi güncellendi' },
  { value: 'subscription_event', label: 'VIP abonelik' },
];

const EVENT_LABEL: Record<string, string> = Object.fromEntries(EVENT_TYPES.map((e) => [e.value, e.label]));

type ConnStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export function LiveSection({}: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [events, setEvents] = useState<Rec[]>([]);
  const [meta, setMeta] = useState<Rec | null>(null);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [eventType, setEventType] = useState('');
  const [severity, setSeverity] = useState('');
  const lastIdRef = useRef<number | null>(null);
  const filtersRef = useRef<Record<string, unknown>>({});
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const retryRef = useRef<number | null>(null);
  const aliveRef = useRef(true);

  const buildFilters = useCallback(() => {
    const extra: Record<string, unknown> = {
      from: state.from,
      to: state.to,
    };
    if (hFrom !== null) extra.hour_from = hFrom;
    if (hTo !== null) extra.hour_to = hTo;
    if (eventType) extra.event_type = eventType;
    if (severity) extra.severity = severity;
    return filtersFor(extra);
  }, [filtersFor, eventType, severity, state.from, state.to, hFrom, hTo]);

  const fetchSnapshot = useCallback(
    async (afterId: number | null, mode: 'replace' | 'merge') => {
      const snap = await rpc<Rec>('finance_live_snapshot', {
        p_timezone: state.timezone,
        p_after_id: afterId,
        p_limit: 60,
        p_filters: filtersRef.current,
      });
      const fetched = (snap.events ?? []) as Rec[];
      setMeta(snap);
      if (mode === 'replace') {
        setEvents(fetched);
        lastIdRef.current = fetched.reduce((max, e) => Math.max(max, Number(e.id) || 0), Number(snap.max_event_id) || 0) || null;
      } else {
        setEvents((prev) => {
          const seen = new Set(prev.map((e) => String(e.id)));
          const fresh = fetched.filter((e) => !seen.has(String(e.id)));
          if (fresh.length === 0) return prev;
          return [...fresh.reverse(), ...prev].slice(0, 300);
        });
        if (snap.max_event_id) lastIdRef.current = Math.max(lastIdRef.current ?? 0, Number(snap.max_event_id));
      }
      setLastUpdate(new Date());
      setError(null);
    },
    [state.timezone],
  );

  // event filter change → full refresh
  useEffect(() => {
    filtersRef.current = buildFilters();
    let cancelled = false;
    setInitialLoading(true);
    fetchSnapshot(null, 'replace')
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [buildFilters, fetchSnapshot]);

  // realtime subscription with auto-reconnect
  useEffect(() => {
    aliveRef.current = true;
    let retryTimer: number | null = null;

    const cleanupChannel = () => {
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };

    const connect = () => {
      if (!aliveRef.current) return;
      cleanupChannel();
      setStatus((prev) => (prev === 'live' ? 'reconnecting' : prev === 'connecting' ? 'connecting' : 'reconnecting'));
      const channel = supabase
        .channel(`finance-events-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'finance_events' },
          (payload) => {
            const row = payload.new as Rec;
            const id = Number(row?.id);
            if (!Number.isFinite(id)) return;
            if (lastIdRef.current !== null && id <= lastIdRef.current) return;
            // fetch missed/new events with current filters
            void fetchSnapshot(lastIdRef.current ?? id - 1, 'merge').catch(() => undefined);
          },
        )
        .subscribe((subStatus) => {
          if (!aliveRef.current) return;
          if (subStatus === 'SUBSCRIBED') {
            setStatus('live');
            // catch up on anything missed while disconnected
            void fetchSnapshot(lastIdRef.current, 'merge').catch(() => undefined);
          } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
            setStatus(navigator.onLine === false ? 'offline' : 'reconnecting');
            cleanupChannel();
            if (retryTimer) window.clearTimeout(retryTimer);
            retryTimer = window.setTimeout(() => connect(), 5000);
          }
        });
      channelRef.current = channel;
    };

    connect();

    const onOnline = () => {
      setStatus('reconnecting');
      connect();
    };
    const onOffline = () => setStatus('offline');
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchSnapshot(lastIdRef.current, 'merge').catch(() => undefined);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      aliveRef.current = false;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (retryRef.current) window.clearTimeout(retryRef.current);
      cleanupChannel();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchSnapshot]);

  useEffect(() => {
    logFinanceAction('view_section', 'finance_center', null, { section: 'live' });
  }, []);

  const statusMeta: Record<ConnStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'blue' }> = {
    connecting: { label: 'Bağlanıyor…', tone: 'blue' },
    live: { label: 'Canlı bağlantı aktif', tone: 'green' },
    reconnecting: { label: 'Yeniden bağlanıyor…', tone: 'amber' },
    offline: { label: 'Bağlantı yok — çevrimdışı', tone: 'red' },
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="row wrap gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="row gap" style={{ alignItems: 'center' }}>
          <Badge tone={statusMeta[status].tone}>{statusMeta[status].label}</Badge>
          <span className="muted" style={{ fontSize: 12 }}>
            Son güncelleme: {lastUpdate ? formatTimeInTz(lastUpdate.toISOString(), state.timezone) : '—'}
          </span>
        </div>
        <div className="row gap" style={{ alignItems: 'center' }}>
          <label className="inline-field">
            <span>Olay türü</span>
            <select value={eventType} onChange={(e) => setEventType(e.target.value)}>
              <option value="">Tümü</option>
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-field">
            <span>Önem</span>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="">Tümü</option>
              <option value="success">Başarılı</option>
              <option value="info">Bilgi</option>
              <option value="warning">Uyarı</option>
              <option value="critical">Kritik</option>
            </select>
          </label>
          <IconButton
            icon="refresh"
            label="Yenile"
            size="sm"
            tone="outline"
            onClick={() => {
              void fetchSnapshot(null, 'replace').catch((err) => setError(err instanceof Error ? err : new Error(String(err))));
            }}
          />
        </div>
      </div>

      <Note tone={status === 'live' ? 'info' : 'warning'} icon="info" title="Canlı finansal akış">
        Ödeme, iade, coin yükleme/harcama, görüşme, komisyon, ajans ve ödeme olayları Supabase Realtime ile
        <strong> finance_events</strong> tablosundan dinlenir. Bağlantı koptuğunda otomatik yeniden bağlanılır ve
        kaçırılan olaylar son olay kimliğinden itibaren yakalanır. Canlı veri yoksa aşağıda olay gösterilmez.
      </Note>

      {error && <ErrorBox error={error} onRetry={() => void fetchSnapshot(null, 'replace').catch(() => undefined)} />}
      {initialLoading && !meta && <Loading label="Canlı akış hazırlanıyor…" />}

      {meta && (
        <Tiles
          items={[
            { label: "Bugünkü işlem sayısı (olay)", value: num(meta.today_event_count), hint: `${meta.today_date} · ${meta.timezone}` },
            { label: 'Bekleyen incelemeler', value: num(meta.pending_review_count), hint: 'Çekim + coin yüklenmemiş ödeme + bekleyen komisyon', tone: Number(meta.pending_review_count) > 0 ? 'warning' : 'default' },
            { label: "Bugünkü brüt gelir", value: money(meta.today_revenue_minor), hint: `${num(meta.today_paid_payment_count)} başarılı ödeme`, tone: 'accent' },
            { label: "Bugünkü coin tüketim geliri", value: money(meta.today_platform_coin_revenue_minor), hint: 'Gerçekleşmiş komisyon/hediye/çerçeve/fotoğraf payı' },
            (() => {
              const costStatus = String(meta.today_cost_status ?? '');
              const missingCost = costStatus === 'missing_cost' || costStatus === 'incomplete';
              const estimatedCost = !missingCost && (costStatus === 'estimated_cost' || costStatus === 'estimated');
              const value = missingCost
                ? 'Eksik maliyet bilgisi'
                : estimatedCost
                  ? `Tahmini: ${money(meta.today_estimated_platform_net_earnings_minor ?? meta.today_platform_net_earnings_minor)}`
                  : money(meta.today_platform_net_earnings_minor);
              const hint = missingCost
                ? `Sağlayıcı kesintisi eksik · ${costStatus}`
                : estimatedCost
                  ? 'Ücret şeması tahmini — gerçekleşmiş değil'
                  : `Durum: ${costStatus || '—'}`;
              return { label: "Bugünkü platform net kazancı", value, hint, tone: missingCost ? 'warning' : estimatedCost ? 'warning' : 'positive' };
            })(),
            { label: 'Son olay zamanı', value: dt(meta.last_event_at), hint: `Son finansal işlem: ${dt(meta.last_transaction_at)}` },
            { label: 'En son olay ID', value: num(meta.max_event_id), hint: 'Realtime catch-up referansı' },
          ]}
        />
      )}

      <Card
        title={`Canlı işlem akışı (${num(events.length)})`}
        subtitle="En yeni olaylar üstte. Filtreler birleşik filtre panelindeki kullanıcı, ülke, platform ve para birimi ile birlikte uygulanır."
      >
        {events.length === 0 && !initialLoading ? (
          <div className="empty">
            <div className="empty-mark">∅</div>
            <strong>Henüz canlı işlem yok</strong>
            <span>Bu filtrelerle eşleşen finansal olay bulunmuyor. Yeni ödeme, iade, coin veya görüşme olayları gerçekleştiğinde burada anında görünür.</span>
          </div>
        ) : (
          <DataTable
            rows={events}
            rowKey={(row) => String(row.id)}
            columns={[
              {
                key: 'time',
                label: 'Zaman',
                render: (r) => (
                  <div>
                    <strong>{formatTimeInTz(r.created_at, state.timezone)}</strong>
                    <div className="muted" style={{ fontSize: 11 }}>{r.created_at ? new Date(r.created_at).toLocaleDateString('tr-TR') : ''} · #{r.id}</div>
                  </div>
                ),
              },
              {
                key: 'type',
                label: 'Olay',
                render: (r) => (
                  <div>
                    <StatusBadge status={r.severity} label={r.severity === 'success' ? 'Başarılı' : r.severity === 'warning' ? 'Uyarı' : r.severity === 'critical' ? 'Kritik' : r.severity === 'info' ? 'Bilgi' : String(r.severity)} />
                    <div style={{ fontSize: 11.5, marginTop: 3 }}>{EVENT_LABEL[r.event_type] ?? r.event_type}</div>
                  </div>
                ),
              },
              { key: 'title', label: 'Başlık', render: (r) => <span>{r.title ?? '—'}</span> },
              {
                key: 'user',
                label: 'Kullanıcı',
                render: (r) => (
                  <div>
                    <div>@{r.user_name ?? '—'}</div>
                    {r.counterparty_name && <div className="muted" style={{ fontSize: 11 }}>Karşı taraf: @{r.counterparty_name}</div>}
                  </div>
                ),
              },
              { key: 'amount', label: 'Tutar / Coin', align: 'right', render: (r) => (
                <div>
                  {r.amount_minor !== null && r.amount_minor !== undefined && <div>{money(r.amount_minor, r.currency ?? 'USD')}</div>}
                  {r.coin_delta !== null && r.coin_delta !== undefined && <div className="muted" style={{ fontSize: 11 }}>{Number(r.coin_delta) > 0 ? '+' : ''}{num(r.coin_delta)} coin</div>}
                  {r.commission_minor !== null && r.commission_minor !== undefined && <div className="muted" style={{ fontSize: 11 }}>Komisyon: {money(r.commission_minor, r.currency ?? 'USD')}</div>}
                </div>
              ) },
              { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'ref', label: 'Referans', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.ref_type ?? '—'}{r.ref_id ? `: ${String(r.ref_id).slice(0, 14)}…` : ''}</span> },
            ]}
          />
        )}
      </Card>
    </div>
  );
}
