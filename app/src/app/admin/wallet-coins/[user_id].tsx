import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtDuration, fmtMoney, fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { accountStatus, callStatus, coinEntry, withdrawalStatus } from '@/features/admin/labels';
import { fetchWalletProvenance, walletDateInput, walletMovementDetail, walletSourceLabel } from '@/features/admin/walletCoins';
import { createWalletCoinsPdf, shareWalletCoinsPdf } from '@/features/admin/walletCoinsPdf';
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
  SectionCard,
  SectionTitle,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'ozet', label: 'Özet' },
  { key: 'hareketler', label: 'Hareketler' },
  { key: 'kazanclar', label: 'Kazançlar' },
  { key: 'gorusmeler', label: 'Görüşmeler' },
  { key: 'hediyeler', label: 'Hediyeler' },
  { key: 'cekimler', label: 'Çekimler' },
] as const;

const LIMIT_OPTIONS = [
  { value: '100', label: '100 kayıt' },
  { value: '300', label: '300 kayıt' },
  { value: '500', label: '500 kayıt' },
];

export default function AdminWalletCoinsDetailScreen() {
  const { has } = useAdmin();
  const router = useRouter();
  const params = useLocalSearchParams<{ user_id?: string | string[] }>();
  const userId = typeof params.user_id === 'string' ? params.user_id : params.user_id?.[0] ?? '';
  const canView = has('users.view') && has('finance.view');
  const [rawTab, setTab] = useState<string>('ozet');
  const canTab = useAdminTabGate('wallet_coins');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab;

  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [limit, setLimit] = useState('300');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const debouncedFrom = useDebouncedValue(fromText);
  const debouncedTo = useDebouncedValue(toText);

  const from = useMemo(() => walletDateInput(debouncedFrom), [debouncedFrom]);
  const to = useMemo(() => walletDateInput(debouncedTo, true), [debouncedTo]);
  const invalidRange =
    (debouncedFrom.trim().length > 0 && !from) || (debouncedTo.trim().length > 0 && !to);

  const load = useCallback(
    () => fetchWalletProvenance(userId, { from, to, limit: Number(limit) }),
    [userId, from, to, limit],
  );
  const query = useAdminQuery(load, canView && userId.length > 0 && !invalidRange);
  const data = query.data;

  const copyValue = async (value: string, label: string) => {
    await Clipboard.setStringAsync(value);
    setNotice(`${label} panoya kopyalandı.`);
  };

  const exportPdf = async () => {
    if (!data || pdfBusy) return;
    setPdfBusy(true);
    try {
      const pdf = await createWalletCoinsPdf(data);
      await shareWalletCoinsPdf(pdf.uri, 'Coin kaynağı raporu');
      setNotice(`PDF hazır: ${pdf.filename}`);
    } catch (error) {
      setNotice(adminErrorMessage(error));
    } finally {
      setPdfBusy(false);
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Coin Kaynağı" />
        <InfoBanner tone="warning">Bu ekranı görüntüleme yetkiniz yok (users.view + finance.view gerekir).</InfoBanner>
      </AdminPage>
    );
  }

  if (!userId) {
    return (
      <AdminPage>
        <AdminHeader title="Coin Kaynağı" fallbackHref="/admin/wallet-coins" />
        <ErrorBlock message="Geçersiz kullanıcı kimliği." onRetry={() => undefined} />
      </AdminPage>
    );
  }

  const identity = data?.identity;
  const rec = data?.reconciliation;
  const wallet = data?.wallet;
  const earningsWallet = data?.earnings_wallet;
  const acc = accountStatus(identity?.account_status);

  return (
    <AdminPage>
      <AdminHeader
        title="Coin Kaynağı"
        subtitle={identity ? `@${identity.username ?? shortLabel(userId)}` : shortLabel(userId)}
        fallbackHref="/admin/wallet-coins"
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
      >
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Input
                label="Başlangıç (YYYY-MM-DD)"
                value={fromText}
                onChangeText={setFromText}
                placeholder="2026-01-01"
                autoCapitalize="none"
                maxLength={10}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Bitiş (YYYY-MM-DD)"
                value={toText}
                onChangeText={setToText}
                placeholder="2026-12-31"
                autoCapitalize="none"
                maxLength={10}
              />
            </View>
          </View>
          <ChipBar options={LIMIT_OPTIONS} value={limit} onChange={setLimit} />
          {invalidRange ? (
            <InfoBanner tone="warning">Tarih aralığı YYYY-MM-DD biçiminde olmalı; filtre uygulanmadı.</InfoBanner>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Veri üretimi: {data ? fmtDateTime(data.generated_at) : '—'}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              <ActionPill
                label={query.loading ? 'Yenileniyor…' : 'Yenile'}
                icon="refresh"
                tone="neutral"
                disabled={query.loading || invalidRange}
                onPress={query.reload}
              />
              <ActionPill
                label={pdfBusy ? 'PDF…' : 'PDF indir'}
                icon="document-text-outline"
                tone="accent"
                disabled={!data || pdfBusy}
                onPress={exportPdf}
              />
            </View>
          </View>
          {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
        </View>

        {query.loading && !data ? (
          <LoadingBlock />
        ) : query.error && !data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : data && identity ? (
          <>
            <SectionCard
              title={identity.display_name ?? identity.username ?? 'Kullanıcı'}
              subtitle={identity.username ? `@${identity.username}` : undefined}
              right={<Avatar uri={identity.avatar_url} name={identity.display_name ?? identity.username} userId={identity.user_id} size={44} />}
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <Badge label={acc.label} tone={acc.tone} />
                {identity.country_code ? <Badge label={identity.country_code.toUpperCase()} tone="neutral" /> : null}
                {identity.language ? <Badge label={identity.language.toUpperCase()} tone="neutral" /> : null}
              </View>
              <AppText selectable variant="small" color={colors.textSecondary}>
                {identity.user_id}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                <ActionPill
                  label="ID kopyala"
                  icon="copy-outline"
                  tone="neutral"
                  onPress={() => copyValue(identity.user_id, 'Kullanıcı ID')}
                />
                <ActionPill
                  label="Profili aç"
                  icon="person-outline"
                  tone="neutral"
                  onPress={() => router.push(`/admin/users/${identity.user_id}`)}
                />
              </View>
            </SectionCard>

            <TabsBar tabs={visibleTabs.map((entry) => ({ key: entry.key, label: entry.label }))} value={tab} onChange={setTab} />

            {tab === 'ozet' ? (
              <View style={{ gap: spacing.md }}>
                {wallet ? (
                  <SectionCard title="Cüzdan">
                    <KeyValueList
                      rows={[
                        { label: 'Toplam coin', value: fmtCoins(wallet.total_coins) },
                        { label: 'Satın alınan', value: fmtNumber(wallet.purchased_coins) },
                        { label: 'Bonus', value: fmtNumber(wallet.bonus_coins) },
                        { label: 'Ömür boyu harcanan', value: fmtNumber(wallet.lifetime_spent_coins) },
                        { label: 'Güncelleme', value: fmtDateTime(wallet.updated_at) },
                      ]}
                    />
                  </SectionCard>
                ) : null}
                {earningsWallet ? (
                  <SectionCard title="Kazanç cüzdanı">
                    <KeyValueList
                      rows={[
                        { label: 'Kullanılabilir', value: fmtMoney(earningsWallet.available_minor, earningsWallet.currency ?? 'USD') },
                        { label: 'Bekleyen', value: fmtMoney(earningsWallet.pending_minor, earningsWallet.currency ?? 'USD') },
                        { label: 'İşlemde', value: fmtMoney(earningsWallet.in_transaction_minor, earningsWallet.currency ?? 'USD') },
                        { label: 'Çekilen', value: fmtMoney(earningsWallet.withdrawn_minor, earningsWallet.currency ?? 'USD') },
                        { label: 'Güncelleme', value: fmtDateTime(earningsWallet.updated_at) },
                      ]}
                    />
                  </SectionCard>
                ) : null}
                {rec ? (
                  <SectionCard title="Mutabakat (ledger vs cüzdan)">
                    <KeyValueList
                      rows={[
                        { label: 'Ledger kaydı', value: fmtNumber(rec.ledger_count) },
                        { label: 'Toplam giriş', value: fmtNumber(rec.total_in) },
                        { label: 'Toplam çıkış', value: fmtNumber(rec.total_out) },
                        { label: 'Ledger net', value: fmtNumber(rec.net) },
                        { label: 'Cüzdan toplamı', value: fmtNumber(rec.wallet_total) },
                        {
                          label: 'Sapma',
                          value: (
                            <StatusBadge
                              label={rec.drift === 0 ? 'Yok' : fmtNumber(rec.drift)}
                              tone={rec.drift === 0 ? 'success' : 'danger'}
                            />
                          ),
                        },
                        { label: 'İlk kayıt', value: fmtDateTime(rec.first_entry_at) },
                        { label: 'Son kayıt', value: fmtDateTime(rec.last_entry_at) },
                      ]}
                    />
                  </SectionCard>
                ) : null}
                <SectionTitle>Kaynak dağılımı</SectionTitle>
                {data.breakdown.length === 0 ? (
                  <EmptyBlock title="Ledger kaydı yok" />
                ) : (
                  data.breakdown.map((row) => (
                    <SectionCard key={row.entry_type} title={coinEntry(row.entry_type).label} right={<AppText style={{ fontWeight: '700' }}>{fmtNumber(row.net_coins)}</AppText>}>
                      <AppText variant="small" color={colors.textSecondary}>
                        {fmtNumber(row.count)} kayıt · +{fmtNumber(row.in_coins)} / −{fmtNumber(row.out_coins)}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {fmtDateTime(row.first_at)} → {fmtDateTime(row.last_at)}
                      </AppText>
                    </SectionCard>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'hareketler' ? (
              <View style={{ gap: spacing.md }}>
                {data.movements.length === 0 ? (
                  <EmptyBlock title="Coin hareketi yok" hint="Tarih aralığını genişletin veya limiti artırın." />
                ) : (
                  data.movements.map((row) => {
                    const detail = walletMovementDetail(row);
                    return (
                      <SectionCard
                        key={row.id}
                        title={walletSourceLabel(row.source)}
                        subtitle={`${fmtDateTime(row.created_at)} · ${coinEntry(row.entry_type).label}${row.coin_kind ? ` · ${row.coin_kind}` : ''}`}
                        right={
                          <AppText variant="title" color={row.is_income ? colors.success : colors.danger}>
                            {row.delta > 0 ? '+' : ''}
                            {fmtNumber(row.delta)}
                          </AppText>
                        }
                      >
                        <AppText variant="small" color={colors.textSecondary}>
                          Bakiye {fmtNumber(row.balance_before ?? 0)} → {fmtNumber(row.balance_after ?? 0)} · Durum: {row.status ?? '—'}
                        </AppText>
                        {row.counterparty_username ? (
                          <AppText variant="small">
                            Karşı taraf: @{row.counterparty_username}
                            {row.counterparty_name ? ` (${row.counterparty_name})` : ''}
                          </AppText>
                        ) : null}
                        {detail ? (
                          <AppText variant="small" color={colors.textSecondary}>
                            {detail}
                          </AppText>
                        ) : null}
                        {row.idempotency_key ? (
                          <ActionPill
                            label="Anahtar kopyala"
                            icon="copy-outline"
                            tone="neutral"
                            onPress={() => copyValue(row.idempotency_key!, 'Idempotency anahtarı')}
                          />
                        ) : null}
                      </SectionCard>
                    );
                  })
                )}
              </View>
            ) : null}

            {tab === 'kazanclar' ? (
              <View style={{ gap: spacing.md }}>
                {!data.permissions.earnings ? (
                  <InfoBanner tone="warning">Kazanç kayıtlarını görüntüleme yetkiniz yok (earnings.view gerekir).</InfoBanner>
                ) : data.earnings.length === 0 ? (
                  <EmptyBlock title="Kazanç kaydı yok" />
                ) : (
                  data.earnings.map((row) => (
                    <SectionCard
                      key={row.id}
                      title={coinEntry(row.entry_type).label}
                      subtitle={`${fmtDateTime(row.created_at)} · ${row.status ?? '—'}`}
                      right={
                        <AppText variant="title" color={colors.success}>
                          {fmtMoney(row.net_minor ?? 0, row.currency ?? 'USD')}
                        </AppText>
                      }
                    >
                      <AppText variant="small" color={colors.textSecondary}>
                        Brüt {fmtNumber(row.gross_coins ?? 0)} · Komisyon {fmtNumber(row.commission_coins ?? 0)} (
                        {row.commission_rate_bps != null ? `${(row.commission_rate_bps / 100).toFixed(1)}%` : '—'}) · Net{' '}
                        {fmtNumber(row.net_coins ?? 0)} coin
                      </AppText>
                      {row.peer_username ? (
                        <AppText variant="small">
                          Karşı taraf: @{row.peer_username}
                          {row.billed_seconds != null ? ` · ${fmtDuration(row.billed_seconds)}` : ''}
                        </AppText>
                      ) : null}
                    </SectionCard>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'gorusmeler' ? (
              <View style={{ gap: spacing.md }}>
                {!data.permissions.calls ? (
                  <InfoBanner tone="warning">Görüşme kayıtlarını görüntüleme yetkiniz yok (calls.view gerekir).</InfoBanner>
                ) : data.calls.length === 0 ? (
                  <EmptyBlock title="Görüşme kaydı yok" />
                ) : (
                  data.calls.map((row) => {
                    const status = callStatus(row.status);
                    return (
                      <SectionCard
                        key={row.id}
                        title={row.peer_username ? `@${row.peer_username}` : 'Kullanıcı'}
                        subtitle={`${fmtDateTime(row.created_at)} · ${row.direction === 'incoming' ? 'Gelen' : row.direction === 'outgoing' ? 'Giden' : row.direction ?? '—'}`}
                        right={<StatusBadge label={status.label} tone={status.tone} />}
                      >
                        <AppText variant="small" color={colors.textSecondary}>
                          Süre {fmtDuration(row.duration_seconds)} · Yansıtılan {fmtDuration(row.billed_seconds)} ·{' '}
                          {fmtNumber(row.charged_coins ?? 0)} coin
                          {row.shortfall_coins ? ` (eksik ${fmtNumber(row.shortfall_coins)})` : ''} · Dk.{(' ' + fmtNumber(row.price_per_minute ?? 0)).trim()}
                        </AppText>
                        {row.earnings_status ? (
                          <AppText variant="small" color={colors.muted}>
                            Kazanç durumu: {row.earnings_status}
                          </AppText>
                        ) : null}
                      </SectionCard>
                    );
                  })
                )}
              </View>
            ) : null}

            {tab === 'hediyeler' ? (
              <View style={{ gap: spacing.md }}>
                {data.gifts.length === 0 ? (
                  <EmptyBlock title="Hediye hareketi yok" />
                ) : (
                  data.gifts.map((row) => (
                    <SectionCard
                      key={row.id}
                      title={`${row.gift_name ?? 'Hediye'}${row.rarity ? ` (${row.rarity})` : ''}`}
                      subtitle={`${fmtDateTime(row.created_at)} · ${row.direction === 'sent' ? 'Gönderilen' : row.direction === 'received' ? 'Alınan' : row.direction ?? '—'} · ${row.status ?? '—'}`}
                      right={
                        <AppText variant="title" color={row.direction === 'received' ? colors.success : colors.danger}>
                          {fmtNumber(row.total_coins ?? 0)}
                        </AppText>
                      }
                    >
                      <AppText variant="small" color={colors.textSecondary}>
                        Adet {fmtNumber(row.quantity ?? 0)} · Birim {fmtNumber(row.unit_price ?? 0)} coin
                      </AppText>
                      {row.peer_username || row.target ? (
                        <AppText variant="small">Karşı taraf: {row.peer_username ? `@${row.peer_username}` : row.target}</AppText>
                      ) : null}
                    </SectionCard>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'cekimler' ? (
              <View style={{ gap: spacing.md }}>
                {!data.permissions.earnings ? (
                  <InfoBanner tone="warning">Çekim kayıtlarını görüntüleme yetkiniz yok (earnings.view gerekir).</InfoBanner>
                ) : data.withdrawals.length === 0 ? (
                  <EmptyBlock title="Çekim talebi yok" />
                ) : (
                  data.withdrawals.map((row) => {
                    const status = withdrawalStatus(row.status);
                    return (
                      <SectionCard
                        key={row.id}
                        title={fmtMoney(row.amount_minor ?? 0, row.currency ?? 'USD')}
                        subtitle={`${fmtDateTime(row.requested_at)} · ${row.provider ?? '—'}`}
                        right={<StatusBadge label={status.label} tone={status.tone} />}
                      >
                        {row.resolved_at ? (
                          <AppText variant="small" color={colors.textSecondary}>
                            Sonuç: {fmtDateTime(row.resolved_at)}
                          </AppText>
                        ) : null}
                        {row.failure_reason ? (
                          <AppText variant="small" color={colors.danger}>
                            {row.failure_reason}
                          </AppText>
                        ) : null}
                      </SectionCard>
                    );
                  })
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}

function shortLabel(value: string): string {
  return value.slice(0, 8);
}
