import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  claimTaskReward,
  fetchMyTasks,
  fetchTaskNotifications,
  markTaskNotificationsRead,
} from '@/features/tasks/api';
import { claimTaskEarn, fetchTaskEarnBoard } from '@/features/taskEarn/api';
import {
  EarnFilters,
  EarnHero,
  EarnHistoryList,
  EarnPolicyNotice,
  EarnTaskCard,
  matchEarnFilter,
  type EarnFilter,
} from '@/features/taskEarn/components';
import { earnLocalized, type EarnBoard, type EarnTask } from '@/features/taskEarn/types';
import {
  localizedText,
  taskProgressRatio,
  type TaskBoard,
  type TaskItem,
  type TaskNotification,
  type TaskNotificationKind,
  type TaskType,
} from '@/features/tasks/types';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import {
  DailyTaskBoard,
  DailyTaskBoardSkeleton,
  formatCountdown,
  useServerClock,
} from '@/features/tasks/components/DailyTaskBoard';

interface TasksSnapshot {
  board: TaskBoard;
  notifications: TaskNotification[];
  unread: number;
  earnBoard: EarnBoard | null;
}

/** Görev ekranı için kullanıcı bazlı oturum içi önbellek. */
const tasksCache = new Map<string, TasksSnapshot>();

type IconName = ComponentProps<typeof Ionicons>['name'];

const NOTIFICATION_KEYS: Record<TaskNotificationKind, TranslationKey> = {
  daily_tasks: 'tasks.notify.dailyTasks',
  task_completed: 'tasks.notify.taskCompleted',
  reward_credited: 'tasks.notify.rewardCredited',
  weekly_expiring: 'tasks.notify.weeklyExpiring',
  campaign_started: 'tasks.notify.campaignStarted',
};

const SECTION_META: Record<
  TaskType,
  { titleKey: TranslationKey; icon: IconName; tone: 'accent' | 'success' | 'warning' }
> = {
  daily: { titleKey: 'tasks.daily', icon: 'sunny-outline', tone: 'accent' },
  weekly: { titleKey: 'tasks.weekly', icon: 'calendar-outline', tone: 'success' },
  special: { titleKey: 'tasks.special', icon: 'sparkles-outline', tone: 'warning' },
};

/**
 * Geri sayım etiketi: saniyelik tazeleme yalnızca bu küçük metinde kalır,
 * böylece tüm görev ekranı (liste, sekmeler, kartlar) her saniye yeniden çizilmez.
 */
function BoardCountdown({
  serverNow,
  endsAt,
}: {
  serverNow: string | undefined;
  endsAt: string;
}) {
  const now = useServerClock(serverNow);
  return (
    <AppText variant="small" color="rgba(255,255,255,0.55)">
      {formatCountdown(Date.parse(endsAt) - now)}
    </AppText>
  );
}

function SectionHeading({
  icon,
  tone,
  label,
  count,
}: {
  icon: IconName;
  tone: string;
  label: string;
  count: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={15} color={tone} />
      </View>
      <AppText variant="heading" style={{ flex: 1 }}>
        {label}
      </AppText>
      <Badge label={String(count)} tone="neutral" />
    </View>
  );
}

function TaskCard({
  task,
  language,
  claiming,
  onClaim,
  onGo,
}: {
  task: TaskItem;
  language: ReturnType<typeof useI18n>['language'];
  claiming: boolean;
  onClaim: () => void;
  onGo: () => void;
}) {
  const { t, locale } = useI18n();
  const ratio = taskProgressRatio(task);
  const title = localizedText(task.title, language, task.code);
  const description = localizedText(task.description, language, '');

  return (
    <Card style={{ gap: spacing.md, borderWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radius.md,
            backgroundColor: task.claimed ? colors.surfaceStrong : colors.coinSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={task.claimed ? 'checkmark' : 'logo-bitcoin'}
            size={19}
            color={task.claimed ? colors.success : colors.coin}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '600' }}>
            {title}
          </AppText>
          {description ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {description}
            </AppText>
          ) : null}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            borderRadius: radius.full,
            backgroundColor: colors.coinSoft,
          }}
        >
          <Ionicons name="logo-bitcoin" size={12} color={colors.coin} />
          <AppText variant="small" color={colors.coin} style={{ fontWeight: '600' }}>
            +{formatNumberValue(task.rewardCoins, locale)}
          </AppText>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <View
          style={{
            height: 8,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceStrong,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${Math.round(ratio * 100)}%`,
              height: '100%',
              borderRadius: radius.full,
              backgroundColor: task.claimed ? colors.success : colors.accent,
            }}
          />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="small" color={colors.muted}>
            {task.progress} / {task.targetCount}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {Math.round(ratio * 100)}%
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        {task.claimed ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="checkmark-circle" size={15} color={colors.success} />
            <AppText variant="small" color={colors.success}>
              {t('tasks.claimed')}
            </AppText>
          </View>
        ) : task.autoClaim && task.completed ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="flash-outline" size={15} color={colors.coin} />
            <AppText variant="small" color={colors.coin}>
              {t('tasks.auto')}
            </AppText>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="flag-outline" size={13} color={colors.muted} />
            <AppText variant="small" color={colors.muted}>
              {task.progress} / {task.targetCount}
            </AppText>
          </View>
        )}
        {task.claimable && !task.claimed ? (
          <Button
            label={t('tasks.claim')}
            onPress={onClaim}
            loading={claiming}
            style={{ height: 38, paddingHorizontal: spacing.lg }}
          />
        ) : (
          <Button
            label={t('common.continue')}
            variant="secondary"
            onPress={onGo}
            style={{ height: 38, paddingHorizontal: spacing.lg }}
          />
        )}
      </View>
    </Card>
  );
}

export default function TasksScreen() {
  return (
    <FeatureGuard feature="tasks.screen">
      <TasksScreenInner />
    </FeatureGuard>
  );
}

function TasksScreenInner() {
  const { t, language, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const earnOn = useFeature('tasks.earn');
  const legacyOn = useFeature('tasks.legacy');
  const inviteOn = useFeature('tasks.invite');

  // Sayfa her açılışta sıfırdan yüklenmesin: son pano oturum içinde tutulur,
  // ağ yalnızca arka planda sessizce tazelenir.
  const cached = user ? tasksCache.get(user.id) ?? null : null;

  const [board, setBoard] = useState<TaskBoard | null>(cached?.board ?? null);
  const [notifications, setNotifications] = useState<TaskNotification[]>(
    cached?.notifications ?? []
  );
  const [unread, setUnread] = useState(cached?.unread ?? 0);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; message: TranslationKey; params?: Record<string, string | number> } | null>(null);

  const [earnBoard, setEarnBoard] = useState<EarnBoard | null>(cached?.earnBoard ?? null);
  const [earnLoading, setEarnLoading] = useState(!cached?.earnBoard);
  const [earnError, setEarnError] = useState<TranslationKey | null>(null);
  const [earnFilter, setEarnFilter] = useState<EarnFilter>('all');
  const [claimingEarnId, setClaimingEarnId] = useState<string | null>(null);
  const [showLegacy, setShowLegacy] = useState(false);

  const requestRef = useRef(0);
  const earnRequestRef = useRef(0);
  const attemptedRef = useRef<Set<string>>(new Set());
  const loadedOnceRef = useRef(Boolean(cached));
  const boardRef = useRef<TaskBoard | null>(null);
  const earnLoadedOnceRef = useRef(Boolean(cached?.earnBoard));
  const earnBoardRef = useRef<EarnBoard | null>(null);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  useEffect(() => {
    earnBoardRef.current = earnBoard;
  }, [earnBoard]);

  useEffect(() => {
    if (!user?.id || !board) return;
    tasksCache.set(user.id, { board, notifications, unread, earnBoard });
    while (tasksCache.size > 4) {
      const oldest = tasksCache.keys().next().value;
      if (!oldest) break;
      tasksCache.delete(oldest);
    }
  }, [earnBoard, notifications, board, unread, user?.id]);

  const loadEarn = useCallback(async (mode: 'initial' | 'refresh' | 'quiet') => {
    const requestId = ++earnRequestRef.current;
    if (mode === 'initial') setEarnLoading(true);
    if (mode !== 'quiet') setEarnError(null);
    try {
      const next = await fetchTaskEarnBoard();
      if (requestId !== earnRequestRef.current) return;
      setEarnBoard(next);
      earnLoadedOnceRef.current = true;
    } catch (caught) {
      if (requestId !== earnRequestRef.current) return;
      if (mode !== 'quiet' || !earnBoardRef.current) {
        setEarnError(caught instanceof DataError ? caught.messageKey : 'errors.loadFailed');
      }
    } finally {
      if (requestId === earnRequestRef.current && mode !== 'quiet') {
        setEarnLoading(false);
      }
    }
  }, []);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'quiet') => {
    const requestId = ++requestRef.current;
    if (mode === 'initial') setLoading(true);
    else if (mode === 'refresh') setRefreshing(true);
    if (mode !== 'quiet') setError(null);
    try {
      const [nextBoard, nextNotifications] = await Promise.all([
        fetchMyTasks(),
        fetchTaskNotifications(20).catch(() => null),
      ]);
      if (requestId !== requestRef.current) return;
      setBoard(nextBoard);
      setUnread(nextNotifications?.unread ?? nextBoard.unreadNotifications);
      setNotifications(nextNotifications?.rows ?? []);
      loadedOnceRef.current = true;
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      // Elde pano varken sessiz tazeleme hatası ekranı boşaltmaz.
      if (mode !== 'quiet' || !boardRef.current) {
        setError(caught instanceof DataError ? caught.messageKey : 'errors.loadFailed');
      }
    } finally {
      if (requestId === requestRef.current && mode !== 'quiet') {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        requestRef.current += 1;
        earnRequestRef.current += 1;
        setBoard(null);
        setNotifications([]);
        setEarnBoard(null);
        setLoading(false);
        setEarnLoading(false);
        setError(null);
        setEarnError(null);
        return;
      }
      void load(loadedOnceRef.current ? 'quiet' : 'initial');
      void loadEarn(earnLoadedOnceRef.current ? 'quiet' : 'initial');
    }, [authLoading, user, load, loadEarn])
  );

  useEffect(() => {
    if (!board) return;
    const targets = board.tasks.filter((task) => task.autoClaim && task.claimable);
    const fresh = targets.filter((task) => !attemptedRef.current.has(`${task.id}:${task.periodStart}`));
    if (fresh.length === 0) return;
    fresh.forEach((task) => attemptedRef.current.add(`${task.id}:${task.periodStart}`));
    void (async () => {
      let credited = 0;
      for (const task of fresh) {
        try {
          const result = await claimTaskReward(task.id);
          if (result.credited) credited += result.coins;
        } catch {
          // otomatik ödül başarısızsa kullanıcı manuel talep edebilir
        }
      }
      if (credited > 0) {
        setNotice({ tone: 'success', message: 'tasks.claimSuccess', params: { coins: credited } });
      }
      await load('quiet');
    })();
  }, [board, load]);

  async function handleClaim(task: TaskItem) {
    if (claimingId) return;
    setClaimingId(task.id);
    setNotice(null);
    try {
      const result = await claimTaskReward(task.id);
      if (result.credited) {
        setNotice({ tone: 'success', message: 'tasks.claimSuccess', params: { coins: result.coins } });
      }
      await load('quiet');
    } catch (caught) {
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.error.claimFailed',
      });
    } finally {
      setClaimingId(null);
    }
  }

  async function handleClaimEarn(task: EarnTask) {
    if (claimingEarnId) return;
    setClaimingEarnId(task.id);
    setNotice(null);
    try {
      const result = await claimTaskEarn(task.id);
      if (result.credited) {
        setNotice({
          tone: 'success',
          message: 'tasks.earn.claimSuccess',
          params: { coins: result.coins },
        });
      } else if (result.held) {
        setNotice({ tone: 'info', message: 'tasks.earn.rewardHeld' });
      } else if (result.alreadyClaimed) {
        setNotice({ tone: 'info', message: 'tasks.earn.alreadyClaimed' });
      }
      await loadEarn('quiet');
    } catch (caught) {
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.error.claimFailed',
      });
    } finally {
      setClaimingEarnId(null);
    }
  }

  function handleGo(task: TaskItem) {
    switch (task.conditionType) {
      case 'profile_complete':
        router.push('/profile/edit');
        return;
      case 'email_verified':
        router.push('/(auth)/verify-email');
        return;
      case 'invite_verified':
        router.push('/invite');
        return;
      case 'first_message':
        router.push('/(tabs)/messages');
        return;
      case 'story_share':
        router.push('/story/composer');
        return;
      case 'feed_comment':
      case 'feed_like':
        router.push('/(tabs)');
        return;
      case 'first_call':
      case 'profile_views':
        router.push('/');
        return;
      default:
        router.push('/');
    }
  }

  async function handleMarkRead() {
    if (markingRead) return;
    setMarkingRead(true);
    try {
      await markTaskNotificationsRead();
      setUnread(0);
      setNotifications((current) => current.map((row) => ({ ...row, readAt: row.readAt ?? new Date().toISOString() })));
    } catch {
      // okuma durumu güncellenemezse liste olduğu gibi kalır
    } finally {
      setMarkingRead(false);
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader title={t('tasks.title')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="trophy-outline" size={30} color={colors.coin} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('wallet.signInTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
            {t('wallet.signInBody')}
          </AppText>
          <Button label={t('wallet.signIn')} onPress={() => router.push('/login')} style={{ marginTop: spacing.sm }} />
        </View>
      </Screen>
    );
  }

  if ((loading || earnLoading) && !board && !earnBoard) {
    return (
      <Screen scroll>
        <BackHeader title={t('tasks.title')} />
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.md }}>
          <DailyTaskBoardSkeleton />
          <View style={{ height: 20, width: '38%', borderRadius: 6, backgroundColor: colors.surface }} />
          {[0, 1].map((slot) => (
            <View
              key={slot}
              style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }}
            />
          ))}
          <View style={{ height: 20, width: '32%', borderRadius: 6, backgroundColor: colors.surface }} />
          {[0, 1].map((slot) => (
            <View
              key={`week-${slot}`}
              style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }}
            />
          ))}
        </View>
      </Screen>
    );
  }

  const earnTasks = earnBoard?.tasks ?? [];
  const filteredEarnTasks = earnTasks.filter((task) => matchEarnFilter(task, earnFilter));
  const earnFilterCounts = {
    all: earnTasks.length,
    today: earnTasks.filter((task) => matchEarnFilter(task, 'today')).length,
    pending: earnTasks.filter((task) => matchEarnFilter(task, 'pending')).length,
    completed: earnTasks.filter((task) => matchEarnFilter(task, 'completed')).length,
    onboarding: earnTasks.filter((task) => matchEarnFilter(task, 'onboarding')).length,
    instagram: earnTasks.filter((task) => matchEarnFilter(task, 'instagram')).length,
    referral: earnTasks.filter((task) => matchEarnFilter(task, 'referral')).length,
    feedback: earnTasks.filter((task) => matchEarnFilter(task, 'feedback')).length,
    bug: earnTasks.filter((task) => matchEarnFilter(task, 'bug')).length,
  };

  const tasks = board?.tasks ?? [];
  const allDailyTasks = tasks.filter((task) => task.taskType === 'daily');
  const dailyTasks = tasks.filter((task) => task.taskType === 'daily' && !task.claimed);
  const weeklyTasks = tasks.filter((task) => task.taskType === 'weekly' && !task.claimed);
  const specialTasks = tasks.filter((task) => task.taskType === 'special' && !task.claimed);
  const completedTasks = tasks.filter((task) => task.claimed);

  const sectionProgress = (type: TaskType) => {
    const all = tasks.filter((task) => task.taskType === type);
    const done = all.filter((task) => task.claimed).length;
    return { done, total: all.length, ratio: all.length === 0 ? 0 : done / all.length };
  };
  const dailyProgress = sectionProgress('daily');
  const weeklyProgress = sectionProgress('weekly');

  return (
    <Screen scroll>
      <BackHeader
        title={t('tasks.title')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            disabled={refreshing}
            onPress={() => {
              void load('refresh');
              void loadEarn('refresh');
            }}
            style={({ pressed }) => [
              {
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed || refreshing ? { opacity: 0.6 } : null,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={19} color={colors.textSecondary} />
            )}
          </Pressable>
        }
      />
      <AppText
        variant="caption"
        color={colors.textSecondary}
        style={{ marginTop: -spacing.sm, marginBottom: spacing.md }}
      >
        {t('tasks.subtitle')}
      </AppText>

      {error ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
        </View>
      ) : null}

      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice
            tone={notice.tone === 'error' ? 'error' : notice.tone === 'info' ? 'info' : 'success'}
            message={t(notice.message, notice.params)}
          />
        </View>
      ) : null}

      {earnOn && earnError ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
          <Notice tone="error" message={t(earnError)} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void loadEarn('initial')} />
        </View>
      ) : null}

      {earnOn && earnBoard ? (
        <View style={{ gap: spacing.lg, marginBottom: spacing.xl }}>
          <EarnHero board={earnBoard} />

          <EarnPolicyNotice />

          {earnBoard.campaigns.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              {earnBoard.campaigns.map((campaign) => (
                <View
                  key={campaign.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    borderRadius: radius.md,
                    backgroundColor: colors.accentSoft,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  }}
                >
                  <Ionicons name="megaphone-outline" size={15} color={colors.accent} />
                  <AppText variant="small" color={colors.accent} style={{ flex: 1 }} numberOfLines={2}>
                    {earnLocalized(campaign.name, language, campaign.code)}
                  </AppText>
                  {campaign.endsAt ? (
                    <AppText variant="small" color={colors.accent}>
                      {new Date(campaign.endsAt).toLocaleDateString(locale)}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="sparkles-outline" size={17} color={colors.coin} />
              <AppText variant="title" style={{ flex: 1 }}>
                {t('tasks.earn.tasksTitle')}
              </AppText>
              <Badge label={String(earnTasks.length)} tone="neutral" />
            </View>
            <EarnFilters value={earnFilter} onChange={setEarnFilter} counts={earnFilterCounts} />
          </View>

          <View style={{ gap: spacing.sm }}>
            {filteredEarnTasks.map((task) => (
              <EarnTaskCard
                key={task.id}
                task={task}
                claiming={claimingEarnId === task.id}
                onOpen={() => router.push(`/task/${task.id}`)}
                onClaim={() => void handleClaimEarn(task)}
              />
            ))}
            {filteredEarnTasks.length === 0 ? (
              <Card>
                <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md }}>
                  <Ionicons name="checkmark-done-outline" size={22} color={colors.success} />
                  <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                    {t('tasks.earn.emptyFilter')}
                  </AppText>
                </View>
              </Card>
            ) : null}
          </View>

          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="time-outline" size={17} color={colors.muted} />
              <AppText variant="title">{t('tasks.earn.history.title')}</AppText>
            </View>
            <EarnHistoryList entries={earnBoard.history} limit={8} />
          </View>
        </View>
      ) : earnOn && earnLoading ? (
        <View style={{ gap: spacing.md, marginBottom: spacing.xl }}>
          <View style={{ height: 168, borderRadius: radius.xl, backgroundColor: colors.surface }} />
          {[0, 1].map((slot) => (
            <View key={slot} style={{ height: 118, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          ))}
        </View>
      ) : null}

      {board ? (
        <>
          {/* Günlük pano: legacy anahtarı kapalıyken de görünür (yeni tasarım). */}
          <View style={{ marginBottom: spacing.lg }}>
            <DailyTaskBoard
              tasks={allDailyTasks}
              serverNow={board.serverNow}
              endsAt={board.dailyEndsAt}
              claimingId={claimingId}
              onClaim={(task) => void handleClaim(task)}
              onGo={handleGo}
            />
          </View>

          {legacyOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showLegacy }}
            onPress={() => setShowLegacy((current) => !current)}
            style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
          >
            <Card style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="flame-outline" size={18} color={colors.coin} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="heading">{t('tasks.legacyTitle')}</AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('tasks.legacySubtitle', {
                      count: board.tasks.filter((task) => !task.claimed).length,
                    })}
                  </AppText>
                </View>
                <Ionicons
                  name={showLegacy ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.muted}
                />
              </View>
            </Card>
          </Pressable>
          ) : null}

          {legacyOn && showLegacy ? (
            <>
          <LinearGradient
            colors={[colors.primary, '#3B2F1E']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: radius.xl,
              padding: spacing.xl,
              gap: spacing.md,
              overflow: 'hidden',
            }}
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
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                start: -40,
                bottom: -70,
                width: 140,
                height: 140,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.05)',
              }}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: radius.sm,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="trophy" size={16} color={colors.coin} />
              </View>
              <AppText variant="caption" color="rgba(255,255,255,0.72)">
                {t('tasks.totalEarned')}
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <AppText variant="display" color={colors.onPrimary} style={{ fontSize: 40, fontWeight: '700' }}>
                {formatNumberValue(board.totalEarned, locale)}
              </AppText>
              <AppText variant="caption" color={colors.coin}>
                {t('wallet.coinUnit')}
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View
                style={{
                  flex: 1,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  gap: 2,
                }}
              >
                <AppText variant="small" color="rgba(255,255,255,0.6)">
                  {t('wallet.bonus')}
                </AppText>
                <AppText variant="heading" color={colors.coin}>
                  {formatNumberValue(board.wallet.bonusCoins, locale)}
                </AppText>
              </View>
              <View
                style={{
                  flex: 1,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  gap: 2,
                }}
              >
                <AppText variant="small" color="rgba(255,255,255,0.6)">
                  {t('wallet.totalBalance')}
                </AppText>
                <AppText variant="heading" color={colors.onPrimary}>
                  {formatNumberValue(board.wallet.totalCoins, locale)}
                </AppText>
              </View>
            </View>

            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              {[
                { key: 'daily', label: t('tasks.daily'), icon: 'sunny-outline' as IconName, tone: colors.coin, progress: dailyProgress, endsAt: board.dailyEndsAt },
                { key: 'weekly', label: t('tasks.weekly'), icon: 'calendar-outline' as IconName, tone: colors.success, progress: weeklyProgress, endsAt: board.weeklyEndsAt },
              ].map((row) => (
                <View key={row.key} style={{ gap: 5 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name={row.icon} size={13} color={row.tone} />
                    <AppText variant="small" color="rgba(255,255,255,0.78)" style={{ flex: 1 }}>
                      {row.label} · {row.progress.done}/{row.progress.total}
                    </AppText>
                    <BoardCountdown serverNow={board.serverNow} endsAt={row.endsAt} />
                  </View>
                  <View
                    style={{
                      height: 5,
                      borderRadius: radius.full,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.round(row.progress.ratio * 100)}%`,
                        height: '100%',
                        borderRadius: radius.full,
                        backgroundColor: row.tone,
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </LinearGradient>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              backgroundColor: colors.coinSoft,
              borderRadius: radius.md,
              padding: spacing.md,
              marginTop: spacing.md,
            }}
          >
            <Ionicons name="information-circle" size={17} color={colors.coin} style={{ marginTop: 1 }} />
            <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
              {t('tasks.coinNote')}
            </AppText>
          </View>

          {notifications.length > 0 ? (
            <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Ionicons name="notifications-outline" size={17} color={colors.textSecondary} />
                  <AppText variant="heading">{t('tasks.notifications')}</AppText>
                  {unread > 0 ? <Badge label={String(unread)} tone="accent" /> : null}
                </View>
                {unread > 0 ? (
                  <Pressable accessibilityRole="button" onPress={() => void handleMarkRead()} disabled={markingRead} hitSlop={8}>
                    <AppText variant="small" color={colors.accent}>
                      {t('tasks.markRead')}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
              {notifications.slice(0, 3).map((row, index) => {
                const payloadTitle = localizedText(
                  (row.payload as { title?: Record<string, string> }).title,
                  language,
                  ''
                );
                return (
                  <View
                    key={row.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingVertical: spacing.sm,
                      borderTopWidth: index === 0 ? 1 : 0,
                      borderBottomWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: row.readAt ? colors.borderStrong : colors.accent,
                      }}
                    />
                    <AppText variant="small" style={{ flex: 1 }}>
                      {payloadTitle || t(NOTIFICATION_KEYS[row.kind])}
                    </AppText>
                  </View>
                );
              })}
            </Card>
          ) : null}

          <View style={{ gap: spacing.lg, marginTop: spacing.lg }}>
            {dailyTasks.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeading
                  icon={SECTION_META.daily.icon}
                  tone={colors[SECTION_META.daily.tone]}
                  label={t(SECTION_META.daily.titleKey)}
                  count={dailyTasks.length}
                />
                {dailyTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    language={language}
                    claiming={claimingId === task.id}
                    onClaim={() => void handleClaim(task)}
                    onGo={() => handleGo(task)}
                  />
                ))}
              </View>
            ) : null}

            {weeklyTasks.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeading
                  icon={SECTION_META.weekly.icon}
                  tone={colors[SECTION_META.weekly.tone]}
                  label={t(SECTION_META.weekly.titleKey)}
                  count={weeklyTasks.length}
                />
                {weeklyTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    language={language}
                    claiming={claimingId === task.id}
                    onClaim={() => void handleClaim(task)}
                    onGo={() => handleGo(task)}
                  />
                ))}
              </View>
            ) : null}

            {specialTasks.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeading
                  icon={SECTION_META.special.icon}
                  tone={colors[SECTION_META.special.tone]}
                  label={t(SECTION_META.special.titleKey)}
                  count={specialTasks.length}
                />
                {specialTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    language={language}
                    claiming={claimingId === task.id}
                    onClaim={() => void handleClaim(task)}
                    onGo={() => handleGo(task)}
                  />
                ))}
              </View>
            ) : null}

            {tasks.length === 0 ? (
              <Card>
                <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md }}>
                  <AppText variant="heading">{t('tasks.noTasks')}</AppText>
                </View>
              </Card>
            ) : null}

            {completedTasks.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeading
                  icon="checkmark-done-outline"
                  tone={colors.success}
                  label={t('tasks.completed')}
                  count={completedTasks.length}
                />
                {completedTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    language={language}
                    claiming={false}
                    onClaim={() => undefined}
                    onGo={() => handleGo(task)}
                  />
                ))}
              </View>
            ) : null}
          </View>

          {inviteOn ? (
          <LinearGradient
            colors={[colors.accentSoft, colors.surface]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              marginTop: spacing.xl,
              gap: spacing.md,
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: radius.md,
                  backgroundColor: colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="people-outline" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading">{t('tasks.inviteTitle')}</AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  {t('tasks.inviteSubtitle')}
                </AppText>
              </View>
            </View>
            <Button label={t('tasks.inviteOpen')} onPress={() => router.push('/invite')} />
          </LinearGradient>
          ) : null}

          <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="time-outline" size={17} color={colors.muted} />
              <AppText variant="title">{t('tasks.historyTitle')}</AppText>
            </View>
            <Card style={{ paddingVertical: spacing.sm }}>
              {board.history.length > 0 ? (
                board.history.map((entry, index) => (
                  <View
                    key={entry.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: spacing.sm,
                      paddingVertical: spacing.md,
                      borderBottomWidth: index === board.history.length - 1 ? 0 : 1,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: radius.sm,
                        backgroundColor: colors.coinSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="gift-outline" size={16} color={colors.coin} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="caption" style={{ fontWeight: '600' }}>
                        {localizedText(entry.title, language, entry.taskCode)}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {t('wallet.entry.taskReward')}
                        {entry.ledgerId ? ` · ${t('tasks.ledger')} #${entry.ledgerId.slice(0, 8)}` : ''}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <AppText variant="heading" color={colors.success}>
                        +{formatNumberValue(entry.coins, locale)}
                      </AppText>
                    </View>
                  </View>
                ))
              ) : (
                <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
                  <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                    {t('tasks.historyEmpty')}
                  </AppText>
                </View>
              )}
            </Card>
          </View>

          <View style={{ height: spacing.xxl }} />
            </>
          ) : null}
        </>
      ) : (
        <View style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
          <AppText variant="caption" color={colors.muted}>
            {t('common.loading')}
          </AppText>
        </View>
      )}
    </Screen>
  );
}
