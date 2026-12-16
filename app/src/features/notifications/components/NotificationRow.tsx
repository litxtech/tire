import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { NotificationEntry, NotificationKind } from '@/features/notifications/types';
import { useNow } from '@/features/notifications/useNow';
import { actorName, dataString } from '@/features/notifications/utils';

interface NotificationRowProps {
  entry: NotificationEntry;
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

const BADGES: Record<NotificationKind, { icon: 'heart' | 'chatbubble' | 'person-add' | 'checkmark' | 'eye' | 'chatbubble-ellipses' | 'call' | 'gift' | 'wallet' | 'megaphone' | 'pricetag' }> = {
  like: { icon: 'heart' },
  comment: { icon: 'chatbubble' },
  friend_request: { icon: 'person-add' },
  friend_accept: { icon: 'checkmark' },
  profile_view: { icon: 'eye' },
  message: { icon: 'chatbubble-ellipses' },
  missed_call: { icon: 'call' },
  task: { icon: 'gift' },
  gift: { icon: 'gift' },
  private_photo_sale: { icon: 'pricetag' },
  finance: { icon: 'wallet' },
  system: { icon: 'megaphone' },
};

export const TASK_COPY: Record<string, TranslationKey> = {
  daily_tasks: 'notifications.task.dailyTasks',
  task_completed: 'notifications.task.completed',
  reward_credited: 'notifications.task.rewardCredited',
  reward_held: 'notifications.task.rewardHeld',
  task_available: 'notifications.task.taskAvailable',
  submission_received: 'notifications.task.submissionReceived',
  submission_approved: 'notifications.task.submissionApproved',
  submission_rejected: 'notifications.task.submissionRejected',
  evidence_required: 'notifications.task.evidenceRequired',
  appeal_resolved: 'notifications.task.appealResolved',
  invite_completed: 'notifications.task.inviteCompleted',
  weekly_expiring: 'notifications.task.weeklyExpiring',
  campaign_started: 'notifications.task.campaignStarted',
  referral_link_opened: 'notifications.task.referralLinkOpened',
  referral_joined: 'notifications.task.referralJoined',
  referral_registration_reward: 'notifications.task.referralRegistrationReward',
  referral_call_completed: 'notifications.task.referralCallCompleted',
  referral_call_reward: 'notifications.task.referralCallReward',
  referral_spending_completed: 'notifications.task.referralSpendingCompleted',
  referral_spending_reward: 'notifications.task.referralSpendingReward',
  referral_referral_completed: 'notifications.task.referralCompleted',
  referral_final_reward: 'notifications.task.referralFinalReward',
  referral_expiring: 'notifications.task.referralExpiring',
  referral_expired: 'notifications.task.referralExpired',
  referral_under_review: 'notifications.task.referralUnderReview',
};

function localizedTaskTitle(value: unknown, locale: string): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const language = locale.split('-')[0];
  const candidate = record[language] ?? record.en ?? record.tr;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

export const FINANCE_COPY: Record<string, TranslationKey> = {
  coin_purchase: 'notifications.finance.coinPurchase',
  coin_payment_refunded: 'notifications.finance.coinRefunded',
  earning_created: 'notifications.finance.earningCreated',
  earnings_available: 'notifications.finance.earningsAvailable',
  withdrawal_requested: 'notifications.finance.withdrawalRequested',
  withdrawal_review: 'notifications.finance.withdrawalReview',
  withdrawal_approved: 'notifications.finance.withdrawalApproved',
  withdrawal_processing: 'notifications.finance.withdrawalProcessing',
  withdrawal_completed: 'notifications.finance.withdrawalCompleted',
  withdrawal_failed: 'notifications.finance.withdrawalFailed',
  withdrawal_rejected: 'notifications.finance.withdrawalRejected',
  withdrawal_cancelled: 'notifications.finance.withdrawalCancelled',
  kyc_pending: 'notifications.finance.kycPending',
  kyc_verified: 'notifications.finance.kycVerified',
  kyc_rejected: 'notifications.finance.kycRejected',
  kyc_resubmission: 'notifications.finance.kycResubmission',
};

export function NotificationRow({
  entry,
  selecting,
  selected,
  onPress,
  onLongPress,
}: NotificationRowProps) {
  const { t, locale, formatShortDate, formatNumber } = useI18n();
  const now = useNow();
  const actor = entry.actor;
  const name = actor ? actorName(actor, t('common.user')) : null;

  let rest = '';
  let title: string | null = null;
  let detail: string | null = null;

  switch (entry.kind) {
    case 'like':
      rest =
        entry.count > 1
          ? t('notifications.likeMoreRest', { count: entry.count - 1 })
          : t('notifications.likeRest');
      break;
    case 'comment':
      rest = dataString(entry.data, 'reply')
        ? t('notifications.commentReplyRest')
        : t('notifications.commentRest');
      detail = dataString(entry.data, 'body');
      break;
    case 'friend_request':
      rest = t('notifications.friendRequestRest');
      break;
    case 'friend_accept':
      rest = t('notifications.friendAcceptRest');
      break;
    case 'profile_view':
      rest = t('notifications.profileViewRest');
      break;
    case 'message': {
      rest = t('notifications.messageRest');
      const preview = dataString(entry.data, 'preview');
      const kind = dataString(entry.data, 'message_kind');
      detail = preview || (kind && kind !== 'text' ? t('notifications.messageAttachment') : null);
      break;
    }
    case 'missed_call':
      rest = t('notifications.missedCallRest');
      break;
    case 'task': {
      const taskKind = dataString(entry.data, 'task_kind') ?? '';
      title = t(TASK_COPY[taskKind] ?? 'notifications.task.generic');
      const taskTitle = localizedTaskTitle(entry.data?.title, locale);
      const reason =
        taskKind === 'submission_rejected' ||
        taskKind === 'evidence_required' ||
        taskKind === 'reward_held' ||
        taskKind === 'appeal_resolved'
          ? dataString(entry.data, 'reason') ?? dataString(entry.data, 'resolution')
          : null;
      const coins = Number(entry.data.coins);
      const parts = [
        taskTitle,
        Number.isFinite(coins) && coins > 0
          ? t('notifications.task.coinDetail', { count: formatNumber(coins) })
          : null,
        reason,
      ].filter((part): part is string => Boolean(part && part.trim()));
      detail = parts.length > 0 ? parts.join(' · ') : null;
      break;
    }
    case 'gift': {
      rest = t('notifications.giftRest');
      const giftName = locale.startsWith('tr')
        ? dataString(entry.data, 'gift_name_tr')
        : dataString(entry.data, 'gift_name_en');
      const quantity = Number(entry.data.quantity);
      detail = giftName
        ? `${giftName}${Number.isFinite(quantity) && quantity > 1 ? ` × ${quantity}` : ''}`
        : null;
      break;
    }
    case 'private_photo_sale': {
      rest = t('notifications.privatePhotoSaleRest');
      const sellerCoins = Number(entry.data.seller_coins);
      detail =
        Number.isFinite(sellerCoins) && sellerCoins > 0
          ? t('notifications.privatePhotoSaleDetail', { count: formatNumber(sellerCoins) })
          : null;
      break;
    }
    case 'finance': {
      const financeKind = dataString(entry.data, 'finance_kind') ?? '';
      title = t(FINANCE_COPY[financeKind] ?? 'notifications.finance.generic');
      if (financeKind === 'coin_purchase') {
        const coins = Number(entry.data.coins);
        detail =
          Number.isFinite(coins) && coins > 0
            ? t('notifications.finance.coinPurchaseDetail', { count: formatNumber(coins) })
            : null;
      } else if (financeKind === 'withdrawal_completed') {
        detail = t('notifications.finance.withdrawalCompletedDetail');
      }
      break;
    }
    case 'system': {
      if (entry.data.star === true) {
        const rank = Number(entry.data.rank);
        const coins = Number(entry.data.coins);
        title = rank === 1
          ? t('notifications.star.titleFirst')
          : t('notifications.star.title');
        detail = Number.isFinite(coins) && coins > 0
          ? t('notifications.star.detail', {
              rank: Number.isFinite(rank) && rank > 0 ? rank : 1,
              coins: formatNumber(coins),
            })
          : null;
        break;
      }
      const source = dataString(entry.data, 'source');
      const heading = dataString(entry.data, 'title');
      const body = dataString(entry.data, 'body');
      title = heading || (source === 'weekly_wealth' ? t('notifications.wealthTitle') : t('notifications.systemTitle'));
      detail = body;
      break;
    }
    default:
      title = t('notifications.systemTitle');
  }

  const badge = BADGES[entry.kind];
  const vipSource = dataString(entry.data, 'source') === 'vip';
  const created = new Date(entry.createdAt);
  const ageMinutes = Math.max(0, Math.floor((now - created.getTime()) / 60_000));
  let timeLabel: string;
  if (Number.isNaN(created.getTime())) timeLabel = '';
  else if (ageMinutes < 1) timeLabel = t('notifications.time.now');
  else if (ageMinutes < 60) timeLabel = t('notifications.time.minutes', { count: ageMinutes });
  else if (ageMinutes < 24 * 60) {
    timeLabel = t('notifications.time.hours', { count: Math.floor(ageMinutes / 60) });
  } else if (ageMinutes < 7 * 24 * 60) {
    timeLabel = t('notifications.time.days', { count: Math.floor(ageMinutes / (24 * 60)) });
  } else {
    timeLabel = formatShortDate(created.toISOString());
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 10,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      {selecting ? (
        <Ionicons
          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={selected ? colors.accent : colors.borderStrong}
        />
      ) : null}

      <View style={{ width: 48, height: 48 }}>
        {actor ? (
          <Avatar
            uri={actor.avatarUrl}
            name={name}
            userId={actor.id}
            size={48}
          />
        ) : (
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={badge.icon} size={22} color={colors.accent} />
          </View>
        )}
        {actor ? (
          <View
            style={{
              position: 'absolute',
              bottom: -2,
              end: -2,
              width: 20,
              height: 20,
              borderRadius: radius.full,
              backgroundColor: colors.accent,
              borderWidth: 2,
              borderColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={badge.icon} size={11} color={colors.onPrimary} />
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <AppText variant="body" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={2}>
              {title}
            </AppText>
            {vipSource ? <VipBadge size="xs" /> : null}
          </View>
        ) : (
          <AppText variant="body" numberOfLines={3}>
            {name ? (
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {name}
              </AppText>
            ) : null}
            {` ${rest}`}
          </AppText>
        )}
        {detail ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {detail}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {entry.unread ? (
            <View
              style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }}
            />
          ) : null}
          <AppText variant="small" color={colors.muted}>
            {timeLabel}
          </AppText>
        </View>
      </View>

      {entry.previewUrl ? (
        <Image
          source={{ uri: entry.previewUrl }}
          style={{
            width: 44,
            height: 56,
            borderRadius: radius.sm,
            backgroundColor: colors.surfaceStrong,
          }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
      ) : null}
    </Pressable>
  );
}
