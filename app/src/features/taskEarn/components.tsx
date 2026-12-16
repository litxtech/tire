import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumberValue } from '@/i18n/formatting';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  earnLocalized,
  earnStatusTone,
  type EarnBoard,
  type EarnCategory,
  type EarnHistoryEntry,
  type EarnStatus,
  type EarnTask,
} from './types';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type EarnFilter = 'all' | 'today' | 'pending' | 'completed' | EarnCategory;

const CATEGORY_META: Record<EarnCategory, { icon: IconName; key: TranslationKey; tone: string }> = {
  onboarding: { icon: 'sparkles-outline', key: 'tasks.earn.category.onboarding', tone: colors.accent },
  instagram: { icon: 'logo-instagram', key: 'tasks.earn.category.instagram', tone: '#E1306C' },
  referral: { icon: 'people-outline', key: 'tasks.earn.category.referral', tone: colors.success },
  feedback: { icon: 'chatbubble-ellipses-outline', key: 'tasks.earn.category.feedback', tone: colors.warning },
  bug: { icon: 'bug-outline', key: 'tasks.earn.category.bug', tone: colors.danger },
};

const STATUS_KEY: Record<EarnStatus, TranslationKey> = {
  not_started: 'tasks.earn.status.notStarted',
  in_progress: 'tasks.earn.status.inProgress',
  evidence_needed: 'tasks.earn.status.evidenceNeeded',
  under_review: 'tasks.earn.status.underReview',
  approved: 'tasks.earn.status.approved',
  rejected: 'tasks.earn.status.rejected',
  expired: 'tasks.earn.status.expired',
  rewarded: 'tasks.earn.status.rewarded',
};

const REWARD_STATUS_KEY: Record<string, TranslationKey> = {
  pending: 'tasks.earn.history.pending',
  credited: 'tasks.earn.history.credited',
  held: 'tasks.earn.history.held',
  failed: 'tasks.earn.history.failed',
  reversed: 'tasks.earn.history.reversed',
};

export const EARN_FILTERS: { value: EarnFilter; key: TranslationKey }[] = [
  { value: 'all', key: 'tasks.earn.filter.all' },
  { value: 'today', key: 'tasks.earn.filter.today' },
  { value: 'onboarding', key: 'tasks.earn.category.onboarding' },
  { value: 'instagram', key: 'tasks.earn.filter.instagram' },
  { value: 'referral', key: 'tasks.earn.filter.referral' },
  { value: 'feedback', key: 'tasks.earn.filter.feedback' },
  { value: 'bug', key: 'tasks.earn.filter.bug' },
  { value: 'pending', key: 'tasks.earn.filter.pending' },
  { value: 'completed', key: 'tasks.earn.filter.completed' },
];

export function earnCategoryMeta(category: EarnCategory) {
  return CATEGORY_META[category] ?? CATEGORY_META.onboarding;
}

export function earnStatusLabelKey(status: EarnStatus): TranslationKey {
  return STATUS_KEY[status] ?? 'tasks.earn.status.notStarted';
}

export function matchEarnFilter(task: EarnTask, filter: EarnFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'today':
      return task.status !== 'rewarded' && !task.limitReached;
    case 'pending':
      return ['under_review', 'evidence_needed', 'approved'].includes(task.status);
    case 'completed':
      return task.status === 'rewarded' || task.claimed;
    default:
      return task.category === filter;
  }
}

export function EarnHero({ board }: { board: EarnBoard }) {
  const { t, locale } = useI18n();
  return (
    <LinearGradient
      colors={[colors.primary, '#3B2F1E']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md, overflow: 'hidden' }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          end: -52,
          top: -52,
          width: 168,
          height: 168,
          borderRadius: radius.full,
          backgroundColor: 'rgba(184, 134, 11, 0.22)',
        }}
      />
      <View pointerEvents="none" style={{ position: 'absolute', start: -40, bottom: -70, width: 140, height: 140, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.05)' }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ width: 30, height: 30, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="trophy" size={16} color={colors.coin} />
        </View>
        <AppText variant="caption" color="rgba(255,255,255,0.72)">
          {t('tasks.earn.totalEarned')}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <AppText variant="display" color={colors.onPrimary} style={{ fontSize: 40, fontWeight: '700' }}>
          {formatNumberValue(board.summary.totalEarned, locale)}
        </AppText>
        <AppText variant="caption" color={colors.coin}>
          {t('wallet.coinUnit')}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {[
          { label: t('tasks.earn.todayEarned'), value: board.summary.todayEarned, icon: 'flash-outline' as IconName },
          { label: t('tasks.earn.pendingReview'), value: board.summary.pendingSubmissions, icon: 'time-outline' as IconName },
          { label: t('tasks.earn.completedTasks'), value: board.summary.completedTasks, icon: 'checkmark-done-outline' as IconName },
        ].map((stat) => (
          <View
            key={stat.label}
            style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, gap: 2 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name={stat.icon} size={12} color={colors.coin} />
              <AppText variant="small" color="rgba(255,255,255,0.6)" numberOfLines={1}>
                {stat.label}
              </AppText>
            </View>
            <AppText variant="heading" color={colors.onPrimary}>
              {formatNumberValue(stat.value, locale)}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: spacing.sm }}>
        <AppText variant="small" color="rgba(255,255,255,0.6)">
          {t('wallet.totalBalance')}
        </AppText>
        <AppText variant="heading" color={colors.coin}>
          {formatNumberValue(board.wallet.totalCoins, locale)}
        </AppText>
      </View>
    </LinearGradient>
  );
}

export function EarnFilters({
  value,
  onChange,
  counts,
}: {
  value: EarnFilter;
  onChange: (next: EarnFilter) => void;
  counts: Partial<Record<EarnFilter, number>>;
}) {
  const { t, isRTL } = useI18n();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2, flexDirection: isRTL ? 'row-reverse' : 'row' }}
    >
      {EARN_FILTERS.map((filter) => {
        const active = filter.value === value;
        const count = counts[filter.value] ?? 0;
        return (
          <Pressable
            key={filter.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(filter.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: spacing.md,
              paddingVertical: 8,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: active ? colors.accent : colors.border,
              backgroundColor: active ? colors.accentSoft : colors.surface,
            }}
          >
            <AppText variant="small" color={active ? colors.accent : colors.textSecondary} style={{ fontWeight: active ? '600' : '400' }}>
              {t(filter.key)}
            </AppText>
            {count > 0 ? (
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accent : colors.surfaceStrong }}>
                <AppText variant="small" color={active ? colors.onPrimary : colors.muted} style={{ fontSize: 10 }}>
                  {count}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function EarnTaskCard({
  task,
  onOpen,
  onClaim,
  claiming,
}: {
  task: EarnTask;
  onOpen: () => void;
  onClaim: () => void;
  claiming: boolean;
}) {
  const { t, language, locale } = useI18n();
  const meta = earnCategoryMeta(task.category);
  const title = earnLocalized(task.title, language, task.code);
  const description = earnLocalized(task.description, language, '');
  const ratio = task.targetCount > 0 ? Math.min(1, task.progress / task.targetCount) : 0;
  const done = task.status === 'rewarded' || task.claimed;
  const statusTone = earnStatusTone(task.status);
  const deadline = task.endsAt
    ? t('tasks.earn.endsAt', { date: new Date(task.endsAt).toLocaleDateString(locale) })
    : null;
  const ctaLabel = earnLocalized(task.ctaLabel, language, t('tasks.earn.open'));

  return (
    <Card onPress={onOpen} style={{ gap: spacing.md, borderWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: done ? colors.successSoft : colors.surfaceStrong, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={done ? 'checkmark' : meta.icon} size={20} color={done ? colors.success : meta.tone} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={2}>
            {title}
          </AppText>
          {description ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {description}
            </AppText>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.coinSoft }}>
          <Ionicons name="logo-bitcoin" size={12} color={colors.coin} />
          <AppText variant="small" color={colors.coin} style={{ fontWeight: '600' }}>
            +{formatNumberValue(task.rewardCoins, locale)}
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
        <Badge label={t(earnStatusLabelKey(task.status))} tone={statusTone} />
        <Badge label={t(meta.key)} tone="neutral" />
        {task.latestSubmission?.suspicious ? <Badge label={t('tasks.earn.suspicious')} tone="danger" /> : null}
        {task.limitReached && !done ? <Badge label={t('tasks.earn.limitReached')} tone="warning" /> : null}
      </View>

      {task.targetCount > 1 || task.progress > 0 ? (
        <View style={{ gap: 5 }}>
          <View style={{ height: 7, borderRadius: radius.full, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: radius.full, backgroundColor: done ? colors.success : colors.accent }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="small" color={colors.muted}>
              {t('tasks.earn.progress', { current: task.progress, target: task.targetCount })}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {deadline ?? t('tasks.earn.noDeadline')}
            </AppText>
          </View>
        </View>
      ) : deadline ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="calendar-outline" size={13} color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            {deadline}
          </AppText>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {task.claimable ? (
          <Button label={t('tasks.earn.claim')} onPress={onClaim} loading={claiming} style={{ height: 38, flex: 1 }} />
        ) : (
          <Button label={ctaLabel} variant={done ? 'secondary' : 'primary'} onPress={onOpen} style={{ height: 38, flex: 1 }} />
        )}
      </View>
    </Card>
  );
}

export function EarnHistoryList({ entries, limit }: { entries: EarnHistoryEntry[]; limit?: number }) {
  const { t, language, locale } = useI18n();
  const rows = typeof limit === 'number' ? entries.slice(0, limit) : entries;
  return (
    <Card style={{ paddingVertical: spacing.sm }}>
      {rows.length > 0 ? (
        rows.map((entry, index) => {
          const tone = entry.status === 'credited' ? colors.success : entry.status === 'held' ? colors.warning : colors.muted;
          return (
            <View
              key={entry.id}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.sm,
                paddingVertical: spacing.md,
                borderBottomWidth: index === rows.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.coinSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={entry.status === 'held' ? 'lock-closed-outline' : 'gift-outline'} size={16} color={entry.status === 'held' ? colors.warning : colors.coin} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={2}>
                  {earnLocalized(entry.title, language, entry.taskCode)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t(REWARD_STATUS_KEY[entry.status] ?? 'tasks.earn.history.pending')}
                  {entry.role === 'invitee' ? ` · ${t('tasks.earn.history.invitee')}` : ''}
                  {entry.role === 'inviter' ? ` · ${t('tasks.earn.history.inviter')}` : ''}
                  {' · '}
                  {new Date(entry.creditedAt ?? entry.createdAt).toLocaleDateString(locale)}
                </AppText>
              </View>
              <AppText variant="heading" color={tone}>
                +{formatNumberValue(entry.coins, locale)}
              </AppText>
            </View>
          );
        })
      ) : (
        <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('tasks.earn.history.empty')}
          </AppText>
        </View>
      )}
    </Card>
  );
}

export function EarnPolicyNotice() {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md }}>
      <Ionicons name="shield-checkmark-outline" size={17} color={colors.warning} style={{ marginTop: 1 }} />
      <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
        {t('tasks.earn.fraudWarning')}
      </AppText>
    </View>
  );
}
