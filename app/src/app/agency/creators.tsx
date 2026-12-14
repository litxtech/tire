import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyCreatorPlans,
  fetchAgencyCreators,
  inviteCreator,
  updateCreatorMembership,
} from '@/features/agency/api';
import { InviteUserSearch } from '@/features/agency/InviteUserSearch';
import { dateLabel, dateTimeLabel, money } from '@/features/agency/format';
import { startDirectConversation } from '@/features/messages/api';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { CREATOR_STATUS_KEYS, CREATOR_STATUS_TONES } from '@/features/agency/labels';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

export default function AgencyCreatorsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async () => {
    if (!agencyId) return { creators: [], plans: [] };
    const [creators, plans] = await Promise.all([
      fetchAgencyCreators(agencyId),
      fetchAgencyCreatorPlans(agencyId).catch(() => []),
    ]);
    return { creators, plans };
  }, [agencyId]);
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [username, setUsername] = useState('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [exclusive, setExclusive] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState<string | null>(null);

  const creators = data?.creators ?? [];
  const plans = data?.plans ?? [];
  const effectivePlanId = planId ?? plans[0]?.id ?? null;

  const openChat = async (userId: string) => {
    setChatBusy(userId);
    setNotice(null);
    try {
      const conversationId = await startDirectConversation(userId);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setChatBusy(null);
    }
  };

  const sendInvite = async () => {
    if (!agencyId || !username.trim()) return;
    setInviteBusy(true);
    setInviteError(null);
    setNotice(null);
    try {
      await inviteCreator(agencyId, {
        username: username.trim().replace(/^@/, ''),
        commission_plan_id: effectivePlanId,
        exclusive,
      });
      setUsername('');
      setExclusive(false);
      setNotice(t('agency.creators.inviteSent'));
      await reload();
    } catch (err) {
      setInviteError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setInviteBusy(false);
    }
  };

  const update = async (membershipId: string, action: 'pause' | 'resume' | 'terminate') => {
    const run = async () => {
      setBusyId(membershipId);
      setNotice(null);
      try {
        await updateCreatorMembership(membershipId, action);
        setNotice(t('agency.creators.updated'));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setBusyId(null);
      }
    };
    if (action !== 'terminate') {
      await run();
      return;
    }
    Alert.alert(t('agency.creators.terminate'), t('agency.terminateConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.creators.terminate'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewTeam) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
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

  const canManage = capabilities.manageCreators;
  const hasUnplannedCreator = creators.some(
    (creator) =>
      ['active', 'paused'].includes(creator.creator_status) &&
      !creator.effective_plan &&
      !creator.commission_plan
  );

  return (
    <Screen scroll>
      <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.creators.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        {canManage ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {t('agency.creators.inviteTitle')}
            </AppText>
            {agencyId ? (
              <InviteUserSearch
                agencyId={agencyId}
                label={t('agency.creators.username')}
                value={username}
                onChangeText={(value) => {
                  setUsername(value);
                  setInviteError(null);
                }}
                error={inviteError ?? undefined}
              />
            ) : null}
            <Checkbox
              checked={exclusive}
              onToggle={() => setExclusive((value) => !value)}
              label={`${t('agency.creators.exclusive')} — ${t('agency.creators.exclusiveHint')}`}
            />
            {plans.length > 0 ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.plan')}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {plans.map((plan) => (
                    <ChoiceChip
                      key={plan.id}
                      label={plan.name}
                      active={effectivePlanId === plan.id}
                      onPress={() => setPlanId(plan.id)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <AppText variant="caption" color={colors.muted}>
              {t('agency.creators.planHint')}
            </AppText>
            <Button
              label={t('agency.creators.invite')}
              onPress={() => void sendInvite()}
              loading={inviteBusy}
              disabled={!username.trim()}
            />
          </Card>
        ) : (
          <Notice tone="info" message={t('agency.creators.onlyManagers')} />
        )}

        <SectionHeader title={t('agency.creators.title')} />
        {hasUnplannedCreator ? <Notice tone="info" message={t('agency.creators.noPlan')} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {data && creators.length === 0 ? <EmptyState icon="star-outline" title={t('agency.creators.empty')} /> : null}

        {creators.map((creator) => (
          <Card key={creator.membership_id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {creator.username ? `@${creator.username}` : creator.creator_user_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {creator.country_code ?? '—'}
                  {creator.start_date ? ` · ${dateLabel(creator.start_date, locale)}` : ''}
                </AppText>
              </View>
              <StatusBadge
                status={creator.creator_status}
                keys={CREATOR_STATUS_KEYS}
                tones={CREATOR_STATUS_TONES}
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.revenue30')}: {money(creator.revenue_30d_usd_minor, 'USD', locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.commission30')}:{' '}
                {money(creator.agency_commission_30d_minor, creator.commission_currency ?? 'USD', locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {creator.exclusive ? t('agency.creators.exclusiveYes') : t('agency.creators.exclusiveNo')}
              </AppText>
              {creator.effective_plan ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.plan')}: {creator.effective_plan.name}
                </AppText>
              ) : creator.commission_plan ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.plan')}: {creator.commission_plan.name}
                </AppText>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.gifts30d')}: {creator.gifts_30d_count} ({creator.gifts_30d_coins} coin)
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.calls30d')}: {creator.calls_30d}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.minutes30d')}: {creator.minutes_30d}
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                {t('agency.team.lastActive')}:{' '}
                {creator.last_active_at ? dateTimeLabel(creator.last_active_at, locale) : '—'}
              </AppText>
              {creator.creator_status !== 'terminated' && creator.creator_status !== 'rejected' ? (
                <Button
                  label={t('agency.team.message')}
                  variant="secondary"
                  loading={chatBusy === creator.creator_user_id}
                  onPress={() => void openChat(creator.creator_user_id)}
                />
              ) : null}
            </View>

            {canManage && !['terminated', 'rejected'].includes(creator.creator_status) ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {creator.creator_status === 'paused' ? (
                  <Button
                    label={t('agency.creators.resume')}
                    variant="secondary"
                    loading={busyId === creator.membership_id}
                    onPress={() => void update(creator.membership_id, 'resume')}
                  />
                ) : creator.creator_status === 'active' ? (
                  <Button
                    label={t('agency.creators.pause')}
                    variant="secondary"
                    loading={busyId === creator.membership_id}
                    onPress={() => void update(creator.membership_id, 'pause')}
                  />
                ) : null}
                <Button
                  label={t('agency.creators.terminate')}
                  variant="danger"
                  onPress={() => void update(creator.membership_id, 'terminate')}
                />
              </View>
            ) : null}
          </Card>
        ))}
      </View>
    </Screen>
  );
}
