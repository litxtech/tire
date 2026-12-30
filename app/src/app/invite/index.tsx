import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { formatUsd } from '@/features/earnings/format';
import { ModuleNotes } from '@/features/liveContent/ModuleNotes';
import {
  fetchReferralDashboard,
  fetchReferralLeaderboard,
  recordReferralShare,
} from '@/features/referrals/api';
import { ReferralConditionsSheet } from '@/features/referrals/components/ConditionsSheet';
import { FriendReferralCard } from '@/features/referrals/components/FriendReferralCard';
import { ReferralSteps } from '@/features/referrals/components/Steps';
import { REFERRAL_FILTERS, REFERRAL_STEP_KEYS } from '@/features/referrals/labels';
import type {
  ReferralCampaign,
  ReferralDashboard,
  ReferralFilter,
  ReferralLeaderboard,
  ReferralPeriod,
  ReferralRewardStatus,
} from '@/features/referrals/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const PAGE_SIZE = 20;

const PERIODS: readonly { key: ReferralPeriod; label: TranslationKey }[] = [
  { key: 'week', label: 'referral.leaderboard.week' },
  { key: 'month', label: 'referral.leaderboard.month' },
  { key: 'all', label: 'referral.leaderboard.all' },
];

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function StatTile({
  label,
  value,
  icon,
  tint,
}: {
  label: string;
  value: string;
  icon: IoniconName;
  tint: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: '45%',
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        gap: spacing.xs,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 9,
          backgroundColor: colors.surfaceStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={15} color={tint} />
      </View>
      <AppText style={{ fontSize: 19, fontWeight: '800' }} color={tint} numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: readonly { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surfaceStrong,
        borderRadius: radius.full,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="button"
            onPress={() => onChange(option.key)}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: radius.full,
              backgroundColor: active ? colors.surface : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText
              variant="caption"
              color={active ? colors.text : colors.textSecondary}
              style={{ fontWeight: active ? '800' : '600' }}
              numberOfLines={1}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function FactChip({ icon, label }: { icon: IoniconName; label: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: colors.surfaceStrong,
        borderRadius: radius.full,
        paddingVertical: 6,
        paddingHorizontal: spacing.md,
      }}
    >
      <Ionicons name={icon} size={13} color={colors.accent} />
      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

/** "Nasıl kazanırım?" kartı: görevler, tutarlar ve süre bilgisi tek bakışta. */
function StepsCard({ campaign }: { campaign: ReferralCampaign }) {
  const { t } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);
  const steps = [...campaign.steps]
    .sort((a, b) => a.position - b.position)
    .map((step) => ({ ...step, status: undefined }));
  const hours = campaign.reward_hold_hours || 72;
  return (
    <>
      <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" style={{ flex: 1 }}>
            {t('referral.stepsTitle')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('referral.conditions.open')}
            onPress={() => setSheetOpen(true)}
            hitSlop={8}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: colors.accentSoft,
              borderRadius: radius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: 7,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="information-circle-outline" size={15} color={colors.accent} />
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('referral.conditions.open')}
            </AppText>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <FactChip
            icon="time-outline"
            label={t('referral.conditions.chipWindow', { days: campaign.expiration_days })}
          />
          <FactChip icon="hourglass-outline" label={t('referral.conditions.chipHold', { hours })} />
        </View>

        <ReferralSteps steps={steps} />
      </Card>
      <ReferralConditionsSheet
        visible={sheetOpen}
        campaign={campaign}
        onClose={() => setSheetOpen(false)}
      />
    </>
  );
}

function LeaderboardCard({
  leaderboard,
  period,
  loading,
  onPeriod,
}: {
  leaderboard: ReferralLeaderboard | null;
  period: ReferralPeriod;
  loading: boolean;
  onPeriod: (period: ReferralPeriod) => void;
}) {
  const { t, formatNumber, locale } = useI18n();
  const { mode } = useTheme();
  if (!leaderboard) {
    return (
      <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
        <AppText variant="heading">{t('referral.leaderboard.title')}</AppText>
        {loading ? <ActivityIndicator color={colors.accent} /> : null}
      </Card>
    );
  }

  if (!leaderboard.enabled) return null;

  return (
    <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="trophy-outline" size={17} color={colors.coin} />
          <AppText variant="heading">{t('referral.leaderboard.title')}</AppText>
        </View>
        {(leaderboard.prize_coins ?? 0) > 0 ? (
          <AppText variant="small" color={colors.textSecondary}>
            {t('referral.leaderboard.subtitle', { count: leaderboard.prize_coins ?? 0 })}
          </AppText>
        ) : null}
      </View>
      <Segmented
        options={PERIODS.map((item) => ({ key: item.key, label: t(item.label) }))}
        value={period}
        onChange={(key) => onPeriod(key as ReferralPeriod)}
      />
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : leaderboard.rows.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {t('referral.leaderboard.empty')}
        </AppText>
      ) : (
        <View style={{ gap: 6 }}>
          {leaderboard.rows.map((row) => (
            <View
              key={`${row.rank}-${row.username ?? 'user'}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: 6,
                paddingHorizontal: 8,
                borderRadius: radius.md,
                backgroundColor: row.is_me
                  ? isDarkTheme(mode)
                    ? 'rgba(0,149,246,0.16)'
                    : colors.accentSoft
                  : colors.surfaceStrong,
              }}
            >
              <AppText
                variant="small"
                color={row.rank <= 3 ? colors.coin : colors.textSecondary}
                style={{ width: 22, fontWeight: '800' }}
              >
                {row.rank}
              </AppText>
              <Avatar uri={row.avatar_url} name={row.username} size={26} />
              <AppText variant="caption" style={{ flex: 1, fontWeight: row.is_me ? '700' : '500' }} numberOfLines={1}>
                @{row.username ?? 'sigo'}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('referral.leaderboard.completed', { count: row.completed })}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, width: 70, justifyContent: 'flex-end' }}>
                {(row.earned_minor ?? 0) > 0 ? (
                  <>
                    <Ionicons name="cash-outline" size={12} color={colors.success} />
                    <AppText variant="small" color={colors.success} style={{ fontWeight: '700' }}>
                      {formatUsd(row.earned_minor ?? 0, locale)}
                    </AppText>
                  </>
                ) : (
                  <>
                    <Ionicons name="star" size={11} color={colors.coin} />
                    <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
                      {formatNumber(row.coins)}
                    </AppText>
                  </>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
      {leaderboard.me ? (
        <AppText variant="small" color={colors.textSecondary}>
          {t('referral.leaderboard.me', {
            rank: leaderboard.me.rank,
            count: leaderboard.me.completed,
          })}
        </AppText>
      ) : null}
    </Card>
  );
}

function EarningsSummaryCard({ data }: { data: ReferralDashboard | null }) {
  const { t, locale } = useI18n();
  const stats = data?.stats;
  const pending = stats?.pending ?? 0;
  const remaining = stats?.remaining_minor ?? 0;
  const earned = stats?.earned_minor ?? 0;
  return (
    <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <AppText variant="heading">{t('referral.invitees.summaryTitle')}</AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {t('referral.friends.subtitle')}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.successSoft,
            borderRadius: radius.lg,
            padding: spacing.md,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="cash-outline" size={13} color={colors.success} />
            <AppText variant="small" color={colors.textSecondary}>
              {t('referral.invitees.earned')}
            </AppText>
          </View>
          <AppText style={{ fontSize: 22, fontWeight: '800' }} color={colors.success}>
            {formatUsd(earned, locale)}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {t('referral.invitees.earnedHint')}
          </AppText>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.accentSoft,
            borderRadius: radius.lg,
            padding: spacing.md,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="sparkles-outline" size={13} color={colors.accent} />
            <AppText variant="small" color={colors.textSecondary}>
              {t('referral.invitees.remaining')}
            </AppText>
          </View>
          <AppText style={{ fontSize: 22, fontWeight: '800' }} color={colors.accent}>
            {formatUsd(remaining, locale)}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {t('referral.invitees.remainingHint')}
          </AppText>
        </View>
      </View>
      <AppText variant="small" color={colors.textSecondary}>
        {pending > 0
          ? t('referral.invitees.pendingSummary', {
              count: pending,
              coins: formatUsd(remaining, locale),
            })
          : t('referral.invitees.pendingSummaryZero')}
      </AppText>
    </Card>
  );
}

const REWARD_STATUS_META: Record<
  ReferralRewardStatus,
  { label: TranslationKey; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  credited: { label: 'referral.reward.credited', tone: 'success' },
  held: { label: 'referral.stepStatus.held', tone: 'warning' },
  pending: { label: 'referral.reward.pending', tone: 'neutral' },
  rejected: { label: 'referral.reward.rejected', tone: 'danger' },
  reversed: { label: 'referral.reward.reversed', tone: 'danger' },
  failed: { label: 'referral.reward.failed', tone: 'danger' },
};

export default function InviteDashboardScreen() {
  return (
    <FeatureGuard feature="invite.screen">
      <InviteDashboardScreenInner />
    </FeatureGuard>
  );
}

function InviteDashboardScreenInner() {
  const { t, formatDate, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();

  const [data, setData] = useState<ReferralDashboard | null>(null);
  const [tab, setTab] = useState<'invite' | 'invitees'>('invite');
  const [filter, setFilter] = useState<ReferralFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [unlinkNotice, setUnlinkNotice] = useState<string | null>(null);

  const [period, setPeriod] = useState<ReferralPeriod>('week');
  const [leaderboard, setLeaderboard] = useState<ReferralLeaderboard | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const rowCountRef = useRef(0);

  const load = useCallback(
    async (nextFilter: ReferralFilter, append = false) => {
      if (!user) return;
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const page = await fetchReferralDashboard(
          nextFilter,
          PAGE_SIZE,
          append ? rowCountRef.current : 0
        );
        setData((prev) => {
          if (!append || !prev) return page;
          return {
            ...page,
            friends: {
              ...page.friends,
              rows: [...prev.friends.rows, ...page.friends.rows],
            },
          };
        });
        rowCountRef.current = append
          ? rowCountRef.current + page.friends.rows.length
          : page.friends.rows.length;
        setErrorKey(null);
      } catch (caught) {
        setErrorKey(caught instanceof DataError ? caught.messageKey : 'referral.error.load');
      } finally {
        if (append) setLoadingMore(false);
        else setLoading(false);
      }
    },
    [user]
  );

  const loadLeaderboard = useCallback(
    async (nextPeriod: ReferralPeriod) => {
      if (!user) return;
      setLeaderboardLoading(true);
      try {
        const board = await fetchReferralLeaderboard(nextPeriod);
        setLeaderboard(board);
      } catch {
        setLeaderboard((prev) => prev);
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [user]
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load(filter);
      void loadLeaderboard(period);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, filter, period])
  );

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!unlinkNotice) return;
    const timer = setTimeout(() => setUnlinkNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [unlinkNotice]);

  const handleUnlinked = useCallback(
    (inviteeId: string) => {
      const row = data?.friends.rows.find((item) => item.invitee_id === inviteeId);
      const name = row?.name || (row?.username ? `@${row.username}` : '');
      setUnlinkNotice(t('referral.unlink.success', { name }));
      void load(filter);
    },
    [data, filter, load, t]
  );

  async function copy(value: string | null | undefined, kind: 'code' | 'link') {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setCopied(kind);
    void recordReferralShare(data?.code, kind === 'code' ? 'copy_code' : 'copy_link', Platform.OS);
  }

  async function share() {
    if (!data?.code) return;
    const message = `${t('referral.shareMessage', { code: data.code })}\n${data.link ?? ''}`.trim();
    void recordReferralShare(data.code, 'share', Platform.OS);
    try {
      await Share.share({ message });
    } catch {
      // paylaşım iptal edildi
    }
  }

  const rows = data?.friends.rows ?? [];
  const canLoadMore = Boolean(data && data.friends.total > rows.length);
  const gradient: [string, string] = isDarkTheme(mode)
    ? ['#FF3D9A', '#7A0040']
    : ['#FF4FA0', '#FF1685'];

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('referral.title')} />

      <ModuleNotes module="invite" />

      {!user ? (
        <Card style={{ alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="gift-outline" size={30} color={colors.accent} />
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('wallet.signInTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('wallet.signInBody')}
          </AppText>
          <Button label={t('wallet.signIn')} onPress={() => router.push('/login')} />
        </Card>
      ) : (
        <>
          <View style={{ marginBottom: spacing.md }}>
            <Segmented
              options={[
                { key: 'invite', label: t('referral.tab.invite') },
                {
                  key: 'invitees',
                  label: `${t('referral.tab.invitees')}${data ? ` (${data.stats.total_invited})` : ''}`,
                },
              ]}
              value={tab}
              onChange={(key) => setTab(key as 'invite' | 'invitees')}
            />
          </View>

          {errorKey ? (
            <View style={{ marginBottom: spacing.md }}>
              <Notice tone="error" message={t(errorKey)} />
              <View style={{ marginTop: spacing.sm }}>
                <Button label={t('common.retry')} variant="secondary" onPress={() => void load(filter)} />
              </View>
            </View>
          ) : null}

          {data && !data.campaign ? (
            <View style={{ marginBottom: spacing.md }}>
              <Notice tone="info" message={t('referral.campaignInactive')} />
            </View>
          ) : null}

          {tab === 'invite' ? (
            <>
              <LinearGradient
                colors={gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' }}
              >
                <View
                  style={{
                    position: 'absolute',
                    width: 190,
                    height: 190,
                    borderRadius: 95,
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    top: -100,
                    right: -60,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    width: 120,
                    height: 120,
                    borderRadius: 60,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    bottom: -70,
                    left: -30,
                  }}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: 'rgba(255,255,255,0.2)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="gift" size={14} color="#FFFFFF" />
                  </View>
                  <AppText color="#FFFFFF" style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.4 }}>
                    SIGO INVITE
                  </AppText>
                </View>
                <AppText color="#FFFFFF" style={{ fontSize: 23, fontWeight: '800', lineHeight: 29 }}>
                  {t('referral.heroTitle')}
                </AppText>
                <AppText variant="caption" color="rgba(255,255,255,0.9)">
                  {data?.campaign
                    ? t('referral.heroSubtitle', { count: formatUsd(data.campaign.total_reward_minor ?? 0, locale) })
                    : t('referral.heroSubtitleFallback')}
                </AppText>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    backgroundColor: 'rgba(255,255,255,0.18)',
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 10,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText color="rgba(255,255,255,0.78)" style={{ fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>
                      {t('referral.card.codeLabel')}
                    </AppText>
                    <AppText color="#FFFFFF" style={{ fontSize: 20, fontWeight: '800', letterSpacing: 3 }}>
                      {data?.code ?? '…'}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void copy(data?.code, 'code')}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      backgroundColor: 'rgba(255,255,255,0.22)',
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 8,
                    }}
                  >
                    <Ionicons
                      name={copied === 'code' ? 'checkmark' : 'copy-outline'}
                      size={14}
                      color="#FFFFFF"
                    />
                    <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                      {copied === 'code' ? t('referral.copied') : t('referral.copyCode')}
                    </AppText>
                  </Pressable>
                </View>

                {data?.link ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void copy(data.link, 'link')}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      backgroundColor: 'rgba(0,0,0,0.14)',
                      borderRadius: radius.md,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 8,
                    }}
                  >
                    <Ionicons name="link-outline" size={14} color="rgba(255,255,255,0.9)" />
                    <AppText variant="small" color="rgba(255,255,255,0.92)" style={{ flex: 1 }} numberOfLines={1}>
                      {data.link}
                    </AppText>
                    <Ionicons
                      name={copied === 'link' ? 'checkmark' : 'copy-outline'}
                      size={15}
                      color="#FFFFFF"
                    />
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void share()}
                  disabled={!data?.code}
                  style={({ pressed }) => ({
                    height: 46,
                    borderRadius: radius.full,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Ionicons name="share-social" size={16} color="#E6076F" />
                  <AppText style={{ fontSize: 15, fontWeight: '800' }} color="#E6076F">
                    {t('referral.share')}
                  </AppText>
                </Pressable>
              </LinearGradient>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md }}>
                <StatTile
                  icon="people-outline"
                  label={t('referral.stats.total')}
                  value={String(data?.stats.total_invited ?? 0)}
                  tint={colors.text}
                />
                <StatTile
                  icon="checkmark-done-outline"
                  label={t('referral.stats.completed')}
                  value={String(data?.stats.completed ?? 0)}
                  tint={colors.success}
                />
                <StatTile
                  icon="cash-outline"
                  label={t('referral.stats.earned')}
                  value={formatUsd(data?.stats.earned_minor ?? 0, locale)}
                  tint={colors.success}
                />
                <StatTile
                  icon="sparkles-outline"
                  label={t('referral.stats.remaining')}
                  value={formatUsd(data?.stats.remaining_minor ?? 0, locale)}
                  tint={colors.accent}
                />
              </View>

              {data?.campaign ? <StepsCard campaign={data.campaign} /> : null}

              {data?.campaign?.leaderboard_enabled ? (
                <LeaderboardCard
                  leaderboard={leaderboard}
                  period={period}
                  loading={leaderboardLoading}
                  onPeriod={(next) => {
                    setPeriod(next);
                    void loadLeaderboard(next);
                  }}
                />
              ) : null}
            </>
          ) : null}

          {tab === 'invitees' ? (
            <>
              <EarningsSummaryCard data={data} />

              {unlinkNotice ? (
                <View style={{ marginTop: spacing.sm }}>
                  <Notice tone="success" message={unlinkNotice} />
                </View>
              ) : null}

              <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
                <View style={{ gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="heading" style={{ flex: 1 }}>
                      {t('referral.friends.listTitle')}
                    </AppText>
                    <View
                      style={{
                        backgroundColor: colors.surfaceStrong,
                        borderRadius: radius.full,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: 3,
                      }}
                    >
                      <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                        {rows.length}/{data?.friends.total ?? 0}
                      </AppText>
                    </View>
                  </View>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('referral.friends.subtitle')}
                  </AppText>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {REFERRAL_FILTERS.map((item) => {
                    const active = filter === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        onPress={() => {
                          if (item.key === filter) return;
                          setUnlinkNotice(null);
                          setFilter(item.key);
                        }}
                        style={{
                          paddingHorizontal: spacing.md,
                          paddingVertical: 7,
                          borderRadius: radius.full,
                          backgroundColor: active ? colors.text : colors.surfaceStrong,
                        }}
                      >
                        <AppText
                          variant="small"
                          color={active ? colors.background : colors.textSecondary}
                          style={{ fontWeight: active ? '700' : '500' }}
                        >
                          {t(item.label)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {loading && !data ? (
                  <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} />
                ) : rows.length === 0 ? (
                  <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
                    <View
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 26,
                        backgroundColor: colors.surfaceStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="people-outline" size={24} color={colors.muted} />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                      {t('referral.friends.empty')}
                    </AppText>
                  </View>
                ) : (
                  <View style={{ gap: spacing.sm }}>
                    {rows.map((friend) => (
                      <FriendReferralCard
                        key={friend.invitee_id}
                        friend={friend}
                        onUnlinked={handleUnlinked}
                      />
                    ))}
                  </View>
                )}

                {canLoadMore ? (
                  <Button
                    label={loadingMore ? t('common.loading') : t('referral.friends.loadMore')}
                    variant="secondary"
                    loading={loadingMore}
                    onPress={() => void load(filter, true)}
                  />
                ) : null}
              </Card>

              <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
                <AppText variant="heading">{t('referral.history.title')}</AppText>
                {(data?.reward_history.length ?? 0) === 0 ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('referral.history.empty')}
                  </AppText>
                ) : (
                  <View style={{ gap: spacing.sm }}>
                    {data?.reward_history.map((reward) => {
                      const meta = REWARD_STATUS_META[reward.status] ?? REWARD_STATUS_META.pending;
                      const hasCash = (reward.amount_minor ?? 0) > 0;
                      const positive = reward.status === 'credited' || reward.status === 'held' || reward.status === 'pending';
                      return (
                        <View
                          key={reward.id}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                        >
                          <View
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              backgroundColor: hasCash ? colors.successSoft : colors.coinSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons
                              name={hasCash ? 'cash-outline' : 'star'}
                              size={15}
                              color={hasCash ? colors.success : colors.coin}
                            />
                          </View>
                          <View style={{ flex: 1, gap: 1 }}>
                            <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                              {t(REFERRAL_STEP_KEYS[reward.kind] ?? 'referral.step.registration')}
                              {reward.username ? ` · @${reward.username}` : ''}
                            </AppText>
                            <AppText variant="small" color={colors.muted}>
                              {formatDate(reward.credited_at ?? reward.created_at)}
                            </AppText>
                          </View>
                          <Badge label={t(meta.label)} tone={meta.tone} />
                          <AppText
                            variant="caption"
                            color={
                              positive
                                ? hasCash
                                  ? colors.success
                                  : colors.coin
                                : colors.muted
                            }
                            style={{
                              fontWeight: '800',
                              textDecorationLine: positive ? 'none' : 'line-through',
                            }}
                          >
                            {hasCash
                              ? (positive ? '+' : '') + formatUsd(reward.amount_minor, locale)
                              : (positive ? '+' : '') + reward.coins}
                          </AppText>
                        </View>
                      );
                    })}
                  </View>
                )}
              </Card>
            </>
          ) : null}

          <View style={{ height: spacing.xl }} />
        </>
      )}
    </Screen>
  );
}
