import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber, fmtRelative, shortId } from '@/features/admin/format';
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
  SearchField,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';
import {
  DEFAULT_PDF_COLUMNS,
  INVITE_PDF_COLUMNS,
  SOURCE_LABELS,
  SOURCE_OPTIONS,
  accountStateLabel,
  accountStateTone,
  callsText,
  channelLabel,
  clickText,
  coinsText,
  countryLabel,
  deletedText,
  formatRewardValue,
  identityText,
  inviteStatusLabel,
  inviteeName,
  inviterName,
  lastActiveText,
  minutesText,
  paidBrief,
  platformLabel,
  registeredText,
  shareWhereText,
  signupText,
  sourceLabel,
  type GroupedUserInvitesReport,
  type InviterGroup,
  type InviterSummary,
  type InviteColumnKey,
  type UserInviteRow,
  type UserInvitesReport,
  type UserInviteTotals,
} from '@/features/admin/userInvitesShared';
import { createUserInvitesPdf, shareUserInvitesPdf } from '@/features/admin/userInvitesPdf';
import {
  USER_INVITES_PDF_LANG_OPTIONS,
  type UserInvitesPdfLang,
} from '@/features/admin/userInvitesPdfLocale';
import {
  REFERRAL_MILESTONE_STATUS_LABELS,
  REFERRAL_REVIEW_LABELS,
  REFERRAL_REWARD_KIND_LABELS,
  REFERRAL_REWARD_STATUS_LABELS,
  referralMilestoneTone,
  referralReviewTone,
  referralRewardTone,
  referralStatusTone,
  type ReferralCampaignInfo,
  type ReferralDetailInfo,
  type ReferralMilestoneInfo,
  type ReferralRewardInfo,
  type ReferralSummaryInfo,
} from '@/features/admin/referralStages';

/** Sayfa başına davet eden (kod paylaşan) kullanıcı sayısı. */
const INVITER_PAGE_SIZE = 10;
const PDF_LIMIT = 1000;

const STATE_FILTER_OPTIONS = [
  { value: '', label: 'Tüm durumlar' },
  { value: 'active', label: 'Aktif' },
  { value: 'suspended', label: 'Askıda / kısıtlı' },
  { value: 'deleted', label: 'Silinen' },
];

const SOURCE_FILTER_OPTIONS = [
  { value: '', label: 'Tüm kaynaklar' },
  ...SOURCE_OPTIONS.map((source) => ({ value: source, label: SOURCE_LABELS[source] ?? source })),
];

const PERIOD_OPTIONS = [
  { value: '', label: 'Tüm zamanlar' },
  { value: 'today', label: 'Bugün' },
  { value: '7d', label: 'Son 7 gün' },
  { value: '30d', label: 'Son 30 gün' },
  { value: '90d', label: 'Son 90 gün' },
];

function localIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Seçilen hızlı tarih aralığını sunucunun beklediği YYYY-MM-DD sınırlarına çevirir. */
function periodRange(period: string): { from: string | null; to: string | null } {
  if (!period) return { from: null, to: null };
  const today = new Date();
  const to = localIsoDate(today);
  if (period === 'today') return { from: to, to };
  const days = period === '7d' ? 6 : period === '30d' ? 29 : 89;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  return { from: localIsoDate(start), to };
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
        {value}
      </AppText>
    </View>
  );
}

function DetailSection({ title, rows }: { title: string; rows: { label: string; value: ReactNode }[] }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '800', letterSpacing: 0.3 }}>
        {title.toLocaleUpperCase('tr-TR')}
      </AppText>
      <KeyValueList rows={rows} />
    </View>
  );
}

function RowDetail({ row }: { row: UserInviteRow }) {
  const inviter = row.inviter;
  return (
    <View style={styles.detail}>
      <DetailSection
        title="Hesap ve kimlik"
        rows={[
          { label: 'E-posta', value: row.invitee_email || '—' },
          { label: 'Kullanıcı ID', value: row.invitee_id },
          { label: 'Sigo No', value: row.invitee_public_id || '—' },
          {
            label: 'Ülke',
            value: row.invitee_country_code
              ? `${countryLabel(row.invitee_country_code)} (${row.invitee_country_code})`
              : '—',
          },
          { label: 'Kayıt', value: registeredText(row) },
          { label: 'Kayıt yeri / kanal', value: signupText(row) },
          {
            label: 'Hesap durumu',
            value: <StatusBadge label={accountStateLabel(row.account_state)} tone={accountStateTone(row.account_state)} />,
          },
          { label: 'Hâlâ aktif', value: row.is_active ? 'Evet' : 'Hayır' },
          { label: 'Silinme', value: deletedText(row) },
          {
            label: 'Son aktiflik',
            value: row.last_active_at
              ? `${fmtDateTime(row.last_active_at)} (${fmtRelative(row.last_active_at)})`
              : 'Hareket yok',
          },
        ]}
      />

      <DetailSection
        title="Davet bilgisi"
        rows={[
          { label: 'Davet kodu', value: row.code ?? '—' },
          { label: 'Davet tarihi', value: fmtDateTime(row.invited_at) },
          { label: 'Geliş kaynağı', value: sourceLabel(row.attribution_source) },
          { label: 'Davet durumu', value: inviteStatusLabel(row.invite_status) },
          { label: 'Doğrulama', value: row.verified_at ? fmtDateTime(row.verified_at) : '—' },
          { label: 'Tamamlanma', value: row.completed_at ? fmtDateTime(row.completed_at) : '—' },
          { label: 'Son geçerlilik', value: row.expires_at ? fmtDateTime(row.expires_at) : '—' },
          { label: 'Ödül', value: formatRewardValue(row.reward_minor, row.reward_coins) },
          { label: 'İnceleme', value: row.review_status ?? '—' },
          { label: 'İşaretli', value: row.flagged ? 'Evet' : 'Hayır' },
          { label: 'Bağlantı tıklaması', value: row.click ? clickText(row) : 'Tıklama kaydı yok' },
        ]}
      />

      <DetailSection
        title="Aktivite ve iletişim"
        rows={[
          {
            label: 'Uygulamada süre',
            value: `${minutesText(row.app_minutes)} · ${fmtNumber(row.app_sessions)} oturum`,
          },
          { label: 'Aktif gün', value: fmtNumber(row.active_days) },
          { label: 'Gönderdiği mesaj', value: fmtNumber(row.messages_sent) },
          { label: 'Aramalar', value: callsText(row) },
          { label: 'İletişim kurduğu hesap', value: fmtNumber(row.contacts_count) },
          { label: 'Son aktiflik', value: lastActiveText(row) },
        ]}
      />

      <DetailSection
        title="Coin ve ödemeler"
        rows={[
          { label: 'Coin bakiyesi', value: fmtCoins(row.coin_balance) },
          {
            label: 'Bonus / satın alınan',
            value: `${fmtNumber(row.bonus_coins)} / ${fmtNumber(row.purchased_coins)}`,
          },
          { label: 'Harcanan', value: fmtNumber(row.spent_coins) },
          { label: 'Satın aldığı coin', value: paidBrief(row) },
          { label: 'Detay', value: coinsText(row).replace(/\n/g, ' · ') },
        ]}
      />

      <DetailSection
        title="Davet eden (kodu paylaşan)"
        rows={[
          { label: 'Ad soyad', value: inviterName(inviter) },
          { label: 'Kullanıcı adı', value: inviter.username ? `@${inviter.username}` : '—' },
          { label: 'Kullanıcı ID', value: inviter.id },
          {
            label: 'Ülke / platform',
            value: `${inviter.country_code ? countryLabel(inviter.country_code) : '—'} · ${platformLabel(inviter.platform)}`,
          },
          { label: 'Kod oluşturma', value: fmtDateTime(inviter.code_created_at) },
          { label: 'Paylaşım (son)', value: inviter.last_shared_at ? fmtDateTime(inviter.last_shared_at) : 'Kayıt yok' },
          { label: 'Paylaşım kanalı', value: channelLabel(inviter.last_share_channel) },
          {
            label: 'Paylaşım platformu / ülke',
            value: `${platformLabel(inviter.last_share_platform)} / ${inviter.last_share_country ?? '—'}`,
          },
          { label: 'Paylaşım sayısı', value: fmtNumber(inviter.share_count) },
          {
            label: 'Bağlantı tıklaması',
            value: inviter.last_click_at
              ? `${fmtDateTime(inviter.last_click_at)} · ${fmtNumber(inviter.click_count)} tıklama`
              : 'Tıklama yok',
          },
          {
            label: 'Tıklama platformu / ülke',
            value: `${platformLabel(inviter.last_click_platform)} / ${inviter.last_click_country ?? '—'}`,
          },
          { label: 'Paylaşım özeti', value: shareWhereText(inviter).replace(/\n/g, ' · ') },
          { label: 'Kimlik özeti', value: identityText(row).replace(/\n/g, ' · ') },
        ]}
      />
    </View>
  );
}

function SmallButton({
  label,
  subtle,
  onPress,
}: {
  label: string;
  subtle?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.smallButton, subtle ? styles.smallButtonSubtle : null]}
    >
      <AppText variant="small" color={subtle ? colors.textSecondary : colors.accent} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function CheckRow({
  checked,
  title,
  description,
  onPress,
}: {
  checked: boolean;
  title: string;
  description?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onPress}
      style={styles.checkRow}
    >
      <View style={[styles.checkbox, checked ? styles.checkboxOn : null]}>
        {checked ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="small" color={colors.muted}>
            {description}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Davet kodu paylaşanların avatar şeridi. Her kartta avatarın üzerinde
 * davetli sayısı, altında ad ve kaç davetlinin hâlâ aktif olduğu yazar.
 * Avatara dokununca o davet edene odaklanılır (davetlileri açılır), seçili
 * avatara tekrar dokununca odak kalkar.
 */
function InviterStrip({
  inviters,
  focusId,
  onSelect,
}: {
  inviters: InviterSummary[];
  focusId: string | null;
  onSelect: (id: string | null) => void;
}) {
  if (inviters.length === 0) return null;
  return (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0.2 }} numberOfLines={1}>
          Davet edenler
        </AppText>
        <View style={styles.stripCount}>
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
            {fmtNumber(inviters.length)}
          </AppText>
        </View>
        <AppText variant="small" color={colors.muted} style={{ flex: 1 }} numberOfLines={1}>
          Avatara dokun: kaç davetli getirdiğini gör
        </AppText>
        {focusId ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tüm davet edenleri göster"
            hitSlop={8}
            onPress={() => onSelect(null)}
          >
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
              Tümü
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripList}>
        {inviters.map((inviter) => {
          const name = inviterName(inviter);
          const handle = inviter.username ? `@${inviter.username}` : null;
          const active = focusId === inviter.inviter_id;
          return (
            <Pressable
              key={inviter.inviter_id}
              accessibilityRole="button"
              accessibilityLabel={`${handle ?? name}: ${fmtNumber(inviter.invited)} davetli, ${fmtNumber(inviter.active)} aktif. Davetlilerini göster.`}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(active ? null : inviter.inviter_id)}
              style={({ pressed }) => [
                styles.stripCard,
                active ? styles.stripCardActive : null,
                pressed ? { opacity: 0.78 } : null,
              ]}
            >
              <View style={styles.stripAvatarWrap}>
                <Avatar uri={inviter.avatar_url} name={name} userId={inviter.inviter_id} size={52} />
                <View style={styles.stripBadge}>
                  <AppText variant="small" color={colors.onPrimary} style={{ fontSize: 11, fontWeight: '800' }}>
                    {fmtNumber(inviter.invited)}
                  </AppText>
                </View>
              </View>
              <AppText variant="small" numberOfLines={1} style={styles.stripName}>
                {name}
              </AppText>
              {handle && name !== handle ? (
                <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.stripHandle}>
                  {handle}
                </AppText>
              ) : null}
              <AppText
                variant="small"
                color={active ? colors.accent : colors.textSecondary}
                numberOfLines={1}
                style={styles.stripMeta}
              >
                {fmtNumber(inviter.invited)} davetli
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Odaktaki davet edenin altında gösterilen iki aşamalı kampanya kural kartı. */
function StageRulesCard({ campaign }: { campaign: ReferralCampaignInfo | null }) {
  if (!campaign) return null;
  const hold = campaign.reward_hold_hours ?? 72;
  return (
    <View style={styles.stageRules}>
      <AppText variant="caption" style={{ fontWeight: '800' }}>
        Kampanya aşamaları
      </AppText>
      <AppText variant="small" color={colors.textSecondary}>
        1) Paket alımı: en az {fmtMoney(campaign.min_purchase_minor ?? 0)} canlı alım →{' '}
        {fmtMoney(campaign.purchase_reward_minor ?? 0)} davet ödülü
      </AppText>
      <AppText variant="small" color={colors.textSecondary}>
        2) Görüşmede satış: en az {fmtMoney(campaign.min_sale_minor ?? 0)} canlı satış →{' '}
        {fmtMoney(campaign.sale_reward_minor ?? 0)} davet ödülü
      </AppText>
      <AppText variant="small" color={colors.muted}>
        Ödül, ödeme onayından {hold} saat sonra hesaba geçer · davet penceresi {campaign.expiration_days} gün. Davetlinin
        hangi aşamada olduğunu görmek için kartını açın.
      </AppText>
    </View>
  );
}

function stageGoal(campaign: ReferralCampaignInfo | null, kind: 'purchase' | 'sale'): string | null {
  if (!campaign) return null;
  const min = kind === 'purchase' ? campaign.min_purchase_minor : campaign.min_sale_minor;
  const reward = kind === 'purchase' ? campaign.purchase_reward_minor : campaign.sale_reward_minor;
  const hold = campaign.reward_hold_hours ?? 72;
  if (min == null && reward == null) return null;
  const action = kind === 'purchase' ? 'canlı paket alımı' : 'canlı görüşme içi paket satışı';
  return `${min != null ? `En az ${fmtMoney(min)} ` : ''}${action}${reward != null ? ` → ${fmtMoney(reward)} ödül` : ''} · onaydan ${hold} saat sonra hesaba geçer`;
}

function StageBlock({
  title,
  goal,
  milestone,
  reward,
  emptyHint,
}: {
  title: string;
  goal: string | null;
  milestone: ReferralMilestoneInfo | null;
  reward: ReferralRewardInfo | null;
  emptyHint: string;
}) {
  const evidence = milestone?.evidence ?? {};
  const badge = reward
    ? { label: REFERRAL_REWARD_STATUS_LABELS[reward.status] ?? reward.status, tone: referralRewardTone(reward.status) }
    : milestone
      ? {
          label: REFERRAL_MILESTONE_STATUS_LABELS[milestone.status] ?? milestone.status,
          tone: referralMilestoneTone(milestone.status),
        }
      : { label: 'Bekliyor', tone: 'neutral' as const };

  const lines: string[] = [];
  if (milestone) {
    const parts: string[] = [];
    if (evidence.qualifying_at) parts.push(`Koşul: ${fmtDateTime(evidence.qualifying_at)}`);
    else if (milestone.completed_at) parts.push(`Tamamlandı: ${fmtDateTime(milestone.completed_at)}`);
    if (typeof evidence.amount_minor === 'number' && evidence.amount_minor > 0) {
      parts.push(`Tutar: ${fmtMoney(evidence.amount_minor)}`);
    }
    if (evidence.release_after) parts.push(`Onay sonrası: ${fmtDateTime(evidence.release_after)}`);
    const refId = evidence.payment_id ?? evidence.sale_id ?? null;
    if (refId) parts.push(`${evidence.payment_id ? 'Ödeme' : 'Satış'} No: ${shortId(refId)}`);
    if (parts.length) lines.push(parts.join(' · '));
  }
  if (reward) {
    const parts: string[] = [`Ödül: ${formatRewardValue(reward.amount_minor, reward.coins)}`];
    if (reward.credited_at) parts.push(`Hesaba geçti: ${fmtDateTime(reward.credited_at)}`);
    if (reward.status === 'failed' && reward.attempts > 0) parts.push(`Deneme: ${reward.attempts}`);
    lines.push(parts.join(' · '));
    if (reward.last_error) lines.push(`Hata: ${reward.last_error}`);
  }

  return (
    <View style={styles.stageBlock}>
      <View style={styles.stageHead}>
        <AppText variant="caption" style={{ fontWeight: '800', flex: 1 }}>
          {title}
        </AppText>
        <StatusBadge label={badge.label} tone={badge.tone} />
      </View>
      {goal ? (
        <AppText variant="small" color={colors.muted}>
          {goal}
        </AppText>
      ) : null}
      {lines.length === 0 ? (
        <AppText variant="small" color={colors.muted}>
          {emptyHint}
        </AppText>
      ) : (
        lines.map((line, index) => (
          <AppText
            key={index}
            variant="small"
            color={line.startsWith('Hata:') ? colors.danger : colors.textSecondary}
          >
            {line}
          </AppText>
        ))
      )}
    </View>
  );
}

/**
 * Davetli kartı açıldığında SIGO INVITE kampanya aşamalarını (`admin_get_referral`)
 * yükler: paket alımı / görüşmede satış aşamaları, ödül durumları, risk ve yönetici
 * işlemleri. Yeni modelde kaydı olmayan eski davetliler için bilgi notu gösterir.
 */
function InviteeStages({ row, campaign }: { row: UserInviteRow; campaign: ReferralCampaignInfo | null }) {
  const inviteeId = row.invitee_id;
  const loadDetail = useCallback(
    () => adminRpc<ReferralDetailInfo>('admin_get_referral', { p_invitee: inviteeId }),
    [inviteeId],
  );
  const detail = useAdminQuery<ReferralDetailInfo>(loadDetail, true);
  const info = detail.data;

  const header = (
    <AppText variant="caption" color={colors.accent} style={{ fontWeight: '800', letterSpacing: 0.3 }}>
      DAVET AŞAMALARI (SIGO INVITE)
    </AppText>
  );

  if (detail.loading && !info) {
    return (
      <View style={styles.stageWrap}>
        {header}
        <AppText variant="small" color={colors.muted}>
          Aşamalar yükleniyor…
        </AppText>
      </View>
    );
  }
  if (detail.error && !info) {
    const notFound = detail.error.toLowerCase().includes('referral_not_found');
    return (
      <View style={styles.stageWrap}>
        {header}
        <InfoBanner tone="info">
          {notFound
            ? `Bu davetli için kampanya aşama kaydı yok (eski kayıt olabilir). Davet durumu: ${inviteStatusLabel(row.invite_status)}`
            : `Aşama detayı alınamadı: ${detail.error}`}
        </InfoBanner>
      </View>
    );
  }
  if (!info) return null;

  const purchaseReward = info.rewards.find((item) => item.kind === 'purchase') ?? null;
  const saleReward = info.rewards.find((item) => item.kind === 'sale') ?? null;
  const purchaseMilestone = info.milestones.find((item) => item.kind === 'purchase') ?? null;
  const saleMilestone = info.milestones.find((item) => item.kind === 'sale') ?? null;
  const otherRewards = info.rewards.filter((item) => item.kind !== 'purchase' && item.kind !== 'sale');
  const unresolvedRisk = info.risk_events.filter((event) => !event.resolved_at);

  const summaryRows: { label: string; value: string }[] = [
    { label: 'Risk puanı', value: fmtNumber(info.invite.risk_score) },
    { label: 'Ödül toplamı', value: formatRewardValue(info.invite.total_reward_minor, info.invite.total_reward_coins) },
    {
      label: 'Son geçerlilik',
      value: info.invite.expires_at
        ? `${fmtDateTime(info.invite.expires_at)} (${fmtRelative(info.invite.expires_at)})`
        : '—',
    },
    { label: 'Tamamlanma', value: info.invite.completed_at ? fmtDateTime(info.invite.completed_at) : '—' },
  ];
  if (info.invite.review_reason) summaryRows.push({ label: 'İnceleme gerekçesi', value: info.invite.review_reason });
  if (info.invite.flag_reason) summaryRows.push({ label: 'İşaret nedeni', value: info.invite.flag_reason });
  if (info.invite.unlinked_at) {
    summaryRows.push({ label: 'Bağlantı kesilme', value: fmtDateTime(info.invite.unlinked_at) });
  }

  return (
    <View style={styles.stageWrap}>
      {header}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <StatusBadge label={inviteStatusLabel(info.invite.status)} tone={referralStatusTone(info.invite.status)} />
        <StatusBadge
          label={REFERRAL_REVIEW_LABELS[info.invite.review_status] ?? info.invite.review_status}
          tone={referralReviewTone(info.invite.review_status)}
        />
        {info.invite.reward_hold ? <StatusBadge label="Ödül bekletiliyor" tone="warning" /> : null}
        {info.invite.flagged ? <StatusBadge label="Şüpheli / işaretli" tone="warning" /> : null}
      </View>

      <StageBlock
        title="1. İlk paket alımı"
        goal={stageGoal(campaign, 'purchase')}
        milestone={purchaseMilestone}
        reward={purchaseReward}
        emptyHint="Bu davetli bu pencerede canlı paket satın almadı (ödemesi iade/iptal edilmiş olabilir)."
      />
      <StageBlock
        title="2. Görüşmede paket satışı"
        goal={stageGoal(campaign, 'sale')}
        milestone={saleMilestone}
        reward={saleReward}
        emptyHint="Bu davetli bu pencerede canlı görüşme içi paket satmadı."
      />

      {otherRewards.length > 0 ? (
        <View style={{ gap: 2 }}>
          <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
            Diğer ödüller (eski model)
          </AppText>
          {otherRewards.map((item) => (
            <View key={item.id} style={styles.stageRewardLine}>
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {REFERRAL_REWARD_KIND_LABELS[item.kind] ?? item.kind} ·{' '}
                {formatRewardValue(item.amount_minor, item.coins)}
                {item.credited_at ? ` · ${fmtDateTime(item.credited_at)}` : ''}
              </AppText>
              <StatusBadge
                label={REFERRAL_REWARD_STATUS_LABELS[item.status] ?? item.status}
                tone={referralRewardTone(item.status)}
              />
            </View>
          ))}
        </View>
      ) : null}

      <KeyValueList rows={summaryRows} />

      {info.risk_events.length > 0 ? (
        <View style={{ gap: 2 }}>
          <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
            Risk olayları ({fmtNumber(info.risk_events.length)}
            {unresolvedRisk.length > 0 ? ` · ${fmtNumber(unresolvedRisk.length)} açık` : ''})
          </AppText>
          {info.risk_events.slice(0, 5).map((event) => (
            <AppText key={event.id} variant="small" color={colors.muted}>
              • {event.event_type} · {event.created_at ? fmtDateTime(event.created_at) : '—'}
              {event.resolved_at ? ' · çözüldü' : ''}
            </AppText>
          ))}
        </View>
      ) : null}

      {info.audit.length > 0 ? (
        <View style={{ gap: 2 }}>
          <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
            Son yönetici işlemleri
          </AppText>
          {info.audit.slice(0, 3).map((entry) => (
            <AppText key={entry.id} variant="small" color={colors.muted}>
              • {entry.action} · {entry.created_at ? fmtDateTime(entry.created_at) : '—'}
              {entry.reason ? ` · ${entry.reason}` : ''}
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function AdminUserInvitesScreen() {
  const { me } = useAdmin();
  const adminName = me?.display_name || me?.username || 'Admin';
  const params = useLocalSearchParams<{ inviter?: string }>();
  const rawInviter: unknown = (params as Record<string, unknown>).inviter;
  const paramInviter = Array.isArray(rawInviter)
    ? String(rawInviter[0] ?? '')
    : typeof rawInviter === 'string'
      ? rawInviter
      : '';
  const initialInviter = paramInviter.trim() ? paramInviter.trim() : null;

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [stateFilter, setStateFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [period, setPeriod] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  // Yönetim Merkezi'ndeki avatardan gelindiyse (?inviter=) doğrudan o davet edene odaklanılır.
  const [focusInviterId, setFocusInviterId] = useState<string | null>(initialInviter);
  const [expandedInviterId, setExpandedInviterId] = useState<string | null>(initialInviter);
  const [expandedInviteeId, setExpandedInviteeId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warning' | 'danger'; text: string } | null>(null);

  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState<InviteColumnKey[]>(DEFAULT_PDF_COLUMNS);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeInviters, setIncludeInviters] = useState(true);
  const [includeAvatars, setIncludeAvatars] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfLang, setPdfLang] = useState<UserInvitesPdfLang>('tr');

  const range = useMemo(() => periodRange(period), [period]);

  const filters = useMemo(
    () => ({
      p_search: debouncedSearch.trim() || null,
      p_state: stateFilter || null,
      p_source: sourceFilter || null,
      p_from: range.from,
      p_to: range.to,
    }),
    [debouncedSearch, stateFilter, sourceFilter, range],
  );

  const loadReport = useCallback(
    () =>
      adminRpc<GroupedUserInvitesReport>('admin_user_invites_by_inviter', {
        ...filters,
        p_limit: INVITER_PAGE_SIZE,
        p_offset: offset,
        p_inviter_id: focusInviterId,
      }),
    [filters, offset, focusInviterId],
  );
  const report = useAdminQuery(loadReport);

  // Aktif kampanyanın aşama kuralları (paket alımı / görüşmede satış eşikleri).
  const loadSummary = useCallback(() => adminRpc<ReferralSummaryInfo>('admin_referral_summary'), []);
  const summaryQuery = useAdminQuery<ReferralSummaryInfo>(loadSummary);
  const campaign = summaryQuery.data?.campaign ?? null;

  const data = report.data;
  const totals = data?.totals;
  const groups = data?.groups ?? [];
  const inviters = data?.inviters ?? [];
  const hasFilters = Boolean(search.trim() || stateFilter || sourceFilter || period);
  const activeFilterCount = [stateFilter, sourceFilter, period].filter(Boolean).length;
  // Sunucu yanıtı gerçekten odak isteğine ait mi? (geç gelen eski yanıt karışmasın)
  const focusActive = Boolean(focusInviterId && data && data.focus_inviter_id === focusInviterId);
  const focusedGroup = focusActive ? (groups[0] ?? null) : null;

  function resetExpanded() {
    setExpandedInviterId(null);
    setExpandedInviteeId(null);
  }

  /** Arama/filtre değişince odak ve açık kartlar sıfırlanır, ilk sayfaya dönülür. */
  function resetView() {
    setFocusInviterId(null);
    setExpandedInviterId(null);
    setExpandedInviteeId(null);
    setOffset(0);
  }

  /** Avatara dokununca davet edene odaklan: kartı açık gelir, davetlileri listelenir. */
  function focusInviter(id: string | null) {
    setFocusInviterId(id);
    setExpandedInviterId(id);
    setExpandedInviteeId(null);
    setOffset(0);
  }

  const filtersSummary = useMemo(() => {
    const parts: string[] = [];
    if (debouncedSearch.trim()) parts.push(`Arama: "${debouncedSearch.trim()}"`);
    if (stateFilter) {
      parts.push(`Hesap durumu: ${stateFilter === 'suspended' ? 'Askıda / kısıtlı' : accountStateLabel(stateFilter)}`);
    }
    if (sourceFilter) parts.push(`Geliş kaynağı: ${SOURCE_LABELS[sourceFilter] ?? sourceFilter}`);
    if (range.from || range.to) {
      parts.push(`Davet tarihi: ${range.from ?? 'başlangıç'} – ${range.to ?? 'bugün'}`);
    }
    parts.push('Saat dilimi: Europe/Istanbul');
    return parts.join('   ·   ');
  }, [debouncedSearch, stateFilter, sourceFilter, range]);

  const activeFiltersSummary = useMemo(() => {
    const parts: string[] = [];
    if (stateFilter) {
      parts.push(`Hesap durumu: ${stateFilter === 'suspended' ? 'Askıda / kısıtlı' : accountStateLabel(stateFilter)}`);
    }
    if (sourceFilter) parts.push(`Geliş kaynağı: ${SOURCE_LABELS[sourceFilter] ?? sourceFilter}`);
    if (period) parts.push(`Davet tarihi: ${PERIOD_OPTIONS.find((option) => option.value === period)?.label ?? period}`);
    return `Aktif filtreler: ${parts.join(' · ')}`;
  }, [stateFilter, sourceFilter, period]);

  function resetFilters() {
    setSearch('');
    setStateFilter('');
    setSourceFilter('');
    setPeriod('');
    setFocusInviterId(null);
    setOffset(0);
    resetExpanded();
  }

  function changeOffset(next: number) {
    setOffset(next);
    resetExpanded();
  }

  function togglePdfColumn(key: InviteColumnKey) {
    setPdfColumns((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  function openPdfSheet() {
    setPdfError(null);
    setPdfOpen(true);
  }

  async function generatePdf() {
    if (pdfColumns.length === 0) {
      setPdfError('PDF için en az bir sütun seçmelisiniz.');
      return;
    }
    setPdfBusy(true);
    setPdfError(null);
    setNotice(null);
    try {
      let rows: UserInviteRow[];
      let totalCount: number;
      let inviters: InviterSummary[];
      let totals: UserInviteTotals;
      let generatedAt: string | undefined;

      if (focusActive && focusInviterId) {
        // Tek davet eden seçiliyse PDF yalnız onun davetlilerini kapsar.
        const grouped = await adminRpc<GroupedUserInvitesReport>('admin_user_invites_by_inviter', {
          ...filters,
          p_limit: 1,
          p_offset: 0,
          p_inviter_id: focusInviterId,
        });
        const group = grouped.groups[0] ?? null;
        rows = (group?.invitees ?? []).slice(0, PDF_LIMIT);
        totalCount = group?.invitees.length ?? grouped.total_invitees ?? rows.length;
        inviters = group ? [group] : [];
        totals = grouped.totals;
        generatedAt = grouped.generated_at;
      } else {
        const full = await adminRpc<UserInvitesReport>('admin_user_invites_report', {
          ...filters,
          p_limit: PDF_LIMIT,
          p_offset: 0,
        });
        rows = full.rows;
        totalCount = full.total;
        inviters = full.inviters;
        totals = full.totals;
        generatedAt = full.generated_at;
      }

      const created = await createUserInvitesPdf({
        lang: pdfLang,
        columns: pdfColumns,
        includeSummary,
        includeInviters,
        includeAvatars,
        rows,
        totalCount,
        inviters,
        totals,
        filters: {
          search: filters.p_search,
          state: filters.p_state,
          source: filters.p_source,
          from: filters.p_from,
          to: filters.p_to,
        },
        filtersSummary,
        adminName,
        generatedAt,
      });
      await shareUserInvitesPdf(created.uri, 'Kullanıcı Davetleri PDF', pdfLang);
      const langLabel = USER_INVITES_PDF_LANG_OPTIONS.find((option) => option.value === pdfLang)?.label ?? pdfLang;
      setPdfOpen(false);
      setNotice({
        tone: 'info',
        text: `${fmtNumber(rows.length)} davetli için ${langLabel} PDF hazırlandı: ${created.filename}. Açılan menüden Dosyalar'a kaydedebilir veya paylaşabilirsiniz.`,
      });
    } catch (error) {
      setPdfError(adminErrorMessage(error));
    } finally {
      setPdfBusy(false);
    }
  }

  const header = (
    <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
      <AdminHeader
        title="Kullanıcı Davetleri"
        subtitle="Kod paylaşan davet edenler ve davetlerinden gelen kullanıcılar. Bir avatara dokunun: kaç davetli getirdiğini, davetlilerin ne yaptığını ve tüm bilgilerini görün"
        right={
          <ActionPill
            label="PDF"
            icon="document-text-outline"
            disabled={!data}
            onPress={openPdfSheet}
          />
        }
      />

      {notice ? <InfoBanner tone={notice.tone}>{notice.text}</InfoBanner> : null}

      <InviterStrip inviters={inviters} focusId={focusInviterId} onSelect={focusInviter} />

      {focusActive && focusedGroup ? (
        <View style={styles.focusBar}>
          <View style={styles.focusTop}>
            <Avatar
              uri={focusedGroup.avatar_url}
              name={inviterName(focusedGroup)}
              userId={focusedGroup.inviter_id}
              size={36}
            />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '800' }}>
                {inviterName(focusedGroup)} seçili
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {fmtNumber(focusedGroup.invited)} davetli · {fmtNumber(focusedGroup.active)} aktif · Toplamlar bu davet edene göre
              </AppText>
            </View>
            <ActionPill label="Tüm davet edenler" icon="people-outline" tone="neutral" onPress={() => focusInviter(null)} />
          </View>
          <View style={styles.actionRow}>
            <ActionPill
              label="Davet edeni yönet"
              icon="person-circle-outline"
              onPress={() => router.push(`/admin/users/${focusedGroup.inviter_id}`)}
            />
            <ActionPill
              label="SIGO INVITE yönetimi"
              icon="gift-outline"
              tone="neutral"
              onPress={() => router.push('/admin/invite')}
            />
            <ActionPill
              label="Bu davet eden için PDF"
              icon="document-text-outline"
              tone="neutral"
              onPress={openPdfSheet}
            />
          </View>
        </View>
      ) : null}

      {totals ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="small" color={colors.textSecondary}>
            {focusActive && focusedGroup
              ? `${inviterName(focusedGroup)} davetinden gelenlerin toplamı`
              : 'Tüm davetlilerin toplamı'}
          </AppText>
          <StatGrid>
            <StatTile
              label="Toplam davetli"
              value={fmtNumber(totals.invites)}
              hint={`${fmtNumber(totals.inviters)} davet eden · ${fmtNumber(totals.with_coins)} kişi coin almış`}
            />
            <StatTile
              label="Hâlâ aktif"
              value={fmtNumber(totals.active)}
            hint={`Askıda ${fmtNumber(totals.suspended)} · Hesap silen ${fmtNumber(totals.deleted)}`}
            tone="success"
          />
          <StatTile
            label="Uygulamada süre"
            value={minutesText(totals.total_minutes)}
            hint={`${fmtNumber(totals.total_sessions)} oturum · ${fmtNumber(totals.total_active_days)} aktif gün`}
          />
          <StatTile
            label="İletişim kurulan hesap"
            value={fmtNumber(totals.total_contacts)}
            hint={`${fmtNumber(totals.total_messages)} mesaj · ${fmtNumber(totals.total_calls)} tamamlanan arama`}
          />
          <StatTile
            label="Coin bakiyesi"
            value={fmtCoins(totals.total_balance_coins)}
            hint={`Bonus ${fmtNumber(totals.total_bonus_coins)} · Harcanan ${fmtNumber(totals.total_spent_coins)}`}
          />
          <StatTile
            label="Satın alınan coin"
            value={fmtNumber(totals.total_purchased_coins)}
            hint={`${fmtNumber(totals.with_purchases)} ödeme yapan · ${fmtMoney(totals.total_paid_amount_minor)}`}
            tone="accent"
          />
          </StatGrid>
        </View>
      ) : null}

      <View style={styles.filterCard}>
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            resetView();
          }}
          placeholder="Davet eden adı, kullanıcı adı, davetli, e-posta, kod veya ID ara"
        />

        <View style={styles.filterTools}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filtreleri aç veya kapat"
            accessibilityState={{ expanded: filtersOpen }}
            hitSlop={6}
            onPress={() => setFiltersOpen((value) => !value)}
            style={styles.filterToggle}
          >
            <Ionicons name="options-outline" size={16} color={colors.accent} />
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
              Filtreler{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </AppText>
            <Ionicons name={filtersOpen ? 'chevron-up' : 'chevron-down'} size={15} color={colors.accent} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {hasFilters ? (
            <ActionPill label="Filtreleri temizle" icon="close-outline" tone="neutral" onPress={resetFilters} />
          ) : (
            <ActionPill label="Yenile" icon="refresh-outline" tone="neutral" disabled={report.loading} onPress={report.reload} />
          )}
        </View>

        {filtersOpen ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="small" color={colors.textSecondary}>
                Hesap durumu
              </AppText>
              <ChipBar
                options={STATE_FILTER_OPTIONS}
                value={stateFilter}
                onChange={(value) => {
                  setStateFilter(value);
                  resetView();
                }}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="small" color={colors.textSecondary}>
                Geliş kaynağı
              </AppText>
              <ChipBar
                options={SOURCE_FILTER_OPTIONS}
                value={sourceFilter}
                onChange={(value) => {
                  setSourceFilter(value);
                  resetView();
                }}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="small" color={colors.textSecondary}>
                Davet tarihi
              </AppText>
              <ChipBar
                options={PERIOD_OPTIONS}
                value={period}
                onChange={(value) => {
                  setPeriod(value);
                  resetView();
                }}
              />
            </View>
          </View>
        ) : activeFilterCount > 0 ? (
          <AppText variant="small" color={colors.textSecondary}>
            {activeFiltersSummary}
          </AppText>
        ) : null}

        <AppText variant="small" color={colors.textSecondary}>
          {data
            ? `${fmtNumber(data.total)} davet eden · ${fmtNumber(data.total_invitees)} davetli${hasFilters ? ' · filtre aktif' : ''}`
            : 'Davet raporu yükleniyor'}
        </AppText>

        {report.loading && !data ? <LoadingBlock label="Davet raporu yükleniyor…" /> : null}
        {report.error ? <ErrorBlock message={report.error} onRetry={report.reload} /> : null}
      </View>

      <StageRulesCard campaign={campaign} />

      <View style={styles.listHead}>
        <AppText variant="caption" style={{ fontWeight: '800' }}>
          {focusActive && focusedGroup
            ? `${inviterName(focusedGroup)} davetinden gelenler`
            : 'Davet edenler — en çok davetli getiren önde'}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          {focusActive && focusedGroup
            ? 'Karta dokunun: davetlileri açıp kapatır'
            : 'Karta dokunun: kaç kullanıcı geldi ve ne yaptı görün'}
        </AppText>
      </View>
    </View>
  );

  function renderInvitee(row: UserInviteRow) {
    const expanded = expandedInviteeId === row.invitee_id;
    const name = inviteeName(row);
    const paid = row.paid_count > 0 || row.paid_coins > 0;

    return (
      <View key={row.invitee_id} style={[styles.inviteeCard, expanded ? styles.inviteeCardExpanded : null]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} davetli detayı`}
          accessibilityState={{ expanded }}
          onPress={() => setExpandedInviteeId(expanded ? null : row.invitee_id)}
          style={styles.inviteeHead}
        >
          <View style={styles.inviteeTop}>
            <Avatar uri={row.invitee_avatar_url} name={name} userId={row.invitee_id} size={34} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700', flexShrink: 1 }}>
                  {name}
                </AppText>
                {row.invitee_username ? (
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    @{row.invitee_username}
                  </AppText>
                ) : null}
                <StatusBadge label={accountStateLabel(row.account_state)} tone={accountStateTone(row.account_state)} />
                {row.invite_status ? (
                  <StatusBadge
                    label={inviteStatusLabel(row.invite_status)}
                    tone={referralStatusTone(row.invite_status)}
                  />
                ) : null}
                {row.review_status === 'pending' || row.review_status === 'hold' || row.flagged ? (
                  <StatusBadge
                    label={
                      row.review_status && REFERRAL_REVIEW_LABELS[row.review_status]
                        ? REFERRAL_REVIEW_LABELS[row.review_status]
                        : 'İşaretli'
                    }
                    tone={referralReviewTone(row.review_status ?? 'pending')}
                  />
                ) : null}
              </View>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {sourceLabel(row.attribution_source)} · {fmtDateTime(row.invited_at)}
                {row.invitee_public_id ? ` · Sigo No ${row.invitee_public_id}` : ''}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {row.last_active_at ? `Son aktiflik: ${fmtDateTime(row.last_active_at)}` : 'Henüz hareket yok'}
              </AppText>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <Metric label="Süre" value={minutesText(row.app_minutes)} />
            <Metric label="Mesaj" value={fmtNumber(row.messages_sent)} />
            <Metric label="İletişim" value={`${fmtNumber(row.contacts_count)} hesap`} />
            <Metric label="Arama" value={fmtNumber(row.calls_ended)} />
            <Metric label="Coin" value={fmtNumber(row.coin_balance)} />
            <Metric label="Ödül" value={formatRewardValue(row.reward_minor, row.reward_coins)} />
            {paid ? <Metric label="Satın alma" value={`${fmtNumber(row.paid_coins)} coin`} /> : null}
          </View>

          <View style={styles.inviteeMore}>
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700', flex: 1 }}>
              {expanded
                ? 'Detayı kapat'
                : 'Tüm bilgileri gör: aşamalar, kimlik, kayıt, aktivite, coin, ödeme, işlemler'}
            </AppText>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.accent} />
          </View>
        </Pressable>
        {expanded ? (
          <>
            <InviteeStages row={row} campaign={campaign} />
            <RowDetail row={row} />
            <View style={styles.actionRow}>
              <ActionPill
                label="Kullanıcı işlemleri"
                icon="person-circle-outline"
                onPress={() => router.push(`/admin/users/${row.invitee_id}`)}
              />
              <ActionPill
                label="SIGO INVITE yönetimi"
                icon="gift-outline"
                tone="neutral"
                onPress={() => router.push('/admin/invite')}
              />
            </View>
          </>
        ) : null}
      </View>
    );
  }

  function renderGroup(group: InviterGroup) {
    const expanded = expandedInviterId === group.inviter_id;
    const name = inviterName(group);
    const inviteeCount = group.invited ?? group.invitees.length;
    const paidValue = group.paid_coins > 0 || group.paid_amount_minor > 0 ? `${fmtNumber(group.paid_coins)} coin` : 'Yok';
    // Davetlilerin kampanya aşaması dağılımı (hangi aşamada kaç kişi var?).
    const statusCounts = (() => {
      const counts = new Map<string, number>();
      for (const invitee of group.invitees) {
        const key = invitee.invite_status || 'UNKNOWN';
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    })();

    return (
      <View style={[styles.card, expanded ? styles.cardExpanded : null]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} davetlileri`}
          accessibilityState={{ expanded }}
          onPress={() => {
            setExpandedInviterId(expanded ? null : group.inviter_id);
            setExpandedInviteeId(null);
          }}
          style={styles.cardHead}
        >
          <Avatar uri={group.avatar_url} name={name} userId={group.inviter_id} size={44} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700', flexShrink: 1 }}>
                {name}
              </AppText>
              {group.username ? (
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  @{group.username}
                </AppText>
              ) : null}
              <StatusBadge label={accountStateLabel(group.account_state)} tone={accountStateTone(group.account_state)} />
              {group.code ? (
                <View style={styles.codePill}>
                  <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                    {group.code}
                  </AppText>
                </View>
              ) : null}
            </View>

            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {fmtNumber(inviteeCount)} davetli · {fmtNumber(group.active)} aktif
              {group.share_count > 0 ? ` · ${fmtNumber(group.share_count)} paylaşım` : ''}
            </AppText>

            <AppText variant="small" color={colors.muted} numberOfLines={2}>
              Paylaşım: {shareWhereText(group).replace(/\n/g, ' · ')}
            </AppText>

            <View style={styles.metricsRow}>
              <Metric label="Süre" value={minutesText(group.minutes)} />
              <Metric label="Mesaj" value={fmtNumber(group.messages_sent)} />
              <Metric label="İletişim" value={`${fmtNumber(group.contacts)} hesap`} />
              <Metric label="Coin" value={fmtNumber(group.balance_coins)} />
              <Metric label="Satın alma" value={paidValue} />
              <Metric label="Ödül" value={formatRewardValue(group.reward_minor, group.reward_coins)} />
            </View>
          </View>

          <View style={styles.countBox}>
            <AppText variant="body" color={colors.accent} style={{ fontWeight: '800' }}>
              {fmtNumber(inviteeCount)}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              davetli
            </AppText>
          </View>
        </Pressable>

        {expanded ? (
          <View style={styles.inviteeWrap}>
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '800', letterSpacing: 0.3 }}>
              {`${name.toLocaleUpperCase('tr-TR')} DAVETİNDEN GELENLER (${fmtNumber(group.invitees.length)})`}
            </AppText>
            <View style={styles.actionRow}>
              <ActionPill
                label="Davet edeni yönet"
                icon="person-circle-outline"
                tone="neutral"
                onPress={() => router.push(`/admin/users/${group.inviter_id}`)}
              />
              <ActionPill
                label="SIGO INVITE yönetimi"
                icon="gift-outline"
                tone="neutral"
                onPress={() => router.push('/admin/invite')}
              />
            </View>
            {group.invitees.length === 0 ? (
              <AppText variant="small" color={colors.muted}>
                Bu filtrede gösterilecek davetli yok.
              </AppText>
            ) : (
              <>
                {statusCounts.length > 0 ? (
                  <View style={styles.metricsRow}>
                    {statusCounts.map(([status, count]) => (
                      <StatusBadge
                        key={status}
                        label={`${
                          status === 'UNKNOWN' ? 'Durum yok' : inviteStatusLabel(status)
                        }: ${fmtNumber(count)}`}
                        tone={referralStatusTone(status === 'UNKNOWN' ? null : status)}
                      />
                    ))}
                  </View>
                ) : null}
                <AppText variant="small" color={colors.muted}>
                  Ne yaptıklarını görmek için bir davetliye dokunun: hangi aşamada olduğu, ödülü ve tüm bilgileri
                  açılır.
                </AppText>
                {group.invitees.map((invitee) => renderInvitee(invitee))}
              </>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name} davetlilerini göster`}
            onPress={() => {
              setExpandedInviterId(group.inviter_id);
              setExpandedInviteeId(null);
            }}
            style={styles.expandHint}
          >
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
              {fmtNumber(inviteeCount)} davetliden gelenleri gör
            </AppText>
            <Ionicons name="chevron-down" size={15} color={colors.accent} />
          </Pressable>
        )}
      </View>
    );
  }

  // Odakta tek davet eden olduğu için sayfalama gerekmez.
  const footer =
    data && groups.length > 0 && !focusActive ? (
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={changeOffset} />
    ) : (
      <View style={{ height: spacing.lg }} />
    );

  const pdfFocused = Boolean(focusActive && focusedGroup);
  const pdfScopeCount = pdfFocused && focusedGroup ? focusedGroup.invitees.length : (data?.total_invitees ?? 0);
  const pdfScopeText = pdfFocused && focusedGroup
    ? `${inviterName(focusedGroup)} davetinden gelen ${fmtNumber(pdfScopeCount)} davetli`
    : `Filtreye uyan ${fmtNumber(pdfScopeCount)} davetli`;

  return (
    <AdminPage>
      <FlatList<InviterGroup>
        data={groups}
        keyExtractor={(item) => item.inviter_id}
        extraData={`${expandedInviterId ?? ''}|${expandedInviteeId ?? ''}|${focusInviterId ?? ''}|${filtersOpen ? '1' : '0'}|${search}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: spacing.lg }}
        ListHeaderComponent={header}
        renderItem={({ item }) => renderGroup(item)}
        ListEmptyComponent={
          !report.loading && !report.error && data && data.total === 0 ? (
            <View style={{ gap: spacing.sm, alignItems: 'center' }}>
              <EmptyBlock
                title={focusActive ? 'Bu davet eden için davetli yok' : 'Davetli bulunamadı'}
                hint={
                  hasFilters
                    ? 'Filtreleri değiştirip tekrar deneyin.'
                    : focusActive
                      ? 'Bu davet edenin koduyla gelen kullanıcı kaydı yok.'
                      : 'Henüz davet koduyla gelen kullanıcı yok.'
                }
              />
              {focusInviterId ? (
                <ActionPill
                  label="Tüm davet edenlere dön"
                  icon="people-outline"
                  onPress={() => focusInviter(null)}
                />
              ) : null}
            </View>
          ) : undefined
        }
        ListFooterComponent={footer}
        onRefresh={report.reload}
        refreshing={report.loading && Boolean(data)}
      />

      <Sheet
        visible={pdfOpen}
        title="PDF Raporu Hazırla"
        subtitle={
          data
            ? `${pdfScopeText} · yatay A4 · en fazla ${fmtNumber(PDF_LIMIT)} kayıt`
            : undefined
        }
        onClose={() => {
          if (!pdfBusy) setPdfOpen(false);
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {pdfError ? <InfoBanner tone="danger">{pdfError}</InfoBanner> : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label="İptal"
                variant="secondary"
                disabled={pdfBusy}
                onPress={() => setPdfOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={pdfBusy ? 'Hazırlanıyor…' : 'PDF İndir / Paylaş'}
                loading={pdfBusy}
                disabled={pdfBusy || pdfColumns.length === 0}
                onPress={() => void generatePdf()}
                style={{ flex: 2 }}
              />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              PDF dili
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              Başlıklar, sütun adları, özet kartları, notlar ve paylaşım metni seçilen dilde hazırlanır. Yönetim ekranı
              Türkçe kalır.
            </AppText>
            <ChipBar
              options={USER_INVITES_PDF_LANG_OPTIONS}
              value={pdfLang}
              onChange={(value) => setPdfLang(value as UserInvitesPdfLang)}
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {"PDF'e eklenecek bilgiler"}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              İstemediğiniz sütunların işaretini kaldırın. Seçilen sütunlar sayfaya sığacak şekilde otomatik ölçeklenir.
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: 2 }}>
              <SmallButton
                label="Tümünü seç"
                onPress={() => setPdfColumns(INVITE_PDF_COLUMNS.map((column) => column.key))}
              />
              <SmallButton label="Varsayılan" onPress={() => setPdfColumns(DEFAULT_PDF_COLUMNS)} />
              <SmallButton label="Temizle" subtle onPress={() => setPdfColumns([])} />
              <AppText variant="small" color={colors.textSecondary}>
                {fmtNumber(pdfColumns.length)} / {fmtNumber(INVITE_PDF_COLUMNS.length)} sütun seçili
              </AppText>
            </View>
          </View>

          <View style={styles.checkList}>
            {INVITE_PDF_COLUMNS.map((column) => (
              <CheckRow
                key={column.key}
                checked={pdfColumns.includes(column.key)}
                title={column.label}
                description={column.description}
                onPress={() => togglePdfColumn(column.key)}
              />
            ))}
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              Rapor bölümleri
            </AppText>
            <CheckRow
              checked={includeSummary}
              title="Özet kartları"
              description="Toplam davetli, aktif, silinen, süre, coin, mesaj, iletişim"
              onPress={() => setIncludeSummary((value) => !value)}
            />
            <CheckRow
              checked={includeInviters}
              title="Davet edenler özeti"
              description="Kodu paylaşanlar, paylaşım zamanı/yeri, davet sayıları"
              onPress={() => setIncludeInviters((value) => !value)}
            />
            <CheckRow
              checked={includeAvatars}
              title={"Avatarları PDF'e göm"}
              description="Davet edilen ve davet eden avatarları"
              onPress={() => setIncludeAvatars((value) => !value)}
            />
          </View>

          {data && data.total_invitees > PDF_LIMIT ? (
            <InfoBanner tone="warning">
              Filtreye uyan {fmtNumber(data.total_invitees)} kayıt var. Tek PDF&apos;e en fazla {fmtNumber(PDF_LIMIT)} kayıt
              eklenir; daraltmak için tarih veya durum filtresi kullanın.
            </InfoBanner>
          ) : null}

          <InfoBanner tone="info">
            {"PDF cihazda hazırlanır; açılan paylaşım menüsünden Dosyalar'a kaydedebilir, WhatsApp veya diğer uygulamalarla paylaşabilirsiniz."}{" "}
            Kapsam: {pdfScopeText}.
          </InfoBanner>
        </View>
      </Sheet>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  strip: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  stripHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stripCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripList: {
    gap: spacing.sm,
    paddingBottom: 2,
    paddingTop: 4,
  },
  stripCard: {
    width: 100,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: 2,
    alignItems: 'center',
  },
  stripCardActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  stripAvatarWrap: {
    position: 'relative',
    marginBottom: 4,
  },
  stripBadge: {
    position: 'absolute',
    right: -6,
    bottom: -4,
    minWidth: 24,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripName: {
    fontWeight: '700',
    textAlign: 'center',
  },
  stripHandle: {
    textAlign: 'center',
  },
  stripMeta: {
    textAlign: 'center',
    fontWeight: '700',
  },
  focusBar: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  focusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  stageRules: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 3,
  },
  stageWrap: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  stageBlock: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: 2,
  },
  stageHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stageRewardLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  filterTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  filterToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  listHead: {
    gap: 2,
    paddingInline: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardExpanded: {
    borderWidth: 1,
    borderColor: colors.accent,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  countBox: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 56,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  expandHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    minHeight: 32,
  },
  inviteeWrap: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.xs,
  },
  inviteeCard: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  inviteeCardExpanded: {
    borderWidth: 1,
    borderColor: colors.accent,
  },
  inviteeHead: {
    gap: spacing.xs,
    paddingVertical: 4,
  },
  inviteeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inviteeMore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 4,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    minHeight: 28,
  },
  codePill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  metric: {
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    minWidth: 64,
    gap: 1,
  },
  detail: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  checkList: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  smallButton: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButtonSubtle: {
    backgroundColor: colors.surfaceStrong,
  },
});
