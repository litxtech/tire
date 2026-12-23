import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStarLeaderboard, STAR_GOLD } from '@/features/star/api';
import type {
  StarBadgeType,
  StarContestSummary,
  StarLeaderboard,
  StarLeaderboardEntry,
} from '@/features/star/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { getDateFormatter } from '@/i18n/formatting';

const BADGE_COLORS: Record<StarBadgeType, string> = {
  gold: '#F5B301',
  silver: '#C7CEDA',
  bronze: '#D08A4A',
};

const BADGE_KEYS: Record<StarBadgeType, TranslationKey> = {
  gold: 'star.featured.gold',
  silver: 'star.featured.silver',
  bronze: 'star.featured.bronze',
};

const PRIZE_ORDER: { rank: 1 | 2 | 3; badge: StarBadgeType; icon: 'trophy' | 'medal' }[] = [
  { rank: 1, badge: 'gold', icon: 'trophy' },
  { rank: 2, badge: 'silver', icon: 'medal' },
  { rank: 3, badge: 'bronze', icon: 'medal' },
];

function rankColor(rank: number): string | null {
  if (rank === 1) return BADGE_COLORS.gold;
  if (rank === 2) return BADGE_COLORS.silver;
  if (rank === 3) return BADGE_COLORS.bronze;
  return null;
}

function prizeAmount(contest: StarContestSummary, rank: 1 | 2 | 3): number {
  if (rank === 1) return contest.goldCoins ?? 0;
  if (rank === 2) return contest.silverCoins ?? 0;
  return contest.bronzeCoins ?? 0;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function formatRemaining(endsAt: string, now: number, t: ReturnType<typeof useI18n>['t']): string | null {
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(end)) return null;
  const diff = end - now;
  if (diff <= 0) return null;
  const days = Math.ceil(diff / 86_400_000);
  if (days >= 1) return t('star.page.daysLeft', { count: days });
  const hours = Math.ceil(diff / 3_600_000);
  if (hours >= 1) return t('star.page.hoursLeft', { count: hours });
  return t('star.page.minutesLeft', { count: Math.max(1, Math.ceil(diff / 60_000)) });
}

function formatScore(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

function formatRange(contest: StarContestSummary, locale: string): string {
  const fmt = getDateFormatter(locale, { day: 'numeric', month: 'short' });
  const start = new Date(contest.startsAt);
  const end = new Date(contest.endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

/**
 * Yarışma penceresini resmî saat diliminde, saat ve dakika dahil gösterir.
 * Hafta dönümü İstanbul Pazartesi 00:00'dır; cihaz başka bir saat
 * dilimindeyse dönüştürülmüş resmî saat değil, yarışmanın kendi saati
 * gösterilir.
 */
function formatExact(value: string, locale: string, timeZone: string | undefined): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  };
  try {
    return getDateFormatter(locale, {
      ...options,
      timeZone: timeZone || undefined,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return getDateFormatter(locale, options).format(date);
  }
}

function PrizeCard({
  contest,
  rank,
  badge,
  icon,
}: {
  contest: StarContestSummary;
  rank: 1 | 2 | 3;
  badge: StarBadgeType;
  icon: 'trophy' | 'medal';
}) {
  const { t, formatNumber } = useI18n();
  const accent = BADGE_COLORS[badge];
  const coins = prizeAmount(contest, rank);
  const featuredDays = contest.featuredDays ?? 0;

  return (
    <LinearGradient
      colors={[`${accent}26`, colors.surface]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[styles.prizeCard, { borderColor: `${accent}59` }]}
    >
      <View style={[styles.prizeMedal, { backgroundColor: `${accent}24`, borderColor: `${accent}66` }]}>
        <Ionicons name={icon} size={16} color={accent} />
      </View>
      <AppText variant="small" color={colors.text} style={styles.prizePlace}>
        {rank}.
      </AppText>
      {coins > 0 ? (
        <AppText variant="body" style={styles.prizeCoins} numberOfLines={1}>
          {t('star.page.prizeCoins', { coins: formatNumber(coins) })}
        </AppText>
      ) : null}
      <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
        {t('star.page.prizeBadge', { badge: t(BADGE_KEYS[badge]) })}
      </AppText>
      {featuredDays > 0 ? (
        <AppText variant="small" color={colors.muted} numberOfLines={2}>
          {t('star.page.prizeFeatured', { days: featuredDays })}
        </AppText>
      ) : null}
    </LinearGradient>
  );
}

function StandingRow({
  entry,
  isMe,
  onPress,
}: {
  entry: StarLeaderboardEntry;
  isMe: boolean;
  onPress: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const badgeColor = entry.badgeType ? BADGE_COLORS[entry.badgeType] : null;
  const accent = rankColor(entry.rank) ?? badgeColor ?? (isMe ? colors.accent : colors.border);
  const highlighted = isMe || entry.rank <= 3;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('star.page.openPost')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          borderColor: highlighted ? accent : colors.border,
          backgroundColor: isMe ? colors.accentSoft : colors.surface,
        },
        pressed ? { opacity: 0.82 } : null,
      ]}
    >
      <View
        style={[
          styles.rankBox,
          {
            backgroundColor: rankColor(entry.rank) ?? colors.surfaceStrong,
          },
        ]}
      >
        <AppText
          variant="small"
          color={entry.rank <= 3 ? '#FFFFFF' : colors.textSecondary}
          style={styles.rankText}
        >
          {entry.rank}
        </AppText>
      </View>
      <Avatar name={entry.username} size={42} userId={entry.userId} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={styles.nameRow}>
          <AppText variant="body" numberOfLines={1} style={styles.username}>
            {entry.username}
          </AppText>
          {entry.rank === 1 ? <Ionicons name="trophy" size={12} color={STAR_GOLD} /> : null}
          {isMe ? (
            <View style={styles.meChip}>
              <AppText variant="small" color={colors.accent} style={styles.meChipText}>
                {t('star.page.self')}
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.metaRow}>
          <Ionicons name="star" size={10} color={STAR_GOLD} />
          <AppText variant="small" color={colors.textSecondary} style={styles.scoreText}>
            {formatScore(entry.finalScore)}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            · {t('star.ratingCount', { count: formatNumber(entry.ratingCount) })}
          </AppText>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
    </Pressable>
  );
}

export default function StarScreen() {
  return (
    <FeatureGuard feature="star.screen">
      <StarScreenInner />
    </FeatureGuard>
  );
}

function StarScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [board, setBoard] = useState<StarLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(false);
      fetchStarLeaderboard(50)
        .then((next) => {
          if (active) setBoard(next);
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    // refreshKey yalnızca elle yenilemeyi tetiklemek için bağımlılıkta tutulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey])
  );

  const contest = board?.contest ?? null;
  const isLive = contest?.status === 'active' || contest?.status === 'paused';
  const now = useNow(Boolean(isLive));
  const remaining = isLive && contest ? formatRemaining(contest.endsAt, now, t) : null;

  const entries = useMemo(() => board?.entries ?? [], [board]);
  const queue = useMemo(() => entries.map((entry) => entry.postId), [entries]);
  const myEntry = board?.me ?? null;
  const myInList = Boolean(myEntry && entries.some((entry) => entry.postId === myEntry.postId));

  const openPost = useCallback(
    (postId: string, index = 0) => {
      router.push({
        pathname: '/post/[id]',
        params: {
          id: postId,
          ids: JSON.stringify(queue),
          index: String(Math.max(index, 0)),
        },
      });
    },
    [queue, router]
  );

  const criteria: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [];
  if (contest) {
    if ((contest.minimumRatings ?? 0) > 0) {
      criteria.push({
        icon: 'star-outline',
        label: t('star.page.minRatings', { count: formatNumber(contest.minimumRatings ?? 0) }),
      });
    }
    if ((contest.minimumAccountAgeDays ?? 0) > 0) {
      criteria.push({
        icon: 'person-outline',
        label: t('star.page.accountAge', { count: formatNumber(contest.minimumAccountAgeDays ?? 0) }),
      });
    }
    if ((contest.minimumContentAgeHours ?? 0) > 0) {
      criteria.push({
        icon: 'time-outline',
        label: t('star.page.contentAge', { count: formatNumber(contest.minimumContentAgeHours ?? 0) }),
      });
    }
  }

  return (
    <Screen scroll>
      <BackHeader
        title={t('star.title')}
        right={
          user ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('star.page.refresh')}
              hitSlop={8}
              onPress={() => setRefreshKey((key) => key + 1)}
              style={styles.refreshButton}
            >
              <Ionicons name="refresh" size={18} color={colors.text} />
            </Pressable>
          ) : null
        }
      />

      <LinearGradient
        colors={['#171022', '#2B1B3E', '#3A2A0D']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Ionicons name="star" size={150} color="rgba(245,179,1,0.10)" style={styles.heroWatermark} />
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <Ionicons name="star" size={16} color={STAR_GOLD} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading" color="#FFFFFF" style={styles.heroTitle}>
              {t('star.title')}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.7)" numberOfLines={1}>
              {contest?.title || t('star.page.subtitle')}
            </AppText>
          </View>
          {contest ? (
            <View
              style={[
                styles.statusChip,
                {
                  backgroundColor: isLive ? 'rgba(74,222,128,0.16)' : 'rgba(245,179,1,0.16)',
                  borderColor: isLive ? 'rgba(74,222,128,0.5)' : 'rgba(245,179,1,0.5)',
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: isLive ? '#4ADE80' : STAR_GOLD },
                ]}
              />
              <AppText
                variant="small"
                color={isLive ? '#4ADE80' : STAR_GOLD}
                style={styles.statusText}
              >
                {isLive ? t('star.page.live') : t('star.page.finalized')}
              </AppText>
            </View>
          ) : null}
        </View>

        {contest ? (
          <View style={styles.heroBottom}>
            <View style={{ gap: 2 }}>
              <AppText variant="small" color="rgba(255,255,255,0.55)">
                {isLive ? t('star.page.endsIn') : t('star.page.finalized')}
              </AppText>
              <AppText variant="heading" color="#FFFFFF" style={styles.heroMetric}>
                {isLive ? (remaining ?? formatRange(contest, locale)) : formatRange(contest, locale)}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <AppText variant="small" color="rgba(255,255,255,0.55)">
                {t('star.page.standings')}
              </AppText>
              <AppText variant="heading" color="#FFFFFF" style={styles.heroMetric}>
                {formatNumber(entries.length)}
              </AppText>
            </View>
          </View>
        ) : null}
      </LinearGradient>

      {contest ? (
        <View style={styles.scheduleCard}>
          <View style={styles.scheduleIcon}>
            <Ionicons name="calendar-outline" size={15} color={STAR_GOLD} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {t('star.page.startsAt', {
                date: formatExact(contest.startsAt, locale, contest.timezone),
              })}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {t('star.page.endsAt', {
                date: formatExact(contest.endsAt, locale, contest.timezone),
              })}
            </AppText>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={{ marginTop: spacing.lg }}>
          <Notice tone="error" message={t('star.errors.load')} />
          <Pressable
            accessibilityRole="button"
            onPress={() => setRefreshKey((key) => key + 1)}
            style={styles.retryRow}
          >
            <Ionicons name="refresh" size={14} color={STAR_GOLD} />
            <AppText variant="small" color={STAR_GOLD} style={{ fontWeight: '700' }}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {board && !board.enabled ? (
        <View style={{ marginTop: spacing.lg }}>
          <Notice tone="info" message={t('star.page.disabled')} />
        </View>
      ) : null}

      {loading && !board ? (
        <View style={styles.loadingBox}>
          <View style={{ height: 150, alignSelf: 'stretch', borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 20, width: '42%', borderRadius: 6, backgroundColor: colors.surface }} />
          <View style={{ height: 88, alignSelf: 'stretch', borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 88, alignSelf: 'stretch', borderRadius: radius.lg, backgroundColor: colors.surface }} />
        </View>
      ) : null}

      {board?.enabled && contest ? (
        <>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="gift" size={16} color={STAR_GOLD} />
              <AppText variant="heading" style={styles.sectionTitle}>
                {t('star.page.prizes')}
              </AppText>
            </View>
            <View style={styles.prizeRow}>
              {PRIZE_ORDER.map((prize) => (
                <PrizeCard
                  key={prize.rank}
                  contest={contest}
                  rank={prize.rank}
                  badge={prize.badge}
                  icon={prize.icon}
                />
              ))}
            </View>
            <View style={styles.prizeNoteRow}>
              <Ionicons name="flash-outline" size={12} color={STAR_GOLD} />
              <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
                {t('star.page.prizeAuto')}
              </AppText>
            </View>
          </View>

          {criteria.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.textSecondary} />
                <AppText variant="heading" style={styles.sectionTitle}>
                  {t('star.page.criteria')}
                </AppText>
              </View>
              <View style={styles.criteriaRow}>
                {criteria.map((item) => (
                  <View key={item.label} style={styles.criteriaChip}>
                    <Ionicons name={item.icon} size={12} color={colors.textSecondary} />
                    <AppText variant="small" color={colors.textSecondary}>
                      {item.label}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {board?.enabled && !loading ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="podium" size={17} color={STAR_GOLD} />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" style={styles.sectionTitle}>
                {t('star.page.standings')}
              </AppText>
              {entries.length > 0 ? (
                <AppText variant="small" color={colors.muted}>
                  {t('star.page.standingsHint', { count: formatNumber(entries.length) })}
                </AppText>
              ) : null}
            </View>
          </View>

          {entries.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <Ionicons name="star-outline" size={26} color={STAR_GOLD} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('star.page.empty')}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center' }}
              >
                {t('star.page.emptyHint')}
              </AppText>
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {entries.map((entry, index) => (
                <StandingRow
                  key={`${entry.rank}:${entry.postId}`}
                  entry={entry}
                  isMe={entry.postId === myEntry?.postId}
                  onPress={() => openPost(entry.postId, index)}
                />
              ))}
            </View>
          )}

          {myEntry && !myInList ? (
            <View style={{ gap: 6, marginTop: spacing.lg }}>
              <AppText variant="small" color={colors.muted}>
                {t('star.page.myRank')}
              </AppText>
              <StandingRow entry={myEntry} isMe onPress={() => openPost(myEntry.postId)} />
            </View>
          ) : null}

          {board?.enabled && !myEntry && contest ? (
            <View style={styles.notRankedBox}>
              <Ionicons name="sparkles-outline" size={16} color={colors.muted} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="caption" style={{ fontWeight: '600' }}>
                  {t('star.page.notRanked')}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t('star.page.notRankedHint')}
                </AppText>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {board?.latestContest && board.winners.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="trophy" size={16} color={STAR_GOLD} />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" style={styles.sectionTitle}>
                {t('star.page.winners')}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {t('star.page.winnersHint')}
              </AppText>
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            {board.winners.map((winner) => {
              const accent = winner.badgeType ? BADGE_COLORS[winner.badgeType] : colors.borderStrong;
              return (
                <Pressable
                  key={`${winner.rank}:${winner.postId}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('star.page.openPost')}
                  onPress={() => openPost(winner.postId)}
                  style={({ pressed }) => [
                    styles.winnerRow,
                    { borderColor: `${accent}66` },
                    pressed ? { opacity: 0.82 } : null,
                  ]}
                >
                  <View style={[styles.rankBox, { backgroundColor: accent }]}>
                    <AppText variant="small" color="#FFFFFF" style={styles.rankText}>
                      {winner.rank}
                    </AppText>
                  </View>
                  <Avatar name={winner.username} size={38} userId={winner.userId} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                      {winner.username}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {t('star.profile.badgeSubtitle', { badge: t(BADGE_KEYS[winner.badgeType ?? 'gold']) })}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <AppText variant="body" style={{ fontWeight: '700' }}>
                      {formatScore(winner.finalScore)}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {t('star.ratingCount', { count: formatNumber(winner.ratingCount) })}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <AppText
        variant="small"
        color={colors.muted}
        style={styles.footnote}
      >
        {t('star.page.how')}
      </AppText>
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.lg,
    overflow: 'hidden',
  },
  heroWatermark: {
    position: 'absolute',
    end: -26,
    top: -30,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,179,1,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.45)',
  },
  heroTitle: {
    fontSize: 18,
    letterSpacing: 0.6,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontWeight: '700',
  },
  heroBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  heroMetric: {
    fontSize: 18,
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  scheduleIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,179,1,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.3)',
  },
  prizeNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 2,
  },
  section: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 16,
  },
  prizeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  prizeCard: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.sm + 2,
    gap: 3,
    minHeight: 132,
  },
  prizeMedal: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginBottom: 2,
  },
  prizePlace: {
    fontWeight: '700',
  },
  prizeCoins: {
    fontWeight: '700',
  },
  criteriaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  criteriaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loadingBox: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.28)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  rankBox: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 5,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontWeight: '700',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  username: {
    fontWeight: '600',
    flexShrink: 1,
  },
  meChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  meChipText: {
    fontSize: 9,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  scoreText: {
    fontWeight: '700',
  },
  notRankedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  winnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: spacing.sm,
  },
  footnote: {
    textAlign: 'center',
    lineHeight: 16,
    marginTop: spacing.xl,
  },
}));
