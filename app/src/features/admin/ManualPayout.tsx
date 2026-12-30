import { useCallback, useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminErrorMessage,
  adminRpc,
  newIdempotencyKey,
  type Paged,
  type UserRow,
} from '@/features/admin/api';
import {
  PayoutMethodForm,
  type PayoutMethodDraft,
} from '@/features/admin/PayoutMethodForm';
import { fmtDateTime, fmtMoney, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  cryptoAssetLabel,
  cryptoNetworkLabel,
  kycStatus,
  withdrawalStatus,
} from '@/features/admin/labels';
import {
  ActionPill,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SearchField,
  SectionCard,
  SectionTitle,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * "Manuel Ödeme" sekmesi — yönetici, kullanıcıya banka/kripto üzerinden elle
 * para gönderdiğinde buradan "ödendi" olarak kaydeder
 * (admin_manual_payout, 20270507000000_admin_payout_method_and_manual_payout.sql).
 *
 * Tek işlemde:
 *  - çekilebilir bakiye ödenen tutar kadar düşer (tutar boşsa tüm bakiye = sıfırla),
 *  - ödenenlere aktarılır,
 *  - tamamlanmış ("completed" / kullanıcı ekstresinde "Ödendi") çekim kaydı oluşur,
 *  - kullanıcıya "ödeme gönderildi" bildirimi gider ve denetim kaydı yazılır.
 *
 * Kullanıcının ödeme bilgisi eksikse aynı ekrandan eklenir/düzeltilir
 * (admin_upsert_payout_method). Açık çekim talebi varken manuel ödeme yapılamaz.
 */

interface PayoutMethodRow extends PayoutMethodDraft {
  active: boolean;
  address_last4: string | null;
  created_at: string;
  updated_at: string;
}

interface PayoutUserDetail {
  profile: {
    user_id: string;
    username: string | null;
    email: string | null;
    country_code: string | null;
    language: string | null;
    member_since: string;
  };
  wallet: {
    pending_minor: number;
    available_minor: number;
    in_transaction_minor: number;
    withdrawn_minor: number;
    updated_at: string | null;
  };
  kyc: { status: string };
  methods: PayoutMethodRow[];
  open_withdrawal: { id: string; amount_minor: number; currency: string; status: string } | null;
  withdrawals: {
    id: string;
    amount_minor: number;
    currency: string;
    status: string;
    provider: string | null;
    provider_reference: string | null;
    requested_at: string;
    resolved_at: string | null;
  }[];
}

interface ManualPayoutResult {
  id: string;
  user_id: string;
  amount_minor: number;
  status: string;
  provider_reference: string | null;
  available_minor: number;
  withdrawn_minor: number;
  reused: boolean;
}

const METHOD_LABELS: Record<string, string> = {
  iban: 'IBAN',
  local_transfer: 'Yerel hesap',
  custom: 'Serbest ödeme bilgisi',
  crypto: 'Kripto adresi',
};

function methodLabel(kind: string | null | undefined): string {
  if (!kind) return 'Ödeme bilgisi';
  return METHOD_LABELS[kind] ?? kind;
}

function methodTitle(m: PayoutMethodRow): string {
  if (m.method === 'crypto') {
    return `${cryptoAssetLabel(m.asset)} · ${cryptoNetworkLabel(m.network)}`;
  }
  return m.bank_name || methodLabel(m.method);
}

function maskedDestination(m: PayoutMethodRow): string {
  if (m.method === 'crypto') {
    return `${(m.asset ?? 'usdt').toUpperCase()} · •••• ${m.address ? m.address.slice(-4) : ''}`;
  }
  if (m.method === 'iban') {
    return m.iban ? `•••• ${m.iban.slice(-4)}` : '—';
  }
  if (m.method === 'custom') {
    const text = (m.payout_details ?? '').replace(/\s+/g, ' ').trim();
    return text.length > 34 ? `${text.slice(0, 33)}…` : text || '—';
  }
  return m.account_number ? `•••• ${m.account_number.slice(-4)}` : '—';
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

const INPUT_STYLE = {
  height: 46,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surfaceStrong,
  paddingHorizontal: spacing.md,
  color: colors.text,
  fontSize: 15,
} as const;

export function ManualPayout() {
  const { has } = useAdmin();
  const canView = has('withdrawals.view');
  const canManage = has('withdrawals.manage');

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [userId, setUserId] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [methodId, setMethodId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PayoutMethodRow | null>(null);

  const searchEnabled = canManage && !userId && debounced.trim().length >= 2;
  const searchLoad = useCallback(
    () =>
      adminRpc<Paged<UserRow>>('admin_list_users', {
        p_search: debounced.trim(),
        p_limit: 8,
        p_offset: 0,
      }),
    [debounced]
  );
  const searchQuery = useAdminQuery(searchLoad, searchEnabled);

  const detailLoad = useCallback(
    () => adminRpc<PayoutUserDetail>('admin_get_payout_user', { p_user_id: userId }),
    [userId]
  );
  const detailQuery = useAdminQuery(detailLoad, canManage && Boolean(userId));
  const { reload: reloadDetail } = detailQuery;

  // Seçili kullanıcının cüzdanı 10 saniyede bir tazelenir ("canlı cüzdan").
  useEffect(() => {
    if (!userId || !canManage) return;
    const timer = setInterval(() => reloadDetail(), 10_000);
    return () => clearInterval(timer);
  }, [userId, canManage, reloadDetail]);

  const pickUser = (id: string) => {
    setUserId(id);
    setAmount('');
    setMethodId('');
    setReference('');
    setNote('');
    setError(null);
    setNotice(null);
    setFormOpen(false);
    setEditing(null);
  };

  const clearUser = () => {
    setUserId(null);
    setAmount('');
    setMethodId('');
    setReference('');
    setNote('');
    setError(null);
    setNotice(null);
    setFormOpen(false);
    setEditing(null);
  };

  if (!canView) return <InfoBanner>Manuel ödeme için yetki gerekir.</InfoBanner>;
  if (!canManage) {
    return (
      <InfoBanner tone="warning">
        Manuel ödeme yapmak için çekimleri yönetme yetkisi (withdrawals.manage) gerekir.
      </InfoBanner>
    );
  }

  const d = userId ? detailQuery.data : null;
  const activeMethods = d ? d.methods.filter((m) => m.active) : [];
  const available = d?.wallet.available_minor ?? 0;
  const openWithdrawal = d?.open_withdrawal ?? null;

  const parsedAmount = amount.trim() ? parseAmountMinor(amount) : available > 0 ? available : null;
  const amountValid = parsedAmount !== null && parsedAmount >= 1 && parsedAmount <= available;
  const remaining = amountValid && parsedAmount !== null ? available - parsedAmount : null;

  const chosenMethod = activeMethods.find((m) => m.id === methodId) ?? null;

  const resetMoneyFields = () => {
    setAmount('');
    setReference('');
    setNote('');
    setConfirmOpen(false);
  };

  const submit = async () => {
    if (!userId || busy || !amountValid || parsedAmount === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await adminRpc<ManualPayoutResult>('admin_manual_payout', {
        p_user_id: userId,
        p_amount_minor: parsedAmount,
        p_payout_method_id: methodId || null,
        p_provider_reference: reference.trim() || null,
        p_note: note.trim() || null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setBusy(false);
      resetMoneyFields();
      setNotice(
        result.reused
          ? `Bu işlem daha önce kaydedilmişti: ${fmtMoney(result.amount_minor)}.`
          : `Ödendi olarak kaydedildi: ${fmtMoney(result.amount_minor)} · Yeni çekilebilir bakiye: ${fmtMoney(result.available_minor)} · Toplam ödenen: ${fmtMoney(result.withdrawn_minor)}.`
      );
      reloadDetail();
    } catch (caught) {
      setBusy(false);
      setConfirmOpen(false);
      setError(
        caught instanceof Error && caught.message.includes('payout_method_not_found')
          ? 'Kullanıcının aktif ödeme bilgisi yok. Önce “Ödeme bilgisi ekle” ile ekleyin.'
          : caught instanceof Error && caught.message.includes('withdrawal_already_open')
            ? 'Kullanıcının açık bir çekim talebi var. Önce “Çekimler” sekmesinden onu sonuçlandırın.'
            : caught instanceof Error && caught.message.includes('insufficient_earnings')
              ? 'Çekilebilir bakiye bu tutar için yetersiz. Tutarı veya bakiyeyi kontrol edin.'
              : adminErrorMessage(caught)
      );
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        <InfoBanner>
          Kullanıcıya banka/kripto üzerinden elle gönderdiğiniz ödemeyi buradan “ödendi” olarak
          kaydedin: tutar çekilebilir bakiyeden düşer, kullanıcının hesap ekstresine “Ödendi” olarak
          geçer ve kullanıcıya bildirim gider. Tutarı boş bırakırsanız cüzdandaki tüm çekilebilir
          bakiye ödenir (cüzdan sıfırlanır).
        </InfoBanner>

        {!userId ? (
          <>
            <SearchField
              value={search}
              onChangeText={setSearch}
              placeholder="Kullanıcı adı, e-posta veya isim ara (en az 2 harf)"
            />
            {debounced.trim().length < 2 ? (
              <AppText variant="small" color={colors.muted}>
                Ödeme yapmak istediğiniz kullanıcıyı arayın.
              </AppText>
            ) : null}
            {searchEnabled && searchQuery.loading && !searchQuery.data ? <LoadingBlock /> : null}
            {searchEnabled && searchQuery.error && !searchQuery.data ? (
              <ErrorBlock message={searchQuery.error} onRetry={searchQuery.reload} />
            ) : null}
            {searchQuery.data && searchEnabled && searchQuery.data.rows.length === 0 ? (
              <EmptyBlock title="Kullanıcı bulunamadı" />
            ) : null}
            {searchEnabled
              ? searchQuery.data?.rows.map((row) => (
                  <SectionCard
                    key={row.id}
                    title={`@${row.username}`}
                    subtitle={`${row.email ?? '—'}${row.country_code ? ` · ${row.country_code}` : ''}`}
                    right={<StatusBadge label={kycStatus(row.kyc_status).label} tone={kycStatus(row.kyc_status).tone} />}
                  >
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                      <ActionPill label="Ödeme ekranını aç" onPress={() => pickUser(row.id)} />
                    </View>
                  </SectionCard>
                ))
              : null}
          </>
        ) : null}

        {userId && detailQuery.loading && !d ? (
          <LoadingBlock label="Kullanıcı cüzdanı yükleniyor…" />
        ) : null}
        {userId && detailQuery.error && !d ? (
          <ErrorBlock message={detailQuery.error} onRetry={detailQuery.reload} />
        ) : null}

        {d ? (
          <>
            {notice ? <InfoBanner>{notice}</InfoBanner> : null}
            {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}

            <SectionCard
              title={`@${d.profile.username ?? shortId(userId ?? '')}`}
              subtitle={`${d.profile.email ?? '—'}${d.profile.country_code ? ` · ${d.profile.country_code}` : ''} · Üye: ${fmtDateTime(d.profile.member_since)}`}
              right={
                <StatusBadge
                  label={kycStatus(d.kyc.status).label}
                  tone={kycStatus(d.kyc.status).tone}
                />
              }
            >
              <KeyValueList
                rows={[
                  {
                    label: 'Çekilebilir',
                    value: (
                      <AppText variant="body" style={{ fontWeight: '700' }}>
                        {fmtMoney(d.wallet.available_minor)}
                      </AppText>
                    ),
                  },
                  { label: 'Beklemede', value: fmtMoney(d.wallet.pending_minor) },
                  { label: 'İşlemde', value: fmtMoney(d.wallet.in_transaction_minor) },
                  { label: 'Ödenen', value: fmtMoney(d.wallet.withdrawn_minor) },
                ]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill label="Başka kullanıcı seç" tone="neutral" onPress={clearUser} />
              </View>
            </SectionCard>

            {d.kyc.status !== 'verified' ? (
              <InfoBanner tone="warning">
                Bu kullanıcı kimlik doğrulamasını (KYC) tamamlamadı. Yine de manuel ödeme
                kaydedebilirsiniz; KYC durumu denetim kaydına yazılır, bilgileri iki kez kontrol
                edin.
              </InfoBanner>
            ) : null}

            {openWithdrawal ? (
              <InfoBanner tone="warning">
                Kullanıcının açık çekim talebi var: {fmtMoney(openWithdrawal.amount_minor, openWithdrawal.currency)} ·{' '}
                {withdrawalStatus(openWithdrawal.status).label}. Manuel ödeme için önce “Çekimler”
                sekmesinden bu talebi sonuçlandırın.
              </InfoBanner>
            ) : null}

            <SectionTitle>Ödeme bilgileri ({d.methods.length})</SectionTitle>
            {formOpen || editing ? (
              <PayoutMethodForm
                key={editing?.id ?? 'new'}
                userId={userId ?? ''}
                existing={editing}
                defaultCountry={d.profile.country_code}
                onSaved={(result) => {
                  setFormOpen(false);
                  setEditing(null);
                  setMethodId(result.id);
                  setNotice(
                    result.created
                      ? 'Ödeme bilgisi eklendi.'
                      : 'Ödeme bilgisi güncellendi.'
                  );
                  reloadDetail();
                }}
                onCancel={() => {
                  setFormOpen(false);
                  setEditing(null);
                }}
              />
            ) : null}

            {d.methods.length === 0 && !formOpen ? (
              <InfoBanner tone="warning">
                Kullanıcının kayıtlı ödeme bilgisi yok. Manuel ödeme yapabilmek için önce ödeme
                bilgisini ekleyin.
              </InfoBanner>
            ) : null}

            {d.methods.map((m) => (
              <SectionCard
                key={m.id}
                title={methodTitle(m)}
                subtitle={`${methodLabel(m.method)}${m.is_default ? ' · Varsayılan' : ''}${m.active ? '' : ' · Pasif'}`}
                right={
                  editing?.id === m.id ? (
                    <StatusBadge label="Düzenleniyor" tone="accent" />
                  ) : undefined
                }
              >
                <KeyValueList
                  rows={
                    m.method === 'crypto'
                      ? [
                          { label: 'Alıcı', value: m.account_holder },
                          {
                            label: 'Varlık / ağ',
                            value: `${cryptoAssetLabel(m.asset)} · ${cryptoNetworkLabel(m.network)}`,
                          },
                          { label: 'Adres', value: m.address ?? `•••• ${m.address_last4 ?? ''}` },
                          { label: 'Ülke', value: m.bank_country },
                        ]
                      : [
                          { label: 'Alıcı', value: m.account_holder },
                          { label: 'Banka / kurum', value: m.bank_name ?? '—' },
                          { label: 'IBAN', value: m.iban ?? '—' },
                          { label: 'Hesap numarası', value: m.account_number ?? '—' },
                          { label: 'Banka adresi', value: m.bank_address ?? '—' },
                          { label: 'Ödeme bilgileri', value: m.payout_details ?? '—' },
                          { label: 'Not', value: m.note ?? '—' },
                          { label: 'Ülke', value: m.bank_country },
                        ]
                  }
                />
                {!formOpen && !editing ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <ActionPill
                      label="Düzenle"
                      tone="neutral"
                      onPress={() => {
                        setFormOpen(false);
                        setEditing(m);
                      }}
                    />
                  </View>
                ) : null}
              </SectionCard>
            ))}

            {!formOpen && !editing ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Ödeme bilgisi ekle"
                  icon="add-circle-outline"
                  onPress={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                />
              </View>
            ) : null}

            {!openWithdrawal && available > 0 ? (
              <SectionCard
                title="Manuel ödeme kaydet"
                subtitle="Tutar çekilebilir bakiyeden düşer; kayıt “Ödendi” olarak ekstreye işlenir."
              >
                {activeMethods.length === 0 ? (
                  <InfoBanner tone="warning">
                    Ödeme yapabilmek için önce yukarıdan ödeme bilgisi ekleyin.
                  </InfoBanner>
                ) : (
                  <>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Ödenecek tutar (USD) · boş bırakılırsa tüm bakiye ({fmtMoney(available)}) ödenir
                      ve cüzdan sıfırlanır
                    </AppText>
                    <TextInput
                      value={amount}
                      onChangeText={setAmount}
                      placeholder={(available / 100).toFixed(2)}
                      placeholderTextColor={colors.muted}
                      keyboardType="decimal-pad"
                      style={INPUT_STYLE}
                    />
                    {amount.trim() && !amountValid ? (
                      <AppText variant="small" color={colors.danger}>
                        Geçerli bir tutar girin (en fazla 2 ondalık, çekilebilir bakiyeden fazla
                        olamaz).
                      </AppText>
                    ) : null}
                    {amountValid && remaining !== null && parsedAmount !== null ? (
                      <AppText variant="small" color={colors.textSecondary}>
                        Ödenecek: {fmtMoney(parsedAmount)} · Kalan çekilebilir: {fmtMoney(remaining)}
                      </AppText>
                    ) : null}

                    <AppText variant="caption" color={colors.textSecondary}>
                      Ödeme yöntemi (kayıt anında hedef dondurulur)
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                      <ActionPill
                        label="Varsayılan yöntem"
                        tone={methodId === '' ? 'accent' : 'neutral'}
                        disabled={busy}
                        onPress={() => setMethodId('')}
                      />
                      {activeMethods.map((m) => (
                        <ActionPill
                          key={m.id}
                          label={`${methodLabel(m.method)} · ${maskedDestination(m)}`}
                          tone={methodId === m.id ? 'accent' : 'neutral'}
                          disabled={busy}
                          onPress={() => setMethodId(m.id)}
                        />
                      ))}
                    </View>

                    <AppText variant="caption" color={colors.textSecondary}>
                      İşlem referansı / dekont no (isteğe bağlı)
                    </AppText>
                    <TextInput
                      value={reference}
                      onChangeText={setReference}
                      placeholder="Örn. BANK-REF-001"
                      placeholderTextColor={colors.muted}
                      autoCapitalize="characters"
                      maxLength={200}
                      style={INPUT_STYLE}
                    />

                    <AppText variant="caption" color={colors.textSecondary}>
                      Not (isteğe bağlı, denetim kaydına yazılır)
                    </AppText>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      placeholder="Örn. Havale ile gönderildi"
                      placeholderTextColor={colors.muted}
                      maxLength={300}
                      style={INPUT_STYLE}
                    />

                    <Button
                      label={
                        amountValid && parsedAmount !== null
                          ? `Ödendi olarak kaydet · ${fmtMoney(parsedAmount)}`
                          : 'Ödendi olarak kaydet'
                      }
                      disabled={!amountValid || busy}
                      onPress={() => setConfirmOpen(true)}
                    />
                  </>
                )}
              </SectionCard>
            ) : null}

            {!openWithdrawal && available <= 0 ? (
              <InfoBanner>
                {d.wallet.pending_minor > 0
                  ? `Kullanıcının ${fmtMoney(d.wallet.pending_minor)} bekleyen kazancı var; çekilebilir hale gelince manuel ödeme kaydedebilirsiniz.`
                  : 'Bu kullanıcı için ödenecek çekilebilir bakiye yok.'}
              </InfoBanner>
            ) : null}

            <SectionTitle>Son çekimler ({d.withdrawals.length})</SectionTitle>
            {d.withdrawals.length === 0 ? (
              <AppText variant="small" color={colors.muted}>
                Henüz çekim kaydı yok.
              </AppText>
            ) : (
              d.withdrawals.slice(0, 10).map((w) => {
                const meta = withdrawalStatus(w.status);
                return (
                  <SectionCard
                    key={w.id}
                    title={`${fmtMoney(w.amount_minor, w.currency)} · ${fmtDateTime(w.requested_at)}`}
                    subtitle={`${shortId(w.id)}${w.provider_reference ? ` · ${w.provider_reference}` : ''}${w.provider ? ` · ${w.provider}` : ''}`}
                    right={<StatusBadge label={meta.label} tone={meta.tone} />}
                  >
                    {w.resolved_at ? (
                      <AppText variant="small" color={colors.textSecondary}>
                        Sonuçlandı: {fmtDateTime(w.resolved_at)}
                      </AppText>
                    ) : null}
                  </SectionCard>
                );
              })
            )}
          </>
        ) : null}
      </ScrollView>

      <Sheet
        visible={confirmOpen && d !== null}
        title="Manuel ödeme onayı"
        subtitle="Bu işlem geri alınamaz; denetim kaydına yazılır."
        onClose={() => {
          if (!busy) setConfirmOpen(false);
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <Button
              label={busy ? 'Kaydediliyor…' : 'Ödendi olarak kaydet'}
              loading={busy}
              disabled={busy || !amountValid}
              onPress={() => void submit()}
            />
            <Button
              label="Vazgeç"
              variant="secondary"
              disabled={busy}
              onPress={() => setConfirmOpen(false)}
            />
          </View>
        }
      >
        {d && parsedAmount !== null ? (
          <>
            <KeyValueList
              rows={[
                { label: 'Kullanıcı', value: `@${d.profile.username ?? shortId(d.profile.user_id)}` },
                { label: 'Ödenecek tutar', value: fmtMoney(parsedAmount) },
                {
                  label: 'Ödeme yöntemi',
                  value: chosenMethod
                    ? `${methodLabel(chosenMethod.method)} · ${maskedDestination(chosenMethod)}`
                    : 'Varsayılan yöntem',
                },
                { label: 'Yeni çekilebilir', value: fmtMoney(Math.max(available - parsedAmount, 0)) },
                { label: 'Yeni toplam ödenen', value: fmtMoney(d.wallet.withdrawn_minor + parsedAmount) },
                ...(reference.trim() ? [{ label: 'Referans', value: reference.trim() }] : []),
                ...(note.trim() ? [{ label: 'Not', value: note.trim() }] : []),
              ]}
            />
            <InfoBanner>
              Tutar çekilebilir bakiyeden düşülür, “Ödendi” olarak kullanıcının hesap ekstresine
              işlenir ve kullanıcıya “ödeme gönderildi” bildirimi gider.
            </InfoBanner>
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
