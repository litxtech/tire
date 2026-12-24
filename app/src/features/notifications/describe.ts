import type { Href } from 'expo-router';
import type { TranslationKey } from '@/i18n';
import type { NotificationEntry, NotificationKind } from './types';
import { dataString } from './utils';

type NotificationBadgeIcon =
  | 'heart'
  | 'chatbubble'
  | 'person-add'
  | 'checkmark'
  | 'eye'
  | 'chatbubble-ellipses'
  | 'call'
  | 'gift'
  | 'wallet'
  | 'megaphone'
  | 'pricetag';

export const NOTIFICATION_BADGES: Record<NotificationKind, { icon: NotificationBadgeIcon }> = {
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
  refund_clawback: 'notifications.finance.refundClawback',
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

export interface NotificationDescription {
  /** Satırda kalın başlık olarak gösterilen metin (görev, finans, sistem). */
  title: string | null;
  /** Başlık yoksa aktör adından sonra gelen cümle. */
  rest: string;
  /** İkincil ayrıntı; bildirim detayında tamamı kırpılmadan gösterilir. */
  detail: string | null;
}

export function describeNotification(
  entry: NotificationEntry,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  locale: string,
  formatNumber: (value: number) => string
): NotificationDescription {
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
      } else if (financeKind === 'refund_clawback') {
        const coins = Number(entry.data.coins);
        detail =
          Number.isFinite(coins) && coins > 0
            ? t('notifications.finance.refundClawbackDetail', { count: formatNumber(coins) })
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

  return { title, rest, detail };
}

/**
 * Sistem bildiriminin uygulama içi hedef bağlantısı. Varsayılan
 * '/notifications' bağlantısı aynı listeye dönmek olduğu için yok sayılır.
 */
export function systemActionLink(entry: NotificationEntry): string | null {
  if (entry.kind !== 'system') return null;
  let deepLink = dataString(entry.data, 'deep_link');
  // Destek bildirimleri tarihsel olarak /support/<id> yazıyor; ekran /help/<id>.
  if (deepLink && deepLink.startsWith('/support/')) {
    deepLink = `/help/${deepLink.slice('/support/'.length)}`;
  }
  if (deepLink && deepLink.startsWith('/') && deepLink !== '/notifications') {
    return deepLink;
  }
  return null;
}

/**
 * Yönetici olay bildirimleri (admin_alert) tıklanınca detay kartına değil,
 * doğrudan hedef yönetici ekranına gider (ör. yeni kayıt ->
 * /admin/users/<id> bilgi profili).
 */
export function adminAlertLink(entry: NotificationEntry): string | null {
  if (entry.kind !== 'system') return null;
  if (dataString(entry.data, 'source') !== 'admin_alert') return null;
  const deepLink = systemActionLink(entry);
  return deepLink && deepLink.startsWith('/admin/') ? deepLink : null;
}

/** Bildirimin doğrudan açacağı uygulama hedefi; yoksa null (detay sayfası). */
export function notificationTarget(entry: NotificationEntry): Href | null {
  switch (entry.kind) {
    case 'like':
    case 'comment': {
      const postId = dataString(entry.data, 'post_id');
      return postId ? { pathname: '/post/[id]', params: { id: postId } } : null;
    }
    case 'gift': {
      const postId = dataString(entry.data, 'post_id');
      if (postId) return { pathname: '/post/[id]', params: { id: postId } };
      return entry.actor
        ? {
            pathname: '/u/[username]',
            params: { username: entry.actor.username, id: entry.actor.id },
          }
        : null;
    }
    case 'friend_request':
      return '/friends?tab=incoming' as Href;
    case 'friend_accept':
    case 'profile_view':
      return entry.actor
        ? {
            pathname: '/u/[username]',
            params: { username: entry.actor.username, id: entry.actor.id },
          }
        : null;
    case 'message': {
      const conversationId = dataString(entry.data, 'conversation_id');
      return conversationId ? { pathname: '/chat/[id]', params: { id: conversationId } } : null;
    }
    case 'missed_call':
      return '/calls';
    case 'private_photo_sale':
      return '/private-photos/sales';
    case 'task': {
      const taskKind = dataString(entry.data, 'task_kind') ?? '';
      const deepLink = dataString(entry.data, 'deep_link');
      if (deepLink && deepLink.startsWith('/task/')) return deepLink as Href;
      return taskKind.startsWith('referral_') ? '/invite' : '/tasks';
    }
    case 'finance': {
      const financeKind = dataString(entry.data, 'finance_kind') ?? '';
      if (financeKind.startsWith('withdrawal_')) return '/earnings/withdrawals';
      if (financeKind.startsWith('kyc_')) return '/earnings/kyc';
      return '/wallet';
    }
    case 'system': {
      // Yöneticinin açtığı kimlik/banka talebi tek dokunuşta forma veya KYC akışına götürür;
      // duyuru zilleri doğrudan duyurunun kendisine gider (FAZ 4 deep_link);
      // diğer sistem bildirimleri eskisi gibi detay sayfasında açılır.
      const source = dataString(entry.data, 'source');
      if (source !== 'info_request' && source !== 'announcement') return null;
      const link = dataString(entry.data, 'deep_link');
      if (!link || !link.startsWith('/')) return null;
      if (source === 'announcement' && !link.startsWith('/announcements/')) return null;
      return link as Href;
    }
    default:
      return null;
  }
}
