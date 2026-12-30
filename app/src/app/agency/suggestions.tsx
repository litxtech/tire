import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  AppText,
  Avatar,
  BackHeader,
  Badge,
  Button,
  Card,
  Checkbox,
  Notice,
  Screen,
} from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyCreatorPlans,
  fetchAgencyCreatorSuggestions,
  inviteCreator,
} from '@/features/agency/api';
import {
  dateLabel,
  dateTimeLabel,
  numberLabel,
  numericIsolate,
} from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { creatorPlanLabel } from '@/features/agency/labels';
import type {
  AgencyCreatorSuggestion,
  AgencyCreatorSuggestionsPage,
  CommissionPlan,
} from '@/features/agency/types';
import { FeatureGuard } from '@/features/featureControls';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  InfoRow,
  LoadingBlock,
  PillButton,
  SearchField,
  SectionHeader,
} from '@/features/agency/ui';

const PAGE_SIZE = 20;

/**
 * Üretici önerileri.
 *
 * Kaynak `agency_creator_suggestions` RPC'sidir: ajansı olmayan, aktif,
 * yetişkin, görünür ve kadın (kimlik beyanı öncelikli) kullanıcılar çevrimiçi
 * olanlar başta olacak şekilde listelenir. Sunucu listeyi canlı tutar; davet
 * gönderilen aday `inviteCreator` sonrası listeden kendiliğinden düşer.
 * Davet düğmesi yalnızca davet yetkisi olan rollere (sahip/yönetici/müdür)
 * gösterilir; yetki her çağrıda sunucuda ayrıca doğrulanır.
 */
export default function AgencySuggestionsScreen() {
  return (
    <FeatureGuard feature="agency.suggestions">
      <AgencySuggestionsScreenInner />
    </FeatureGuard>
  );
}

function displayName(row: AgencyCreatorSuggestion): string {
  const name = [row.first_name, row.last_name]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return name || (row.username ? `@${row.username}` : row.user_id.slice(0, 8));
}

function AgencySuggestionsScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loader = useCallback(
    async (): Promise<AgencyCreatorSuggestionsPage | null> =>
      agencyId
        ? fetchAgencyCreatorSuggestions(agencyId, {
            search: query || null,
            onlineOnly,
            limit: PAGE_SIZE,
            offset: 0,
          })
        : null,
    [agencyId, query, onlineOnly]
  );
  const { data, setData, loading, error, reload } = useAgencyResource(loader);

  const plansLoader = useCallback(async (): Promise<CommissionPlan[]> => {
    if (!agencyId) return [];
    try {
      return await fetchAgencyCreatorPlans(agencyId);
    } catch {
      return [];
    }
  }, [agencyId]);
  const plansResource = useAgencyResource(plansLoader);
  const plans = plansResource.data ?? [];

  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [inviteTarget, setInviteTarget] = useState<AgencyCreatorSuggestion | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [exclusive, setExclusive] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);

  const effectivePlanId = planId ?? plans[0]?.id ?? null;

  const loadMore = async () => {
    if (!agencyId || !data || data.rows.length >= data.total) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await fetchAgencyCreatorSuggestions(agencyId, {
        search: query || null,
        onlineOnly,
        limit: PAGE_SIZE,
        offset: data.rows.length,
      });
      setData({ ...next, rows: [...data.rows, ...next.rows] });
    } catch (err) {
      setMoreError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setLoadingMore(false);
    }
  };

  const beginInvite = (row: AgencyCreatorSuggestion) => {
    setInviteTarget(row);
    setInviteError(null);
    setNotice(null);
    setExpandedId(row.user_id);
  };

  const sendInvite = async (row: AgencyCreatorSuggestion) => {
    if (!agencyId || !row.username) return;
    setInviteBusy(true);
    setInviteError(null);
    setNotice(null);
    try {
      await inviteCreator(agencyId, {
        username: row.username.trim().replace(/^@/, ''),
        commission_plan_id: effectivePlanId,
        exclusive,
      });
      setInvitedIds((current) => (current.includes(row.user_id) ? current : [...current, row.user_id]));
      setInviteTarget(null);
      setExclusive(false);
      setNotice(t('agency.suggestions.inviteSent'));
      await reload();
    } catch (err) {
      setInviteError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setInviteBusy(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.suggestions.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.suggestions.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.manageCreators) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.suggestions.title')} fallbackHref="/agency" />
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
      <BackHeader title={t('agency.suggestions.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.suggestions.subtitle')}
        </AppText>

        <SearchField
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder={t('agency.suggestions.searchPlaceholder')}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <ChoiceChip
            label={t('agency.suggestions.onlineOnly')}
            icon="radio-button-on"
            active={onlineOnly}
            onPress={() => setOnlineOnly((value) => !value)}
          />
        </View>

        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {moreError ? <Notice tone="error" message={moreError} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        <SectionHeader
          icon="sparkles-outline"
          title={t('agency.suggestions.title')}
          subtitle={
            data ? t('agency.suggestions.total', { count: numberLabel(data.total, locale) }) : undefined
          }
        />

        {data && data.rows.length === 0 ? (
          <EmptyState icon="people-outline" title={t('agency.suggestions.empty')} />
        ) : null}

        {(data?.rows ?? []).map((row) => {
          const expanded = expandedId === row.user_id || inviteTarget?.user_id === row.user_id;
          const invited = invitedIds.includes(row.user_id);
          const inviteOpen = inviteTarget?.user_id === row.user_id;
          return (
            <Card key={row.user_id} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Avatar
                  uri={row.avatar_url}
                  name={row.username ?? row.user_id}
                  userId={row.user_id}
                  size={46}
                />
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {displayName(row)}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {row.username ? `@${row.username}` : row.user_id.slice(0, 8)}
                    {row.country_code ? ` · ${row.country_code}` : ''}
                  </AppText>
                </View>
                <Badge
                  tone={row.is_online ? 'success' : 'neutral'}
                  label={t(row.is_online ? 'agency.suggestions.online' : 'agency.suggestions.offline')}
                />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.suggestions.pricePerMinute')}:{' '}
                  {row.price_per_minute != null
                    ? t('agency.suggestions.pricePerMinuteValue', {
                        coins: numberLabel(row.price_per_minute, locale),
                      })
                    : '—'}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.suggestions.calls30')}: {numericIsolate(numberLabel(row.calls_30d, locale))}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.suggestions.minutes30')}:{' '}
                  {numericIsolate(
                    t('agency.suggestions.minutesValue', {
                      minutes: numberLabel(row.minutes_30d, locale),
                    })
                  )}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.suggestions.stories30')}:{' '}
                  {numericIsolate(numberLabel(row.stories_30d, locale))}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.suggestions.lives30')}:{' '}
                  {numericIsolate(numberLabel(row.lives_30d, locale))}
                </AppText>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
                <PillButton
                  label={t(expanded ? 'agency.suggestions.hideDetail' : 'agency.suggestions.detail')}
                  icon={expanded ? 'chevron-up' : 'chevron-down'}
                  tone="neutral"
                  onPress={() => setExpandedId(expanded && !inviteOpen ? null : row.user_id)}
                />
                {invited ? (
                  <PillButton label={t('agency.suggestions.invited')} icon="checkmark" tone="success" disabled />
                ) : !inviteOpen ? (
                  <PillButton
                    label={t('agency.suggestions.invite')}
                    icon="person-add"
                    tone="accent"
                    filled
                    disabled={!row.username}
                    onPress={() => beginInvite(row)}
                  />
                ) : null}
              </View>

              {expanded ? (
                <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.suggestions.bio')}: {row.bio?.trim() || t('agency.suggestions.noBio')}
                  </AppText>
                  <InfoRow
                    label={t('agency.suggestions.callsAll')}
                    value={numberLabel(row.calls_all, locale)}
                  />
                  <InfoRow
                    label={t('agency.suggestions.minutesAll')}
                    value={t('agency.suggestions.minutesValue', {
                      minutes: numberLabel(row.minutes_all, locale),
                    })}
                  />
                  <InfoRow
                    label={t('agency.suggestions.storiesAll')}
                    value={numberLabel(row.stories_all, locale)}
                  />
                  <InfoRow
                    label={t('agency.suggestions.liveMinutesAll')}
                    value={t('agency.suggestions.minutesValue', {
                      minutes: numberLabel(row.live_minutes_all, locale),
                    })}
                  />
                  {row.live_peak_viewers > 0 ? (
                    <InfoRow
                      label={t('agency.suggestions.livePeak')}
                      value={numberLabel(row.live_peak_viewers, locale)}
                    />
                  ) : null}
                  {row.last_seen_at ? (
                    <InfoRow
                      label={t('agency.suggestions.lastSeen')}
                      value={dateTimeLabel(row.last_seen_at, locale)}
                    />
                  ) : null}
                  <InfoRow
                    label={t('agency.suggestions.joined')}
                    value={dateLabel(row.created_at, locale)}
                  />
                </View>
              ) : null}

              {inviteOpen ? (
                <View
                  style={{
                    gap: spacing.sm,
                    paddingTop: spacing.sm,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <AppText variant="caption" style={{ fontWeight: '700' }}>
                    {t('agency.suggestions.inviteTitle')}
                    {row.username ? ` · @${row.username}` : ''}
                  </AppText>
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
                            label={creatorPlanLabel(plan, t)}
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
                  {inviteError ? <Notice tone="error" message={inviteError} /> : null}
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button
                      label={t('agency.suggestions.inviteSend')}
                      onPress={() => void sendInvite(row)}
                      loading={inviteBusy}
                      disabled={!row.username}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label={t('agency.suggestions.inviteClose')}
                      variant="secondary"
                      onPress={() => {
                        setInviteTarget(null);
                        setInviteError(null);
                      }}
                      disabled={inviteBusy}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : null}
            </Card>
          );
        })}

        {data && data.rows.length < data.total ? (
          <Button
            label={t('agency.suggestions.loadMore')}
            variant="secondary"
            loading={loadingMore}
            onPress={() => void loadMore()}
          />
        ) : null}
      </View>
    </Screen>
  );
}
