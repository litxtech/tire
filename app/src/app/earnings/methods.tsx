import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  fetchPayoutMethods,
  removePayoutMethod,
  savePayoutMethod,
} from '@/features/earnings/api';
import { maskIban } from '@/features/earnings/format';
import type { PayoutMethod, PayoutMethodKind } from '@/features/earnings/types';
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
  isDefault: boolean;
}

const EMPTY_FORM: FormState = {
  method: 'iban',
  accountHolder: '',
  bankName: '',
  iban: '',
  accountNumber: '',
  bankCountry: null,
  bankAddress: '',
  isDefault: false,
};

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

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setMethods(await fetchPayoutMethods());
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

  function startAdd() {
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setNotice(null);
    setError(null);
  }

  function startEdit(method: PayoutMethod) {
    setForm({
      id: method.id,
      method: method.method,
      accountHolder: method.accountHolder,
      bankName: method.bankName,
      iban: method.iban ?? '',
      accountNumber: method.accountNumber ?? '',
      bankCountry: method.bankCountry,
      bankAddress: method.bankAddress ?? '',
      isDefault: method.isDefault,
    });
    setFormOpen(true);
    setNotice(null);
    setError(null);
  }

  async function handleSave() {
    setError(null);
    setNotice(null);
    if (
      !form.accountHolder.trim() ||
      !form.bankName.trim() ||
      !form.bankCountry ||
      (form.method === 'iban' ? !form.iban.trim() : !form.accountNumber.trim())
    ) {
      setError('validation.required');
      return;
    }
    setSaving(true);
    try {
      await savePayoutMethod({
        id: form.id,
        method: form.method,
        accountHolder: form.accountHolder.trim(),
        bankName: form.bankName.trim(),
        iban: form.iban,
        accountNumber: form.accountNumber.trim(),
        bankCountry: form.bankCountry,
        bankAddress: form.bankAddress.trim() || undefined,
        isDefault: form.isDefault,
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
    <Screen scroll>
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
        </Card>
      ) : null}

      <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
        {methods.map((method) => {
          const country = getCountry(method.bankCountry);
          const masked =
            method.method === 'iban'
              ? maskIban(method.iban)
              : `•••• ${method.accountNumber?.slice(-4) ?? ''}`;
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
                  <Ionicons name="card-outline" size={18} color={colors.accent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }}>
                    {method.bankName}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {method.accountHolder} · {masked}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {country ? `${flagEmoji(country.code)} ${countryName(country, language)}` : method.bankCountry}
                    {' · '}
                    {t(
                      method.method === 'iban'
                        ? 'earnings.methods.type.iban'
                        : 'earnings.methods.type.localTransfer'
                    )}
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
                          bankName: method.bankName,
                          iban: method.iban ?? undefined,
                          accountNumber: method.accountNumber ?? undefined,
                          bankCountry: method.bankCountry,
                          bankAddress: method.bankAddress ?? undefined,
                          isDefault: true,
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
        <Button
          label={t('earnings.methods.add')}
          variant="secondary"
          onPress={startAdd}
          style={{ marginTop: spacing.lg }}
        />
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
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {(['iban', 'local_transfer'] as const).map((kind) => {
                const active = form.method === kind;
                return (
                  <Pressable
                    key={kind}
                    accessibilityRole="button"
                    onPress={() => setForm((prev) => ({ ...prev, method: kind }))}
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
                    <AppText variant="caption" color={active ? colors.accent : colors.textSecondary}>
                      {t(
                        kind === 'iban'
                          ? 'earnings.methods.type.iban'
                          : 'earnings.methods.type.localTransfer'
                      )}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Input
            label={t('earnings.methods.holder')}
            value={form.accountHolder}
            onChangeText={(value) => setForm((prev) => ({ ...prev, accountHolder: value }))}
            autoCapitalize="words"
            maxLength={120}
          />
          <Input
            label={t('earnings.methods.bank')}
            value={form.bankName}
            onChangeText={(value) => setForm((prev) => ({ ...prev, bankName: value }))}
            autoCapitalize="words"
            maxLength={120}
          />
          {form.method === 'iban' ? (
            <View style={{ gap: spacing.xs }}>
              <Input
                label={t('earnings.methods.iban')}
                value={form.iban}
                onChangeText={(value) => setForm((prev) => ({ ...prev, iban: value.toUpperCase() }))}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={42}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
              />
              <AppText variant="small" color={colors.muted}>
                {t('earnings.methods.ibanHint')}
              </AppText>
            </View>
          ) : (
            <Input
              label={t('earnings.methods.accountNumber')}
              value={form.accountNumber}
              onChangeText={(value) => setForm((prev) => ({ ...prev, accountNumber: value }))}
              keyboardType="number-pad"
              maxLength={34}
            />
          )}

          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('earnings.methods.bankCountry')}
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

          <Input
            label={`${t('earnings.methods.bankAddress')} (${t('earnings.methods.addressOptional')})`}
            value={form.bankAddress}
            onChangeText={(value) => setForm((prev) => ({ ...prev, bankAddress: value }))}
            maxLength={200}
          />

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
