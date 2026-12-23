import { useMemo, useState } from 'react';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  JsonBlock,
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
import { supabase } from '../lib/supabase';
import {
  dateInputValue,
  formatDateTime,
  formatNumber,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import type { Paged } from '../lib/types';

const LIMIT = 50;
const EVIDENCE_BUCKET = 'task-evidence';

type Tab = 'review' | 'tasks' | 'campaigns' | 'appeals' | 'risk' | 'referrals' | 'report';
type EarnCategory = 'instagram' | 'referral' | 'feedback' | 'bug' | 'onboarding';
type SubmissionStatus =
  | 'pending'
  | 'in_review'
  | 'evidence_needed'
  | 'approved'
  | 'rejected'
  | 'appealed'
  | 'rewarded'
  | 'expired'
  | 'cancelled';

interface RowData {
  [key: string]: unknown;
}

interface SubmissionRow extends RowData {
  id: string;
  status: SubmissionStatus;
  submitted_at: string;
  review_eligible_at: string;
  decided_at: string | null;
  coins_awarded: number;
  suspicious: boolean;
  risk_score: number;
  attempt_no: number;
  task_id: string;
  task_code: string;
  task_title: Record<string, string> | null;
  category: EarnCategory;
  reward_coins: number;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  evidence_count: number;
}

interface EvidenceRow {
  id: string;
  kind: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  note: string | null;
  content_hash: string | null;
  created_at: string;
}

interface ReviewRow {
  id: string;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  reason: string | null;
  internal_note: string | null;
  coins_delta: number;
  reviewer: string | null;
  created_at: string;
}

interface FlagRow {
  id: string;
  flag_type: string;
  severity: number;
  status: string;
  details: Record<string, unknown> | null;
  created_at: string;
  resolution_note: string | null;
}

interface SubmissionDetail {
  submission: Record<string, unknown> & {
    id: string;
    status: SubmissionStatus;
    attempt_no: number;
    title: string | null;
    body: string | null;
    form: Record<string, unknown> | null;
    submitted_at: string;
    review_eligible_at: string;
    decided_at: string | null;
    decision_reason: string | null;
    coins_awarded: number;
    suspicious: boolean;
    risk_score: number;
    appeal_deadline: string | null;
  };
  task: {
    id: string;
    code: string;
    title: Record<string, string> | null;
    category: EarnCategory;
    mode: string;
    action: string;
    reward_coins: number;
    instructions: unknown;
    requires_evidence: boolean;
    evidence_kinds: string[] | null;
    review_required: boolean;
    ends_at: string | null;
  };
  user: { id: string; username: string | null; avatar_url: string | null; country_code: string | null; created_at: string } | null;
  evidence: EvidenceRow[];
  reviews: ReviewRow[];
  appeal: { id: string; status: string; reason: string; resolution: string | null; created_at: string; resolved_at: string | null } | null;
  flags: FlagRow[];
  reward: { id: string; status: string; coins: number; claim_key: string; coin_ledger_id: string | null; credited_at: string | null } | null;
  rules: Record<string, unknown> | null;
}

interface TaskRow {
  id: string;
  code: string;
  title: Record<string, string> | null;
  description: Record<string, string> | null;
  category: EarnCategory;
  mode: string;
  action: string;
  icon: string | null;
  image_url: string | null;
  instructions: Record<string, string | string[]> | null;
  reward_coins: number;
  active: boolean;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  language_codes: string[] | null;
  country_codes: string[] | null;
  evidence_kinds: string[] | null;
  requires_evidence: boolean;
  review_required: boolean;
  cta_label: Record<string, string> | null;
  cta_route: string | null;
  share_text: Record<string, string> | null;
  share_url: string | null;
  campaign_id: string | null;
  archived_at: string | null;
  rules: TaskRules;
  stats: { submissions: number; pending: number; rewarded: number; coins: number; rejected: number; held: number };
}

interface TaskRules {
  daily_submission_limit: number;
  monthly_submission_limit: number;
  lifetime_submission_limit: number;
  daily_reward_coins_limit: number;
  monthly_reward_coins_limit: number;
  lifetime_reward_coins_limit: number;
  hold_hours: number;
  max_per_hour: number;
  min_text_length: number;
  max_text_length: number;
  max_evidence_count: number;
  auto_approve: boolean;
  allow_appeal: boolean;
  appeal_window_days: number;
}

interface CampaignRow {
  id: string;
  code: string;
  name: Record<string, string> | null;
  description: Record<string, string> | null;
  status: string;
  starts_at: string;
  ends_at: string | null;
  audience: Record<string, unknown> | null;
  config: Record<string, unknown> | null;
  created_at: string;
  task_count: number;
  coins: number;
}

interface AppealRow {
  id: string;
  status: string;
  reason: string;
  resolution: string | null;
  created_at: string;
  resolved_at: string | null;
  submission_id: string;
  submission_status: SubmissionStatus;
  decision_reason: string | null;
  submitted_at: string;
  task_id: string;
  task_code: string;
  task_title: Record<string, string> | null;
  reward_coins: number;
  user_id: string;
  username: string | null;
  evidence_count: number;
}

interface HeldRewardRow {
  id: string;
  coins: number;
  role: string;
  claim_key: string;
  created_at: string;
  risk_flags: Record<string, unknown> | null;
  user_id: string;
  username: string | null;
  counterpart_username: string | null;
  task_id: string;
  task_title: Record<string, string> | null;
  submission_id: string | null;
}

interface RiskFlagRow {
  id: string;
  flag_type: string;
  severity: number;
  status: string;
  details: Record<string, unknown> | null;
  created_at: string;
  resolution_note: string | null;
  resolved_at: string | null;
  user_id: string | null;
  username: string | null;
  task_id: string | null;
  task_title: Record<string, string> | null;
  submission_id: string | null;
}

interface ReferralRow {
  id: string;
  status: string;
  referral_code: string | null;
  attribution_source: string | null;
  invitee_verified_at: string | null;
  inviter_rewarded_at: string | null;
  invitee_rewarded_at: string | null;
  inviter_reward_coins: number;
  invitee_reward_coins: number;
  risk_score: number;
  risk_flags: Record<string, unknown> | null;
  created_at: string;
  inviter_id: string;
  inviter_username: string | null;
  invitee_id: string | null;
  invitee_username: string | null;
}

interface EarnReport {
  from: string;
  to: string;
  summary: {
    submissions: number;
    rewarded: number;
    rejected: number;
    pending: number;
    coins_distributed: number;
    unique_users: number;
    approval_rate: number;
  };
  per_task: Array<{
    task_id: string;
    task_code: string;
    title: Record<string, string> | null;
    category: EarnCategory;
    reward_coins: number;
    submissions: number;
    rewarded: number;
    rejected: number;
    coins: number;
  }>;
  per_country: Array<{ country_code: string; submissions: number; users: number; coins: number }>;
  referrals: {
    registered: number;
    verified: number;
    rewarded: number;
    inviter_coins: number;
    invitee_coins: number;
    conversion: number;
  };
  fraud: { open: number; confirmed: number; dismissed: number; held_rewards: number };
}

const CATEGORY_LABELS: Record<EarnCategory, string> = {
  onboarding: 'Başlangıç',
  instagram: 'Instagram',
  referral: 'Davet',
  feedback: 'Geri bildirim',
  bug: 'Hata bildirimi',
};

const STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending: 'Bekliyor',
  in_review: 'İncelemede',
  evidence_needed: 'Kanıt gerekli',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
  appealed: 'İtiraz',
  rewarded: 'Ödendi',
  expired: 'Süresi doldu',
  cancelled: 'İptal',
};

const SUBMISSION_STATUSES = Object.keys(STATUS_LABELS) as SubmissionStatus[];

const STATUS_TONES: Record<SubmissionStatus, 'gray' | 'blue' | 'green' | 'red' | 'amber'> = {
  pending: 'amber',
  in_review: 'blue',
  evidence_needed: 'amber',
  approved: 'green',
  rejected: 'red',
  appealed: 'amber',
  rewarded: 'green',
  expired: 'gray',
  cancelled: 'gray',
};

const EVIDENCE_KINDS = ['image', 'video', 'document'] as const;

const REVIEW_ACTIONS: { value: string; label: string }[] = [
  { value: 'approve', label: 'Onayla ve ödülü ver' },
  { value: 'reject', label: 'Reddet' },
  { value: 'request_evidence', label: 'Ek kanıt iste' },
  { value: 'hold', label: 'Şüpheli olarak beklet' },
  { value: 'reopen', label: 'Yeniden incelemeye aç' },
  { value: 'override_reward', label: 'Ödülü elle belirle' },
];

function titleOf(value: Record<string, string> | null | undefined): string {
  return value?.tr || value?.en || Object.values(value ?? {})[0] || '—';
}

function taskTitleOf(value: Record<string, string> | null | undefined): string {
  return titleOf(value);
}

function StatusBadge({ status }: { status: SubmissionStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

function jsonText(value: unknown): string {
  if (!value) return '{}';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return '{}';
  }
}

function parseJson(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function toIsoOrNull(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function TaskEarn() {
  const [tab, setTab] = useTabParam<Tab>(
    ['review', 'tasks', 'campaigns', 'appeals', 'risk', 'referrals', 'report'],
    'review',
  );
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));

  return (
    <>
      <PageHeader
        title="Görev & Kazan"
        subtitle="Instagram, davet, geri bildirim ve hata görevleri; kanıt incelemesi, ödül ve risk yönetimi."
        actions={tab === 'report' ? <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} /> : undefined}
      />

      <InfoBanner title="Ödül güvenliği" tone="info">
        Tüm coin ödülleri sunucuda, mevcut cüzdana tek seferlik ve idempotent olarak yazılır. Mağaza
        yorumları, yıldızlar ve puanlar hiçbir görevde ödüllendirilmez. Şüpheli kanıtlar otomatik
        reddedilmez; manuel incelemeye düşer.
      </InfoBanner>

      <Tabs
        tabs={[
          { id: 'review', label: 'İnceleme' },
          { id: 'tasks', label: 'Görevler' },
          { id: 'campaigns', label: 'Kampanyalar' },
          { id: 'appeals', label: 'İtirazlar' },
          { id: 'risk', label: 'Risk & Ödüller' },
          { id: 'referrals', label: 'Davetler' },
          { id: 'report', label: 'Rapor' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'review' && <ReviewTab />}
      {tab === 'tasks' && <TasksTab />}
      {tab === 'campaigns' && <CampaignsTab />}
      {tab === 'appeals' && <AppealsTab />}
      {tab === 'risk' && <RiskTab />}
      {tab === 'referrals' && <ReferralsTab />}
      {tab === 'report' && <ReportTab from={from} to={to} />}
    </>
  );
}

function ReviewTab() {
  const [status, setStatus] = useState<SubmissionStatus | ''>('pending');
  const [category, setCategory] = useState<EarnCategory | ''>('');
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const list = useAsync<Paged<SubmissionRow>>(
    () =>
      rpc('admin_list_task_earn_submissions', {
        p_status: status || null,
        p_category: category || null,
        p_search: debouncedSearch || null,
        p_suspicious: suspiciousOnly ? true : null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, category, debouncedSearch, suspiciousOnly, offset],
  );

  return (
    <>
      <Card padded={false}>
        <div className="toolbar">
          <input
            className="input"
            placeholder="Kullanıcı, başlık veya metin ara"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as SubmissionStatus | '');
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            {SUBMISSION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as EarnCategory | '');
              setOffset(0);
            }}
          >
            <option value="">Tüm kategoriler</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <label className="check-row">
            <input
              type="checkbox"
              checked={suspiciousOnly}
              onChange={(event) => {
                setSuspiciousOnly(event.target.checked);
                setOffset(0);
              }}
            />
            <span>Yalnızca şüpheli</span>
          </label>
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
                    <th>Tarih</th>
                    <th>Kullanıcı</th>
                    <th>Görev</th>
                    <th>Kategori</th>
                    <th>Kanıt</th>
                    <th>Ödül</th>
                    <th>Durum</th>
                    <th>İnceleme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.submitted_at)}</td>
                      <td>{row.username ? `@${row.username}` : shortId(row.user_id)}</td>
                      <td>
                        {taskTitleOf(row.task_title)}
                        <small className="block muted mono">{row.task_code}</small>
                      </td>
                      <td>{CATEGORY_LABELS[row.category] ?? row.category}</td>
                      <td>{formatNumber(row.evidence_count)}</td>
                      <td>{formatNumber(row.reward_coins)}</td>
                      <td>
                        <StatusBadge status={row.status} />
                        {row.suspicious && (
                          <small className="block">
                            <Badge tone="red">Şüpheli · {row.risk_score}</Badge>
                          </small>
                        )}
                      </td>
                      <td>{formatDateTime(row.review_eligible_at)}</td>
                      <td className="right">
                        <button className="btn tiny" onClick={() => setSelectedId(row.id)}>
                          İncele
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.rows.length === 0 ? (
              <Empty title="Gönderim yok" hint="Seçilen filtrelerde görev gönderimi bulunmuyor." />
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

      {selectedId && (
        <SubmissionModal
          submissionId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={() => list.reload()}
        />
      )}
    </>
  );
}

function SubmissionModal({
  submissionId,
  onClose,
  onChanged,
}: {
  submissionId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const detail = useAsync<SubmissionDetail>(
    () => rpc('admin_get_task_earn_submission', { p_submission_id: submissionId }),
    [submissionId],
  );
  const [action, setAction] = useState('approve');
  const [reason, setReason] = useState('');
  const [coins, setCoins] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [signError, setSignError] = useState<string | null>(null);

  async function openEvidence(path: string | null) {
    if (!path) return;
    setSignError(null);
    const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 120);
    if (error || !data) {
      setSignError(error?.message ?? 'Kanıt bağlantısı oluşturulamadı.');
      return;
    }
    setSigned((prev) => ({ ...prev, [path]: data.signedUrl }));
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function submitReview() {
    const needsReason = action !== 'approve';
    if (needsReason && reason.trim().length < 3) {
      setActionError('Bu karar için en az 3 karakterlik gerekçe zorunludur.');
      return;
    }
    if (action === 'override_reward' && (!coins.trim() || Number(coins) < 1)) {
      setActionError('Elle ödül için geçerli bir coin miktarı girin.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await rpc<{ ok: boolean; already_rewarded?: boolean }>(
        'admin_review_task_earn_submission',
        {
          p_submission_id: submissionId,
          p_action: action,
          p_reason: reason.trim() || null,
          p_coins: action === 'override_reward' ? Number(coins) : null,
        },
      );
      setNotice(
        result.already_rewarded
          ? 'Bu gönderim zaten ödüllendirilmişti; yeni ödeme yapılmadı.'
          : 'Karar kaydedildi, kullanıcıya bildirim gönderildi.',
      );
      setReason('');
      setCoins('');
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const data = detail.data;
  const form = data?.submission.form ?? null;
  const formEntries = useMemo(() => Object.entries(form ?? {}), [form]);

  return (
    <Modal
      open
      wide
      title={data ? `Gönderim · ${taskTitleOf(data.task.title)}` : 'Gönderim incelemesi'}
      subtitle={
        data
          ? `@${data.user?.username ?? shortId(data.submission.user_id as string)} · ${STATUS_LABELS[data.submission.status]}`
          : undefined
      }
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
      {detail.loading && !data && <Loading />}

      {data && (
        <>
          {notice && <div className="alert success">{notice}</div>}

          <div className="stats-grid">
            <Stat label="Durum" value={STATUS_LABELS[data.submission.status]} hint={`Deneme ${data.submission.attempt_no}`} />
            <Stat
              label="Risk skoru"
              value={formatNumber(data.submission.risk_score)}
              hint={data.submission.suspicious ? 'Şüpheli işaretli' : 'Otomatik skor'}
              tone={data.submission.suspicious ? 'danger' : undefined}
            />
            <Stat
              label="Gönderim"
              value={formatDateTime(data.submission.submitted_at)}
              hint={`İnceleme uygun: ${formatDateTime(data.submission.review_eligible_at)}`}
            />
            <Stat
              label="Ödül"
              value={formatNumber(data.task.reward_coins)}
              hint={
                data.reward
                  ? `Kayıt: ${data.reward.status} · ${formatNumber(data.reward.coins)} coin`
                  : 'Henüz ödül kaydı yok'
              }
              tone="accent"
            />
          </div>

          <Card title="Gönderi içeriği">
            {data.submission.title && <p><strong>{data.submission.title}</strong></p>}
            {data.submission.body && <p className="prose">{data.submission.body}</p>}
            {formEntries.length > 0 ? (
              <table>
                <tbody>
                  {formEntries.map(([key, value]) => (
                    <tr key={key}>
                      <td className="muted">{key}</td>
                      <td>{typeof value === 'string' ? value : jsonText(value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">Ek form alanı yok.</p>
            )}
            {data.submission.decision_reason && (
              <InfoBanner title="Son karar gerekçesi" tone="info">
                {data.submission.decision_reason}
              </InfoBanner>
            )}
          </Card>

          <Card title={`Kanıtlar (${data.evidence.length})`}>
            {signError && <div className="alert error">{signError}</div>}
            {data.evidence.length === 0 ? (
              <p className="muted">Bu gönderimde dosya kanıtı yok.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tür</th>
                      <th>Dosya</th>
                      <th>Boyut</th>
                      <th>Hash</th>
                      <th>Not</th>
                      <th>Tarih</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.evidence.map((item) => (
                      <tr key={item.id}>
                        <td>{item.kind}</td>
                        <td className="mono small">{item.storage_path ?? '—'}</td>
                        <td>
                          {item.size_bytes ? `${Math.round(item.size_bytes / 1024)} KB` : '—'}
                        </td>
                        <td className="mono small">{item.content_hash ? shortId(item.content_hash) : '—'}</td>
                        <td>{item.note ?? '—'}</td>
                        <td>{formatDateTime(item.created_at)}</td>
                        <td className="right">
                          {item.storage_path ? (
                            <button className="btn tiny" onClick={() => void openEvidence(item.storage_path)}>
                              Kanıtı aç
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {Object.keys(signed).length > 0 && (
              <p className="muted small">
                İmzalı bağlantılar 120 saniye geçerlidir; kanıt depoya yalnızca yetkili yönetici erişir.
              </p>
            )}
          </Card>

          {data.flags.length > 0 && (
            <Card title="Risk işaretleri">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tür</th>
                      <th>Önem</th>
                      <th>Durum</th>
                      <th>Detay</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.flags.map((flag) => (
                      <tr key={flag.id}>
                        <td>{flag.flag_type}</td>
                        <td>{flag.severity}</td>
                        <td>{flag.status}</td>
                        <td className="mono small">{jsonText(flag.details)}</td>
                        <td>{formatDateTime(flag.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {data.reviews.length > 0 && (
            <Card title="İnceleme geçmişi">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Yönetici</th>
                      <th>İşlem</th>
                      <th>Durum</th>
                      <th>Coin</th>
                      <th>Gerekçe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reviews.map((review) => (
                      <tr key={review.id}>
                        <td>{formatDateTime(review.created_at)}</td>
                        <td>{review.reviewer ? `@${review.reviewer}` : '—'}</td>
                        <td>{review.action}</td>
                        <td>
                          {review.previous_status ?? '—'} → {review.new_status ?? '—'}
                        </td>
                        <td>{formatNumber(review.coins_delta)}</td>
                        <td>{review.reason ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="Karar">
            <div className="form-grid two">
              <Field label="İşlem" required hint="Onay yalnızca inceleme uygunluk zamanı geçtikten sonra çalışır.">
                <select value={action} onChange={(event) => setAction(event.target.value)}>
                  {REVIEW_ACTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              {action === 'override_reward' && (
                <Field label="Coin miktarı" required hint="Sunucu 1-100000 aralığına sabitler.">
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    value={coins}
                    onChange={(event) => setCoins(event.target.value)}
                  />
                </Field>
              )}
            </div>
            <Field
              label="Gerekçe"
              required={action !== 'approve'}
              hint="Kullanıcıya gösterilir ve denetim kaydına yazılır. En az 3 karakter."
            >
              <textarea
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Kararın nedenini yazın…"
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
            <div className="row gap end">
              <button className="btn primary" onClick={() => void submitReview()} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Kararı kaydet'}
              </button>
            </div>
          </Card>

          <JsonBlock value={data.rules} />
        </>
      )}
    </Modal>
  );
}

interface TaskFormState {
  id: string | null;
  code: string;
  category: EarnCategory;
  mode: 'auto' | 'evidence';
  action: 'open' | 'claim' | 'submit' | 'info' | 'invite';
  reward_coins: string;
  target_count: string;
  icon: string;
  image_url: string;
  cta_route: string;
  share_url: string;
  campaign_id: string;
  starts_at: string;
  ends_at: string;
  sort_order: string;
  active: boolean;
  requires_evidence: boolean;
  review_required: boolean;
  evidence_kinds: string[];
  language_codes: string;
  country_codes: string;
  title_en: string;
  title_tr: string;
  description_en: string;
  description_tr: string;
  instructions_en: string;
  instructions_tr: string;
  cta_label_en: string;
  cta_label_tr: string;
  share_text_en: string;
  share_text_tr: string;
  localizations: string;
  rules: TaskRules;
}

const EMPTY_TASK: TaskFormState = {
  id: null,
  code: '',
  category: 'onboarding',
  mode: 'evidence',
  action: 'submit',
  reward_coins: '10',
  target_count: '1',
  icon: '',
  image_url: '',
  cta_route: '',
  share_url: '',
  campaign_id: '',
  starts_at: toLocalInput(new Date().toISOString()),
  ends_at: '',
  sort_order: '100',
  active: true,
  requires_evidence: true,
  review_required: true,
  evidence_kinds: ['image'],
  language_codes: '',
  country_codes: '',
  title_en: '',
  title_tr: '',
  description_en: '',
  description_tr: '',
  instructions_en: '',
  instructions_tr: '',
  cta_label_en: '',
  cta_label_tr: '',
  share_text_en: '',
  share_text_tr: '',
  localizations: '[]',
  rules: {
    daily_submission_limit: 3,
    monthly_submission_limit: 20,
    lifetime_submission_limit: 0,
    daily_reward_coins_limit: 0,
    monthly_reward_coins_limit: 0,
    lifetime_reward_coins_limit: 0,
    hold_hours: 24,
    max_per_hour: 1,
    min_text_length: 10,
    max_text_length: 2000,
    max_evidence_count: 3,
    auto_approve: false,
    allow_appeal: true,
    appeal_window_days: 7,
  },
};

function localized(value: string, language: 'en' | 'tr'): Record<string, string> {
  const result: Record<string, string> = {};
  if (language === 'en' && value.trim()) result.en = value.trim();
  if (language === 'tr' && value.trim()) result.tr = value.trim();
  return result;
}

function instructionsValue(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*[-*\u2022]\s*/, '').trim())
    .filter(Boolean);
}

function tasksToForm(task: TaskRow): TaskFormState {
  const instructions = task.instructions ?? {};
  const instructionText = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value.join('\n') : value ?? '';
  return {
    id: task.id,
    code: task.code,
    category: task.category,
    mode: task.mode === 'auto' ? 'auto' : 'evidence',
    action: (['open', 'claim', 'submit', 'info', 'invite'].includes(task.action)
      ? task.action
      : 'submit') as TaskFormState['action'],
    reward_coins: String(task.reward_coins),
    target_count: '1',
    icon: task.icon ?? '',
    image_url: task.image_url ?? '',
    cta_route: task.cta_route ?? '',
    share_url: task.share_url ?? '',
    campaign_id: task.campaign_id ?? '',
    starts_at: toLocalInput(task.starts_at),
    ends_at: toLocalInput(task.ends_at),
    sort_order: String(task.sort_order),
    active: task.active,
    requires_evidence: task.requires_evidence,
    review_required: task.review_required,
    evidence_kinds: task.evidence_kinds ?? ['image'],
    language_codes: (task.language_codes ?? []).join(', '),
    country_codes: (task.country_codes ?? []).join(', '),
    title_en: task.title?.en ?? '',
    title_tr: task.title?.tr ?? '',
    description_en: task.description?.en ?? '',
    description_tr: task.description?.tr ?? '',
    instructions_en: instructionText(instructions.en),
    instructions_tr: instructionText(instructions.tr),
    cta_label_en: task.cta_label?.en ?? '',
    cta_label_tr: task.cta_label?.tr ?? '',
    share_text_en: task.share_text?.en ?? '',
    share_text_tr: task.share_text?.tr ?? '',
    localizations: '[]',
    rules: { ...EMPTY_TASK.rules, ...task.rules },
  };
}

function TasksTab() {
  const list = useAsync<TaskRow[]>(() => rpc('admin_list_task_earn_tasks'), []);
  const campaigns = useAsync<CampaignRow[]>(() => rpc('admin_list_task_earn_campaigns'), []);
  const [form, setForm] = useState<TaskFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TaskRow | null>(null);

  function startCreate() {
    setFormError(null);
    setForm({ ...EMPTY_TASK, rules: { ...EMPTY_TASK.rules } });
  }

  function startEdit(task: TaskRow) {
    setFormError(null);
    setForm(tasksToForm(task));
  }

  async function save() {
    if (!form) return;
    if (!form.id && !/^[a-z0-9_]{3,40}$/.test(form.code.trim())) {
      setFormError('Kod 3-40 karakter olmalı; küçük harf, rakam ve alt çizgi kullanın.');
      return;
    }
    if (!form.title_en.trim()) {
      setFormError('İngilizce başlık zorunludur.');
      return;
    }
    let localizations: unknown[] = [];
    if (form.localizations.trim() && form.localizations.trim() !== '[]') {
      try {
        const parsed = JSON.parse(form.localizations);
        if (!Array.isArray(parsed)) throw new Error('array');
        localizations = parsed;
      } catch {
        setFormError('Ek diller alanı geçerli bir JSON dizisi olmalıdır.');
        return;
      }
    }
    const languages = form.language_codes
      .split(',')
      .map((code) => code.trim().toLowerCase())
      .filter(Boolean);
    const countries = form.country_codes
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);
    const payload = {
      id: form.id,
      code: form.code.trim(),
      earn_category: form.category,
      mode: form.mode,
      action: form.action,
      reward_coins: Number(form.reward_coins),
      target_count: Number(form.target_count),
      title: {
        ...(form.title_en.trim() ? { en: form.title_en.trim() } : {}),
        ...(form.title_tr.trim() ? { tr: form.title_tr.trim() } : {}),
      },
      description: {
        ...(form.description_en.trim() ? { en: form.description_en.trim() } : {}),
        ...(form.description_tr.trim() ? { tr: form.description_tr.trim() } : {}),
      },
      instructions: {
        ...(form.instructions_en.trim() ? { en: instructionsValue(form.instructions_en) } : {}),
        ...(form.instructions_tr.trim() ? { tr: instructionsValue(form.instructions_tr) } : {}),
      },
      cta_label: {
        ...(form.cta_label_en.trim() ? { en: form.cta_label_en.trim() } : {}),
        ...(form.cta_label_tr.trim() ? { tr: form.cta_label_tr.trim() } : {}),
      },
      share_text: {
        ...(form.share_text_en.trim() ? { en: form.share_text_en.trim() } : {}),
        ...(form.share_text_tr.trim() ? { tr: form.share_text_tr.trim() } : {}),
      },
      icon: form.icon.trim(),
      image_url: form.image_url.trim(),
      cta_route: form.cta_route.trim(),
      share_url: form.share_url.trim(),
      campaign_id: form.campaign_id || null,
      starts_at: toIsoOrNull(form.starts_at),
      ends_at: toIsoOrNull(form.ends_at),
      sort_order: Number(form.sort_order),
      active: form.active,
      requires_evidence: form.requires_evidence,
      review_required: form.review_required,
      evidence_kinds: form.evidence_kinds,
      language_codes: languages,
      country_codes: countries,
      rules: form.rules,
      localizations,
    };
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_upsert_task_earn_task', { p_payload: payload });
      setForm(null);
      setNotice('Görev kaydedildi; değişiklik denetim kaydına yazıldı.');
      list.reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    if (!archiveTarget) return;
    const restoring = Boolean(archiveTarget.archived_at);
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_archive_task_earn_task', {
        p_task_id: archiveTarget.id,
        p_archived: !restoring,
      });
      setArchiveTarget(null);
      setNotice(restoring ? 'Görev arşivden çıkarıldı.' : 'Görev arşivlendi; geçmiş ödüller korunur.');
      list.reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}

      <Card padded={false}>
        <div className="toolbar">
          <span className="muted small">
            Görev koşulları ve ödüller sunucuda doğrulanır; istemci coin miktarını değiştiremez.
          </span>
          <button className="btn primary" onClick={startCreate}>
            Yeni kazanç görevi
          </button>
        </div>

        {list.error && (
          <div className="pad">
            <ErrorBox error={list.error} onRetry={list.reload} />
          </div>
        )}
        {list.loading && !list.data && <Loading />}

        {list.data && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Görev</th>
                  <th>Kategori</th>
                  <th>Mod</th>
                  <th>Ödül</th>
                  <th>Limitler</th>
                  <th>Gönderim / Ödül</th>
                  <th>Coin</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.map((task) => (
                  <tr key={task.id}>
                    <td>
                      {taskTitleOf(task.title)}
                      <small className="block muted mono">{task.code}</small>
                    </td>
                    <td>{CATEGORY_LABELS[task.category]}</td>
                    <td>
                      {task.mode} · {task.action}
                    </td>
                    <td>{formatNumber(task.reward_coins)}</td>
                    <td className="small">
                      Günlük {task.rules.daily_submission_limit} · Aylık {task.rules.monthly_submission_limit}
                      <small className="block muted">
                        Bekletme {task.rules.hold_hours} sa · Kanıt {task.rules.max_evidence_count}
                      </small>
                    </td>
                    <td>
                      {formatNumber(task.stats.submissions)} / {formatNumber(task.stats.rewarded)}
                      <small className="block muted">
                        {formatNumber(task.stats.pending)} bekleyen · {formatNumber(task.stats.held)} bekletilen
                      </small>
                    </td>
                    <td>{formatNumber(task.stats.coins)}</td>
                    <td>
                      {task.archived_at ? (
                        <Badge tone="gray">Arşiv</Badge>
                      ) : (
                        <Badge tone={task.active ? 'green' : 'gray'}>
                          {task.active ? 'Aktif' : 'Pasif'}
                        </Badge>
                      )}
                      {task.stats.held > 0 && (
                        <small className="block">
                          <Badge tone="red">{task.stats.held} bekletilen</Badge>
                        </small>
                      )}
                    </td>
                    <td className="right">
                      <div className="row gap">
                        <button className="btn tiny" onClick={() => startEdit(task)}>
                          Düzenle
                        </button>
                        <button
                          className="btn tiny"
                          onClick={() => {
                            setFormError(null);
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
            {list.data.length === 0 && (
              <Empty title="Kazanç görevi yok" hint="Yeni görev oluşturun." />
            )}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        wide
        title={form?.id ? 'Kazanç görevini düzenle' : 'Yeni kazanç görevi'}
        subtitle="Ödül sunucuda mevcut coin cüzdanına yazılır; fiyatlandırma veya paketler değişmez."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required hint="3-40 karakter; oluşturulduktan sonra değiştirilmez.">
                <input
                  value={form.code}
                  disabled={Boolean(form.id)}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="earn_instagram_story"
                />
              </Field>
              <Field label="Kategori" required>
                <select
                  value={form.category}
                  onChange={(event) =>
                    setForm({ ...form, category: event.target.value as EarnCategory })
                  }
                >
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Mod" required hint="evidence = kanıt + inceleme, auto = gerçek hareketten otomatik.">
                <select
                  value={form.mode}
                  onChange={(event) =>
                    setForm({ ...form, mode: event.target.value as TaskFormState['mode'] })
                  }
                >
                  <option value="evidence">Kanıt + inceleme</option>
                  <option value="auto">Otomatik</option>
                </select>
              </Field>
              <Field label="Eylem" required>
                <select
                  value={form.action}
                  onChange={(event) =>
                    setForm({ ...form, action: event.target.value as TaskFormState['action'] })
                  }
                >
                  <option value="submit">Gönder</option>
                  <option value="claim">Talep et</option>
                  <option value="open">Aç</option>
                  <option value="invite">Davet</option>
                  <option value="info">Bilgi</option>
                </select>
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
              <Field label="Hedef sayı" required>
                <input
                  type="number"
                  min="1"
                  value={form.target_count}
                  onChange={(event) => setForm({ ...form, target_count: event.target.value })}
                />
              </Field>
              <Field label="Başlık (EN)" required>
                <input
                  value={form.title_en}
                  onChange={(event) => setForm({ ...form, title_en: event.target.value })}
                />
              </Field>
              <Field label="Başlık (TR)">
                <input
                  value={form.title_tr}
                  onChange={(event) => setForm({ ...form, title_tr: event.target.value })}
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
              <Field label="Talimatlar (EN)" hint="Her satır bir adımdır.">
                <textarea
                  rows={4}
                  value={form.instructions_en}
                  onChange={(event) => setForm({ ...form, instructions_en: event.target.value })}
                />
              </Field>
              <Field label="Talimatlar (TR)" hint="Her satır bir adımdır.">
                <textarea
                  rows={4}
                  value={form.instructions_tr}
                  onChange={(event) => setForm({ ...form, instructions_tr: event.target.value })}
                />
              </Field>
              <Field label="Buton metni (EN)">
                <input
                  value={form.cta_label_en}
                  onChange={(event) => setForm({ ...form, cta_label_en: event.target.value })}
                />
              </Field>
              <Field label="Buton metni (TR)">
                <input
                  value={form.cta_label_tr}
                  onChange={(event) => setForm({ ...form, cta_label_tr: event.target.value })}
                />
              </Field>
              <Field label="Paylaşım metni (EN)">
                <textarea
                  rows={2}
                  value={form.share_text_en}
                  onChange={(event) => setForm({ ...form, share_text_en: event.target.value })}
                />
              </Field>
              <Field label="Paylaşım metni (TR)">
                <textarea
                  rows={2}
                  value={form.share_text_tr}
                  onChange={(event) => setForm({ ...form, share_text_tr: event.target.value })}
                />
              </Field>
              <Field label="Buton rotası" hint="Örn. /invite veya boş.">
                <input
                  value={form.cta_route}
                  onChange={(event) => setForm({ ...form, cta_route: event.target.value })}
                />
              </Field>
              <Field label="Paylaşım bağlantısı">
                <input
                  value={form.share_url}
                  onChange={(event) => setForm({ ...form, share_url: event.target.value })}
                  placeholder="https://sigochat.com"
                />
              </Field>
              <Field label="Simge (Ionicons)">
                <input
                  value={form.icon}
                  onChange={(event) => setForm({ ...form, icon: event.target.value })}
                  placeholder="logo-instagram"
                />
              </Field>
              <Field label="Görsel URL">
                <input
                  value={form.image_url}
                  onChange={(event) => setForm({ ...form, image_url: event.target.value })}
                  placeholder="https://…"
                />
              </Field>
              <Field label="Kampanya">
                <select
                  value={form.campaign_id}
                  onChange={(event) => setForm({ ...form, campaign_id: event.target.value })}
                >
                  <option value="">Kampanyasız</option>
                  {(campaigns.data ?? []).map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {titleOf(campaign.name)} ({campaign.code})
                    </option>
                  ))}
                </select>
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
              <Field label="Başlangıç">
                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </Field>
              <Field label="Bitiş" hint="Boş = süresiz.">
                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </Field>
              <Field label="Diller" hint="Virgülle ayırın. Boş = tüm diller (en, tr, es, ar, fil, fr, de, pt, ru, hi, id, th, ja, ko, zh).">
                <input
                  value={form.language_codes}
                  onChange={(event) => setForm({ ...form, language_codes: event.target.value })}
                  placeholder="tr, en, ar"
                />
              </Field>
              <Field label="Ülkeler" hint="ISO ülke kodları, virgülle. Boş = tüm ülkeler.">
                <input
                  value={form.country_codes}
                  onChange={(event) => setForm({ ...form, country_codes: event.target.value })}
                  placeholder="TR, DE"
                />
              </Field>
            </div>

            <Field label="Kanıt türleri" hint="Kanıt zorunluysa en az bir tür seçin.">
              <div className="row gap">
                {EVIDENCE_KINDS.map((kind) => (
                  <label key={kind} className="check-row">
                    <input
                      type="checkbox"
                      checked={form.evidence_kinds.includes(kind)}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          evidence_kinds: event.target.checked
                            ? [...form.evidence_kinds, kind]
                            : form.evidence_kinds.filter((item) => item !== kind),
                        })
                      }
                    />
                    <span>{kind}</span>
                  </label>
                ))}
              </div>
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
                  checked={form.requires_evidence}
                  onChange={(event) => setForm({ ...form, requires_evidence: event.target.checked })}
                />
                <span>Kanıt zorunlu</span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.review_required}
                  onChange={(event) => setForm({ ...form, review_required: event.target.checked })}
                />
                <span>Manuel inceleme</span>
              </label>
            </div>

            <h3>Limitler ve ödül kuralları</h3>
            <div className="form-grid two">
              <Field label="Günlük gönderim">
                <input
                  type="number"
                  min="1"
                  value={form.rules.daily_submission_limit}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, daily_submission_limit: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Aylık gönderim">
                <input
                  type="number"
                  min="1"
                  value={form.rules.monthly_submission_limit}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, monthly_submission_limit: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Ömür boyu gönderim" hint="0 = sınırsız.">
                <input
                  type="number"
                  min="0"
                  value={form.rules.lifetime_submission_limit}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, lifetime_submission_limit: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Günlük coin limiti" hint="0 = sınırsız.">
                <input
                  type="number"
                  min="0"
                  value={form.rules.daily_reward_coins_limit}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, daily_reward_coins_limit: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Aylık coin limiti" hint="0 = sınırsız.">
                <input
                  type="number"
                  min="0"
                  value={form.rules.monthly_reward_coins_limit}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, monthly_reward_coins_limit: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Saatlik gönderim">
                <input
                  type="number"
                  min="1"
                  value={form.rules.max_per_hour}
                  onChange={(event) =>
                    setForm({ ...form, rules: { ...form.rules, max_per_hour: Number(event.target.value) } })
                  }
                />
              </Field>
              <Field label="Bekletme (saat)" hint="Instagram 24 saat kuralı için en az 24 önerilir.">
                <input
                  type="number"
                  min="0"
                  value={form.rules.hold_hours}
                  onChange={(event) =>
                    setForm({ ...form, rules: { ...form.rules, hold_hours: Number(event.target.value) } })
                  }
                />
              </Field>
              <Field label="Maks. kanıt">
                <input
                  type="number"
                  min="1"
                  value={form.rules.max_evidence_count}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, max_evidence_count: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Min. metin">
                <input
                  type="number"
                  min="0"
                  value={form.rules.min_text_length}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, min_text_length: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="Maks. metin">
                <input
                  type="number"
                  min="1"
                  value={form.rules.max_text_length}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, max_text_length: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <Field label="İtiraz penceresi (gün)">
                <input
                  type="number"
                  min="1"
                  value={form.rules.appeal_window_days}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      rules: { ...form.rules, appeal_window_days: Number(event.target.value) },
                    })
                  }
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.rules.auto_approve}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        rules: { ...form.rules, auto_approve: event.target.checked },
                      })
                    }
                  />
                  <span>Otomatik onay</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.rules.allow_appeal}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        rules: { ...form.rules, allow_appeal: event.target.checked },
                      })
                    }
                  />
                  <span>İtiraz hakkı</span>
                </label>
              </div>
            </div>

            <Field
              label="Ek diller (JSON)"
              hint='Diller: en, tr, es, ar, fil, fr, de, pt, ru, hi, id, th, ja, ko, zh. Örn. [{"language":"es","title":"…","description":"…","instructions":"…","cta_label":"…"}] — kaydedince görev metinleri bu dile otomatik işlenir.'
            >
              <textarea
                rows={4}
                value={form.localizations}
                onChange={(event) => setForm({ ...form, localizations: event.target.value })}
              />
            </Field>

            {formError && <div className="alert error">{formError}</div>}
          </>
        )}
      </Modal>

      <Modal
        open={Boolean(archiveTarget)}
        title={archiveTarget?.archived_at ? 'Görevi arşivden çıkar' : 'Görevi arşivle'}
        subtitle={
          archiveTarget
            ? `${taskTitleOf(archiveTarget.title)} (${archiveTarget.code}) — geçmiş gönderimler ve ödüller korunur.`
            : undefined
        }
        onClose={() => {
          if (!busy) setArchiveTarget(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setArchiveTarget(null)} disabled={busy}>
              Vazgeç
            </button>
            <button
              className={`btn ${archiveTarget?.archived_at ? 'primary' : 'danger'}`}
              onClick={() => void archive()}
              disabled={busy}
            >
              {busy ? 'İşleniyor…' : archiveTarget?.archived_at ? 'Geri al' : 'Arşivle'}
            </button>
          </div>
        }
      >
        {formError && <div className="alert error">{formError}</div>}
      </Modal>
    </>
  );
}

interface CampaignFormState {
  id: string | null;
  code: string;
  status: string;
  starts_at: string;
  ends_at: string;
  name_en: string;
  name_tr: string;
  description_en: string;
  description_tr: string;
  audience: string;
  config: string;
}

const EMPTY_CAMPAIGN: CampaignFormState = {
  id: null,
  code: '',
  status: 'draft',
  starts_at: toLocalInput(new Date().toISOString()),
  ends_at: '',
  name_en: '',
  name_tr: '',
  description_en: '',
  description_tr: '',
  audience: '{}',
  config: '{}',
};

function CampaignsTab() {
  const list = useAsync<CampaignRow[]>(() => rpc('admin_list_task_earn_campaigns'), []);
  const [form, setForm] = useState<CampaignFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startEdit(campaign: CampaignRow) {
    setFormError(null);
    setForm({
      id: campaign.id,
      code: campaign.code,
      status: campaign.status,
      starts_at: toLocalInput(campaign.starts_at),
      ends_at: toLocalInput(campaign.ends_at),
      name_en: campaign.name?.en ?? '',
      name_tr: campaign.name?.tr ?? '',
      description_en: campaign.description?.en ?? '',
      description_tr: campaign.description?.tr ?? '',
      audience: jsonText(campaign.audience),
      config: jsonText(campaign.config),
    });
  }

  async function save() {
    if (!form) return;
    if (!form.id && !/^[a-z0-9_-]{3,60}$/.test(form.code.trim())) {
      setFormError('Kod 3-60 karakter; küçük harf, rakam, tire ve alt çizgi kullanın.');
      return;
    }
    if (!form.name_en.trim()) {
      setFormError('İngilizce kampanya adı zorunludur.');
      return;
    }
    const audience = parseJson(form.audience);
    const config = parseJson(form.config);
    if (!audience || !config) {
      setFormError('Hedef kitle ve yapılandırma geçerli JSON nesnesi olmalıdır.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_upsert_task_earn_campaign', {
        p_payload: {
          id: form.id,
          code: form.code.trim(),
          status: form.status,
          starts_at: toIsoOrNull(form.starts_at),
          ends_at: toIsoOrNull(form.ends_at),
          name: {
            ...(form.name_en.trim() ? { en: form.name_en.trim() } : {}),
            ...(form.name_tr.trim() ? { tr: form.name_tr.trim() } : {}),
          },
          description: {
            ...(form.description_en.trim() ? { en: form.description_en.trim() } : {}),
            ...(form.description_tr.trim() ? { tr: form.description_tr.trim() } : {}),
          },
          audience,
          config,
        },
      });
      setForm(null);
      setNotice('Kampanya kaydedildi.');
      list.reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <Card padded={false}>
        <div className="toolbar">
          <span className="muted small">Kampanyalar görevleri tarih, ülke ve dil hedeflemesiyle gruplar.</span>
          <button
            className="btn primary"
            onClick={() => {
              setFormError(null);
              setForm({ ...EMPTY_CAMPAIGN, starts_at: toLocalInput(new Date().toISOString()) });
            }}
          >
            Yeni kampanya
          </button>
        </div>
        {list.error && (
          <div className="pad">
            <ErrorBox error={list.error} onRetry={list.reload} />
          </div>
        )}
        {list.loading && !list.data && <Loading />}
        {list.data && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kampanya</th>
                  <th>Durum</th>
                  <th>Başlangıç</th>
                  <th>Bitiş</th>
                  <th>Görev</th>
                  <th>Dağıtılan coin</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.map((campaign) => (
                  <tr key={campaign.id}>
                    <td>
                      {titleOf(campaign.name)}
                      <small className="block muted mono">{campaign.code}</small>
                    </td>
                    <td>
                      <Badge tone={campaign.status === 'active' ? 'green' : 'gray'}>{campaign.status}</Badge>
                    </td>
                    <td>{formatDateTime(campaign.starts_at)}</td>
                    <td>{formatDateTime(campaign.ends_at)}</td>
                    <td>{formatNumber(campaign.task_count)}</td>
                    <td>{formatNumber(campaign.coins)}</td>
                    <td className="right">
                      <button className="btn tiny" onClick={() => startEdit(campaign)}>
                        Düzenle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        wide
        title={form?.id ? 'Kampanyayı düzenle' : 'Yeni kampanya'}
        subtitle="Durum: draft, active, paused, ended."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required>
                <input
                  value={form.code}
                  disabled={Boolean(form.id)}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="task-earn-launch"
                />
              </Field>
              <Field label="Durum">
                <select
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value="draft">Taslak</option>
                  <option value="active">Aktif</option>
                  <option value="paused">Duraklatıldı</option>
                  <option value="ended">Sonlandı</option>
                </select>
              </Field>
              <Field label="Ad (EN)" required>
                <input
                  value={form.name_en}
                  onChange={(event) => setForm({ ...form, name_en: event.target.value })}
                />
              </Field>
              <Field label="Ad (TR)">
                <input
                  value={form.name_tr}
                  onChange={(event) => setForm({ ...form, name_tr: event.target.value })}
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
              <Field label="Başlangıç">
                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </Field>
              <Field label="Bitiş" hint="Boş = süresiz.">
                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Hedef kitle (JSON)" hint='Örn. {"country_codes":["TR"],"languages":["tr"]}'>
              <textarea
                rows={3}
                value={form.audience}
                onChange={(event) => setForm({ ...form, audience: event.target.value })}
              />
            </Field>
            <Field label="Yapılandırma (JSON)" hint="Kampanya özel ayarları; boş bırakılabilir.">
              <textarea
                rows={3}
                value={form.config}
                onChange={(event) => setForm({ ...form, config: event.target.value })}
              />
            </Field>
            {formError && <div className="alert error">{formError}</div>}
          </>
        )}
      </Modal>
    </>
  );
}

function AppealsTab() {
  const [status, setStatus] = useState('pending');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<AppealRow | null>(null);
  const [inspectSubmissionId, setInspectSubmissionId] = useState<string | null>(null);
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useAsync<Paged<AppealRow>>(
    () =>
      rpc('admin_list_task_earn_appeals', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset],
  );

  async function resolve(decision: 'upheld' | 'rejected') {
    if (!selected) return;
    if (resolution.trim().length < 3) {
      setError('Sonuç metni en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_resolve_task_earn_appeal', {
        p_appeal_id: selected.id,
        p_decision: decision,
        p_resolution: resolution.trim(),
      });
      setSelected(null);
      setResolution('');
      setNotice(
        decision === 'upheld'
          ? 'İtiraz kabul edildi ve ödül mevcut cüzdana yazıldı.'
          : 'İtiraz reddedildi; kullanıcıya sonuç bildirildi.',
      );
      list.reload();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <Card padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            <option value="pending">Bekleyen</option>
            <option value="upheld">Kabul edildi</option>
            <option value="rejected">Reddedildi</option>
          </select>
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
                    <th>Tarih</th>
                    <th>Kullanıcı</th>
                    <th>Görev</th>
                    <th>İtiraz</th>
                    <th>Gönderim</th>
                    <th>Kanıt</th>
                    <th>Durum</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.rows.map((appeal) => (
                    <tr key={appeal.id}>
                      <td>{formatDateTime(appeal.created_at)}</td>
                      <td>{appeal.username ? `@${appeal.username}` : shortId(appeal.user_id)}</td>
                      <td>
                        {taskTitleOf(appeal.task_title)}
                        <small className="block muted mono">{appeal.task_code}</small>
                      </td>
                      <td className="small">{appeal.reason}</td>
                      <td>
                        <StatusBadge status={appeal.submission_status} />
                      </td>
                      <td>{formatNumber(appeal.evidence_count)}</td>
                      <td>
                        <Badge
                          tone={
                            appeal.status === 'upheld'
                              ? 'green'
                              : appeal.status === 'rejected'
                                ? 'red'
                                : 'amber'
                          }
                        >
                          {appeal.status}
                        </Badge>
                        {appeal.resolution && (
                          <small className="block muted">{appeal.resolution}</small>
                        )}
                      </td>
                      <td className="right">
                        <div className="row gap">
                          <button className="btn tiny" onClick={() => setSelected(appeal)}>
                            Aç
                          </button>
                          <button
                            className="btn tiny"
                            onClick={() => setInspectSubmissionId(appeal.submission_id)}
                          >
                            Gönderimi incele
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.rows.length === 0 ? (
              <Empty title="İtiraz yok" />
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

      {selected && (
        <Modal
          open
          wide
          title="İtiraz kararı"
          subtitle={`${taskTitleOf(selected.task_title)} · @${selected.username ?? shortId(selected.user_id)}`}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
          footer={
            <div className="row gap end">
              <button className="btn subtle" onClick={() => setSelected(null)} disabled={busy}>
                Kapat
              </button>
              <button
                className="btn danger"
                onClick={() => void resolve('rejected')}
                disabled={busy || selected.status !== 'pending'}
              >
                İtirazı reddet
              </button>
              <button
                className="btn primary"
                onClick={() => void resolve('upheld')}
                disabled={busy || selected.status !== 'pending'}
              >
                İtirazı kabul et
              </button>
            </div>
          }
        >
          <InfoBanner title="Kullanıcı itirazı" tone="info">
            {selected.reason}
          </InfoBanner>
          {selected.decision_reason && (
            <p>
              <strong>Önceki karar:</strong> {selected.decision_reason}
            </p>
          )}
          <Field label="Sonuç metni" required hint="Kullanıcıya gösterilir; en az 3 karakter.">
            <textarea
              rows={3}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
            />
          </Field>
          {error && <div className="alert error">{error}</div>}
        </Modal>
      )}

      {inspectSubmissionId && (
        <SubmissionModal
          submissionId={inspectSubmissionId}
          onClose={() => setInspectSubmissionId(null)}
          onChanged={() => list.reload()}
        />
      )}
    </>
  );
}

function RiskTab() {
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);
  const [releaseTarget, setReleaseTarget] = useState<HeldRewardRow | null>(null);
  const [denyTarget, setDenyTarget] = useState<HeldRewardRow | null>(null);
  const [flagTarget, setFlagTarget] = useState<{ row: RiskFlagRow; decision: 'confirmed' | 'dismissed' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const held = useAsync<Paged<HeldRewardRow>>(
    () => rpc('admin_list_task_earn_held_rewards', { p_limit: LIMIT, p_offset: offset }),
    [offset],
  );
  const flags = useAsync<Paged<RiskFlagRow>>(
    () =>
      rpc('admin_list_task_earn_flags', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: 0,
      }),
    [status],
  );

  async function release(note: string) {
    if (!releaseTarget) return;
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_release_task_earn_reward', {
        p_reward_id: releaseTarget.id,
        p_note: note || null,
      });
      setReleaseTarget(null);
      setNotice('Bekletilen ödül serbest bırakıldı ve mevcut cüzdana yazıldı.');
      held.reload();
      flags.reload();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function deny(note: string) {
    if (!denyTarget) return;
    if (note.trim().length < 3) {
      setError('Ödülü reddetmek için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_deny_task_earn_reward', {
        p_reward_id: denyTarget.id,
        p_note: note.trim(),
      });
      setDenyTarget(null);
      setNotice('Bekletilen ödül reddedildi; coin yüklenmedi.');
      held.reload();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function resolveFlag(note: string) {
    if (!flagTarget) return;
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_resolve_task_earn_flag', {
        p_flag_id: flagTarget.row.id,
        p_decision: flagTarget.decision,
        p_note: note || null,
      });
      setFlagTarget(null);
      setNotice('Risk kararı kaydedildi.');
      flags.reload();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}

      <Card title="Bekletilen ödüller" padded={false}>
        {held.error && (
          <div className="pad">
            <ErrorBox error={held.error} onRetry={held.reload} />
          </div>
        )}
        {held.loading && !held.data && <Loading />}
        {held.data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Kullanıcı</th>
                    <th>Görev</th>
                    <th>Rol</th>
                    <th>Coin</th>
                    <th>Risk</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {held.data.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>
                        {row.username ? `@${row.username}` : shortId(row.user_id)}
                        {row.counterpart_username && (
                          <small className="block muted">Karşı taraf: @{row.counterpart_username}</small>
                        )}
                      </td>
                      <td>{taskTitleOf(row.task_title)}</td>
                      <td>{row.role}</td>
                      <td>{formatNumber(row.coins)}</td>
                      <td className="mono small">{jsonText(row.risk_flags)}</td>
                      <td className="right">
                        <div className="row gap">
                          <button
                            className="btn tiny primary"
                            onClick={() => {
                              setError(null);
                              setReleaseTarget(row);
                            }}
                          >
                            Serbest bırak
                          </button>
                          <button
                            className="btn tiny danger"
                            onClick={() => {
                              setError(null);
                              setDenyTarget(row);
                            }}
                          >
                            Reddet
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {held.data.rows.length === 0 ? (
              <Empty title="Bekletilen ödül yok" />
            ) : (
              <Pager
                total={held.data.total}
                limit={held.data.limit}
                offset={held.data.offset}
                onChange={setOffset}
              />
            )}
          </>
        )}
      </Card>

      <Card title="Risk işaretleri" padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="open">Açık</option>
            <option value="confirmed">Onaylanan</option>
            <option value="dismissed">Reddedilen</option>
            <option value="">Tümü</option>
          </select>
        </div>
        {flags.error && (
          <div className="pad">
            <ErrorBox error={flags.error} onRetry={flags.reload} />
          </div>
        )}
        {flags.loading && !flags.data && <Loading />}
        {flags.data && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kullanıcı</th>
                  <th>Görev</th>
                  <th>Tür</th>
                  <th>Önem</th>
                  <th>Durum</th>
                  <th>Detay</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {flags.data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.username ? `@${row.username}` : shortId(row.user_id)}</td>
                    <td>{taskTitleOf(row.task_title)}</td>
                    <td>{row.flag_type}</td>
                    <td>{row.severity}</td>
                    <td>{row.status}</td>
                    <td className="mono small">{jsonText(row.details)}</td>
                    <td className="right">
                      {row.status === 'open' ? (
                        <div className="row gap">
                          <button
                            className="btn tiny danger"
                            onClick={() => {
                              setError(null);
                              setFlagTarget({ row, decision: 'confirmed' });
                            }}
                          >
                            Onayla
                          </button>
                          <button
                            className="btn tiny"
                            onClick={() => {
                              setError(null);
                              setFlagTarget({ row, decision: 'dismissed' });
                            }}
                          >
                            Geçersiz
                          </button>
                        </div>
                      ) : (
                        row.resolution_note ?? '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReasonModal
        open={Boolean(releaseTarget)}
        title="Bekletilen ödülü serbest bırak"
        description={
          releaseTarget
            ? `${taskTitleOf(releaseTarget.task_title)} · ${formatNumber(releaseTarget.coins)} coin kullanıcının mevcut cüzdanına yazılacak.`
            : undefined
        }
        confirmLabel="Serbest bırak"
        reasonRequired={false}
        busy={busy}
        error={error}
        onCancel={() => setReleaseTarget(null)}
        onConfirm={(note) => void release(note)}
      />

      <ReasonModal
        open={Boolean(denyTarget)}
        title="Bekletilen ödülü reddet"
        description="Coin yüklenmez; karar denetim kaydına yazılır."
        confirmLabel="Ödülü reddet"
        danger
        busy={busy}
        error={error}
        onCancel={() => setDenyTarget(null)}
        onConfirm={(note) => void deny(note)}
      />

      <ReasonModal
        open={Boolean(flagTarget)}
        title={flagTarget?.decision === 'confirmed' ? 'Risk işaretini onayla' : 'Risk işaretini geçersiz say'}
        description={
          flagTarget
            ? `${flagTarget.row.flag_type} · @${flagTarget.row.username ?? shortId(flagTarget.row.user_id)}`
            : undefined
        }
        confirmLabel="Kaydet"
        danger={flagTarget?.decision === 'confirmed'}
        reasonRequired={false}
        busy={busy}
        error={error}
        onCancel={() => setFlagTarget(null)}
        onConfirm={(note) => void resolveFlag(note)}
      />
    </>
  );
}

function ReferralsTab() {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const list = useAsync<Paged<ReferralRow>>(
    () =>
      rpc('admin_list_task_earn_referrals', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar">
        <select
          className="input"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">Tüm durumlar</option>
          <option value="pending">Bekleyen</option>
          <option value="registered">Kayıtlı</option>
          <option value="verified">Doğrulanmış</option>
          <option value="active">Aktif</option>
          <option value="rewarded">Ödüllendirildi</option>
          <option value="suspicious">Şüpheli</option>
          <option value="rejected">Reddedildi</option>
        </select>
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
                  <th>Tarih</th>
                  <th>Davet eden</th>
                  <th>Davet edilen</th>
                  <th>Kod</th>
                  <th>Kaynak</th>
                  <th>Durum</th>
                  <th>Risk</th>
                  <th>Ödüller</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.inviter_username ? `@${row.inviter_username}` : shortId(row.inviter_id)}</td>
                    <td>
                      {row.invitee_username ? `@${row.invitee_username}` : shortId(row.invitee_id)}
                      {row.invitee_verified_at && (
                        <small className="block muted">Doğrulandı: {formatDateTime(row.invitee_verified_at)}</small>
                      )}
                    </td>
                    <td className="mono">{row.referral_code ?? '—'}</td>
                    <td>{row.attribution_source ?? '—'}</td>
                    <td>
                      <Badge
                        tone={
                          row.status === 'rewarded'
                            ? 'green'
                            : row.status === 'suspicious' || row.status === 'rejected'
                              ? 'red'
                              : 'gray'
                        }
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td>
                      {row.risk_score}
                      {row.risk_flags && Object.keys(row.risk_flags).length > 0 && (
                        <small className="block mono muted">{jsonText(row.risk_flags)}</small>
                      )}
                    </td>
                    <td>
                      Davet eden {formatNumber(row.inviter_reward_coins)}
                      <small className="block muted">Davet edilen {formatNumber(row.invitee_reward_coins)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.data.rows.length === 0 ? (
            <Empty title="Davet atfı yok" />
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
  );
}

function ReportTab({ from, to }: { from: string; to: string }) {
  const report = useAsync<EarnReport>(
    () =>
      rpc('admin_task_earn_report', {
        p_from: toIsoStart(from),
        p_to: toIsoEnd(to),
      }),
    [from, to],
  );

  if (report.error) return <ErrorBox error={report.error} onRetry={report.reload} />;
  if (report.loading && !report.data) return <Loading />;
  if (!report.data) return null;
  const data = report.data;

  return (
    <>
      <div className="stats-grid">
        <Stat label="Gönderim" value={formatNumber(data.summary.submissions)} hint={`${formatNumber(data.summary.unique_users)} kullanıcı`} />
        <Stat label="Onaylanan" value={formatNumber(data.summary.rewarded)} hint={`Onay oranı %${data.summary.approval_rate}`} tone="positive" />
        <Stat label="Reddedilen" value={formatNumber(data.summary.rejected)} hint={`${formatNumber(data.summary.pending)} bekleyen`} tone={data.summary.rejected > 0 ? 'danger' : undefined} />
        <Stat label="Dağıtılan coin" value={formatNumber(data.summary.coins_distributed)} hint="Mevcut coin cüzdanına yazıldı" tone="accent" />
        <Stat label="Dönüşüm" value={`%${data.referrals.conversion}`} hint={`${formatNumber(data.referrals.rewarded)} ödüllü davet`} />
        <Stat
          label="Risk"
          value={formatNumber(data.fraud.open)}
          hint={`${formatNumber(data.fraud.held_rewards)} bekletilen ödül`}
          tone={data.fraud.open > 0 ? 'danger' : undefined}
        />
      </div>

      <Card title="Görev bazında" padded={false}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Görev</th>
                <th>Kategori</th>
                <th>Ödül</th>
                <th>Gönderim</th>
                <th>Onay</th>
                <th>Red</th>
                <th>Coin</th>
              </tr>
            </thead>
            <tbody>
              {data.per_task.map((row) => (
                <tr key={row.task_id}>
                  <td>
                    {taskTitleOf(row.title)}
                    <small className="block muted mono">{row.task_code}</small>
                  </td>
                  <td>{CATEGORY_LABELS[row.category] ?? row.category}</td>
                  <td>{formatNumber(row.reward_coins)}</td>
                  <td>{formatNumber(row.submissions)}</td>
                  <td>{formatNumber(row.rewarded)}</td>
                  <td>{formatNumber(row.rejected)}</td>
                  <td>{formatNumber(row.coins)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.per_task.length === 0 && <Empty title="Dönemde görev hareketi yok" />}
      </Card>

      <div className="form-grid two">
        <Card title="Ülke performansı" padded={false}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ülke</th>
                  <th>Gönderim</th>
                  <th>Kullanıcı</th>
                  <th>Coin</th>
                </tr>
              </thead>
              <tbody>
                {data.per_country.map((row) => (
                  <tr key={row.country_code}>
                    <td>{row.country_code}</td>
                    <td>{formatNumber(row.submissions)}</td>
                    <td>{formatNumber(row.users)}</td>
                    <td>{formatNumber(row.coins)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Davet dönüşümü">
          <table>
            <tbody>
              <tr>
                <td className="muted">Kayıt</td>
                <td>{formatNumber(data.referrals.registered)}</td>
              </tr>
              <tr>
                <td className="muted">Doğrulanan</td>
                <td>{formatNumber(data.referrals.verified)}</td>
              </tr>
              <tr>
                <td className="muted">Ödüllendirilen</td>
                <td>{formatNumber(data.referrals.rewarded)}</td>
              </tr>
              <tr>
                <td className="muted">Davet eden coin</td>
                <td>{formatNumber(data.referrals.inviter_coins)}</td>
              </tr>
              <tr>
                <td className="muted">Davet edilen coin</td>
                <td>{formatNumber(data.referrals.invitee_coins)}</td>
              </tr>
              <tr>
                <td className="muted">Risk (onay / geçersiz)</td>
                <td>
                  {formatNumber(data.fraud.confirmed)} / {formatNumber(data.fraud.dismissed)}
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
