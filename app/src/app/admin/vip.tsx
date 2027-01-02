import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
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
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';
import {
  fetchAdminVipEntitlements,
  fetchAdminVipOverview,
  fetchAdminVipProducts,
  fetchAdminVipReport,
  fetchAdminVipSettings,
  fetchAdminVipSubscriptions,
  saveAdminVipPrice,
  saveAdminVipProduct,
  saveAdminVipSettings,
  setAdminVipEntitlement,
} from '@/features/vip/api';
import type {
  AdminVipEntitlement,
  AdminVipProduct,
  AdminVipSubscriptionRow,
  VipStatus,
} from '@/features/vip/types';

const TABS = [
  { key: 'overview', label: 'Genel Bakış' },
  { key: 'users', label: 'VIP Kullanıcıları' },
  { key: 'products', label: 'Ürün Ayarları' },
  { key: 'entitlements', label: 'Ayrıcalıklar' },
  { key: 'visibility', label: 'Görünürlük' },
  { key: 'report', label: 'Raporlama' },
];

const STATUS_LABELS: Record<VipStatus, string> = {
  none: 'Üye değil',
  trialing: 'Deneme',
  active: 'Aktif',
  grace_period: 'Ödemesiz dönem',
  billing_retry: 'Ödeme yeniden deneniyor',
  cancelled: 'İptal edildi',
  expired: 'Süresi doldu',
  refunded: 'İade edildi',
  revoked: 'Erişim kaldırıldı',
};

function statusTone(status: VipStatus): Tone {
  switch (status) {
    case 'active':
      return 'success';
    case 'trialing':
      return 'accent';
    case 'grace_period':
    case 'billing_retry':
      return 'warning';
    case 'refunded':
    case 'revoked':
      return 'danger';
    case 'cancelled':
    case 'expired':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function fieldStyle() {
  return {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
  } as const;
}

export default function AdminVipScreen() {
  const [rawTab, setTab] = useState('overview');
  const canTab = useAdminTabGate('vip');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader title="VIP Yönetimi" subtitle="SIGO VIP abonelikleri, ürünler ve ayrıcalıklar" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'overview' ? (
          <Overview />
        ) : tab === 'users' ? (
          <Users />
        ) : tab === 'products' ? (
          <Products />
        ) : tab === 'entitlements' ? (
          <Entitlements />
        ) : tab === 'visibility' ? (
          <Visibility />
        ) : (
          <Report />
        )}
      </View>
    </AdminPage>
  );
}

/* ------------------------------- Genel Bakış ------------------------------ */

function Overview() {
  const query = useAdminQuery(useCallback(() => fetchAdminVipOverview(), []));

  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data) return null;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
      <StatGrid>
        <StatTile label="Toplam abonelik" value={fmtNumber(data.total)} />
        <StatTile label="Aktif" value={fmtNumber(data.active)} tone="success" />
        <StatTile label="Deneme" value={fmtNumber(data.trialing)} tone="accent" />
        <StatTile label="Ödemesiz dönem" value={fmtNumber(data.grace)} />
        <StatTile label="Ödeme sorunu" value={fmtNumber(data.billingRetry)} tone={data.billingRetry > 0 ? 'danger' : 'default'} />
        <StatTile label="İptal" value={fmtNumber(data.cancelled)} />
        <StatTile label="Süresi dolmuş" value={fmtNumber(data.expired)} />
        <StatTile label="İade / kaldırılan" value={fmtNumber(data.refundedRevoked)} />
      </StatGrid>

      <StatGrid>
        <StatTile label="Aylık aktif" value={fmtNumber(data.monthlyActive)} hint="Plan dağılımı" />
        <StatTile label="Yıllık aktif" value={fmtNumber(data.yearlyActive)} hint="Plan dağılımı" />
        <StatTile label="Yeni (7 gün)" value={fmtNumber(data.new7d)} />
        <StatTile label="Yeni (30 gün)" value={fmtNumber(data.new30d)} />
        <StatTile
          label="30 gün churn"
          value={`${data.churn30d}%`}
          hint="Süresi dolan + iptal / aktif taban"
          tone={data.churn30d > 15 ? 'danger' : 'default'}
        />
      </StatGrid>

      {data.revenueByCurrency.length > 0 ? (
        <SectionCard title="Aktif MRR" subtitle="Aktif aboneliklerin aylık eşdeğeri">
          <KeyValueList
            rows={data.revenueByCurrency.map((row) => ({
              label: `${row.currency} · ${fmtNumber(row.activeCount)} abone`,
              value: fmtMoney(row.mrrMinor, row.currency),
            }))}
          />
        </SectionCard>
      ) : null}

      {data.byPlatform.length > 0 ? (
        <SectionCard title="Platform dağılımı">
          <KeyValueList
            rows={data.byPlatform.map((row) => ({
              label: row.platform || '—',
              value: fmtNumber(row.count),
            }))}
          />
        </SectionCard>
      ) : null}

      {data.byCountry.length > 0 ? (
        <SectionCard title="Ülke dağılımı" subtitle="En çok aboneye sahip 10 ülke">
          <KeyValueList
            rows={data.byCountry.slice(0, 10).map((row) => ({
              label: row.countryCode,
              value: fmtNumber(row.count),
            }))}
          />
        </SectionCard>
      ) : null}
    </ScrollView>
  );
}

/* ---------------------------- VIP Kullanıcıları --------------------------- */

const STATUS_FILTERS = [
  { value: '', label: 'Tümü' },
  { value: 'active', label: 'Aktif' },
  { value: 'trialing', label: 'Deneme' },
  { value: 'grace_period', label: 'Ödemesiz' },
  { value: 'billing_retry', label: 'Ödeme sorunu' },
  { value: 'cancelled', label: 'İptal' },
  { value: 'expired', label: 'Süresi dolmuş' },
  { value: 'refunded', label: 'İade' },
  { value: 'revoked', label: 'Kaldırıldı' },
];

const PLATFORM_FILTERS = [
  { value: '', label: 'Tüm platformlar' },
  { value: 'apple', label: 'Apple' },
  { value: 'google', label: 'Google Play' },
  { value: 'web', label: 'Web' },
];

const PAGE_SIZE = 25;

function Users() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [platform, setPlatform] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search, 400);

  useEffect(() => setOffset(0), [debounced, status, platform]);

  const query = useAdminQuery(
    useCallback(
      () =>
        fetchAdminVipSubscriptions({
          search: debounced.trim() || null,
          status: status || null,
          platform: platform || null,
          limit: PAGE_SIZE,
          offset,
        }),
      [debounced, offset, platform, status]
    )
  );

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} showsVerticalScrollIndicator={false}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Kullanıcı adı, ID veya işlem kimliği ara" />
      <ChipBar options={STATUS_FILTERS} value={status} onChange={setStatus} />
      <ChipBar options={PLATFORM_FILTERS} value={platform} onChange={setPlatform} />

      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {query.data ? (
        <>
          {query.data.rows.length === 0 ? (
            <EmptyBlock title="Kayıt bulunamadı" hint="Filtreleri değiştirip tekrar deneyin." />
          ) : (
            query.data.rows.map((row) => <SubscriptionCard key={row.id} row={row} />)
          )}
          <Pager
            total={query.data.total}
            limit={query.data.limit}
            offset={query.data.offset}
            onChange={(next) => setOffset(next)}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

function SubscriptionCard({ row }: { row: AdminVipSubscriptionRow }) {
  const dateLabel = row.cancelledAt ? 'İptal' : row.expiresAt ? 'Bitiş' : '';
  const dateValue = row.cancelledAt ?? row.expiresAt;
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar uri={row.avatarUrl} name={row.username} userId={row.userId} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
            {row.username ? `@${row.username}` : shortId(row.userId)}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {row.publicId ? `ID ${row.publicId} · ` : ''}
            {row.productName || row.productCode} · {row.billingPeriod === 'year' ? 'yıllık' : 'aylık'}
          </AppText>
        </View>
        <StatusBadge label={STATUS_LABELS[row.status] ?? row.status} tone={statusTone(row.status)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <AppText variant="small" color={colors.muted}>
          {row.platform === 'apple' ? 'Apple' : row.platform === 'google' ? 'Google Play' : 'Web'}
          {row.environment ? ` · ${row.environment}` : ''}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          Auto-renew: {row.autoRenew ? 'açık' : 'kapalı'}
        </AppText>
        {row.priceMinor !== null ? (
          <AppText variant="small" color={colors.muted}>
            {fmtMoney(row.priceMinor, row.currency ?? 'USD')}
            {row.countryCode ? ` · ${row.countryCode}` : ''}
          </AppText>
        ) : null}
        {dateValue ? (
          <AppText variant="small" color={colors.muted}>
            {dateLabel}: {fmtDateTime(dateValue)}
          </AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
          İşlem: {row.storeTransactionId ? shortId(row.storeTransactionId) : '—'}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          Son doğrulama: {row.lastVerifiedAt ? fmtDateTime(row.lastVerifiedAt) : '—'}
        </AppText>
      </View>
    </View>
  );
}

/* ----------------------------- Ürün Ayarları ------------------------------ */

function Products() {
  const { has } = useAdmin();
  const canManage = has('vip.manage');
  const [version, setVersion] = useState(0);
  const [productSheet, setProductSheet] = useState<AdminVipProduct | 'new' | null>(null);
  const [priceSheet, setPriceSheet] = useState<{ product: AdminVipProduct; countryCode: string } | null>(null);

  const query = useAdminQuery(useCallback(() => fetchAdminVipProducts(), [version]));

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
      <InfoBanner>
        Fiyatlar mağazada bölgeye göre gösterilir. Sunucu fiyatı yalnızca yedek/gösterim içindir; kesin tutar
        App Store / Google Play satın alma ekranında onaylanır.
      </InfoBanner>

      {canManage ? (
        <Button label="Yeni ürün ekle" variant="secondary" onPress={() => setProductSheet('new')} />
      ) : null}

      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {(query.data ?? []).map((product) => (
        <SectionCard
          key={product.id}
          title={product.displayName}
          subtitle={`${product.code} · ${product.billingPeriod === 'year' ? 'yıllık' : 'aylık'} · sıra ${product.sortOrder}`}
          right={
            canManage ? (
              <ActionPill label="Düzenle" icon="create-outline" onPress={() => setProductSheet(product)} />
            ) : (
              <StatusBadge label={product.isActive ? 'Aktif' : 'Pasif'} tone={product.isActive ? 'success' : 'neutral'} />
            )
          }
        >
          <KeyValueList
            rows={[
              { label: 'Apple ürün kimliği', value: product.appleProductId ?? '—' },
              { label: 'Google ürün kimliği', value: product.googleProductId ?? '—' },
              { label: 'Web ürün kimliği', value: product.webProductId ?? '—' },
            ]}
          />
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
            Bölge fiyatları
          </AppText>
          {product.prices.length === 0 ? (
            <AppText variant="small" color={colors.muted}>
              Fiyat tanımlı değil.
            </AppText>
          ) : (
            product.prices.map((price) => (
              <View
                key={price.id || price.countryCode}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
              >
                <AppText variant="small" color={colors.textSecondary} style={{ width: 44 }}>
                  {price.countryCode}
                </AppText>
                <AppText variant="caption" style={{ flex: 1 }}>
                  {fmtMoney(price.priceMinor, price.currency)}
                  {price.isActive ? '' : ' · pasif'}
                </AppText>
                {canManage ? (
                  <ActionPill
                    label="Fiyat"
                    icon="pricetag-outline"
                    tone="neutral"
                    onPress={() => setPriceSheet({ product, countryCode: price.countryCode })}
                  />
                ) : null}
              </View>
            ))
          )}
          {canManage ? (
            <ActionPill
              label={product.prices.length === 0 ? 'Fiyat ekle' : 'Ülke fiyatı ekle'}
              icon="add-circle-outline"
              onPress={() => setPriceSheet({ product, countryCode: '' })}
            />
          ) : null}
        </SectionCard>
      ))}

      {productSheet ? (
        <ProductSheet
          product={productSheet === 'new' ? null : productSheet}
          onClose={() => setProductSheet(null)}
          onSaved={() => {
            setProductSheet(null);
            setVersion((value) => value + 1);
          }}
        />
      ) : null}

      {priceSheet ? (
        <PriceSheet
          product={priceSheet.product}
          initialCountry={priceSheet.countryCode}
          onClose={() => setPriceSheet(null)}
          onSaved={() => {
            setPriceSheet(null);
            setVersion((value) => value + 1);
          }}
        />
      ) : null}
    </ScrollView>
  );
}

function ProductSheet({
  product,
  onClose,
  onSaved,
}: {
  product: AdminVipProduct | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [displayName, setDisplayName] = useState(product?.displayName ?? '');
  const [code, setCode] = useState(product?.code ?? '');
  const [period, setPeriod] = useState<'month' | 'year'>(product?.billingPeriod ?? 'month');
  const [appleId, setAppleId] = useState(product?.appleProductId ?? '');
  const [googleId, setGoogleId] = useState(product?.googleProductId ?? '');
  const [webId, setWebId] = useState(product?.webProductId ?? '');
  const [sortOrder, setSortOrder] = useState(String(product?.sortOrder ?? 100));
  const [active, setActive] = useState(product?.isActive ?? true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!code.trim() || !displayName.trim()) {
      setError('Kod ve görünen ad zorunlu.');
      return;
    }
    if (!reason.trim()) {
      setError('İşlem nedeni zorunlu.');
      return;
    }
    setBusy(true);
    try {
      await saveAdminVipProduct({
        id: product?.id ?? null,
        code: code.trim(),
        displayName: displayName.trim(),
        billingPeriod: period,
        appleProductId: appleId.trim() || null,
        googleProductId: googleId.trim() || null,
        webProductId: webId.trim() || null,
        isActive: active,
        sortOrder: Number.parseInt(sortOrder, 10) || 100,
        reason: reason.trim(),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReasonSheet
      visible
      title={product ? 'Ürünü düzenle' : 'Yeni VIP ürünü'}
      description="Mağaza ürün kimlikleri satın alma doğrulamasında kullanılır."
      reason={reason}
      onChangeReason={setReason}
      confirmLabel="Kaydet"
      busy={busy}
      error={error}
      onCancel={onClose}
      onConfirm={() => void save()}
    >
      <TextInput value={code} onChangeText={setCode} placeholder="Kod (örn. sigo_vip_monthly)" autoCapitalize="none" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={displayName} onChangeText={setDisplayName} placeholder="Görünen ad" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {(['month', 'year'] as const).map((value) => (
          <Button
            key={value}
            label={value === 'month' ? 'Aylık' : 'Yıllık'}
            variant={period === value ? 'primary' : 'secondary'}
            onPress={() => setPeriod(value)}
            style={{ flex: 1 }}
          />
        ))}
      </View>
      <TextInput value={appleId} onChangeText={setAppleId} placeholder="Apple ürün kimliği" autoCapitalize="none" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={googleId} onChangeText={setGoogleId} placeholder="Google ürün kimliği" autoCapitalize="none" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={webId} onChangeText={setWebId} placeholder="Web ürün kimliği" autoCapitalize="none" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={sortOrder} onChangeText={setSortOrder} placeholder="Sıra" keyboardType="number-pad" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="caption" style={{ flex: 1 }}>
          Ürün aktif
        </AppText>
        <Switch value={active} onValueChange={setActive} trackColor={{ true: colors.accent }} />
      </View>
    </ReasonSheet>
  );
}

function PriceSheet({
  product,
  initialCountry,
  onClose,
  onSaved,
}: {
  product: AdminVipProduct;
  initialCountry: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = useMemo(
    () => product.prices.find((price) => price.countryCode === (initialCountry || '*')),
    [initialCountry, product.prices]
  );
  const [country, setCountry] = useState(initialCountry || '*');
  const [currency, setCurrency] = useState(existing?.currency ?? 'USD');
  const [amount, setAmount] = useState(existing ? (existing.priceMinor / 100).toFixed(2) : '');
  const [active, setActive] = useState(existing?.isActive ?? true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const parsed = Number(amount.replace(',', '.'));
    if (!country.trim() || country.trim().length !== 2) {
      setError('Ülke kodu 2 harf olmalı (tüm ülkeler için *).');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Geçerli bir fiyat girin.');
      return;
    }
    if (currency.trim().length !== 3) {
      setError('Para birimi 3 harf olmalı (örn. USD, TRY).');
      return;
    }
    if (!reason.trim()) {
      setError('İşlem nedeni zorunlu.');
      return;
    }
    setBusy(true);
    try {
      await saveAdminVipPrice({
        productId: product.id,
        countryCode: country.trim().toUpperCase(),
        currency: currency.trim().toUpperCase(),
        priceMinor: Math.round(parsed * 100),
        isActive: active,
        reason: reason.trim(),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReasonSheet
      visible
      title="Bölge fiyatı"
      description={`${product.displayName} · ${product.billingPeriod === 'year' ? 'yıllık' : 'aylık'}`}
      reason={reason}
      onChangeReason={setReason}
      confirmLabel="Kaydet"
      busy={busy}
      error={error}
      onCancel={onClose}
      onConfirm={() => void save()}
    >
      <TextInput value={country} onChangeText={setCountry} placeholder="Ülke kodu (TRY için TR, varsayılan *)" autoCapitalize="characters" maxLength={2} placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={currency} onChangeText={setCurrency} placeholder="Para birimi (USD)" autoCapitalize="characters" maxLength={3} placeholderTextColor={colors.muted} style={fieldStyle()} />
      <TextInput value={amount} onChangeText={setAmount} placeholder="Fiyat (örn. 499.99)" keyboardType="decimal-pad" placeholderTextColor={colors.muted} style={fieldStyle()} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="caption" style={{ flex: 1 }}>
          Fiyat aktif
        </AppText>
        <Switch value={active} onValueChange={setActive} trackColor={{ true: colors.accent }} />
      </View>
      <InfoBanner>Bu fiyat yalnızca uygulama içi gösterim/yedektir; mağaza fiyatı ayrıca App Store Connect ve Play Console'da tanımlanır.</InfoBanner>
    </ReasonSheet>
  );
}

/* ------------------------------- Ayrıcalıklar ----------------------------- */

function Entitlements() {
  const { has } = useAdmin();
  const canManage = has('vip.manage');
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<AdminVipEntitlement | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const query = useAdminQuery(useCallback(() => fetchAdminVipEntitlements(), [version]));

  async function toggle() {
    if (!selected) return;
    if (!reason.trim()) {
      setError('İşlem nedeni zorunlu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setAdminVipEntitlement(selected.code, !selected.isEnabled, reason.trim());
      setNotice(`${selected.displayName} ${selected.isEnabled ? 'kapatıldı' : 'açıldı'}.`);
      setSelected(null);
      setReason('');
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
      <InfoBanner>
        Ayrıcalık anahtarları tüm VIP üyeleri etkiler. Kapatılan ayrıcalık sunucuda anında devre dışı kalır.
      </InfoBanner>
      {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {(query.data ?? []).map((entitlement) => (
        <View
          key={entitlement.code}
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            padding: spacing.md,
            gap: spacing.xs,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body" style={{ fontWeight: '600' }}>
              {entitlement.displayName}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {entitlement.code}
              {entitlement.description ? ` · ${entitlement.description}` : ''}
            </AppText>
            {entitlement.updatedAt ? (
              <AppText variant="small" color={colors.muted}>
                Güncellendi: {fmtDateTime(entitlement.updatedAt)}
              </AppText>
            ) : null}
          </View>
          <Switch
            value={entitlement.isEnabled}
            disabled={!canManage}
            onValueChange={() => {
              setSelected(entitlement);
              setReason('');
              setError(null);
            }}
            trackColor={{ true: colors.accent }}
          />
        </View>
      ))}

      {selected ? (
        <ReasonSheet
          visible
          title={`${selected.displayName} ${selected.isEnabled ? 'kapatılsın mı?' : 'açılsın mı?'}`}
          description="Tüm VIP üyeler için geçerli olur."
          reason={reason}
          onChangeReason={setReason}
          confirmLabel={selected.isEnabled ? 'Kapat' : 'Aç'}
          danger={selected.isEnabled}
          busy={busy}
          error={error}
          onCancel={() => {
            if (busy) return;
            setSelected(null);
            setReason('');
            setError(null);
          }}
          onConfirm={() => void toggle()}
        />
      ) : null}
    </ScrollView>
  );
}

/* ------------------------------- Görünürlük ------------------------------ */

function Visibility() {
  const { has } = useAdmin();
  const canManage = has('vip.manage');
  const [version, setVersion] = useState(0);
  const query = useAdminQuery(useCallback(() => fetchAdminVipSettings(), [version]));

  const [enabled, setEnabled] = useState(true);
  const [boost, setBoost] = useState(30);
  const [reminderDays, setReminderDays] = useState(3);
  const [loaded, setLoaded] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!query.data || loaded) return;
    setEnabled(query.data.visibilityEnabled);
    setBoost(query.data.visibilityBoostPercent);
    setReminderDays(query.data.expiryReminderDays);
    setLoaded(true);
  }, [loaded, query.data]);

  async function save() {
    if (!reason.trim()) {
      setError('İşlem nedeni zorunlu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveAdminVipSettings({
        visibilityEnabled: enabled,
        visibilityBoostPercent: boost,
        expiryReminderDays: reminderDays,
        reason: reason.trim(),
      });
      setSheetOpen(false);
      setReason('');
      setVersion((value) => value + 1);
      setLoaded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error) return <ErrorBlock message={query.error} onRetry={query.reload} />;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
      <InfoBanner tone="warning">
        Görünürlük avantajı sıralama garantisi değildir. VIP kullanıcılar keşfette kontrollü biçimde daha sık
        önerilir; normal kullanıcılar her zaman listelenmeye devam eder.
      </InfoBanner>

      <SectionCard title="Keşfet görünürlüğü">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ fontWeight: '600' }}>
              VIP görünürlük avantajı
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              Kapalıysa VIP kullanıcılar normal sıralamada görünür.
            </AppText>
          </View>
          <Switch value={enabled} disabled={!canManage} onValueChange={setEnabled} trackColor={{ true: colors.accent }} />
        </View>

        <View style={{ gap: 4 }}>
          <AppText variant="caption" style={{ fontWeight: '600' }}>
            Ağırlık: %{boost}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Button
              label="−5"
              variant="secondary"
              disabled={!canManage || boost <= 0}
              onPress={() => setBoost((value) => Math.max(0, value - 5))}
              style={{ flex: 1 }}
            />
            <View style={{ height: 6, flex: 2, borderRadius: 3, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
              <View style={{ width: `${boost}%`, height: 6, backgroundColor: colors.accent }} />
            </View>
            <Button
              label="+5"
              variant="secondary"
              disabled={!canManage || boost >= 100}
              onPress={() => setBoost((value) => Math.min(100, value + 5))}
              style={{ flex: 1 }}
            />
          </View>
          <AppText variant="small" color={colors.muted}>
            Önerilen aralık %10–%40. Değer 0–100 arasındadır.
          </AppText>
        </View>
      </SectionCard>

      <SectionCard title="Süre uyarısı">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ fontWeight: '600' }}>
              Bitiş hatırlatması: {reminderDays} gün önce
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              Push ve uygulama içi bildirim gönderilir.
            </AppText>
          </View>
          <Button
            label="−"
            variant="secondary"
            disabled={!canManage || reminderDays <= 1}
            onPress={() => setReminderDays((value) => Math.max(1, value - 1))}
            style={{ width: 44 }}
          />
          <Button
            label="+"
            variant="secondary"
            disabled={!canManage || reminderDays >= 14}
            onPress={() => setReminderDays((value) => Math.min(14, value + 1))}
            style={{ width: 44 }}
          />
        </View>
      </SectionCard>

      {canManage ? (
        <Button label="Ayarları kaydet" onPress={() => {
          setReason('');
          setError(null);
          setSheetOpen(true);
        }} />
      ) : null}

      {sheetOpen ? (
        <ReasonSheet
          visible
          title="VIP ayarlarını kaydet"
          description={`Görünürlük ${enabled ? 'açık' : 'kapalı'} · ağırlık %${boost} · hatırlatma ${reminderDays} gün`}
          reason={reason}
          onChangeReason={setReason}
          confirmLabel="Kaydet"
          busy={busy}
          error={error}
          onCancel={() => {
            if (busy) return;
            setSheetOpen(false);
            setReason('');
            setError(null);
          }}
          onConfirm={() => void save()}
        />
      ) : null}
    </ScrollView>
  );
}

/* -------------------------------- Raporlama ------------------------------- */

const REPORT_DAYS = [
  { value: '7', label: '7 gün' },
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
];

function Report() {
  const [days, setDays] = useState('30');
  const query = useAdminQuery(
    useCallback(() => fetchAdminVipReport(Number.parseInt(days, 10) || 30), [days])
  );

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
      <ChipBar options={REPORT_DAYS} value={days} onChange={setDays} />
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {query.data ? (
        <>
          <StatGrid>
            {Object.entries(query.data.eventsByType).map(([type, count]) => (
              <StatTile key={type} label={type} value={fmtNumber(count)} />
            ))}
          </StatGrid>

          {query.data.revenueByCurrency.length > 0 ? (
            <SectionCard title="Dönem cirosu" subtitle="Doğrulanmış mağaza işlemleri">
              <KeyValueList
                rows={query.data.revenueByCurrency.map((row) => ({
                  label: `${row.currency} · ${fmtNumber(row.transactions)} işlem`,
                  value: fmtMoney(row.grossMinor, row.currency),
                }))}
              />
            </SectionCard>
          ) : null}

          {query.data.byCountry.length > 0 ? (
            <SectionCard title="Ülke dağılımı">
              <KeyValueList
                rows={query.data.byCountry.slice(0, 10).map((row) => ({
                  label: row.countryCode,
                  value: fmtNumber(row.count),
                }))}
              />
            </SectionCard>
          ) : null}

          {query.data.daily.length > 0 ? (
            <SectionCard title="Günlük hareket" subtitle="Başlangıç · yenileme · bitiş · iade">
              <KeyValueList
                rows={query.data.daily.slice(0, 31).map((row) => ({
                  label: row.day,
                  value: `${fmtNumber(row.started)} · ${fmtNumber(row.renewed)} · ${fmtNumber(row.expired)} · ${fmtNumber(row.refunded)}`,
                }))}
              />
            </SectionCard>
          ) : (
            <EmptyBlock title="Bu dönemde VIP hareketi yok" />
          )}
        </>
      ) : null}
    </ScrollView>
  );
}
