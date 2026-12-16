import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fChange, fDate, fMin, fNum, fText, ListRow, RefreshPill, rpcRange, TonePill, type FinanceTabProps } from './common';
import { addMonthKey, lastDaysRangeFrom, monthLabel, monthRangeFor, todayInTz, type FinanceDrillOptions, type FinanceSectionKey } from './filters';
import { EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];
type CardTone = 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

function tonePalette(tone: CardTone): { fg: string; bg: string } {
  switch (tone) {
    case 'accent':
      return { fg: colors.accent, bg: colors.accentSoft };
    case 'success':
      return { fg: colors.success, bg: colors.successSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'danger':
      return { fg: colors.danger, bg: colors.dangerSoft };
    default:
      return { fg: colors.textSecondary, bg: colors.surfaceStrong };
  }
}

interface CardMeta {
  icon: IconName;
  tone: CardTone;
  what: string;
  how?: string;
  caution?: string;
}

const CARD_META: Record<string, CardMeta> = {
  total_gross_revenue: {
    icon: 'cash-outline',
    tone: 'accent',
    what: 'Seçili dönemde başarıyla tahsil edilen (paid) gerçek ödeme tutarıdır. Coin paketi satışlarının sağlayıcıdan tahsil edilen nakit karşılığıdır.',
    how: 'A · Brüt ödeme geliri = dönemdeki başarılı ödemelerin toplam tutarı.',
    caution: 'Aynı coinlerin sonradan harcanması bu tutara ikinci kez eklenmez; coin harcaması ayrı bir tüketim geliri ölçüsüdür.',
  },
  total_net_platform_revenue: {
    icon: 'analytics-outline',
    tone: 'success',
    what: 'Platformun gerçekleşen net kazancıdır (G): coin tüketim gelirleri + abonelik gelirleri − ajans komisyonu − ödeme maliyetleri.',
    how: 'G = E (görüşme komisyonu) + hediye + çerçeve + özel fotoğraf komisyonu + diğer coin gelirleri + abonelik − F (ajans komisyonu) − C (ödeme maliyetleri). Coin satış nakdi bu toplama tekrar eklenmez.',
    caution: 'Ödeme maliyet kayıtları eksikse veya maliyet şeması tahminine dayanıyorsa net kazanç gerçekleşmiş sayılmaz; tahmini değer ayrıca ve "gerçekleşmiş değil" etiketiyle gösterilir.',
  },
  today_revenue: {
    icon: 'today-outline',
    tone: 'accent',
    what: 'Bugün (seçili saat dilimine göre yerel gün) tahsil edilen brüt ödeme geliridir.',
    how: 'Brüt ödeme geliriyle aynı tanım; yalnızca bugünkü pencerede hesaplanır. Önceki gün ile karşılaştırılır.',
  },
  yesterday_revenue: {
    icon: 'time-outline',
    tone: 'neutral',
    what: 'Dün tahsil edilen brüt ödeme geliridir.',
    how: 'Brüt ödeme geliriyle aynı tanım; dünkü tam gün penceresinde hesaplanır. Önceki gün ile karşılaştırılır.',
  },
  week_revenue: {
    icon: 'calendar-outline',
    tone: 'neutral',
    what: 'Pazartesiden bugüne kadar tahsil edilen brüt ödeme geliridir.',
    how: 'Hafta başından bugüne olan brüt ödeme geliri; önceki haftanın aynı gün aralığıyla karşılaştırılır.',
  },
  month_revenue: {
    icon: 'calendar-number-outline',
    tone: 'neutral',
    what: 'Ay başından bugüne kadar tahsil edilen brüt ödeme geliridir.',
    how: 'Ayın 1\'inden bugüne olan brüt ödeme geliri; önceki ayın aynı gün aralığıyla karşılaştırılır.',
  },
  coin_sales_revenue: {
    icon: 'wallet-outline',
    tone: 'accent',
    what: 'Coin paketi satışlarından tahsil edilen nakit tutardır (A).',
    how: 'Başarılı coin paketi ödemelerinin toplamı. Coin harcamaları ayrı ölçülür.',
  },
  call_commission_revenue: {
    icon: 'videocam-outline',
    tone: 'accent',
    what: 'Görüşmelerden tahakkuk eden platform komisyonudur (E).',
    how: 'commission_ledger üzerinde "accrued" durumdaki komisyon tutarlarının toplamı; yapılandırma bekleyen kayıtlar dahil değildir.',
  },
  total_refunds: {
    icon: 'return-down-back-outline',
    tone: 'neutral',
    what: 'Dönemde kaydedilen ödeme iadelerinin toplamıdır (B).',
    how: 'payment_refunds tablosundaki dönem içi iade kayıtlarının toplamı.',
  },
  payment_provider_fees: {
    icon: 'card-outline',
    tone: 'warning',
    what: 'Ödeme sağlayıcı kesintileridir (C): gerçek ücret kayıtları ile maliyet şemasından hesaplanan tahminlerin toplamı.',
    how: 'C = gerçek ücret kayıtları + ücret şeması tahminleri.',
    caution: 'Eksik ücret kaydı varsa net ödeme geliri ve platform net kazancı kesinleşmez; bu tutar tahmini kısım içerir.',
  },
  agency_commissions: {
    icon: 'briefcase-outline',
    tone: 'neutral',
    what: 'Ajans komisyon defterindeki gerçekleşmiş ajans komisyonlarıdır (F).',
    how: 'agency_commission_ledger kayıtlarından iptal/red edilenler hariç toplam.',
  },
  pending_payments: {
    icon: 'hourglass-outline',
    tone: 'warning',
    what: 'Şu anda bekleyen, incelenen, onaylı veya işlemde olan para çekme taleplerinin toplam tutarıdır.',
    how: 'withdrawal_requests tablosundaki açık taleplerin toplamı.',
    caution: 'Bu kart seçili dönem filtresinden bağımsızdır; anlık güncel durumu gösterir. Platform geliri değil, ödenecek yükümlülüktür.',
  },
  completed_payments: {
    icon: 'checkmark-done-outline',
    tone: 'success',
    what: 'Dönem içinde tamamlanan para çekme ödemelerinin toplamıdır.',
    how: 'withdrawal_requests üzerinde "completed" durumdaki taleplerin dönem içi toplamı.',
  },
  active_paying_users: {
    icon: 'people-outline',
    tone: 'neutral',
    what: 'Dönemde en az bir başarılı ödeme yapan tekil kullanıcı sayısıdır.',
    how: 'Başarılı (paid) ödemesi olan farklı kullanıcı sayısı.',
  },
  avg_user_spend: {
    icon: 'calculator-outline',
    tone: 'neutral',
    what: 'Dönemdeki ortalama kullanıcı harcamasıdır.',
    how: 'Brüt ödeme geliri ÷ aktif ödeme yapan kullanıcı sayısı.',
  },
};

const DRILL_TARGET: Record<string, { tab: FinanceSectionKey; label: string }> = {
  purchases: { tab: 'purchases', label: 'Coin Satış' },
  revenue: { tab: 'income', label: 'Gelir Analizi' },
  calls: { tab: 'calls', label: 'Görüşme Merkezi' },
  refunds: { tab: 'payments', label: 'Ödeme / İade' },
  agencies: { tab: 'agencies', label: 'Ajans' },
  users: { tab: 'users', label: 'Kullanıcı' },
  coin_spending: { tab: 'spending', label: 'Coin Harcama' },
};

const STATUS_LABEL: Record<string, string> = {
  ok: 'Gerçekleşmiş',
  realized: 'Gerçekleşmiş',
  complete: 'Tam (gerçek maliyet kayıtlı)',
  missing_cost: 'Eksik maliyet bilgisi — kesinleşmedi',
  incomplete: 'Eksik maliyet bilgisi — kesinleşmedi',
  estimated_cost: 'Tahmini (maliyet şeması) — kesinleşmedi',
  estimated: 'Tahmini (maliyet şeması) — kesinleşmedi',
  pending: 'Bekleyen işlem var',
};

function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? (status || '—');
}

function cardStatusInfo(status: string): { label: string; tone: CardTone } | null {
  if (!status || status === 'ok' || status === 'realized' || status === 'complete') return null;
  if (status === 'missing_cost' || status === 'incomplete') return { label: 'Eksik maliyet', tone: 'warning' };
  if (status === 'estimated_cost' || status === 'estimated') return { label: 'Tahmini', tone: 'warning' };
  if (status === 'pending') return { label: 'Bekleyen var', tone: 'warning' };
  return { label: status, tone: 'neutral' };
}

interface CardDisplay {
  display: string;
  valueTone: 'text' | 'warning' | 'muted';
  warningText: string | null;
  hasValue: boolean;
}

function cardDisplay(card: Rec): CardDisplay {
  const isMoney = card.unit !== 'number';
  const status = String(card.status ?? '');
  const hasValue = card.value !== null && card.value !== undefined;
  const hasEst = card.estimated_value !== null && card.estimated_value !== undefined;
  const fmt = (v: unknown) => (isMoney ? fMin(v) : fNum(v));
  const est = hasEst ? fmt(card.estimated_value) : null;

  if (hasValue) {
    let warningText: string | null = null;
    if (status === 'missing_cost' || status === 'incomplete') {
      warningText = est ? `Tahmini kısım: ${est} (gerçekleşmiş değil)` : 'Bazı maliyet kayıtları eksik';
    } else if (status === 'estimated_cost' || status === 'estimated') {
      warningText = est ? `Tahmini kısım: ${est} (maliyet şeması)` : 'Maliyet şeması tahmini';
    }
    return { display: fmt(card.value), valueTone: 'text', warningText, hasValue: true };
  }
  if (status === 'missing_cost' || status === 'incomplete') {
    return {
      display: 'Eksik maliyet bilgisi',
      valueTone: 'warning',
      warningText: est ? `Tahmini: ${est} (gerçekleşmiş değil)` : null,
      hasValue: false,
    };
  }
  if (hasEst && est) {
    return { display: est, valueTone: 'warning', warningText: 'Kesinleşmedi · tahmini değer', hasValue: false };
  }
  return { display: '—', valueTone: 'muted', warningText: null, hasValue: false };
}

function ChangePill({ pct }: { pct: unknown }) {
  const text = fChange(pct);
  if (!text) return null;
  const positive = Number(pct) >= 0;
  const palette = positive
    ? { fg: colors.success, bg: colors.successSoft }
    : { fg: colors.danger, bg: colors.dangerSoft };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: palette.bg,
        borderRadius: radius.full,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      <AppText variant="small" color={palette.fg} style={{ fontWeight: '700' }}>
        {positive ? '▲' : '▼'} {text.replace(/^[+-]/, '')}
      </AppText>
    </View>
  );
}

interface OverviewTabProps extends FinanceTabProps {
  onNavigate?: (tab: FinanceSectionKey, options?: FinanceDrillOptions) => void;
}

function summaryMetrics(res: Rec | null | undefined): { txCount: number; amountMinor: number } {
  const breakdown = (res?.breakdown ?? {}) as Rec;
  return {
    txCount: Number(breakdown.tx_count ?? 0),
    amountMinor: Number(breakdown.gross_payments_minor ?? 0),
  };
}

export function OverviewTab({ state, onNavigate }: OverviewTabProps) {
  const [selected, setSelected] = useState<Rec | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const prevCurrentMonthRef = useRef<string | null>(null);
  const currentMonth = today ? today.slice(0, 7) : null;

  useEffect(() => {
    const refresh = () => {
      const next = todayInTz(state.timezone);
      setToday((prev) => (prev === next ? prev : next));
    };
    refresh();
    const timer = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', (event) => {
      if (event === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [state.timezone]);

  useEffect(() => {
    if (!currentMonth) return;
    const previousCurrent = prevCurrentMonthRef.current;
    prevCurrentMonthRef.current = currentMonth;
    setSelectedMonth((prev) => {
      if (prev === null) return currentMonth;
      if (previousCurrent !== null && prev === previousCurrent) return currentMonth;
      return prev;
    });
  }, [currentMonth]);

  const query = useAdminQuery(
    useCallback(() => fcRpc<Rec>('finance_control_overview', rpcRange(state)), [state]),
  );

  const summaryQuery = useAdminQuery(
    useCallback(async () => {
      if (!today || !selectedMonth) return null;
      const base = rpcRange(state);
      const argsFor = (range: { from: string; to: string }) => ({
        ...base,
        p_from: range.from,
        p_to: range.to,
      });
      const [last3, last7, month] = await Promise.all([
        fcRpc<Rec>('finance_control_overview', argsFor(lastDaysRangeFrom(today, 3))),
        fcRpc<Rec>('finance_control_overview', argsFor(lastDaysRangeFrom(today, 7))),
        fcRpc<Rec>('finance_control_overview', argsFor(monthRangeFor(selectedMonth, today))),
      ]);
      return { last3, last7, month };
    }, [today, selectedMonth, state]),
    Boolean(today && selectedMonth),
  );

  if (query.loading && !query.data) return <LoadingBlock label="Finansal özet yükleniyor…" />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  if (!query.data) return null;

  const data = query.data;
  const summaryData = summaryQuery.data;
  const summary3 = summaryMetrics(summaryData?.last3);
  const summary7 = summaryMetrics(summaryData?.last7);
  const summaryMonth = summaryMetrics(summaryData?.month);
  const last3Range = today ? lastDaysRangeFrom(today, 3) : null;
  const last7Range = today ? lastDaysRangeFrom(today, 7) : null;
  const selectedMonthRange = today && selectedMonth ? monthRangeFor(selectedMonth, today) : null;
  const cards = (data.cards ?? []) as Rec[];
  const breakdown = (data.breakdown ?? {}) as Rec;
  const pending = (data.pending_review ?? {}) as Rec;
  const withdrawals = (data.withdrawals ?? {}) as Rec;
  const sources = (data.revenue_sources ?? []) as Rec[];
  const countries = (data.country_breakdown ?? []) as Rec[];
  const platforms = (data.platform_breakdown ?? []) as Rec[];
  const definitions = (data.definitions ?? {}) as Rec;
  const rangeRec = (data.range ?? {}) as Rec;
  const costStatus = String(breakdown.cost_status ?? breakdown.platform_net_status ?? '');
  const feesMissing = Number(breakdown.fees_missing_count ?? 0) > 0;
  const missingCost = feesMissing || costStatus === 'missing_cost' || costStatus === 'incomplete';
  const estimatedCost = !missingCost && (
    costStatus === 'estimated_cost'
    || costStatus === 'estimated'
    || breakdown.platform_net_status === 'estimated_cost'
    || breakdown.platform_net_status === 'estimated'
    || Number(breakdown.fees_estimated_minor ?? 0) > 0
  );

  const selectedKey = selected ? String(selected.key ?? '') : '';
  const selectedMeta = selected ? CARD_META[selectedKey] : undefined;
  const selectedDisplay = selected ? cardDisplay(selected) : null;
  const selectedStatus = selected ? String(selected.status ?? '') : '';
  const selectedStatusInfo = selected ? cardStatusInfo(selectedStatus) : null;
  const selectedChange = selected ? fChange(selected.change_pct) : '';
  const selectedDrill = selected && selected.drill && typeof selected.drill === 'object' ? (selected.drill as Rec) : {};
  const drillTarget = DRILL_TARGET[String(selectedDrill.section ?? '')];
  const drillPreset = typeof selectedDrill.preset === 'string' ? selectedDrill.preset : undefined;
  const selectedIsMoney = selected ? selected.unit !== 'number' : true;
  const fmtAny = (value: unknown) => (selectedIsMoney ? fMin(value) : fNum(value));

  const buildDrillOptions = (): FinanceDrillOptions => {
    const opts: FinanceDrillOptions = {};
    if (drillPreset) opts.preset = drillPreset;
    if (selectedKey === 'pending_payments' || selectedKey === 'completed_payments') {
      opts.subTab = 'withdrawals';
      opts.withdrawalStatus = selectedKey === 'pending_payments' ? 'pending' : 'completed';
      return opts;
    }
    if (selectedKey === 'payment_provider_fees') {
      opts.subTab = 'fees';
      return opts;
    }
    if (typeof selectedDrill.status === 'string' && selectedDrill.status) opts.status = selectedDrill.status;
    if (typeof selectedDrill.txn_type === 'string' && selectedDrill.txn_type) opts.txnType = selectedDrill.txn_type;
    if (typeof selectedDrill.sort === 'string' && selectedDrill.sort) opts.sort = selectedDrill.sort;
    if (typeof selectedDrill.agency_id === 'string' && selectedDrill.agency_id) opts.agencyId = selectedDrill.agency_id;
    if (typeof selectedDrill.user_id === 'string' && selectedDrill.user_id) opts.userId = selectedDrill.user_id;
    if (typeof selectedDrill.country === 'string' && selectedDrill.country) opts.country = selectedDrill.country;
    if (typeof selectedDrill.platform === 'string' && selectedDrill.platform) opts.platform = selectedDrill.platform;
    if (typeof selectedDrill.search === 'string' && selectedDrill.search) opts.search = selectedDrill.search;
    if (typeof selectedDrill.withdrawal_status === 'string' && selectedDrill.withdrawal_status) {
      opts.withdrawalStatus = selectedDrill.withdrawal_status;
    }
    return opts;
  };

  const openSourceDrill = (source: Rec) => {
    if (!onNavigate) return;
    const drill = source.drill && typeof source.drill === 'object' ? (source.drill as Rec) : {};
    const section = String(drill.section ?? '');
    const target = DRILL_TARGET[section];
    if (!target) return;
    const opts: FinanceDrillOptions = {};
    if (typeof drill.preset === 'string' && drill.preset) opts.preset = drill.preset;
    if (typeof drill.status === 'string' && drill.status) opts.status = drill.status;
    if (typeof drill.txn_type === 'string' && drill.txn_type) opts.txnType = drill.txn_type;
    if (typeof drill.platform === 'string' && drill.platform) opts.platform = drill.platform;
    if (typeof drill.sort === 'string' && drill.sort) opts.sort = drill.sort;
    if (typeof drill.agency_id === 'string' && drill.agency_id) opts.agencyId = drill.agency_id;
    onNavigate(target.tab, opts);
  };
  const periodText = `${fDate(rangeRec.from_date ?? state.from)} – ${fDate(rangeRec.to_date ?? state.to)} · ${fText(rangeRec.timezone ?? state.timezone)}`;
  const prevPeriodText = `${fDate(rangeRec.prev_from_date)} – ${fDate(rangeRec.prev_to_date)}`;
  const hourText =
    rangeRec.hour_from !== null && rangeRec.hour_from !== undefined
      ? ` · Saat filtresi: ${fNum(rangeRec.hour_from)}–${fNum(rangeRec.hour_to ?? 23)}`
      : '';

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill
          onPress={() => {
            query.reload();
            summaryQuery.reload();
          }}
          loading={query.loading || summaryQuery.loading}
        />
      </View>

      <SectionCard
        title="Dönem özeti"
        subtitle="Son 3 gün, son 7 gün ve seçili ay için brüt ödeme tutarı (nakit) ve işlem sayısı. Ay değişince güncel ay otomatik olarak sıfırdan başlar."
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Önceki ay"
            disabled={!selectedMonth}
            onPress={() => setSelectedMonth((prev) => (prev ? addMonthKey(prev, -1) : prev))}
            style={({ pressed }) => [
              {
                width: 38,
                height: 38,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed ? { opacity: 0.75 } : null,
              !selectedMonth ? { opacity: 0.4 } : null,
            ]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <AppText variant="caption" style={{ fontWeight: '700' }}>
              {selectedMonth ? monthLabel(selectedMonth) : '—'}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {selectedMonth && currentMonth
                ? selectedMonth === currentMonth
                  ? 'Bu ay · güncel ay otomatik sıfırlanır'
                  : selectedMonth > currentMonth
                    ? 'Gelecek ay'
                    : 'Geçmiş ay'
                : 'Ay yükleniyor…'}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sonraki ay"
            disabled={!selectedMonth}
            onPress={() => setSelectedMonth((prev) => (prev ? addMonthKey(prev, 1) : prev))}
            style={({ pressed }) => [
              {
                width: 38,
                height: 38,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed ? { opacity: 0.75 } : null,
              !selectedMonth ? { opacity: 0.4 } : null,
            ]}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>

        {selectedMonth && currentMonth && selectedMonth !== currentMonth ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bu aya dön"
            onPress={() => setSelectedMonth(currentMonth)}
            style={({ pressed }) => [
              {
                alignSelf: 'center',
                paddingHorizontal: spacing.md,
                paddingVertical: 6,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
              },
              pressed ? { opacity: 0.75 } : null,
            ]}
          >
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
              Bu aya dön
            </AppText>
          </Pressable>
        ) : null}

        {summaryQuery.error ? (
          <ErrorBlock message={summaryQuery.error} onRetry={summaryQuery.reload} />
        ) : summaryQuery.loading && !summaryData ? (
          <LoadingBlock label="Dönem özeti yükleniyor…" />
        ) : (
          <StatGrid>
            <StatTile
              label="Son 3 gün"
              value={fMin(summary3.amountMinor)}
              hint={`${fNum(summary3.txCount)} işlem${last3Range ? ` · ${fDate(last3Range.from)} – ${fDate(last3Range.to)}` : ''}`}
              tone="accent"
            />
            <StatTile
              label="Son 7 gün"
              value={fMin(summary7.amountMinor)}
              hint={`${fNum(summary7.txCount)} işlem${last7Range ? ` · ${fDate(last7Range.from)} – ${fDate(last7Range.to)}` : ''}`}
            />
            <StatTile
              label={
                selectedMonth && currentMonth && selectedMonth === currentMonth
                  ? `Bu ay · ${monthLabel(selectedMonth)}`
                  : selectedMonth
                    ? monthLabel(selectedMonth)
                    : 'Seçili ay'
              }
              value={fMin(summaryMonth.amountMinor)}
              hint={`${fNum(summaryMonth.txCount)} işlem${selectedMonthRange ? ` · ${fDate(selectedMonthRange.from)} – ${fDate(selectedMonthRange.to)}` : ''}`}
              tone={selectedMonth && currentMonth && selectedMonth === currentMonth ? 'accent' : 'default'}
            />
          </StatGrid>
        )}
      </SectionCard>

      {missingCost || estimatedCost ? (
        <InfoBanner tone="warning">
          {missingCost
            ? <>Bazı ödemelerde sağlayıcı kesintisi kayıtlı değil ({fNum(breakdown.fees_missing_count)} işlem). Net ödeme geliri ve net kazanç bu nedenle &quot;eksik maliyet bilgisi&quot; olarak işaretlenir; tahmini tutarlar gerçekleşmiş net kazanç sayılmaz. Gerçek kesinti veya ücret şeması eklemek için 9 Ödeme/İade → Ücret Kayıtları bölümünü kullanın.</>
            : <>Ödeme maliyetleri ücret şemasından tahmin ediliyor. Net ödeme geliri ve net kazanç &quot;tahmini&quot; olarak işaretlenir; gerçekleşmiş net gelir/kazanç sayılmaz. Kesinleştirmek için gerçek sağlayıcı kesintilerini Ücret Kayıtları bölümünden girin.</>}
        </InfoBanner>
      ) : null}

      <SectionTitle right={<AppText variant="small" color={colors.muted}>Detay için karta dokun</AppText>}>
        Temel finansal göstergeler
      </SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {cards.map((card) => {
          const cardKey = String(card.key ?? card.label ?? '');
          const meta = CARD_META[cardKey];
          const info = cardDisplay(card);
          const statusInfo = cardStatusInfo(String(card.status ?? ''));
          const palette = tonePalette(statusInfo ? 'warning' : meta?.tone ?? 'neutral');
          const change = fChange(card.change_pct);
          const longValue = info.display.length > 14;
          return (
            <Pressable
              key={cardKey}
              accessibilityRole="button"
              accessibilityLabel={`${fText(card.label)}: ${info.display}`}
              accessibilityHint="Açıklama ve detay için dokunun"
              onPress={() => setSelected(card)}
              style={({ pressed }) => [
                {
                  flexGrow: 1,
                  flexBasis: '46%',
                  minWidth: 150,
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.md,
                  gap: 6,
                  overflow: 'hidden',
                },
                pressed ? { opacity: 0.85, transform: [{ scale: 0.985 }] } : null,
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.xs }}>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={2} style={{ flex: 1, lineHeight: 15, fontWeight: '600' }}>
                  {fText(card.label)}
                </AppText>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: radius.sm,
                    backgroundColor: palette.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={meta?.icon ?? 'stats-chart-outline'} size={15} color={palette.fg} />
                </View>
              </View>

              <AppText
                variant={longValue ? 'heading' : 'title'}
                color={info.valueTone === 'warning' ? colors.warning : info.valueTone === 'muted' ? colors.muted : colors.text}
                numberOfLines={longValue ? 2 : 1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
                style={{ lineHeight: longValue ? 20 : 26 }}
              >
                {info.display}
              </AppText>

              {change || statusInfo ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {info.hasValue && change ? <ChangePill pct={card.change_pct} /> : null}
                  {statusInfo ? <TonePill label={statusInfo.label} tone={statusInfo.tone === 'neutral' ? 'neutral' : 'warning'} /> : null}
                </View>
              ) : null}

              {info.warningText ? (
                <AppText variant="small" color={colors.warning} numberOfLines={4}>
                  {info.warningText}
                </AppText>
              ) : null}

              {card.note ? (
                <AppText variant="small" color={colors.muted} numberOfLines={4} style={{ lineHeight: 15 }}>
                  {fText(card.note)}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <SectionTitle>Bekleyen inceleme ve ödemeler</SectionTitle>
      <StatGrid>
        <StatTile label="Bekleyen çekim" value={fNum(withdrawals.pending ?? pending.pending_withdrawals_count)} hint={fMin(withdrawals.pending_minor)} tone={Number(withdrawals.pending ?? 0) > 0 ? 'accent' : 'default'} />
        <StatTile label="Tamamlanan çekim" value={fNum(withdrawals.completed ?? 0)} hint={fMin(withdrawals.completed_minor)} />
        <StatTile label="Ödeme yapılıp coin yüklenmemiş" value={fNum(pending.paid_without_coin_credit_count)} tone={Number(pending.paid_without_coin_credit_count ?? 0) > 0 ? 'danger' : 'default'} />
        <StatTile label="Bekleyen ödeme" value={fNum(pending.pending_payments_count)} />
        <StatTile label="Bekleyen üretici kazancı" value={fNum(pending.pending_creator_earnings_count)} hint={fMin(pending.pending_creator_earnings_minor)} />
        <StatTile label="Bekleyen konfigürasyon komisyonu" value={fNum(pending.pending_configuration_commissions_count)} />
      </StatGrid>

      <SectionTitle>Gelir tanımları (A–G)</SectionTitle>
      <SectionCard>
        <ListRow title="A · Brüt ödeme geliri" subtitle={`Başarılı ödeme: ${fNum(breakdown.paid_payment_count)}`} right={fMin(breakdown.gross_payments_minor)} />
        <ListRow title="B · İade ve iptaller" subtitle={`İade: ${fNum(breakdown.refund_count)}`} right={fMin(breakdown.refunds_minor)} />
        <ListRow
          title="C · Ödeme maliyetleri"
          subtitle={`Bilinen: ${fMin(breakdown.fees_known_minor)} · Tahmini: ${fMin(breakdown.fees_estimated_minor)} · Eksik: ${fNum(breakdown.fees_missing_count)} ödeme`}
          right={
            missingCost
              ? 'Eksik maliyet'
              : estimatedCost
                ? `Tahmini: ${fMin(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0))}`
                : fMin(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0))
          }
        />
        <ListRow
          title="D · Net ödeme geliri"
          subtitle={estimatedCost ? 'A − B − C; C ücret şeması tahmini — gerçekleşmiş değil' : 'A − B − C; C eksikse kesinleşmez'}
          right={
            missingCost
              ? 'Eksik maliyet'
              : estimatedCost
                ? `Tahmini: ${fMin(breakdown.estimated_net_payment_revenue_minor)}`
                : fMin(breakdown.net_payment_revenue_minor)
          }
        />
        <ListRow title="E · Görüşme komisyonu" subtitle={`Gerçekleşen · ${fNum(breakdown.call_commission_count)} kayıt`} right={fMin(breakdown.call_commission_minor)} />
        <ListRow title="F · Ajans komisyonu" subtitle={`Gerçekleşen · ${fNum(breakdown.agency_commission_count)} kayıt`} right={fMin(breakdown.agency_commission_minor)} />
        <ListRow title="Platform coin tüketim geliri" subtitle="Görüşme dışı coin harcamaları (hediye, çerçeve, foto)" right={fMin(breakdown.platform_coin_revenue_minor)} />
        <ListRow title="Abonelik gelirleri" right={fMin(breakdown.subscription_revenue_minor)} />
        <ListRow
          title="G · Platform net kazancı"
          subtitle={
            missingCost
              ? 'Eksik maliyet bilgisi nedeniyle kesinleşmedi'
              : estimatedCost
                ? 'Ücret şeması tahminiyle hesaplandı — gerçekleşmiş değil'
                : 'Gerçekleşen tüm gelir ve doğrudan giderler (mevcut finans modeli)'
          }
          right={
            missingCost
              ? 'Eksik maliyet'
              : breakdown.platform_net_status === 'realized' || breakdown.platform_net_status === 'complete'
                ? fMin(breakdown.platform_net_earnings_minor)
                : estimatedCost
                  ? `Tahmini: ${fMin(breakdown.estimated_platform_net_earnings_minor)}`
                  : fMin(breakdown.platform_net_earnings_minor)
          }
        />
      </SectionCard>

      <SectionTitle>Gelir kaynakları</SectionTitle>
      <SectionCard>
        {sources.length === 0 ? <EmptyBlock title="Gelir kaynağı bulunamadı" hint="Seçilen aralıkta gerçek işlem yok." /> : null}
        {sources.map((s, i) => (
          <ListRow
            key={`${fText(s.key ?? s.source ?? s.label)}-${i}`}
            title={fText(s.label ?? s.source)}
            subtitle={
              s.txn_count !== undefined
                ? `${fNum(s.txn_count)} işlem${s.note ? ` · ${fText(s.note)}` : ''}`
                : s.note ? fText(s.note) : undefined
            }
            right={fMin(s.amount_minor)}
            rightSub={s.share_pct !== undefined ? `Pay %${fNum(s.share_pct)}` : s.txn_count !== undefined ? `${fNum(s.txn_count)} işlem` : undefined}
            onPress={onNavigate ? () => openSourceDrill(s) : undefined}
          />
        ))}
      </SectionCard>

      <SectionTitle>Ülke bazlı gelir</SectionTitle>
      <SectionCard>
        {countries.length === 0 ? <EmptyBlock title="Ülke verisi yok" /> : null}
        {countries.slice(0, 15).map((c, i) => (
          <ListRow
            key={`${fText(c.country_code ?? c.country)}-${i}`}
            title={fText(c.country_code ?? c.country)}
            subtitle={`İade: ${fMin(c.refunds_minor ?? 0)} · Aktif kullanıcı: ${fNum(c.active_users ?? c.user_count)}`}
            right={fMin(c.gross_payments_minor ?? c.gross_minor ?? 0)}
            rightSub={
              Number(c.fees_missing_count ?? 0) > 0
                ? 'Net: eksik maliyet'
                : c.net_payment_revenue_minor !== undefined || c.net_minor !== undefined
                  ? `Net: ${fMin(c.net_payment_revenue_minor ?? c.net_minor)}`
                  : undefined
            }
            onPress={onNavigate && (c.country_code ?? c.country) ? () => onNavigate('users', { country: String(c.country_code ?? c.country), sort: 'spend_cash' }) : undefined}
          />
        ))}
      </SectionCard>

      <SectionTitle>iOS / Android / Web karşılaştırması</SectionTitle>
      <SectionCard>
        {platforms.length === 0 ? <EmptyBlock title="Platform verisi yok" /> : null}
        {platforms.map((p, i) => (
          <ListRow
            key={`${fText(p.platform)}-${i}`}
            title={fText(p.platform)}
            subtitle={`Coin satışı: ${fMin(p.coin_sales_minor ?? 0)} · İşlem: ${fNum(p.count ?? p.payment_count)}`}
            right={fMin(p.gross_payments_minor ?? p.gross_minor ?? 0)}
            onPress={onNavigate && p.platform ? () => onNavigate('purchases', { platform: String(p.platform) }) : undefined}
          />
        ))}
      </SectionCard>

      {Object.keys(definitions).length > 0 ? (
        <>
          <SectionTitle>Tanımlar</SectionTitle>
          <SectionCard>
            {Object.entries(definitions).map(([k, v]) => (
              <View key={k} style={{ marginBottom: spacing.xs }}>
                <AppText variant="small" color={colors.textSecondary}>
                  {k}: {typeof v === 'string' ? v : JSON.stringify(v)}
                </AppText>
              </View>
            ))}
          </SectionCard>
        </>
      ) : null}

      <Sheet
        visible={Boolean(selected)}
        title={selected ? fText(selected.label) : 'Gösterge detayı'}
        subtitle={periodText + hourText}
        onClose={() => setSelected(null)}
        footer={
          selected && drillTarget && onNavigate ? (
            <Button
              label={`${drillTarget.label} bölümünü aç`}
              variant="primary"
              onPress={() => {
                const target = drillTarget.tab;
                const options = buildDrillOptions();
                setSelected(null);
                onNavigate(target, options);
              }}
            />
          ) : undefined
        }
      >
        {selected && selectedDisplay ? (
          <View style={{ gap: spacing.md }}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.lg,
                gap: spacing.xs,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.sm,
                    backgroundColor: tonePalette(selectedStatusInfo ? 'warning' : selectedMeta?.tone ?? 'neutral').bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={selectedMeta?.icon ?? 'stats-chart-outline'}
                    size={18}
                    color={tonePalette(selectedStatusInfo ? 'warning' : selectedMeta?.tone ?? 'neutral').fg}
                  />
                </View>
                <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  {fText(selected.label)}
                </AppText>
              </View>
              <AppText
                variant="display"
                color={selectedDisplay.valueTone === 'warning' ? colors.warning : selectedDisplay.valueTone === 'muted' ? colors.muted : colors.text}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {selectedDisplay.display}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {selectedDisplay.hasValue && selectedChange ? <ChangePill pct={selected.change_pct} /> : null}
                {selectedStatusInfo ? <TonePill label={selectedStatusInfo.label} tone={selectedStatusInfo.tone === 'neutral' ? 'neutral' : 'warning'} /> : null}
              </View>
              {selectedDisplay.warningText ? (
                <AppText variant="small" color={colors.warning}>
                  {selectedDisplay.warningText}
                </AppText>
              ) : null}
            </View>

            {selectedMeta?.what ? (
              <SectionCard title="Bu gösterge nedir?">
                <AppText variant="body" color={colors.text} style={{ lineHeight: 20 }}>
                  {selectedMeta.what}
                </AppText>
                {selectedMeta.how ? (
                  <>
                    <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700', marginTop: spacing.sm }}>
                      Nasıl hesaplanır?
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 18 }}>
                      {selectedMeta.how}
                    </AppText>
                  </>
                ) : null}
              </SectionCard>
            ) : null}

            {selectedMeta?.caution ? (
              <InfoBanner tone="warning">{selectedMeta.caution}</InfoBanner>
            ) : null}

            <SectionCard title="Değer ayrıntıları">
              <KeyValueList
                rows={[
                  { label: 'Güncel değer', value: selectedDisplay.display },
                  { label: 'Önceki dönem', value: selected.previous_value !== null && selected.previous_value !== undefined ? fmtAny(selected.previous_value) : '—' },
                  { label: 'Değişim', value: selectedChange ? `${selectedChange}${prevPeriodText !== '— – —' ? ` (${prevPeriodText})` : ''}` : '—' },
                  ...(selected.estimated_value !== null && selected.estimated_value !== undefined
                    ? [{ label: 'Tahmini değer', value: `${fmtAny(selected.estimated_value)} (gerçekleşmiş değil)` }]
                    : []),
                  { label: 'Durum', value: statusLabel(selectedStatus) },
                  { label: 'Ölçü birimi', value: selected.unit === 'number' ? 'Adet / kişi' : 'Para birimi' },
                  { label: 'Dönem', value: periodText + hourText },
                  { label: 'Karşılaştırma dönemi', value: prevPeriodText },
                ]}
              />
              {selected.note ? (
                <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.sm }}>
                  Kayıt notu: {fText(selected.note)}
                </AppText>
              ) : null}
            </SectionCard>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
