import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { adminRpc, type Paged } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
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
  TabsBar,
} from '@/features/admin/ui';
import type { Tone } from '@/features/admin/labels';

const TABS = [
  { key: 'overview', label: 'Özet' },
  { key: 'referrals', label: 'Davetler' },
  { key: 'rewards', label: 'Ödüller' },
  { key: 'campaign', label: 'Kampanya' },
];

const STATUSES = [
  'LINK_OPENED',
  'REGISTRATION_PENDING',
  'REGISTERED',
  'CONTACT_VERIFIED',
  'PROFILE_COMPLETED',
  'FIRST_CALL_PENDING',
  'FIRST_CALL_COMPLETED',
  'SPENDING_PENDING',
  'SPENDING_COMPLETED',
  'PURCHASE_COMPLETED',
  'SALE_COMPLETED',
  'FINAL_REVIEW',
  'COMPLETED',
  'REWARD_DISTRIBUTED',
  'EXPIRED',
  'REJECTED',
  'SUSPICIOUS',
] as const;

const STATUS_LABELS: Record<string, string> = {
  LINK_OPENED: 'Link açıldı',
  REGISTRATION_PENDING: 'Kayıt bekliyor',
  REGISTERED: 'Kayıt oldu',
  CONTACT_VERIFIED: 'İletişim doğrulandı',
  PROFILE_COMPLETED: 'Profil tamamlandı',
  FIRST_CALL_PENDING: 'Görüşme bekliyor',
  FIRST_CALL_COMPLETED: 'Görüşme tamamlandı',
  SPENDING_PENDING: 'Harcama bekliyor',
  SPENDING_COMPLETED: 'Harcama tamamlandı',
  PURCHASE_COMPLETED: 'Paket alımı tamamlandı',
  SALE_COMPLETED: 'Görüşme satışı tamamlandı',
  FINAL_REVIEW: 'Son inceleme',
  COMPLETED: 'Tamamlandı',
  REWARD_DISTRIBUTED: 'Ödül dağıtıldı',
  EXPIRED: 'Süresi doldu',
  REJECTED: 'Reddedildi',
  SUSPICIOUS: 'Şüpheli',
};

const REVIEW_LABELS: Record<string, string> = {
  none: 'İnceleme yok',
  pending: 'İnceleme bekliyor',
  hold: 'Beklemede',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

const REWARD_STATUS_LABELS: Record<string, string> = {
  pending: 'Bekliyor',
  credited: 'Hesaba geçti',
  held: 'Beklemede',
  failed: 'Başarısız',
  reversed: 'Geri alındı',
  rejected: 'Reddedildi',
};

const REWARD_KIND_LABELS: Record<string, string> = {
  registration: 'Kayıt',
  first_call: 'İlk görüşme',
  spending: 'Harcama',
  final: 'Final bonusu',
  purchase: 'İlk paket alımı',
  sale: 'Görüşmede paket satışı',
};

const MILESTONE_LABELS: Record<string, string> = {
  registration: 'Kayıt ve profil',
  first_call: 'İlk görüşme',
  spending: 'Coin harcaması',
  final: 'Final bonusu',
  purchase: 'İlk paket alımı',
  sale: 'Görüşmede paket satışı',
};

const MILESTONE_STATUS_LABELS: Record<string, string> = {
  pending: 'Bekliyor',
  completed: 'Tamamlandı',
  held: 'Onay bekliyor',
  review: 'İncelemede',
  awarded: 'Ödendi',
  cancelled: 'İptal edildi',
  expired: 'Süresi doldu',
  invalidated: 'Geçersiz',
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

const REVIEW_ACTIONS = [
  { value: 'approve', label: 'Onayla' },
  { value: 'hold', label: 'Beklet' },
  { value: 'reject', label: 'Reddet' },
  { value: 'extend', label: 'Süre uzat' },
  { value: 'refresh', label: 'Yenile' },
];

const REWARD_STATUS_FILTERS = [
  { value: '', label: 'Tüm durumlar' },
  { value: 'pending', label: 'Bekleyen' },
  { value: 'credited', label: 'Ödenen' },
  { value: 'held', label: 'Beklemede' },
  { value: 'failed', label: 'Başarısız' },
  { value: 'reversed', label: 'Geri alınan' },
];

const REWARD_KIND_FILTERS = [
  { value: '', label: 'Tüm aşamalar' },
  { value: 'registration', label: 'Kayıt' },
  { value: 'first_call', label: 'İlk görüşme' },
  { value: 'spending', label: 'Harcama' },
  { value: 'final', label: 'Final' },
  { value: 'purchase', label: 'Paket alımı' },
  { value: 'sale', label: 'Satış' },
];

function statusTone(status: string): Tone {
  if (status === 'COMPLETED' || status === 'REWARD_DISTRIBUTED') return 'success';
  if (status === 'REJECTED' || status === 'SUSPICIOUS') return 'danger';
  if (status === 'EXPIRED' || status === 'FINAL_REVIEW') return 'warning';
  if (status === 'LINK_OPENED' || status === 'REGISTRATION_PENDING') return 'neutral';
  return 'accent';
}

function reviewTone(status: string): Tone {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'hold') return 'warning';
  return 'neutral';
}

function rewardTone(status: string): Tone {
  if (status === 'credited') return 'success';
  if (status === 'failed' || status === 'reversed' || status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'held') return 'warning';
  return 'neutral';
}

/** Ödül tutarını USD (minor) ve eski coin değeriyle birlikte gösterir. */
function rewardValue(minor: number | null | undefined, coins: number | null | undefined): string {
  const money = fmtMoney(Number(minor ?? 0));
  const legacy = Number(coins ?? 0);
  return legacy > 0 ? money + ' + ' + fmtCoins(legacy) : money;
}

function minorInput(minor: number | null | undefined): string {
  return (Number(minor ?? 0) / 100).toFixed(2);
}

/** Dolar girişini (0.05, 0,05, 1) cent değerine çevirir; 0 kabul edilir. */
function parseRewardMinor(input: string): number | null {
  const value = input.trim().replace(',', '.');
  if (value === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = (fraction + '00').slice(0, 2);
  const minor = Number(whole) * 100 + Number(cents);
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > 100000) return null;
  return minor;
}

interface Campaign {
  id: string;
  code: string;
  name: string;
  status: 'draft' | 'active' | 'paused' | 'ended';
  starts_at: string;
  ends_at: string | null;
  expiration_days: number;
  registration_reward_coins: number;
  first_call_reward_coins: number;
  spending_reward_coins: number;
  final_bonus_coins: number;
  total_reward_coins: number;
  registration_reward_minor: number;
  first_call_reward_minor: number;
  spending_reward_minor: number;
  final_bonus_minor: number;
  total_reward_minor: number;
  purchase_reward_minor?: number;
  sale_reward_minor?: number;
  min_purchase_minor?: number;
  min_sale_minor?: number;
  reward_hold_hours?: number;
  min_call_seconds: number;
  min_spend_coins: number;
  max_referral_age_days: number;
  leaderboard_enabled: boolean;
  leaderboard_prize_coins: number;
  share_base_url: string;
  risk_review_threshold?: number;
  risk_hold_threshold?: number;
  eligible_account_types?: string[];
  updated_at?: string;
}

interface Summary {
  campaign: Campaign | null;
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
    minor_awarded: number;
  };
  review: Record<string, number>;
  rewards: {
    credited_coins: number;
    held_coins: number;
    failed_count: number;
    pending_count: number;
    reversed_coins: number;
    credited_minor: number;
    held_minor: number;
    reversed_minor: number;
    by_kind: Record<string, number>;
  };
  clicks_30d: number;
  top_inviters: {
    inviter_id: string;
    username: string;
    avatar_url: string | null;
    completed: number;
    coins: number;
    minor: number;
  }[];
}

interface ReferralRow {
  invitee_id: string;
  invitee_username: string;
  invitee_avatar_url: string | null;
  inviter_id: string;
  inviter_username: string;
  inviter_avatar_url: string | null;
  code: string;
  campaign_id: string | null;
  status: string;
  attribution_source: string;
  registered_at: string;
  expires_at: string;
  completed_at: string | null;
  risk_score: number;
  risk_flags: Record<string, unknown>;
  review_status: string;
  reward_hold: boolean;
  flagged: boolean;
  unlinked_at?: string | null;
  unlinked_by?: string | null;
  total_reward_coins: number;
  total_reward_minor: number;
  progress: number;
  stages: Record<string, string>;
  rewards: Record<string, { status: string; coins: number; amount_minor: number }>;
}

interface RewardRow {
  id: string;
  invitee_id: string;
  inviter_id: string;
  inviter_username: string;
  invitee_username: string | null;
  kind: string;
  coins: number;
  amount_minor: number;
  status: string;
  attempts: number;
  last_error: string | null;
  ledger_id: string | null;
  created_at: string;
  credited_at: string | null;
}

interface ReferralDetail {
  invite: Record<string, unknown> & {
    status: string;
    code: string;
    attribution_source: string;
    created_at: string;
    registered_at: string;
    expires_at: string;
    completed_at: string | null;
    risk_score: number;
    risk_flags: Record<string, unknown>;
    review_status: string;
    review_reason: string | null;
    reward_hold: boolean;
    flagged: boolean;
    flag_reason: string | null;
    total_reward_coins: number;
    total_reward_minor: number;
  };
  invitee: {
    id: string;
    username: string;
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
    created_at: string;
    email: string | null;
    status: string | null;
    onboarding_completed: boolean | null;
  };
  inviter: { id: string; username: string; avatar_url: string | null } | null;
  milestones: {
    id: string;
    kind: string;
    status: string;
    completed_at: string | null;
    awarded_at: string | null;
  }[];
  rewards: {
    id: string;
    kind: string;
    coins: number;
    amount_minor: number;
    status: string;
    attempts: number;
    last_error: string | null;
    created_at: string;
    credited_at: string | null;
  }[];
  risk_events: {
    id: string;
    event_type: string;
    severity: string;
    details: Record<string, unknown>;
    created_at: string;
  }[];
  audit: {
    id: string;
    action: string;
    reason: string | null;
    created_at: string;
  }[];
  clicks: {
    id: string;
    platform: string;
    status: string;
    created_at: string;
  }[];
}

const inputStyle = {
  minHeight: 46,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  paddingHorizontal: spacing.md,
  fontSize: 15,
  color: colors.text,
} as const;

function Field({ label, value, onChange, keyboardType }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboardType?: 'number-pad' | 'decimal-pad';
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        placeholderTextColor={colors.muted}
        style={inputStyle}
      />
    </View>
  );
}

function SummaryView({ summary, canManage, onEdit }: {
  summary: Summary;
  canManage: boolean;
  onEdit: () => void;
}) {
  const campaign = summary.campaign;
  return (
    <View style={{ gap: spacing.sm }}>
      {campaign ? (
        <SectionCard
          title={campaign.name}
          subtitle={`${campaign.status === 'active' ? 'Aktif' : campaign.status} · ${campaign.expiration_days} gün pencere`}
          right={
            canManage ? (
              <ActionPill label="Düzenle" icon="create-outline" onPress={onEdit} />
            ) : undefined
          }
        >
          <KeyValueList
            rows={[
              { label: 'Toplam ödül', value: rewardValue(campaign.total_reward_minor, campaign.total_reward_coins) },
              { label: 'İlk paket alımı', value: `${rewardValue(campaign.purchase_reward_minor ?? 40, 0)} · min ${fmtMoney(campaign.min_purchase_minor ?? 499)}` },
              { label: 'Görüşmede paket satışı', value: `${rewardValue(campaign.sale_reward_minor ?? 20, 0)} · min ${fmtMoney(campaign.min_sale_minor ?? 199)}` },
              { label: 'Ödül onay süresi', value: `${campaign.reward_hold_hours ?? 72} saat` },
              { label: 'Paylaşım adresi', value: campaign.share_base_url },
            ]}
          />
        </SectionCard>
      ) : (
        <InfoBanner tone="warning">Aktif bir davet kampanyası tanımlı değil.</InfoBanner>
      )}

      <StatGrid>
        <StatTile label="Toplam davet" value={fmtNumber(summary.totals.invites)} hint={`${fmtNumber(summary.totals.new_30d)} son 30 gün`} />
        <StatTile label="Tamamlanan" value={fmtNumber(summary.totals.completed)} hint={`${fmtNumber(summary.totals.completed_30d)} son 30 gün`} tone="success" />
        <StatTile label="İnceleme bekleyen" value={fmtNumber(summary.totals.review_pending)} tone={summary.totals.review_pending > 0 ? 'danger' : 'default'} />
        <StatTile label="Şüpheli" value={fmtNumber(summary.totals.suspicious)} tone={summary.totals.suspicious > 0 ? 'danger' : 'default'} />
        <StatTile label="Dağıtılan para" value={fmtMoney(summary.totals.minor_awarded)} tone="success" />
        <StatTile label="Dağıtılan coin" value={fmtCoins(summary.totals.coins_awarded)} tone="accent" />
        <StatTile label="Tıklama (30 gün)" value={fmtNumber(summary.clicks_30d)} />
      </StatGrid>

      <SectionTitle>Durum dağılımı</SectionTitle>
      <SectionCard>
        {Object.keys(summary.status_counts).length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary}>Henüz davet yok.</AppText>
        ) : (
          STATUSES.filter((status) => summary.status_counts[status]).map((status) => (
            <View
              key={status}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
            >
              <StatusBadge label={STATUS_LABELS[status]} tone={statusTone(status)} />
              <AppText variant="caption">{fmtNumber(summary.status_counts[status])}</AppText>
            </View>
          ))
        )}
      </SectionCard>

      <SectionTitle>Ödül durumu</SectionTitle>
      <SectionCard>
        <KeyValueList
          rows={[
            { label: 'Ödenen', value: rewardValue(summary.rewards.credited_minor, summary.rewards.credited_coins) },
            { label: 'Beklemede', value: rewardValue(summary.rewards.held_minor, summary.rewards.held_coins) },
            { label: 'Bekleyen kayıt', value: fmtNumber(summary.rewards.pending_count) },
            { label: 'Başarısız', value: fmtNumber(summary.rewards.failed_count) },
            { label: 'Geri alınan', value: rewardValue(summary.rewards.reversed_minor, summary.rewards.reversed_coins) },
          ]}
        />
      </SectionCard>

      <SectionTitle>Zirvedeki davetçiler</SectionTitle>
      <SectionCard>
        {summary.top_inviters.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary}>Tamamlanmış davet yok.</AppText>
        ) : (
          summary.top_inviters.map((row, index) => (
            <View key={row.inviter_id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 }}>
              <AppText variant="caption" color={colors.muted} style={{ width: 18 }}>{index + 1}</AppText>
              <Avatar uri={row.avatar_url} name={row.username} size={32} />
              <AppText variant="caption" style={{ flex: 1 }}>{row.username}</AppText>
              <AppText variant="small" color={colors.textSecondary}>{fmtNumber(row.completed)} davet</AppText>
              <AppText variant="small" color={colors.accent}>{rewardValue(row.minor, row.coins)}</AppText>
            </View>
          ))
        )}
      </SectionCard>
    </View>
  );
}

function RewardList({
  rows,
  total,
  offset,
  limit,
  onOffset,
  canManage,
  onRetry,
}: {
  rows: RewardRow[];
  total: number;
  offset: number;
  limit: number;
  onOffset: (value: number) => void;
  canManage: boolean;
  onRetry: (row: RewardRow) => void;
}) {
  if (rows.length === 0) {
    return <EmptyBlock title="Ödül kaydı bulunamadı" hint="Filtreleri değiştirerek tekrar deneyin." />;
  }
  return (
    <View style={{ gap: spacing.sm }}>
      {rows.map((row) => (
        <SectionCard key={row.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppText variant="body">{REWARD_KIND_LABELS[row.kind] ?? row.kind} · {rewardValue(row.amount_minor, row.coins)}</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {row.inviter_username}{row.invitee_username ? ` → ${row.invitee_username}` : ''}
              </AppText>
            </View>
            <StatusBadge label={REWARD_STATUS_LABELS[row.status] ?? row.status} tone={rewardTone(row.status)} />
          </View>
          <KeyValueList
            rows={[
              { label: 'Oluşturuldu', value: fmtDateTime(row.created_at) },
              { label: 'Ödendi', value: row.credited_at ? fmtDateTime(row.credited_at) : '—' },
              { label: 'Deneme', value: fmtNumber(row.attempts) },
              ...(row.last_error ? [{ label: 'Son hata', value: row.last_error }] : []),
            ]}
          />
          {canManage && row.status === 'failed' ? (
            <ActionPill label="Yeniden dene" icon="refresh" tone="neutral" onPress={() => onRetry(row)} />
          ) : null}
        </SectionCard>
      ))}
      <Pager total={total} limit={limit} offset={offset} onChange={onOffset} />
    </View>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 4 }}>
      <AppText variant="caption" color={colors.textSecondary}>{label}</AppText>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        {typeof children === 'string' ? (
          <AppText variant="caption" style={{ textAlign: 'right' }}>{children}</AppText>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

function ReferralDetailSheet({
  row,
  canManage,
  onClose,
  onChanged,
}: {
  row: ReferralRow;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const load = useCallback(
    () => adminRpc<ReferralDetail>('admin_get_referral', { p_invitee: row.invitee_id }),
    [row.invitee_id]
  );
  const detail = useAdminQuery(load);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [action, setAction] = useState('approve');
  const [reason, setReason] = useState('');
  const [extendDays, setExtendDays] = useState('7');
  const [clawback, setClawback] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_referral', {
        p_invitee: row.invitee_id,
        p_action: action,
        p_reason: reason.trim(),
        p_extend_days: action === 'extend' ? Number(extendDays) || null : null,
        p_clawback: action === 'reject' ? clawback : false,
      });
      setBusy(false);
      setReviewOpen(false);
      setReason('');
      setClawback(false);
      detail.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const invite = detail.data?.invite;

  return (
    <>
      <Sheet
        visible={!reviewOpen}
        title={row.invitee_username}
        subtitle={`${row.inviter_username} tarafından davet edildi`}
        onClose={onClose}
        footer={
          canManage ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <ActionPill
                  label="İncele"
                  icon="shield-checkmark-outline"
                  onPress={() => {
                    setAction('approve');
                    setReviewOpen(true);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <ActionPill label="Kapat" icon="close" tone="neutral" onPress={onClose} />
              </View>
            </View>
          ) : undefined
        }
      >
        {detail.loading && !detail.data ? <LoadingBlock /> : null}
        {detail.error ? <ErrorBlock message={detail.error} onRetry={detail.reload} /> : null}
        {detail.data && invite ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar
                uri={detail.data.invitee.avatar_url}
                name={detail.data.invitee.username}
                size={48}
                userId={detail.data.invitee.id}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="body">{detail.data.invitee.username}</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {detail.data.invitee.country_code ?? '—'} · {detail.data.invitee.email ?? 'e-posta gizli'}
                </AppText>
              </View>
              <StatusBadge label={STATUS_LABELS[invite.status] ?? invite.status} tone={statusTone(invite.status)} />
            </View>

            <KeyValueList
              rows={[
                { label: 'Davetçi', value: detail.data.inviter?.username ?? row.inviter_username },
                { label: 'Kod', value: invite.code },
                { label: 'Kaynak', value: invite.attribution_source },
                { label: 'Kayıt', value: fmtDateTime(invite.registered_at) },
                { label: 'Bitiş', value: fmtDateTime(invite.expires_at) },
                { label: 'Tamamlanma', value: invite.completed_at ? fmtDateTime(invite.completed_at) : '—' },
                { label: 'Kazanılan ödül', value: rewardValue(invite.total_reward_minor, invite.total_reward_coins) },
                { label: 'Risk puanı', value: `${invite.risk_score}` },
              ]}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <StatusBadge label={REVIEW_LABELS[invite.review_status] ?? invite.review_status} tone={reviewTone(invite.review_status)} />
              {invite.reward_hold ? <StatusBadge label="Ödül bekletiliyor" tone="warning" /> : null}
              {invite.flagged ? <StatusBadge label="İşaretli" tone="danger" /> : null}
            </View>
            {invite.flag_reason ? (
              <AppText variant="caption" color={colors.danger}>Bayrak: {invite.flag_reason}</AppText>
            ) : null}
            {invite.review_reason ? (
              <AppText variant="caption" color={colors.textSecondary}>İnceleme notu: {invite.review_reason}</AppText>
            ) : null}

            <SectionTitle>Aşamalar</SectionTitle>
            <SectionCard>
              {detail.data.milestones.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>Aşama kaydı yok.</AppText>
              ) : (
                detail.data.milestones.map((milestone) => (
                  <DetailRow key={milestone.id} label={MILESTONE_LABELS[milestone.kind] ?? milestone.kind}>
                    <AppText variant="caption" color={milestone.status === 'awarded' ? colors.success : colors.textSecondary}>
                      {MILESTONE_STATUS_LABELS[milestone.status] ?? milestone.status}
                      {milestone.completed_at ? ` · ${fmtDateTime(milestone.completed_at)}` : ''}
                    </AppText>
                  </DetailRow>
                ))
              )}
            </SectionCard>

            <SectionTitle>Ödüller</SectionTitle>
            <SectionCard>
              {detail.data.rewards.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>Ödül kaydı yok.</AppText>
              ) : (
                detail.data.rewards.map((reward) => (
                  <DetailRow key={reward.id} label={`${REWARD_KIND_LABELS[reward.kind] ?? reward.kind} · ${rewardValue(reward.amount_minor, reward.coins)}`}>
                    <AppText variant="caption" color={rewardTone(reward.status) === 'success' ? colors.success : colors.textSecondary}>
                      {REWARD_STATUS_LABELS[reward.status] ?? reward.status}
                      {reward.last_error ? ` (${reward.last_error})` : ''}
                    </AppText>
                  </DetailRow>
                ))
              )}
            </SectionCard>

            {Object.keys(invite.risk_flags).length > 0 ? (
              <>
                <SectionTitle>Risk sinyalleri</SectionTitle>
                <SectionCard>
                  {detail.data.risk_events.length > 0 ? (
                    detail.data.risk_events.map((event) => (
                      <DetailRow key={event.id} label={event.event_type}>
                        {`${event.severity} · ${fmtDateTime(event.created_at)}`}
                      </DetailRow>
                    ))
                  ) : (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {JSON.stringify(invite.risk_flags)}
                    </AppText>
                  )}
                </SectionCard>
              </>
            ) : null}

            {detail.data.audit.length > 0 ? (
              <>
                <SectionTitle>İşlem geçmişi</SectionTitle>
                <SectionCard>
                  {detail.data.audit.map((entry) => (
                    <DetailRow key={entry.id} label={AUDIT_ACTION_LABELS[entry.action] ?? entry.action}>
                      {`${fmtDateTime(entry.created_at)}${entry.reason ? ` · ${entry.reason}` : ''}`}
                    </DetailRow>
                  ))}
                </SectionCard>
              </>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <ReasonSheet
        visible={reviewOpen}
        title="Daveti incele"
        description={`${row.invitee_username} · ${STATUS_LABELS[row.status] ?? row.status}`}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        danger={action === 'reject'}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 10 || (action === 'extend' && !(Number(extendDays) > 0))}
        onCancel={() => {
          if (busy) return;
          setReviewOpen(false);
          setError(null);
        }}
        onConfirm={() => void submit()}
      >
        <ChipBar options={REVIEW_ACTIONS} value={action} onChange={(value) => { setAction(value); setError(null); }} />
        {action === 'extend' ? (
          <Field label="Uzatılacak gün (1-90)" value={extendDays} onChange={setExtendDays} keyboardType="number-pad" />
        ) : null}
        {action === 'reject' ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: clawback }}
            onPress={() => setClawback((value) => !value)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }}
          >
            <Ionicons
              name={clawback ? 'checkbox' : 'square-outline'}
              size={20}
              color={clawback ? colors.danger : colors.muted}
            />
            <AppText variant="caption" color={clawback ? colors.danger : colors.textSecondary}>
              Ödenmiş ödülleri geri al (cüzdandan düş)
            </AppText>
          </Pressable>
        ) : null}
        <InfoBanner tone="warning">
          Reddetme ve geri alma işlemleri denetim kaydına yazılır; geri alım yalnızca gerekçeli vakalarda kullanılmalıdır.
        </InfoBanner>
      </ReasonSheet>
    </>
  );
}

function CampaignEditor({ campaign, onClose, onSaved }: {
  campaign: Campaign;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState(campaign.status);
  const [purchaseReward, setPurchaseReward] = useState(minorInput(campaign.purchase_reward_minor ?? 40));
  const [saleReward, setSaleReward] = useState(minorInput(campaign.sale_reward_minor ?? 20));
  const [minPurchase, setMinPurchase] = useState(minorInput(campaign.min_purchase_minor ?? 499));
  const [minSale, setMinSale] = useState(minorInput(campaign.min_sale_minor ?? 199));
  const [holdHours, setHoldHours] = useState(String(campaign.reward_hold_hours ?? 72));
  const [expiration, setExpiration] = useState(String(campaign.expiration_days));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const purchaseMinor = parseRewardMinor(purchaseReward);
    const saleMinor = parseRewardMinor(saleReward);
    const minPurchaseMinor = parseRewardMinor(minPurchase);
    const minSaleMinor = parseRewardMinor(minSale);
    const hours = Number(holdHours);
    if (purchaseMinor === null || saleMinor === null || minPurchaseMinor === null || minSaleMinor === null) {
      setError('Tutarları dolar olarak girin (örn. 0.40, 4.99). En fazla 2 ondalık, en çok 1000 USD.');
      return;
    }
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      setError('Onay süresi 1 ile 720 saat arasında bir tam sayı olmalı.');
      return;
    }
    if (minPurchaseMinor < 1 || minSaleMinor < 1) {
      setError('Minimum tutarlar en az 0.01 USD olmalı.');
      return;
    }
    setBusy(true);
    try {
      await adminRpc('admin_update_referral_campaign', {
        p_patch: {
          status,
          registration_reward_coins: 0,
          first_call_reward_coins: 0,
          spending_reward_coins: 0,
          final_bonus_coins: 0,
          registration_reward_minor: 0,
          first_call_reward_minor: 0,
          spending_reward_minor: 0,
          final_bonus_minor: 0,
          purchase_reward_minor: purchaseMinor,
          sale_reward_minor: saleMinor,
          min_purchase_minor: minPurchaseMinor,
          min_sale_minor: minSaleMinor,
          reward_hold_hours: hours,
          expiration_days: Number(expiration),
        },
        p_reason: reason.trim(),
      });
      setBusy(false);
      onSaved();
      onClose();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'Kampanya güncellenemedi.');
    }
  };

  return (
    <Sheet
      visible
      title="Kampanyayı düzenle"
      subtitle={`${campaign.name} · ${campaign.code}`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? <AppText variant="caption" color={colors.danger}>{error}</AppText> : null}
          <ActionPill
            label={busy ? 'Kaydediliyor…' : 'Kaydet'}
            icon="save-outline"
            disabled={busy || reason.trim().length < 10}
            onPress={() => void save()}
          />
          <ActionPill label="Vazgeç" icon="close" tone="neutral" disabled={busy} onPress={onClose} />
        </View>
      }
    >
      <AppText variant="caption" color={colors.textSecondary}>Durum</AppText>
      <ChipBar
        options={[
          { value: 'draft', label: 'Taslak' },
          { value: 'active', label: 'Aktif' },
          { value: 'paused', label: 'Duraklatıldı' },
          { value: 'ended', label: 'Bitti' },
        ]}
        value={status}
        onChange={(value) => setStatus(value as Campaign['status'])}
      />
      <AppText variant="caption" color={colors.textSecondary}>
        Ödüller dolar (USD) olarak girilir ve onay süresi dolunca kullanıcının çekilebilir kazanç bakiyesine eklenir. İlk paket alımı + görüşmede paket satışı.
      </AppText>
      <Field label="İlk paket alımı ödülü (USD)" value={purchaseReward} onChange={setPurchaseReward} keyboardType="decimal-pad" />
      <Field label="İlk paket alımı eşiği (USD)" value={minPurchase} onChange={setMinPurchase} keyboardType="decimal-pad" />
      <Field label="Görüşmede paket satışı ödülü (USD)" value={saleReward} onChange={setSaleReward} keyboardType="decimal-pad" />
      <Field label="Satış eşiği (USD)" value={minSale} onChange={setMinSale} keyboardType="decimal-pad" />
      <Field label="Ödül onay süresi (saat)" value={holdHours} onChange={setHoldHours} keyboardType="number-pad" />
      <Field label="Tamamlama penceresi (gün)" value={expiration} onChange={setExpiration} keyboardType="number-pad" />
      <AppText variant="caption" color={colors.textSecondary}>Değişiklik nedeni (en az 10 karakter)</AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        placeholder="Nedenini kısaca yazın…"
        placeholderTextColor={colors.muted}
        style={{
          minHeight: 84,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.md,
          fontSize: 15,
          color: colors.text,
          textAlignVertical: 'top',
        }}
      />
      <InfoBanner>Kampanya değişiklikleri denetim kaydına yazılır ve yalnızca yeni davetleri etkiler.</InfoBanner>
    </Sheet>
  );
}

export default function AdminInviteScreen() {
  const { has } = useAdmin();
  const canManage = has('invite.manage');
  const [rawTab, setTab] = useState('overview');
  const canTab = useAdminTabGate('invite');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [review, setReview] = useState('');
  const [offset, setOffset] = useState(0);
  const [detailRow, setDetailRow] = useState<ReferralRow | null>(null);
  const [rewardSearch, setRewardSearch] = useState('');
  const [rewardStatus, setRewardStatus] = useState('');
  const [rewardKind, setRewardKind] = useState('');
  const [rewardOffset, setRewardOffset] = useState(0);
  const [retryRow, setRetryRow] = useState<RewardRow | null>(null);
  const [retryReason, setRetryReason] = useState('');
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const debounced = useDebouncedValue(search);
  const rewardDebounced = useDebouncedValue(rewardSearch);

  const summary = useAdminQuery(
    useCallback(() => adminRpc<Summary>('admin_referral_summary'), [])
  );
  const referrals = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<ReferralRow>>('admin_list_referrals', {
          p_search: debounced || null,
          p_status: status || null,
          p_review: review || null,
          p_limit: 25,
          p_offset: offset,
        }),
      [debounced, status, review, offset]
    )
  );
  const rewards = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<RewardRow>>('admin_list_referral_rewards', {
          p_search: rewardDebounced || null,
          p_status: rewardStatus || null,
          p_kind: rewardKind || null,
          p_limit: 25,
          p_offset: rewardOffset,
        }),
      [rewardDebounced, rewardStatus, rewardKind, rewardOffset]
    )
  );

  const runRetry = async () => {
    if (!retryRow) return;
    setRetryBusy(true);
    setRetryError(null);
    try {
      await adminRpc('admin_retry_referral_reward', {
        p_reward_id: retryRow.id,
        p_reason: retryReason.trim(),
      });
      setRetryBusy(false);
      setRetryRow(null);
      setRetryReason('');
      rewards.reload();
    } catch (caught) {
      setRetryBusy(false);
      setRetryError(caught instanceof Error ? caught.message : 'Ödül yeniden denenemedi.');
    }
  };

  if (!has('invite.view')) {
    return <InfoBanner>Bu sayfa için davet görüntüleme yetkisi gerekir.</InfoBanner>;
  }

  return (
    <AdminPage>
      <AdminHeader
        title="SIGO INVITE"
        subtitle="Davet kampanyası, ödüller ve risk incelemesi"
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />

        {tab === 'overview' ? (
          summary.loading && !summary.data ? (
            <LoadingBlock />
          ) : summary.error ? (
            <ErrorBlock message={summary.error} onRetry={summary.reload} />
          ) : summary.data ? (
            <SummaryView
              summary={summary.data}
              canManage={canManage}
              onEdit={() => setEditorOpen(true)}
            />
          ) : null
        ) : null}

        {tab === 'referrals' ? (
          <View style={{ gap: spacing.sm }}>
            <SearchField
              value={search}
              onChangeText={(value) => { setSearch(value); setOffset(0); }}
              placeholder="Davet eden, davet edilen veya kod"
            />
            <ChipBar
              options={[{ value: '', label: 'Tüm durumlar' }, ...STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))]}
              value={status}
              onChange={(value) => { setStatus(value); setOffset(0); }}
            />
            <ChipBar
              options={[{ value: '', label: 'Tüm incelemeler' }, ...Object.entries(REVIEW_LABELS).map(([value, label]) => ({ value, label }))]}
              value={review}
              onChange={(value) => { setReview(value); setOffset(0); }}
            />
            {referrals.loading && !referrals.data ? <LoadingBlock /> : null}
            {referrals.error ? <ErrorBlock message={referrals.error} onRetry={referrals.reload} /> : null}
            {referrals.data && referrals.data.rows.length === 0 ? (
              <EmptyBlock title="Davet bulunamadı" hint="Filtreleri değiştirerek tekrar deneyin." />
            ) : null}
            {referrals.data?.rows.map((row) => (
              <Pressable key={row.invitee_id} accessibilityRole="button" onPress={() => setDetailRow(row)}>
                <SectionCard>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Avatar uri={row.invitee_avatar_url} name={row.invitee_username} size={40} userId={row.invitee_id} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="body">{row.invitee_username}</AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {row.inviter_username} · {row.attribution_source} · {fmtDateTime(row.registered_at)}
                      </AppText>
                    </View>
                    <StatusBadge label={STATUS_LABELS[row.status] ?? row.status} tone={statusTone(row.status)} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          height: 6,
                          borderRadius: radius.full,
                          backgroundColor: colors.surfaceStrong,
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            width: `${Math.max(0, Math.min(100, row.progress))}%`,
                            height: '100%',
                            borderRadius: radius.full,
                            backgroundColor: colors.accent,
                          }}
                        />
                      </View>
                    </View>
                    <AppText variant="small" color={colors.textSecondary}>%{row.progress}</AppText>
                    <AppText variant="small" color={colors.accent}>{rewardValue(row.total_reward_minor, row.total_reward_coins)}</AppText>
                    {row.review_status === 'pending' || row.review_status === 'hold' ? (
                      <StatusBadge label="İncele" tone="warning" />
                    ) : null}
                    {row.unlinked_at ? <StatusBadge label="Bağlantı kesildi" tone="neutral" /> : null}
                    {row.risk_score > 0 ? <AppText variant="small" color={colors.danger}>Risk {row.risk_score}</AppText> : null}
                  </View>
                </SectionCard>
              </Pressable>
            ))}
            {referrals.data ? (
              <Pager
                total={referrals.data.total}
                limit={referrals.data.limit}
                offset={referrals.data.offset}
                onChange={setOffset}
              />
            ) : null}
          </View>
        ) : null}

        {tab === 'rewards' ? (
          <View style={{ gap: spacing.sm }}>
            <SearchField
              value={rewardSearch}
              onChangeText={(value) => { setRewardSearch(value); setRewardOffset(0); }}
              placeholder="Davet eden veya davet edilen"
            />
            <ChipBar
              options={REWARD_STATUS_FILTERS}
              value={rewardStatus}
              onChange={(value) => { setRewardStatus(value); setRewardOffset(0); }}
            />
            <ChipBar
              options={REWARD_KIND_FILTERS}
              value={rewardKind}
              onChange={(value) => { setRewardKind(value); setRewardOffset(0); }}
            />
            {rewards.loading && !rewards.data ? <LoadingBlock /> : null}
            {rewards.error ? <ErrorBlock message={rewards.error} onRetry={rewards.reload} /> : null}
            {rewards.data ? (
              <RewardList
                rows={rewards.data.rows}
                total={rewards.data.total}
                limit={rewards.data.limit}
                offset={rewards.data.offset}
                onOffset={setRewardOffset}
                canManage={canManage}
                onRetry={(row) => { setRetryRow(row); setRetryReason(''); setRetryError(null); }}
              />
            ) : null}
          </View>
        ) : null}

        {tab === 'campaign' ? (
          <View style={{ gap: spacing.sm }}>
            {summary.loading && !summary.data ? <LoadingBlock /> : null}
            {summary.error ? <ErrorBlock message={summary.error} onRetry={summary.reload} /> : null}
            {summary.data?.campaign ? (
              <SectionCard
                title={summary.data.campaign.name}
                subtitle={`${summary.data.campaign.code} · ${summary.data.campaign.status}`}
                right={
                  canManage ? (
                    <ActionPill label="Düzenle" icon="create-outline" onPress={() => setEditorOpen(true)} />
                  ) : undefined
                }
              >
                <KeyValueList
                  rows={[
                    { label: 'Başlangıç', value: fmtDateTime(summary.data.campaign.starts_at) },
                    { label: 'Bitiş', value: summary.data.campaign.ends_at ? fmtDateTime(summary.data.campaign.ends_at) : 'Süresiz' },
                    { label: 'Pencere', value: `${summary.data.campaign.expiration_days} gün` },
                    { label: 'İlk paket alımı', value: `${rewardValue(summary.data.campaign.purchase_reward_minor ?? 40, 0)} · min ${fmtMoney(summary.data.campaign.min_purchase_minor ?? 499)}` },
                    { label: 'Görüşmede paket satışı', value: `${rewardValue(summary.data.campaign.sale_reward_minor ?? 20, 0)} · min ${fmtMoney(summary.data.campaign.min_sale_minor ?? 199)}` },
                    { label: 'Ödül onay süresi', value: `${summary.data.campaign.reward_hold_hours ?? 72} saat` },
                    { label: 'Toplam', value: rewardValue(summary.data.campaign.total_reward_minor, summary.data.campaign.total_reward_coins) },
                    { label: 'Maks. hesap yaşı', value: `${summary.data.campaign.max_referral_age_days} gün` },
                    { label: 'Liderlik tablosu', value: summary.data.campaign.leaderboard_enabled ? 'Açık' : 'Kapalı' },
                    { label: 'Paylaşım adresi', value: summary.data.campaign.share_base_url },
                  ]}
                />
              </SectionCard>
            ) : summary.data ? (
              <EmptyBlock title="Kampanya yok" hint="SQL kurulumu sonrası varsayılan kampanya oluşur." />
            ) : null}
            <InfoBanner>
              Ödül tutarları istemcide sabit değildir; değişiklikler sunucudaki kampanya kaydına yazılır ve
              denetim kaydında izlenir.
            </InfoBanner>
          </View>
        ) : null}
      </ScrollView>

      {detailRow ? (
        <ReferralDetailSheet
          row={detailRow}
          canManage={canManage}
          onClose={() => setDetailRow(null)}
          onChanged={() => {
            referrals.reload();
            summary.reload();
          }}
        />
      ) : null}

      {editorOpen && summary.data?.campaign ? (
        <CampaignEditor
          campaign={summary.data.campaign}
          onClose={() => setEditorOpen(false)}
          onSaved={() => summary.reload()}
        />
      ) : null}

      <ReasonSheet
        visible={Boolean(retryRow)}
        title="Ödülü yeniden dene"
        description={retryRow ? `${REWARD_KIND_LABELS[retryRow.kind] ?? retryRow.kind} · ${rewardValue(retryRow.amount_minor, retryRow.coins)}` : undefined}
        reason={retryReason}
        onChangeReason={setRetryReason}
        confirmLabel="Yeniden dene"
        busy={retryBusy}
        error={retryError}
        confirmDisabled={retryReason.trim().length < 10}
        onCancel={() => {
          if (retryBusy) return;
          setRetryRow(null);
          setRetryError(null);
        }}
        onConfirm={() => void runRetry()}
      >
        {retryRow?.last_error ? (
          <InfoBanner tone="warning">Son hata: {retryRow.last_error}</InfoBanner>
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}
