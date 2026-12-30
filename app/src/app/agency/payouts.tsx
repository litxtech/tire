import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, BackHeader, Button, Card, Input, Notice, Screen } from '@/features/agency/shell';
import { colors, radius, spacing } from '@/features/agency/palette';
import { CountryPicker } from '@/features/countries/CountryPicker';
import type { CountryOption } from '@/features/countries/data';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  cancelAgencyPayout,
  fetchAgencyPayoutProfiles,
  fetchAgencyPayouts,
  fetchAgencyWallet,
  removeAgencyPayoutProfile,
  requestAgencyPayout,
  saveAgencyPayoutProfile,
} from '@/features/agency/api';
import { fetchCryptoPayoutStatus } from '@/features/earnings/api';
import type { CryptoAsset, CryptoNetwork } from '@/features/earnings/types';
import {
  CRYPTO_ASSETS,
  CRYPTO_NETWORKS,
  CRYPTO_NETWORK_KEYS,
  CRYPTO_NETWORK_STANDARD,
  cryptoAddressTail,
  isCryptoAddressPlausible,
  normalizeCryptoAddress,
} from '@/features/earnings/crypto';
import { dateTimeLabel, money, parseAmountToMinor } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { PAYOUT_METHOD_KEYS, PAYOUT_STATUS_KEYS, PAYOUT_STATUS_TONES } from '@/features/agency/labels';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

const BANK_METHODS = [
  'bank_transfer',
  'iban',
  'local_transfer',
  'mobile_money',
  'paypal',
  'wise',
  'payoneer',
  'usdc',
  'manual',
];
// Kripto kanalı sunucudaki anahtara bağlıdır; kapalıysa seçenekte hiç görünmez.
const METHODS = BANK_METHODS;
const CANCELLABLE = ['requested', 'under_review'];

function newClientReference(): string {
  return `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PayoutsData {
  profiles: Awaited<ReturnType<typeof fetchAgencyPayoutProfiles>>;
  payouts: Awaited<ReturnType<typeof fetchAgencyPayouts>>;
  wallet: Awaited<ReturnType<typeof fetchAgencyWallet>>;
}

export default function AgencyPayoutsScreen() {
  return (
    <FeatureGuard feature="agency.payouts">
      <AgencyPayoutsScreenInner />
    </FeatureGuard>
  );
}

function AgencyPayoutsScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async (): Promise<PayoutsData | null> => {
    if (!agencyId) return null;
    const [profiles, payouts, wallet] = await Promise.all([
      fetchAgencyPayoutProfiles(agencyId),
      fetchAgencyPayouts(agencyId),
      fetchAgencyWallet(agencyId),
    ]);
    return { profiles, payouts, wallet };
  }, [agencyId]);

  const { data, loading, error, reload } = useAgencyResource(loader);

  const [showProfileForm, setShowProfileForm] = useState(false);
  const [method, setMethod] = useState('bank_transfer');
  const [cryptoOn, setCryptoOn] = useState(false);
  const [asset, setAsset] = useState<CryptoAsset>('usdt');
  const [network, setNetwork] = useState<CryptoNetwork>('tron');
  const [address, setAddress] = useState('');
  const [addressConfirm, setAddressConfirm] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [holder, setHolder] = useState('');
  const [bank, setBank] = useState('');
  const [reference, setReference] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Kripto varışının ülke/anahtar durumu: sunucu karar verir, istemci uygular.
  // Ajansın seçtiği varış ülkesi kapıya gider; oturum sahibinin ikameti değil.
  useEffect(() => {
    let alive = true;
    fetchCryptoPayoutStatus(country)
      .then((status) => {
        if (!alive) return;
        setCryptoOn(status.available);
        if (!status.available) {
          setMethod((current) => (current === 'crypto' ? 'bank_transfer' : current));
        }
      })
      .catch(() => {
        if (alive) setCryptoOn(false);
      });
    return () => {
      alive = false;
    };
  }, [country]);

  const [requestProfileId, setRequestProfileId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [clientReference, setClientReference] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [busyPayout, setBusyPayout] = useState<string | null>(null);
  const [retireBusy, setRetireBusy] = useState<string | null>(null);

  const profiles = data?.profiles ?? [];
  // Artık hiçbir ödeme hesabı yönetici onayı beklemez; tek koşul etkin olması.
  const usableProfiles = profiles.filter((profile) => profile.active);
  const wallets = data?.wallet.wallets ?? [];
  const allowedCurrencies =
    wallets.length > 0
      ? Array.from(new Set(wallets.map((wallet) => wallet.currency_code.toUpperCase())))
      : ['USD'];
  const profileCurrencySupported = (code: string) =>
    allowedCurrencies.includes(code.toUpperCase());
  const selectedProfile =
    usableProfiles.find(
      (profile) => profile.id === requestProfileId && profileCurrencySupported(profile.currency_code)
    ) ?? null;
  const selectedWallet = selectedProfile
    ? wallets.find((wallet) => wallet.currency_code === selectedProfile.currency_code) ?? null
    : null;

  const openRequest = (profileId: string) => {
    setRequestProfileId(profileId);
    setAmount('');
    setRequestError(null);
    setClientReference(newClientReference());
  };

  const saveProfile = async () => {
    if (!agencyId) return;
    if (holder.trim().length < 2) {
      setProfileError(t('agency.errors.invalidHolder'));
      return;
    }
    const isCrypto = method === 'crypto';
    const cleanAddress = normalizeCryptoAddress(address);
    if (isCrypto) {
      if (!isCryptoAddressPlausible(asset, network, cleanAddress)) {
        setProfileError(t('earnings.methods.errInvalidAddress'));
        return;
      }
      if (addressConfirm.trim().toLowerCase() !== cryptoAddressTail(cleanAddress).toLowerCase()) {
        setProfileError(t('earnings.methods.errConfirmMismatch'));
        return;
      }
    } else if (!reference.trim()) {
      setProfileError(t('agency.errors.providerReference'));
      return;
    }
    if (!country) {
      setProfileError(t('agency.errors.invalidCountry'));
      return;
    }
    if (!allowedCurrencies.includes(currency.trim().toUpperCase())) {
      setProfileError(t('agency.errors.currencyMismatch'));
      return;
    }
    setProfileBusy(true);
    setProfileError(null);
    setNotice(null);
    try {
      await saveAgencyPayoutProfile(agencyId, {
        payout_method: method,
        country_code: country,
        account_holder_name: holder.trim(),
        bank_name: isCrypto ? undefined : bank.trim() || undefined,
        // Kripto varışında referansı sunucu adres parmak izine çevirir.
        provider_reference: isCrypto ? cleanAddress : reference.trim(),
        currency_code: currency.trim().toUpperCase(),
        destination_details: isCrypto ? { network, asset, address: cleanAddress } : {},
      });
      setShowProfileForm(false);
      setHolder('');
      setBank('');
      setReference('');
      setAddress('');
      setAddressConfirm('');
      setNotice(t('agency.payouts.profileSaved'));
      await reload();
    } catch (err) {
      setProfileError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setProfileBusy(false);
    }
  };

  const submitPayout = async () => {
    if (!agencyId || !selectedProfile) return;
    if (!profileCurrencySupported(selectedProfile.currency_code)) {
      setRequestError(t('agency.errors.currencyMismatch'));
      return;
    }
    const minor = parseAmountToMinor(amount, selectedProfile.currency_code);
    if (!minor) {
      setRequestError(t('agency.errors.invalidAmount'));
      return;
    }
    setRequestBusy(true);
    setRequestError(null);
    setNotice(null);
    try {
      const result = await requestAgencyPayout(agencyId, selectedProfile.id, minor, clientReference);
      setRequestProfileId(null);
      setAmount('');
      setNotice(
        result.duplicate ? t('agency.payouts.duplicate') : t('agency.payouts.requestSent')
      );
      await reload();
    } catch (err) {
      setRequestError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setRequestBusy(false);
    }
  };

  const cancelPayout = async (payoutId: string) => {
    const run = async () => {
      setBusyPayout(payoutId);
      setNotice(null);
      try {
        await cancelAgencyPayout(payoutId);
        setNotice(t('agency.payouts.cancelled'));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setBusyPayout(null);
      }
    };
    Alert.alert(t('agency.payouts.cancel'), t('agency.payouts.cancelConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.payouts.cancel'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  /** Yanlış/reddedilen hesabı emekliye ayırır; aynı referans sonra tekrar kaydedilebilir. */
  const retireProfile = (profileId: string) => {
    const run = async () => {
      setRetireBusy(profileId);
      setNotice(null);
      try {
        await removeAgencyPayoutProfile(profileId);
        setNotice(t('agency.verification.retired'));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setRetireBusy(null);
      }
    };
    Alert.alert(t('agency.verification.retireConfirmTitle'), t('agency.verification.retireConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.verification.retireProfile'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.payouts.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.payouts.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewFinance) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.payouts.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('agency.payouts.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.payouts.subtitle')}
        </AppText>
        <Notice tone="info" message={t('agency.payouts.securityNote')} />
        <Notice tone="info" message={t('agency.payouts.providerNote')} />
        <Notice tone="info" message={t('agency.payouts.timelineNote')} />
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <>
            <SectionHeader icon='card-outline' title={t('agency.payouts.profiles')} />
            {profiles.length === 0 ? (
              <EmptyState icon="business-outline" title={t('agency.payouts.empty')} />
            ) : null}
            {profiles.map((profile) => {
              const supported = profileCurrencySupported(profile.currency_code);
              return (
                <Card key={profile.id} style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                      {t(PAYOUT_METHOD_KEYS[profile.payout_method] ?? 'agency.payouts.method')} ·{' '}
                      {profile.crypto_network
                        ? `${CRYPTO_NETWORK_STANDARD[profile.crypto_network]} · `
                        : ''}
                      {profile.currency_code}
                    </AppText>
                    <AppText variant="caption" color={profile.active ? colors.success : colors.muted}>
                      {profile.active ? t('agency.payouts.activeAccount') : t('agency.payouts.retiredAccount')}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                    {profile.account_holder_name}
                    {profile.bank_name ? ` · ${profile.bank_name}` : ''} · {profile.country_code}
                  </AppText>
                  {profile.crypto_address_masked ?? profile.provider_reference_masked ? (
                    <AppText variant="caption" color={colors.muted}>
                      {profile.crypto_address_masked ?? profile.provider_reference_masked}
                    </AppText>
                  ) : null}
                  {!supported ? (
                    <Notice tone="error" message={t('agency.payouts.currencyMismatchNote')} />
                  ) : null}
                  {capabilities.managePayouts && profile.active && supported ? (
                    <Button
                      label={t('agency.payouts.request')}
                      variant="secondary"
                      onPress={() => openRequest(profile.id)}
                    />
                  ) : null}
                  {capabilities.managePayouts ? (
                    <Button
                      label={t('agency.verification.retireProfile')}
                      variant="ghost"
                      labelColor={colors.danger}
                      loading={retireBusy === profile.id}
                      onPress={() => retireProfile(profile.id)}
                    />
                  ) : null}
                </Card>
              );
            })}

            {capabilities.managePayouts ? (
              showProfileForm ? (
                <Card style={{ gap: spacing.md }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    {t('agency.payouts.addProfileTitle')}
                  </AppText>
                  <View style={{ gap: spacing.xs }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.payouts.method')}
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      {(cryptoOn ? [...METHODS, 'crypto'] : METHODS).map((value) => (
                        <ChoiceChip
                          key={value}
                          label={t(PAYOUT_METHOD_KEYS[value] ?? 'agency.payouts.method')}
                          active={method === value}
                          onPress={() => setMethod(value)}
                        />
                      ))}
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPickerOpen(true)}
                    style={{
                      height: 48,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      paddingHorizontal: spacing.lg,
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    <AppText variant="caption" color={country ? colors.text : colors.muted} style={{ flex: 1 }}>
                      {country ?? t('agency.apply.country')}
                    </AppText>
                    <Ionicons name="chevron-down" size={16} color={colors.muted} />
                  </Pressable>
                  <Input
                    label={t('agency.payouts.accountHolder')}
                    value={holder}
                    onChangeText={(value) => {
                      setHolder(value);
                      setProfileError(null);
                    }}
                    error={profileError ?? undefined}
                  />
                  {method === 'crypto' ? (
                    <View style={{ gap: spacing.md }}>
                      <View style={{ gap: spacing.xs }}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          {t('earnings.methods.assetLabel')}
                        </AppText>
                        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                          {CRYPTO_ASSETS.map((value) => (
                            <ChoiceChip
                              key={value}
                              label={value.toUpperCase()}
                              active={asset === value}
                              onPress={() => {
                                setAsset(value);
                                setProfileError(null);
                              }}
                            />
                          ))}
                        </View>
                      </View>
                      <View style={{ gap: spacing.xs }}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          {t('earnings.methods.networkLabel')}
                        </AppText>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                          {CRYPTO_NETWORKS.map((value) => (
                            <ChoiceChip
                              key={value}
                              label={`${t(CRYPTO_NETWORK_KEYS[value])} · ${CRYPTO_NETWORK_STANDARD[value]}`}
                              active={network === value}
                              onPress={() => {
                                setNetwork(value);
                                setProfileError(null);
                              }}
                            />
                          ))}
                        </View>
                      </View>
                      <Input
                        label={t('earnings.methods.address')}
                        value={address}
                        onChangeText={(value) => {
                          setAddress(value);
                          setProfileError(null);
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        multiline
                        maxLength={62}
                        placeholder={network === 'tron' ? 'T…' : '0x…'}
                      />
                      <Input
                        label={t('earnings.methods.confirmLabel')}
                        value={addressConfirm}
                        onChangeText={(value) => {
                          setAddressConfirm(value);
                          setProfileError(null);
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={12}
                        placeholder={address ? cryptoAddressTail(normalizeCryptoAddress(address)) : ''}
                      />
                      <AppText variant="small" color={colors.muted}>
                        {t('earnings.methods.addressHint', {
                          network: t(CRYPTO_NETWORK_KEYS[network]),
                        })}
                      </AppText>
                    </View>
                  ) : (
                    <>
                      <Input label={t('agency.payouts.bank')} value={bank} onChangeText={setBank} />
                      <Input
                        label={t('agency.payouts.reference')}
                        value={reference}
                        onChangeText={(value) => {
                          setReference(value);
                          setProfileError(null);
                        }}
                        autoCapitalize="none"
                        placeholder={t('agency.payouts.referenceHint')}
                      />
                    </>
                  )}
                  <View style={{ gap: spacing.xs }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.payouts.currency')}
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      {allowedCurrencies.map((code) => (
                        <ChoiceChip
                          key={code}
                          label={code}
                          active={currency === code}
                          onPress={() => {
                            setCurrency(code);
                            setProfileError(null);
                          }}
                        />
                      ))}
                    </View>
                    <AppText variant="caption" color={colors.muted}>
                      {t('agency.payouts.currencyHint')}
                    </AppText>
                  </View>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button
                      label={t('agency.payouts.saveProfile')}
                      onPress={() => void saveProfile()}
                      loading={profileBusy}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label={t('common.cancel')}
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={() => setShowProfileForm(false)}
                    />
                  </View>
                </Card>
              ) : (
                <Button
                  label={t('agency.payouts.addProfile')}
                  onPress={() => {
                    setCurrency(allowedCurrencies[0] ?? 'USD');
                    setProfileError(null);
                    setShowProfileForm(true);
                  }}
                />
              )
            ) : (
              <Notice tone="info" message={t('agency.payouts.onlyFinance')} />
            )}

            {selectedProfile ? (
              <Card style={{ gap: spacing.md }}>
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  {t('agency.payouts.requestTitle')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t(PAYOUT_METHOD_KEYS[selectedProfile.payout_method] ?? 'agency.payouts.method')} ·{' '}
                  {selectedProfile.currency_code} · {selectedProfile.provider_reference_masked ?? ''}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.payouts.available')}:{' '}
                  {money(selectedWallet?.available_balance_minor ?? 0, selectedProfile.currency_code, locale)}
                </AppText>
                <Input
                  label={t('agency.payouts.requestAmount')}
                  value={amount}
                  onChangeText={(value) => {
                    setAmount(value);
                    setRequestError(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  error={requestError ?? undefined}
                />
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label={t('agency.payouts.request')}
                    onPress={() => void submitPayout()}
                    loading={requestBusy}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="secondary"
                    style={{ flex: 1 }}
                    onPress={() => setRequestProfileId(null)}
                  />
                </View>
              </Card>
            ) : null}

            <SectionHeader icon='time-outline' title={t('agency.payouts.history')} />
            {data.payouts.rows.length === 0 ? (
              <EmptyState icon="cash-outline" title={t('agency.payouts.historyEmpty')} />
            ) : null}
            {data.payouts.rows.map((payout) => (
              <Card key={payout.id} style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
                    {money(payout.amount_minor, payout.currency_code, locale)}
                  </AppText>
                  <StatusBadge
                    status={payout.payout_status}
                    keys={PAYOUT_STATUS_KEYS}
                    tones={PAYOUT_STATUS_TONES}
                  />
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t(PAYOUT_METHOD_KEYS[payout.payout_method] ?? 'agency.payouts.method')} ·{' '}
                  {dateTimeLabel(payout.requested_at, locale)}
                </AppText>
                {payout.provider_reference_masked ? (
                  <AppText variant="caption" color={colors.muted}>
                    {payout.provider_reference_masked}
                  </AppText>
                ) : null}
                {payout.failure_reason ? (
                  <AppText variant="caption" color={colors.danger}>
                    {payout.failure_reason}
                  </AppText>
                ) : null}
                {capabilities.managePayouts && CANCELLABLE.includes(payout.payout_status) ? (
                  <Button
                    label={t('agency.payouts.cancel')}
                    variant="danger"
                    loading={busyPayout === payout.id}
                    onPress={() => void cancelPayout(payout.id)}
                  />
                ) : null}
              </Card>
            ))}
          </>
        ) : null}
      </View>

      <CountryPicker
        visible={pickerOpen}
        selectedCode={country}
        onSelect={(option: CountryOption) => {
          setCountry(option.code);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}
