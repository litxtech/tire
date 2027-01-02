import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, BackHeader, Card, Input, Notice, Screen } from '@/features/agency/shell';
import {
  ChipRail,
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  InlineActions,
  LoadingBlock,
  PillButton,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';
import { AGENCY, colors, spacing } from '@/features/agency/palette';
import { dateTimeLabel, numberLabel, numericIsolate } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_JOIN_STATUS_KEYS, AGENCY_JOIN_STATUS_TONES } from '@/features/agency/labels';
import { GradeBadge, LiveDot, StatTile } from '@/features/agency/commandBits';
import { decideAgencyJoinRequest, fetchAgencyJoinRequests } from '@/features/agencies/api';
import type { AgencyJoinRequestRow } from '@/features/agencies/types';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { DataError } from '@/services/dataErrors';
import { useI18n } from '@/i18n';

const TABS = ['pending', 'approved', 'rejected', 'cancelled'] as const;
type TabKey = (typeof TABS)[number];

/** Başvuru kartındaki tek satırlık üretim özeti (mesaj, aktif gün, yayın dakikası). */
function MicroStat({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={13} color={colors.textSecondary} />
      <AppText variant="caption" style={{ fontWeight: '700' }}>
        {numericIsolate(value)}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Ajans başvuruları ekranı (eski "katılma istekleri" ekranının yerini alır).
 *
 * Her adayda ajans sahibinin kararını kolaylaştıran tam tablo görünür:
 * uygulamayı kaç gündür kullandığı, görüştüğü dakika, kazandığı ödül, harcadığı
 * coin, ajansa sunabileceği tahmini katkı ve sunucunun hesapladığı iyi/normal/kötü
 * potansiyel göstergesi. Rakamların tamamı `agency_join_requests_v2` RPC'sinden
 * gelir; aday yeni başvurduğunda ajans sahibine zaten bildirim gider.
 */
export default function AgencyApplicationsScreen() {
  return (
    <FeatureGuard feature="agency.applications" fallback="/agency">
      <AgencyApplicationsScreenInner />
    </FeatureGuard>
  );
}

function AgencyApplicationsScreenInner() {
  const { t, locale, language } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{
    agencyId?: string;
    requestId?: string;
    userId?: string;
  }>();
  const { agencyId, capabilities } = useAgencyContext(params.agencyId ?? null);
  const [tab, setTab] = useState<TabKey>('pending');

  // Bildirimden açılış: tıklanan başvuru (requestId) veya aday (userId) hangi
  // sekmedeyse o sekme kendiliğinden seçilir, kart listenin başına alınır ve
  // çerçeveyle işaretlenir. Kullanıcı sekmeye kendisi dokununca arama durur.
  const focusRequestId =
    typeof params.requestId === 'string' && params.requestId.length > 0 ? params.requestId : null;
  const focusUserId =
    typeof params.userId === 'string' && params.userId.length > 0 ? params.userId : null;
  const hasFocus = Boolean(focusRequestId || focusUserId);
  // Bildirimden gelindiğinde tıklanan kayıt aranırken bayrak true kalır; ilk
  // yüklemede sekmeler sırayla taranır. Kullanıcı sekmeye kendisi dokununca
  // bayrak kapanır ve arama durur.
  const scanningRef = useRef(hasFocus);

  const findFocusRow = useCallback(
    (list: AgencyJoinRequestRow[]) =>
      (focusRequestId ? list.find((row) => row.requestId === focusRequestId) : undefined) ??
      (focusUserId ? list.find((row) => row.userId === focusUserId) : undefined) ??
      null,
    [focusRequestId, focusUserId]
  );

  const loader = useCallback(async () => {
    if (!agencyId) return null;
    if (!scanningRef.current) return fetchAgencyJoinRequests(agencyId, tab, 50, 0);
    scanningRef.current = false;
    const order: TabKey[] = [tab, ...TABS.filter((key) => key !== tab)];
    for (const key of order) {
      const page = await fetchAgencyJoinRequests(agencyId, key, 50, 0);
      if (findFocusRow(page.rows)) {
        if (key !== tab) setTab(key);
        return page;
      }
    }
    // Başvuru hiçbir sekmede bulunamadı (silinmiş olabilir): bekleyenlere dön.
    if (tab !== 'pending') setTab('pending');
    return fetchAgencyJoinRequests(agencyId, 'pending', 50, 0);
  }, [agencyId, tab, findFocusRow]);
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const decide = async (requestId: string, approve: boolean) => {
    setBusyId(requestId);
    setFailure(null);
    setNotice(null);
    try {
      await decideAgencyJoinRequest(requestId, approve, note.trim() || null);
      setNotice(t(approve ? 'agencyJoin.decidedApproved' : 'agencyJoin.decidedRejected'));
      setOpenId(null);
      setNote('');
      await reload();
    } catch (err) {
      setFailure(t(err instanceof DataError ? err.messageKey : 'agencyJoin.errors.generic'));
    } finally {
      setBusyId(null);
    }
  };

  const startDecision = (requestId: string) => {
    setOpenId(requestId);
    setNote('');
    setFailure(null);
    setNotice(null);
  };

  const rows = data?.rows ?? [];
  const canReview = data ? data.canReview : capabilities.manageCreators;
  const focusRow = hasFocus ? findFocusRow(rows) : null;
  const orderedRows = focusRow
    ? [focusRow, ...rows.filter((row) => row.requestId !== focusRow.requestId)]
    : rows;

  return (
    <Screen scroll>
      <BackHeader title={t('agency.command.applicationsTitle')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.command.applicationsSubtitle')}
        </AppText>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: 14,
            backgroundColor: colors.accentSoft,
            borderWidth: 1,
            borderColor: 'rgba(255,79,168,0.28)',
          }}
        >
          <Ionicons name="notifications-outline" size={16} color={colors.accent} style={{ marginTop: 1 }} />
          <AppText variant="caption" color={AGENCY.ink.accent} style={{ flex: 1 }}>
            {t('agency.command.applicationsNotified')}
          </AppText>
        </View>

        {!agencyId ? <EmptyState icon="business-outline" title={t('agencyJoin.noAgency')} /> : null}

        <ChipRail>
          {TABS.map((key) => (
            <ChoiceChip
              key={key}
              label={
                key === 'pending' && (data?.pendingCount ?? 0) > 0
                  ? `${t(AGENCY_JOIN_STATUS_KEYS[key])} · ${data?.pendingCount}`
                  : t(AGENCY_JOIN_STATUS_KEYS[key])
              }
              active={tab === key}
              onPress={() => {
                scanningRef.current = false;
                setTab(key);
              }}
            />
          ))}
        </ChipRail>

        {notice ? <Notice tone="success" message={notice} /> : null}
        {failure ? <Notice tone="error" message={failure} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {agencyId && data && !canReview ? (
          <AppText variant="caption" color={colors.muted}>
            {t('agencyJoin.cannotReview')}
          </AppText>
        ) : null}

        {agencyId && data && !loading && rows.length === 0 ? (
          <EmptyState
            icon={tab === 'pending' ? 'hourglass-outline' : 'albums-outline'}
            title={t(tab === 'pending' ? 'agencyJoin.emptyPending' : 'agencyJoin.emptyDecided')}
            body={tab === 'pending' ? t('agencyJoin.emptyPendingHint') : undefined}
          />
        ) : null}

        {rows.length > 0 ? (
          <SectionHeader
            title={t(AGENCY_JOIN_STATUS_KEYS[tab])}
            subtitle={t('agencyJoin.total', { count: data?.total ?? rows.length })}
          />
        ) : null}

        {orderedRows.map((row) => {
          const country = getCountry(row.countryCode);
          const deciding = openId === row.requestId;
          const focused = focusRow !== null && focusRow.requestId === row.requestId;
          return (
            <Card
              key={row.requestId}
              style={{
                gap: spacing.md,
                borderWidth: focused ? 2 : 1,
                borderColor: focused ? colors.accent : AGENCY.hairline,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View>
                  <Avatar
                    uri={row.avatarUrl}
                    name={row.displayName || row.username}
                    userId={row.userId}
                    size={48}
                    onPress={
                      row.username
                        ? () => router.push({ pathname: '/u/[username]', params: { username: row.username } })
                        : undefined
                    }
                  />
                  <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                    <LiveDot online={row.isOnline} size={12} />
                  </View>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    {row.displayName || `@${row.username}`}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                    <AppText variant="caption" color={colors.muted}>
                      @{row.username}
                    </AppText>
                    {country ? (
                      <AppText variant="caption" color={colors.muted}>
                        {flagEmoji(country.code)} {countryName(country, language)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
                <StatusBadge
                  status={row.status}
                  keys={AGENCY_JOIN_STATUS_KEYS}
                  tones={AGENCY_JOIN_STATUS_TONES}
                  fallback="agencyJoin.status.pending"
                />
              </View>

              {/* Potansiyel göstergesi ve uygulamadaki kıdem: kararın ilk bakışta okunan iki sinyali. */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: spacing.sm,
                  padding: spacing.sm,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceStrong,
                }}
              >
                <GradeBadge grade={row.potentialGrade} score={row.potentialScore} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.command.tenure', { days: numberLabel(row.tenureDays, locale) })}
                  </AppText>
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <StatTile
                  icon="call-outline"
                  label={t('agency.command.minutesTalked')}
                  value={numberLabel(row.minutes30d, locale)}
                  tone="accent"
                  hint={t('agency.command.stats30d')}
                />
                <StatTile
                  icon="gift-outline"
                  label={t('agency.command.earningsCoins')}
                  value={numberLabel(row.earningsCoins30d, locale)}
                  tone="success"
                  hint={`${t('agency.command.statsAll')}: ${numberLabel(row.earningsCoinsAll, locale)}`}
                />
                <StatTile
                  icon="wallet-outline"
                  label={t('agency.command.coinsSpent')}
                  value={numberLabel(row.coinsSpent30d, locale)}
                  tone="coin"
                  hint={`${t('agency.command.statsAll')}: ${numberLabel(row.coinsSpentAll, locale)}`}
                />
                <StatTile
                  icon="trending-up-outline"
                  label={t('agency.command.applicantContribution')}
                  value={numberLabel(row.contributionCoins30d, locale)}
                  tone="warning"
                  hint={t('agency.command.stats30d')}
                />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: spacing.md,
                  rowGap: 4,
                  paddingHorizontal: spacing.xs,
                }}
              >
                <MicroStat
                  icon="chatbubble-ellipses-outline"
                  value={numberLabel(row.messages30d, locale)}
                  label={t('agency.command.messages')}
                />
                <MicroStat
                  icon="calendar-number-outline"
                  value={numberLabel(row.activeDays30d, locale)}
                  label={t('agency.command.activeDays')}
                />
                <MicroStat
                  icon="videocam-outline"
                  value={numberLabel(row.liveMinutes30d, locale)}
                  label={t('agency.command.liveMinutes')}
                />
                {row.activity.available ? (
                  <MicroStat
                    icon="film-outline"
                    value={numberLabel(row.activity.stories30d, locale)}
                    label={t('agencyJoin.stories')}
                  />
                ) : null}
              </View>
              <AppText variant="small" color={colors.muted}>
                {t('agency.command.contributionNote')}
              </AppText>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, rowGap: 4 }}>
                {row.pricePerMinute !== null ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {row.pricePerMinute} {t('agencyJoin.coinsPerMinute')}
                  </AppText>
                ) : null}
                <AppText variant="caption" color={colors.muted}>
                  {dateTimeLabel(row.createdAt, locale)}
                </AppText>
              </View>

              {row.message ? (
                <View style={{ padding: spacing.md, borderRadius: 14, backgroundColor: colors.surfaceStrong }}>
                  <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
                    {row.message}
                  </AppText>
                </View>
              ) : (
                <AppText variant="caption" color={colors.muted}>
                  {t('agencyJoin.noMessage')}
                </AppText>
              )}

              {row.status !== 'pending' && row.decidedAt ? (
                <AppText variant="caption" color={colors.muted}>
                  {t('agencyJoin.decidedAt', { at: dateTimeLabel(row.decidedAt, locale) })}
                </AppText>
              ) : null}

              {canReview && row.status === 'pending' ? (
                deciding ? (
                  <View style={{ gap: spacing.sm }}>
                    <Input
                      label={t('agencyJoin.note')}
                      value={note}
                      onChangeText={setNote}
                      placeholder={t('agencyJoin.notePlaceholder')}
                      multiline
                      maxLength={300}
                      style={{ height: 84, paddingTop: spacing.md, textAlignVertical: 'top' }}
                    />
                    <InlineActions>
                      <PillButton
                        label={t('agencyJoin.approve')}
                        icon="checkmark"
                        tone="success"
                        filled
                        loading={busyId === row.requestId}
                        onPress={() => void decide(row.requestId, true)}
                      />
                      <PillButton
                        label={t('agencyJoin.reject')}
                        icon="close"
                        tone="danger"
                        loading={busyId === row.requestId}
                        onPress={() => void decide(row.requestId, false)}
                      />
                      <PillButton
                        label={t('common.cancel')}
                        icon="close-outline"
                        onPress={() => setOpenId(null)}
                      />
                    </InlineActions>
                  </View>
                ) : (
                  <InlineActions>
                    <PillButton
                      label={t('agencyJoin.approve')}
                      icon="checkmark"
                      tone="success"
                      onPress={() => startDecision(row.requestId)}
                    />
                    <PillButton
                      label={t('agencyJoin.reject')}
                      icon="close"
                      tone="danger"
                      onPress={() => startDecision(row.requestId)}
                    />
                  </InlineActions>
                )
              ) : null}

              {row.username ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/u/[username]', params: { username: row.username } })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Ionicons name="open-outline" size={13} color={colors.accent} />
                  <AppText variant="caption" color={colors.accent}>
                    {t('agencyJoin.openProfile')}
                  </AppText>
                </Pressable>
              ) : null}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
