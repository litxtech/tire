import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyMemberLiveDetail,
  type AgencyMemberInsights,
  type AgencyMemberLiveDetail,
  type AgencyTaskMetric,
  type AgencyTaskState,
} from './command';
import { fetchAgencyMemberInsights } from './api';
import { GradeBadge, LiveDot, personName, StatTile } from './commandBits';
import { dateLabel, dateTimeLabel, money, numberLabel, percentFromBps } from './format';
import { AGENCY, colors, radius, spacing } from './palette';
import { AppText, Avatar, Badge, Button } from './shell';
import { AGENCY_ROLE_KEYS, CREATOR_STATUS_KEYS, MEMBER_STATUS_KEYS } from './labels';
import type { AgencyRole } from './types';
import { startDirectConversation } from '@/features/messages/api';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { DataError } from '@/services/dataErrors';

export interface MemberSheetTarget {
  userId: string;
  name?: string | null;
  avatarUrl?: string | null;
  username?: string | null;
  isOnline?: boolean;
}

type InsightPeriod = 'today' | 'yesterday' | 'last_7' | 'last_30';

const PERIOD_TABS: { key: InsightPeriod; label: TranslationKey }[] = [
  { key: 'today', label: 'agency.command.period.today' },
  { key: 'yesterday', label: 'agency.command.period.yesterday' },
  { key: 'last_7', label: 'agency.command.period.last7' },
  { key: 'last_30', label: 'agency.command.period.last30' },
];

const METRIC_LABEL: Record<AgencyTaskMetric, TranslationKey> = {
  minutes: 'agency.command.metric.minutes',
  messages: 'agency.command.metric.messages',
  coins_spent: 'agency.command.metric.coins_spent',
  earnings: 'agency.command.metric.earnings',
  active_days: 'agency.command.metric.active_days',
  live_minutes: 'agency.command.metric.live_minutes',
  calls: 'agency.command.metric.calls',
  package_sales: 'agency.command.metric.package_sales',
};

const METRIC_ICON: Record<AgencyTaskMetric, keyof typeof Ionicons.glyphMap> = {
  minutes: 'call-outline',
  messages: 'chatbubble-ellipses-outline',
  coins_spent: 'wallet-outline',
  earnings: 'gift-outline',
  active_days: 'calendar-number-outline',
  live_minutes: 'videocam-outline',
  calls: 'phone-portrait-outline',
  package_sales: 'pricetag-outline',
};

function stateKey(state: AgencyTaskState): TranslationKey {
  switch (state) {
    case 'done':
      return 'agency.command.taskStateDone';
    case 'on_track':
      return 'agency.command.taskStateOnTrack';
    case 'failed':
      return 'agency.command.taskStateFailed';
    default:
      return 'agency.command.taskStateAtRisk';
  }
}

function stateTone(state: AgencyTaskState): 'success' | 'accent' | 'warning' | 'danger' {
  switch (state) {
    case 'done':
      return 'success';
    case 'on_track':
      return 'accent';
    case 'failed':
      return 'danger';
    default:
      return 'warning';
  }
}

function stateColor(state: AgencyTaskState): string {
  switch (state) {
    case 'done':
      return colors.success;
    case 'on_track':
      return colors.accent;
    case 'failed':
      return colors.danger;
    default:
      return colors.warning;
  }
}

/** Günlük ilerleme çubuğu: yüzde sunucudan gelir, 0-100 aralığına kıstırılır. */
function ProgressBar({ percent, tone }: { percent: number; tone: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      style={{
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.08)',
        overflow: 'hidden',
      }}
    >
      <View style={{ width: `${clamped}%`, height: 6, borderRadius: 3, backgroundColor: tone }} />
    </View>
  );
}

/** 'YYYY-MM-DD' gün metnini yerel saat kayması olmadan kısa tarihe çevirir. */
function dayLabel(day: string, locale: string): string {
  const parts = day.split('-').map((part) => Number(part));
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return day;
  const [year, month, date] = parts;
  return dateLabel(new Date(year, month - 1, date).toISOString(), locale);
}

/**
 * Ajans üyesinin canlı bilgi sayfası. Ekip şeridinde/üye listesinde bir karta
 * dokunulunca açılır ve `agency_member_live_detail` RPC'sinden tüm istatistikleri
 * (mobil veriden çevrimiçi duruma, 30 günlük üretimden tahmini ajans katkısına)
 * tek seferde taze çeker; "Yenile" ile ekrandan çıkmadan güncellenebilir.
 */
export function MemberLiveSheet({
  agencyId,
  target,
  onClose,
}: {
  agencyId: string | null;
  target: MemberSheetTarget | null;
  onClose: () => void;
}) {
  const { t, locale, language } = useI18n();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [detail, setDetail] = useState<AgencyMemberLiveDetail | null>(null);
  const [insights, setInsights] = useState<AgencyMemberInsights | null>(null);
  const [period, setPeriod] = useState<InsightPeriod>('today');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

  const userId = target?.userId ?? null;

  const load = useCallback(
    async (silent = false) => {
      if (!agencyId || !userId) return;
      if (!silent) {
        setLoading(true);
        setDetail(null);
        setInsights(null);
      }
      setError(null);
      try {
        const [next, nextInsights] = await Promise.all([
          fetchAgencyMemberLiveDetail(agencyId, userId),
          // Kazanç dağılımı/görev analizi ek katman: RPC henüz canlı değilse
          // canlı detay yine de gösterilir, sheet bozulmaz.
          fetchAgencyMemberInsights(agencyId, userId, 14).catch(() => null),
        ]);
        setDetail(next);
        if (nextInsights) setInsights(nextInsights);
        setRefreshedAt(new Date().toISOString());
      } catch (caught) {
        setError(
          t(
            caught instanceof DataError
              ? (caught.messageKey as TranslationKey)
              : 'agency.command.errors.generic'
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [agencyId, userId, t]
  );

  // Sheet her açıldığında (veya hedef değiştiğinde) canlı veri yeniden çekilir.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- hedef değişince önceki hata/tazeleme damgası ve dönem seçimi sıfırlanır, canlı veri sunucudan yeniden çekilir */
    setMessageError(null);
    setRefreshedAt(null);
    setPeriod('today');
    if (target && agencyId) void load();
    else {
      setDetail(null);
      setInsights(null);
      setError(null);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [target, agencyId, load]);

  const openMessage = async () => {
    if (!userId || messageBusy) return;
    setMessageBusy(true);
    setMessageError(null);
    try {
      const conversationId = await startDirectConversation(userId);
      onClose();
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (caught) {
      setMessageError(
        t(
          caught instanceof DataError
            ? (caught.messageKey as TranslationKey)
            : 'agency.command.errors.generic'
        )
      );
    } finally {
      setMessageBusy(false);
    }
  };

  const openProfile = () => {
    const username = detail?.profile.username ?? target?.username ?? null;
    if (!username) return;
    onClose();
    router.push({ pathname: '/u/[username]', params: { username } });
  };

  const insightCurrency = insights?.currency || 'USD';
  const profile = detail?.profile;
  const membership = detail?.membership;
  const stats = detail?.stats;
  const displayName = profile
    ? personName(profile.first_name, profile.last_name, profile.username)
    : (target?.name ?? '—');
  const online = stats?.is_online ?? target?.isOnline ?? false;
  const country = profile?.country_code ? getCountry(profile.country_code) : null;
  const roleKey =
    membership?.kind === 'creator'
      ? null
      : membership?.role && membership.role in AGENCY_ROLE_KEYS
        ? AGENCY_ROLE_KEYS[membership.role as AgencyRole]
        : null;
  const statusKey = !membership
    ? null
    : membership.kind === 'creator'
      ? CREATOR_STATUS_KEYS[membership.status]
      : MEMBER_STATUS_KEYS[membership.status];

  return (
    <Modal visible={Boolean(target)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('agency.command.close')}
          onPress={onClose}
          style={{ flex: 1, backgroundColor: 'rgba(4,2,10,0.66)' }}
        />
        <View
          style={{
            maxHeight: height * 0.88,
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderWidth: 1,
            borderColor: AGENCY.hairline,
            paddingTop: spacing.sm,
          }}
        >
          <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
            <View
              style={{
                width: 42,
                height: 4,
                borderRadius: 2,
                backgroundColor: AGENCY.hairlineStrong,
              }}
            />
          </View>

          <ScrollView
            contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Kimlik başlığı: hedef bilgisi anında görünür, detay gelince canlı değerlerle zenginleşir. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View>
                <Avatar
                  uri={profile?.avatar_url ?? target?.avatarUrl ?? null}
                  name={displayName}
                  userId={userId}
                  size={62}
                />
                <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                  <LiveDot online={online} size={14} />
                </View>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <AppText variant="title" numberOfLines={2}>
                  {displayName}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  {profile?.username ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      @{profile.username}
                    </AppText>
                  ) : target?.username ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      @{target.username}
                    </AppText>
                  ) : null}
                  {profile?.identity_verified ? (
                    <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                  ) : null}
                  {country ? (
                    <AppText variant="caption" color={colors.muted}>
                      {flagEmoji(country.code)} {countryName(country, language)}
                    </AppText>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <LiveDot online={online} size={8} />
                  <AppText variant="small" color={online ? colors.success : colors.muted}>
                    {t(online ? 'agency.command.online' : 'agency.command.offline')}
                  </AppText>
                  {!online && stats?.last_seen_at ? (
                    <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                      · {t('agency.command.lastSeen', { at: dateTimeLabel(stats.last_seen_at, locale) })}
                    </AppText>
                  ) : null}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('agency.command.close')}
                hitSlop={10}
                onPress={onClose}
                style={({ pressed }) => ({
                  width: 36,
                  height: 36,
                  borderRadius: radius.sm,
                  backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
                  borderWidth: 1,
                  borderColor: AGENCY.hairline,
                  alignItems: 'center',
                  justifyContent: 'center',
                })}
              >
                <Ionicons name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            {loading ? (
              <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
                <ActivityIndicator color={colors.accent} />
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.command.loadingDetail')}
                </AppText>
              </View>
            ) : null}

            {error ? (
              <View
                style={{
                  gap: spacing.sm,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: colors.dangerSoft,
                  borderWidth: 1,
                  borderColor: AGENCY.hairline,
                }}
              >
                <AppText variant="caption" color={colors.danger}>
                  {error}
                </AppText>
                <Button label={t('agency.command.refresh')} variant="secondary" onPress={() => void load()} />
              </View>
            ) : null}

            {detail && stats && profile && membership ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <Badge
                    tone={membership.kind === 'staff' ? 'accent' : 'neutral'}
                    label={t(
                      membership.kind === 'staff'
                        ? 'agency.command.memberKindStaff'
                        : 'agency.command.memberKindCreator'
                    )}
                  />
                  {roleKey ? <Badge tone="neutral" label={t(roleKey)} /> : null}
                  {statusKey ? <Badge tone="neutral" label={t(statusKey)} /> : null}
                  <GradeBadge grade={stats.potential_grade} score={stats.potential_score} />
                </View>

                <View
                  style={{
                    gap: spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: AGENCY.hairline,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
                    <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                      {t('agency.command.inAppSince', { days: numberLabel(stats.tenure_days, locale) })}
                    </AppText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Ionicons name="calendar-outline" size={15} color={colors.textSecondary} />
                    <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                      {t('agency.command.joinedAt')}: {dateLabel(membership.joined_at, locale)}
                    </AppText>
                  </View>
                  {profile.price_per_minute !== null ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Ionicons name="pricetag-outline" size={15} color={colors.coin} />
                      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                        {t('agency.command.pricePerMinute', {
                          count: numberLabel(profile.price_per_minute, locale),
                        })}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                <View style={{ gap: spacing.sm }}>
                  <AppText variant="heading">{t('agency.command.stats30d')}</AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    <StatTile
                      icon="call-outline"
                      label={t('agency.command.minutesTalked')}
                      value={numberLabel(stats.minutes_30d, locale)}
                      hint={t('agency.command.calls') + ': ' + numberLabel(stats.calls_30d, locale)}
                      tone="accent"
                    />
                    <StatTile
                      icon="gift-outline"
                      label={t('agency.command.earningsCoins')}
                      value={numberLabel(stats.earnings_coins_30d, locale)}
                      tone="success"
                    />
                    <StatTile
                      icon="wallet-outline"
                      label={t('agency.command.coinsSpent')}
                      value={numberLabel(stats.coins_spent_30d, locale)}
                      tone="coin"
                    />
                    <StatTile
                      icon="chatbubble-ellipses-outline"
                      label={t('agency.command.messages')}
                      value={numberLabel(stats.messages_30d, locale)}
                    />
                    <StatTile
                      icon="calendar-number-outline"
                      label={t('agency.command.activeDays')}
                      value={numberLabel(stats.active_days_30d, locale)}
                    />
                    <StatTile
                      icon="videocam-outline"
                      label={t('agency.command.liveMinutes')}
                      value={numberLabel(stats.live_minutes_30d, locale)}
                    />
                  </View>
                </View>

                <View
                  style={{
                    gap: 6,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: colors.coinSoft,
                    borderWidth: 1,
                    borderColor: 'rgba(245,196,81,0.32)',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Ionicons name="trending-up-outline" size={16} color={colors.coin} />
                    <AppText variant="caption" color={AGENCY.ink.coin} style={{ flex: 1 }}>
                      {t('agency.command.contribution')}
                    </AppText>
                    <AppText variant="heading" color={colors.coin} style={{ fontVariant: ['tabular-nums'] }}>
                      {numberLabel(stats.contribution_coins_30d, locale)}
                    </AppText>
                  </View>
                  <AppText variant="small" color={colors.textSecondary} style={{ lineHeight: 16 }}>
                    {t('agency.command.contributionNote')}
                  </AppText>
                </View>

                {insights ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="heading">{t('agency.command.earningsTitle')}</AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                      {PERIOD_TABS.map((tab) => {
                        const active = period === tab.key;
                        return (
                          <Pressable
                            key={tab.key}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setPeriod(tab.key)}
                            style={{
                              paddingHorizontal: spacing.md,
                              paddingVertical: 6,
                              borderRadius: radius.sm,
                              backgroundColor: active ? colors.accentSoft : AGENCY.glass,
                              borderWidth: 1,
                              borderColor: active ? colors.accent : AGENCY.hairline,
                            }}
                          >
                            <AppText variant="caption" color={active ? colors.accent : colors.textSecondary}>
                              {t(tab.label)}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    {(() => {
                      const bucket = insights.buckets[period];
                      const currency = insightCurrency;
                      return (
                        <>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                            <StatTile
                              icon="trending-up-outline"
                              label={t('agency.command.gross')}
                              value={money(bucket.gross_minor, currency, locale)}
                              hint={t('agency.command.dayEntries', {
                                count: numberLabel(bucket.entries, locale),
                              })}
                              tone="accent"
                            />
                            <StatTile
                              icon="person-outline"
                              label={t('agency.command.memberShare')}
                              value={money(bucket.member_net_minor, currency, locale)}
                              tone="success"
                            />
                            <StatTile
                              icon="briefcase-outline"
                              label={t('agency.command.agencyShare')}
                              value={money(bucket.agency_share_minor, currency, locale)}
                              tone="coin"
                            />
                            <StatTile
                              icon="business-outline"
                              label={t('agency.command.platformShare')}
                              value={money(bucket.platform_net_minor, currency, locale)}
                              hint={
                                t('agency.command.platformCommission') +
                                ': ' +
                                money(bucket.platform_commission_minor, currency, locale)
                              }
                            />
                          </View>
                          <AppText variant="small" color={colors.muted} style={{ lineHeight: 16 }}>
                            {t('agency.command.ratesNote', {
                              plan: insights.rates.plan_name ?? t('agency.command.ratesNoPlan'),
                              platform: percentFromBps(insights.rates.platform_commission_bps, locale),
                              agency: percentFromBps(insights.rates.agency_commission_bps, locale),
                            })}
                          </AppText>
                        </>
                      );
                    })()}
                    {insights.days.some((d) => d.entries > 0) ? (
                      <View style={{ gap: 6 }}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          {t('agency.command.dailyTitle')}
                        </AppText>
                        {insights.days
                          .filter((d) => d.entries > 0)
                          .map((d) => (
                            <View
                              key={d.day}
                              style={{
                                gap: 4,
                                padding: spacing.sm,
                                borderRadius: radius.sm,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: AGENCY.hairline,
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                                <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
                                  {dayLabel(d.day, locale)}
                                </AppText>
                                <AppText variant="small" color={colors.muted}>
                                  {t('agency.command.dayEntries', { count: numberLabel(d.entries, locale) })}
                                </AppText>
                              </View>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 2 }}>
                                <AppText variant="small" color={colors.textSecondary}>
                                  {t('agency.command.memberShare')}: {money(d.member_net_minor, insightCurrency, locale)}
                                </AppText>
                                <AppText variant="small" color={colors.textSecondary}>
                                  {t('agency.command.agencyShare')}: {money(d.agency_share_minor, insightCurrency, locale)}
                                </AppText>
                                <AppText variant="small" color={colors.textSecondary}>
                                  {t('agency.command.platformShare')}: {money(d.platform_net_minor, insightCurrency, locale)}
                                </AppText>
                              </View>
                            </View>
                          ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {insights ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="heading">{t('agency.command.memberTasksTitle')}</AppText>
                    {insights.tasks.active.length === 0 ? (
                      <AppText variant="caption" color={colors.muted}>
                        {t('agency.command.memberTasksNone')}
                      </AppText>
                    ) : (
                      insights.tasks.active.map((task) => (
                        <View
                          key={task.task_id}
                          style={{
                            gap: 6,
                            padding: spacing.md,
                            borderRadius: radius.md,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: AGENCY.hairline,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                            <Ionicons
                              name={METRIC_ICON[task.metric] ?? 'flag-outline'}
                              size={15}
                              color={colors.textSecondary}
                            />
                            <AppText variant="caption" color={colors.text} style={{ flex: 1 }} numberOfLines={2}>
                              {task.title}
                            </AppText>
                            <Badge tone={stateTone(task.state)} label={t(stateKey(task.state))} />
                          </View>
                          <ProgressBar percent={task.percent} tone={stateColor(task.state)} />
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                              {t(METRIC_LABEL[task.metric] ?? 'agency.command.taskMetric')} ·{' '}
                              {numberLabel(task.value, locale)} / {numberLabel(task.target_value, locale)}
                            </AppText>
                            <AppText variant="small" color={colors.textSecondary}>
                              {numberLabel(task.percent, locale)}%
                            </AppText>
                          </View>
                        </View>
                      ))
                    )}
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.command.taskHistoryTitle')}
                    </AppText>
                    {insights.tasks.daily_history.length === 0 ? (
                      <AppText variant="caption" color={colors.muted}>
                        {t('agency.command.taskHistoryEmpty')}
                      </AppText>
                    ) : (
                      insights.tasks.daily_history.map((row) => (
                        <View
                          key={`${row.day}-${row.task_id}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingVertical: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: AGENCY.hairline,
                          }}
                        >
                          <AppText variant="small" color={colors.textSecondary} style={{ width: 82 }}>
                            {dayLabel(row.day, locale)}
                          </AppText>
                          <AppText variant="small" color={colors.text} style={{ flex: 1 }} numberOfLines={1}>
                            {row.title}
                          </AppText>
                          <AppText variant="small" color={colors.textSecondary}>
                            {numberLabel(row.value, locale)}/{numberLabel(row.target_value, locale)}
                          </AppText>
                          <Badge
                            tone={row.met ? 'success' : 'danger'}
                            label={t(row.met ? 'agency.command.taskMet' : 'agency.command.taskMissed')}
                          />
                        </View>
                      ))
                    )}
                  </View>
                ) : null}

                <View style={{ gap: spacing.sm }}>
                  <AppText variant="heading">{t('agency.command.statsAll')}</AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    <StatTile
                      icon="call-outline"
                      label={t('agency.command.minutesTalked')}
                      value={numberLabel(stats.minutes_all, locale)}
                      hint={t('agency.command.calls') + ': ' + numberLabel(stats.calls_all, locale)}
                    />
                    <StatTile
                      icon="gift-outline"
                      label={t('agency.command.earningsCoins')}
                      value={numberLabel(stats.earnings_coins_all, locale)}
                      tone="success"
                    />
                    <StatTile
                      icon="wallet-outline"
                      label={t('agency.command.coinsSpent')}
                      value={numberLabel(stats.coins_spent_all, locale)}
                      tone="coin"
                    />
                    <StatTile
                      icon="calendar-number-outline"
                      label={t('agency.command.activeDays')}
                      value={numberLabel(stats.active_days_all, locale)}
                    />
                    <StatTile
                      icon="videocam-outline"
                      label={t('agency.command.liveMinutes')}
                      value={numberLabel(stats.live_minutes_all, locale)}
                    />
                  </View>
                </View>

                {stats.profile_created_at ? (
                  <AppText variant="small" color={colors.muted}>
                    {t('agency.command.inAppSince', { days: numberLabel(stats.tenure_days, locale) })} ·{' '}
                    {dateLabel(stats.profile_created_at, locale)}
                  </AppText>
                ) : null}

                {profile.bio ? (
                  <View
                    style={{
                      padding: spacing.md,
                      borderRadius: radius.md,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: AGENCY.hairline,
                    }}
                  >
                    <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
                      {profile.bio}
                    </AppText>
                  </View>
                ) : null}

                {refreshedAt ? (
                  <AppText variant="small" color={colors.muted}>
                    {t('agency.command.updatedNow')} · {dateTimeLabel(refreshedAt, locale)}
                  </AppText>
                ) : null}

                {messageError ? (
                  <AppText variant="caption" color={colors.danger}>
                    {messageError}
                  </AppText>
                ) : null}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button
                    label={t('agency.command.messageMember')}
                    pill
                    loading={messageBusy}
                    onPress={() => void openMessage()}
                    style={{ flexGrow: 1 }}
                  />
                  {profile.username ? (
                    <Button
                      label={t('agency.command.openProfile')}
                      variant="secondary"
                      pill
                      onPress={openProfile}
                      style={{ flexGrow: 1 }}
                    />
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button
                    label={t('agency.command.refresh')}
                    variant="secondary"
                    onPress={() => void load(true)}
                    style={{ flexGrow: 1 }}
                  />
                  <Button
                    label={t('agency.command.close')}
                    variant="ghost"
                    onPress={onClose}
                    style={{ flexGrow: 1 }}
                  />
                </View>

                {/* Canlı durumun saat göstergesi: ekran açıkken dakika başı tazelenir. */}
                <LiveRefresher onTick={() => void load(true)} />
              </>
            ) : null}

            {!detail && !loading && !error ? (
              <AppText variant="caption" color={colors.muted}>
                {t('agency.command.membersLiveEmpty')}
              </AppText>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Sheet açıkken 45 saniyede bir sessiz tazeleme yapar; unmount'ta zamanlayıcıyı kapatır. */
function LiveRefresher({ onTick }: { onTick: () => void }) {
  useEffect(() => {
    const timer = setInterval(onTick, 45_000);
    return () => clearInterval(timer);
  }, [onTick]);
  return null;
}
