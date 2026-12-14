import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencySettings, updateAgencySettings } from '@/features/agency/api';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_STATUS_KEYS, AGENCY_STATUS_TONES, VERIFICATION_STATUS_KEYS, VERIFICATION_STATUS_TONES } from '@/features/agency/labels';
import { EmptyState, ErrorBlock, LoadingBlock, SectionHeader, StatusBadge } from '@/features/agency/ui';

export default function AgencySettingsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencySettings(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [logo, setLogo] = useState('');
  const [countries, setCountries] = useState('');
  const [language, setLanguage] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    const agency = data.agency;
    const timer = setTimeout(() => {
      setName(agency.name ?? '');
      setLegalName(agency.legal_name ?? '');
      setDescription(agency.description ?? '');
      setWebsite(agency.website_url ?? '');
      setEmail(agency.contact_email ?? '');
      setPhone(agency.contact_phone ?? '');
      setLogo(agency.logo_url ?? '');
      setCountries((agency.operating_countries ?? []).join(', '));
      setLanguage(agency.primary_language ?? '');
    }, 0);
    return () => clearTimeout(timer);
  }, [data]);

  const save = async () => {
    if (!agencyId) return;
    if (name.trim().length < 2 || name.trim().length > 120) {
      setFormError(t('agency.errors.invalidName'));
      return;
    }
    const codes = countries
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);
    if (codes.some((code) => !/^[A-Z]{2}$/.test(code))) {
      setFormError(t('agency.errors.invalidCountry'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await updateAgencySettings(agencyId, {
        name: name.trim(),
        legal_name: legalName.trim(),
        description: description.trim(),
        website_url: website.trim(),
        contact_email: email.trim(),
        contact_phone: phone.trim(),
        logo_url: logo.trim(),
        operating_countries: codes.length > 0 ? codes : [data?.agency.country_code ?? 'US'],
        primary_language: language.trim(),
      });
      setNotice(t('agency.settings.saved'));
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewSettings) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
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

  const editable = capabilities.manageSettings;

  return (
    <Screen scroll>
      <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.settings.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {formError ? <Notice tone="error" message={formError} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
              <StatusBadge status={data.agency.status} keys={AGENCY_STATUS_KEYS} tones={AGENCY_STATUS_TONES} />
              <StatusBadge
                status={data.agency.verification_status}
                keys={VERIFICATION_STATUS_KEYS}
                tones={VERIFICATION_STATUS_TONES}
              />
            </View>
            {!editable ? <Notice tone="info" message={t('agency.settings.onlyOwners')} /> : null}

            <Input label={t('agency.settings.name')} value={name} onChangeText={setName} editable={editable} />
            <Input label={t('agency.settings.legalName')} value={legalName} onChangeText={setLegalName} editable={editable} />
            <Input
              label={t('agency.settings.description')}
              value={description}
              onChangeText={setDescription}
              editable={editable}
              multiline
              style={{ height: 96, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
            <Input
              label={t('agency.settings.website')}
              value={website}
              onChangeText={setWebsite}
              autoCapitalize="none"
              keyboardType="url"
              editable={editable}
            />
            <Input
              label={t('agency.settings.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              editable={editable}
            />
            <Input
              label={t('agency.settings.phone')}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              editable={editable}
            />
            <Input
              label={t('agency.settings.logo')}
              value={logo}
              onChangeText={setLogo}
              autoCapitalize="none"
              keyboardType="url"
              editable={editable}
            />
            <Input
              label={t('agency.settings.countries')}
              value={countries}
              onChangeText={setCountries}
              autoCapitalize="characters"
              placeholder="US, TR, DE"
              editable={editable}
            />
            <Input
              label={t('agency.settings.language')}
              value={language}
              onChangeText={setLanguage}
              autoCapitalize="none"
              maxLength={8}
              editable={editable}
            />

            {editable ? (
              <Button
                label={t('agency.settings.save')}
                onPress={() => void save()}
                loading={busy}
                disabled={busy}
              />
            ) : null}
            <SectionHeader title={t('agency.settings.title')} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
