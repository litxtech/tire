import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  TextInput,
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
import {
  applyReferralCode,
  fetchReferralDashboard,
  fetchReferralLeaderboard,
} from '@/features/referrals/api';
import { FriendReferralCard } from '@/features/referrals/components/FriendReferralCard';
import { ReferralSteps } from '@/features/referrals/components/Steps';
import { REFERRAL_FILTERS, REFERRAL_STEP_KEYS } from '@/features/referrals/labels';
import type {
  ReferralCampaign,
  ReferralDashboard,
  ReferralFilter,
  ReferralLeaderboard,
  ReferralPeriod,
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

function StatTile({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: '45%',
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        gap: 2,
      }}
    >
      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
        {label}
      </AppText>
      <AppText style={{ fontSize: 18, fontWeight: '800' }} color={accent}>
        {value}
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
        padding: 3,
        gap: 3,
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
              paddingVertical: 5,
              borderRadius: radius.full,
              backgroundColor: active ? colors.surface : 'transparent',
              alignItems: 'center',
            }}
          >
            <AppText
              variant="small"
              color={active ? colors.text : colors.textSecondary}
              style={{ fontWeight: active ? '700' : '500' }}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function CampaignStepsCard({ campaign }: { campaign: ReferralCampaign }) {
  const { t } = useI18n();
  const steps = campaign.steps.map((step) => ({ ...step, status: undefined }));
  return (
    <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="heading" style={{ flex: 1 }}>
          {t('referral.stepsTitle')}
        </AppText>
        <Badge label={t('referral.totalReward', { count: campaign.total_reward_coins })} tone="warning" />
      </View>
      <ReferralSteps steps={steps} />
      <AppText variant="small" color={colors.muted}>
        {t('referral.stepsNote', {
          days: campaign.expiration_days,
          seconds: campaign.min_call_seconds,
          coins: campaign.min_spend_coins,
        })}
      </AppText>
    </Card>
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
  const { t } = useI18n();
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
        <AppText variant="heading">{t('referral.leaderboard.title')}</AppText>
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
                paddingVertical: 4,
                paddingHorizontal: 6,
                borderRadius: radius.md,
                backgroundColor: row.is_me
                  ? isDarkTheme(mode)
                    ? 'rgba(0,149,246,0.16)'
                    : colors.accentSoft
                  : 'transparent',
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, width: 64, justifyContent: 'flex-end' }}>
                <Ionicons name="star" size={11} color={colors.coin} />
                <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
                  {row.coins.toLocaleString('tr-TR')}
                </AppText>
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

export default function InviteDashboardScreen() {
  return (
    <FeatureGuard feature="invite.screen">
      <InviteDashboardScreenInner />
    </FeatureGuard>
  );
}

function InviteDashboardScreenInner() {
  const { t, formatDate } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();

  const [data, setData] = useState<ReferralDashboard | null>(null);
  const [filter, setFilter] = useState<ReferralFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const [period, setPeriod] = useState<ReferralPeriod>('week');
  const [leaderboard, setLeaderboard] = useState<ReferralLeaderboard | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const [manualCode, setManualCode] = useState('');
  const [applying, setApplying] = useState(false);
  const [manualNotice, setManualNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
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

  async function copy(value: string | null | undefined, kind: 'code' | 'link') {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setCopied(kind);
  }

  async function share() {
    if (!data?.code) return;
    const message = `${t('referral.shareMessage', { code: data.code })}\n${data.link ?? ''}`.trim();
    try {
      await Share.share({ message });
    } catch {
      // paylaşım iptal edildi
    }
  }

  async function applyManual() {
    const code = manualCode.trim().toUpperCase();
    if (code.length < 6) return;
    setApplying(true);
    setManualNotice(null);
    try {
      const result = await applyReferralCode(code, null, 'manual');
      setManualCode('');
      if (result.flagged) {
        setManualNotice({ tone: 'error', text: t('referral.manual.flagged') });
      } else if (result.already_applied) {
        setManualNotice({
          tone: 'info',
          text: t('referral.manual.already', { username: result.inviter_username ?? '' }),
        });
      } else {
        setManualNotice({
          tone: 'success',
          text: t('referral.manual.applied', { username: result.inviter_username ?? '' }),
        });
      }
      void load(filter);
    } catch (caught) {
      setManualNotice({
        tone: 'error',
        text: t(caught instanceof DataError ? caught.messageKey : 'referral.error.applyFailed'),
      });
    } finally {
      setApplying(false);
    }
  }

  const rows = data?.friends.rows ?? [];
  const canLoadMore = Boolean(data && data.friends.total > rows.length);
  const gradient: [string, string] = isDarkTheme(mode)
    ? ['#FF3D9A', '#B0005C']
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
          <LinearGradient
            colors={gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' }}
          >
            <View
              style={{
                position: 'absolute',
                width: 170,
                height: 170,
                borderRadius: 85,
                backgroundColor: 'rgba(255,255,255,0.1)',
                top: -90,
                right: -50,
              }}
            />
            <AppText color="#FFFFFF" style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1.4 }}>
              SIGO INVITE
            </AppText>
            <AppText color="#FFFFFF" style={{ fontSize: 22, fontWeight: '800' }}>
              {t('referral.heroTitle')}
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.86)">
              {data?.campaign
                ? t('referral.heroSubtitle', { count: data.campaign.total_reward_coins })
                : t('referral.heroSubtitleFallback')}
            </AppText>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderRadius: radius.md,
                paddingHorizontal: spacing.md,
                paddingVertical: 8,
              }}
            >
              <AppText color="#FFFFFF" style={{ flex: 1, fontSize: 20, fontWeight: '800', letterSpacing: 3 }}>
                {data?.code ?? '…'}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => void copy(data?.code, 'code')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="small" color="rgba(255,255,255,0.82)" style={{ flex: 1 }} numberOfLines={1}>
                  {data.link}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void copy(data.link, 'link')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Ionicons
                    name={copied === 'link' ? 'checkmark' : 'link-outline'}
                    size={14}
                    color="#FFFFFF"
                  />
                  <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                    {copied === 'link' ? t('referral.copied') : t('referral.copyLink')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => void share()}
              disabled={!data?.code}
              style={{
                height: 42,
                borderRadius: radius.full,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 6,
              }}
            >
              <Ionicons name="share-social" size={16} color="#E6076F" />
              <AppText style={{ fontSize: 14, fontWeight: '800' }} color="#E6076F">
                {t('referral.share')}
              </AppText>
            </Pressable>
          </LinearGradient>

          {errorKey ? (
            <View style={{ marginTop: spacing.md }}>
              <Notice tone="error" message={t(errorKey)} />
              <View style={{ marginTop: spacing.sm }}>
                <Button label={t('common.retry')} variant="secondary" onPress={() => void load(filter)} />
              </View>
            </View>
          ) : null}

          {data && !data.campaign ? (
            <View style={{ marginTop: spacing.md }}>
              <Notice tone="info" message={t('referral.campaignInactive')} />
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md }}>
            <StatTile label={t('referral.stats.total')} value={String(data?.stats.total_invited ?? 0)} />
            <StatTile label={t('referral.stats.completed')} value={String(data?.stats.completed ?? 0)} accent={colors.success} />
            <StatTile
              label={t('referral.stats.earned')}
              value={(data?.stats.earned_coins ?? 0).toLocaleString('tr-TR')}
              accent={colors.coin}
            />
            <StatTile
              label={t('referral.stats.pending')}
              value={(data?.stats.potential_coins ?? 0).toLocaleString('tr-TR')}
              accent={colors.accent}
            />
          </View>

          {data?.campaign ? <CampaignStepsCard campaign={data.campaign} /> : null}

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

          <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('referral.friends.title')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {rows.length}/{data?.friends.total ?? 0}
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
                      setFilter(item.key);
                    }}
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: 6,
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
                <Ionicons name="people-outline" size={26} color={colors.muted} />
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {t('referral.friends.empty')}
                </AppText>
              </View>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {rows.map((friend) => (
                  <FriendReferralCard key={friend.invitee_id} friend={friend} />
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

          <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <AppText variant="heading">{t('referral.history.title')}</AppText>
            {(data?.reward_history.length ?? 0) === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                {t('referral.history.empty')}
              </AppText>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {data?.reward_history.map((reward) => (
                  <View
                    key={reward.id}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: colors.coinSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="star" size={13} color={colors.coin} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ fontWeight: '600' }}>
                        {t(REFERRAL_STEP_KEYS[reward.kind])}
                        {reward.username ? ` · @${reward.username}` : ''}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {formatDate(reward.credited_at ?? reward.created_at)}
                      </AppText>
                    </View>
                    <Badge
                      label={
                        reward.status === 'credited'
                          ? t('referral.reward.credited')
                          : reward.status === 'held'
                            ? t('referral.reward.held')
                            : reward.status === 'rejected'
                              ? t('referral.reward.rejected')
                              : t('referral.reward.pending')
                      }
                      tone={
                        reward.status === 'credited'
                          ? 'success'
                          : reward.status === 'held'
                            ? 'warning'
                            : reward.status === 'rejected'
                              ? 'danger'
                              : 'neutral'
                      }
                    />
                    <AppText variant="caption" color={colors.coin} style={{ fontWeight: '800' }}>
                      +{reward.coins}
                    </AppText>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <AppText variant="heading">{t('referral.manual.title')}</AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {t('referral.manual.subtitle')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TextInput
                value={manualCode}
                onChangeText={(value) => setManualCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder={t('referral.manual.placeholder')}
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: spacing.md,
                  color: colors.text,
                  backgroundColor: colors.surface,
                  letterSpacing: 2,
                }}
              />
              <Button
                label={t('referral.manual.apply')}
                onPress={() => void applyManual()}
                loading={applying}
                disabled={manualCode.trim().length < 6}
                style={{ height: 44, paddingHorizontal: spacing.lg }}
              />
            </View>
            {manualNotice ? <Notice tone={manualNotice.tone} message={manualNotice.text} /> : null}
          </Card>

          <View style={{ height: spacing.xl }} />
        </>
      )}
    </Screen>
  );
}
