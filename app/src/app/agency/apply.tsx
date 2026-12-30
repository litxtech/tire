import * as WebBrowser from 'expo-web-browser';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, BackHeader, Button, Card, Checkbox, Input, Notice, Screen } from '@/features/agency/shell';
import { colors, radius, spacing } from '@/features/agency/palette';
import { CountryField } from '@/features/countries/CountryField';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { type CountryOption } from '@/features/countries/data';
import { getCountry } from '@/features/countries/helpers';
import { useI18n, type TranslationKey } from '@/i18n';
import { applyForAgency, requestAgencyPortalCredentials } from '@/features/agency/api';
import { AGENCY_POLICY_URL } from '@/features/agency/links';
import { useAgencyMe } from '@/features/agency/hooks';
import { ChoiceChip, ErrorBlock, LoadingBlock } from '@/features/agency/ui';
import { BUSINESS_TYPE_KEYS } from '@/features/agency/labels';
import type { AgencyApplication } from '@/features/agency/types';

const BUSINESS_TYPES = ['individual', 'business', 'network', 'media'] as const;
const ISO_CODE = /^[A-Z]{2}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface AgencyApplyFormProps {
  existing: AgencyApplication | null;
  locked: boolean;
  defaultCountry: string | null;
  reload: () => Promise<void>;
  onSubmitted: (credentials?: 'failed' | null) => void;
}

function AgencyApplyForm({ existing, locked, defaultCountry, reload, onSubmitted }: AgencyApplyFormProps) {
  const { t } = useI18n();
  const [name, setName] = useState(existing?.requested_agency_name ?? '');
  const [legalName, setLegalName] = useState(existing?.legal_name ?? '');
  const [country, setCountry] = useState<string | null>(existing?.country_code ?? null);
  const [operating, setOperating] = useState((existing?.operating_countries ?? []).join(', '));
  const [businessType, setBusinessType] = useState<string>(existing?.business_type ?? 'individual');
  const [website, setWebsite] = useState(existing?.website_url ?? '');
  const [email, setEmail] = useState(
    (existing?.contact_details as { email?: string } | null)?.email ?? ''
  );
  const [phone, setPhone] = useState(
    (existing?.contact_details as { phone?: string } | null)?.phone ?? ''
  );
  const [terms, setTerms] = useState(Boolean(existing?.terms_accepted_at));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Profil ülkesi oturumdan biraz geç gelebilir; seçim yoksa varsayılan olarak gösterilir.
  const selectedCountry = country ?? defaultCountry;

  const operatingCodes = useMemo(
    () =>
      operating
        .split(',')
        .map((value) => value.trim().toUpperCase())
        .filter(Boolean),
    [operating]
  );

  const invalidOperating = useMemo(
    () => [...new Set(operatingCodes.filter((code) => !ISO_CODE.test(code)))],
    [operatingCodes]
  );

  const nameTooShort = name.trim().length < 2 || name.trim().length > 120;
  const websiteInvalid = website.trim().length > 0 && !/^https?:\/\/.+/.test(website.trim());

  const cleanEmail = email.trim().toLowerCase();
  const emailMissing = cleanEmail.length === 0;
  const emailInvalid = !emailMissing && (cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail));

  const countryError = attempted && !selectedCountry ? t('validation.country') : undefined;
  const operatingError =
    attempted && invalidOperating.length > 0
      ? `${t('agency.errors.invalidCountry')} (${invalidOperating.join(', ')})`
      : undefined;
  const emailError =
    attemptedSubmit && emailMissing
      ? t('agency.apply.errorEmailRequired')
      : attemptedSubmit && emailInvalid
        ? t('agency.apply.errorEmailInvalid')
        : undefined;

  const validate = (submit: boolean): string | null => {
    if (nameTooShort) return t('agency.apply.errorName');
    if (!selectedCountry) return t('validation.country');
    if (submit && emailMissing) return t('agency.apply.errorEmailRequired');
    if (submit && emailInvalid) return t('agency.apply.errorEmailInvalid');
    if (submit && !terms) return t('agency.apply.errorTerms');
    if (invalidOperating.length > 0) {
      return `${t('agency.errors.invalidCountry')} (${invalidOperating.join(', ')})`;
    }
    if (websiteInvalid) return t('agency.errors.generic');
    return null;
  };

  const save = async (submit: boolean) => {
    setAttempted(true);
    setAttemptedSubmit(submit);
    const issue = validate(submit);
    if (issue) {
      setFormError(issue);
      return;
    }
    setBusy(submit ? 'submit' : 'draft');
    setFormError(null);
    setSuccess(null);
    try {
      const saved = await applyForAgency({
        requested_agency_name: name.trim(),
        legal_name: legalName.trim() || undefined,
        country_code: selectedCountry ?? '',
        operating_countries:
          operatingCodes.length > 0
            ? [...new Set(operatingCodes)]
            : selectedCountry
              ? [selectedCountry]
              : [],
        business_type: businessType,
        website_url: website.trim() || undefined,
        contact_details: { email: cleanEmail || undefined, phone: phone.trim() || undefined },
        terms_accepted: terms,
        submit,
      });
      let credentialsFailed = false;
      if (submit) {
        try {
          await requestAgencyPortalCredentials(saved.id);
        } catch {
          credentialsFailed = true;
        }
      }
      await reload();
      setAttempted(false);
      setAttemptedSubmit(false);
      setSuccess(submit ? t('agency.apply.submitted') : t('agency.apply.savedDraft'));
      if (submit) onSubmitted(credentialsFailed ? 'failed' : null);
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {t('agency.apply.subtitle')}
      </AppText>

      {locked ? (
        <Card style={{ gap: spacing.md }}>
          <Notice tone="info" message={t('agency.hub.applicationPending')} />
          <Button label={t('agency.hub.openApplication')} variant="secondary" onPress={onSubmitted} />
        </Card>
      ) : null}

      <Input
        label={t('agency.apply.name')}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setFormError(null);
        }}
        placeholder={t('agency.apply.nameHint')}
        maxLength={120}
        editable={!locked}
        error={attempted && nameTooShort ? t('agency.apply.errorName') : undefined}
      />
      <Input
        label={t('agency.apply.legalName')}
        value={legalName}
        onChangeText={setLegalName}
        placeholder={t('agency.apply.legalHint')}
        maxLength={160}
        editable={!locked}
      />

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.apply.country')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          disabled={locked}
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => ({
            height: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: countryError ? colors.danger : colors.border,
            backgroundColor: colors.background,
            paddingHorizontal: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <View style={{ flex: 1 }}>
            <CountryField code={selectedCountry} />
          </View>
          <Ionicons name="chevron-down" size={16} color={colors.muted} />
        </Pressable>
        {countryError ? (
          <AppText variant="caption" color={colors.danger}>
            {countryError}
          </AppText>
        ) : null}
      </View>

      <Input
        label={t('agency.apply.operatingCountries')}
        value={operating}
        onChangeText={(value) => {
          setOperating(value.toUpperCase());
          setFormError(null);
        }}
        placeholder={t('agency.apply.operatingHint')}
        autoCapitalize="characters"
        editable={!locked}
        error={operatingError}
      />

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.apply.businessType')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {BUSINESS_TYPES.map((type) => (
            <ChoiceChip
              key={type}
              label={t(BUSINESS_TYPE_KEYS[type])}
              active={businessType === type}
              disabled={locked}
              onPress={() => setBusinessType(type)}
            />
          ))}
        </View>
      </View>

      <Input
        label={t('agency.apply.website')}
        value={website}
        onChangeText={setWebsite}
        placeholder={t('agency.apply.websiteHint')}
        autoCapitalize="none"
        keyboardType="url"
        editable={!locked}
        error={attempted && websiteInvalid ? t('agency.errors.generic') : undefined}
      />
      <View style={{ gap: spacing.xs }}>
        <Input
          label={t('agency.apply.contactEmail')}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setFormError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="ornek@sirket.com"
          editable={!locked}
          error={emailError}
        />
        {!locked ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.apply.contactEmailHint')}
          </AppText>
        ) : null}
      </View>
      <Input
        label={t('agency.apply.contactPhone')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder={t('agency.apply.contactHint')}
        editable={!locked}
      />

      <Notice tone="info" message={t('agency.apply.documentsNote')} />

      <Checkbox
        checked={terms}
        onToggle={() => setTerms((current) => !current)}
        disabled={locked}
        label={t('agency.apply.terms')}
      />
      <Pressable accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(AGENCY_POLICY_URL)}>
        <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
          {t('agency.apply.termsOpen')}
        </AppText>
      </Pressable>

      {formError ? <Notice tone="error" message={formError} /> : null}
      {success ? <Notice tone="success" message={success} /> : null}

      {!locked ? (
        <View style={{ gap: spacing.sm }}>
          <Button
            label={t('agency.apply.submit')}
            onPress={() => void save(true)}
            loading={busy === 'submit'}
            disabled={busy !== null}
          />
          <Button
            label={t('agency.apply.saveDraft')}
            variant="secondary"
            onPress={() => void save(false)}
            loading={busy === 'draft'}
            disabled={busy !== null}
          />
        </View>
      ) : null}

      <CountryPicker
        visible={pickerOpen}
        selectedCode={selectedCountry}
        onSelect={(option: CountryOption) => {
          setCountry(option.code);
          setFormError(null);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

export default function AgencyApplyScreen() {
  return (
    <FeatureGuard feature="agency.apply">
      <AgencyApplyScreenInner />
    </FeatureGuard>
  );
}

function AgencyApplyScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const { me, loading, error, reload, user } = useAgencyMe();
  const existing = me?.application ?? null;
  const locked = Boolean(
    existing && ['submitted', 'under_review', 'approved'].includes(existing.application_status)
  );
  const profileCountry =
    getCountry(typeof user?.user_metadata?.country_code === 'string' ? user.user_metadata.country_code : null)
      ?.code ?? null;

  return (
    <Screen scroll>
      <BackHeader title={t('agency.apply.title')} fallbackHref="/agency" />
      {loading && !me ? (
        <LoadingBlock />
      ) : error && !me ? (
        <ErrorBlock message={t(error)} onRetry={() => void reload()} />
      ) : (
        <AgencyApplyForm
          key={existing?.id ?? 'new'}
          existing={existing}
          locked={locked}
          defaultCountry={profileCountry}
          reload={reload}
          onSubmitted={(credentials) =>
            credentials === 'failed'
              ? router.replace({ pathname: '/agency/status', params: { credentials: 'failed' } })
              : router.replace('/agency/status')
          }
        />
      )}
    </Screen>
  );
}
