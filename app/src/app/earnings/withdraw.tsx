import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  createWithdrawal,
  fetchEarningsOverview,
  fetchPayoutMethods,
} from '@/features/earnings/api';
import { formatDate, formatUsd, maskIban, parseUsdToMinor } from '@/features/earnings/format';
import type { EarningsOverview, PayoutMethod } from '@/features/earnings/types';
import { KycStatusBadge } from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

function newClientReference(): string {
  return `wd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function WithdrawScreen() {
  return (
    <FeatureGuard feature="wallet.new_withdrawal">
      <WithdrawScreenInner />
    </FeatureGuard>
  );
}

function WithdrawScreenInner() {
  const { t, locale } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [overview, setOverview] = useState<EarningsOverview | null>(null);
  const [methods, setMethods] = useState<PayoutMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [amount, setAmount] = useState('');
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const loadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!loadedRef.current) setLoading(true);
    setLoadError(null);
    try {
      const [nextOverview, nextMethods] = await Promise.all([
        fetchEarningsOverview(),
        fetchPayoutMethods(),
      ]);
      setOverview(nextOverview);
      setMethods(nextMethods);
      setSelectedMethodId((current) => {
        if (current && nextMethods.some((method) => method.id === current)) return current;
        return (nextMethods.find((method) => method.isDefault) ?? nextMethods[0])?.id ?? null;
      });
      loadedRef.current = true;
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        setOverview(null);
        setMethods([]);
        setLoading(false);
        return;
      }
      void load();
    }, [authLoading, user, load])
  );

  function validate(amountMinor: number | null): TranslationKey | null {
    if (!overview) return 'errors.loadFailed';
    if (amountMinor === null) return 'earnings.withdrawScreen.invalidAmount';
    if (amountMinor < overview.withdrawal.minMinor) return 'earnings.withdrawScreen.belowMin';
    if (overview.withdrawal.maxMinor !== null && amountMinor > overview.withdrawal.maxMinor) {
      return 'earnings.withdrawScreen.aboveMax';
    }
    if (amountMinor > overview.wallet.availableMinor) return 'earnings.withdrawScreen.insufficient';
    return null;
  }

  const amountMinor = amount.trim() ? parseUsdToMinor(amount) : null;
  const liveError: TranslationKey | null =
    amount.trim().length > 0 ? validate(amountMinor) : null;

  async function handleSubmit() {
    if (!overview || submitting) return;
    setFormError(null);
    if (overview.kycStatus !== 'verified') {
      setFormError('earnings.errors.kycRequired');
      return;
    }
    if (!overview.withdrawal.payoutProviderConfigured) {
      setFormError('earnings.errors.providerNotConfigured');
      return;
    }
    if (!selectedMethodId) {
      setFormError('earnings.errors.methodNotFound');
      return;
    }
    const errorKey = validate(amountMinor);
    if (errorKey) {
      setFormError(errorKey);
      return;
    }
    setSubmitting(true);
    try {
      const withdrawal = await createWithdrawal(
        amountMinor as number,
        selectedMethodId,
        newClientReference()
      );
      setAmount('');
      router.replace(`/earnings/withdrawal/${withdrawal.id}`);
    } catch (err) {
      setFormError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setSubmitting(false);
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
        <BackHeader title={t('earnings.withdrawScreen.title')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const kycBlocked = overview?.kycStatus !== 'verified';
  const providerBlocked = !overview?.withdrawal.payoutProviderConfigured;
  const canSubmit = !kycBlocked && !providerBlocked && methods.length > 0;
  const displayError = formError ?? liveError;

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.withdrawScreen.title')} fallbackHref="/wallet" />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={load}
            style={{ marginTop: spacing.md }}
          />
        </>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
        {t('earnings.withdrawScreen.subtitle')}
      </AppText>

      {overview ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="small" color={colors.muted}>
                {t('earnings.withdrawScreen.available')}
              </AppText>
              <AppText variant="title" color={colors.success}>
                {formatUsd(overview.wallet.availableMinor, locale)}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 2, alignItems: 'flex-end' }}>
              <AppText variant="small" color={colors.muted}>
                {t('earnings.withdrawScreen.inTransaction')}
              </AppText>
              <AppText variant="heading" color={colors.textSecondary}>
                {formatUsd(overview.wallet.inTransactionMinor, locale)}
              </AppText>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary}>
              {t('earnings.withdrawScreen.min', {
                amount: formatUsd(overview.withdrawal.minMinor, locale),
              })}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {overview.withdrawal.maxMinor !== null
                ? t('earnings.withdrawScreen.max', {
                    amount: formatUsd(overview.withdrawal.maxMinor, locale),
                  })
                : t('earnings.withdrawScreen.noMax')}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {overview.withdrawal.holdHours !== null
                ? t('earnings.withdrawScreen.holdNote', {
                    hours: String(overview.withdrawal.holdHours),
                  })
                : t('earnings.withdrawScreen.holdUnset')}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {t('earnings.withdrawScreen.payoutCycle', {
                day: String(overview.withdrawal.payoutBatchDay),
                date: formatDate(`${overview.withdrawal.nextPayoutDate}T12:00:00Z`, locale),
              })}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {t('earnings.withdrawScreen.bankTiming')}
            </AppText>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
            <Ionicons
              name="information-circle-outline"
              size={14}
              color={colors.muted}
              style={{ marginTop: 1 }}
            />
            <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
              {t('earnings.withdrawScreen.commissionNote')}
            </AppText>
          </View>
        </Card>
      ) : null}

      {kycBlocked && overview ? (
        <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="heading">{t('earnings.withdrawScreen.kycTitle')}</AppText>
            <KycStatusBadge status={overview.kycStatus} />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('earnings.withdrawScreen.kycBody')}
          </AppText>
          <Button
            label={t('earnings.withdrawScreen.kycAction')}
            variant="secondary"
            onPress={() => router.push('/earnings/kyc')}
          />
        </Card>
      ) : null}

      {providerBlocked ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="info" message={t('earnings.withdrawScreen.providerBody')} />
        </View>
      ) : null}

      <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
        <Input
          label={t('earnings.withdrawScreen.amountLabel')}
          value={amount}
          onChangeText={(value) => {
            setFormError(null);
            setAmount(value.replace(/[^0-9.,]/g, ''));
          }}
          keyboardType="decimal-pad"
          placeholder={t('earnings.withdrawScreen.amountPlaceholder')}
          editable={!submitting}
        />
        {amountMinor !== null && !displayError ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {formatUsd(amountMinor, locale)}
          </AppText>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('earnings.withdrawScreen.selectMethod')}
            </AppText>
            <Pressable accessibilityRole="button" onPress={() => router.push('/earnings/methods')}>
              <AppText variant="caption" color={colors.accent}>
                {t('earnings.actions.methods')}
              </AppText>
            </Pressable>
          </View>

          {methods.length === 0 ? (
            <Card style={{ gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.lg }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('earnings.withdrawScreen.noMethods')}
              </AppText>
              <Button
                label={t('earnings.withdrawScreen.addMethod')}
                variant="secondary"
                onPress={() => router.push('/earnings/methods')}
              />
            </Card>
          ) : (
            methods.map((method) => {
              const active = method.id === selectedMethodId;
              const descriptor =
                method.method === 'iban'
                  ? maskIban(method.iban)
                  : `•••• ${method.accountNumber?.slice(-4) ?? ''}`;
              return (
                <Pressable
                  key={method.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setSelectedMethodId(method.id);
                    setFormError(null);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    borderWidth: 1,
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? colors.accentSoft : colors.background,
                    borderRadius: radius.md,
                    padding: spacing.md,
                  }}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={active ? colors.accent : colors.muted}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="body" style={{ fontWeight: '600' }}>
                      {method.bankName}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary}>
                      {method.accountHolder} · {descriptor}
                    </AppText>
                  </View>
                  {method.isDefault ? (
                    <AppText variant="small" color={colors.muted}>
                      {t('earnings.methods.default')}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </View>

        {displayError ? (
          <AppText variant="caption" color={colors.danger}>
            {t(displayError)}
          </AppText>
        ) : null}

        <Button
          label={
            submitting
              ? t('earnings.withdrawScreen.submitting')
              : t('earnings.withdrawScreen.submit')
          }
          onPress={handleSubmit}
          loading={submitting}
          disabled={!canSubmit || (amountMinor !== null && liveError !== null)}
        />

        {!providerBlocked ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('earnings.withdrawScreen.providerSimulated')}
          </AppText>
        ) : null}
      </View>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
