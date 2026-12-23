import { useEffect, useMemo, useState } from 'react';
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
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { formatCoins, formatDateTime, formatNumber, shortId } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';

type InviteTab = 'overview' | 'referrals' | 'rewards' | 'campaign';
type ReviewStatus = 'none' | 'pending' | 'hold' | 'approved' | 'rejected';
type RewardStatus = 'pending' | 'credited' | 'held' | 'failed' | 'reversed' | 'rejected';
type StepKind = 'registration' | 'first_call' | 'spending' | 'final';

interface CampaignStep {
  kind: StepKind;
  position: number;
  title: Record<string, string>;
  description: Record<string, string>;
  reward_coins: number;
}

interface Campaign {
  id: string;
  code: string;
  name: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  expiration_days: number;
  registration_reward_coins: number;
  first_call_reward_coins: number;
  spending_reward_coins: number;
  final_bonus_coins: number;
  total_reward_coins: number;
  min_call_seconds: number;
  min_spend_coins: number;
  max_referral_age_days: number;
  eligible_countries: string[] | null;
  eligible_account_types: string[];
  leaderboard_enabled: boolean;
  leaderboard_prize_coins: number;
  risk_review_threshold: number;
  risk_hold_threshold: number;
  share_base_url: string;
  updated_at: string | null;
  steps: CampaignStep[];
}

interface Summary {
  campaign: (Campaign & { steps: CampaignStep[] }) | null;
  status_counts: Record<string, number>;
  totals: {
    invites: number;
    completed: number;
    review_pending: number;
    suspicious: number;
    expired: number;
    rejected: number;
    inviters: number;
    new_30d: number;
    completed_30d: number;
    coins_awarded: number;
  };
  review: { pending: number; hold: number; approved: number; rejected: number };
  rewards: {
    credited_coins: number;
    held_coins: number;
    failed_count: number;
    pending_count: number;
    reversed_coins: number;
    by_kind: Record<string, number>;
  };
  clicks_30d: number;
  top_inviters: Array<{
    inviter_id: string;
    username: string | null;
    avatar_url: string | null;
    completed: number;
    coins: number;
  }>;
}

interface ReferralRow {
  invitee_id: string;
  invitee_username: string | null;
  invitee_avatar_url: string | null;
  inviter_id: string;
  inviter_username: string | null;
  inviter_avatar_url: string | null;
  code: string;
  campaign_id: string | null;
  status: string;
  attribution_source: string | null;
  registered_at: string | null;
  expires_at: string;
  completed_at: string | null;
  risk_score: number;
  risk_flags: Record<string, unknown>;
  review_status: ReviewStatus;
  reward_hold: boolean;
  flagged: boolean;
  total_reward_coins: number;
  progress: number;
  stages: Record<string, string>;
  rewards: Record<string, { status: string; coins: number }>;
}

interface ReferralList {
  rows: ReferralRow[];
  total: number;
  limit: number;
  offset: number;
}

interface ReferralDetail {
  invite: {
    status: string;
    attribution_source: string | null;
    created_at: string;
    registered_at: string | null;
    expires_at: string;
    completed_at: string | null;
    risk_score: number;
    risk_flags: Record<string, unknown>;
    review_status: ReviewStatus;
    review_note: string | null;
    review_deadline: string | null;
    reward_hold: boolean;
    flagged: boolean;
    flag_reason: string | null;
    total_reward_coins: number;
    click_id: string | null;
  };
  invitee: {
    id: string;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
    created_at: string;
    email: string | null;
    status: string;
    role: string;
    onboarding_completed: boolean;
  };
  inviter: {
    id: string;
    username: string | null;
    avatar_url: string | null;
    country_code: string | null;
    created_at: string;
    email: string | null;
  };
  milestones: Array<{
    id: string;
    kind: StepKind;
    status: string;
    completed_at: string | null;
    awarded_at: string | null;
    evidence: Record<string, unknown> | null;
  }>;
  rewards: Array<{
    id: string;
    kind: StepKind;
    coins: number;
    status: RewardStatus;
    attempts: number;
    last_error: string | null;
    ledger_id: string | null;
    created_at: string;
    credited_at: string | null;
  }>;
  risk_events: Array<{
    id: string;
    event_type: string;
    severity: string;
    details: Record<string, unknown> | null;
    resolved_at: string | null;
    created_at: string;
  }>;
  audit: Array<{
    id: string;
    admin_id: string;
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    reason: string | null;
    created_at: string;
  }>;
  clicks: Array<{
    id: string;
    platform: string | null;
    status: string;
    created_at: string;
    expires_at: string;
  }>;
}

interface RewardRow {
  id: string;
  invite_id: string | null;
  invitee_username: string | null;
  inviter_username: string | null;
  kind: StepKind;
  coins: number;
  status: RewardStatus;
  attempts: number;
  last_error: string | null;
  ledger_id: string | null;
  created_at: string;
  credited_at: string | null;
}

interface RewardList {
  rows: RewardRow[];
  total: number;
  limit: number;
  offset: number;
}

const STATUS_LABELS: Record<string, string> = {
  LINK_OPENED: 'Bağlantı açıldı',
  REGISTRATION_PENDING: 'Kayıt bekliyor',
  REGISTERED: 'Kayıt oldu',
  CONTACT_VERIFIED: 'İletişim doğrulandı',
  PROFILE_COMPLETED: 'Profil tamamlandı',
  FIRST_CALL_PENDING: 'İlk görüşme bekliyor',
  FIRST_CALL_COMPLETED: 'İlk görüşme tamamlandı',
  SPENDING_PENDING: 'Harcama bekliyor',
  SPENDING_COMPLETED: 'Harcama tamamlandı',
  FINAL_REVIEW: 'Final incelemesi',
  COMPLETED: 'Tamamlandı',
  REWARD_DISTRIBUTED: 'Ödül dağıtıldı',
  EXPIRED: 'Süresi doldu',
  REJECTED: 'Reddedildi',
  SUSPICIOUS: 'Şüpheli',
};

const STATUS_TONE: Record<string, 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet'> = {
  LINK_OPENED: 'gray',
  REGISTRATION_PENDING: 'gray',
  REGISTERED: 'blue',
  CONTACT_VERIFIED: 'blue',
  PROFILE_COMPLETED: 'blue',
  FIRST_CALL_PENDING: 'gray',
  FIRST_CALL_COMPLETED: 'violet',
  SPENDING_PENDING: 'gray',
  SPENDING_COMPLETED: 'violet',
  FINAL_REVIEW: 'amber',
  COMPLETED: 'green',
  REWARD_DISTRIBUTED: 'green',
  EXPIRED: 'gray',
  REJECTED: 'red',
  SUSPICIOUS: 'red',
};

const REVIEW_LABELS: Record<ReviewStatus, string> = {
  none: 'İnceleme yok',
  pending: 'İnceleme bekliyor',
  hold: 'Beklemede',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

const REWARD_STATUS_LABELS: Record<RewardStatus, string> = {
  pending: 'Bekliyor',
  credited: 'Hesaba eklendi',
  held: 'Beklemede',
  failed: 'Başarısız',
  reversed: 'Geri alındı',
  rejected: 'Reddedildi',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  campaign_update: 'Kampanya güncellendi',
  referral_approve: 'Davet onaylandı',
  referral_hold: 'Davet incelemeye alındı',
  referral_reject: 'Davet reddedildi',
  referral_extend: 'Davet süresi uzatıldı',
  referral_refresh: 'Davet durumu yenilendi',
  reward_retry: 'Ödül yeniden denendi',
};

const KIND_LABELS: Record<StepKind, string> = {
  registration: 'Kayıt',
  first_call: 'İlk görüşme',
  spending: 'Harcama',
  final: 'Final',
};

function localized(value: Record<string, string> | undefined, language: 'tr' | 'en' = 'tr'): string {
  if (!value) return '—';
  return value[language] ?? value.en ?? value.tr ?? '—';
}

function riskTone(score: number): 'gray' | 'amber' | 'red' {
  if (score >= 70) return 'red';
  if (score >= 40) return 'amber';
  return 'gray';
}

function datetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const STATUS_OPTIONS = Object.keys(STATUS_LABELS);

interface CampaignForm {
  name: string;
  status: string;
  starts_at: string;
  ends_at: string;
  expiration_days: string;
  registration_reward_coins: string;
  first_call_reward_coins: string;
  spending_reward_coins: string;
  final_bonus_coins: string;
  min_call_seconds: string;
  min_spend_coins: string;
  max_referral_age_days: string;
  eligible_countries: string;
  eligible_account_types: string;
  leaderboard_enabled: boolean;
  leaderboard_prize_coins: string;
  risk_review_threshold: string;
  risk_hold_threshold: string;
  share_base_url: string;
}

function campaignForm(campaign: Campaign): CampaignForm {
  return {
    name: campaign.name,
    status: campaign.status,
    starts_at: datetimeLocalValue(campaign.starts_at),
    ends_at: datetimeLocalValue(campaign.ends_at),
    expiration_days: String(campaign.expiration_days),
    registration_reward_coins: String(campaign.registration_reward_coins),
    first_call_reward_coins: String(campaign.first_call_reward_coins),
    spending_reward_coins: String(campaign.spending_reward_coins),
    final_bonus_coins: String(campaign.final_bonus_coins),
    min_call_seconds: String(campaign.min_call_seconds),
    min_spend_coins: String(campaign.min_spend_coins),
    max_referral_age_days: String(campaign.max_referral_age_days),
    eligible_countries: (campaign.eligible_countries ?? []).join(', '),
    eligible_account_types: (campaign.eligible_account_types ?? ['user']).join(', '),
    leaderboard_enabled: campaign.leaderboard_enabled,
    leaderboard_prize_coins: String(campaign.leaderboard_prize_coins),
    risk_review_threshold: String(campaign.risk_review_threshold),
    risk_hold_threshold: String(campaign.risk_hold_threshold),
    share_base_url: campaign.share_base_url,
  };
}

export function Invite() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('invite.manage');
  const [tab, setTab] = useTabParam<InviteTab>(
    ['overview', 'referrals', 'rewards', 'campaign'],
    'overview',
  );

  const summary = useAsync(() => rpc<Summary>('admin_referral_summary'), []);

  const [statusFilter, setStatusFilter] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'' | ReviewStatus>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [offset, setOffset] = useState(0);
  const [rewardStatus, setRewardStatus] = useState<'' | RewardStatus>('');
  const [rewardKind, setRewardKind] = useState<'' | StepKind>('');
  const [rewardOffset, setRewardOffset] = useState(0);

  const referrals = useAsync<ReferralList>(
    () =>
      tab === 'referrals'
        ? rpc<ReferralList>('admin_list_referrals', {
            p_search: debouncedSearch || null,
            p_status: statusFilter || null,
            p_review: reviewFilter || null,
            p_campaign_id: null,
            p_limit: 25,
            p_offset: offset,
          })
        : Promise.resolve({ rows: [], total: 0, limit: 25, offset: 0 }),
    [tab, debouncedSearch, statusFilter, reviewFilter, offset]
  );

  const rewards = useAsync<RewardList>(
    () =>
      tab === 'rewards'
        ? rpc<RewardList>('admin_list_referral_rewards', {
            p_search: debouncedSearch || null,
            p_status: rewardStatus || null,
            p_kind: rewardKind || null,
            p_campaign_id: null,
            p_limit: 25,
            p_offset: rewardOffset,
          })
        : Promise.resolve({ rows: [], total: 0, limit: 25, offset: 0 }),
    [tab, debouncedSearch, rewardStatus, rewardKind, rewardOffset]
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailNonce, setDetailNonce] = useState(0);
  const detail = useAsync<ReferralDetail | null>(
    () =>
      detailId
        ? rpc<ReferralDetail>('admin_get_referral', { p_invitee: detailId })
        : Promise.resolve(null),
    [detailId, detailNonce]
  );

  const [reviewTarget, setReviewTarget] = useState<{
    invitee: string;
    action: 'approve' | 'hold' | 'reject' | 'extend' | 'refresh';
    label: string;
    username: string | null;
  } | null>(null);
  const [clawback, setClawback] = useState(false);
  const [extendDays, setExtendDays] = useState('7');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [retryTarget, setRetryTarget] = useState<RewardRow | null>(null);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const campaign = summary.data?.campaign ?? null;
  const [form, setForm] = useState<CampaignForm | null>(null);
  const [campaignReason, setCampaignReason] = useState('');
  const [campaignBusy, setCampaignBusy] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [campaignNotice, setCampaignNotice] = useState<string | null>(null);

  useEffect(() => {
    if (campaign && !form) setForm(campaignForm(campaign));
  }, [campaign, form]);

  const totals = summary.data?.totals;
  const review = summary.data?.review;
  const rewardTotals = summary.data?.rewards;

  const topInviters = useMemo(() => summary.data?.top_inviters ?? [], [summary.data]);

  async function reloadReferrals() {
    referrals.reload();
    summary.reload();
    if (detailId) setDetailNonce((value) => value + 1);
  }

  async function confirmReview(reason: string) {
    if (!reviewTarget) return;
    setReviewBusy(true);
    setReviewError(null);
    try {
      await rpc('admin_review_referral', {
        p_invitee: reviewTarget.invitee,
        p_action: reviewTarget.action,
        p_reason: reason,
        p_extend_days: reviewTarget.action === 'extend' ? Number(extendDays) || 7 : null,
        p_clawback: reviewTarget.action === 'reject' ? clawback : false,
      });
      setReviewTarget(null);
      setClawback(false);
      void reloadReferrals();
      if (tab === 'rewards') rewards.reload();
    } catch (error) {
      setReviewError(friendlyError(error));
    } finally {
      setReviewBusy(false);
    }
  }

  async function confirmRetry(reason: string) {
    if (!retryTarget) return;
    setRetryBusy(true);
    setRetryError(null);
    try {
      await rpc('admin_retry_referral_reward', {
        p_reward_id: retryTarget.id,
        p_reason: reason,
      });
      setRetryTarget(null);
      rewards.reload();
      summary.reload();
      if (detailId) setDetailNonce((value) => value + 1);
    } catch (error) {
      setRetryError(friendlyError(error));
    } finally {
      setRetryBusy(false);
    }
  }

  async function saveCampaign() {
    if (!form) return;
    setCampaignBusy(true);
    setCampaignError(null);
    setCampaignNotice(null);
    try {
      const countries = form.eligible_countries
        .split(',')
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean);
      const accountTypes = form.eligible_account_types
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      const patch: Record<string, unknown> = {
        name: form.name,
        status: form.status,
        expires: undefined,
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : '',
        expiration_days: Number(form.expiration_days),
        registration_reward_coins: Number(form.registration_reward_coins),
        first_call_reward_coins: Number(form.first_call_reward_coins),
        spending_reward_coins: Number(form.spending_reward_coins),
        final_bonus_coins: Number(form.final_bonus_coins),
        min_call_seconds: Number(form.min_call_seconds),
        min_spend_coins: Number(form.min_spend_coins),
        max_referral_age_days: Number(form.max_referral_age_days),
        eligible_countries: countries,
        eligible_account_types: accountTypes.length ? accountTypes : ['user'],
        leaderboard_enabled: form.leaderboard_enabled,
        leaderboard_prize_coins: Number(form.leaderboard_prize_coins),
        risk_review_threshold: Number(form.risk_review_threshold),
        risk_hold_threshold: Number(form.risk_hold_threshold),
        share_base_url: form.share_base_url,
      };
      delete patch.expires;
      await rpc('admin_update_referral_campaign', {
        p_patch: patch,
        p_reason: campaignReason,
      });
      setCampaignReason('');
      setCampaignNotice('Kampanya güncellendi. Değişiklikler denetime kaydedildi.');
      summary.reload();
      setForm(null);
    } catch (error) {
      setCampaignError(friendlyError(error));
    } finally {
      setCampaignBusy(false);
    }
  }

  function openReview(row: ReferralRow, action: 'approve' | 'hold' | 'reject' | 'extend' | 'refresh') {
    setReviewError(null);
    setClawback(false);
    setExtendDays('7');
    setReviewTarget({
      invitee: row.invitee_id,
      action,
      label:
        action === 'approve'
          ? 'Onayla'
          : action === 'hold'
            ? 'İncelemeye al'
            : action === 'reject'
              ? 'Reddet'
              : action === 'extend'
                ? 'Süre uzat'
                : 'Durumu yenile',
      username: row.invitee_username,
    });
  }

  return (
    <div>
      <PageHeader
        title="SIGO INVITE"
        subtitle="Davet kampanyası, aşama ödülleri, risk incelemesi ve ödül dağıtımı."
        actions={
          <button className="btn small" onClick={() => (summary.reload(), referrals.reload())}>
            Yenile
          </button>
        }
      />

      <Tabs<InviteTab>
        tabs={[
          { id: 'overview', label: 'Genel Bakış' },
          { id: 'referrals', label: 'Davetler', count: totals?.invites },
          { id: 'rewards', label: 'Ödüller' },
          { id: 'campaign', label: 'Kampanya' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {summary.loading && !summary.data ? <Loading /> : null}
      {summary.error ? (
        <ErrorBox error={summary.error} onRetry={summary.reload} />
      ) : null}

      {tab === 'overview' && summary.data ? (
        <>
          <div className="stats-grid">
            <Stat label="Toplam davet" value={formatNumber(totals?.invites)} hint={`${formatNumber(totals?.new_30d)} son 30 gün`} />
            <Stat
              label="Tamamlanan"
              value={formatNumber(totals?.completed)}
              hint={`${formatNumber(totals?.completed_30d)} son 30 gün`}
              tone="positive"
            />
            <Stat
              label="İnceleme bekleyen"
              value={formatNumber(totals?.review_pending)}
              hint={`${formatNumber(review?.hold)} beklemede`}
              tone={totals?.review_pending ? 'warning' : undefined}
            />
            <Stat
              label="Şüpheli / reddedilen"
              value={`${formatNumber(totals?.suspicious)} / ${formatNumber(totals?.rejected)}`}
              tone={totals?.suspicious ? 'danger' : undefined}
            />
            <Stat
              label="Süresi dolan"
              value={formatNumber(totals?.expired)}
            />
            <Stat
              label="Dağıtılan coin"
              value={formatCoins(rewardTotals?.credited_coins)}
              hint={`${formatCoins(rewardTotals?.held_coins)} beklemede`}
              tone="accent"
            />
          </div>

          <Card title="Davet hunisi" subtitle="Kampanya başına durum dağılımı">
            <div className="row wrap gap">
              {Object.entries(summary.data.status_counts).length === 0 ? (
                <span className="muted">Henüz davet yok.</span>
              ) : (
                Object.entries(summary.data.status_counts).map(([status, count]) => (
                  <Badge key={status} tone={STATUS_TONE[status] ?? 'gray'}>
                    {STATUS_LABELS[status] ?? status}: {formatNumber(count)}
                  </Badge>
                ))
              )}
            </div>
            <div className="row gap muted" style={{ marginTop: 12 }}>
              <span>{formatNumber(summary.data.clicks_30d)} bağlantı açılışı (30 gün)</span>
              <span>·</span>
              <span>{formatNumber(totals?.inviters)} davet eden</span>
              <span>·</span>
              <span>{formatNumber(rewardTotals?.failed_count)} başarısız ödül</span>
              <span>·</span>
              <span>{formatNumber(rewardTotals?.pending_count)} bekleyen ödül</span>
            </div>
          </Card>

          <div className="form-grid two">
            <Card title="En iyi davet edenler" subtitle="Tamamlanan davet sıralaması">
              {topInviters.length === 0 ? (
                <Empty title="Tamamlanan davet yok" hint="Kampanya ilerledikçe burada görünecek." />
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Kullanıcı</th>
                      <th>Tamamlanan</th>
                      <th>Coin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topInviters.map((row, index) => (
                      <tr key={row.inviter_id}>
                        <td>
                          {index + 1}. @{row.username ?? shortId(row.inviter_id)}
                        </td>
                        <td>{formatNumber(row.completed)}</td>
                        <td>{formatCoins(row.coins)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <Card
              title="Kampanya"
              subtitle={campaign ? `${campaign.name} · ${campaign.code}` : 'Aktif kampanya yok'}
              actions={
                campaign ? (
                  <Badge tone={campaign.status === 'active' ? 'green' : 'gray'}>
                    {campaign.status === 'active' ? 'Aktif' : campaign.status}
                  </Badge>
                ) : null
              }
            >
              {campaign ? (
                <>
                  <div className="row wrap gap">
                    <Badge tone="blue">Kayıt: {formatNumber(campaign.registration_reward_coins)}</Badge>
                    <Badge tone="blue">Görüşme: {formatNumber(campaign.first_call_reward_coins)}</Badge>
                    <Badge tone="blue">Harcama: {formatNumber(campaign.spending_reward_coins)}</Badge>
                    <Badge tone="violet">Final: {formatNumber(campaign.final_bonus_coins)}</Badge>
                  </div>
                  <table>
                    <tbody>
                      <tr>
                        <th>Toplam ödül</th>
                        <td>{formatCoins(campaign.total_reward_coins)}</td>
                      </tr>
                      <tr>
                        <th>Pencere</th>
                        <td>{campaign.expiration_days} gün · en az {campaign.min_call_seconds} sn görüşme</td>
                      </tr>
                      <tr>
                        <th>Harcama eşiği</th>
                        <td>{formatCoins(campaign.min_spend_coins)} satın alınmış coin</td>
                      </tr>
                      <tr>
                        <th>Risk eşikleri</th>
                        <td>
                          inceleme {campaign.risk_review_threshold} · bekleme {campaign.risk_hold_threshold}
                        </td>
                      </tr>
                      <tr>
                        <th>Liderlik</th>
                        <td>
                          {campaign.leaderboard_enabled
                            ? `açık · ${formatCoins(campaign.leaderboard_prize_coins)} ödül`
                            : 'kapalı'}
                        </td>
                      </tr>
                      <tr>
                        <th>Paylaşım</th>
                        <td className="mono">{campaign.share_base_url}</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <InfoBanner tone="warning">
                  Aktif kampanya bulunamadı. Kampanya sekmesinden durumu kontrol edin.
                </InfoBanner>
              )}
            </Card>
          </div>
        </>
      ) : null}

      {tab === 'referrals' ? (
        <Card
          title="Davetler"
          subtitle="Durum, risk ve ödül aşamalarına göre filtreleyin. Kararlar denetime kaydedilir."
        >
          <div className="toolbar">
            <input
              className="input"
              placeholder="Kullanıcı adı veya kod ara"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
            <select
              className="input"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setOffset(0);
              }}
            >
              <option value="">Tüm durumlar</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={reviewFilter}
              onChange={(event) => {
                setReviewFilter(event.target.value as '' | ReviewStatus);
                setOffset(0);
              }}
            >
              <option value="">Tüm incelemeler</option>
              {(Object.keys(REVIEW_LABELS) as ReviewStatus[]).map((status) => (
                <option key={status} value={status}>
                  {REVIEW_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          {referrals.loading ? <Loading /> : null}
          {referrals.error ? <ErrorBox error={referrals.error} onRetry={referrals.reload} /> : null}
          {referrals.data ? (
            referrals.data.rows.length === 0 ? (
              <Empty title="Davet bulunamadı" hint="Filtreleri değiştirin veya yeni davet bekleyin." />
            ) : (
              <>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Davet edilen</th>
                        <th>Davet eden</th>
                        <th>Durum</th>
                        <th>Risk</th>
                        <th>İlerleme</th>
                        <th>Ödül</th>
                        <th>Tarih</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {referrals.data.rows.map((row) => (
                        <tr key={row.invitee_id}>
                          <td>
                            <button className="link-button" onClick={() => setDetailId(row.invitee_id)}>
                              @{row.invitee_username ?? shortId(row.invitee_id)}
                            </button>
                            <small className="block muted mono">{row.code}</small>
                          </td>
                          <td>@{row.inviter_username ?? shortId(row.inviter_id)}</td>
                          <td>
                            <Badge tone={STATUS_TONE[row.status] ?? 'gray'}>
                              {STATUS_LABELS[row.status] ?? row.status}
                            </Badge>
                            {row.review_status !== 'none' ? (
                              <small className="block">
                                <Badge tone={row.review_status === 'approved' ? 'green' : row.review_status === 'rejected' ? 'red' : 'amber'}>
                                  {REVIEW_LABELS[row.review_status]}
                                </Badge>
                              </small>
                            ) : null}
                          </td>
                          <td>
                            <Badge tone={riskTone(row.risk_score)}>{row.risk_score}</Badge>
                            {row.flagged ? (
                              <small className="block">
                                <Badge tone="red">işaretli</Badge>
                              </small>
                            ) : null}
                          </td>
                          <td>{row.progress}%</td>
                          <td>{formatCoins(row.total_reward_coins)}</td>
                          <td>{formatDateTime(row.registered_at ?? row.expires_at)}</td>
                          <td className="right">
                            <button className="btn tiny" onClick={() => setDetailId(row.invitee_id)}>
                              Detay
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager
                  total={referrals.data.total}
                  limit={referrals.data.limit}
                  offset={referrals.data.offset}
                  onChange={setOffset}
                />
              </>
            )
          ) : null}
        </Card>
      ) : null}

      {tab === 'rewards' ? (
        <Card title="Ödüller" subtitle="Her ödül tek bir cüzdan hareketiyle eşleşir; başarısız ödüller yeniden denenebilir.">
          <div className="toolbar">
            <input
              className="input"
              placeholder="Davet eden veya davet edilen ara"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setRewardOffset(0);
              }}
            />
            <select
              className="input"
              value={rewardStatus}
              onChange={(event) => {
                setRewardStatus(event.target.value as '' | RewardStatus);
                setRewardOffset(0);
              }}
            >
              <option value="">Tüm durumlar</option>
              {(Object.keys(REWARD_STATUS_LABELS) as RewardStatus[]).map((status) => (
                <option key={status} value={status}>
                  {REWARD_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={rewardKind}
              onChange={(event) => {
                setRewardKind(event.target.value as '' | StepKind);
                setRewardOffset(0);
              }}
            >
              <option value="">Tüm aşamalar</option>
              {(Object.keys(KIND_LABELS) as StepKind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>

          {rewards.loading ? <Loading /> : null}
          {rewards.error ? <ErrorBox error={rewards.error} onRetry={rewards.reload} /> : null}
          {rewards.data ? (
            rewards.data.rows.length === 0 ? (
              <Empty title="Ödül bulunamadı" hint="Filtreleri değiştirin." />
            ) : (
              <>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Davet</th>
                        <th>Aşama</th>
                        <th>Coin</th>
                        <th>Durum</th>
                        <th>Deneme</th>
                        <th>Tarih</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rewards.data.rows.map((row) => (
                        <tr key={row.id}>
                          <td>
                            @{row.inviter_username ?? '—'} → @{row.invitee_username ?? '—'}
                          </td>
                          <td>{KIND_LABELS[row.kind] ?? row.kind}</td>
                          <td>{formatNumber(row.coins)}</td>
                          <td>
                            <Badge
                              tone={
                                row.status === 'credited'
                                  ? 'green'
                                  : row.status === 'held'
                                    ? 'amber'
                                    : row.status === 'failed' || row.status === 'rejected'
                                      ? 'red'
                                      : 'gray'
                              }
                            >
                              {REWARD_STATUS_LABELS[row.status] ?? row.status}
                            </Badge>
                            {row.last_error ? (
                              <small className="block muted">{row.last_error}</small>
                            ) : null}
                          </td>
                          <td>{row.attempts}</td>
                          <td>{formatDateTime(row.credited_at ?? row.created_at)}</td>
                          <td className="right">
                            {canManage && ['pending', 'held', 'failed'].includes(row.status) ? (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setRetryError(null);
                                  setRetryTarget(row);
                                }}
                              >
                                Yeniden dene
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager
                  total={rewards.data.total}
                  limit={rewards.data.limit}
                  offset={rewards.data.offset}
                  onChange={setRewardOffset}
                />
              </>
            )
          ) : null}
        </Card>
      ) : null}

      {tab === 'campaign' ? (
        <Card
          title="Kampanya ayarları"
          subtitle="Ödül tutarları sunucuda doğrulanır; değişiklikler geçmiş ödülleri etkilemez."
          actions={
            campaign ? (
              <Badge tone={campaign.status === 'active' ? 'green' : 'gray'}>{campaign.status}</Badge>
            ) : null
          }
        >
          {!campaign ? (
            <InfoBanner tone="warning">Aktif kampanya bulunamadı.</InfoBanner>
          ) : !canManage ? (
            <InfoBanner tone="info">
              Kampanyayı görüntüleyebilirsiniz ancak düzenlemek için <code>invite.manage</code> izni gerekir.
            </InfoBanner>
          ) : null}

          {campaign && !form ? (
            <div className="row gap">
              <button className="btn" onClick={() => setForm(campaignForm(campaign))}>
                Düzenle
              </button>
            </div>
          ) : null}

          {campaign && form && canManage ? (
            <div className="form-grid two">
              <Field label="Kampanya adı" required>
                <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </Field>
              <Field label="Durum" required hint="active, paused, ended">
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option value="active">active</option>
                  <option value="paused">paused</option>
                  <option value="ended">ended</option>
                </select>
              </Field>
              <Field label="Başlangıç" required>
                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setForm({ ...form, starts_at: event.target.value })}
                />
              </Field>
              <Field label="Bitiş" hint="Boş bırakılırsa süresiz.">
                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setForm({ ...form, ends_at: event.target.value })}
                />
              </Field>
              <Field label="Davet penceresi (gün)" required>
                <input
                  type="number"
                  min="1"
                  value={form.expiration_days}
                  onChange={(event) => setForm({ ...form, expiration_days: event.target.value })}
                />
              </Field>
              <Field label="Maksimum hesap yaşı (gün)" required hint="Bu yaştan eski hesaplar davet kodu kullanamaz.">
                <input
                  type="number"
                  min="1"
                  value={form.max_referral_age_days}
                  onChange={(event) => setForm({ ...form, max_referral_age_days: event.target.value })}
                />
              </Field>
              <Field label="Kayıt ödülü" required>
                <input
                  type="number"
                  min="0"
                  value={form.registration_reward_coins}
                  onChange={(event) => setForm({ ...form, registration_reward_coins: event.target.value })}
                />
              </Field>
              <Field label="İlk görüşme ödülü" required>
                <input
                  type="number"
                  min="0"
                  value={form.first_call_reward_coins}
                  onChange={(event) => setForm({ ...form, first_call_reward_coins: event.target.value })}
                />
              </Field>
              <Field label="Harcama ödülü" required>
                <input
                  type="number"
                  min="0"
                  value={form.spending_reward_coins}
                  onChange={(event) => setForm({ ...form, spending_reward_coins: event.target.value })}
                />
              </Field>
              <Field label="Final bonusu" required>
                <input
                  type="number"
                  min="0"
                  value={form.final_bonus_coins}
                  onChange={(event) => setForm({ ...form, final_bonus_coins: event.target.value })}
                />
              </Field>
              <Field label="Minimum görüşme (saniye)" required>
                <input
                  type="number"
                  min="0"
                  value={form.min_call_seconds}
                  onChange={(event) => setForm({ ...form, min_call_seconds: event.target.value })}
                />
              </Field>
              <Field label="Minimum harcama (coin)" required>
                <input
                  type="number"
                  min="0"
                  value={form.min_spend_coins}
                  onChange={(event) => setForm({ ...form, min_spend_coins: event.target.value })}
                />
              </Field>
              <Field label="Uygun ülkeler" hint="Virgülle ayrılmış ISO kodları; boş bırakılırsa tüm ülkeler.">
                <input
                  value={form.eligible_countries}
                  onChange={(event) => setForm({ ...form, eligible_countries: event.target.value })}
                  placeholder="TR, DE"
                />
              </Field>
              <Field label="Uygun hesap türleri" hint="Virgülle ayrılmış; varsayılan user.">
                <input
                  value={form.eligible_account_types}
                  onChange={(event) => setForm({ ...form, eligible_account_types: event.target.value })}
                  placeholder="user"
                />
              </Field>
              <Field label="Risk inceleme eşiği" required>
                <input
                  type="number"
                  min="0"
                  value={form.risk_review_threshold}
                  onChange={(event) => setForm({ ...form, risk_review_threshold: event.target.value })}
                />
              </Field>
              <Field label="Risk bekleme eşiği" required>
                <input
                  type="number"
                  min="0"
                  value={form.risk_hold_threshold}
                  onChange={(event) => setForm({ ...form, risk_hold_threshold: event.target.value })}
                />
              </Field>
              <Field label="Liderlik ödülü (coin)">
                <input
                  type="number"
                  min="0"
                  value={form.leaderboard_prize_coins}
                  onChange={(event) => setForm({ ...form, leaderboard_prize_coins: event.target.value })}
                />
              </Field>
              <Field label="Paylaşım adresi" required>
                <input
                  value={form.share_base_url}
                  onChange={(event) => setForm({ ...form, share_base_url: event.target.value })}
                />
              </Field>
              <Field label="Liderlik tablosu">
                <select
                  value={form.leaderboard_enabled ? 'on' : 'off'}
                  onChange={(event) =>
                    setForm({ ...form, leaderboard_enabled: event.target.value === 'on' })
                  }
                >
                  <option value="on">Açık</option>
                  <option value="off">Kapalı</option>
                </select>
              </Field>
              <Field label="Değişiklik gerekçesi" required hint="En az 10 karakter; denetim kaydına yazılır.">
                <textarea
                  rows={2}
                  value={campaignReason}
                  onChange={(event) => setCampaignReason(event.target.value)}
                  placeholder="Örn. Ağustos kampanya ödülleri güncellendi."
                />
              </Field>
            </div>
          ) : null}

          {campaign && form && canManage ? (
            <div className="row gap end" style={{ marginTop: 12 }}>
              <button className="btn subtle" onClick={() => setForm(null)} disabled={campaignBusy}>
                Vazgeç
              </button>
              <button
                className="btn primary"
                onClick={() => void saveCampaign()}
                disabled={campaignBusy || campaignReason.trim().length < 10}
              >
                {campaignBusy ? 'Kaydediliyor…' : 'Kampanyayı kaydet'}
              </button>
            </div>
          ) : null}

          {campaignError ? <ErrorBox error={new Error(campaignError)} /> : null}
          {campaignNotice ? <InfoBanner tone="info">{campaignNotice}</InfoBanner> : null}

          {campaign ? (
            <div style={{ marginTop: 16 }}>
              <h3>Aşama metinleri</h3>
              <table>
                <thead>
                  <tr>
                    <th>Aşama</th>
                    <th>Başlık (TR)</th>
                    <th>Başlık (EN)</th>
                    <th>Ödül</th>
                  </tr>
                </thead>
                <tbody>
                  {campaign.steps?.map((step) => (
                    <tr key={step.kind}>
                      <td>{KIND_LABELS[step.kind]}</td>
                      <td>{localized(step.title, 'tr')}</td>
                      <td>{localized(step.title, 'en')}</td>
                      <td>{formatNumber(step.reward_coins)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Modal
        open={Boolean(detailId)}
        wide
        title={detail.data ? `@${detail.data.invitee.username ?? 'kullanıcı'} daveti` : 'Davet detayı'}
        subtitle="Mesaj, görüşme içeriği ve ödeme detayları bu panelde gösterilmez."
        onClose={() => setDetailId(null)}
      >
        {detail.loading ? <Loading /> : null}
        {detail.error ? <ErrorBox error={detail.error} onRetry={() => setDetailNonce((v) => v + 1)} /> : null}
        {detail.data ? (
          <>
            <div className="row wrap gap">
              <Badge tone={STATUS_TONE[detail.data.invite.status] ?? 'gray'}>
                {STATUS_LABELS[detail.data.invite.status] ?? detail.data.invite.status}
              </Badge>
              <Badge tone={riskTone(detail.data.invite.risk_score)}>
                Risk {detail.data.invite.risk_score}
              </Badge>
              <Badge tone={detail.data.invite.reward_hold ? 'amber' : 'gray'}>
                {detail.data.invite.reward_hold ? 'Ödül beklemede' : 'Ödül serbest'}
              </Badge>
              <Badge tone={detail.data.invite.flagged ? 'red' : 'gray'}>
                {detail.data.invite.flagged ? `İşaretli: ${detail.data.invite.flag_reason ?? '—'}` : 'İşaret yok'}
              </Badge>
              <Badge tone="blue">{formatCoins(detail.data.invite.total_reward_coins)}</Badge>
            </div>

            <div className="form-grid two" style={{ marginTop: 16 }}>
              <Card title="Hesaplar">
                <table>
                  <tbody>
                    <tr>
                      <th>Davet eden</th>
                      <td>
                        @{detail.data.inviter.username ?? '—'}
                        {detail.data.inviter.email ? (
                          <small className="block muted">{detail.data.inviter.email}</small>
                        ) : null}
                      </td>
                    </tr>
                    <tr>
                      <th>Davet edilen</th>
                      <td>
                        @{detail.data.invitee.username ?? '—'} · {detail.data.invitee.role} / {detail.data.invitee.status}
                        {detail.data.invitee.email ? (
                          <small className="block muted">{detail.data.invitee.email}</small>
                        ) : null}
                      </td>
                    </tr>
                    <tr>
                      <th>Atıf</th>
                      <td>{detail.data.invite.attribution_source ?? '—'}</td>
                    </tr>
                    <tr>
                      <th>Kayıt / Bitiş</th>
                      <td>
                        {formatDateTime(detail.data.invite.registered_at)} →{' '}
                        {formatDateTime(detail.data.invite.expires_at)}
                      </td>
                    </tr>
                    <tr>
                      <th>İnceleme</th>
                      <td>{REVIEW_LABELS[detail.data.invite.review_status]}</td>
                    </tr>
                  </tbody>
                </table>
              </Card>

              <Card title="Aşamalar">
                <table>
                  <thead>
                    <tr>
                      <th>Aşama</th>
                      <th>Durum</th>
                      <th>Tamamlanma</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.milestones.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="muted">
                          Henüz aşama yok.
                        </td>
                      </tr>
                    ) : (
                      detail.data.milestones.map((milestone) => (
                        <tr key={milestone.id}>
                          <td>{KIND_LABELS[milestone.kind] ?? milestone.kind}</td>
                          <td>{milestone.status}</td>
                          <td>{formatDateTime(milestone.completed_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </Card>
            </div>

            <Card title="Ödül hareketleri">
              <table>
                <thead>
                  <tr>
                    <th>Aşama</th>
                    <th>Coin</th>
                    <th>Durum</th>
                    <th>Deneme</th>
                    <th>Ledger</th>
                    <th>Hata</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.data.rewards.map((reward) => (
                    <tr key={reward.id}>
                      <td>{KIND_LABELS[reward.kind]}</td>
                      <td>{formatNumber(reward.coins)}</td>
                      <td>{REWARD_STATUS_LABELS[reward.status] ?? reward.status}</td>
                      <td>{reward.attempts}</td>
                      <td className="mono">{shortId(reward.ledger_id)}</td>
                      <td className="muted">{reward.last_error ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            {detail.data.risk_events.length > 0 ? (
              <Card title="Risk olayları">
                <table>
                  <thead>
                    <tr>
                      <th>Olay</th>
                      <th>Şiddet</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.risk_events.map((event) => (
                      <tr key={event.id}>
                        <td>{event.event_type}</td>
                        <td>{event.severity}</td>
                        <td>{formatDateTime(event.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : null}

            {detail.data.audit.length > 0 ? (
              <Card title="Denetim geçmişi">
                <table>
                  <thead>
                    <tr>
                      <th>İşlem</th>
                      <th>Gerekçe</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.audit.map((entry) => (
                      <tr key={entry.id}>
                        <td>{AUDIT_ACTION_LABELS[entry.action] ?? entry.action}</td>
                        <td>{entry.reason ?? '—'}</td>
                        <td>{formatDateTime(entry.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : null}

            {canManage && detail.data ? (
              <div className="row wrap gap" style={{ marginTop: 16 }}>
                {(
                  [
                    ['approve', 'Onayla ve serbest bırak'],
                    ['hold', 'İncelemeye al'],
                    ['reject', 'Reddet'],
                    ['extend', 'Süre uzat'],
                    ['refresh', 'Durumu yenile'],
                  ] as const
                ).map(([action, label]) => (
                  <button
                    key={action}
                    className={`btn small ${action === 'reject' ? 'danger' : action === 'approve' ? 'primary' : ''}`}
                    onClick={() =>
                      setReviewTarget({
                        invitee: detail.data!.invitee.id,
                        action,
                        label,
                        username: detail.data!.invitee.username,
                      })
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <ReasonModal
        open={Boolean(reviewTarget)}
        title={reviewTarget ? `${reviewTarget.label} · @${reviewTarget.username ?? ''}` : ''}
        description="Karar gerekçesi zorunludur (en az 10 karakter) ve denetim kaydına yazılır."
        confirmLabel={reviewTarget?.label ?? 'Onayla'}
        danger={reviewTarget?.action === 'reject' || reviewTarget?.action === 'hold'}
        busy={reviewBusy}
        error={reviewError}
        onCancel={() => {
          if (!reviewBusy) setReviewTarget(null);
        }}
        onConfirm={(reason) => void confirmReview(reason)}
      >
        {reviewTarget?.action === 'extend' ? (
          <Field label="Eklenecek gün">
            <input
              type="number"
              min="1"
              max="90"
              value={extendDays}
              onChange={(event) => setExtendDays(event.target.value)}
            />
          </Field>
        ) : null}
        {reviewTarget?.action === 'reject' ? (
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
            <input type="checkbox" checked={clawback} onChange={(event) => setClawback(event.target.checked)} />
            <span>Önceden verilmiş ödülleri geri al (gerekçeli)</span>
          </label>
        ) : null}
      </ReasonModal>

      <ReasonModal
        open={Boolean(retryTarget)}
        title="Ödülü yeniden dene"
        description="Sunucu ödülü idempotent biçimde yeniden dağıtmayı dener; gerekçe denetime yazılır."
        confirmLabel="Yeniden dene"
        busy={retryBusy}
        error={retryError}
        onCancel={() => {
          if (!retryBusy) setRetryTarget(null);
        }}
        onConfirm={(reason) => void confirmRetry(reason)}
      />
    </div>
  );
}
