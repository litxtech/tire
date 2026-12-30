/**
 * Yöneticilere yazılan ajans bildirimlerini yönetim panelindeki ilgili
 * bölüme bağlar. Sunucudaki `agency_notify_admins` bu olayları
 * `data.agency_kind` ile gönderir; bir kısmı ajans sahibine de giden ortak
 * türlerden (ör. `payout_requested`) ayrılır.
 */
interface AgencyAdminTabSpec {
  tab: string;
  /** Bildirim verisinde hedef kaydın kimliğini taşıyan alan. */
  idKey?: string;
  /** `/admin/agencies` ekranına aktarılacak sorgu parametresi. */
  idParam?: string;
}

type NotificationData = Record<string, unknown> | null | undefined;

/** Yalnızca yöneticilere giden ajans olayları. */
const AGENCY_ADMIN_TABS: Record<string, AgencyAdminTabSpec> = {
  application_submitted: {
    tab: 'applications',
    idKey: 'application_id',
    idParam: 'applicationId',
  },
  payout_profile_review: {
    tab: 'profiles',
    idKey: 'payout_profile_id',
    idParam: 'profileId',
  },
  agency_document_uploaded: {
    tab: 'agencies',
    idKey: 'agency_id',
    idParam: 'agencyId',
  },
  agency_verification_review: {
    tab: 'agencies',
    idKey: 'agency_id',
    idParam: 'agencyId',
  },
  agency_verification_completed: {
    tab: 'agencies',
    idKey: 'agency_id',
    idParam: 'agencyId',
  },
  agency_contact_request: {
    tab: 'overview',
    idKey: 'agency_id',
    idParam: 'agencyId',
  },
  succession_opened: {
    tab: 'succession',
    idKey: 'case_id',
    idParam: 'caseId',
  },
  leader_candidate: {
    tab: 'succession',
    idKey: 'case_id',
    idParam: 'caseId',
  },
};

/**
 * Yönetici kopyası `source: 'admin_alert'` taşıyan olaylarda ajans sahibine
 * de gönderilen ortak türler de paneline bağlanabilir. Böylece ajans sahibinin
 * aynı türdeki bildirimi yanlışlıkla yönetim ekranına gitmez.
 */
const AGENCY_ADMIN_ALERT_TABS: Record<string, AgencyAdminTabSpec> = {
  ...AGENCY_ADMIN_TABS,
  payout_requested: {
    tab: 'payouts',
    idKey: 'payout_id',
    idParam: 'payoutId',
  },
};

export const AGENCY_ADMIN_EVENT_LABELS: Record<string, string> = {
  application_submitted: 'Ajans başvurusu',
  payout_requested: 'Ajans ödemesi',
  payout_profile_review: 'Ödeme profili',
  agency_document_uploaded: 'Ajans belgesi',
  agency_verification_review: 'Ajans doğrulama',
  agency_verification_completed: 'Ajans doğrulandı',
  agency_contact_request: 'Ajans iletişim',
  succession_opened: 'Ajans liderliği boşta',
  leader_candidate: 'Ajans liderliği adayı',
};

/**
 * Eski sunucu sürümleri ajans bildirimlerinde `sigo://agency/...` şeması
 * yazıyordu (örn. devralma, görev uyarısı). Uygulama içi rotalar `/agency/...`
 * biçimindedir; eski kayıtlar ve kuyrukta bekleyen push'lar da doğru ekrana
 * gitsin diye şema adresi burada yol adresine çevrilir.
 */
export function agencySchemeLink(link: unknown): string | null {
  if (typeof link !== 'string') return null;
  const trimmed = link.trim();
  if (trimmed === 'sigo://agency' || trimmed.startsWith('sigo://agency?') || trimmed.startsWith('sigo://agency/')) {
    const rest = trimmed.slice('sigo://agency'.length);
    return `/agency${rest}`;
  }
  return null;
}

function dataString(data: NotificationData, key: string): string | null {
  const value = data?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function buildLink(spec: AgencyAdminTabSpec, data: NotificationData): string {
  const params = new URLSearchParams();
  params.set('tab', spec.tab);
  if (spec.idKey && spec.idParam) {
    const id = dataString(data, spec.idKey);
    if (id) params.set(spec.idParam, id);
  }
  return `/admin/agencies?${params.toString()}`;
}

/**
 * Bildirim kaydındaki ajans olayı için yönetim ekranı bağlantısı. Yalnızca
 * yönetici hedefli türler eşlenir; ajans ekibine giden olaylar (onay, davet,
 * referral vb.) null döner ve kendi akışında kalır.
 */
export function agencyAdminLink(data: NotificationData): string | null {
  if (!data || data.agency !== true) return null;
  const kind = dataString(data, 'agency_kind');
  if (!kind) return null;
  const isAlert = dataString(data, 'source') === 'admin_alert';
  const spec = (isAlert ? AGENCY_ADMIN_ALERT_TABS : AGENCY_ADMIN_TABS)[kind];
  if (!spec) return null;
  return buildLink(spec, data);
}

/**
 * Push gövdesindeki ajans olayı için yönetim ekranı bağlantısı. Push verisi
 * `agency_notify` çıktısıdır (`url: sigo://agency`, `kind`, `agency_id`).
 * Sunucu `deep_link` gönderiyorsa PushBridge onu öncelikli kullanır.
 */
export function agencyAdminPushLink(data: NotificationData): string | null {
  if (!data || data.url !== 'sigo://agency') return null;
  const kind = dataString(data, 'kind');
  if (!kind) return null;
  const spec = AGENCY_ADMIN_TABS[kind];
  if (!spec) return null;
  return buildLink(spec, { agency_id: data.agency_id });
}
