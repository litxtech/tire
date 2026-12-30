import { useState } from 'react';
import { View, TextInput } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { cryptoAssetLabel, cryptoNetworkLabel } from '@/features/admin/labels';
import { ActionPill, InfoBanner, SectionCard } from '@/features/admin/ui';

/**
 * Yönetici ödeme bilgisi formu — admin_upsert_payout_method RPC'sini çağırır
 * (20270507000000_admin_payout_method_and_manual_payout.sql).
 *
 * Kullanıcı IBAN / yerel hesap / kripto adresi / serbest ödeme bilgisi
 * eklememişse ya da bilgisi hatalıysa yönetici buradan tamamlar veya düzeltir.
 * Kullanıcı akışındaki doğrulamalar sunucuda aynen uygulanır; hata mesajları
 * adminErrorMessage ile Türkçeleştirilir.
 *
 * Hedef alanları (yöntem türü, IBAN, hesap no, kripto adresi, serbest bilgi)
 * açık bir çekim talebi bu yöntemi kullanırken değiştirilemez; sunucu
 * "payout_method_in_use" döner.
 */

export interface PayoutMethodDraft {
  id: string;
  method: string;
  account_holder: string;
  bank_name: string | null;
  iban: string | null;
  account_number: string | null;
  bank_country: string;
  bank_address: string | null;
  payout_details: string | null;
  note: string | null;
  is_default: boolean;
  asset: string | null;
  network: string | null;
  address: string | null;
}

export interface PayoutMethodSaveResult {
  id: string;
  created: boolean;
  method: string;
  is_default: boolean;
}

const METHOD_OPTIONS = [
  { value: 'iban', label: 'IBAN' },
  { value: 'local_transfer', label: 'Yerel hesap' },
  { value: 'crypto', label: 'Kripto adresi' },
  { value: 'custom', label: 'Serbest ödeme bilgisi' },
];

const ASSET_OPTIONS = ['usdt', 'usdc'];
const NETWORK_OPTIONS = ['tron', 'ethereum', 'polygon'];

const FIELD_STYLE = {
  height: 46,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surfaceStrong,
  paddingHorizontal: spacing.md,
  color: colors.text,
  fontSize: 15,
} as const;

const MULTILINE_STYLE = {
  minHeight: 70,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surfaceStrong,
  padding: spacing.md,
  fontSize: 15,
  color: colors.text,
  textAlignVertical: 'top',
} as const;

export function PayoutMethodForm({
  userId,
  existing,
  defaultCountry,
  onSaved,
  onCancel,
}: {
  userId: string;
  existing?: PayoutMethodDraft | null;
  /** Kullanıcının profil ülkesi; yeni kayıtta ülke alanını önceden doldurur. */
  defaultCountry?: string | null;
  onSaved: (result: PayoutMethodSaveResult) => void;
  onCancel: () => void;
}) {
  const editing = Boolean(existing);
  const [method, setMethod] = useState(existing?.method ?? 'iban');
  const [holder, setHolder] = useState(existing?.account_holder ?? '');
  const [bankName, setBankName] = useState(existing?.bank_name ?? '');
  const [iban, setIban] = useState(existing?.iban ?? '');
  const [accountNumber, setAccountNumber] = useState(existing?.account_number ?? '');
  const [country, setCountry] = useState(
    existing?.bank_country || (defaultCountry ?? '').toUpperCase()
  );
  const [bankAddress, setBankAddress] = useState(existing?.bank_address ?? '');
  const [asset, setAsset] = useState((existing?.asset ?? 'usdt').toLowerCase());
  const [network, setNetwork] = useState((existing?.network ?? 'tron').toLowerCase());
  const [address, setAddress] = useState(existing?.address ?? '');
  const [details, setDetails] = useState(existing?.payout_details ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [isDefault, setIsDefault] = useState(existing?.is_default ?? false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCrypto = method === 'crypto';
  const isCustom = method === 'custom';
  const isIban = method === 'iban';
  const isLocal = method === 'local_transfer';

  const requiredOk =
    holder.trim().length >= 2 &&
    /^[A-Za-z]{2}$/.test(country.trim()) &&
    (isIban ? bankName.trim().length > 0 && iban.trim().length > 0 : true) &&
    (isLocal ? bankName.trim().length > 0 && accountNumber.trim().length >= 4 : true) &&
    (isCrypto ? address.trim().length >= 8 : true) &&
    (isCustom ? details.trim().length >= 2 : true);

  const submit = async () => {
    if (busy || !requiredOk) return;
    setBusy(true);
    setError(null);
    try {
      const result = await adminRpc<PayoutMethodSaveResult>('admin_upsert_payout_method', {
        p_user_id: userId,
        p_id: existing?.id ?? null,
        p_method: method,
        p_account_holder: holder.trim(),
        p_bank_name: isIban || isLocal || isCustom ? bankName.trim() || null : null,
        p_iban: isIban ? iban.trim() : null,
        p_account_number: isLocal ? accountNumber.trim() : null,
        p_bank_country: country.trim().toUpperCase(),
        p_bank_address: isIban || isLocal ? bankAddress.trim() || null : null,
        p_is_default: isDefault,
        p_asset: isCrypto ? asset : null,
        p_network: isCrypto ? network : null,
        p_address: isCrypto ? address.trim() : null,
        p_payout_details: isCustom ? details.trim() : null,
        p_note: isCrypto ? null : note.trim() || null,
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      onSaved({
        id: result?.id ?? existing?.id ?? '',
        created: Boolean(result?.created),
        method: result?.method ?? method,
        is_default: Boolean(result?.is_default),
      });
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <SectionCard
      title={editing ? 'Ödeme bilgisini düzenle' : 'Ödeme bilgisi ekle'}
      subtitle="Yönetici olarak kullanıcı adına kaydedilir; denetim kaydına yazılır."
    >
      <AppText variant="caption" color={colors.textSecondary}>
        Ödeme yöntemi
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {METHOD_OPTIONS.map((option) => (
          <ActionPill
            key={option.value}
            label={option.label}
            tone={method === option.value ? 'accent' : 'neutral'}
            disabled={busy}
            onPress={() => setMethod(option.value)}
          />
        ))}
      </View>

      <AppText variant="caption" color={colors.textSecondary}>
        Hesap sahibi (alıcı adı soyadı)
      </AppText>
      <TextInput
        value={holder}
        onChangeText={setHolder}
        placeholder="Örn. Ayşe Yılmaz"
        placeholderTextColor={colors.muted}
        maxLength={120}
        style={FIELD_STYLE}
      />

      {isIban || isLocal ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Banka / kurum adı
          </AppText>
          <TextInput
            value={bankName}
            onChangeText={setBankName}
            placeholder="Örn. Ziraat Bankası"
            placeholderTextColor={colors.muted}
            maxLength={120}
            style={FIELD_STYLE}
          />
        </>
      ) : null}

      {isIban ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            IBAN
          </AppText>
          <TextInput
            value={iban}
            onChangeText={setIban}
            placeholder="TR33 0006 1005 1978 6457 8413 26"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={42}
            style={FIELD_STYLE}
          />
        </>
      ) : null}

      {isLocal ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Hesap numarası
          </AppText>
          <TextInput
            value={accountNumber}
            onChangeText={setAccountNumber}
            placeholder="Örn. 0123456789"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={34}
            style={FIELD_STYLE}
          />
        </>
      ) : null}

      {isIban || isLocal ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Banka adresi (isteğe bağlı)
          </AppText>
          <TextInput
            value={bankAddress}
            onChangeText={setBankAddress}
            placeholder="Örn. Ankara Kızılay"
            placeholderTextColor={colors.muted}
            maxLength={200}
            style={FIELD_STYLE}
          />
        </>
      ) : null}

      {isCustom ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Banka / kurum adı (isteğe bağlı)
          </AppText>
          <TextInput
            value={bankName}
            onChangeText={setBankName}
            placeholder="Örn. Wise"
            placeholderTextColor={colors.muted}
            maxLength={120}
            style={FIELD_STYLE}
          />
          <AppText variant="caption" color={colors.textSecondary}>
            Ödeme bilgileri (kullanıcıya gönderilecek serbest talimat)
          </AppText>
          <TextInput
            value={details}
            onChangeText={setDetails}
            placeholder="Örn. Wise USD hesabı: hesap no, alıcı, açıklama"
            placeholderTextColor={colors.muted}
            multiline
            maxLength={500}
            style={MULTILINE_STYLE}
          />
        </>
      ) : null}

      {isCrypto ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Varlık
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {ASSET_OPTIONS.map((option) => (
              <ActionPill
                key={option}
                label={cryptoAssetLabel(option)}
                tone={asset === option ? 'accent' : 'neutral'}
                disabled={busy}
                onPress={() => setAsset(option)}
              />
            ))}
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            Ağ
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {NETWORK_OPTIONS.map((option) => (
              <ActionPill
                key={option}
                label={cryptoNetworkLabel(option)}
                tone={network === option ? 'accent' : 'neutral'}
                disabled={busy}
                onPress={() => setNetwork(option)}
              />
            ))}
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            Kripto varış adresi
          </AppText>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="T… (TRON) veya 0x… (EVM)"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={62}
            style={FIELD_STYLE}
          />
          <AppText variant="small" color={colors.muted}>
            Adres sunucuda varlık ve ağa göre doğrulanır. Son 4 karakter ve onay anı otomatik
            kaydedilir.
          </AppText>
        </>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary}>
        Banka ülkesi (2 harfli kod)
      </AppText>
      <TextInput
        value={country}
        onChangeText={(value) => setCountry(value.toUpperCase().slice(0, 2))}
        placeholder="TR"
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={2}
        style={FIELD_STYLE}
      />

      {!isCrypto ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            Kullanıcı notu (isteğe bağlı)
          </AppText>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Örn. USD hesabı tercih ediyor"
            placeholderTextColor={colors.muted}
            maxLength={300}
            style={FIELD_STYLE}
          />
        </>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        <ActionPill
          label={isDefault ? 'Varsayılan yöntem ✓' : 'Varsayılan yöntem yap'}
          tone={isDefault ? 'accent' : 'neutral'}
          disabled={busy}
          onPress={() => setIsDefault((prev) => !prev)}
        />
      </View>

      <AppText variant="caption" color={colors.textSecondary}>
        İşlem nedeni (isteğe bağlı, denetim kaydına yazılır)
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Örn. Kullanıcı IBAN’ını yanlış girmiş"
        placeholderTextColor={colors.muted}
        maxLength={500}
        style={FIELD_STYLE}
      />

      {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label={busy ? 'Kaydediliyor…' : editing ? 'Değişiklikleri kaydet' : 'Ödeme bilgisini ekle'}
            loading={busy}
            disabled={!requiredOk || busy}
            onPress={() => void submit()}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      </View>
    </SectionCard>
  );
}
