import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminRpc,
  newIdempotencyKey,
  type CoinPackage,
  type LedgerRow,
  type Paged,
  type UserRow,
} from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { COIN_ENTRY_OPTIONS, coinEntry } from '@/features/admin/labels';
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
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'packages', label: 'Paketler' },
  { key: 'promo', label: 'Promosyon Coin' },
  { key: 'ledger', label: 'Coin İşlemleri' },
];

export default function AdminCoinsScreen() {
  const [rawTab, setTab] = useState('packages');
  const canTab = useAdminTabGate('coins');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader title="Coin ve Cüzdan" subtitle="Paketler, promosyon coin ve hareketler" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'packages' ? <Packages /> : tab === 'promo' ? <Promo /> : <Ledger />}
      </View>
    </AdminPage>
  );
}

function Promo() {
  const { has } = useAdmin();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const canAdjust = has('finance.adjust');

  const users = useAdminQuery(
    useCallback(
      () =>
        debounced.trim().length < 2
          ? Promise.resolve({ rows: [] as UserRow[], total: 0, limit: 5, offset: 0 })
          : adminRpc<Paged<UserRow>>('admin_list_users', { p_search: debounced.trim(), p_limit: 5, p_offset: 0 }),
      [debounced]
    )
  );
  const history = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<LedgerRow>>('admin_list_coin_ledger', {
          p_entry_type: 'admin_adjustment',
          p_limit: 15,
          p_offset: 0,
        }),
      []
    )
  );

  const openSheet = () => {
    const parsed = Number.parseInt(amount, 10);
    if (!selected || !Number.isFinite(parsed) || parsed === 0) {
      setError('Önce kullanıcı seçin ve sıfır olmayan bonus coin girin.');
      return;
    }
    setError(null);
    setReason('');
    setSheetOpen(true);
  };

  const grant = async () => {
    if (!selected) return;
    const parsed = Number.parseInt(amount, 10);
    setBusy(true);
    setError(null);
    try {
      const wallet = await adminRpc<{ bonus_coins: number; total_coins: number }>('admin_adjust_coin_wallet', {
        p_user_id: selected.id,
        p_purchased_delta: 0,
        p_bonus_delta: parsed,
        p_reason: reason.trim(),
        p_idempotency_key: newIdempotencyKey(),
      });
      setBusy(false);
      setSheetOpen(false);
      setAmount('');
      setSelected(null);
      setSearch('');
      setNotice(
        `@${selected.username}: ${parsed > 0 ? '+' : ''}${fmtNumber(parsed)} promo coin verildi. Yeni bonus bakiye ${fmtNumber(
          wallet?.bonus_coins ?? 0
        )}.`
      );
      history.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!canAdjust) return <InfoBanner>Promosyon coin dağıtımı için finans düzeltme yetkisi gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        <InfoBanner>
          Promosyon/bonus coinler satın alınan coinlerden ayrıdır: seviye hesabına sayılmaz, harcamada önce bonus kullanılır ve nakit olarak çekilemez.
        </InfoBanner>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}

        <SectionCard title="Promosyon coin ver" subtitle="Kullanıcı arayarak bonus bakiye ekleyin veya düşün.">
          <SearchField value={search} onChangeText={(value) => { setSearch(value); setSelected(null); }} placeholder="Kullanıcı adı veya e-posta" />
          {users.loading && !users.data ? <LoadingBlock label="Aranıyor…" /> : null}
          {users.data?.rows.map((row) => (
            <ActionPill
              key={row.id}
              label={`@${row.username}${row.email ? ` · ${row.email}` : ''}`}
              icon={selected?.id === row.id ? 'checkmark-circle' : 'person'}
              tone={selected?.id === row.id ? 'accent' : 'neutral'}
              onPress={() => setSelected(row)}
            />
          ))}
          {selected ? (
            <AppText variant="caption" color={colors.success}>
              Seçili: @{selected.username}
            </AppText>
          ) : null}
          <Row label="Bonus coin (pozitif veya negatif)">
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="orn: 100"
              placeholderTextColor={colors.muted}
              keyboardType="numbers-and-punctuation"
              style={styles.field}
            />
          </Row>
          {error && !sheetOpen ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <ActionPill label="Coin ver" icon="gift" onPress={openSheet} />
        </SectionCard>

        <SectionCard title="Son promosyon dağıtımları" subtitle="Yönetici düzeltmeleri denetim kaydına yazılır.">
          {history.loading && !history.data ? <LoadingBlock /> : null}
          {history.data?.rows.map((row) => (
            <View
              key={row.id}
              style={{ paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, gap: 2 }}
            >
              <AppText variant="caption">
                @{row.username ?? shortId(row.user_id)} · {row.coin_kind === 'bonus' ? 'bonus' : 'satın alınan'} ·{' '}
                {row.delta > 0 ? '+' : ''}
                {fmtNumber(row.delta)}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {fmtDateTime(row.created_at)} · bakiye {fmtNumber(row.balance_before)} → {fmtNumber(row.balance_after)}
              </AppText>
            </View>
          ))}
          {history.data && history.data.rows.length === 0 ? <EmptyBlock title="Promosyon kaydı yok" /> : null}
        </SectionCard>
      </ScrollView>

      <ReasonSheet
        visible={sheetOpen}
        title="Promosyon coin onayı"
        description={selected ? `@${selected.username} hesabına bonus coin işlenecek.` : undefined}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Onayla ve uygula"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setSheetOpen(false);
            setReason('');
          }
        }}
        onConfirm={grant}
      >
        <KeyValueList
          rows={[
            { label: 'Kullanıcı', value: selected ? `@${selected.username}` : '—' },
            { label: 'Bonus delta', value: `${Number.parseInt(amount, 10) > 0 ? '+' : ''}${fmtNumber(Number.parseInt(amount, 10) || 0)}` },
            { label: 'Seviye etkisi', value: 'Yok (yalnızca satın alınan coinler sayılır)' },
          ]}
        />
      </ReasonSheet>
    </View>
  );
}

interface PackageDraft {
  id: string;
  code: string;
  name: string;
  price: string;
  base: string;
  bonus: string;
  sort: string;
  active: boolean;
  highlighted: boolean;
  storeProductId: string;
  androidVisible: boolean;
  iosVisible: boolean;
}

/** Kart altındaki tek satırlık mağaza özeti: SKU + hangi vitrinlerde göründüğü. */
function storeSummary(pkg: CoinPackage): string {
  if (!pkg.store_product_id) return 'mağaza ürünü atanmadı';
  const stores = [
    pkg.android_visible === false ? null : 'Play',
    pkg.ios_visible === false ? null : 'App Store',
  ].filter(Boolean);
  return `${pkg.store_product_id} · ${stores.length ? stores.join(' + ') : 'hiçbir vitrinde değil'}`;
}

function toDraft(pkg: CoinPackage): PackageDraft {
  return {
    id: pkg.id,
    code: pkg.code,
    name: pkg.name,
    price: (pkg.price_minor / 100).toFixed(2),
    base: String(pkg.base_coins),
    bonus: String(pkg.bonus_coins),
    sort: String(pkg.sort_order),
    active: pkg.active,
    highlighted: pkg.highlighted,
    storeProductId: pkg.store_product_id ?? '',
    androidVisible: pkg.android_visible !== false,
    iosVisible: pkg.ios_visible !== false,
  };
}

function Packages() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<{ rows: CoinPackage[] }>('admin_list_coin_packages'), []));
  const [draft, setDraft] = useState<PackageDraft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = has('coin_packages.manage');

  const save = async () => {
    if (!draft) return;
    const priceMinor = Math.round(Number.parseFloat(draft.price) * 100);
    const base = Number.parseInt(draft.base, 10);
    const bonus = Number.parseInt(draft.bonus, 10);
    const sort = Number.parseInt(draft.sort, 10);
    if (!Number.isFinite(priceMinor) || priceMinor <= 0 || Number.isNaN(base) || Number.isNaN(bonus) || Number.isNaN(sort)) {
      setError('Fiyat ve coin değerleri geçerli sayı olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_coin_package', {
        p_id: draft.id || null,
        p_code: draft.code.trim(),
        p_name: draft.name.trim(),
        p_price_minor: priceMinor,
        p_base_coins: base,
        p_bonus_coins: bonus,
        p_active: draft.active,
        p_sort_order: sort,
        p_highlighted: draft.highlighted,
        p_store_product_id: draft.storeProductId.trim() || null,
        p_android_visible: draft.androidVisible,
        p_ios_visible: draft.iosVisible,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setDraft(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('coin_packages.view')) return <InfoBanner>Coin paketleri için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Paket bulunamadı" /> : null}
        {query.data?.rows.map((pkg) => (
          <SectionCard
            key={pkg.id}
            title={`${pkg.name} · ${fmtMoney(pkg.price_minor, pkg.currency)}`}
            subtitle={`${pkg.code} · ${fmtNumber(pkg.total_coins)} coin`}
            right={<StatusBadge label={pkg.active ? 'Aktif' : 'Pasif'} tone={pkg.active ? 'success' : 'neutral'} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              {fmtNumber(pkg.base_coins)} temel + {fmtNumber(pkg.bonus_coins)} bonus · {pkg.paid_purchase_count} satış
              {pkg.highlighted ? ' · öne çıkan' : ''}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {storeSummary(pkg)}
            </AppText>
            {canManage ? (
              <ActionPill label="Düzenle" icon="create" onPress={() => { setError(null); setReason(''); setDraft(toDraft(pkg)); }} />
            ) : null}
          </SectionCard>
        ))}
      </ScrollView>

      <ReasonSheet
        visible={draft !== null}
        title="Coin paketini düzenle"
        description="Fiyat ve coin miktarları mobil istemcide anında güncellenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !draft?.code.trim() || !draft?.name.trim()}
        onCancel={() => {
          if (!busy) {
            setDraft(null);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {draft ? (
          <>
            <Row label="Kod">
              <TextInput value={draft.code} onChangeText={(value) => setDraft({ ...draft, code: value })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label="Ad">
              <TextInput value={draft.name} onChangeText={(value) => setDraft({ ...draft, name: value })} style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label={`Fiyat (${'$'})`}>
              <TextInput value={draft.price} onChangeText={(value) => setDraft({ ...draft, price: value })} keyboardType="decimal-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label="Temel coin">
              <TextInput value={draft.base} onChangeText={(value) => setDraft({ ...draft, base: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label="Bonus coin">
              <TextInput value={draft.bonus} onChangeText={(value) => setDraft({ ...draft, bonus: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label="Sıra">
              <TextInput value={draft.sort} onChangeText={(value) => setDraft({ ...draft, sort: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <Row label="Mağaza ürün kimliği">
              <TextInput value={draft.storeProductId} onChangeText={(value) => setDraft({ ...draft, storeProductId: value })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            </Row>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill label={draft.active ? 'Aktif ✓' : 'Aktif yap'} tone={draft.active ? 'accent' : 'neutral'} onPress={() => setDraft({ ...draft, active: true })} />
              <ActionPill label={draft.active ? 'Pasif yap' : 'Pasif ✓'} tone={draft.active ? 'neutral' : 'danger'} onPress={() => setDraft({ ...draft, active: false })} />
            </View>
            <ActionPill label={draft.highlighted ? 'Öne çıkan ✓' : 'Öne çıkar'} tone="neutral" onPress={() => setDraft({ ...draft, highlighted: !draft.highlighted })} />
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <ActionPill
                label={draft.androidVisible ? 'Play vitrinde ✓' : 'Play vitrinde değil'}
                tone={draft.androidVisible ? 'accent' : 'neutral'}
                onPress={() => setDraft({ ...draft, androidVisible: !draft.androidVisible })}
              />
              <ActionPill
                label={draft.iosVisible ? 'App Store vitrinde ✓' : 'App Store vitrinde değil'}
                tone={draft.iosVisible ? 'accent' : 'neutral'}
                onPress={() => setDraft({ ...draft, iosVisible: !draft.iosVisible })}
              />
            </View>
            <AppText variant="small" color={colors.textSecondary} style={styles.storeNote}>
              Mağaza ürününü Play Console veya App Store Connect&#39;te oluşturup Etkin yapın, burada
              yalnızca satıldığı mağazaları işaretleyin. 1.2.2 ve üstü sürümler kataloğu ve ürün
              kimliklerini sunucudan okur; yeni paket için uygulama derlemesi gerekmez.
            </AppText>
          </>
        ) : null}
      </ReasonSheet>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
  storeNote: {
    lineHeight: 17,
  },
}));

function Ledger() {
  const { has } = useAdmin();
  const [entryType, setEntryType] = useState('');
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () =>
      adminRpc<Paged<LedgerRow>>('admin_list_coin_ledger', {
        p_entry_type: entryType || null,
        p_limit: 25,
        p_offset: offset,
      }),
    [entryType, offset]
  );
  const query = useAdminQuery(load);

  if (!has('finance.view')) return <InfoBanner>Coin hareketleri için finans yetkisi gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...COIN_ENTRY_OPTIONS]}
        value={entryType}
        onChange={(value) => {
          setEntryType(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Coin hareketi yok" /> : null}
        {query.data?.rows.map((row) => {
          const meta = coinEntry(row.entry_type);
          const positive = row.delta > 0;
          return (
            <SectionCard
              key={row.id}
              title={`@${row.username ?? shortId(row.user_id)} · ${meta.label}`}
              subtitle={fmtDateTime(row.created_at)}
              right={<AppText variant="title" color={positive ? colors.success : colors.danger}>{positive ? '+' : ''}{fmtCoins(row.delta)}</AppText>}
            >
              <AppText variant="small" color={colors.textSecondary}>
                {row.coin_kind === 'bonus' ? 'Bonus' : 'Satın alınan'} · bakiye {fmtNumber(row.balance_before)} → {fmtNumber(row.balance_after)} · {row.status}
              </AppText>
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
    </View>
  );
}
