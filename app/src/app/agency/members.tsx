import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useI18n } from '@/i18n';
import { AppText, Avatar, BackHeader, Badge, Card, Screen } from '@/features/agency/shell';
import {
  ChoiceChip,
  ChipRail,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
} from '@/features/agency/ui';
import { AGENCY, colors, radius, spacing } from '@/features/agency/palette';
import { dateTimeLabel, numberLabel } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_ROLE_KEYS, CREATOR_STATUS_KEYS, MEMBER_STATUS_KEYS } from '@/features/agency/labels';
import { GradeBadge, LiveDot, personName } from '@/features/agency/commandBits';
import {
  fetchAgencyMembersLive,
  fetchAgencySuccessionCandidates,
  type AgencyLiveMemberRow,
} from '@/features/agency/command';
import { MemberLiveSheet, type MemberSheetTarget } from '@/features/agency/MemberLiveSheet';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { AgencyRole } from '@/features/agency/types';

type Filter = 'all' | 'online' | 'offline';

function targetOf(row: AgencyLiveMemberRow): MemberSheetTarget {
  return {
    userId: row.user_id,
    name: personName(row.first_name, row.last_name, row.username),
    avatarUrl: row.avatar_url,
    username: row.username,
    isOnline: row.is_online,
  };
}

/**
 * Ajans ekibinin modern canlı dizilimi: her üye avatarlı kartta, isim-soyadı,
 * rolü, son 30 günün görüşme dakikası ve "şu an aktif mi" göstergesiyle
 * listelenir. Çevrimiçi durum sunucudan (`user_presence`, son 2 dakika)
 * gelir; karta dokunmak tüm canlı istatistikleri açar.
 *
 * Yönetici için altta açık bir devralma vakası varsa lider adayları da burada
 * listelenir (`agency_succession_candidates`), böylece ajans sahibi kendi
 * ekranından adayların dakika/coin katkısını görür.
 */
export default function AgencyMembersScreen() {
  return (
    <FeatureGuard feature="agency.members" fallback="/agency">
      <AgencyMembersScreenInner />
    </FeatureGuard>
  );
}

function AgencyMembersScreenInner() {
  const { t, locale, language } = useI18n();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, capabilities } = useAgencyContext(params.agencyId ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<MemberSheetTarget | null>(null);

  const loader = useCallback(
    () => (agencyId ? fetchAgencyMembersLive(agencyId) : Promise.resolve<AgencyLiveMemberRow[]>([])),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const candidateLoader = useCallback(async () => {
    if (!agencyId || !capabilities.manageCreators) return null;
    try {
      return await fetchAgencySuccessionCandidates(agencyId);
    } catch {
      return null;
    }
  }, [agencyId, capabilities.manageCreators]);
  const candidates = useAgencyResource(candidateLoader);

  const rows = useMemo(() => data ?? [], [data]);
  const onlineCount = rows.filter((row) => row.is_online).length;
  const visible = useMemo(() => {
    if (filter === 'online') return rows.filter((row) => row.is_online);
    if (filter === 'offline') return rows.filter((row) => !row.is_online);
    return rows;
  }, [rows, filter]);

  const candidateOffers = candidates.data?.offers ?? [];

  return (
    <Screen scroll>
      <BackHeader title={t('agency.command.membersTitle')} subtitle={t('agency.command.membersSubtitle')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        {!agencyId ? <EmptyState icon="business-outline" title={t('agencyJoin.noAgency')} /> : null}

        {rows.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: spacing.md,
                paddingVertical: 6,
                borderRadius: radius.full,
                backgroundColor: colors.successSoft,
                borderWidth: 1,
                borderColor: 'rgba(43,224,138,0.3)',
              }}
            >
              <LiveDot online size={8} />
              <AppText variant="caption" color={colors.success} style={{ fontVariant: ['tabular-nums'] }}>
                {t('agency.command.online')} · {numberLabel(onlineCount, locale)}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('agency.command.offline')} · {numberLabel(rows.length - onlineCount, locale)}
            </AppText>
          </View>
        ) : null}

        {rows.length > 2 ? (
          <ChipRail>
            {(['all', 'online', 'offline'] as const).map((key) => (
              <ChoiceChip
                key={key}
                label={
                  key === 'all'
                    ? t('agency.command.allMembers')
                    : key === 'online'
                      ? t('agency.command.online')
                      : t('agency.command.offline')
                }
                active={filter === key}
                onPress={() => setFilter(key)}
              />
            ))}
          </ChipRail>
        ) : null}

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {data && !loading && rows.length === 0 ? (
          <EmptyState icon="people-outline" title={t('agency.command.membersLiveEmpty')} />
        ) : null}

        {visible.map((row) => {
          const name = personName(row.first_name, row.last_name, row.username);
          const roleKey =
            row.kind === 'staff' && row.role in AGENCY_ROLE_KEYS
              ? AGENCY_ROLE_KEYS[row.role as AgencyRole]
              : null;
          const statusKey =
            row.kind === 'creator' ? CREATOR_STATUS_KEYS[row.status] : MEMBER_STATUS_KEYS[row.status];
          return (
            <Pressable
              key={row.user_id}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => setSelected(targetOf(row))}
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              <Card
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderColor: row.is_online ? 'rgba(43,224,138,0.3)' : AGENCY.hairline,
                }}
              >
                <View>
                  <Avatar uri={row.avatar_url} name={name} userId={row.user_id} size={50} />
                  <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                    <LiveDot online={row.is_online} size={13} />
                  </View>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    {name}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                    {row.username ? (
                      <AppText variant="caption" color={colors.muted}>
                        @{row.username}
                      </AppText>
                    ) : null}
                    {row.country_code ? (
                      <AppText variant="caption" color={colors.muted}>
                        · {row.country_code}
                      </AppText>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                    <AppText
                      variant="small"
                      color={row.is_online ? colors.success : colors.muted}
                    >
                      {t(row.is_online ? 'agency.command.online' : 'agency.command.offline')}
                    </AppText>
                    {!row.is_online && row.last_seen_at ? (
                      <AppText variant="small" color={colors.muted} numberOfLines={1}>
                        · {dateTimeLabel(row.last_seen_at, locale)}
                      </AppText>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
                    <Badge
                      tone={row.kind === 'staff' ? 'accent' : 'neutral'}
                      label={t(
                        row.kind === 'staff'
                          ? 'agency.command.memberKindStaff'
                          : 'agency.command.memberKindCreator'
                      )}
                    />
                    {roleKey ? <Badge tone="neutral" label={t(roleKey)} /> : null}
                    {statusKey && row.status !== 'active' ? (
                      <Badge tone="warning" label={t(statusKey)} />
                    ) : null}
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <AppText variant="heading" color={colors.accent} style={{ fontVariant: ['tabular-nums'] }}>
                    {numberLabel(row.minutes_30d, locale)}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('agency.command.minutesTalked')}
                  </AppText>
                  <Ionicons name="chevron-forward" size={15} color={colors.muted} />
                </View>
              </Card>
            </Pressable>
          );
        })}

        {/* Lider adayları: yalnızca ajansı yönetebilenler görür ve açık vaka varsa çizilir. */}
        {capabilities.manageCreators && candidates.data && candidates.data.caseId ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader
              icon="ribbon-outline"
              title={t('agency.command.successionCandidatesTitle')}
              subtitle={t('agency.command.successionCandidatesSubtitle')}
            />
            {candidateOffers.length === 0 ? (
              <Card>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.command.successionNoCandidates')}
                </AppText>
              </Card>
            ) : null}
            {candidateOffers.map((offer) => {
              const name = personName(offer.first_name, offer.last_name, offer.username);
              const offerCountry = offer.country_code ? getCountry(offer.country_code) : null;
              const statusLabel =
                offer.status === 'candidate'
                  ? t('agency.command.successionCandidateBadge')
                  : offer.status === 'offered'
                    ? t('agency.command.successionOfferedBadge')
                    : offer.status === 'declined'
                      ? t('agency.command.successionDeclinedBadge')
                      : offer.status;
              const statusTone =
                offer.status === 'candidate'
                  ? 'success'
                  : offer.status === 'offered'
                    ? 'warning'
                    : 'neutral';
              return (
                <Card
                  key={offer.offer_id}
                  onPress={() =>
                    setSelected({
                      userId: offer.user_id,
                      name,
                      avatarUrl: offer.avatar_url,
                      username: offer.username,
                      isOnline: offer.is_online,
                    })
                  }
                  style={{ gap: spacing.sm }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <View>
                      <Avatar uri={offer.avatar_url} name={name} userId={offer.user_id} size={44} />
                      <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                        <LiveDot online={offer.is_online} size={12} />
                      </View>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                        {name}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {offer.username ? `@${offer.username} · ` : ''}
                        {t('agency.command.inAppSince', { days: numberLabel(offer.tenure_days, locale) })}
                      </AppText>
                    </View>
                    <Badge tone={statusTone} label={statusLabel} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
                    <GradeBadge grade={offer.potential_grade} score={offer.potential_score} />
                    <AppText variant="small" color={colors.textSecondary}>
                      {t('agency.command.minutesShort', { count: numberLabel(offer.minutes_30d, locale) })} ·{' '}
                      {t('agency.command.coinsSpent')}: {numberLabel(offer.coins_spent_30d, locale)} ·{' '}
                      {t('agency.command.contribution')}: {numberLabel(offer.contribution_coins_30d, locale)}
                    </AppText>
                  </View>
                  <AppText variant="small" color={colors.muted}>
                    {offer.responded_at
                      ? dateTimeLabel(offer.responded_at, locale)
                      : dateTimeLabel(candidates.data?.openedAt ?? null, locale)}
                    {offerCountry ? ` · ${flagEmoji(offerCountry.code)} ${countryName(offerCountry, language)}` : ''}
                  </AppText>
                </Card>
              );
            })}
          </View>
        ) : null}
      </View>

      <MemberLiveSheet agencyId={agencyId} target={selected} onClose={() => setSelected(null)} />
    </Screen>
  );
}
