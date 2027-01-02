import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useI18n, type TranslationKey } from '@/i18n';
import { AppText, Avatar, BackHeader, Badge, Button, Card, Input, Notice, Screen } from '@/features/agency/shell';
import {
  ChipRail,
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  InlineActions,
  LoadingBlock,
  PillButton,
  SectionHeader,
} from '@/features/agency/ui';
import { AGENCY, colors, spacing } from '@/features/agency/palette';
import { dateLabel, dateTimeLabel, isIsoDate, numberLabel } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { personName } from '@/features/agency/commandBits';
import {
  createAgencyTask,
  fetchAgencyMembersLive,
  fetchAgencyMyTasks,
  fetchAgencyTaskBoard,
  updateAgencyTask,
  warnAgencyTask,
  type AgencyTask,
  type AgencyTaskMetric,
  type AgencyTaskPeriod,
  type AgencyTaskProgressRow,
  type AgencyTaskState,
} from '@/features/agency/command';
import { DataError } from '@/services/dataErrors';

const METRICS: AgencyTaskMetric[] = [
  'live_minutes',
  'package_sales',
  'calls',
  'minutes',
  'messages',
  'coins_spent',
  'earnings',
  'active_days',
];
const PERIODS: AgencyTaskPeriod[] = ['daily', 'weekly', 'monthly', 'custom'];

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

const PERIOD_LABEL: Record<AgencyTaskPeriod, TranslationKey> = {
  daily: 'agency.command.period.daily',
  weekly: 'agency.command.period.weekly',
  monthly: 'agency.command.period.monthly',
  custom: 'agency.command.period.custom',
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

/**
 * Günlük toplu görev şablonları: tüm ekibe (assignee null) tek dokunuşla
 * günlük görev verir. Metrikler sunucuda aynen hesaplanır (live_minutes:
 * canlı yayın dakikası, package_sales: görüşme içi ödenmiş coin paketi satışı,
 * calls: tamamlanan görüşme sayısı, minutes: görüşme dakikası, messages: mesaj).
 */
interface TaskPreset {
  key: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  metric: AgencyTaskMetric;
  target: number;
}

const PRESETS: TaskPreset[] = [
  { key: 'live6h', titleKey: 'agency.command.preset.live6h', descKey: 'agency.command.preset.live6hDesc', metric: 'live_minutes', target: 360 },
  { key: 'package3', titleKey: 'agency.command.preset.package3', descKey: 'agency.command.preset.package3Desc', metric: 'package_sales', target: 3 },
  { key: 'calls10', titleKey: 'agency.command.preset.calls10', descKey: 'agency.command.preset.calls10Desc', metric: 'calls', target: 10 },
  { key: 'minutes120', titleKey: 'agency.command.preset.minutes120', descKey: 'agency.command.preset.minutes120Desc', metric: 'minutes', target: 120 },
  { key: 'messages100', titleKey: 'agency.command.preset.messages100', descKey: 'agency.command.preset.messages100Desc', metric: 'messages', target: 100 },
];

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

/** Yatay ilerleme çubuğu: yüzde sunucudan gelir, 0-100 aralığına kıstırılır. */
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

/**
 * Ajans görevleri ekranı.
 *
 * Yönetici (owner/admin/manager) hedef belirler: metrik (görüşme dakikası,
 * mesaj, harcanan coin, kazanılan coin, aktif gün, yayın dakikası), hedef
 * değer, dönem (günlük/haftalık/aylık/özel bitiş) ve atama (tüm aktif üyeler
 * veya tek kişi). Sunucu (`agency_task_board`) her üye için değeri hesaplayıp
 * uyan/uymayan durumunu döndürür; uymayan herkese veya tek kişiye tek
 * dokunuşla "görevini yerine getir" bildirimi gönderilir (6 saatte bir).
 * Yönetici olmayan üyeler yalnızca kendilerine düşen "Görevlerim" listesini görür.
 */
export default function AgencyTasksScreen() {
  return (
    <FeatureGuard feature="agency.tasks" fallback="/agency">
      <AgencyTasksScreenInner />
    </FeatureGuard>
  );
}

function AgencyTasksScreenInner() {
  const { t, locale } = useI18n();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, capabilities } = useAgencyContext(params.agencyId ?? null);

  const boardLoader = useCallback(
    () => (agencyId ? fetchAgencyTaskBoard(agencyId) : Promise.resolve(null)),
    [agencyId]
  );
  const board = useAgencyResource(boardLoader);

  const myLoader = useCallback(() => fetchAgencyMyTasks(), []);
  const myTasks = useAgencyResource(myLoader);

  const membersLoader = useCallback(
    () => (agencyId ? fetchAgencyMembersLive(agencyId).catch(() => []) : Promise.resolve([])),
    [agencyId]
  );
  const members = useAgencyResource(membersLoader);

  // Form durumu
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [metric, setMetric] = useState<AgencyTaskMetric>('minutes');
  const [targetText, setTargetText] = useState('');
  const [period, setPeriod] = useState<AgencyTaskPeriod>('weekly');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [customEnd, setCustomEnd] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const canManage = board.data?.can_manage ?? capabilities.manageCreators;
  const tasks = board.data?.tasks ?? [];
  const myRows = myTasks.data ?? [];
  const memberRows = useMemo(() => members.data ?? [], [members.data]);

  const errorText = (caught: unknown) =>
    t(
      caught instanceof DataError
        ? (caught.messageKey as TranslationKey)
        : 'agency.command.errors.generic'
    );

  const reloadAll = async () => {
    await Promise.all([board.reload(), myTasks.reload()]);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setMetric('minutes');
    setTargetText('');
    setPeriod('weekly');
    setAssignee(null);
    setCustomEnd('');
    setFormError(null);
  };

  /** Şablon çipi: günlük toplu görevi form alanlarına doldurur. */
  const applyPreset = (preset: TaskPreset) => {
    setTitle(t(preset.titleKey));
    setDescription(t(preset.descKey));
    setMetric(preset.metric);
    setTargetText(String(preset.target));
    setPeriod('daily');
    setAssignee(null);
    setCustomEnd('');
    setFormError(null);
  };

  const submit = async () => {
    if (!agencyId || saving) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2 || cleanTitle.length > 120) {
      setFormError(t('agency.command.errors.title'));
      return;
    }
    const target = Number(targetText.replace(/[^\d]/g, ''));
    if (!Number.isFinite(target) || target <= 0) {
      setFormError(t('agency.command.errors.target'));
      return;
    }
    if (period === 'custom') {
      if (!isIsoDate(customEnd)) {
        setFormError(t('agency.command.errors.window'));
        return;
      }
    }
    setSaving(true);
    setFormError(null);
    setFailure(null);
    setNotice(null);
    try {
      await createAgencyTask(agencyId, {
        title: cleanTitle,
        description: description.trim() || null,
        metric,
        target_value: Math.round(target),
        period,
        assignee_user_id: assignee,
        ends_at: period === 'custom' ? `${customEnd}T23:59:59.000Z` : null,
      });
      setNotice(t('agency.command.taskCreated'));
      resetForm();
      setFormOpen(false);
      await reloadAll();
    } catch (caught) {
      setFormError(errorText(caught));
    } finally {
      setSaving(false);
    }
  };

  const warn = async (taskId: string, userId: string | null) => {
    const key = `${taskId}:${userId ?? 'all'}`;
    if (busy) return;
    setBusy(key);
    setFailure(null);
    setNotice(null);
    try {
      const result = await warnAgencyTask(taskId, userId);
      setNotice(
        result.sent > 0
          ? t('agency.command.taskWarned', { count: result.sent, skipped: result.skipped })
          : t('agency.command.taskWarnedNone')
      );
      await reloadAll();
    } catch (caught) {
      setFailure(errorText(caught));
    } finally {
      setBusy(null);
    }
  };

  const changeStatus = async (task: AgencyTask, action: 'archive' | 'delete') => {
    if (busy) return;
    const run = async () => {
      setBusy(`${task.id}:${action}`);
      setFailure(null);
      setNotice(null);
      try {
        await updateAgencyTask(task.id, action);
        setNotice(t(action === 'archive' ? 'agency.command.taskArchived' : 'agency.command.taskDeleted'));
        await reloadAll();
      } catch (caught) {
        setFailure(errorText(caught));
      } finally {
        setBusy(null);
      }
    };
    if (action === 'delete') {
      Alert.alert(t('agency.command.taskDelete'), task.title, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('agency.command.taskDelete'), style: 'destructive', onPress: () => void run() },
      ]);
      return;
    }
    await run();
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.command.tasksTitle')} subtitle={t('agency.command.tasksSubtitle')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {failure ? <Notice tone="error" message={failure} /> : null}

        {!agencyId ? <EmptyState icon="business-outline" title={t('agencyJoin.noAgency')} /> : null}

        {/* ------------------------------- Yönetici görünümü ------------------------------- */}
        {agencyId && canManage ? (
          <>
            {formOpen ? (
              <Card style={{ gap: spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="heading" style={{ flex: 1 }}>
                    {t('agency.command.newTask')}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('agency.command.close')}
                    hitSlop={10}
                    onPress={() => {
                      setFormOpen(false);
                      resetForm();
                    }}
                  >
                    <Ionicons name="close" size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>

                {/* Hazır şablonlar: günlük toplu görev tek dokunuşla dolar. */}
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.command.presetTitle')}
                  </AppText>
                  <ChipRail>
                    {PRESETS.map((preset) => (
                      <ChoiceChip
                        key={preset.key}
                        icon={METRIC_ICON[preset.metric]}
                        label={t(preset.titleKey)}
                        active={metric === preset.metric && targetText === String(preset.target)}
                        onPress={() => applyPreset(preset)}
                      />
                    ))}
                  </ChipRail>
                </View>

                <Input
                  label={t('agency.command.taskTitleLabel')}
                  value={title}
                  onChangeText={(value) => {
                    setTitle(value);
                    setFormError(null);
                  }}
                  placeholder={t('agency.command.taskTitlePlaceholder')}
                  maxLength={120}
                />
                <Input
                  label={t('agency.command.taskDescription')}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  maxLength={500}
                  style={{ height: 76, paddingTop: spacing.md, textAlignVertical: 'top' }}
                />

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.command.taskMetric')}
                  </AppText>
                  <ChipRail>
                    {METRICS.map((item) => (
                      <ChoiceChip
                        key={item}
                        icon={METRIC_ICON[item]}
                        label={t(METRIC_LABEL[item])}
                        active={metric === item}
                        onPress={() => setMetric(item)}
                      />
                    ))}
                  </ChipRail>
                </View>

                <Input
                  label={t('agency.command.taskTarget')}
                  value={targetText}
                  onChangeText={(value) => {
                    setTargetText(value.replace(/[^\d]/g, ''));
                    setFormError(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={9}
                  placeholder="100"
                />

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.command.taskPeriod')}
                  </AppText>
                  <ChipRail>
                    {PERIODS.map((item) => (
                      <ChoiceChip
                        key={item}
                        label={t(PERIOD_LABEL[item])}
                        active={period === item}
                        onPress={() => setPeriod(item)}
                      />
                    ))}
                  </ChipRail>
                </View>

                {period === 'custom' ? (
                  <Input
                    label={t('agency.command.taskCustomEnd')}
                    value={customEnd}
                    onChangeText={(value) => {
                      setCustomEnd(value.trim());
                      setFormError(null);
                    }}
                    placeholder="2026-12-31"
                    autoCapitalize="none"
                    maxLength={10}
                  />
                ) : null}

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.command.taskAssignee')}
                  </AppText>
                  <ChipRail>
                    <ChoiceChip
                      label={t('agency.command.taskAllMembers')}
                      active={assignee === null}
                      onPress={() => setAssignee(null)}
                    />
                    {memberRows.map((member) => {
                      const name = personName(member.first_name, member.last_name, member.username);
                      return (
                        <ChoiceChip
                          key={member.user_id}
                          label={name}
                          active={assignee === member.user_id}
                          onPress={() => setAssignee(member.user_id)}
                        />
                      );
                    })}
                  </ChipRail>
                </View>

                {formError ? (
                  <AppText variant="caption" color={colors.danger}>
                    {formError}
                  </AppText>
                ) : null}

                <Button
                  label={t('agency.command.taskCreate')}
                  onPress={() => void submit()}
                  loading={saving}
                  disabled={saving}
                />
              </Card>
            ) : (
              <Button
                label={t('agency.command.newTask')}
                variant="secondary"
                onPress={() => setFormOpen(true)}
              />
            )}

            {board.error ? <ErrorBlock message={t(board.error)} onRetry={() => void board.reload()} /> : null}
            {board.loading && !board.data ? <LoadingBlock /> : null}
            {board.data && !board.loading && tasks.length === 0 ? (
              <EmptyState icon="checkmark-done-outline" title={t('agency.command.taskEmpty')} />
            ) : null}

            {tasks.map((task) => {
              const warnAllKey = `${task.id}:all`;
              return (
                <Card key={task.id} style={{ gap: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        backgroundColor: colors.accentSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name={METRIC_ICON[task.metric]} size={18} color={colors.accent} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="heading" numberOfLines={2}>
                        {task.title}
                      </AppText>
                      {task.description ? (
                        <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 18 }}>
                          {task.description}
                        </AppText>
                      ) : null}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                    <Badge tone="accent" label={t(METRIC_LABEL[task.metric])} />
                    <Badge tone="neutral" label={t(PERIOD_LABEL[task.period])} />
                    <Badge
                      tone="neutral"
                      label={`${t('agency.command.taskTarget')}: ${numberLabel(task.target_value, locale)}`}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }}>
                        {t('agency.command.taskCompliance', {
                          percent: numberLabel(task.compliance_percent, locale),
                        })}
                      </AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.command.taskAssignedCount', { count: numberLabel(task.assigned, locale) })}
                      </AppText>
                    </View>
                    <ProgressBar percent={task.compliance_percent} tone={colors.accent} />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 4 }}>
                      {task.done_count > 0 ? (
                        <Badge tone="success" label={`${t('agency.command.taskStateDone')} · ${task.done_count}`} />
                      ) : null}
                      {task.on_track_count > 0 ? (
                        <Badge tone="accent" label={`${t('agency.command.taskStateOnTrack')} · ${task.on_track_count}`} />
                      ) : null}
                      {task.at_risk_count > 0 ? (
                        <Badge tone="warning" label={`${t('agency.command.taskStateAtRisk')} · ${task.at_risk_count}`} />
                      ) : null}
                      {task.failed_count > 0 ? (
                        <Badge tone="danger" label={`${t('agency.command.taskStateFailed')} · ${task.failed_count}`} />
                      ) : null}
                    </View>
                    {task.window_end ? (
                      <AppText variant="small" color={colors.muted}>
                        {t('agency.command.taskEndsAt', { at: dateLabel(task.window_end, locale) })}
                      </AppText>
                    ) : null}
                  </View>

                  {/* Üye bazlı durum: uyanlar yeşil, uymayanlar turuncu/kırmızı çizilir. */}
                  <View style={{ gap: spacing.sm }}>
                    {task.rows.map((row) => (
                      <TaskRow
                        key={row.user_id}
                        row={row}
                        locale={locale}
                        warnLabel={t('agency.command.taskWarn')}
                        warnBusy={busy === `${task.id}:${row.user_id}`}
                        warnDisabled={busy !== null}
                        onWarn={() => void warn(task.id, row.user_id)}
                      />
                    ))}
                  </View>

                  <InlineActions>
                    <PillButton
                      label={t('agency.command.taskWarnAll')}
                      icon="notifications-outline"
                      tone="warning"
                      loading={busy === warnAllKey}
                      disabled={busy !== null && busy !== warnAllKey}
                      onPress={() => void warn(task.id, null)}
                    />
                    <PillButton
                      label={t('agency.command.taskArchive')}
                      icon="archive-outline"
                      tone="neutral"
                      disabled={busy !== null}
                      onPress={() => void changeStatus(task, 'archive')}
                    />
                    <PillButton
                      label={t('agency.command.taskDelete')}
                      icon="trash-outline"
                      tone="danger"
                      disabled={busy !== null}
                      onPress={() => void changeStatus(task, 'delete')}
                    />
                  </InlineActions>
                </Card>
              );
            })}
          </>
        ) : null}

        {/* ------------------------------- Üye görünümü ------------------------------- */}
        {!canManage ? (
          <>
            <SectionHeader icon="checkmark-done-outline" title={t('agency.command.myTasksTitle')} />
            {myTasks.error ? (
              <ErrorBlock message={t(myTasks.error)} onRetry={() => void myTasks.reload()} />
            ) : null}
            {myTasks.loading && !myTasks.data ? <LoadingBlock /> : null}
            {myTasks.data && !myTasks.loading && myRows.length === 0 ? (
              <EmptyState icon="checkmark-done-outline" title={t('agency.command.taskMyEmpty')} />
            ) : null}
            {myRows.map((item) => (
              <Card key={item.task_id} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={METRIC_ICON[item.metric]} size={17} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="heading" numberOfLines={2}>
                      {item.title}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {item.agency_name}
                    </AppText>
                  </View>
                  <Badge tone={stateTone(item.state)} label={t(stateKey(item.state))} />
                </View>
                {item.description ? (
                  <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 18 }}>
                    {item.description}
                  </AppText>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <Badge tone="accent" label={t(METRIC_LABEL[item.metric])} />
                  <Badge tone="neutral" label={t(PERIOD_LABEL[item.period])} />
                </View>
                <View style={{ gap: 4 }}>
                  <AppText variant="caption" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                    {t('agency.command.taskProgress', {
                      value: numberLabel(item.my_value, locale),
                      target: numberLabel(item.target_value, locale),
                    })}{' '}
                    · {t('agency.command.taskCompliance', { percent: numberLabel(item.percent, locale) })}
                  </AppText>
                  <ProgressBar percent={item.percent} tone={stateColor(item.state)} />
                </View>
                {item.window_end ? (
                  <AppText variant="small" color={colors.muted}>
                    {t('agency.command.taskEndsAt', { at: dateLabel(item.window_end, locale) })}
                  </AppText>
                ) : null}
                {item.last_warned_at ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      padding: spacing.sm,
                      borderRadius: 10,
                      backgroundColor: colors.warningSoft,
                    }}
                  >
                    <Ionicons name="warning-outline" size={14} color={colors.warning} />
                    <AppText variant="small" color={AGENCY.ink.warning} style={{ flex: 1 }}>
                      {t('agency.command.taskLastWarned', { at: dateTimeLabel(item.last_warned_at, locale) })}
                    </AppText>
                  </View>
                ) : null}
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

function TaskRow({
  row,
  locale,
  warnLabel,
  warnBusy,
  warnDisabled,
  onWarn,
}: {
  row: AgencyTaskProgressRow;
  locale: string;
  warnLabel: string;
  warnBusy: boolean;
  warnDisabled: boolean;
  onWarn: () => void;
}) {
  const { t } = useI18n();
  const name = personName(row.first_name, row.last_name, row.username);
  const struggling = row.state === 'at_risk' || row.state === 'failed';
  return (
    <View
      style={{
        gap: 6,
        padding: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: 12,
        backgroundColor: colors.surfaceStrong,
        borderWidth: 1,
        borderColor: struggling ? 'rgba(255,162,58,0.3)' : 'rgba(255,255,255,0.05)',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View>
          <Avatar uri={row.avatar_url} name={name} userId={row.user_id} size={30} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
            {name}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>
            {t('agency.command.taskProgress', {
              value: numberLabel(row.value, locale),
              target: numberLabel(row.target_value, locale),
            })}{' '}
            · {numberLabel(row.percent, locale)}%
          </AppText>
        </View>
        <Badge tone={stateTone(row.state)} label={t(stateKey(row.state))} />
      </View>
      <ProgressBar percent={row.percent} tone={stateColor(row.state)} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          {row.last_warned_at ? (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {t('agency.command.taskLastWarned', { at: dateTimeLabel(row.last_warned_at, locale) })}
            </AppText>
          ) : null}
        </View>
        {struggling ? (
          <PillButton
            label={warnLabel}
            icon="notifications-outline"
            tone="warning"
            loading={warnBusy}
            disabled={warnDisabled}
            onPress={onWarn}
          />
        ) : null}
      </View>
    </View>
  );
}
