import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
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
import { useAsync, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, shortId } from '../lib/format';

type StarTab = 'overview' | 'contests' | 'featured' | 'moderation' | 'settings';
type ContestStatus = 'draft' | 'active' | 'paused' | 'finalized' | 'cancelled';
type FirstPlaceCreditMode = 'auto' | 'manual';
type PlacementType = 'gold' | 'silver' | 'bronze' | 'top_rated' | 'editorial';
type PlacementStatus = 'active' | 'expired' | 'removed';

interface AdminPostMedia {
  kind: string;
  url: string;
  thumb_url: string | null;
}

interface AdminPost {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  caption: string | null;
  status: string;
  created_at: string;
  star_rating_count: number;
  star_average: number | null;
  star_weighted: number | null;
  media: AdminPostMedia[];
}

interface StarSettings {
  enabled: boolean;
  bayesian_m: number;
  default_min_ratings: number;
  top_rated_min_ratings: number;
  default_timezone: string;
  platform_average_fallback: number;
  min_rater_account_age_hours: number;
  rating_max_per_minute: number;
  rating_max_per_hour: number;
  cluster_window_minutes: number;
  cluster_min_count: number;
  default_featured_days: number;
  weekly_gold_coins: number;
  weekly_silver_coins: number;
  weekly_bronze_coins: number;
  weekly_winners_count: number;
  weekly_featured_days: number;
  first_place_credit_mode: FirstPlaceCreditMode;
  updated_at: string | null;
  updated_by: string | null;
}

interface OverviewTotals {
  ratings_total: number;
  ratings_valid: number;
  ratings_invalid: number;
  ratings_24h: number;
  winners_total: number;
  finalized_contests: number;
  pending_rewards: number;
  pending_coins: number;
  distributed_coins: number;
  active_featured: number;
  open_moderation: number;
}

interface OverviewTopPost {
  post_id: string;
  username: string;
  avatar_url: string | null;
  average: number | null;
  rating_count: number;
  weighted: number | null;
}

interface OverviewModeration {
  id: string;
  event_type: string;
  severity: string;
  reason: string | null;
  post_id: string | null;
  created_at: string;
}

interface StarContest {
  id: string;
  title: string;
  status: ContestStatus;
  starts_at: string;
  ends_at: string;
  timezone: string;
  minimum_ratings: number;
  minimum_account_age_days: number;
  minimum_content_age_hours: number;
  winners_count: number;
  gold_coins: number;
  silver_coins: number;
  bronze_coins: number;
  featured_days: number;
  first_place_credit_mode: FirstPlaceCreditMode;
  finalized_at: string | null;
  cancelled_at: string | null;
  results_count: number;
  pending_rewards: number;
  distributed_coins: number;
  created_at: string;
}

interface StarOverview {
  settings: StarSettings;
  totals: OverviewTotals;
  active_contest: StarContest | null;
  top_posts: OverviewTopPost[];
  recent_moderation: OverviewModeration[];
}

interface ContestPage {
  total: number;
  items: StarContest[];
}

interface ContestResult {
  rank: number;
  post_id: string;
  user_id: string;
  final_score: number;
  rating_count: number;
  rating_sum: number;
  finalized_at: string;
  badge_type: 'gold' | 'silver' | 'bronze' | null;
  disqualified: boolean;
  post: AdminPost | null;
}

interface StarReward {
  id: string;
  post_id: string;
  user_id: string;
  username: string;
  reward_type: string;
  reward_rank: number;
  coin_amount: number;
  badge_id: string | null;
  status: 'pending' | 'distributed' | 'cancelled';
  idempotency_key: string;
  created_at: string;
  distributed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  post: AdminPost | null;
}

interface ContestPlacement {
  id: string;
  post_id: string;
  placement_type: PlacementType;
  status: PlacementStatus;
  starts_at: string;
  ends_at: string;
  post: AdminPost | null;
}

interface ContestRankingRow {
  rank: number;
  post_id: string;
  user_id: string;
  final_score: number;
  rating_count: number;
  rating_sum: number;
  post: AdminPost | null;
}

interface ContestDetailData {
  contest: StarContest;
  results: ContestResult[];
  ranking: ContestRankingRow[];
  rewards: StarReward[];
  featured: ContestPlacement[];
  moderation: Array<{
    id: string;
    event_type: string;
    severity: string;
    reason: string | null;
    post_id: string | null;
    rating_id: string | null;
    resolved_at: string | null;
    created_at: string;
  }>;
  stats: {
    results_count: number;
    pending_rewards: number;
    pending_coins: number;
    distributed_coins: number;
  };
}

interface PlacementRow {
  id: string;
  post_id: string;
  contest_id: string | null;
  placement_type: PlacementType;
  status: PlacementStatus;
  starts_at: string;
  ends_at: string;
  post: AdminPost | null;
}

interface PlacementPage {
  total: number;
  items: PlacementRow[];
}

interface ModerationRow {
  id: string;
  event_type: string;
  severity: 'info' | 'warn' | 'critical';
  reason: string | null;
  details: Record<string, unknown> | null;
  post_id: string | null;
  user_id: string | null;
  contest_id: string | null;
  rating_id: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
  post: AdminPost | null;
}

interface ModerationPage {
  total: number;
  items: ModerationRow[];
}

interface StarBadgeRow {
  id: string;
  badge_type: 'gold' | 'silver' | 'bronze';
  name: string;
  description: string | null;
  image_url: string | null;
  accent_color: string;
  is_active: boolean;
}

interface ContestForm {
  id: string | null;
  status: ContestStatus;
  title: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  minimum_ratings: string;
  minimum_account_age_days: string;
  minimum_content_age_hours: string;
  winners_count: string;
  gold_coins: string;
  silver_coins: string;
  bronze_coins: string;
  featured_days: string;
  first_place_credit_mode: FirstPlaceCreditMode;
}

const LIMIT = 20;

const STATUS_LABELS: Record<ContestStatus, string> = {
  draft: 'Taslak',
  active: 'Aktif',
  paused: 'Duraklatıldı',
  finalized: 'Sonuçlandı',
  cancelled: 'İptal',
};

const STATUS_TONES: Record<ContestStatus, 'gray' | 'green' | 'amber' | 'blue' | 'red'> = {
  draft: 'gray',
  active: 'green',
  paused: 'amber',
  finalized: 'blue',
  cancelled: 'red',
};

const PLACEMENT_LABELS: Record<PlacementType, string> = {
  gold: 'Altın',
  silver: 'Gümüş',
  bronze: 'Bronz',
  top_rated: 'En Yüksek Puan',
  editorial: 'Editör Seçimi',
};

const PLACEMENT_STATUS_LABELS: Record<PlacementStatus, string> = {
  active: 'Yayında',
  expired: 'Süresi doldu',
  removed: 'Kaldırıldı',
};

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

function defaultEndLocal(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return toLocalInput(date.toISOString());
}

function emptyContestForm(): ContestForm {
  return {
    id: null,
    status: 'draft',
    title: "Haftanın STAR'ı",
    starts_at: toLocalInput(new Date().toISOString()),
    ends_at: defaultEndLocal(),
    timezone: 'UTC',
    minimum_ratings: '20',
    minimum_account_age_days: '7',
    minimum_content_age_hours: '0',
    winners_count: '3',
    gold_coins: '100',
    silver_coins: '50',
    bronze_coins: '25',
    featured_days: '7',
    first_place_credit_mode: 'auto',
  };
}

function formFromContest(contest: StarContest): ContestForm {
  return {
    id: contest.id,
    status: contest.status,
    title: contest.title,
    starts_at: toLocalInput(contest.starts_at),
    ends_at: toLocalInput(contest.ends_at),
    timezone: contest.timezone,
    minimum_ratings: String(contest.minimum_ratings),
    minimum_account_age_days: String(contest.minimum_account_age_days),
    minimum_content_age_hours: String(contest.minimum_content_age_hours),
    winners_count: String(contest.winners_count),
    gold_coins: String(contest.gold_coins),
    silver_coins: String(contest.silver_coins),
    bronze_coins: String(contest.bronze_coins),
    featured_days: String(contest.featured_days),
    first_place_credit_mode: contest.first_place_credit_mode ?? 'auto',
  };
}

function score(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(3);
}

function PostCell({ post }: { post: AdminPost | null }) {
  if (!post) return <span className="muted">—</span>;
  const media = post.media?.[0];
  const thumb = media?.thumb_url || (media?.kind === 'photo' ? media.url : null);
  return (
    <div className="row gap">
      {thumb ? (
        <img
          src={thumb}
          alt=""
          style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover', flex: '0 0 auto' }}
        />
      ) : (
        <span className="empty-mark" style={{ width: 34, height: 34, fontSize: 12 }}>
          ∅
        </span>
      )}
      <div>
        <strong>@{post.username}</strong>
        <small className="block muted mono">{shortId(post.id)}</small>
      </div>
    </div>
  );
}

export function Star() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useTabParam<StarTab>(
    ['overview', 'contests', 'featured', 'moderation', 'settings'],
    'overview',
  );

  return (
    <>
      <PageHeader
        title="SIGO STAR"
        subtitle="İçerik puanlama, haftalık yarışmalar, ödüller, öne çıkanlar ve bütünlük denetimi."
      />

      <Tabs
        tabs={[
          { id: 'overview', label: 'Genel Bakış' },
          { id: 'contests', label: 'Yarışmalar' },
          { id: 'featured', label: 'Öne Çıkanlar' },
          { id: 'moderation', label: 'Bütünlük' },
          { id: 'settings', label: 'Ayarlar & Rozetler' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'overview' && <OverviewPanel onOpenContests={() => setTab('contests')} />}
      {tab === 'contests' && <ContestsPanel canManage={hasPermission('star.manage')} />}
      {tab === 'featured' && <FeaturedPanel canManage={hasPermission('star.manage')} />}
      {tab === 'moderation' && <ModerationPanel canManage={hasPermission('star.manage')} />}
      {tab === 'settings' && <SettingsPanel canManage={hasPermission('star.manage')} />}
    </>
  );
}

function OverviewPanel({ onOpenContests }: { onOpenContests: () => void }) {
  const overview = useAsync<StarOverview>(() => rpc('admin_star_overview'), []);

  if (overview.loading && !overview.data) return <Loading label="STAR özeti yükleniyor…" />;
  if (overview.error) return <ErrorBox error={overview.error} onRetry={overview.reload} />;
  if (!overview.data) return null;

  const { totals, settings, active_contest: activeContest } = overview.data;

  return (
    <>
      <div className="stats-grid">
        <Stat
          label="Geçerli puan"
          value={formatNumber(totals.ratings_valid)}
          hint={`${formatNumber(totals.ratings_total)} toplam · ${formatNumber(totals.ratings_24h)} son 24 saat`}
          tone="accent"
        />
        <Stat
          label="Geçersiz kılınan"
          value={formatNumber(totals.ratings_invalid)}
          hint="Moderasyon ve bütünlük kontrolleri"
          tone={totals.ratings_invalid > 0 ? 'warning' : undefined}
        />
        <Stat
          label="Kazanan kaydı"
          value={formatNumber(totals.winners_total)}
          hint={`${formatNumber(totals.finalized_contests)} sonuçlanmış yarışma`}
          tone="positive"
        />
        <Stat
          label="Bekleyen ödül"
          value={formatNumber(totals.pending_rewards)}
          hint={`${formatNumber(totals.pending_coins)} coin dağıtım bekliyor`}
          tone={totals.pending_rewards > 0 ? 'warning' : undefined}
        />
        <Stat
          label="Dağıtılan ödül"
          value={formatNumber(totals.distributed_coins)}
          hint="Coin, cüzdan defterine işlendi"
        />
        <Stat
          label="Yayındaki öne çıkarma"
          value={formatNumber(totals.active_featured)}
          hint={settings.enabled ? 'SIGO STAR açık' : 'SIGO STAR kapalı'}
          tone={settings.enabled ? 'positive' : 'danger'}
        />
        <Stat
          label="Açık bütünlük kaydı"
          value={formatNumber(totals.open_moderation)}
          hint="İnceleme bekleyen olay"
          tone={totals.open_moderation > 0 ? 'danger' : undefined}
        />
        <Stat
          label="Bayesian m / platform ort."
          value={`${formatNumber(settings.bayesian_m)} / ${Number(settings.platform_average_fallback).toFixed(2)}`}
          hint={`Ağırlıklı skor: v/(v+m) · R + m/(v+m) · C`}
        />
      </div>

      <Card
        title="Aktif yarışma"
        actions={
          <button className="btn small" onClick={onOpenContests}>
            Yarışmalara git
          </button>
        }
      >
        {activeContest ? (
          <div className="row gap" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div>
              <strong>{activeContest.title}</strong>
              <small className="block muted">
                {formatDateTime(activeContest.starts_at)} → {formatDateTime(activeContest.ends_at)} ·{' '}
                {activeContest.timezone}
              </small>
            </div>
            <div className="row gap">
              <Badge tone="green">Aktif</Badge>
              <Badge tone="blue">{formatNumber(activeContest.results_count)} sonuç</Badge>
              <Badge tone="amber">{formatNumber(activeContest.pending_rewards)} bekleyen ödül</Badge>
            </div>
          </div>
        ) : (
          <Empty title="Aktif yarışma yok" hint="Yarışmalar sekmesinden yeni bir hafta başlatabilirsiniz." />
        )}
      </Card>

      <Card title="En yüksek ağırlıklı puan" padded={false}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Gönderi</th>
                <th>Ortalama</th>
                <th>Puan</th>
                <th>Ağırlıklı</th>
              </tr>
            </thead>
            <tbody>
              {overview.data.top_posts.map((row) => (
                <tr key={row.post_id}>
                  <td>
                    <strong>@{row.username}</strong>
                    <small className="block muted mono">{shortId(row.post_id)}</small>
                  </td>
                  <td>{row.average === null ? '—' : Number(row.average).toFixed(2)}</td>
                  <td>{formatNumber(row.rating_count)}</td>
                  <td className="mono">{score(row.weighted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {overview.data.top_posts.length === 0 && <Empty title="Henüz puanlanmış gönderi yok" />}
      </Card>

      <Card title="Son bütünlük olayları" padded={false}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tür</th>
                <th>Önem</th>
                <th>Gönderi</th>
                <th>Tarih</th>
              </tr>
            </thead>
            <tbody>
              {overview.data.recent_moderation.map((row) => (
                <tr key={row.id}>
                  <td>{row.event_type}</td>
                  <td>
                    <Badge tone={row.severity === 'critical' ? 'red' : row.severity === 'warn' ? 'amber' : 'gray'}>
                      {row.severity}
                    </Badge>
                  </td>
                  <td className="mono">{shortId(row.post_id)}</td>
                  <td>{formatDateTime(row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {overview.data.recent_moderation.length === 0 && <Empty title="Açık bütünlük olayı yok" />}
      </Card>
    </>
  );
}

function ContestsPanel({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<ContestForm | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ kind: 'finalize' | 'cancel'; contest: StarContest } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useAsync<ContestPage>(
    () => rpc('admin_list_star_contests', { p_status: status || null, p_limit: LIMIT, p_offset: offset }),
    [status, offset],
  );

  async function changeStatus(kind: 'start' | 'resume' | 'pause', contest: StarContest) {
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_star_contest_status', {
        p_contest_id: contest.id,
        p_action: kind,
        p_reason: null,
      });
      setNotice(
        kind === 'pause'
          ? 'Yarışma duraklatıldı.'
          : kind === 'resume'
            ? 'Yarışma devam ediyor.'
            : 'Yarışma başlatıldı.',
      );
      list.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmStatus(reason: string) {
    if (!confirmAction) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_star_contest_status', {
        p_contest_id: confirmAction.contest.id,
        p_action: confirmAction.kind,
        p_reason: reason || null,
      });
      setNotice(confirmAction.kind === 'finalize' ? 'Yarışma sonuçlandırıldı.' : 'Yarışma iptal edildi.');
      setConfirmAction(null);
      list.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!form) return;
    if (form.title.trim().length === 0) {
      setActionError('Başlık zorunludur.');
      return;
    }
    const starts = toIsoOrNull(form.starts_at);
    const ends = toIsoOrNull(form.ends_at);
    if (!starts || !ends) {
      setActionError('Başlangıç ve bitiş zamanı zorunludur.');
      return;
    }
    if (new Date(ends).getTime() <= new Date(starts).getTime()) {
      setActionError('Bitiş zamanı başlangıçtan sonra olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      if (form.id) {
        const activeEdit = form.status === 'active';
        await rpc('admin_update_star_contest', {
          p_contest_id: form.id,
          p_patch: activeEdit
            ? {
                gold_coins: Number(form.gold_coins),
                silver_coins: Number(form.silver_coins),
                bronze_coins: Number(form.bronze_coins),
                first_place_credit_mode: form.first_place_credit_mode,
              }
            : {
                title: form.title.trim(),
                starts_at: starts,
                ends_at: ends,
                timezone: form.timezone.trim() || 'UTC',
                minimum_ratings: Number(form.minimum_ratings),
                minimum_account_age_days: Number(form.minimum_account_age_days),
                minimum_content_age_hours: Number(form.minimum_content_age_hours),
                winners_count: Number(form.winners_count),
                gold_coins: Number(form.gold_coins),
                silver_coins: Number(form.silver_coins),
                bronze_coins: Number(form.bronze_coins),
                featured_days: Number(form.featured_days),
                first_place_credit_mode: form.first_place_credit_mode,
              },
        });
      } else {
        await rpc('admin_create_star_contest', {
          p_title: form.title.trim(),
          p_starts_at: starts,
          p_ends_at: ends,
          p_timezone: form.timezone.trim() || 'UTC',
          p_minimum_ratings: Number(form.minimum_ratings),
          p_minimum_account_age_days: Number(form.minimum_account_age_days),
          p_minimum_content_age_hours: Number(form.minimum_content_age_hours),
          p_winners_count: Number(form.winners_count),
          p_gold_coins: Number(form.gold_coins),
          p_silver_coins: Number(form.silver_coins),
          p_bronze_coins: Number(form.bronze_coins),
          p_featured_days: Number(form.featured_days),
          p_configuration: { first_place_credit_mode: form.first_place_credit_mode },
        });
      }
      setNotice(form.id ? 'Yarışma güncellendi.' : 'Yarışma taslak olarak oluşturuldu.');
      setForm(null);
      list.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !form && !confirmAction && <div className="alert error">{actionError}</div>}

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
            {(Object.keys(STATUS_LABELS) as ContestStatus[]).map((key) => (
              <option key={key} value={key}>
                {STATUS_LABELS[key]}
              </option>
            ))}
          </select>
          {canManage && (
            <button
              className="btn primary"
              onClick={() => {
                setActionError(null);
                setForm(emptyContestForm());
              }}
            >
              Yeni yarışma
            </button>
          )}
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
                    <th>Yarışma</th>
                    <th>Durum</th>
                    <th>Dönem</th>
                    <th>Eşikler</th>
                    <th>Ödüller</th>
                    <th>Sonuç</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((contest) => (
                    <tr key={contest.id}>
                      <td>
                        <strong>{contest.title}</strong>
                        <small className="block muted mono">{shortId(contest.id)}</small>
                      </td>
                      <td>
                        <Badge tone={STATUS_TONES[contest.status]}>{STATUS_LABELS[contest.status]}</Badge>
                      </td>
                      <td>
                        {formatDateTime(contest.starts_at)}
                        <small className="block muted">→ {formatDateTime(contest.ends_at)}</small>
                        <small className="block muted">{contest.timezone}</small>
                      </td>
                      <td>
                        ≥{formatNumber(contest.minimum_ratings)} puan
                        <small className="block muted">
                          hesap {contest.minimum_account_age_days}g · içerik {contest.minimum_content_age_hours}s
                        </small>
                      </td>
                      <td>
                        {formatNumber(contest.gold_coins)} / {formatNumber(contest.silver_coins)} /{' '}
                        {formatNumber(contest.bronze_coins)}
                        <small className="block muted">
                          {contest.winners_count} kazanan · {contest.featured_days}g öne çıkarma · 1. sıra{' '}
                          {contest.first_place_credit_mode === 'manual' ? 'manuel' : 'otomatik'}
                        </small>
                      </td>
                      <td>
                        {formatNumber(contest.results_count)}
                        <small className="block muted">
                          {formatNumber(contest.pending_rewards)} bekleyen · {formatNumber(contest.distributed_coins)} dağıtıldı
                        </small>
                      </td>
                      <td className="right">
                        <div className="row gap end" style={{ flexWrap: 'wrap' }}>
                          <button className="btn tiny" onClick={() => setDetailId(contest.id)}>
                            Detay
                          </button>
                          {canManage && contest.status === 'draft' && (
                            <>
                              <button className="btn tiny" onClick={() => setForm(formFromContest(contest))}>
                                Düzenle
                              </button>
                              <button
                                className="btn tiny primary"
                                disabled={busy}
                                onClick={() => void changeStatus('start', contest)}
                              >
                                Başlat
                              </button>
                            </>
                          )}
                          {canManage && contest.status === 'paused' && (
                            <>
                              <button className="btn tiny" onClick={() => setForm(formFromContest(contest))}>
                                Düzenle
                              </button>
                              <button
                                className="btn tiny primary"
                                disabled={busy}
                                onClick={() => void changeStatus('resume', contest)}
                              >
                                Devam
                              </button>
                            </>
                          )}
                          {canManage && contest.status === 'active' && (
                            <>
                              <button className="btn tiny" onClick={() => setForm(formFromContest(contest))}>
                                Düzenle
                              </button>
                              <button
                                className="btn tiny"
                                disabled={busy}
                                onClick={() => void changeStatus('pause', contest)}
                              >
                                Duraklat
                              </button>
                            </>
                          )}
                          {canManage && (contest.status === 'active' || contest.status === 'paused') && (
                            <button
                              className="btn tiny"
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ kind: 'finalize', contest });
                              }}
                            >
                              Sonuçlandır
                            </button>
                          )}
                          {canManage && contest.status !== 'finalized' && contest.status !== 'cancelled' && (
                            <button
                              className="btn tiny danger"
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ kind: 'cancel', contest });
                              }}
                            >
                              İptal
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.items.length === 0 && <Empty title="Yarışma bulunamadı" />}
            <Pager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        title={
          form?.id
            ? form.status === 'active'
              ? 'Aktif yarışmanın ödüllerini düzenle'
              : 'Yarışmayı düzenle'
            : 'Yeni haftalık yarışma'
        }
        subtitle={
          form?.status === 'active'
            ? 'Aktif yarışmada yalnızca 1./2./3. sıra coin ödülleri ve 1. sıra ödül modu değiştirilebilir; değişiklik finalde kazananlara yansır.'
            : 'Yarışma taslak olarak oluşturulur; başlatmadan önce kuralları gözden geçirin.'
        }
        onClose={() => {
          if (!busy) setForm(null);
        }}
        wide
        footer={
          <div className="row gap end">
            <button className="btn subtle" disabled={busy} onClick={() => setForm(null)}>
              Vazgeç
            </button>
            <button className="btn primary" disabled={busy} onClick={() => void save()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            {actionError && <div className="alert error">{actionError}</div>}
            <div className="form-grid two">
              <Field label="Başlık" required>
                <input
                  className="input"
                  value={form.title}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                />
              </Field>
              <Field label="Saat dilimi" hint="IANA dilimi; varsayılan UTC">
                <input
                  className="input"
                  value={form.timezone}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, timezone: event.target.value })}
                />
              </Field>
              <Field label="Başlangıç" required>
                <input
                  className="input"
                  type="datetime-local"
                  value={form.starts_at}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </Field>
              <Field label="Bitiş" required>
                <input
                  className="input"
                  type="datetime-local"
                  value={form.ends_at}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </Field>
              <Field label="Minimum puan sayısı">
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={form.minimum_ratings}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, minimum_ratings: event.target.value })}
                />
              </Field>
              <Field label="Kazanan sayısı">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={10}
                  value={form.winners_count}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, winners_count: event.target.value })}
                />
              </Field>
              <Field label="Minimum hesap yaşı (gün)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={form.minimum_account_age_days}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, minimum_account_age_days: event.target.value })}
                />
              </Field>
              <Field label="Minimum içerik yaşı (saat)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={form.minimum_content_age_hours}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, minimum_content_age_hours: event.target.value })}
                />
              </Field>
              <Field label="Altın ödülü (coin)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={form.gold_coins}
                  onChange={(event) => setForm({ ...form, gold_coins: event.target.value })}
                />
              </Field>
              <Field label="Gümüş ödülü (coin)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={form.silver_coins}
                  onChange={(event) => setForm({ ...form, silver_coins: event.target.value })}
                />
              </Field>
              <Field label="Bronz ödülü (coin)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={form.bronze_coins}
                  onChange={(event) => setForm({ ...form, bronze_coins: event.target.value })}
                />
              </Field>
              <Field label="Öne çıkarma süresi (gün)">
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={90}
                  value={form.featured_days}
                  disabled={form.status === 'active'}
                  onChange={(event) => setForm({ ...form, featured_days: event.target.value })}
                />
              </Field>
              <Field
                label="1. sıra coin ödülü"
                hint="Manuel seçilirse 1. sıranın coin ödülü finalizasyonda otomatik yüklenmez; admin panelinden elle dağıtılır."
              >
                <select
                  className="input"
                  value={form.first_place_credit_mode}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      first_place_credit_mode: event.target.value as FirstPlaceCreditMode,
                    })
                  }
                >
                  <option value="auto">Otomatik yükleme</option>
                  <option value="manual">Manuel dağıtım</option>
                </select>
              </Field>
            </div>
            <InfoBanner>
              Sıralama yalnızca geçerli ve tekil puanlayıcıların ağırlıklı skoruyla hesaplanır; görüntüleme
              sayısı sıralamaya etki etmez. Sonuçlandırma işlemi kazananları, rozetleri ve öne çıkarmayı
              oluşturur; coin ödülleri seçilen 1. sıra moduna göre otomatik yüklenir veya manuel dağıtım
              bekler.
            </InfoBanner>
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(confirmAction)}
        title={confirmAction?.kind === 'finalize' ? 'Yarışmayı sonuçlandır' : 'Yarışmayı iptal et'}
        description={
          confirmAction?.kind === 'finalize'
            ? 'Kazananlar hesaplanacak, rozetler ve öne çıkarma kayıtları oluşturulacak.'
            : 'Yarışma iptal edilecek; sonuçlanmış yarışmalar iptal edilemez.'
        }
        confirmLabel={confirmAction?.kind === 'finalize' ? 'Sonuçlandır' : 'İptal et'}
        danger={confirmAction?.kind === 'cancel'}
        reasonRequired={confirmAction?.kind === 'finalize'}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setConfirmAction(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void confirmStatus(reason)}
      />

      {detailId && (
        <ContestDetailModal
          contestId={detailId}
          canManage={canManage}
          onClose={() => setDetailId(null)}
          onChanged={() => list.reload()}
        />
      )}
    </>
  );
}

function ContestDetailModal({
  contestId,
  canManage,
  onClose,
  onChanged,
}: {
  contestId: string;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const detail = useAsync<ContestDetailData>(() => rpc('admin_star_contest_get', { p_contest_id: contestId }), [
    contestId,
  ]);
  const [distributing, setDistributing] = useState<string | null>(null);
  const [modeSaving, setModeSaving] = useState(false);
  const [coinDraft, setCoinDraft] = useState<{ gold: string; silver: string; bronze: string } | null>(null);
  const [coinSaving, setCoinSaving] = useState(false);
  const [disqualify, setDisqualify] = useState<{ post_id: string } | null>(null);
  const [removeFeatured, setRemoveFeatured] = useState(true);
  const [invalidateRatings, setInvalidateRatings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function distribute(rewardIds: string[] | null) {
    setDistributing(rewardIds ? rewardIds[0] : 'all');
    setActionError(null);
    setNotice(null);
    try {
      const result = (await rpc('admin_distribute_star_rewards', {
        p_contest_id: contestId,
        p_reward_ids: rewardIds,
      })) as { distributed?: number; coins?: number } | null;
      setNotice(
        `Ödüller dağıtıldı${result?.distributed ? ` · ${result.distributed} kayıt` : ''}${
          result?.coins ? ` · ${formatNumber(result.coins)} coin` : ''
        }.`,
      );
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setDistributing(null);
    }
  }

  async function changeMode(mode: FirstPlaceCreditMode) {
    if (!detail.data || modeSaving) return;
    setModeSaving(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_update_star_contest', {
        p_contest_id: contestId,
        p_patch: { first_place_credit_mode: mode },
      });
      setNotice(
        mode === 'manual'
          ? '1. sıra coin ödülü manuel dağıtıma alındı.'
          : '1. sıra coin ödülü otomatik yüklemeye alındı.',
      );
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setModeSaving(false);
    }
  }

  async function saveCoins() {
    if (!detail.data || !coinDraft || coinSaving) return;
    const gold = Number(coinDraft.gold);
    const silver = Number(coinDraft.silver);
    const bronze = Number(coinDraft.bronze);
    if (![gold, silver, bronze].every((value) => Number.isInteger(value) && value >= 0 && value <= 10000000)) {
      setActionError('Coin ödülleri 0 ile 10.000.000 arasında tam sayı olmalıdır.');
      return;
    }
    setCoinSaving(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_update_star_contest', {
        p_contest_id: contestId,
        p_patch: { gold_coins: gold, silver_coins: silver, bronze_coins: bronze },
      });
      setNotice('Ödül coinleri güncellendi; finalde kazananlara yeni tutarlar yüklenir.');
      setCoinDraft(null);
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setCoinSaving(false);
    }
  }

  async function confirmDisqualify(reason: string) {
    if (!disqualify) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = (await rpc('admin_disqualify_star_post', {
        p_post_id: disqualify.post_id,
        p_contest_id: contestId,
        p_reason: reason,
        p_remove_featured: removeFeatured,
        p_invalidate_ratings: invalidateRatings,
      })) as { invalidated_ratings?: number; removed_featured?: number } | null;
      setNotice(
        `Gönderi diskalifiye edildi${result?.removed_featured ? ` · ${result.removed_featured} öne çıkarma kaldırıldı` : ''}${
          result?.invalidated_ratings ? ` · ${result.invalidated_ratings} puan geçersiz` : ''
        }.`,
      );
      setDisqualify(null);
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const data = detail.data;
  const isLiveContest = data
    ? data.contest.status === 'draft' ||
      data.contest.status === 'active' ||
      data.contest.status === 'paused'
    : false;
  const canEditMode =
    canManage && data ? data.contest.status !== 'finalized' && data.contest.status !== 'cancelled' : false;

  return (
    <>
      <Modal
        open
        wide
        title={data?.contest.title ?? 'Yarışma detayı'}
        subtitle={
          data
            ? `${STATUS_LABELS[data.contest.status]} · ${formatDateTime(data.contest.starts_at)} → ${formatDateTime(
                data.contest.ends_at,
              )}`
            : undefined
        }
        onClose={onClose}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={onClose}>
              Kapat
            </button>
            {canManage && data && data.stats.pending_rewards > 0 && (
              <button
                className="btn primary"
                disabled={distributing !== null}
                onClick={() => void distribute(null)}
              >
                {distributing === 'all'
                  ? 'Dağıtılıyor…'
                  : `Bekleyen ${data.stats.pending_rewards} ödülü dağıt`}
              </button>
            )}
          </div>
        }
      >
        {detail.loading && !data && <Loading />}
        {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
        {notice && <div className="alert success">{notice}</div>}
        {actionError && !disqualify && <div className="alert error">{actionError}</div>}

        {data && (
          <>
            <div className="stats-grid">
              <Stat label="Sonuç" value={formatNumber(data.stats.results_count)} />
              <Stat label="Bekleyen ödül" value={formatNumber(data.stats.pending_rewards)} tone="warning" />
              <Stat label="Bekleyen coin" value={formatNumber(data.stats.pending_coins)} tone="warning" />
              <Stat label="Dağıtılan coin" value={formatNumber(data.stats.distributed_coins)} tone="positive" />
            </div>

            <Card
              title="1. sıra coin ödülü"
              subtitle="Manuel modda 1. sıranın coin ödülü finalizasyonda otomatik yüklenmez; Ödüller bölümünden elle dağıtılır."
            >
              <div className="row gap">
                <select
                  className="input"
                  value={data.contest.first_place_credit_mode ?? 'auto'}
                  disabled={!canEditMode || modeSaving}
                  onChange={(event) => void changeMode(event.target.value as FirstPlaceCreditMode)}
                  style={{ maxWidth: 280 }}
                >
                  <option value="auto">Otomatik yükleme</option>
                  <option value="manual">Manuel dağıtım</option>
                </select>
                {modeSaving && <span className="muted">Kaydediliyor…</span>}
              </div>
            </Card>

            <Card
              title="Ödül coinleri (1./2./3. sıra)"
              subtitle="Değişiklikler finalizasyonda kazananlara bu tutarlarla yüklenir. Haftalık varsayılanları Ayarlar sekmesinden değiştirmek bu hafta otomatik açılan yarışmayı da günceller."
            >
              <div className="form-grid two">
                <Field label="1. sıra (altın) coin">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={10000000}
                    disabled={!canEditMode || coinSaving}
                    value={coinDraft ? coinDraft.gold : String(data.contest.gold_coins)}
                    onChange={(event) =>
                      setCoinDraft({
                        gold: event.target.value,
                        silver: coinDraft ? coinDraft.silver : String(data.contest.silver_coins),
                        bronze: coinDraft ? coinDraft.bronze : String(data.contest.bronze_coins),
                      })
                    }
                  />
                </Field>
                <Field label="2. sıra (gümüş) coin">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={10000000}
                    disabled={!canEditMode || coinSaving}
                    value={coinDraft ? coinDraft.silver : String(data.contest.silver_coins)}
                    onChange={(event) =>
                      setCoinDraft({
                        gold: coinDraft ? coinDraft.gold : String(data.contest.gold_coins),
                        silver: event.target.value,
                        bronze: coinDraft ? coinDraft.bronze : String(data.contest.bronze_coins),
                      })
                    }
                  />
                </Field>
                <Field label="3. sıra (bronz) coin">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={10000000}
                    disabled={!canEditMode || coinSaving}
                    value={coinDraft ? coinDraft.bronze : String(data.contest.bronze_coins)}
                    onChange={(event) =>
                      setCoinDraft({
                        gold: coinDraft ? coinDraft.gold : String(data.contest.gold_coins),
                        silver: coinDraft ? coinDraft.silver : String(data.contest.silver_coins),
                        bronze: event.target.value,
                      })
                    }
                  />
                </Field>
              </div>
              {canEditMode && (
                <div className="row gap" style={{ marginTop: 10, alignItems: 'center' }}>
                  <button className="btn primary" disabled={coinSaving} onClick={() => void saveCoins()}>
                    {coinSaving ? 'Kaydediliyor…' : 'Ödül coinlerini kaydet'}
                  </button>
                  {coinDraft && !coinSaving && (
                    <button className="btn subtle" onClick={() => setCoinDraft(null)}>
                      Sıfırla
                    </button>
                  )}
                </div>
              )}
            </Card>

            {isLiveContest ? (
              <Card title="Canlı sıralama" padded={false}>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Gönderi</th>
                        <th>Ortalama</th>
                        <th>Puan</th>
                        <th>Skor</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.ranking.map((row) => (
                        <tr key={`${row.rank}:${row.post_id}`}>
                          <td>
                            <Badge tone={row.rank === 1 ? 'amber' : row.rank === 2 ? 'slate' : row.rank === 3 ? 'red' : 'gray'}>
                              {row.rank}
                            </Badge>
                          </td>
                          <td>
                            <PostCell post={row.post} />
                          </td>
                          <td>
                            {row.rating_count > 0 ? (row.rating_sum / row.rating_count).toFixed(2) : '—'}
                          </td>
                          <td>{formatNumber(row.rating_count)}</td>
                          <td className="mono">{score(row.final_score)}</td>
                          <td className="right">
                            {canManage && (
                              <button
                                className="btn tiny danger"
                                onClick={() => {
                                  setActionError(null);
                                  setRemoveFeatured(true);
                                  setInvalidateRatings(false);
                                  setDisqualify({ post_id: row.post_id });
                                }}
                              >
                                Sıralamadan kaldır
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.ranking.length === 0 && (
                  <Empty
                    title="Canlı sıralama yok"
                    hint="Yeterli geçerli puan toplandığında gönderiler burada sıralanır."
                  />
                )}
              </Card>
            ) : null}

            {!isLiveContest && (
            <Card title="Sonuçlanmış sıralama" padded={false}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Gönderi</th>
                      <th>Ortalama</th>
                      <th>Puan</th>
                      <th>Skor</th>
                      <th>Durum</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.results.map((row) => (
                      <tr key={`${row.rank}:${row.post_id}`}>
                        <td>
                          <Badge
                            tone={
                              row.badge_type === 'gold'
                                ? 'amber'
                                : row.badge_type === 'silver'
                                  ? 'slate'
                                  : row.badge_type === 'bronze'
                                    ? 'red'
                                    : 'gray'
                            }
                          >
                            {row.rank}
                          </Badge>
                        </td>
                        <td>
                          <PostCell post={row.post} />
                        </td>
                        <td>
                          {row.rating_count > 0 ? (row.rating_sum / row.rating_count).toFixed(2) : '—'}
                        </td>
                        <td>{formatNumber(row.rating_count)}</td>
                        <td className="mono">{score(row.final_score)}</td>
                        <td>
                          {row.disqualified ? (
                            <Badge tone="red">Diskalifiye</Badge>
                          ) : (
                            <Badge tone="green">Geçerli</Badge>
                          )}
                        </td>
                        <td className="right">
                          {canManage && !row.disqualified && (
                            <button
                              className="btn tiny danger"
                              onClick={() => {
                                setActionError(null);
                                setRemoveFeatured(true);
                                setInvalidateRatings(false);
                                setDisqualify(row);
                              }}
                            >
                              Diskalifiye
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.results.length === 0 && (
                <Empty title="Sonuç yok" hint="Yarışma sonuçlandırıldığında kazananlar burada listelenir." />
              )}
            </Card>
            )}

            <Card title="Ödüller" padded={false}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sıra</th>
                      <th>Kullanıcı</th>
                      <th>Tür</th>
                      <th>Coin</th>
                      <th>Durum</th>
                      <th>Dağıtım</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.rewards.map((reward) => (
                      <tr key={reward.id}>
                        <td>{reward.reward_rank}</td>
                        <td>@{reward.username}</td>
                        <td>{reward.reward_type}</td>
                        <td>{formatNumber(reward.coin_amount)}</td>
                        <td>
                          <Badge
                            tone={
                              reward.status === 'distributed'
                                ? 'green'
                                : reward.status === 'cancelled'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {reward.status === 'distributed'
                              ? 'Dağıtıldı'
                              : reward.status === 'cancelled'
                                ? 'İptal'
                                : 'Bekliyor'}
                          </Badge>
                        </td>
                        <td>{formatDateTime(reward.distributed_at)}</td>
                        <td className="right">
                          {canManage && reward.status === 'pending' && reward.reward_type === 'coins' && (
                            <button
                              className="btn tiny primary"
                              disabled={distributing !== null}
                              onClick={() => void distribute([reward.id])}
                            >
                              {distributing === reward.id ? '…' : 'Dağıt'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.rewards.length === 0 && <Empty title="Ödül kaydı yok" />}
            </Card>

            <Card title="Öne çıkan yerleşimler" padded={false}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Gönderi</th>
                      <th>Tür</th>
                      <th>Durum</th>
                      <th>Bitiş</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.featured.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <PostCell post={row.post} />
                        </td>
                        <td>{PLACEMENT_LABELS[row.placement_type]}</td>
                        <td>
                          <Badge tone={row.status === 'active' ? 'green' : row.status === 'removed' ? 'red' : 'gray'}>
                            {PLACEMENT_STATUS_LABELS[row.status]}
                          </Badge>
                        </td>
                        <td>{formatDateTime(row.ends_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.featured.length === 0 && <Empty title="Öne çıkarma kaydı yok" />}
            </Card>

            <Card title="Bütünlük olayları" padded={false}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tür</th>
                      <th>Önem</th>
                      <th>Gönderi</th>
                      <th>Durum</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.moderation.map((row) => (
                      <tr key={row.id}>
                        <td>{row.event_type}</td>
                        <td>
                          <Badge tone={row.severity === 'critical' ? 'red' : row.severity === 'warn' ? 'amber' : 'gray'}>
                            {row.severity}
                          </Badge>
                        </td>
                        <td className="mono">{shortId(row.post_id)}</td>
                        <td>{row.resolved_at ? 'Kapatıldı' : 'Açık'}</td>
                        <td>{formatDateTime(row.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.moderation.length === 0 && <Empty title="Bütünlük olayı yok" />}
            </Card>
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(disqualify)}
        title="Gönderiyi sıralamadan kaldır"
        description="Gönderi sıralamadan ve kazananlardan çıkarılır; öne çıkarma ve bekleyen ödüller işaretlenir."
        confirmLabel="Sıralamadan kaldır"
        danger
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setDisqualify(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void confirmDisqualify(reason)}
      >
        <div className="form-grid check-row" style={{ display: 'grid', gap: 8 }}>
          <label className="check-row">
            <input
              type="checkbox"
              checked={removeFeatured}
              onChange={(event) => setRemoveFeatured(event.target.checked)}
            />
            <span>Aktif öne çıkarmayı kaldır</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={invalidateRatings}
              onChange={(event) => setInvalidateRatings(event.target.checked)}
            />
            <span>Bu gönderiye verilen tüm geçerli puanları geçersiz kıl</span>
          </label>
        </div>
      </ReasonModal>
    </>
  );
}

function FeaturedPanel({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [removeTarget, setRemoveTarget] = useState<PlacementRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useAsync<PlacementPage>(
    () => rpc('admin_list_star_featured', { p_status: status || null, p_limit: LIMIT, p_offset: offset }),
    [status, offset],
  );

  async function remove(reason: string) {
    if (!removeTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_remove_star_featured', {
        p_placement_id: removeTarget.id,
        p_reason: reason,
      });
      setNotice('Öne çıkarma kaldırıldı.');
      setRemoveTarget(null);
      list.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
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
            {Object.entries(PLACEMENT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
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
                    <th>Gönderi</th>
                    <th>Tür</th>
                    <th>Durum</th>
                    <th>Başlangıç</th>
                    <th>Bitiş</th>
                    <th>Yarışma</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <PostCell post={row.post} />
                      </td>
                      <td>{PLACEMENT_LABELS[row.placement_type]}</td>
                      <td>
                        <Badge
                          tone={row.status === 'active' ? 'green' : row.status === 'removed' ? 'red' : 'gray'}
                        >
                          {PLACEMENT_STATUS_LABELS[row.status]}
                        </Badge>
                      </td>
                      <td>{formatDateTime(row.starts_at)}</td>
                      <td>{formatDateTime(row.ends_at)}</td>
                      <td className="mono">{shortId(row.contest_id)}</td>
                      <td className="right">
                        {canManage && row.status === 'active' && (
                          <button
                            className="btn tiny danger"
                            onClick={() => {
                              setActionError(null);
                              setRemoveTarget(row);
                            }}
                          >
                            Kaldır
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.items.length === 0 && <Empty title="Öne çıkarılmış gönderi yok" />}
            <Pager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>

      <ReasonModal
        open={Boolean(removeTarget)}
        title="Öne çıkarmayı kaldır"
        description="Gönderi keşfet vitrininden kaldırılır; geçmiş kayıt denetim için saklanır."
        confirmLabel="Kaldır"
        danger
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setRemoveTarget(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void remove(reason)}
      />
    </>
  );
}

function ModerationPanel({ canManage }: { canManage: boolean }) {
  const [resolved, setResolved] = useState('false');
  const [severity, setSeverity] = useState('');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{
    event: ModerationRow;
    kind: 'dismiss' | 'invalidate_rating' | 'disqualify_post';
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useAsync<ModerationPage>(
    () =>
      rpc('admin_list_star_moderation', {
        p_resolved: resolved === '' ? null : resolved === 'true',
        p_severity: severity || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [resolved, severity, offset],
  );

  async function resolve(note: string) {
    if (!action) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = (await rpc('admin_resolve_star_moderation', {
        p_event_id: action.event.id,
        p_action: action.kind,
        p_note: note || null,
        p_rating_id: action.event.rating_id,
        p_invalidate_ratings: action.kind === 'disqualify_post',
      })) as {
        invalidated_ratings?: number;
        removed_featured?: number;
        cancelled_rewards?: number;
      } | null;
      setNotice(
        `Olay sonuçlandırıldı${result?.invalidated_ratings ? ` · ${result.invalidated_ratings} puan geçersiz` : ''}${
          result?.removed_featured ? ` · ${result.removed_featured} öne çıkarma kaldırıldı` : ''
        }${result?.cancelled_rewards ? ` · ${result.cancelled_rewards} ödül iptal` : ''}.`,
      );
      setAction(null);
      list.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const actionTitle =
    action?.kind === 'dismiss'
      ? 'Olayı yoksay'
      : action?.kind === 'invalidate_rating'
        ? 'Puanı geçersiz kıl'
        : 'Gönderiyi diskalifiye et';

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <Card padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={resolved}
            onChange={(event) => {
              setResolved(event.target.value);
              setOffset(0);
            }}
          >
            <option value="false">Açık olaylar</option>
            <option value="true">Kapatılanlar</option>
            <option value="">Tümü</option>
          </select>
          <select
            className="input"
            value={severity}
            onChange={(event) => {
              setSeverity(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm önemler</option>
            <option value="info">Bilgi</option>
            <option value="warn">Uyarı</option>
            <option value="critical">Kritik</option>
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
                    <th>Olay</th>
                    <th>Önem</th>
                    <th>Gönderi</th>
                    <th>Neden</th>
                    <th>Tarih</th>
                    <th>Durum</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((event) => (
                    <tr key={event.id}>
                      <td>
                        {event.event_type}
                        <small className="block muted mono">{shortId(event.id)}</small>
                      </td>
                      <td>
                        <Badge
                          tone={
                            event.severity === 'critical' ? 'red' : event.severity === 'warn' ? 'amber' : 'gray'
                          }
                        >
                          {event.severity}
                        </Badge>
                      </td>
                      <td>
                        {event.post ? <PostCell post={event.post} /> : <span className="mono">{shortId(event.post_id)}</span>}
                      </td>
                      <td>
                        {event.reason ?? '—'}
                        {event.resolution_note ? (
                          <small className="block muted">Not: {event.resolution_note}</small>
                        ) : null}
                      </td>
                      <td>{formatDateTime(event.created_at)}</td>
                      <td>{event.resolved_at ? 'Kapatıldı' : 'Açık'}</td>
                      <td className="right">
                        {canManage && !event.resolved_at && (
                          <div className="row gap end" style={{ flexWrap: 'wrap' }}>
                            <button
                              className="btn tiny"
                              onClick={() => {
                                setActionError(null);
                                setAction({ event, kind: 'dismiss' });
                              }}
                            >
                              Yoksay
                            </button>
                            {event.rating_id && (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ event, kind: 'invalidate_rating' });
                                }}
                              >
                                Puanı geçersiz kıl
                              </button>
                            )}
                            {event.post_id && (
                              <button
                                className="btn tiny danger"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ event, kind: 'disqualify_post' });
                                }}
                              >
                                Diskalifiye
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.items.length === 0 && <Empty title="Bütünlük olayı yok" />}
            <Pager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>

      <ReasonModal
        open={Boolean(action)}
        title={actionTitle}
        description={
          action?.kind === 'dismiss'
            ? 'Olay gerekçe belirtilmeden kapatılabilir.'
            : action?.kind === 'invalidate_rating'
              ? 'Puan geçersiz kılınır ve ağırlıklı skor sunucuda yeniden hesaplanır.'
              : 'Gönderi kazananlardan ve öne çıkarmalardan çıkarılır; bekleyen ödüller iptal edilir.'
        }
        confirmLabel={actionTitle}
        danger={action?.kind !== 'dismiss'}
        reasonRequired={action?.kind !== 'dismiss'}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void resolve(reason)}
      />
    </>
  );
}

function SettingsPanel({ canManage }: { canManage: boolean }) {
  const data = useAsync<{ settings: StarSettings; badges: StarBadgeRow[] }>(async () => {
    const [overview, badges] = await Promise.all([
      rpc<{ settings: StarSettings }>('admin_star_overview'),
      rpc<StarBadgeRow[]>('admin_list_star_badges'),
    ]);
    return { settings: overview.settings, badges };
  }, []);
  const [draft, setDraft] = useState<StarSettings | null>(null);
  const [badgeEdit, setBadgeEdit] = useState<StarBadgeRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const settings = draft ?? data.data?.settings ?? null;

  function update<K extends keyof StarSettings>(key: K, value: StarSettings[K]) {
    if (!settings) return;
    setDraft({ ...settings, [key]: value });
  }

  async function saveSettings() {
    if (!settings) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_star_settings', {
        p_patch: {
          enabled: settings.enabled,
          bayesian_m: settings.bayesian_m,
          default_min_ratings: settings.default_min_ratings,
          top_rated_min_ratings: settings.top_rated_min_ratings,
          default_timezone: settings.default_timezone,
          platform_average_fallback: settings.platform_average_fallback,
          min_rater_account_age_hours: settings.min_rater_account_age_hours,
          rating_max_per_minute: settings.rating_max_per_minute,
          rating_max_per_hour: settings.rating_max_per_hour,
          cluster_window_minutes: settings.cluster_window_minutes,
          cluster_min_count: settings.cluster_min_count,
          default_featured_days: settings.default_featured_days,
          weekly_gold_coins: settings.weekly_gold_coins,
          weekly_silver_coins: settings.weekly_silver_coins,
          weekly_bronze_coins: settings.weekly_bronze_coins,
          weekly_winners_count: settings.weekly_winners_count,
          weekly_featured_days: settings.weekly_featured_days,
          first_place_credit_mode: settings.first_place_credit_mode,
        },
      });
      setNotice('STAR ayarları kaydedildi.');
      setDraft(null);
      data.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveBadge() {
    if (!badgeEdit) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_star_badge', {
        p_badge_type: badgeEdit.badge_type,
        p_patch: {
          name: badgeEdit.name,
          description: badgeEdit.description,
          image_url: badgeEdit.image_url,
          accent_color: badgeEdit.accent_color,
          is_active: badgeEdit.is_active,
        },
      });
      setNotice('Rozet güncellendi.');
      setBadgeEdit(null);
      data.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (data.loading && !data.data) return <Loading label="STAR ayarları yükleniyor…" />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  if (!settings) return null;

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !badgeEdit && <div className="alert error">{actionError}</div>}

      <Card
        title="Puanlama ve bütünlük ayarları"
        subtitle="Değişiklikler denetim kaydına yazılır ve tüm hesaplarda anında geçerli olur."
        actions={
          canManage ? (
            <button className="btn primary" disabled={busy} onClick={() => void saveSettings()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          ) : undefined
        }
      >
        <div className="form-grid two">
          <Field
            label="SIGO STAR durumu"
            hint="Kapatıldığında uygulamadaki tüm STAR butonları, profil vitrini ve STAR ekranı gizlenir; sunucu yeni puan ve yarışma verisi döndürmez. Açıldığında hepsi geri gelir."
          >
            <label className="check-row">
              <input
                type="checkbox"
                checked={settings.enabled}
                disabled={!canManage}
                onChange={(event) => update('enabled', event.target.checked)}
              />
              <span>{settings.enabled ? 'Açık' : 'Kapalı'}</span>
            </label>
          </Field>
          <Field
            label="1. sıra coin ödülü"
            hint="Haftalık ödül (0-10.000.000). Değiştirince bu hafta otomatik açılan aktif yarışmanın ödülü de anında güncellenir."
          >
            <input
              className="input"
              type="number"
              min={0}
              max={10000000}
              disabled={!canManage}
              value={settings.weekly_gold_coins}
              onChange={(event) => update('weekly_gold_coins', Number(event.target.value))}
            />
          </Field>
          <Field
            label="2. sıra coin ödülü"
            hint="Haftalık ödül (0-10.000.000). Değiştirince bu hafta otomatik açılan aktif yarışmanın ödülü de anında güncellenir."
          >
            <input
              className="input"
              type="number"
              min={0}
              max={10000000}
              disabled={!canManage}
              value={settings.weekly_silver_coins}
              onChange={(event) => update('weekly_silver_coins', Number(event.target.value))}
            />
          </Field>
          <Field
            label="3. sıra coin ödülü"
            hint="Haftalık ödül (0-10.000.000). Değiştirince bu hafta otomatik açılan aktif yarışmanın ödülü de anında güncellenir."
          >
            <input
              className="input"
              type="number"
              min={0}
              max={10000000}
              disabled={!canManage}
              value={settings.weekly_bronze_coins}
              onChange={(event) => update('weekly_bronze_coins', Number(event.target.value))}
            />
          </Field>
          <Field label="1. sıra coin ödülü modu" hint="Otomatik: finalizasyonda yüklenir. Manuel: admin Ödüller bölümünden elle dağıtır.">
            <select
              className="input"
              disabled={!canManage}
              value={settings.first_place_credit_mode}
              onChange={(event) => update('first_place_credit_mode', event.target.value as FirstPlaceCreditMode)}
            >
              <option value="auto">Otomatik yükleme</option>
              <option value="manual">Manuel dağıtım</option>
            </select>
          </Field>
          <Field label="Kazanan sayısı" hint="Haftalık yarışmada ödül alan ilk sıralar (1-10).">
            <input
              className="input"
              type="number"
              min={1}
              max={10}
              disabled={!canManage}
              value={settings.weekly_winners_count}
              onChange={(event) => update('weekly_winners_count', Number(event.target.value))}
            />
          </Field>
          <Field label="Haftalık öne çıkarma (gün)" hint="Kazanan gönderilerin vitrinde kalacağı gün sayısı (0-90).">
            <input
              className="input"
              type="number"
              min={0}
              max={90}
              disabled={!canManage}
              value={settings.weekly_featured_days}
              onChange={(event) => update('weekly_featured_days', Number(event.target.value))}
            />
          </Field>
          <Field label="Bayesian m" hint="Ağırlıklı skorda önceki ortalama gücü (1-1000).">
            <input
              className="input"
              type="number"
              min={1}
              max={1000}
              disabled={!canManage}
              value={settings.bayesian_m}
              onChange={(event) => update('bayesian_m', Number(event.target.value))}
            />
          </Field>
          <Field label="Varsayılan minimum puan" hint="Yarışma sıralamasına girmek için gereken tekil puan.">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.default_min_ratings}
              onChange={(event) => update('default_min_ratings', Number(event.target.value))}
            />
          </Field>
          <Field label="En Yüksek Puan minimumu" hint="Keşfet vitrinindeki dinamik bölüm eşiği.">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.top_rated_min_ratings}
              onChange={(event) => update('top_rated_min_ratings', Number(event.target.value))}
            />
          </Field>
          <Field label="Varsayılan saat dilimi" hint="IANA dilimi (ör. Europe/Istanbul).">
            <input
              className="input"
              disabled={!canManage}
              value={settings.default_timezone}
              onChange={(event) => update('default_timezone', event.target.value)}
            />
          </Field>
          <Field label="Platform ortalama yedeği" hint="Yeterli puan yokken kullanılan C değeri (1-5).">
            <input
              className="input"
              type="number"
              min={1}
              max={5}
              step="0.001"
              disabled={!canManage}
              value={settings.platform_average_fallback}
              onChange={(event) => update('platform_average_fallback', Number(event.target.value))}
            />
          </Field>
          <Field label="Minimum puanlayan hesap yaşı (saat)">
            <input
              className="input"
              type="number"
              min={0}
              disabled={!canManage}
              value={settings.min_rater_account_age_hours}
              onChange={(event) => update('min_rater_account_age_hours', Number(event.target.value))}
            />
          </Field>
          <Field label="Dakikalık puan limiti">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.rating_max_per_minute}
              onChange={(event) => update('rating_max_per_minute', Number(event.target.value))}
            />
          </Field>
          <Field label="Saatlik puan limiti">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.rating_max_per_hour}
              onChange={(event) => update('rating_max_per_hour', Number(event.target.value))}
            />
          </Field>
          <Field label="Küme penceresi (dakika)" hint="Aynı içeriğe kısa sürede gelen puanların izleme aralığı.">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.cluster_window_minutes}
              onChange={(event) => update('cluster_window_minutes', Number(event.target.value))}
            />
          </Field>
          <Field label="Küme minimum sayısı" hint="Bu sayıya ulaşan kümeler moderasyon kaydı oluşturur.">
            <input
              className="input"
              type="number"
              min={1}
              disabled={!canManage}
              value={settings.cluster_min_count}
              onChange={(event) => update('cluster_min_count', Number(event.target.value))}
            />
          </Field>
          <Field label="Varsayılan öne çıkarma (gün)">
            <input
              className="input"
              type="number"
              min={0}
              max={90}
              disabled={!canManage}
              value={settings.default_featured_days}
              onChange={(event) => update('default_featured_days', Number(event.target.value))}
            />
          </Field>
        </div>
        <small className="block muted">
          Son güncelleme: {formatDateTime(settings.updated_at)} · IP yalnızca tek başına ceza dayanağı
          değildir; hız, hesap yaşı ve küme sinyalleri birlikte değerlendirilir.
        </small>
      </Card>

      <Card title="STAR rozetleri" subtitle="Kazananlara verilen rozetlerin adı, görseli ve rengi.">
        <div className="stats-grid">
          {(data.data?.badges ?? []).map((badge) => (
            <div key={badge.id} className="card" style={{ padding: 16 }}>
              <div className="row gap" style={{ justifyContent: 'space-between' }}>
                <div className="row gap">
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      background: badge.accent_color,
                      display: 'inline-block',
                    }}
                  />
                  <div>
                    <strong>{badge.name}</strong>
                    <small className="block muted">{badge.badge_type}</small>
                  </div>
                </div>
                <Badge tone={badge.is_active ? 'green' : 'gray'}>
                  {badge.is_active ? 'Aktif' : 'Kapalı'}
                </Badge>
              </div>
              <p className="muted" style={{ marginTop: 10 }}>
                {badge.description || 'Açıklama yok'}
              </p>
              {canManage && (
                <button className="btn tiny" onClick={() => setBadgeEdit({ ...badge })}>
                  Düzenle
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={Boolean(badgeEdit)}
        title="Rozeti düzenle"
        onClose={() => {
          if (!busy) setBadgeEdit(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" disabled={busy} onClick={() => setBadgeEdit(null)}>
              Vazgeç
            </button>
            <button className="btn primary" disabled={busy} onClick={() => void saveBadge()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {badgeEdit && (
          <>
            {actionError && <div className="alert error">{actionError}</div>}
            <Field label="Ad" required>
              <input
                className="input"
                value={badgeEdit.name}
                onChange={(event) => setBadgeEdit({ ...badgeEdit, name: event.target.value })}
              />
            </Field>
            <Field label="Açıklama">
              <textarea
                rows={2}
                value={badgeEdit.description ?? ''}
                onChange={(event) => setBadgeEdit({ ...badgeEdit, description: event.target.value })}
              />
            </Field>
            <Field label="Görsel URL" hint="İsteğe bağlı; http(s) adresi.">
              <input
                className="input"
                value={badgeEdit.image_url ?? ''}
                onChange={(event) => setBadgeEdit({ ...badgeEdit, image_url: event.target.value })}
              />
            </Field>
            <Field label="Vurgu rengi" hint="#RRGGBB">
              <input
                className="input"
                value={badgeEdit.accent_color}
                onChange={(event) => setBadgeEdit({ ...badgeEdit, accent_color: event.target.value })}
              />
            </Field>
            <label className="check-row">
              <input
                type="checkbox"
                checked={badgeEdit.is_active}
                onChange={(event) => setBadgeEdit({ ...badgeEdit, is_active: event.target.checked })}
              />
              <span>Rozet aktif</span>
            </label>
          </>
        )}
      </Modal>
    </>
  );
}
