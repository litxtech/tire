import type { Href } from 'expo-router';
import type { TranslationKey } from '@/i18n';
import { storyHref } from '@/features/stories/routes';
import type { NotificationEntry, NotificationKind } from './types';
import { dataBoolean, dataString } from './utils';
import { agencyAdminLink, agencySchemeLink } from './agencyAdmin';
import { agencyOwnerCopy, agencyOwnerLink } from './agencyOwner';
import { normalizeAdminDeepLink } from './adminLinks';
import { formatUsd } from '@/features/earnings/format';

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
  | 'pricetag'
  | 'film'
  | 'calendar'
  | 'add-circle'
  | 'videocam';

export const NOTIFICATION_BADGES: Record<NotificationKind, { icon: NotificationBadgeIcon }> = {
  like: { icon: 'heart' },
  comment: { icon: 'chatbubble' },
  friend_request: { icon: 'person-add' },
  friend_accept: { icon: 'checkmark' },
  profile_view: { icon: 'eye' },
  message: { icon: 'chatbubble-ellipses' },
  missed_call: { icon: 'call' },
  call_return: { icon: 'call' },
  task: { icon: 'gift' },
  gift: { icon: 'gift' },
  private_photo_sale: { icon: 'pricetag' },
  finance: { icon: 'wallet' },
  // Hikâye olayları ayrı ikonlarla ayrılır: beğeni ve yeni hikâye şeridi
  // temsil eder, yanıt sohbete gittiğini, add-circle ise paylaşımı söyler.
  story_like: { icon: 'film' },
  story_reply: { icon: 'chatbubble' },
  new_story: { icon: 'add-circle' },
  // Arkadaş canlı yayın açtı: kamera ikonu, tıklanınca yayın sahnesi açılır.
  live_start: { icon: 'videocam' },
  // Otomatik eşleştirme odası: kalp ikonu, aktör (karşı taraf) adıyla birlikte.
  auto_match: { icon: 'heart' },
  // Seans ayır: takvim ikonu, randevu türünü avatar rozetinde ayırır.
  reservation: { icon: 'calendar' },
  system: { icon: 'megaphone' },
};

/**
 * Sunucunun `data.stage` değeri → bildirimin devam cümlesi. Aşama adları
 * 20270230010200_story_reservations_notify.sql ile birebir aynı olmalı;
 * aktör adı satırda otomatik öne çıktığı için cümleler isimsiz de okunur.
 */
export const RESERVATION_COPY: Record<string, TranslationKey> = {
  confirmed_author: 'notifications.reservation.confirmedAuthor',
  confirmed_reserver: 'notifications.reservation.confirmedReserver',
  reminder_author: 'notifications.reservation.reminderAuthor',
  reminder_reserver: 'notifications.reservation.reminderReserver',
  dialing: 'notifications.reservation.dialing',
  started: 'notifications.reservation.started',
  earned: 'notifications.reservation.earned',
  refunded: 'notifications.reservation.refunded',
  cancelled_by_author: 'notifications.reservation.cancelledByAuthor',
  cancelled_by_reserver: 'notifications.reservation.cancelledByReserver',
};

/** Seans bildirimindeki saati cihazın yerel diliminde "SS:DD" olarak yazar. */
function localTimeLabel(startsAt: string): string | null {
  if (!startsAt) return null;
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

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
  referral_registration_completed: 'notifications.task.referralRegistrationCompleted',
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
  wallet_document: 'notifications.finance.walletDocument',
};

/** Dost / sevgili ilişkilerinde arkadaşlık bildirimlerine özel cümleler. */
const RELATION_NOTIFICATION_COPY: Record<
  string,
  { request: TranslationKey; kindRequest: TranslationKey; accept: TranslationKey }
> = {
  dost: {
    request: 'notifications.friendRequestDostRest',
    kindRequest: 'notifications.friendKindRequestDostRest',
    accept: 'notifications.friendAcceptDostRest',
  },
  partner: {
    request: 'notifications.friendRequestPartnerRest',
    kindRequest: 'notifications.friendKindRequestPartnerRest',
    accept: 'notifications.friendAcceptPartnerRest',
  },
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
      rest = dataBoolean(entry.data, 'mention')
        ? t('notifications.commentMentionRest')
        : dataString(entry.data, 'reply')
          ? t('notifications.commentReplyRest')
          : t('notifications.commentRest');
      detail = dataString(entry.data, 'body');
      break;
    case 'friend_request': {
      const relationKind = dataString(entry.data, 'relation_kind') ?? '';
      const copy = RELATION_NOTIFICATION_COPY[relationKind];
      if (dataString(entry.data, 'mode') === 'kind') {
        rest = t(copy ? copy.kindRequest : 'notifications.friendKindRequestFriendRest');
      } else {
        rest = t(copy ? copy.request : 'notifications.friendRequestRest');
      }
      break;
    }
    case 'friend_accept': {
      const relationKind = dataString(entry.data, 'relation_kind') ?? '';
      // İlişki türü düşürüldüğünde (sevgili → dost/arkadaş) karşı taraf onayı
      // beklenmeden uygulanır ve "kabul edildi" değil "güncellendi" denir.
      if (dataString(entry.data, 'mode') === 'downgrade') {
        rest = t(
          relationKind === 'dost'
            ? 'notifications.relationDowngradeDostRest'
            : 'notifications.relationDowngradeFriendRest'
        );
        break;
      }
      const copy = RELATION_NOTIFICATION_COPY[relationKind];
      rest = t(copy ? copy.accept : 'notifications.friendAcceptRest');
      break;
    }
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
    case 'call_return':
      rest = t('notifications.callReturnRest');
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
      const amountMinor = Number(entry.data.amount_minor);
      const parts = [
        taskTitle,
        Number.isFinite(amountMinor) && amountMinor > 0
          ? t('notifications.task.cashDetail', { amount: formatUsd(amountMinor, locale) })
          : Number.isFinite(coins) && coins > 0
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
    case 'story_like':
      rest =
        entry.count > 1
          ? t('notifications.storyLikeMoreRest', { count: entry.count - 1 })
          : t('notifications.storyLikeRest');
      break;
    case 'story_reply':
      rest = t('notifications.storyReplyRest');
      detail = dataString(entry.data, 'body');
      break;
    case 'new_story':
      rest = t('notifications.newStoryRest');
      break;
    case 'live_start':
      rest = t('notifications.liveStartRest');
      break;
    case 'auto_match':
      // Sistem en uygun çifti seçip odayı açar; satırda karşı tarafın adı öne
      // çıkar, cümle "en uygun çiftsiniz, tanışın" davetini tamamlar.
      rest = t('notifications.autoMatchRest');
      break;
    case 'reservation': {
      // Aşama metninin altına seans saati ve kapora yazılır: kullanıcı
      // bildirimi kapatmadan "ne zaman, kaç coin" sorularını cevaplar.
      const stage = dataString(entry.data, 'stage') ?? '';
      rest = t(RESERVATION_COPY[stage] ?? 'notifications.reservation.confirmedReserver');
      const clock = localTimeLabel(dataString(entry.data, 'starts_at') ?? '');
      const coins = Number(entry.data.price_coins);
      const parts = [
        clock ? t('notifications.reservation.at', { time: clock }) : null,
        Number.isFinite(coins) && coins > 0
          ? t('notifications.reservation.depositCoins', { count: formatNumber(coins) })
          : null,
      ].filter((part): part is string => Boolean(part));
      detail = parts.length > 0 ? parts.join(' · ') : null;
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
      } else if (financeKind === 'wallet_document') {
        const documentTitle = dataString(entry.data, 'title');
        detail = documentTitle
          ? t('notifications.finance.walletDocumentDetail', { title: documentTitle })
          : t('notifications.finance.walletDocumentDetailGeneric');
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
      // Ajans ekibine giden olaylar (başvuru, davet, ödeme, komisyon) cihaz
      // diline çevrilmiş başlık ve açıklamayla gösterilir; sunucu metinleri
      // İngilizce yazıldığı için ham hâlde bırakılmaz.
      const agencyCopy = agencyOwnerCopy(entry.data, t);
      if (agencyCopy) {
        title = agencyCopy.title;
        detail = agencyCopy.detail;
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
function hrefToString(link: Href | null): string | null {
  if (!link) return null;
  if (typeof link === 'string') return link;
  const record = link as unknown as { pathname?: string; params?: Record<string, unknown> };
  if (typeof record.pathname !== 'string') return null;
  const query = Object.entries(record.params ?? {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return query.length > 0 ? `${record.pathname}?${query.join('&')}` : record.pathname;
}

export function systemActionLink(entry: NotificationEntry): string | null {
  if (entry.kind !== 'system') return null;
  // Ajans ekibine giden olaylar: başvuru bildirimi ilgili başvuruyu ve adayın
  // istatistiklerini doğrudan açar; diğer olaylar kendi ajans bölümüne gider.
  const agencyLink = hrefToString(agencyOwnerLink(entry.data));
  if (agencyLink) return agencyLink;
  let deepLink = dataString(entry.data, 'deep_link');
  // Eski ajans kayıtları `sigo://agency/...` şeması taşıyabilir; uygulama içi
  // yol adresine çevrilir (örn. devralma ekranı, görev listesi).
  if (deepLink) deepLink = agencySchemeLink(deepLink) ?? deepLink;
  // Destek bildirimleri tarihsel olarak /support/<id> yazıyor; ekran /help/<id>.
  if (deepLink && deepLink.startsWith('/support/')) {
    deepLink = `/help/${deepLink.slice('/support/'.length)}`;
  }
  // Yönetici @sigo sohbeti, destek ve web panelinde kalan diğer yönetici
  // bağlantıları uygulama içi karşılıklarına doğrudan çevrilir; ara
  // yönlendirme ekranına uğramaz.
  if (deepLink && deepLink.startsWith('/admin/')) {
    deepLink = normalizeAdminDeepLink(deepLink);
  }
  if (deepLink && deepLink.startsWith('/') && deepLink !== '/notifications') {
    return deepLink;
  }
  // Yönetici hedefli ajans olayları (başvuru, ödeme, doğrulama) eski
  // kayıtlarda `deep_link` taşımaz; hedef yönetim ekranına veriden türetilir.
  return agencyAdminLink(entry.data);
}

/**
 * Sistem bildiriminin web bağlantısı. Yöneticinin toplu bildiriminde
 * `https://…` adresi verilmişse uygulama içi tarayıcıda açılır; uygulama içi
 * yol (`/wallet` gibi) taşıyan bağlantılar burada null döner.
 */
export function systemExternalLink(entry: NotificationEntry): string | null {
  if (entry.kind !== 'system') return null;
  const source = dataString(entry.data, 'source');
  const candidate =
    source === 'broadcast'
      ? dataString(entry.data, 'link') ?? dataString(entry.data, 'deep_link')
      : dataString(entry.data, 'deep_link');
  if (!candidate) return null;
  return /^https?:\/\/\S+$/i.test(candidate) ? candidate : null;
}

/**
 * Yönetici olay bildirimleri (admin_alert) tıklanınca detay kartına değil,
 * doğrudan hedef yönetici ekranına gider (ör. yeni kayıt ->
 * /admin/users/<id> bilgi profili). Yöneticilere yazılan ajans olayları da
 * aynı şekilde ilgili yönetim bölümüne bağlanır.
 */
export function adminAlertLink(entry: NotificationEntry): string | null {
  if (entry.kind !== 'system') return null;
  if (dataString(entry.data, 'source') !== 'admin_alert') {
    const agencyLink = agencyAdminLink(entry.data);
    return agencyLink && agencyLink.startsWith('/admin/') ? agencyLink : null;
  }
  const deepLink = systemActionLink(entry);
  // Destek kutusu uygulama içine taşındığı için /destek* hedefleri de geçerli;
  // web'deki satıcı bağlantıları uygulama içi /fastcoin sohbetine çevrilir.
  return deepLink &&
    (deepLink.startsWith('/admin/') ||
      deepLink.startsWith('/destek') ||
      deepLink.startsWith('/fastcoin/'))
    ? deepLink
    : null;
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
      // İlişki türü değişikliği isteği profil sayfasında onaylanır.
      if (dataString(entry.data, 'mode') === 'kind' && entry.actor) {
        return {
          pathname: '/u/[username]',
          params: { username: entry.actor.username, id: entry.actor.id },
        };
      }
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
    case 'call_return':
      return '/calls';
    case 'private_photo_sale':
      return '/private-photos/sales';
    case 'story_like':
    case 'new_story': {
      // Beğeni ve yeni hikâye doğrudan oynatıcıyı açar; author_id şeridin
      // hangi diziyi göstereceğini belirler.
      const storyId = dataString(entry.data, 'story_id');
      return storyId ? storyHref(storyId, dataString(entry.data, 'author_id')) : null;
    }
    case 'story_reply': {
      // Yanıt DM'de yaşadığı için önce sohbete, sohbet yoksa hikâyeye düşülür.
      const conversationId = dataString(entry.data, 'conversation_id');
      if (conversationId) return { pathname: '/chat/[id]', params: { id: conversationId } };
      const storyId = dataString(entry.data, 'story_id');
      return storyId ? storyHref(storyId, dataString(entry.data, 'author_id')) : null;
    }
    case 'live_start': {
      // Bildirim doğrudan yayın sahnesine gider; yayın bittiyse sahne kendi
      // "yayın sona erdi" kapısını gösterir.
      const liveId = dataString(entry.data, 'live_id');
      if (liveId) return { pathname: '/live/[id]', params: { id: liveId } };
      const deepLink = dataString(entry.data, 'deep_link');
      return deepLink && deepLink.startsWith('/live/') ? (deepLink as Href) : null;
    }
    case 'auto_match': {
      // Bildirim doğrudan açılan otomatik eşleştirme odasına götürür.
      const conversationId = dataString(entry.data, 'conversation_id');
      return conversationId ? { pathname: '/chat/[id]', params: { id: conversationId } } : null;
    }
    case 'reservation': {
      // Seans ayır listesi istemciden kaldırıldı: eski/elde kalan bildirimlerde
      // yalnızca doğrudan görüşmeye giden bağlantı açılır, diğerleri bir şey yapmaz.
      const link = dataString(entry.data, 'deep_link');
      return link && link.startsWith('/call/') ? (link as Href) : null;
    }
    case 'task': {
      const taskKind = dataString(entry.data, 'task_kind') ?? '';
      const deepLink = dataString(entry.data, 'deep_link');
      if (deepLink && deepLink.startsWith('/task/')) return deepLink as Href;
      return taskKind.startsWith('referral_') ? '/invite' : '/tasks';
    }
    case 'finance': {
      const financeKind = dataString(entry.data, 'finance_kind') ?? '';
      if (financeKind === 'wallet_document') {
        // Cüzdanın Belgeler sekmesi açılır; belge kimliği varsa o belge
        // kendiliğinden görüntüleyicide açılır.
        const documentId = dataString(entry.data, 'document_id');
        return {
          pathname: '/wallet',
          params: documentId ? { tab: 'documents', doc: documentId } : { tab: 'documents' },
        } as Href;
      }
      if (financeKind === 'withdrawal_completed') {
        // Ödeme gönderildi bildirimi belge içeriyorsa cüzdanın Belgeler
        // sekmesinde o belge doğrudan açılır.
        const documentId = dataString(entry.data, 'document_id');
        if (documentId) {
          return {
            pathname: '/wallet',
            params: { tab: 'documents', doc: documentId },
          } as Href;
        }
      }
      if (financeKind.startsWith('withdrawal_')) return '/earnings/withdrawals';
      if (financeKind.startsWith('kyc_')) return '/earnings/kyc';
      return '/wallet';
    }
    case 'system': {
      // Ajans ekibine giden olaylar (başvuru, davet, ödeme, komisyon) detay
      // kartına değil, doğrudan ilgili ajans ekranına gider.
      const agencyOwner = agencyOwnerLink(entry.data);
      if (agencyOwner) return agencyOwner;
      // Yöneticinin açtığı kimlik/banka talebi tek dokunuşta forma veya KYC akışına götürür;
      // toplu bildirimlerde uygulama içi bir yol verildiyse doğrudan oraya gider;
      // diğer sistem bildirimleri eskisi gibi detay sayfasında açılır.
      const source = dataString(entry.data, 'source');
      if (source !== 'info_request' && source !== 'broadcast') return null;
      const link = dataString(entry.data, 'deep_link');
      if (!link || !link.startsWith('/') || link === '/notifications') return null;
      return link as Href;
    }
    default:
      return null;
  }
}
