import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type AdminTask, type Paged, type TaskRewardRow, type TaskStats } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtNumber, fmtPercentBps, isoDaysAgo } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { TASK_TYPE_OPTIONS, taskType } from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  SectionTitle,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

const RANGES = [
  { value: '7', label: '7 gün' },
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
];

const CONDITION_OPTIONS = [
  { value: 'login_day', label: 'Günlük giriş' },
  { value: 'login_days', label: 'Toplam giriş günü' },
  { value: 'login_streak', label: 'Giriş serisi' },
  { value: 'profile_complete', label: 'Profil tamamlama' },
  { value: 'email_verified', label: 'E-posta doğrulama' },
  { value: 'first_call', label: 'İlk görüşme' },
  { value: 'profile_views', label: 'Keşfet görüntüleme' },
  { value: 'invite_verified', label: 'Davet' },
];

const SEGMENT_OPTIONS = [
  { value: 'all', label: 'Herkes' },
  { value: 'new_users', label: 'Yeni kullanıcı' },
  { value: 'has_call', label: 'Görüşme yapan' },
  { value: 'no_purchase', label: 'Satın almamış' },
];

export default function AdminTasksScreen() {
  const [range, setRange] = useState('30');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [offset, setOffset] = useState(0);
  const [rewardsFor, setRewardsFor] = useState<AdminTask | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ task: AdminTask; archive: boolean } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTask, setEditorTask] = useState<AdminTask | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const { has } = useAdmin();

  const stats = useAdminQuery(
    useCallback(
      () =>
        adminRpc<TaskStats>('admin_task_stats', {
          p_from: isoDaysAgo(Number(range)),
          p_to: new Date().toISOString(),
        }),
      [range]
    )
  );
  const list = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<AdminTask>>('admin_list_tasks', {
          p_search: debounced || null,
          p_type: type || null,
          p_include_archived: true,
          p_limit: 25,
          p_offset: offset,
        }),
      [debounced, type, offset]
    )
  );

  const runArchive = async () => {
    if (!archiveTarget) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_archive_task', {
        p_task_id: archiveTarget.task.id,
        p_archive: archiveTarget.archive,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setArchiveTarget(null);
      setReason('');
      list.reload();
      stats.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('tasks.view')) return <InfoBanner>Görevler için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Görevler ve Ödüller" subtitle="Günlük/haftalık görevler ve dağıtılan coin" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        <ChipBar options={RANGES} value={range} onChange={setRange} />
        {stats.data ? (
          <StatGrid>
            <StatTile label="Tamamlama" value={fmtNumber(stats.data.totals.completions)} />
            <StatTile label="Dağıtılan coin" value={fmtCoins(stats.data.totals.coins_distributed)} tone="accent" />
            <StatTile label="Tekil kullanıcı" value={fmtNumber(stats.data.totals.unique_users)} />
            <StatTile label="Ortalama / kullanıcı" value={fmtCoins(stats.data.totals.avg_coins_per_user)} />
            <StatTile label="Tamamlama oranı" value={fmtPercentBps(stats.data.totals.completion_rate)} />
            <StatTile label="Şüpheli ödül" value={fmtNumber(stats.data.totals.suspicious_rewards)} tone={stats.data.totals.suspicious_rewards > 0 ? 'danger' : 'default'} />
          </StatGrid>
        ) : stats.loading ? (
          <LoadingBlock />
        ) : null}

        <SectionTitle
          right={
            has('tasks.manage') ? (
              <ActionPill
                label="Yeni görev"
                icon="add-circle"
                onPress={() => {
                  setEditorTask(null);
                  setEditorOpen(true);
                }}
              />
            ) : null
          }
        >
          Görevler
        </SectionTitle>
        <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Görev adı veya kodu" />
        <ChipBar
          options={[{ value: '', label: 'Tüm türler' }, ...TASK_TYPE_OPTIONS]}
          value={type}
          onChange={(value) => {
            setType(value);
            setOffset(0);
          }}
        />
        {list.loading && !list.data ? <LoadingBlock /> : null}
        {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}
        {list.data && list.data.rows.length === 0 ? <EmptyBlock title="Görev bulunamadı" /> : null}
        {list.data?.rows.map((task) => {
          const meta = taskType(task.task_type);
          const title = task.title?.tr ?? Object.values(task.title ?? {})[0] ?? task.code;
          return (
            <SectionCard
              key={task.id}
              title={title}
              subtitle={`${task.code} · ${meta.label} · hedef ${fmtNumber(task.target_count)}`}
              right={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <StatusBadge label={task.archived_at ? 'Arşiv' : task.active ? 'Aktif' : 'Pasif'} tone={task.archived_at ? 'neutral' : task.active ? 'success' : 'warning'} />
                  <AppText variant="small" color={colors.accent}>+{fmtCoins(task.reward_coins)} coin</AppText>
                </View>
              }
            >
              <AppText variant="small" color={colors.textSecondary}>
                {fmtNumber(task.total_completions)} tamamlama · {fmtCoins(task.total_coins)} coin · bugün {fmtNumber(task.completions_today)}
                {task.flagged_completions > 0 ? ` · ${task.flagged_completions} şüpheli` : ''}
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill label="Ödülleri gör" icon="gift" tone="neutral" onPress={() => setRewardsFor(task)} />
                {has('tasks.manage') ? (
                  <ActionPill
                    label="Düzenle"
                    icon="create"
                    onPress={() => {
                      setEditorTask(task);
                      setEditorOpen(true);
                    }}
                  />
                ) : null}
                {has('tasks.manage') ? (
                  <ActionPill
                    label={task.archived_at ? 'Arşivden çıkar' : 'Arşivle'}
                    icon="archive"
                    tone={task.archived_at ? 'accent' : 'danger'}
                    onPress={() => {
                      setError(null);
                      setReason('');
                      setArchiveTarget({ task, archive: !task.archived_at });
                    }}
                  />
                ) : null}
              </View>
            </SectionCard>
          );
        })}
        {list.data ? <Pager total={list.data.total} limit={list.data.limit} offset={list.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      {rewardsFor ? (
        <RewardsSheet task={rewardsFor} onClose={() => setRewardsFor(null)} />
      ) : null}

      {editorOpen ? (
        <TaskEditor
          key={editorTask?.id ?? 'new'}
          visible
          task={editorTask}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            list.reload();
            stats.reload();
          }}
        />
      ) : null}

      <ReasonSheet
        visible={archiveTarget !== null}
        title={archiveTarget?.archive ? 'Görevi arşivle' : 'Görevi arşivden çıkar'}
        description="Arşivlenen görev kullanıcılara gösterilmez; geçmiş ödüller korunur."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={archiveTarget?.archive}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setArchiveTarget(null);
            setReason('');
          }
        }}
        onConfirm={runArchive}
      />
    </AdminPage>
  );
}

interface TaskDraft {
  code: string;
  type: string;
  condition: string;
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
  target: string;
  reward: string;
  autoClaim: boolean;
  active: boolean;
  startsAt: string;
  endsAt: string;
  segment: string;
  maxClaims: string;
  dailyBudget: string;
  sort: string;
}

function toDateInput(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

function toTaskDraft(task: AdminTask | null): TaskDraft {
  if (!task) {
    return {
      code: '',
      type: 'daily',
      condition: 'login_day',
      titleTr: '',
      titleEn: '',
      descTr: '',
      descEn: '',
      target: '1',
      reward: '10',
      autoClaim: false,
      active: true,
      startsAt: toDateInput(new Date().toISOString()),
      endsAt: '',
      segment: 'all',
      maxClaims: '',
      dailyBudget: '',
      sort: '100',
    };
  }
  return {
    code: task.code,
    type: task.task_type,
    condition: task.condition_type,
    titleTr: task.title?.tr ?? '',
    titleEn: task.title?.en ?? '',
    descTr: task.description?.tr ?? '',
    descEn: task.description?.en ?? '',
    target: String(task.target_count),
    reward: String(task.reward_coins),
    autoClaim: task.auto_claim,
    active: task.active,
    startsAt: toDateInput(task.starts_at),
    endsAt: toDateInput(task.ends_at),
    segment: task.segment,
    maxClaims: task.max_claims_total === null ? '' : String(task.max_claims_total),
    dailyBudget: task.daily_budget_coins === null ? '' : String(task.daily_budget_coins),
    sort: String(task.sort_order),
  };
}

function parseDateInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(`${trimmed}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function TaskEditor({
  visible,
  task,
  onClose,
  onSaved,
}: {
  visible: boolean;
  task: AdminTask | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>(() => toTaskDraft(task));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setDraft(toTaskDraft(task));
    setReason('');
    setError(null);
  };

  const save = async () => {
    const target = Number.parseInt(draft.target, 10);
    const reward = Number.parseInt(draft.reward, 10);
    const sort = Number.parseInt(draft.sort, 10);
    const maxClaims = draft.maxClaims.trim() ? Number.parseInt(draft.maxClaims, 10) : null;
    const dailyBudget = draft.dailyBudget.trim() ? Number.parseInt(draft.dailyBudget, 10) : null;
    const startsAt = parseDateInput(draft.startsAt);
    const endsAt = parseDateInput(draft.endsAt);

    if (!/^[a-z0-9_]{3,40}$/.test(draft.code.trim().toLowerCase())) {
      setError('Kod 3-40 karakter, küçük harf/rakam/alt çizgi olmalı.');
      return;
    }
    if (!draft.titleEn.trim()) {
      setError('İngilizce başlık zorunlu.');
      return;
    }
    if (!Number.isFinite(target) || target < 1 || target > 100) {
      setError('Hedef 1-100 arasında olmalı.');
      return;
    }
    if (!Number.isFinite(reward) || reward < 1) {
      setError('Ödül geçerli bir coin değeri olmalı.');
      return;
    }
    if (!Number.isFinite(sort)) {
      setError('Sıra geçerli sayı olmalı.');
      return;
    }
    if (maxClaims !== null && (!Number.isFinite(maxClaims) || maxClaims <= 0)) {
      setError('Maksimum talep sayısı geçerli olmalı.');
      return;
    }
    if (dailyBudget !== null && (!Number.isFinite(dailyBudget) || dailyBudget <= 0)) {
      setError('Günlük bütçe geçerli olmalı.');
      return;
    }
    if (!startsAt) {
      setError('Başlangıç tarihi YYYY-AA-GG biçiminde olmalı.');
      return;
    }
    if (draft.endsAt.trim() && !endsAt) {
      setError('Bitiş tarihi YYYY-AA-GG biçiminde olmalı.');
      return;
    }
    if (draft.type === 'special' && !endsAt) {
      setError('Özel görevler için bitiş tarihi zorunlu.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_task', {
        p_id: task?.id ?? null,
        p_code: draft.code.trim().toLowerCase(),
        p_task_type: draft.type,
        p_condition_type: draft.condition,
        p_title: { tr: draft.titleTr.trim() || draft.titleEn.trim(), en: draft.titleEn.trim() },
        p_description: {
          tr: draft.descTr.trim() || draft.descEn.trim(),
          en: draft.descEn.trim() || draft.descTr.trim(),
        },
        p_target_count: target,
        p_reward_coins: reward,
        p_auto_claim: draft.autoClaim,
        p_active: draft.active,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_country_codes: task?.country_codes ?? null,
        p_signup_after: task?.signup_after ?? null,
        p_signup_before: task?.signup_before ?? null,
        p_segment: draft.segment,
        p_max_claims_total: maxClaims,
        p_daily_budget_coins: dailyBudget,
        p_sort_order: sort,
        p_reason: reason.trim(),
      });
      setBusy(false);
      onSaved();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <ReasonSheet
      visible={visible}
      title={task ? 'Görevi düzenle' : 'Yeni görev'}
      description="Görev ilerlemesi ve ödül talepleri sunucu tarafında doğrulanır; aynı dönemde çift ödül verilmez."
      reason={reason}
      onChangeReason={setReason}
      confirmLabel="Kaydet"
      busy={busy}
      error={error}
      confirmDisabled={reason.trim().length < 3}
      onCancel={() => {
        if (!busy) {
          reset();
          onClose();
        }
      }}
      onConfirm={save}
    >
      <Field label="Kod (küçük harf)">
        <TextInput
          value={draft.code}
          onChangeText={(value) => setDraft({ ...draft, code: value.toLowerCase() })}
          editable={!task}
          autoCapitalize="none"
          placeholder="orn: daily_share"
          placeholderTextColor={colors.muted}
          style={[styles.field, task ? { opacity: 0.6 } : null]}
        />
      </Field>
      <Field label="Tür">
        <ChipBar options={TASK_TYPE_OPTIONS} value={draft.type} onChange={(value) => setDraft({ ...draft, type: value })} />
      </Field>
      <Field label="Koşul">
        <ChipBar options={CONDITION_OPTIONS} value={draft.condition} onChange={(value) => setDraft({ ...draft, condition: value })} />
      </Field>
      <Field label="Başlık (Türkçe)">
        <TextInput value={draft.titleTr} onChangeText={(value) => setDraft({ ...draft, titleTr: value })} style={styles.field} placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Başlık (İngilizce)">
        <TextInput value={draft.titleEn} onChangeText={(value) => setDraft({ ...draft, titleEn: value })} style={styles.field} placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Açıklama (Türkçe)">
        <TextInput value={draft.descTr} onChangeText={(value) => setDraft({ ...draft, descTr: value })} style={styles.field} placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Açıklama (İngilizce)">
        <TextInput value={draft.descEn} onChangeText={(value) => setDraft({ ...draft, descEn: value })} style={styles.field} placeholderTextColor={colors.muted} />
      </Field>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Hedef sayı">
            <TextInput value={draft.target} onChangeText={(value) => setDraft({ ...draft, target: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Ödül (coin)">
            <TextInput value={draft.reward} onChangeText={(value) => setDraft({ ...draft, reward: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Başlangıç (YYYY-AA-GG)">
            <TextInput value={draft.startsAt} onChangeText={(value) => setDraft({ ...draft, startsAt: value })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Bitiş (opsiyonel)">
            <TextInput value={draft.endsAt} onChangeText={(value) => setDraft({ ...draft, endsAt: value })} autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
      </View>
      <Field label="Kullanıcı segmenti">
        <ChipBar options={SEGMENT_OPTIONS} value={draft.segment} onChange={(value) => setDraft({ ...draft, segment: value })} />
      </Field>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Maks. talep (ops.)">
            <TextInput value={draft.maxClaims} onChangeText={(value) => setDraft({ ...draft, maxClaims: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Günlük bütçe (ops.)">
            <TextInput value={draft.dailyBudget} onChangeText={(value) => setDraft({ ...draft, dailyBudget: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
          </Field>
        </View>
      </View>
      <Field label="Sıra">
        <TextInput value={draft.sort} onChangeText={(value) => setDraft({ ...draft, sort: value })} keyboardType="number-pad" style={styles.field} placeholderTextColor={colors.muted} />
      </Field>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <ActionPill label={draft.active ? 'Aktif ✓' : 'Aktif yap'} tone={draft.active ? 'accent' : 'neutral'} onPress={() => setDraft({ ...draft, active: true })} />
        <ActionPill label={draft.active ? 'Pasif yap' : 'Pasif ✓'} tone={draft.active ? 'neutral' : 'danger'} onPress={() => setDraft({ ...draft, active: false })} />
        <ActionPill label={draft.autoClaim ? 'Otomatik talep ✓' : 'Otomatik talep'} tone={draft.autoClaim ? 'accent' : 'neutral'} onPress={() => setDraft({ ...draft, autoClaim: !draft.autoClaim })} />
      </View>
    </ReasonSheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));

function RewardsSheet({ task, onClose }: { task: AdminTask; onClose: () => void }) {
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<TaskRewardRow>>('admin_list_task_rewards', {
          p_task_id: task.id,
          p_flagged_only: flaggedOnly,
          p_limit: 20,
          p_offset: offset,
        }),
      [task.id, flaggedOnly, offset]
    )
  );
  return (
    <Sheet visible title="Ödül kayıtları" subtitle={task.code} onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <ActionPill label={flaggedOnly ? 'Tümü' : 'Sadece şüpheli'} tone={flaggedOnly ? 'danger' : 'neutral'} onPress={() => { setFlaggedOnly(!flaggedOnly); setOffset(0); }} />
      </View>
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Ödül kaydı yok" /> : null}
      {query.data?.rows.map((reward) => (
        <SectionCard
          key={reward.id}
          title={`@${reward.username ?? reward.user_id.slice(0, 8)} · +${fmtCoins(reward.coins)}`}
          subtitle={fmtDateTime(reward.created_at)}
          right={reward.flagged ? <StatusBadge label="Şüpheli" tone="danger" /> : undefined}
        >
          <KeyValueList
            rows={[
              { label: 'Dönem', value: `${reward.period_start ? fmtDateTime(reward.period_start) : '—'} → ${reward.period_end ? fmtDateTime(reward.period_end) : '—'}` },
              { label: 'Kayıt', value: reward.ledger_id ? 'deftere yazıldı' : 'defter kaydı yok' },
              ...(reward.risk_flags ? [{ label: 'Risk', value: JSON.stringify(reward.risk_flags).slice(0, 120) }] : []),
            ]}
          />
        </SectionCard>
      ))}
      {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
    </Sheet>
  );
}
