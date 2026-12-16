import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fCoins, fDate, fMin, fNum, fText, ListRow, RefreshPill, TonePill, type FinanceTabProps } from './common';
import { liveFilters } from './filters';
import { EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, SectionCard, SectionTitle, StatGrid, StatTile } from '@/features/admin/ui';
import { supabase } from '@/services/supabase';

type ConnStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

const EVENT_LABEL: Record<string, string> = {
  coin_purchase: 'Coin satın alma',
  coin_bonus: 'Bonus coin',
  coin_spend_call: 'Görüşme coin harcaması',
  coin_spend_gift: 'Hediye coin harcaması',
  coin_spend_frame: 'Çerçeve coin harcaması',
  coin_spend_private_photo: 'Özel fotoğraf harcaması',
  coin_call_voice_spend: 'Sesli görüşme coin harcaması',
  coin_earned_private_photo: 'Özel fotoğraf kazancı',
  coin_refund: 'Coin iadesi',
  coin_admin_adjustment: 'Yönetici coin düzeltmesi',
  coin_task_reward: 'Görev ödülü',
  coin_referral_reward: 'Davet ödülü',
  coin_welcome_bonus: 'Hoş geldin bonusu',
  coin_identity_reward: 'Kimlik doğrulama ödülü',
  coin_star_reward: 'Yıldız ödülü',
  payment_created: 'Ödeme oluşturuldu',
  payment_paid: 'Ödeme başarılı',
  payment_success: 'Ödeme başarılı',
  payment_failed: 'Ödeme başarısız',
  payment_refunded: 'Ödeme iade edildi',
  payment_updated: 'Ödeme güncellendi',
  refund_recorded: 'İade kaydedildi',
  payment_fee_recorded: 'Ödeme kesintisi kaydedildi',
  call_started: 'Görüşme başladı',
  call_answered: 'Görüşme yanıtlandı',
  call_ended: 'Görüşme sona erdi',
  call_settled: 'Görüşme hesaplandı',
  platform_commission: 'Platform komisyonu',
  creator_earning: 'Üretici kazancı',
  gift_sent: 'Hediye gönderildi',
  private_photo_purchase: 'Özel fotoğraf satışı',
  agency_commission: 'Ajans komisyonu',
  agency_payout_requested: 'Ajans ödeme talebi',
  agency_payout_paid: 'Ajans ödemesi yapıldı',
  agency_payout_failed: 'Ajans ödemesi başarısız',
  agency_payout_updated: 'Ajans ödemesi güncellendi',
  withdrawal_requested: 'Para çekme talebi',
  withdrawal_completed: 'Para çekme tamamlandı',
  withdrawal_failed: 'Para çekme başarısız',
  withdrawal_updated: 'Para çekme güncellendi',
  subscription_event: 'Abonelik',
};

function eventTone(type: string): 'success' | 'danger' | 'warning' | 'accent' | 'neutral' {
  if (type.includes('fail') || type.includes('refund') || type.includes('reversal')) return 'danger';
  if (type.includes('commission') || type.includes('spend') || type.includes('call')) return 'accent';
  if (type.includes('purchase') || type.includes('success') || type.includes('completed')) return 'success';
  return 'neutral';
}

export function LiveTab({ state }: FinanceTabProps) {
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [lastSignalAt, setLastSignalAt] = useState<string | null>(null);
  const [signalCount, setSignalCount] = useState(0);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = JSON.stringify(state);

  const query = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_live_snapshot', {
          p_timezone: state.timezone,
          p_after_id: null,
          p_limit: 50,
          p_filters: liveFilters(state),
        }),
      [key],
    ),
  );

  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  });

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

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
        .channel(`finance-live-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'finance_events' },
          () => {
            if (!active) return;
            setLastSignalAt(new Date().toISOString());
            setSignalCount((c) => c + 1);
            reloadRef.current();
          },
        )
        .subscribe((subStatus) => {
          if (!active) return;
          if (subStatus === 'SUBSCRIBED') {
            setStatus('live');
            reloadRef.current();
          } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
            setStatus('reconnecting');
            if (retryRef.current) clearTimeout(retryRef.current);
            retryRef.current = setTimeout(() => {
              if (active) connect();
            }, 5000);
          }
        });
    };

    connect();
    return () => {
      active = false;
      if (retryRef.current) clearTimeout(retryRef.current);
      cleanupChannel();
    };
  }, [state.timezone]);

  if (query.loading && !query.data) return <LoadingBlock label="Canlı akış yükleniyor…" />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  if (!query.data) return null;

  const data = query.data;
  const events = (data.events ?? []) as Rec[];
  const costStatus = String(data.today_cost_status ?? '');
  const missingCost = costStatus === 'missing_cost' || costStatus === 'incomplete';
  const estimatedCost = !missingCost && (costStatus === 'estimated_cost' || costStatus === 'estimated');
  const netPaymentValue = missingCost
    ? 'Eksik maliyet bilgisi'
    : estimatedCost
      ? `Tahmini: ${fMin(data.today_estimated_net_payment_revenue_minor ?? data.today_net_payment_revenue_minor)}`
      : fMin(data.today_net_payment_revenue_minor);
  const platformNetValue = missingCost
    ? 'Eksik maliyet bilgisi'
    : estimatedCost
      ? `Tahmini: ${fMin(data.today_estimated_platform_net_earnings_minor ?? data.today_platform_net_earnings_minor)}`
      : fMin(data.today_platform_net_earnings_minor);
  const connLabel =
    status === 'live' ? 'Canlı bağlantı aktif' : status === 'connecting' ? 'Bağlanıyor…' : status === 'reconnecting' ? 'Yeniden bağlanıyor…' : 'Bağlantı yok';

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <TonePill label={connLabel} tone={status === 'live' ? 'success' : status === 'connecting' || status === 'reconnecting' ? 'warning' : 'danger'} />
        <RefreshPill onPress={query.reload} loading={query.loading} />
      </View>

      <InfoBanner>
        Canlı akış Supabase Realtime (finance_events INSERT) üzerinden çalışır; kopan bağlantı otomatik yeniden kurulur. Veri yoksa sahte olay gösterilmez.
        Son sinyal: {lastSignalAt ? fDate(lastSignalAt) : '—'} · Bu oturumda {signalCount} canlı olay.
      </InfoBanner>

      <SectionTitle>Bugünkü durum</SectionTitle>
      {missingCost || estimatedCost ? (
        <InfoBanner tone="warning">
          {missingCost
            ? 'Bugünün bazı ödemelerinde sağlayıcı kesintisi kayıtlı değil. Net ödeme geliri ve net kazanç kesinleşmedi; 9 Ödeme/İade bölümündeki Ücret Kayıtları’ndan gerçek kesinti veya ücret şeması eklenebilir.'
            : 'Bugünün net tutarları ücret şemasından tahmin ediliyor; gerçekleşmiş net gelir/kazanç değildir.'}
        </InfoBanner>
      ) : null}
      <StatGrid>
        <StatTile label="Bugünkü gelir (nakit)" value={fMin(data.today_revenue_minor)} hint="Başarılı ödeme tahsilatı" tone="accent" />
        <StatTile label="Bugünkü coin tüketim geliri" value={fMin(data.today_platform_coin_revenue_minor)} />
        <StatTile
          label="Bugünkü net ödeme geliri"
          value={netPaymentValue}
          hint={estimatedCost ? 'Ücret şeması tahmini — gerçekleşmiş değil' : missingCost ? 'Ücret kaydı eksik' : undefined}
          tone={missingCost ? 'danger' : estimatedCost ? 'accent' : 'success'}
        />
        <StatTile
          label="Bugünkü platform net kazancı"
          value={platformNetValue}
          hint={estimatedCost ? 'Ücret şeması tahmini — gerçekleşmiş değil' : missingCost ? 'Ücret kaydı eksik' : undefined}
          tone={missingCost ? 'danger' : estimatedCost ? 'accent' : 'default'}
        />
        <StatTile label="Bugünkü işlem sayısı" value={fNum(data.today_event_count)} />
        <StatTile label="Bekleyen inceleme" value={fNum(data.pending_review_count)} tone={Number(data.pending_review_count ?? 0) > 0 ? 'danger' : 'default'} />
        <StatTile label="Son işlem zamanı" value={data.last_transaction_at ? fDate(data.last_transaction_at) : '—'} hint={`Sunucu saati: ${fDate(data.server_now)}`} />
        <StatTile label="Bugünkü başarılı ödeme" value={fNum(data.today_paid_payment_count)} />
      </StatGrid>

      <SectionTitle>Son finansal olaylar</SectionTitle>
      <SectionCard>
        <AppText variant="small" color={colors.textSecondary}>
          {data.today_date ? `${data.today_date} · ${fText(data.timezone)}` : ''} · En son olay: {data.last_event_at ? fDate(data.last_event_at) : '—'}
        </AppText>
        {events.length === 0 ? <EmptyBlock title="Canlı olay yok" hint="Seçilen filtrelerde gerçek finansal olay bulunmuyor." /> : null}
        {events.map((event) => {
          const type = fText(event.event_type);
          const amount = event.amount_minor !== null && event.amount_minor !== undefined ? fMin(event.amount_minor, fText(event.currency ?? 'USD')) : null;
          const coin = event.coin_delta !== null && event.coin_delta !== undefined ? `${Number(event.coin_delta) > 0 ? '+' : ''}${fCoins(event.coin_delta)}` : null;
          return (
            <ListRow
              key={String(event.id)}
              title={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <TonePill label={EVENT_LABEL[type] ?? type} tone={eventTone(type)} />
                  <AppText variant="small" color={colors.muted}>
                    {fDate(event.created_at)}
                  </AppText>
                </View>
              }
              subtitle={`${event.user_name ? `@${event.user_name}` : event.user_id ? String(event.user_id).slice(0, 8) : 'Sistem'}${event.counterparty_name ? ` → @${event.counterparty_name}` : ''}${event.title ? ` · ${event.title}` : ''}${event.status ? ` · ${event.status}` : ''}`}
              right={amount ?? coin ?? '—'}
              rightSub={event.commission_minor ? `Komisyon: ${fMin(event.commission_minor)}` : event.agency_commission_minor ? `Ajans: ${fMin(event.agency_commission_minor)}` : undefined}
            />
          );
        })}
      </SectionCard>
    </View>
  );
}
