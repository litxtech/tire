import { useState } from 'react';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
  Stat,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import {
  dateInputValue,
  formatDateTime,
  formatNumber,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import type { Paged } from '../lib/types';

type TaskType = 'daily' | 'weekly' | 'special';
type ConditionType =
  | 'login_day'
  | 'login_days'
  | 'login_streak'
  | 'profile_complete'
  | 'email_verified'
  | 'first_call'
  | 'profile_views'
  | 'invite_verified'
  | 'first_message'
  | 'story_share'
  | 'feed_comment'
  | 'feed_like';
type Segment = 'all' | 'new_users' | 'has_call' | 'no_purchase';

interface AdminTask {
  id: string;
  code: string;
  task_type: TaskType;
  condition_type: ConditionType;
  title: Record<string, string>;
  description: Record<string, string>;
  target_count: number;
  reward_coins: number;
  auto_claim: boolean;
  active: boolean;
  starts_at: string;
  ends_at: string | null;
  country_codes: string[] | null;
  signup_after: string | null;
  signup_before: string | null;
  segment: Segment;
  max_claims_total: number | null;
  daily_budget_coins: number | null;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  total_completions: number;
  total_coins: number;
  completions_today: number;
  coins_today: number;
  last_completion_at: string | null;
  flagged_completions: number;
}

interface TaskStats {
  range: { from: string; to: string };
  totals: {
    completions: number;
    coins_distributed: number;
    unique_users: number;
    avg_coins_per_user: number;
    completion_rate: number;
    active_task_users_today: number;
    active_users_in_range: number;
    suspicious_rewards: number;
    flagged_invites: number;
    task_driven_new_users: number;
    task_driven_new_users_this_week: number;
  };
  per_task: Array<{
    task_id: string;
    code: string;
    title: Record<string, string>;
    task_type: TaskType;
    active: boolean;
    completions: number;
    coins: number;
    unique_users: number;
    flagged: number;
  }>;
}

interface RewardRow {
  id: string;
  user_id: string;
  username: string | null;
  task_id: string;
  task_code: string;
  title: Record<string, string>;
  coins: number;
  period_start: string;
  period_end: string;
  flagged: boolean;
  risk_flags: Record<string, unknown> | null;
  ledger_id: string | null;
  created_at: string;
}

interface FlaggedInvite {
  invitee_id: string;
  invitee_username: string | null;
  inviter_id: string;
  inviter_username: string | null;
  code: string;
  flag_reason: string | null;
  verified_at: string | null;
  created_at: string;
}

interface FormState {
  id: string | null;
  code: string;
  task_type: TaskType;
  condition_type: ConditionType;
  title_en: string;
  title_tr: string;
  description_en: string;
  description_tr: string;
  target_count: string;
  reward_coins: string;
  auto_claim: boolean;
  active: boolean;
  starts_at: string;
  ends_at: string;
  country_codes: string;
  signup_after: string;
  signup_before: string;
  segment: Segment;
  max_claims_total: string;
  daily_budget_coins: string;
  sort_order: string;
  reason: string;
}

const LIMIT = 50;

const TYPE_LABELS: Record<TaskType, string> = {
  daily: 'Günlük',
  weekly: 'Haftalık',
  special: 'Özel',
};

const CONDITION_LABELS: Record<ConditionType, string> = {
  login_day: 'Günlük giriş',
  login_days: 'Dönemde giriş günü',
  login_streak: 'Giriş serisi',
  profile_complete: 'Profil tamamlama',
  email_verified: 'E-posta doğrulama',
  first_call: 'İlk görüşme',
  profile_views: 'Profil keşfi',
  invite_verified: 'Doğrulanmış davet',
  first_message: 'Günün ilk mesajı',
  story_share: 'Hikâye paylaşımı',
  feed_comment: 'Gönderi yorumu',
  feed_like: 'Gönderi beğenisi',
};

const SEGMENT_LABELS: Record<Segment, string> = {
  all: 'Tümü',
  new_users: 'Yeni kullanıcılar (14 gün)',
  has_call: 'Görüşmesi olanlar',
  no_purchase: 'Satın alma yapmayanlar',
};

const EMPTY: FormState = {
  id: null,
  code: '',
  task_type: 'daily',
  condition_type: 'login_day',
  title_en: '',
  title_tr: '',
  description_en: '',
  description_tr: '',
  target_count: '1',
  reward_coins: '10',
  auto_claim: false,
  active: true,
  starts_at: '',
  ends_at: '',
  country_codes: '',
  signup_after: '',
  signup_before: '',
  segment: 'all',
  max_claims_total: '',
  daily_budget_coins: '',
  sort_order: '100',
  reason: '',
};

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function toIsoOrNull(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function localizedTitle(title: Record<string, string> | null | undefined): string {
  return title?.tr || title?.en || '—';
}

export function Tasks() {
  const [tab, setTab] = useTabParam<'tasks' | 'coins' | 'rewards' | 'invites'>(
    ['tasks', 'coins', 'rewards', 'invites'],
    'tasks',
  );
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));

  return (
    <>
      <PageHeader
        title="Görev Yönetimi"
        subtitle="Görev tanımları, ödül bütçeleri, tamamlama istatistikleri ve şüpheli kayıtlar."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      <Tabs
        tabs={[
          { id: 'tasks', label: 'Görevler' },
          { id: 'coins', label: 'Coin Ödülleri' },
          { id: 'rewards', label: 'Ödül Kayıtları' },
          { id: 'invites', label: 'Şüpheli Davetler' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'tasks' && <TaskList from={from} to={to} />}
      {tab === 'coins' && <CoinRewardEditor />}
      {tab === 'rewards' && <RewardList from={from} to={to} />}
      {tab === 'invites' && <FlaggedInviteList />}
    </>
  );
}

function TaskList({ from, to }: { from: string; to: string }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [active, setActive] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);

  const list = useAsync<Paged<AdminTask>>(
    () =>
      rpc('admin_list_tasks', {
        p_search: debouncedSearch || null,
        p_type: type || null,
        p_active: active === '' ? null : active === 'true',
        p_include_archived: includeArchived,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debouncedSearch, type, active, includeArchived, offset],
  );

  const stats = useAsync<TaskStats>(
    () => rpc('admin_task_stats', { p_from: toIsoStart(from), p_to: toIsoEnd(to) }),
    [from, to],
  );

  const [form, setForm] = useState<FormState | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<AdminTask | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startCreate() {
    setActionError(null);
    setForm({ ...EMPTY, starts_at: toLocalInput(new Date().toISOString()) });
  }

  function startEdit(task: AdminTask) {
    setActionError(null);
    setForm({
      id: task.id,
      code: task.code,
      task_type: task.task_type,
      condition_type: task.condition_type,
      title_en: task.title?.en ?? '',
      title_tr: task.title?.tr ?? '',
      description_en: task.description?.en ?? '',
      description_tr: task.description?.tr ?? '',
      target_count: String(task.target_count),
      reward_coins: String(task.reward_coins),
      auto_claim: task.auto_claim,
      active: task.active,
      starts_at: toLocalInput(task.starts_at),
      ends_at: toLocalInput(task.ends_at),
      country_codes: (task.country_codes ?? []).join(', '),
      signup_after: toLocalInput(task.signup_after),
      signup_before: toLocalInput(task.signup_before),
      segment: task.segment,
      max_claims_total: task.max_claims_total ? String(task.max_claims_total) : '',
      daily_budget_coins: task.daily_budget_coins ? String(task.daily_budget_coins) : '',
      sort_order: String(task.sort_order),
      reason: '',
    });
  }

  async function save() {
    if (!form) return;
    if (!form.code.trim() || !form.title_en.trim()) {
      setActionError('Kod ve İngilizce başlık zorunludur.');
      return;
    }
    if (!form.starts_at) {
      setActionError('Başlangıç zamanı zorunludur.');
      return;
    }
    if (form.task_type === 'special' && !form.ends_at) {
      setActionError('Özel kampanyalar için bitiş zamanı zorunludur.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    const title: Record<string, string> = { en: form.title_en.trim() };
    if (form.title_tr.trim()) title.tr = form.title_tr.trim();
    const description: Record<string, string> = {};
    if (form.description_en.trim()) description.en = form.description_en.trim();
    if (form.description_tr.trim()) description.tr = form.description_tr.trim();
    const countries = form.country_codes
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);

    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_task', {
        p_id: form.id,
        p_code: form.code.trim(),
        p_task_type: form.task_type,
        p_condition_type: form.condition_type,
        p_title: title,
        p_description: description,
        p_target_count: Number(form.target_count),
        p_reward_coins: Number(form.reward_coins),
        p_auto_claim: form.auto_claim,
        p_active: form.active,
        p_starts_at: toIsoOrNull(form.starts_at),
        p_ends_at: toIsoOrNull(form.ends_at),
        p_country_codes: countries.length > 0 ? countries : [],
        p_signup_after: toIsoOrNull(form.signup_after),
        p_signup_before: toIsoOrNull(form.signup_before),
        p_segment: form.segment,
        p_max_claims_total: form.max_claims_total ? Number(form.max_claims_total) : null,
        p_daily_budget_coins: form.daily_budget_coins ? Number(form.daily_budget_coins) : null,
        p_sort_order: Number(form.sort_order),
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Görev kaydedildi; değişiklik denetim kaydına yazıldı.');
      list.reload();
      stats.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function archive(reason: string) {
    if (!archiveTarget) return;
    const archiving = !archiveTarget.archived_at;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_archive_task', {
        p_task_id: archiveTarget.id,
        p_archive: archiving,
        p_reason: reason,
      });
      setArchiveTarget(null);
      setNotice(archiving ? 'Görev arşivlendi.' : 'Görev arşivden çıkarıldı.');
      list.reload();
      stats.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}

      {stats.error && <ErrorBox error={stats.error} onRetry={stats.reload} />}
      {stats.data && (
        <>
          <div className="stats-grid">
            <Stat
              label="Toplam tamamlama"
              value={formatNumber(stats.data.totals.completions)}
              hint={`${formatNumber(stats.data.totals.unique_users)} benzersiz kullanıcı`}
            />
            <Stat
              label="Dağıtılan promosyon coin"
              value={formatNumber(stats.data.totals.coins_distributed)}
              hint={`Kullanıcı başına ort. ${formatNumber(stats.data.totals.avg_coins_per_user)}`}
              tone="accent"
            />
            <Stat
              label="Görev tamamlama oranı"
              value={`%${stats.data.totals.completion_rate}`}
              hint={`${formatNumber(stats.data.totals.active_users_in_range)} aktif kullanıcı`}
            />
            <Stat
              label="Bugün görev yapan"
              value={formatNumber(stats.data.totals.active_task_users_today)}
              hint={`Bugün ${formatNumber(stats.data.totals.completions)} ödül`}
            />
            <Stat
              label="Görevle gelen yeni kullanıcı"
              value={formatNumber(stats.data.totals.task_driven_new_users)}
              hint={`Bu hafta ${formatNumber(stats.data.totals.task_driven_new_users_this_week)}`}
              tone="positive"
            />
            <Stat
              label="Şüpheli ödül"
              value={formatNumber(stats.data.totals.suspicious_rewards)}
              hint={`${formatNumber(stats.data.totals.flagged_invites)} işaretli davet`}
              tone={stats.data.totals.suspicious_rewards > 0 ? 'danger' : undefined}
            />
          </div>

          <Card padded={false}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Görev</th>
                    <th>Tür</th>
                    <th>Tamamlama</th>
                    <th>Coin</th>
                    <th>Benzersiz</th>
                    <th>İşaretli</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.data.per_task.map((row) => (
                    <tr key={row.task_id}>
                      <td>
                        {localizedTitle(row.title)}
                        <small className="block muted mono">{row.code}</small>
                      </td>
                      <td>{TYPE_LABELS[row.task_type]}</td>
                      <td>{formatNumber(row.completions)}</td>
                      <td>{formatNumber(row.coins)}</td>
                      <td>{formatNumber(row.unique_users)}</td>
                      <td>{row.flagged > 0 ? <Badge tone="red">{formatNumber(row.flagged)}</Badge> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stats.data.per_task.length === 0 && <Empty title="Dönemde tamamlama yok" />}
          </Card>
        </>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <input
            className="input"
            placeholder="Kod veya başlık ara"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
          <select
            className="input"
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm türler</option>
            <option value="daily">Günlük</option>
            <option value="weekly">Haftalık</option>
            <option value="special">Özel</option>
          </select>
          <select
            className="input"
            value={active}
            onChange={(event) => {
              setActive(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            <option value="true">Aktif</option>
            <option value="false">Pasif</option>
          </select>
          <label className="check-row">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
                setOffset(0);
              }}
            />
            <span>Arşivlenenler dahil</span>
          </label>
          <button className="btn primary" onClick={startCreate}>
            Yeni görev
          </button>
        </div>

        {list.error && (
          <div className="pad">
            <ErrorBox error={list.error} onRetry={list.reload} />
          </div>
        )}
        {list.loading && !list.data && <Loading />}

        {list.data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Görev</th>
                    <th>Tür</th>
                    <th>Koşul</th>
                    <th>Ödül</th>
                    <th>Bugün</th>
                    <th>Durum</th>
                    <th>Güncellendi</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.rows.map((task) => (
                    <tr key={task.id}>
                      <td>
                        {localizedTitle(task.title)}
                        <small className="block muted mono">{task.code}</small>
                      </td>
                      <td>{TYPE_LABELS[task.task_type]}</td>
                      <td>
                        {CONDITION_LABELS[task.condition_type]} · {task.target_count}
                        <small className="block muted">{SEGMENT_LABELS[task.segment]}</small>
                      </td>
                      <td>
                        {formatNumber(task.reward_coins)}
                        <small className="block muted">
                          {formatNumber(task.total_coins)} toplam
                        </small>
                      </td>
                      <td>
                        {formatNumber(task.completions_today)}
                        <small className="block muted">{formatNumber(task.coins_today)} coin</small>
                      </td>
                      <td>
                        {task.archived_at ? (
                          <Badge tone="gray">Arşiv</Badge>
                        ) : (
                          <Badge tone={task.active ? 'green' : 'gray'}>
                            {task.active ? 'Aktif' : 'Pasif'}
                          </Badge>
                        )}
                        {task.flagged_completions > 0 && (
                          <small className="block">
                            <Badge tone="red">{task.flagged_completions} şüpheli</Badge>
                          </small>
                        )}
                      </td>
                      <td>{formatDateTime(task.updated_at)}</td>
                      <td className="right">
                        <div className="row gap">
                          <button className="btn tiny" onClick={() => startEdit(task)}>
                            Düzenle
                          </button>
                          <button
                            className="btn tiny"
                            onClick={() => {
                              setActionError(null);
                              setArchiveTarget(task);
                            }}
                          >
                            {task.archived_at ? 'Geri al' : 'Arşivle'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.rows.length === 0 ? (
              <Empty title="Görev tanımlı değil" hint="Yeni görev oluşturun." />
            ) : (
              <Pager
                total={list.data.total}
                limit={list.data.limit}
                offset={list.data.offset}
                onChange={setOffset}
              />
            )}
          </>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        wide
        title={form?.id ? 'Görevi düzenle' : 'Yeni görev'}
        subtitle="Koşullar gerçek kullanıcı hareketlerinden sunucuda hesaplanır; istemci ilerleme gönderemez."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required hint="3-40 karakter; küçük harf, rakam, alt çizgi.">
                <input
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="daily_login"
                />
              </Field>
              <Field label="Tür" required>
                <select
                  value={form.task_type}
                  onChange={(event) => setForm({ ...form, task_type: event.target.value as TaskType })}
                >
                  <option value="daily">Günlük</option>
                  <option value="weekly">Haftalık</option>
                  <option value="special">Özel kampanya</option>
                </select>
              </Field>
              <Field label="Koşul" required hint="İlerleme yalnızca sunucudaki gerçek kayıtlardan hesaplanır.">
                <select
                  value={form.condition_type}
                  onChange={(event) =>
                    setForm({ ...form, condition_type: event.target.value as ConditionType })
                  }
                >
                  {Object.entries(CONDITION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Hedef sayı" required hint="Örn. giriş serisi 3 gün, davet 1 kişi.">
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={form.target_count}
                  onChange={(event) => setForm({ ...form, target_count: event.target.value })}
                />
              </Field>
              <Field label="Başlık (EN)" required>
                <input
                  value={form.title_en}
                  onChange={(event) => setForm({ ...form, title_en: event.target.value })}
                  placeholder="Daily login"
                />
              </Field>
              <Field label="Başlık (TR)">
                <input
                  value={form.title_tr}
                  onChange={(event) => setForm({ ...form, title_tr: event.target.value })}
                  placeholder="Günlük giriş"
                />
              </Field>
              <Field label="Açıklama (EN)">
                <textarea
                  rows={2}
                  value={form.description_en}
                  onChange={(event) => setForm({ ...form, description_en: event.target.value })}
                />
              </Field>
              <Field label="Açıklama (TR)">
                <textarea
                  rows={2}
                  value={form.description_tr}
                  onChange={(event) => setForm({ ...form, description_tr: event.target.value })}
                />
              </Field>
              <Field label="Ödül (coin)" required>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  value={form.reward_coins}
                  onChange={(event) => setForm({ ...form, reward_coins: event.target.value })}
                />
              </Field>
              <Field label="Başlangıç" required>
                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </Field>
              <Field
                label="Bitiş"
                hint={form.task_type === 'special' ? 'Özel kampanyalar için zorunludur.' : 'Boş bırakılırsa süresiz.'}
              >
                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </Field>
              <Field label="Segment">
                <select
                  value={form.segment}
                  onChange={(event) => setForm({ ...form, segment: event.target.value as Segment })}
                >
                  {Object.entries(SEGMENT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ülke kodları" hint="Virgülle ayırın (örn. TR, DE). Boş = tüm ülkeler.">
                <input
                  value={form.country_codes}
                  onChange={(event) => setForm({ ...form, country_codes: event.target.value })}
                  placeholder="TR, DE"
                />
              </Field>
              <Field label="Kayıt sonrası (opsiyonel)">
                <input
                  type="datetime-local"
                  value={form.signup_after}
                  onChange={(event) => setForm({ ...form, signup_after: event.target.value })}
                />
              </Field>
              <Field label="Kayıt öncesi (opsiyonel)">
                <input
                  type="datetime-local"
                  value={form.signup_before}
                  onChange={(event) => setForm({ ...form, signup_before: event.target.value })}
                />
              </Field>
              <Field label="Maks. toplam talep" hint="Boş = sınırsız.">
                <input
                  type="number"
                  min="1"
                  value={form.max_claims_total}
                  onChange={(event) => setForm({ ...form, max_claims_total: event.target.value })}
                />
              </Field>
              <Field label="Günlük coin bütçesi" hint="Boş = sınırsız.">
                <input
                  type="number"
                  min="1"
                  value={form.daily_budget_coins}
                  onChange={(event) => setForm({ ...form, daily_budget_coins: event.target.value })}
                />
              </Field>
              <Field label="Sıra">
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={form.sort_order}
                  onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                  />
                  <span>Aktif</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.auto_claim}
                    onChange={(event) => setForm({ ...form, auto_claim: event.target.checked })}
                  />
                  <span>Otomatik ödül (tamamlanınca)</span>
                </label>
              </div>
            </div>
            <Field label="Gerekçe" required hint="Denetim kaydına yazılır.">
              <textarea
                rows={3}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Değişikliğin nedenini yazın…"
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(archiveTarget)}
        title={archiveTarget?.archived_at ? 'Görevi arşivden çıkar' : 'Görevi arşivle'}
        description={
          archiveTarget
            ? `${localizedTitle(archiveTarget.title)} (${archiveTarget.code}) — geçmiş ödüller korunur.`
            : undefined
        }
        danger={!archiveTarget?.archived_at}
        confirmLabel={archiveTarget?.archived_at ? 'Geri al' : 'Arşivle'}
        busy={busy}
        error={actionError}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={archive}
      />
    </>
  );
}

function RewardList({ from, to }: { from: string; to: string }) {
  const tasks = useAsync<{ rows: AdminTask[] }>(
    () => rpc('admin_list_tasks', { p_include_archived: true, p_limit: 100, p_offset: 0 }),
    [],
  );
  const [taskId, setTaskId] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [offset, setOffset] = useState(0);

  const { data, loading, error, reload } = useAsync<Paged<RewardRow>>(
    () =>
      rpc('admin_list_task_rewards', {
        p_task_id: taskId || null,
        p_from: toIsoStart(from),
        p_to: toIsoEnd(to),
        p_flagged_only: flaggedOnly,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [taskId, from, to, flaggedOnly, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar">
        <select
          className="input"
          value={taskId}
          onChange={(event) => {
            setTaskId(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">Tüm görevler</option>
          {(tasks.data?.rows ?? []).map((task) => (
            <option key={task.id} value={task.id}>
              {localizedTitle(task.title)} ({task.code})
            </option>
          ))}
        </select>
        <label className="check-row">
          <input
            type="checkbox"
            checked={flaggedOnly}
            onChange={(event) => {
              setFlaggedOnly(event.target.checked);
              setOffset(0);
            }}
          />
          <span>Yalnızca şüpheli</span>
        </label>
      </div>

      {error && (
        <div className="pad">
          <ErrorBox error={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kullanıcı</th>
                  <th>Görev</th>
                  <th>Dönem</th>
                  <th>Coin</th>
                  <th>Durum</th>
                  <th>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.username ? `@${row.username}` : shortId(row.user_id)}</td>
                    <td>
                      {localizedTitle(row.title)}
                      <small className="block muted mono">{row.task_code}</small>
                    </td>
                    <td className="mono small">{row.period_start}</td>
                    <td>{formatNumber(row.coins)}</td>
                    <td>
                      {row.flagged ? <Badge tone="red">Şüpheli</Badge> : <Badge tone="green">Tamam</Badge>}
                      {row.risk_flags && Object.keys(row.risk_flags).length > 0 && (
                        <small className="block muted mono">{JSON.stringify(row.risk_flags)}</small>
                      )}
                    </td>
                    <td className="mono small">{row.ledger_id ? shortId(row.ledger_id) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <Empty title="Ödül kaydı yok" />
          ) : (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          )}
        </>
      )}
    </Card>
  );
}

function FlaggedInviteList() {
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync<Paged<FlaggedInvite>>(
    () => rpc('admin_list_flagged_invites', { p_limit: LIMIT, p_offset: offset }),
    [offset],
  );
  return (
    <>
      <InfoBanner title="Davet istismarı" tone="info">
        Aynı cihaz üzerinden yapılan veya şüpheli görülen davetler burada listelenir. İşaretli
        davetler ödül hesaplamasına dahil edilmez.
      </InfoBanner>

      <Card padded={false}>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Davet eden</th>
                    <th>Davet edilen</th>
                    <th>Kod</th>
                    <th>Neden</th>
                    <th>Doğrulama</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={`${row.invitee_id}-${row.created_at}`}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.inviter_username ? `@${row.inviter_username}` : shortId(row.inviter_id)}</td>
                      <td>{row.invitee_username ? `@${row.invitee_username}` : shortId(row.invitee_id)}</td>
                      <td className="mono">{row.code}</td>
                      <td>{row.flag_reason ?? '—'}</td>
                      <td>{row.verified_at ? formatDateTime(row.verified_at) : 'bekliyor'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Şüpheli davet yok" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Coin ödülleri — panelden anlık düzenleme.
//
// Ödeme fonksiyonları görev satırındaki güncel değeri okuduğu için burada yapılan
// değişiklik uygulama sürümü istemez: kullanıcı görevi bir daha tamamladığında yeni
// rakamı alır. Sunucu tarafı (admin_set_task_rewards) üç işi birlikte yapar: günlük
// bütçeyi ve "Kazan" coin tavanlarını oransal taşır, 15 dilde metindeki coin rakamını
// günceller ve her satırı denetim kaydına yazar.
// ---------------------------------------------------------------------------

interface RewardCaps {
  daily_reward_coins_limit: number | null;
  monthly_reward_coins_limit: number | null;
  lifetime_reward_coins_limit: number | null;
  daily_submission_limit: number | null;
  monthly_submission_limit: number | null;
  lifetime_submission_limit: number | null;
  hold_hours: number | null;
  auto_approve: boolean | null;
}

interface RewardItem {
  id: string;
  code: string;
  title: Record<string, string> | null;
  task_type: TaskType;
  condition_type: string;
  earn_category: string | null;
  active: boolean;
  auto_claim: boolean;
  target_count: number;
  reward_coins: number;
  daily_budget_coins: number | null;
  max_claims_total: number | null;
  updated_at: string;
  rules: RewardCaps | null;
  paid: {
    coins_7d: number;
    count_7d: number;
    coins_30d: number;
    count_30d: number;
    held: number;
  };
  copy: { rewritten_locales: string[]; uncovered_locales: string[] };
}

interface RewardCatalog {
  generated_at: string;
  items: RewardItem[];
  totals: { tasks: number; daily_coins: number; weekly_coins: number; paid_7d: number };
}

interface RewardChangeReport {
  code: string;
  name: string;
  from: number;
  to: number;
  budget_from: number | null;
  budget_to: number | null;
  rules_from: RewardCaps | null;
  rules_to: RewardCaps | null;
  rewritten_locales: string[];
  uncovered_locales: string[];
}

function CoinRewardEditor() {
  const catalog = useAsync<RewardCatalog>(() => rpc('admin_task_reward_catalog', {}), []);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [report, setReport] = useState<RewardChangeReport[] | null>(null);

  const items = catalog.data?.items ?? [];
  const pending = items
    .map((item) => {
      const raw = drafts[item.code];
      const next = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
      return { item, next, valid: Number.isInteger(next) && next >= 1 && next <= 100000 };
    })
    .filter((row) => row.valid && row.next !== row.item.reward_coins);

  const invalid = items.some((item) => {
    const raw = drafts[item.code];
    if (raw === undefined || raw.trim() === '') return false;
    const value = Number(raw);
    return !Number.isInteger(value) || value < 1 || value > 100000;
  });
  const reasonOk = reason.trim().length >= 3;

  function setValue(code: string, value: string) {
    setDrafts((prev) => {
      const next = { ...prev };
      if (value === '') delete next[code];
      else next[code] = value;
      return next;
    });
  }

  function nudge(item: RewardItem, factor: number) {
    const base = Number(drafts[item.code] ?? '') || item.reward_coins;
    const next = Math.max(1, Math.min(100000, Math.round(base * factor)));
    setValue(item.code, String(next));
  }

  async function apply() {
    if (pending.length === 0 || !reasonOk) return;
    setBusy(true);
    setActionError(null);
    try {
      const out = await rpc<{ ok: boolean; changed: number; items: RewardChangeReport[] }>(
        'admin_set_task_rewards',
        {
          p_changes: pending.map((row) => ({ code: row.item.code, reward_coins: row.next })),
          p_reason: reason.trim(),
        },
      );
      setReport(out.items);
      setDrafts({});
      setReason('');
      if (out.changed === 0) setActionError('Değişiklik yok: girdiğin değerler zaten canlıda kayıtlı.');
      catalog.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const staleTotal = items.reduce((sum, item) => sum + (item.copy?.uncovered_locales?.length ?? 0), 0);

  return (
    <>
      <InfoBanner title="Canlı coin düzenleme" tone="info">
        Buradaki değer anında sunucuya yazılır; uygulama güncellemesi gerekmez. Kullanıcı görevi
        bir sonraki tamamlamasında yeni coin değerini alır. Günlük bütçe ve “Kazan” görevlerinin
        coin tavanları otomatik olarak aynı orana taşınır, görev metinlerindeki coin rakamı tüm
        dillerde güncellenir. Her değişiklik denetim kaydına işlenir.
      </InfoBanner>

      {catalog.error && <ErrorBox error={catalog.error} onRetry={catalog.reload} />}
      {catalog.loading && !catalog.data && <Loading />}

      {catalog.data && (
        <>
          <div className="stats-grid">
            <Stat label="Görev" value={formatNumber(catalog.data.totals.tasks)} hint="arşiv dışı" />
            <Stat
              label="Günlük elde edilebilir"
              value={formatNumber(catalog.data.totals.daily_coins)}
              hint="aktif günlük görevler, tek kullanıcı"
              tone="accent"
            />
            <Stat
              label="Haftalık elde edilebilir"
              value={formatNumber(catalog.data.totals.weekly_coins)}
              hint="aktif haftalık görevler"
            />
            <Stat
              label="Son 7 günde ödenen"
              value={formatNumber(catalog.data.totals.paid_7d)}
              hint="görev + kazan ödemeleri"
            />
            <Stat
              label="Elle düzeltilmesi gereken metin"
              value={formatNumber(staleTotal)}
              hint="coin kelimesi geçmeyen dil"
              tone={staleTotal > 0 ? 'warning' : 'positive'}
            />
          </div>

          {report && report.length > 0 && (
            <div className="alert success">
              <div>
                <strong>{report.length} görev güncellendi.</strong>
                {report.map((row) => (
                  <p key={row.code}>
                    <span className="mono">{row.code}</span>: {formatNumber(row.from)} → {formatNumber(row.to)} coin
                    {row.budget_to !== null
                      ? ` · bütçe ${formatNumber(row.budget_from ?? 0)} → ${formatNumber(row.budget_to)}`
                      : ''}
                    {row.rules_to
                      ? ` · günlük tavan ${formatNumber(row.rules_from?.daily_reward_coins_limit ?? 0)} → ${formatNumber(
                          row.rules_to.daily_reward_coins_limit ?? 0,
                        )} · ömür tavanı ${formatNumber(row.rules_from?.lifetime_reward_coins_limit ?? 0)} → ${formatNumber(
                          row.rules_to.lifetime_reward_coins_limit ?? 0,
                        )}`
                      : ''}
                    {' · '}
                    {row.rewritten_locales?.length ?? 0} dilde metin güncellendi
                    {row.uncovered_locales?.length
                      ? ` · elle düzeltilmeli: ${row.uncovered_locales.join(', ')}`
                      : ''}
                  </p>
                ))}
              </div>
            </div>
          )}

          {actionError && <div className="alert error">{actionError}</div>}
          {invalid && (
            <div className="alert error">
              <div>Değerler tam sayı olmalı ve 1 ile 100000 arasında kalmalı.</div>
            </div>
          )}

          <Card padded={false}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Görev</th>
                    <th>Tür / koşul</th>
                    <th>Coin ödülü</th>
                    <th>Limitler</th>
                    <th>Son 30 gün</th>
                    <th>Metin</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const draft = drafts[item.code];
                    const shown = draft === undefined ? String(item.reward_coins) : draft;
                    const changed = pending.some((row) => row.item.code === item.code);
                    return (
                      <tr key={item.id}>
                        <td>
                          {localizedTitle(item.title)}
                          <small className="block muted mono">{item.code}</small>
                        </td>
                        <td>
                          {TYPE_LABELS[item.task_type] ?? item.task_type}
                          <small className="block muted">
                            {item.earn_category
                              ? `Kazan · ${item.earn_category}`
                              : CONDITION_LABELS[item.condition_type as ConditionType] ?? item.condition_type}
                            {item.target_count > 1 ? ` · ${item.target_count}×` : ''}
                          </small>
                          {!item.active && <Badge tone="gray">Pasif</Badge>}
                          {item.auto_claim && <Badge tone="blue">Otomatik</Badge>}
                        </td>
                        <td>
                          <div className="row gap">
                            <input
                              className="input"
                              type="number"
                              min="1"
                              max="100000"
                              step="1"
                              value={shown}
                              onChange={(event) => setValue(item.code, event.target.value)}
                              aria-label={`${localizedTitle(item.title)} coin ödülü`}
                            />
                            <button className="btn tiny" onClick={() => nudge(item, 2)} title="İki katına çıkar">
                              ×2
                            </button>
                            <button className="btn tiny" onClick={() => nudge(item, 0.5)} title="Yarıya indir">
                              ½
                            </button>
                          </div>
                          {changed && (
                            <small className="block muted">
                              canlı değer {formatNumber(item.reward_coins)} → {formatNumber(Number(shown))}
                            </small>
                          )}
                        </td>
                        <td>
                          {item.rules ? (
                            <>
                              <small className="block">
                                günlük {formatNumber(item.rules.daily_reward_coins_limit ?? 0)} · aylık{' '}
                                {formatNumber(item.rules.monthly_reward_coins_limit ?? 0)}
                              </small>
                              <small className="block muted">
                                ömür {formatNumber(item.rules.lifetime_reward_coins_limit ?? 0)} ·{' '}
                                {formatNumber(item.rules.lifetime_submission_limit ?? 0)} talep
                              </small>
                            </>
                          ) : (
                            <small className="muted">
                              {item.daily_budget_coins
                                ? `günlük bütçe ${formatNumber(item.daily_budget_coins)}`
                                : 'limit yok'}
                              {item.max_claims_total ? ` · ${formatNumber(item.max_claims_total)} talep` : ''}
                            </small>
                          )}
                        </td>
                        <td>
                          {formatNumber(item.paid?.coins_30d ?? 0)} coin
                          <small className="block muted">{formatNumber(item.paid?.count_30d ?? 0)} ödeme</small>
                          {(item.paid?.held ?? 0) > 0 && <Badge tone="amber">{item.paid.held} bekliyor</Badge>}
                        </td>
                        <td>
                          <small className="muted">
                            {item.copy?.rewritten_locales?.length ?? 0} dilde otomatik
                          </small>
                          {item.copy?.uncovered_locales?.length ? (
                            <small className="block">
                              <Badge tone="amber">
                                elle: {item.copy.uncovered_locales.slice(0, 4).join(', ')}
                                {item.copy.uncovered_locales.length > 4 ? '…' : ''}
                              </Badge>
                            </small>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {items.length === 0 && !catalog.loading && <Empty title="Görev tanımı yok" />}
          </Card>

          <Card>
            <div className="row gap wrap">
              <div style={{ flex: 1, minWidth: 260 }}>
                <Field
                  label="Gerekçe"
                  hint="Denetim kaydına yazılır; en az 3 karakter. Kısa ama anlaşılır bir gerekçe sonraki incelemeyi kolaylaştırır."
                >
                  <input
                    className="input"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Örn. enflasyon dengesi: giriş görevi 5 → 8 coin"
                  />
                </Field>
              </div>
              <div className="row gap end">
                <button
                  className="btn subtle"
                  onClick={() => {
                    setDrafts({});
                    setReport(null);
                  }}
                  disabled={busy || Object.keys(drafts).length === 0}
                >
                  Temizle
                </button>
                <button
                  className="btn primary"
                  onClick={apply}
                  disabled={busy || pending.length === 0 || !reasonOk || invalid}
                >
                  {busy ? 'Yazılıyor…' : `${pending.length} değişikliği uygula`}
                </button>
              </div>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
