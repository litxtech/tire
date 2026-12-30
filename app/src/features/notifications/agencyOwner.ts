import type { Href } from 'expo-router';
import type { TranslationKey } from '@/i18n';
import { NOTIFICATION_KIND_KEYS } from '@/features/agency/labels';
import { agencySchemeLink } from './agencyAdmin';

/**
 * Ajans ekibine ve sahibine giden bildirimler (başvuru, davet, ödeme, komisyon).
 *
 * Sunucu bu olayları `kind = 'system'`, `data.agency = true` ve
 * `data.agency_kind = <olay>` ile yazar. Yönetici kopyaları
 * (`source: 'admin_alert'`) burada ele alınmaz; onlar yönetim ekranına
 * `agencyAdminLink` ile bağlanır. Bu dosya iki şeyi tek yerde toplar:
 *  - tıklanınca açılacak uygulama ekranı (`agencyOwnerLink`),
 *  - kart/detayda gösterilecek yerelleştirilmiş başlık ve açıklama
 *    (`agencyOwnerCopy`). Sunucu metinleri İngilizce yazıldığı için bilinen
 *    olaylarda metin cihaz diline çevrilir; çevirisi olmayan olaylarda
 *    sunucunun kendi başlık/gövdesi korunur.
 */

type NotificationData = Record<string, unknown> | null | undefined;
type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function dataString(data: NotificationData, key: string): string | null {
  const value = data?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** Ajans ekibine giden (yönetici kopyası olmayan) ajans bildirimi mi? */
export function isAgencyOwnerNotification(data: NotificationData): boolean {
  if (!data || data.agency !== true) return false;
  if (dataString(data, 'source') === 'admin_alert') return false;
  return dataString(data, 'agency_kind') !== null;
}

/** Olay türüne göre ajans panelindeki hedef ekran. */
const AGENCY_KIND_ROUTES: Record<string, string> = {
  referral_joined: '/agency/performance',
  application_submitted: '/agency',
  application_approved: '/agency',
  application_rejected: '/agency',
  application_info_requested: '/agency/apply',
  join_request_approved: '/agency',
  join_request_rejected: '/agency',
  team_invitation: '/agency',
  team_invitation_accepted: '/agency/team',
  team_membership_updated: '/agency/team',
  creator_invitation: '/agency',
  creator_membership_updated: '/agency/creator',
  payout_profile_review: '/agency/payouts',
  payout_profile_pending: '/agency/payouts',
  payout_profile_verified: '/agency/payouts',
  payout_profile_rejected: '/agency/payouts',
  payout_profile_expired: '/agency/payouts',
  payout_requested: '/agency/payouts',
  payout_approved: '/agency/payouts',
  payout_processing: '/agency/payouts',
  payout_paid: '/agency/payouts',
  payout_rejected: '/agency/payouts',
  payout_failed: '/agency/payouts',
  commission_pending: '/agency/wallet',
  commission_available: '/agency/wallet',
  commission_on_hold: '/agency/wallet',
  commission_reversed: '/agency/wallet',
  agency_verification_changed: '/agency/settings',
  agency_status_changed: '/agency',
};

/**
 * Ajans bildiriminin tıklanınca açacağı ekran. `join_request` başvurular
 * ekranını ilgili başvuru ve adayla birlikte açar (istatistikler dahil);
 * diğer olaylar kendi bölümüne gider. Eşlenmeyen olaylarda (görev uyarısı,
 * devralma, liderlik) sunucunun `deep_link` alanı kullanılır.
 */
export function agencyOwnerLink(data: NotificationData): Href | null {
  if (!isAgencyOwnerNotification(data)) return null;
  const kind = dataString(data, 'agency_kind') as string;
  const agencyId = dataString(data, 'agency_id');
  const params: Record<string, string> = {};
  if (agencyId) params.agencyId = agencyId;

  if (kind === 'join_request') {
    const requestId = dataString(data, 'request_id');
    const userId = dataString(data, 'applicant_user_id');
    if (requestId) params.requestId = requestId;
    if (userId) params.userId = userId;
    return { pathname: '/agency/applications', params } as Href;
  }

  const route = AGENCY_KIND_ROUTES[kind];
  if (route) {
    return (
      Object.keys(params).length > 0 ? { pathname: route, params } : route
    ) as Href;
  }

  const raw = dataString(data, 'deep_link');
  const link = raw
    ? agencySchemeLink(raw) ?? (raw.startsWith('/agency') ? raw : null)
    : null;
  if (link) return link as Href;
  return (agencyId ? { pathname: '/agency/dashboard', params } : '/agency') as Href;
}

export interface AgencyNotificationCopy {
  title: string;
  detail: string | null;
}

/** Sunucunun İngilizce gövdesinden aday adını çıkarır: "Queen applied to join …". */
function applicantNameFromBody(body: string | null): string | null {
  if (!body) return null;
  const match = body.match(/^(.+?)\s+applied to join\b/i);
  return match ? match[1].trim() : null;
}

/**
 * Ajans bildiriminin başlığı ve açıklaması. Bilinen olaylarda cihaz diline
 * çevrilmiş metin, eşlenmeyen olaylarda sunucunun başlık/gövdesi döner.
 */
export function agencyOwnerCopy(
  data: NotificationData,
  t: Translate
): AgencyNotificationCopy | null {
  if (!isAgencyOwnerNotification(data)) return null;
  const kind = dataString(data, 'agency_kind') as string;
  const agencyName = dataString(data, 'agency_name');
  const serverTitle = dataString(data, 'title');
  const serverBody = dataString(data, 'body');
  const message = dataString(data, 'message');

  const labelKey = NOTIFICATION_KIND_KEYS[kind];
  const label = labelKey && labelKey !== 'agency.notify.generic' ? t(labelKey) : null;
  const title = label ?? serverTitle ?? t('agency.notify.generic');

  let detail: string | null = null;
  switch (kind) {
    case 'join_request': {
      const applicant = applicantNameFromBody(serverBody);
      const lead = applicant
        ? t('agency.notify.joinRequestDetail', { name: applicant })
        : t('agency.notify.joinRequestDetailNoName');
      detail = message ? `${lead}\n${message}` : lead;
      break;
    }
    case 'application_approved':
      detail = t('agency.notify.applicationApprovedDetail');
      break;
    case 'application_rejected':
      detail = t('agency.notify.applicationRejectedDetail');
      break;
    case 'application_info_requested':
      detail = t('agency.notify.infoRequestedDetail');
      break;
    case 'join_request_approved':
      detail = agencyName
        ? t('agency.notify.joinRequestApprovedDetail', { agency: agencyName })
        : t('agency.notify.joinRequestApprovedDetailNoAgency');
      break;
    case 'join_request_rejected':
      detail = agencyName
        ? t('agency.notify.joinRequestRejectedDetail', { agency: agencyName })
        : t('agency.notify.joinRequestRejectedDetailNoAgency');
      break;
    case 'referral_joined': {
      const referredName = dataString(data, 'referred_name');
      const referredUsername = dataString(data, 'referred_username');
      const code = dataString(data, 'code');
      const who = [referredName, referredUsername ? `@${referredUsername}` : null]
        .filter(Boolean)
        .join(' ');
      const parts = [who, code].filter(Boolean);
      detail = parts.length ? `${t('agency.notify.codeUsedBy')} ${parts.join(' · ')}` : serverBody;
      break;
    }
    case 'team_invitation':
      detail = agencyName
        ? t('agency.notify.teamInvitationDetail', { agency: agencyName })
        : serverBody;
      break;
    case 'team_invitation_accepted':
      detail = t('agency.notify.teamInvitationAcceptedDetail');
      break;
    case 'team_membership_updated':
      detail = t('agency.notify.teamMembershipUpdatedDetail');
      break;
    case 'creator_invitation':
      detail = agencyName
        ? t('agency.notify.creatorInvitationDetail', { agency: agencyName })
        : serverBody;
      break;
    case 'creator_membership_updated':
      detail = agencyName
        ? t('agency.notify.creatorMembershipUpdatedDetail', { agency: agencyName })
        : t('agency.notify.creatorMembershipUpdatedDetailNoAgency');
      break;
    case 'payout_profile_review':
    case 'payout_profile_pending':
      detail = t('agency.notify.payoutProfileReviewDetail');
      break;
    case 'payout_profile_verified':
      detail = t('agency.notify.payoutProfileVerifiedDetail');
      break;
    case 'payout_profile_rejected':
      detail = t('agency.notify.payoutProfileRejectedDetail');
      break;
    case 'payout_profile_expired':
      detail = t('agency.notify.payoutProfileExpiredDetail');
      break;
    case 'payout_requested':
      detail = t('agency.notify.payoutRequestedDetail');
      break;
    case 'payout_approved':
    case 'payout_processing':
      detail = t('agency.notify.payoutApprovedDetail');
      break;
    case 'payout_paid':
      detail = t('agency.notify.payoutPaidDetail');
      break;
    case 'payout_rejected':
      detail = t('agency.notify.payoutRejectedDetail');
      break;
    case 'payout_failed':
      detail = t('agency.notify.payoutFailedDetail');
      break;
    case 'commission_pending':
      detail = t('agency.notify.commissionPendingDetail');
      break;
    case 'commission_available':
      detail = t('agency.notify.commissionAvailableDetail');
      break;
    case 'commission_on_hold':
      detail = t('agency.notify.commissionOnHoldDetail');
      break;
    case 'commission_reversed':
      detail = t('agency.notify.commissionReversedDetail');
      break;
    case 'agency_verification_changed':
      detail = t('agency.notify.verificationDetail');
      break;
    case 'agency_status_changed':
      detail = t('agency.notify.statusDetail');
      break;
    default:
      detail = serverBody;
  }
  return { title, detail };
}
