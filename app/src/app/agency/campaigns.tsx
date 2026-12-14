import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { CountryField } from '@/features/countries/CountryField';
import { CountryPicker } from '@/features/countries/CountryPicker';
import type { CountryOption } from '@/features/countries/data';
import { useI18n, type TranslationKey } from '@/i18n';
import { createAgencyCampaign, fetchAgencyCampaigns, updateAgencyCampaign } from '@/features/agency/api';
import { dateLabel, isIsoDate } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { CAMPAIGN_STATUS_KEYS, CAMPAIGN_STATUS_TONES } from '@/features/agency/labels';
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

export default function AgencyCampaignsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyCampaigns(agencyId) : []),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState('');
  const [activateNow, setActivateNow] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyCampaign, setBusyCampaign] = useState<string | null>(null);

  const create = async () => {
    if (!agencyId) return;
    if (name.trim().length < 2 || name.trim().length > 120) {
      setFormError(t('agency.errors.campaignName'));
      return;
    }
    if (code.trim() && !/^[A-Z0-9]{6,16}$/.test(code.trim().toUpperCase())) {
      setFormError(t('agency.errors.invalidCode'));
      return;
    }
    if (endsAt.trim() && !isIsoDate(endsAt.trim())) {
      setFormError(t('agency.campaigns.dateHint'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await createAgencyCampaign(agencyId, {
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        country_code: country ?? undefined,
        ends_at: endsAt.trim() || undefined,
        activate: activateNow,
      });
      setName('');
      setCode('');
      setEndsAt('');
      setShowCreate(false);
      setNotice(t('agency.campaigns.created'));
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (campaignId: string, status: 'active' | 'paused' | 'ended') => {
    const run = async () => {
      setBusyCampaign(campaignId);
      setNotice(null);
      try {
        await updateAgencyCampaign(campaignId, status);
        setNotice(t('agency.campaigns.updated'));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setBusyCampaign(null);
      }
    };
    if (status !== 'ended') {
      await run();
      return;
    }
    Alert.alert(t('agency.campaigns.end'), t('agency.terminateConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.campaigns.end'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.campaigns.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.campaigns.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewCampaigns) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.campaigns.title')} fallbackHref="/agency" />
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
      <BackHeader title={t('agency.campaigns.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.campaigns.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        {capabilities.manageCodes ? (
          showCreate ? (
            <Card style={{ gap: spacing.md }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.campaigns.createTitle')}
              </AppText>
              <Input
                label={t('agency.campaigns.name')}
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  setFormError(null);
                }}
                maxLength={120}
                error={formError ?? undefined}
              />
              <Input
                label={t('agency.campaigns.code')}
                value={code}
                onChangeText={(value) => setCode(value.toUpperCase())}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={16}
              />
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.campaigns.country')}
                </AppText>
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
                  <View style={{ flex: 1 }}>
                    <CountryField code={country} />
                  </View>
                  <Ionicons name="chevron-down" size={16} color={colors.muted} />
                </Pressable>
              </View>
              <Input
                label={t('agency.campaigns.endsAt')}
                value={endsAt}
                onChangeText={setEndsAt}
                placeholder={t('agency.campaigns.dateHint')}
                autoCapitalize="none"
              />
              <Checkbox
                checked={activateNow}
                onToggle={() => setActivateNow((value) => !value)}
                label={t('agency.campaigns.activateNow')}
              />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label={t('agency.campaigns.create')} onPress={() => void create()} loading={busy} style={{ flex: 1 }} />
                <Button
                  label={t('common.cancel')}
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => {
                    setShowCreate(false);
                    setFormError(null);
                  }}
                />
              </View>
            </Card>
          ) : (
            <Button label={t('agency.campaigns.create')} onPress={() => setShowCreate(true)} />
          )
        ) : null}

        <SectionHeader title={t('agency.campaigns.title')} />
        {loading && !data ? <LoadingBlock /> : null}
        {data && data.length === 0 ? <EmptyState icon="megaphone-outline" title={t('agency.campaigns.empty')} /> : null}

        {(data ?? []).map((campaign) => (
          <Card key={campaign.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {campaign.name}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {campaign.code}
                  {campaign.country_code ? ` · ${campaign.country_code}` : ''}
                </AppText>
              </View>
              <StatusBadge status={campaign.status} keys={CAMPAIGN_STATUS_KEYS} tones={CAMPAIGN_STATUS_TONES} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.campaigns.codesCount')}: {campaign.codes}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.campaigns.attributions')}: {campaign.attributions}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.campaigns.endsAt')}: {dateLabel(campaign.ends_at, locale)}
              </AppText>
            </View>
            {capabilities.manageCodes ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {campaign.status !== 'active' && campaign.status !== 'ended' ? (
                  <Button
                    label={t('agency.campaigns.activate')}
                    variant="secondary"
                    loading={busyCampaign === campaign.id}
                    onPress={() => void changeStatus(campaign.id, 'active')}
                  />
                ) : null}
                {campaign.status === 'active' ? (
                  <Button
                    label={t('agency.campaigns.pause')}
                    variant="secondary"
                    loading={busyCampaign === campaign.id}
                    onPress={() => void changeStatus(campaign.id, 'paused')}
                  />
                ) : null}
                {campaign.status !== 'ended' ? (
                  <Button
                    label={t('agency.campaigns.end')}
                    variant="danger"
                    onPress={() => void changeStatus(campaign.id, 'ended')}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>
        ))}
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
