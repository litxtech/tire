import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { useKeyboardReveal } from '@/features/forms/useKeyboardReveal';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  fetchCryptoPayoutStatus,
  fetchPayoutMethods,
  removePayoutMethod,
  savePayoutMethod,
} from '@/features/earnings/api';
import {
  CRYPTO_ASSETS,
  CRYPTO_ASSET_KEYS,
  CRYPTO_NETWORKS,
  CRYPTO_NETWORK_KEYS,
  CRYPTO_NETWORK_STANDARD,
  cryptoAddressTail,
  isCryptoAddressPlausible,
  normalizeCryptoAddress,
} from '@/features/earnings/crypto';
import { accountMask } from '@/features/earnings/payoutDisplay';
import type {
  CryptoAsset,
  CryptoNetwork,
  CryptoPayoutStatus,
  PayoutMethod,
  PayoutMethodKind,
} from '@/features/earnings/types';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

interface FormState {
  id?: string;
  method: PayoutMethodKind;
  accountHolder: string;
  bankName: string;
  iban: string;
  accountNumber: string;
  bankCountry: string | null;
  bankAddress: string;
  /** Yalnızca 'custom' türünde: kullanıcının serbestçe yazdığı ödeme bilgisi. */
  payoutDetails: string;
  /** Banka/IBAN gibi yöntemlerde isteğe bağlı kısa not. */
  note: string;
  isDefault: boolean;
  asset: CryptoAsset;
  network: CryptoNetwork;
  address: string;
  addressConfirm: string;
}

const EMPTY_FORM: FormState = {
  method: 'custom',
  accountHolder: '',
  bankName: '',
  iban: '',
  accountNumber: '',
  bankCountry: null,
  bankAddress: '',
  payoutDetails: '',
  note: '',
  isDefault: false,
  asset: 'usdt',
  network: 'tron',
  address: '',
  addressConfirm: '',
};

function kindLabelKey(kind: PayoutMethodKind): TranslationKey {
  if (kind === 'crypto') return 'earnings.methods.type.crypto';
  if (kind === 'local_transfer') return 'earnings.methods.type.localTransfer';
  if (kind === 'custom') return 'earnings.methods.type.custom';
  return 'earnings.methods.type.iban';
}

/** Kripto varışının tek satırlık özeti: USDT · TRC-20. */
function cryptoAddressPlaceholder(network: CryptoNetwork): string {
  return network === 'tron' ? 'T…' : '0x…';
}

function cryptoSummary(asset: CryptoAsset | null, network: CryptoNetwork | null): string {
  const a = (asset ?? 'usdt').toUpperCase();
  const standard = network ? CRYPTO_NETWORK_STANDARD[network] : '';
  return standard ? `${a} · ${standard}` : a;
}

export default function PayoutMethodsScreen() {
  return (
    <FeatureGuard feature="wallet.manage_methods">
      <PayoutMethodsScreenInner />
    </FeatureGuard>
  );
}

function PayoutMethodsScreenInner() {
  const { t, language } = useI18n();
  const { user, loading: authLoading } = useAuth();

  const [methods, setMethods] = useState<PayoutMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  /** Klavye açıldığında odaktaki alanı görünür tutan kaydırma kapısı. */
  const keyboard = useKeyboardReveal();
  const fieldRefs = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  // Kripto varış seçeneği sunucudan gelir (ülke + admin anahtarı dahil).
  const [crypto, setCrypto] = useState<CryptoPayoutStatus>({
    available: false,
    reason: 'disabled',
    assets: [],
    networks: [],
  });

  // Sunucu anahtarı kapalıysa veya ülke bloktaysa kripto seçeneği hiç görünmez.
  const kinds: PayoutMethodKind[] = crypto.available
    ? ['custom', 'iban', 'local_transfer', 'crypto']
    : ['custom', 'iban', 'local_transfer'];
  const cryptoAssets = crypto.assets.length ? crypto.assets : CRYPTO_ASSETS;
  const cryptoNetworks = crypto.networks.length ? crypto.networks : CRYPTO_NETWORKS;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [rows, cryptoStatus] = await Promise.all([
        fetchPayoutMethods(),
        fetchCryptoPayoutStatus(),
      ]);
      setMethods(rows);
      setCrypto(cryptoStatus);
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
    }, [user, load])
  );

  /** "Nasıl ödeme almak istiyorsun?" — serbest yazım formuyla açılır. */
  function startAdd() {
    setForm({ ...EMPTY_FORM, method: 'custom' });
    setFormOpen(true);
    setNotice(null);
    setError(null);
  }

  /** Klasik hazır türlerden biriyle (IBAN vb.) yeni hesap ekleme formu. */
  function startAddPreset() {
    setForm({ ...EMPTY_FORM, method: 'iban' });
    setFormOpen(true);
    setNotice(null);
    setError(null);
  }

  function startEdit(method: PayoutMethod) {
    setForm({
      id: method.id,
      method: method.method,
      accountHolder: method.accountHolder,
      bankName: method.bankName ?? '',
      iban: method.iban ?? '',
      accountNumber: method.accountNumber ?? '',
      bankCountry: method.bankCountry,
      bankAddress: method.bankAddress ?? '',
      payoutDetails: method.payoutDetails ?? '',
      note: method.note ?? '',
      isDefault: method.isDefault,
      asset: method.asset === 'usdc' ? 'usdc' : 'usdt',
      network:
        method.network === 'ethereum' || method.network === 'polygon' ? method.network : 'tron',
      address: method.address ?? '',
      addressConfirm: method.address ? cryptoAddressTail(method.address) : '',
    });
    setFormOpen(true);
    setNotice(null);
    setError(null);
  }

  async function handleSave() {
    setError(null);
    setNotice(null);
    if (!form.bankCountry) {
      setError('validation.required');
      return;
    }
    const address = normalizeCryptoAddress(form.address);
    const details = form.payoutDetails.trim();
    const missingBasics =
      !form.accountHolder.trim() ||
      !form.bankCountry ||
      (form.method === 'crypto'
        ? !address || !form.addressConfirm.trim()
        : !form.bankName.trim() ||
          (form.method === 'custom'
            ? details.length < 2
            : form.method === 'iban'
              ? !form.iban.trim()
              : !form.accountNumber.trim()));
    if (missingBasics) {
      setError('validation.required');
      return;
    }
    if (form.method === 'custom' && details.length > 500) {
      setError('earnings.methods.errInvalidDetails');
      return;
    }
    if (form.method !== 'crypto' && form.note.trim().length > 300) {
      setError('earnings.methods.errInvalidNote');
      return;
    }
    if (form.method === 'crypto') {
      if (!isCryptoAddressPlausible(form.asset, form.network, address)) {
        setError('earnings.methods.errInvalidAddress');
        return;
      }
      if (form.addressConfirm.trim().toLowerCase() !== cryptoAddressTail(address).toLowerCase()) {
        setError('earnings.methods.errConfirmMismatch');
        return;
      }
    }
    setSaving(true);
    try {
      await savePayoutMethod({
        id: form.id,
        method: form.method,
        accountHolder: form.accountHolder.trim(),
        bankName: form.method === 'crypto' ? '' : form.bankName.trim(),
        iban: form.method === 'iban' ? form.iban : undefined,
        accountNumber: form.method === 'local_transfer' ? form.accountNumber.trim() : undefined,
        bankCountry: form.bankCountry,
        bankAddress:
          form.method === 'iban' || form.method === 'local_transfer'
            ? form.bankAddress.trim() || undefined
            : undefined,
        payoutDetails: form.method === 'custom' ? details : null,
        note: form.method === 'crypto' ? null : form.note.trim() || null,
        isDefault: form.isDefault,
        asset: form.method === 'crypto' ? form.asset : null,
        network: form.method === 'crypto' ? form.network : null,
        address: form.method === 'crypto' ? address : null,
        addressConfirm: form.method === 'crypto' ? form.addressConfirm.trim() : null,
      });
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setNotice('earnings.methods.saved');
      await load();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setSaving(false);
    }
  }

  /** Odaktaki alanın kabını klavyenin üstüne çeker. */
  function revealField(key: string) {
    keyboard.reveal(fieldRefs.current[key] ?? null);
  }

  async function handleRemove(id: string) {
    setError(null);
    setNotice(null);
    try {
      await removePayoutMethod(id);
      setConfirmRemoveId(null);
      if (form.id === id) setFormOpen(false);
      setNotice('earnings.methods.removed');
      await load();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader title={t('earnings.methods.title')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen scroll>
        <BackHeader title={t('earnings.methods.title')} fallbackHref="/wallet" />
        <View style={{ paddingTop: spacing.sm, gap: spacing.md }}>
          <View style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 52, borderRadius: radius.full, backgroundColor: colors.surface }} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      scrollRef={keyboard.scrollRef}
      onScroll={keyboard.onScroll}
      style={keyboard.contentStyle}
      keyboardDismissMode="none"
    >
      <BackHeader title={t('earnings.methods.title')} fallbackHref="/wallet" />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button label={t('common.retry')} variant="secondary" onPress={load} style={{ marginTop: spacing.md }} />
        </>
      ) : null}
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('earnings.methods.subtitle')}
        </AppText>
      </View>

      {methods.length === 0 && !formOpen ? (
        <Card style={{ marginTop: spacing.lg, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl }}>
          <Ionicons name="business-outline" size={26} color={colors.muted} />
          <AppText variant="heading">{t('earnings.methods.emptyTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('earnings.methods.emptyBody')}
          </AppText>
          <Button
            label={t('earnings.methods.howToGetPaid')}
            onPress={startAdd}
            style={{ marginTop: spacing.sm, alignSelf: 'stretch' }}
          />
        </Card>
      ) : null}

      <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
        {methods.map((method) => {
          const country = getCountry(method.bankCountry);
          const masked = accountMask(method);
          const isCrypto = method.method === 'crypto';
          const isCustom = method.method === 'custom';
          return (
            <Card key={method.id} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.sm,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={
                      isCrypto
                        ? 'cash-outline'
                        : isCustom
                          ? 'document-text-outline'
                          : 'card-outline'
                    }
                    size={18}
                    color={colors.accent}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }}>
                    {isCrypto
                      ? cryptoSummary(method.asset, method.network)
                      : method.bankName || t(kindLabelKey(method.method))}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {method.accountHolder} · {masked}
                  </AppText>
                  {isCustom && method.payoutDetails ? (
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={3}>
                      {method.payoutDetails}
                    </AppText>
                  ) : null}
                  {method.note ? (
                    <AppText variant="small" color={colors.muted} numberOfLines={2}>
                      {t('earnings.methods.note')}: {method.note}
                    </AppText>
                  ) : null}
                  <AppText variant="small" color={colors.muted}>
                    {country ? `${flagEmoji(country.code)} ${countryName(country, language)}` : method.bankCountry}
                    {' · '}
                    {t(kindLabelKey(method.method))}
                  </AppText>
                </View>
                {method.isDefault ? <Badge label={t('earnings.methods.default')} tone="success" /> : null}
              </View>

              {confirmRemoveId === method.id ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="caption" color={colors.danger}>
                    {t('earnings.methods.removeConfirmBody')}
                  </AppText>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button
                      label={t('common.cancel')}
                      variant="secondary"
                      onPress={() => setConfirmRemoveId(null)}
                      style={{ flex: 1, height: 40 }}
                    />
                    <Button
                      label={t('common.delete')}
                      variant="danger"
                      onPress={() => void handleRemove(method.id)}
                      style={{ flex: 1, height: 40 }}
                    />
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label={t('common.edit')}
                    variant="secondary"
                    onPress={() => startEdit(method)}
                    style={{ flex: 1, height: 40 }}
                  />
                  {!method.isDefault ? (
                    <Button
                      label={t('earnings.methods.makeDefault')}
                      variant="ghost"
                      onPress={() =>
                        savePayoutMethod({
                          id: method.id,
                          method: method.method,
                          accountHolder: method.accountHolder,
                          bankName: method.bankName ?? '',
                          iban: method.iban ?? undefined,
                          accountNumber: method.accountNumber ?? undefined,
                          bankCountry: method.bankCountry,
                          bankAddress: method.bankAddress ?? undefined,
                          payoutDetails: method.payoutDetails ?? undefined,
                          note: method.note ?? null,
                          isDefault: true,
                          asset: method.asset,
                          network: method.network,
                          address: method.address,
                          // Kayıtlı adresi yeniden yazma: sunucu doğrulamayı
                          // yalnızca adres değiştiğinde arar.
                          addressConfirm: method.address
                            ? cryptoAddressTail(method.address)
                            : null,
                        })
                          .then(load)
                          .catch((err) =>
                            setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed')
                          )
                      }
                      style={{ flex: 1, height: 40 }}
                    />
                  ) : null}
                  <Button
                    label={t('earnings.methods.remove')}
                    variant="danger"
                    onPress={() => setConfirmRemoveId(method.id)}
                    style={{ height: 40, paddingHorizontal: spacing.md }}
                  />
                </View>
              )}
            </Card>
          );
        })}
      </View>

      {!formOpen ? (
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <Button label={t('earnings.methods.howToGetPaid')} onPress={startAdd} />
          <Button
            label={t('earnings.methods.add')}
            variant="secondary"
            onPress={startAddPreset}
          />
        </View>
      ) : null}

      {formOpen ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="heading">
              {form.id ? t('earnings.methods.edit') : t('earnings.methods.add')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFormOpen(false);
                setError(null);
              }}
            >
              <AppText variant="caption" color={colors.accent}>
                {t('earnings.methods.cancelEdit')}
              </AppText>
            </Pressable>
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('earnings.methods.typeLabel')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {kinds.map((kind) => {
                const active = form.method === kind;
                return (
                  <Pressable
                    key={kind}
                    accessibilityRole="button"
                    onPress={() =>
                      setForm((prev) => ({
                        ...prev,
                        method: kind,
                        asset: cryptoAssets.includes(prev.asset) ? prev.asset : cryptoAssets[0],
                        network: cryptoNetworks.includes(prev.network)
                          ? prev.network
                          : cryptoNetworks[0],
                      }))
                    }
                    style={{
                      flexGrow: 1,
                      flexBasis: kinds.length > 3 ? '42%' : 0,
                      height: 44,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.background,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText
                      numberOfLines={1}
                      variant="caption"
                      color={active ? colors.accent : colors.textSecondary}
                    >
                      {t(kindLabelKey(kind))}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            ref={(node) => {
              fieldRefs.current.holder = node;
            }}
          >
            <Input
              label={
                form.method === 'crypto'
                  ? t('earnings.methods.holderCrypto')
                  : form.method === 'custom'
                    ? t('earnings.methods.holderCustom')
                    : t('earnings.methods.holder')
              }
              value={form.accountHolder}
              onChangeText={(value) => setForm((prev) => ({ ...prev, accountHolder: value }))}
              onFocus={() => revealField('holder')}
              autoCapitalize="words"
              maxLength={120}
            />
          </View>
          {form.method !== 'crypto' ? (
            <View
              ref={(node) => {
                fieldRefs.current.bank = node;
              }}
            >
              <Input
                label={t('earnings.methods.bank')}
                value={form.bankName}
                onChangeText={(value) => setForm((prev) => ({ ...prev, bankName: value }))}
                onFocus={() => revealField('bank')}
                autoCapitalize="words"
                maxLength={120}
              />
            </View>
          ) : null}
          {form.method === 'custom' ? (
            <View
              ref={(node) => {
                fieldRefs.current.details = node;
              }}
              style={{ gap: spacing.xs }}
            >
              <Input
                label={t('earnings.methods.customDetails')}
                value={form.payoutDetails}
                onChangeText={(value) => setForm((prev) => ({ ...prev, payoutDetails: value }))}
                onFocus={() => revealField('details')}
                multiline
                maxLength={500}
                style={{
                  height: 132,
                  paddingTop: spacing.sm,
                  paddingBottom: spacing.sm,
                  textAlignVertical: 'top',
                }}
                placeholder={t('earnings.methods.customDetailsPlaceholder')}
              />
              <AppText variant="small" color={colors.muted}>
                {t('earnings.methods.customDetailsHint')}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {form.payoutDetails.length}/500
              </AppText>
            </View>
          ) : form.method === 'iban' ? (
            <View
              ref={(node) => {
                fieldRefs.current.iban = node;
              }}
              style={{ gap: spacing.xs }}
            >
              <Input
                label={t('earnings.methods.iban')}
                value={form.iban}
                onChangeText={(value) => setForm((prev) => ({ ...prev, iban: value.toUpperCase() }))}
                onFocus={() => revealField('iban')}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={42}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
              />
              <AppText variant="small" color={colors.muted}>
                {t('earnings.methods.ibanHint')}
              </AppText>
            </View>
          ) : form.method === 'local_transfer' ? (
            <View
              ref={(node) => {
                fieldRefs.current.accountNumber = node;
              }}
            >
              <Input
                label={t('earnings.methods.accountNumber')}
                value={form.accountNumber}
                onChangeText={(value) => setForm((prev) => ({ ...prev, accountNumber: value }))}
                onFocus={() => revealField('accountNumber')}
                keyboardType="number-pad"
                maxLength={34}
              />
            </View>
          ) : null}

          {form.method === 'crypto' ? (
            <View style={{ gap: spacing.md }}>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('earnings.methods.assetLabel')}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {cryptoAssets.map((asset) => {
                    const active = form.asset === asset;
                    return (
                      <Pressable
                        key={asset}
                        accessibilityRole="button"
                        onPress={() => setForm((prev) => ({ ...prev, asset }))}
                        style={{
                          flex: 1,
                          height: 44,
                          borderRadius: radius.md,
                          borderWidth: 1,
                          borderColor: active ? colors.accent : colors.border,
                          backgroundColor: active ? colors.accentSoft : colors.background,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AppText
                          variant="caption"
                          color={active ? colors.accent : colors.textSecondary}
                        >
                          {t(CRYPTO_ASSET_KEYS[asset])}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('earnings.methods.networkLabel')}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {cryptoNetworks.map((network) => {
                    const active = form.network === network;
                    return (
                      <Pressable
                        key={network}
                        accessibilityRole="button"
                        onPress={() => setForm((prev) => ({ ...prev, network }))}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: radius.md,
                          borderWidth: 1,
                          borderColor: active ? colors.accent : colors.border,
                          backgroundColor: active ? colors.accentSoft : colors.background,
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingHorizontal: spacing.xs,
                        }}
                      >
                        <AppText
                          numberOfLines={1}
                          variant="small"
                          color={active ? colors.accent : colors.textSecondary}
                        >
                          {t(CRYPTO_NETWORK_KEYS[network])}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                ref={(node) => {
                  fieldRefs.current.address = node;
                }}
                style={{ gap: spacing.xs }}
              >
                <Input
                  label={t('earnings.methods.address')}
                  value={form.address}
                  onChangeText={(value) => setForm((prev) => ({ ...prev, address: value }))}
                  onFocus={() => revealField('address')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  multiline
                  maxLength={62}
                  style={{ height: 78, paddingTop: spacing.sm, paddingBottom: spacing.sm }}
                  placeholder={cryptoAddressPlaceholder(form.network)}
                />
                <AppText variant="small" color={colors.muted}>
                  {t('earnings.methods.addressHint', {
                    network: t(CRYPTO_NETWORK_KEYS[form.network]),
                  })}
                </AppText>
              </View>

              <View
                ref={(node) => {
                  fieldRefs.current.confirm = node;
                }}
                style={{ gap: spacing.xs }}
              >
                <Input
                  label={t('earnings.methods.confirmLabel')}
                  value={form.addressConfirm}
                  onChangeText={(value) => setForm((prev) => ({ ...prev, addressConfirm: value }))}
                  onFocus={() => revealField('confirm')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={12}
                  placeholder={form.address ? cryptoAddressTail(normalizeCryptoAddress(form.address)) : ''}
                />
                <AppText variant="small" color={colors.muted}>
                  {t('earnings.methods.confirmHint')}
                </AppText>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  gap: spacing.sm,
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  padding: spacing.md,
                }}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={16}
                  color={colors.textSecondary}
                  style={{ marginTop: 1 }}
                />
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                  {t('earnings.methods.cryptoNote')}
                </AppText>
              </View>
            </View>
          ) : null}

          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {form.method === 'custom'
                ? t('earnings.methods.customCountry')
                : t('earnings.methods.bankCountry')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPickerOpen(true)}
              style={{
                height: 48,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              }}
            >
              {form.bankCountry ? (
                <>
                  <AppText style={{ fontSize: 20 }}>{flagEmoji(form.bankCountry)}</AppText>
                  <AppText variant="body" style={{ flex: 1 }}>
                    {getCountry(form.bankCountry)
                      ? countryName(getCountry(form.bankCountry)!, language)
                      : form.bankCountry}
                  </AppText>
                </>
              ) : (
                <AppText variant="body" color={colors.muted} style={{ flex: 1 }}>
                  {t('country.notSelected')}
                </AppText>
              )}
              <Ionicons name="chevron-down" size={18} color={colors.muted} />
            </Pressable>
          </View>

          {form.method === 'iban' || form.method === 'local_transfer' ? (
            <View
              ref={(node) => {
                fieldRefs.current.bankAddress = node;
              }}
            >
              <Input
                label={`${t('earnings.methods.bankAddress')} (${t('earnings.methods.addressOptional')})`}
                value={form.bankAddress}
                onChangeText={(value) => setForm((prev) => ({ ...prev, bankAddress: value }))}
                onFocus={() => revealField('bankAddress')}
                maxLength={200}
              />
            </View>
          ) : null}

          {form.method !== 'crypto' ? (
            <View
              ref={(node) => {
                fieldRefs.current.note = node;
              }}
              style={{ gap: spacing.xs }}
            >
              <Input
                label={`${t('earnings.methods.note')} (${t('earnings.methods.addressOptional')})`}
                value={form.note}
                onChangeText={(value) => setForm((prev) => ({ ...prev, note: value }))}
                onFocus={() => revealField('note')}
                multiline
                maxLength={300}
                style={{
                  height: 84,
                  paddingTop: spacing.sm,
                  paddingBottom: spacing.sm,
                  textAlignVertical: 'top',
                }}
                placeholder={t('earnings.methods.notePlaceholder')}
              />
              <AppText variant="small" color={colors.muted}>
                {t('earnings.methods.noteHint')} · {form.note.length}/300
              </AppText>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <AppText variant="body" style={{ flex: 1 }}>
              {t('earnings.methods.useAsDefault')}
            </AppText>
            <Switch
              value={form.isDefault}
              onValueChange={(value) => setForm((prev) => ({ ...prev, isDefault: value }))}
              trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.surfaceStrong}
            />
          </View>

          <Button
            label={t('earnings.methods.save')}
            onPress={handleSave}
            loading={saving}
            style={{ marginTop: spacing.xs }}
          />
        </Card>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          gap: spacing.sm,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          padding: spacing.md,
          marginTop: spacing.lg,
          marginBottom: spacing.xxl,
        }}
      >
        <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} style={{ marginTop: 1 }} />
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
          {t('earnings.methods.securityNote')}
        </AppText>
      </View>

      <CountryPicker
        visible={pickerOpen}
        selectedCode={form.bankCountry}
        onSelect={(country) => {
          setForm((prev) => ({ ...prev, bankCountry: country.code }));
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}
