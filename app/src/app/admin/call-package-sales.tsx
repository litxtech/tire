import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing, themedStyles } from '@/constants/theme';
import {
  adminRpc,
  type CallPackageSaleRow,
  type CallPackageSalesPage,
} from '@/features/admin/api';
import {
  fmtCoins,
  fmtDateTime,
  fmtDuration,
  fmtMoney,
  fmtNumber,
  shortId,
} from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { PAYMENT_STATUS_OPTIONS, callStatus, paymentStatus } from '@/features/admin/labels';
import {
  AdminHeader,
  AdminPage,
  ChipBar,
  CopyValue,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

const LIMIT = 25;

const ENVIRONMENT_OPTIONS = [
  { value: '', label: 'Tüm ortamlar' },
  { value: 'live', label: 'Live' },
  { value: 'test', label: 'Test' },
];

const PROVIDER_LABELS: Record<string, string> = {
  stripe: 'Stripe',
  iyzico: 'iyzico',
  paytr: 'PayTR',
  paypal: 'PayPal',
  shopier: 'Shopier',
  google_play: 'Google Play',
  app_store: 'App Store',
  apple: 'Apple',
  apple_app_store: 'App Store',
  revenuecat: 'RevenueCat',
  manual: 'Elle işlem',
  bank_transfer: 'Banka havalesi',
  simulator: 'Test ortamı',
};

const PACKAGE_NAMES: Record<string, string> = {
  mini: 'Mini',
  starter: 'Başlangıç',
  standard: 'Standart',
  popular: 'Popüler',
  premium: 'Premium',
  vip: 'VIP',
};

function packageLabel(code: string, name: string | null): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  return PACKAGE_NAMES[code] ?? code;
}

function providerLabel(value: string | null): string {
  if (!value) return '—';
  return PROVIDER_LABELS[value.trim().toLowerCase()] ?? value;
}

/**
 * Görüşme içi coin paketi satışları (admin_call_package_sales_list).
 * Özet yalnızca canlı ortamda ödenmiş satışları sayar; durum filtresinden
 * bağımsızdır. Kayıtlar salt okunurdur.
 */
export default function AdminCallPackageSalesScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [environment, setEnvironment] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<CallPackageSaleRow | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<CallPackageSalesPage>('admin_call_package_sales_list', {
        p_search: debounced || null,
        p_status: status || null,
        p_environment: environment || null,
        p_user_id: null,
        p_from: null,
        p_to: null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, environment, offset]
  );
  const query = useAdminQuery(load);
  const summary = query.data?.summary ?? null;

  return (
    <AdminPage>
      <AdminHeader
        title="Görüşme İçi Satışlar"
        subtitle="Görüntülü görüşme sırasında satılan coin paketleri"
      />
      <InfoBanner tone="info">
        Bir paket, kullanıcı görüntülü görüşme sırasında satın aldığında ve ödeme görüşmeye
        bağlandığında burada listelenir. Özet kartları yalnızca canlı ortamda ödenmiş satışları
        sayar; durum filtresi özeti değiştirmez.
      </InfoBanner>
      <View style={{ gap: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Alıcı, satıcı, paket, ödeme veya görüşme no"
        />
        <ChipBar
          options={[{ value: '', label: 'Tüm durumlar' }, ...PAYMENT_STATUS_OPTIONS]}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />
        <ChipBar
          options={ENVIRONMENT_OPTIONS}
          value={environment}
          onChange={(value) => {
            setEnvironment(value);
            setOffset(0);
          }}
        />
      </View>
      {summary ? (
        <View style={{ paddingTop: spacing.sm }}>
          <StatGrid>
            <StatTile label="Ödenmiş paket" value={fmtNumber(summary.paid_count)} tone="accent" />
            <StatTile
              label="Toplam tutar"
              value={fmtMoney(summary.paid_amount_minor, summary.currency)}
              tone="success"
            />
            <StatTile label="Satılan coin" value={fmtCoins(summary.paid_coins)} />
          </StatGrid>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock
            title="Görüşme içi satış bulunamadı"
            hint="Bu filtrelerle eşleşen satış yok. Ortam, durum veya arama filtresini genişletin."
          />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = paymentStatus(row.status);
          return (
            <Pressable key={row.id} accessibilityRole="button" onPress={() => setSelected(row)}>
              <SectionCard
                title={`@${row.buyer_username ?? shortId(row.buyer_id)} → @${row.host_username ?? shortId(row.host_id)}`}
                subtitle={`${packageLabel(row.package_code, row.package_name)} · ${fmtDateTime(row.paid_at ?? row.created_at)}`}
                right={<StatusBadge label={meta.label} tone={meta.tone} />}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    flexWrap: 'wrap',
                  }}
                >
                  <AppText variant="small" color={colors.textSecondary}>
                    {fmtMoney(row.amount_minor, row.currency)} · {fmtCoins(row.total_coins)}
                  </AppText>
                  <AppText
                    variant="small"
                    color={row.environment === 'test' ? colors.warning : colors.muted}
                  >
                    {row.environment === 'test' ? 'TEST' : 'LIVE'}
                  </AppText>
                  <View style={{ flex: 1 }} />
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </View>
                <AppText variant="small" color={colors.muted}>
                  Ajans: {row.host_agency_name ?? 'yok'}
                </AppText>
              </SectionCard>
            </Pressable>
          );
        })}
        {query.data ? (
          <Pager
            total={query.data.total}
            limit={query.data.limit}
            offset={query.data.offset}
            onChange={setOffset}
          />
        ) : null}
      </ScrollView>
      {selected ? <SaleDetailSheet row={selected} onClose={() => setSelected(null)} /> : null}
    </AdminPage>
  );
}

function SaleDetailSheet({ row, onClose }: { row: CallPackageSaleRow; onClose: () => void }) {
  const router = useRouter();
  const meta = paymentStatus(row.status);
  const callMeta = callStatus(row.call_status);
  const openUser = (id: string) => {
    onClose();
    router.push(`/admin/users/${id}`);
  };
  return (
    <Sheet visible title="Görüşme içi satış" subtitle={shortId(row.id)} onClose={onClose}>
      <SectionCard
        title={`@${row.buyer_username ?? shortId(row.buyer_id)} → @${row.host_username ?? shortId(row.host_id)}`}
        subtitle="Alıcı → satışı yaptıran görüşme tarafı"
      >
        <KeyValueList
          rows={[
            {
              label: 'Durum',
              value: <StatusBadge label={meta.label} tone={meta.tone} />,
            },
            {
              label: 'Ortam',
              value: (
                <StatusBadge
                  label={row.environment === 'test' ? 'TEST' : 'LIVE'}
                  tone={row.environment === 'test' ? 'warning' : 'neutral'}
                />
              ),
            },
            { label: 'Satış ID', value: <CopyValue value={row.id} label="Satış ID" /> },
            { label: 'Ödeme ID', value: <CopyValue value={row.payment_id} label="Ödeme ID" /> },
            {
              label: 'İşlem no',
              value: <CopyValue value={row.provider_payment_id} label="İşlem no" />,
            },
            { label: 'Sağlayıcı', value: providerLabel(row.provider) },
            { label: 'Ödeme yöntemi', value: row.payment_method ?? '—' },
            {
              label: 'Paket',
              value: `${packageLabel(row.package_code, row.package_name)} · ${row.package_code}`,
            },
            {
              label: 'Coin',
              value: `${fmtNumber(row.base_coins)} + ${fmtNumber(row.bonus_coins)} bonus = ${fmtCoins(row.total_coins)}`,
            },
            { label: 'Tutar', value: fmtMoney(row.amount_minor, row.currency) },
            { label: 'Ajans', value: row.host_agency_name ?? 'Ajans yok' },
            { label: 'Oluşturma', value: fmtDateTime(row.created_at) },
            { label: 'Ödeme tarihi', value: fmtDateTime(row.paid_at) },
          ]}
        />
      </SectionCard>
      <SectionCard title="Görüşme" subtitle={row.call_id}>
        <KeyValueList
          rows={[
            {
              label: 'Görüşme durumu',
              value: <StatusBadge label={callMeta.label} tone={callMeta.tone} />,
            },
            {
              label: 'Dakika ücreti',
              value:
                row.call_price_per_minute != null
                  ? `${fmtCoins(row.call_price_per_minute)}/dk`
                  : '—',
            },
            { label: 'Görüşme süresi', value: fmtDuration(row.call_duration_seconds) },
            { label: 'Cevaplanma', value: fmtDateTime(row.call_answered_at) },
            { label: 'Bitiş', value: fmtDateTime(row.call_ended_at) },
          ]}
        />
      </SectionCard>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => openUser(row.buyer_id)}
          style={styles.link}
        >
          <AppText variant="caption" color={colors.accent}>
            Alıcıyı aç
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => openUser(row.host_id)}
          style={styles.link}
        >
          <AppText variant="caption" color={colors.accent}>
            Satışı yaptıranı aç
          </AppText>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  link: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
}));
