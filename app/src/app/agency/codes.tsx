import { FeatureGuard } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { AppText, BackHeader, Button, Card, Input, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  createAgencyCode,
  fetchAgencyCampaigns,
  fetchAgencyCodes,
  fetchAgencyTeam,
  updateAgencyCode,
} from '@/features/agency/api';
import { dateLabel } from '@/features/agency/format';
import { agencyReferralLink } from '@/features/agency/links';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { CODE_STATUS_KEYS, CODE_STATUS_TONES } from '@/features/agency/labels';
import type { AgencyCampaign, AgencyCode, AgencyTeamMember } from '@/features/agency/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

interface CodesData {
  codes: AgencyCode[];
  team: AgencyTeamMember[];
  campaigns: AgencyCampaign[];
}

export default function AgencyCodesScreen() {
  return (
    <FeatureGuard feature="agency.codes">
      <AgencyCodesScreenInner />
    </FeatureGuard>
  );
}

function AgencyCodesScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async (): Promise<CodesData> => {
    if (!agencyId) return { codes: [], team: [], campaigns: [] };
    const codes = await fetchAgencyCodes(agencyId);
    if (!capabilities.manageCodes) return { codes, team: [], campaigns: [] };
    const [team, campaigns] = await Promise.all([
      fetchAgencyTeam(agencyId).catch(() => []),
      fetchAgencyCampaigns(agencyId).catch(() => []),
    ]);
    return { codes, team, campaigns };
  }, [agencyId, capabilities.manageCodes]);

  const { data, loading, error, reload } = useAgencyResource(loader);

  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [representativeId, setRepresentativeId] = useState<string | null>(null);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [validDays, setValidDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const representatives = (data?.team ?? []).filter(
    (member) => member.role === 'representative' && member.representative_id
  );
  const campaigns = data?.campaigns ?? [];

  const create = async () => {
    if (!agencyId) return;
    const days = Number(validDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      setFormError(t('agency.errors.invalidDays'));
      return;
    }
    const raw = code.trim().toUpperCase();
    if (raw && !/^[A-Z0-9]{6,16}$/.test(raw)) {
      setFormError(t('agency.errors.invalidCode'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await createAgencyCode(agencyId, {
        code: raw || undefined,
        representative_id: representativeId,
        campaign_id: campaignId,
        valid_days: days,
      });
      setCode('');
      setNotice(t('agency.codes.created'));
      setShowCreate(false);
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (codeId: string, status: 'active' | 'paused' | 'expired') => {
    setBusyCode(codeId);
    setNotice(null);
    try {
      await updateAgencyCode(codeId, status);
      setNotice(t('agency.codes.updated'));
      await reload();
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusyCode(null);
    }
  };

  const copyCode = async (value: string) => {
    await Clipboard.setStringAsync(value);
    setNotice(t('agency.codes.copied'));
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.codes.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.codes.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewCodes) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.codes.title')} fallbackHref="/agency" />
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
    <Screen scroll tab="invite">
      <BackHeader title={t('agency.codes.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.codes.subtitle')}
          </AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('agency.codes.attributionNote')}
          </AppText>
        </View>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        {capabilities.manageCodes ? (
          showCreate ? (
            <Card style={{ gap: spacing.md }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.codes.createTitle')}
              </AppText>
              <Input
                label={t('agency.codes.code')}
                value={code}
                onChangeText={(value) => {
                  setCode(value.toUpperCase());
                  setFormError(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={16}
                placeholder={t('agency.codes.codeHint')}
                error={formError ?? undefined}
              />
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.codes.representative')}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <ChoiceChip
                    label={t('agency.codes.none')}
                    active={representativeId === null}
                    onPress={() => setRepresentativeId(null)}
                  />
                  {representatives.map((member) => (
                    <ChoiceChip
                      key={member.member_id}
                      label={member.username ? `@${member.username}` : member.representative_code ?? '—'}
                      active={representativeId === member.representative_id}
                      onPress={() => setRepresentativeId(member.representative_id)}
                    />
                  ))}
                </View>
              </View>
              {campaigns.length > 0 ? (
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.codes.campaign')}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    <ChoiceChip
                      label={t('agency.codes.none')}
                      active={campaignId === null}
                      onPress={() => setCampaignId(null)}
                    />
                    {campaigns.map((campaign) => (
                      <ChoiceChip
                        key={campaign.id}
                        label={campaign.name}
                        active={campaignId === campaign.id}
                        onPress={() => setCampaignId(campaign.id)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              <Input
                label={t('agency.codes.validDays')}
                value={validDays}
                onChangeText={setValidDays}
                keyboardType="number-pad"
              />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label={t('agency.codes.create')} onPress={() => void create()} loading={busy} style={{ flex: 1 }} />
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
            <Button label={t('agency.codes.create')} onPress={() => setShowCreate(true)} />
          )
        ) : null}

        <SectionHeader
          icon="pricetags-outline"
          title={t('agency.codes.title')}
          actionLabel={capabilities.viewDashboard ? t('agency.performance.title') : undefined}
          onAction={
            capabilities.viewDashboard && agencyId
              ? () => router.push({ pathname: '/agency/performance', params: { agencyId } })
              : undefined
          }
        />
        {loading && !data ? <LoadingBlock /> : null}
        {data && data.codes.length === 0 ? <EmptyState icon="pricetags-outline" title={t('agency.codes.empty')} /> : null}

        {(data?.codes ?? []).map((row) => (
          <Card key={row.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1, letterSpacing: 1.5 }} numberOfLines={1}>
                {row.code}
              </AppText>
              <StatusBadge status={row.status} keys={CODE_STATUS_KEYS} tones={CODE_STATUS_TONES} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.codes.attributions')}: {row.attributions}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.codes.validUntil')}: {dateLabel(row.valid_until, locale)}
              </AppText>
              {row.campaign_name ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.codes.campaign')}: {row.campaign_name}
                </AppText>
              ) : null}
              {row.representative_username ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.codes.representative')}: @{row.representative_username}
                </AppText>
              ) : null}
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.codes.link')}
              </AppText>
              <AppText selectable variant="caption" style={{ opacity: 0.85 }}>
                {agencyReferralLink(row.code, { campaign: row.campaign_name })}
              </AppText>
              {row.status !== 'active' ? (
                <AppText variant="caption" color={colors.warning}>
                  {t('agency.codes.linkInactiveHint')}
                </AppText>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Button
                label={t('agency.codes.copyLink')}
                onPress={() => void copyCode(agencyReferralLink(row.code, { campaign: row.campaign_name }))}
              />
              <Button
                label={t('agency.codes.share')}
                variant="secondary"
                onPress={() =>
                  void Share.share({
                    message: `${row.code}\n${agencyReferralLink(row.code, { campaign: row.campaign_name })}`,
                  })
                }
              />
              {capabilities.manageCodes && row.status !== 'active' ? (
                <Button
                  label={t('agency.codes.activate')}
                  variant="secondary"
                  loading={busyCode === row.id}
                  onPress={() => void changeStatus(row.id, 'active')}
                />
              ) : null}
              {capabilities.manageCodes && row.status === 'active' ? (
                <Button
                  label={t('agency.codes.pause')}
                  variant="secondary"
                  loading={busyCode === row.id}
                  onPress={() => void changeStatus(row.id, 'paused')}
                />
              ) : null}
              {capabilities.manageCodes && row.status !== 'expired' ? (
                <Button
                  label={t('agency.codes.expire')}
                  variant="danger"
                  loading={busyCode === row.id}
                  onPress={() => void changeStatus(row.id, 'expired')}
                />
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
