import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Stat,
  Tabs,
} from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime, formatMoneyMinor, formatNumber, formatPercentBps } from '../lib/format';
import { PartnerApplicationsTab } from './PartnerApplications';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

interface Overview {
  stats: {
    pending_applications: number;
    agencies: number;
    active_agencies: number;
    active_creators: number;
    pending_payouts: number;
    fraud_reviews: number;
  };
  pending_payout_amounts: { currency_code: string; count: number; total_minor: number }[];
  commissions: {
    currency_code: string;
    pending_minor: number;
    available_minor: number;
    on_hold_minor: number;
    lifetime_minor: number;
  }[];
  recent_applications: {
    application_id: string;
    agency_name: string;
    country_code: string;
    status: string;
    submitted_at: string | null;
  }[];
  top_agencies_30d: {
    agency_id: string;
    agency_name: string;
    commission_minor: number;
    currency_code: string;
  }[];
}

interface ApplicationRow {
  id: string;
  agency_name: string;
  country_code: string;
  business_type: string | null;
  status: string;
  applicant_username: string | null;
  applicant_user_id: string;
  submitted_at: string | null;
  created_at: string;
}

interface ApplicationDetail extends ApplicationRow {
  legal_name: string | null;
  operating_countries: string[] | null;
  website_url: string | null;
  social_links: Record<string, unknown> | null;
  contact_details: Record<string, unknown> | null;
  business_documents: unknown;
  review_note: string | null;
  terms_accepted_at: string | null;
  reviewed_at: string | null;
  applicant: {
    user_id: string;
    username: string;
    display_name: string | null;
    country_code: string | null;
    avatar_url: string | null;
    created_at: string | null;
  };
  agency_id: string | null;
}

/** agency_documents satırınınRPC görünümü (tablo doğrudan okunamaz). */
interface AgencyDocumentRow {
  id: string;
  kind: string;
  storage_path: string;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  document_status: string;
  review_note: string | null;
  created_at: string;
}

interface AgencyPayoutProfileRow {
  id: string;
  payout_method: string;
  currency_code: string;
  country_code: string | null;
  account_holder_name: string;
  provider_reference_masked: string | null;
  verification_status: string;
  active: boolean;
  is_default: boolean;
  review_note: string | null;
  created_at: string;
}

/** agency_verification_overview RPC'sinin döndürdüğü sözleşme. */
interface AgencyVerificationOverview {
  agency_id: string;
  agency_status: string;
  verification_status: string;
  required_kinds: string[];
  present_kinds: string[];
  missing_kinds: string[];
  documents: AgencyDocumentRow[];
  document_count: number;
  payout_profiles: AgencyPayoutProfileRow[];
  payout_ready: boolean;
  agreement_accepted: boolean;
  contact_ready: boolean;
  can_submit: boolean;
  checklist: { key: string; done: boolean }[];
}

/** İki kaynaktan (ajans kaydı / başvuru jsonb aynası) gelen tek liste biçimi. */
interface FlatDocument {
  id: string | null;
  kind: string;
  path: string;
  mime_type: string | null;
  size_bytes: number | null;
  status: string | null;
  note: string | null;
  created_at: string | null;
}

interface AgencyRow {
  id: string;
  name: string;
  slug: string;
  country_code: string;
  status: string;
  verification_status: string;
  agency_level: number;
  owner_username: string;
  created_at: string;
  approved_at: string | null;
  members: number;
  creators: number;
  referrals: number;
  commission_minor: number | null;
  currency_code: string | null;
}

interface Plan {
  id: string;
  name: string;
  plan_type: string;
  country_code: string | null;
  currency_code: string;
  calculation_method: string;
  commission_rate_bps: number | null;
  fixed_amount_minor: number | null;
  minimum_threshold_minor: number | null;
  maximum_amount_minor: number | null;
  revenue_basis: string;
  qualification_events: string[] | null;
  tiers: unknown;
  status: string;
  version: number;
  effective_from: string;
  effective_until: string | null;
  created_at?: string;
  approved_at?: string | null;
  agencies_using?: number;
  is_default?: boolean;
}

interface AgencyDetail {
  agency: {
    id: string;
    name: string;
    slug: string;
    legal_name: string | null;
    owner_user_id: string;
    country_code: string;
    operating_countries: string[] | null;
    status: string;
    verification_status: string;
    agency_level: number;
    description: string | null;
    website_url: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    logo_url: string | null;
    created_at: string;
    approved_at: string | null;
    commission_plan_id: string | null;
    commission_plan: Plan | null;
  };
  application: ApplicationDetail | null;
  members: {
    member_id: string;
    user_id: string;
    username: string;
    role: string;
    status: string;
    joined_at: string | null;
  }[];
  wallets: {
    agency_id: string;
    currency_code: string;
    available_balance_minor: number;
    pending_balance_minor: number;
    on_hold_balance_minor: number;
    lifetime_paid_minor: number;
    updated_at: string;
  }[] | null;
  recent_ledger: {
    id: string;
    commission_type: string;
    ledger_status: string;
    commission_amount_minor: number;
    currency_code: string;
    source_type: string;
    created_at: string;
  }[];
  recent_payouts: {
    id: string;
    amount_minor: number;
    currency_code: string;
    payout_status: string;
    requested_at: string;
  }[];
}

interface LedgerRow {
  id: string;
  agency_id: string;
  agency_name: string;
  commission_type: string;
  source_type: string;
  source_transaction_id: string | null;
  gross_amount_minor: number;
  eligible_base_minor: number;
  commission_rate_bps: number | null;
  commission_amount_minor: number;
  currency_code: string;
  ledger_status: string;
  creator_username: string | null;
  representative_username: string | null;
  plan_name: string | null;
  reversal_of_id: string | null;
  created_at: string;
  settled_at: string | null;
}

interface PayoutRow {
  id: string;
  agency_id: string;
  agency_name: string;
  amount_minor: number;
  currency_code: string;
  payout_method: string;
  payout_status: string;
  requested_at: string;
  approved_at: string | null;
  processed_at: string | null;
  payout_reference: string | null;
  country_code: string;
  account_holder_name: string;
}

interface PayoutProfileRow {
  id: string;
  agency_id: string;
  agency_name: string;
  country_code: string;
  payout_method: string;
  account_holder_name: string;
  bank_name: string | null;
  provider_reference: string | null;
  currency_code: string;
  verification_status: string;
  created_at: string;
}

interface FraudRow {
  attribution_id: string;
  agency_id: string;
  agency_name: string;
  referred_user_id: string;
  username: string;
  country_code: string | null;
  fraud_status: string;
  risk_score: number;
  attributed_at: string;
  event_count: number;
  qualified: boolean;
  commission_minor: number | null;
  currency_code: string | null;
}

interface AuditRow {
  id: string;
  agency_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  actor_id: string | null;
  created_at: string;
}

interface ReportData {
  from: string;
  to: string;
  daily: { date: string; referrals: number; qualified: number; commission_minor: number; currency_code: string }[];
  countries: { country_code: string; agencies: number; referrals: number; qualified: number }[];
  top_agencies: { agency_id: string; agency_name: string; commission_minor: number; currency_code: string }[];
  payouts: {
    currency_code: string;
    count: number;
    total_minor: number;
    paid_count: number;
    paid_minor: number;
  }[];
  currencies: {
    currency_code: string;
    pending_minor: number | null;
    available_minor: number | null;
    on_hold_minor: number | null;
    paid_minor: number;
  }[];
}

interface AgencySettings {
  default_currency: string;
  min_payout_minor: number;
  attribution_model: string;
  attribution_window_days: number;
  exclusivity_default: boolean;
  payout_provider: string | null;
  verification_required_countries: string[] | null;
  applications_open: boolean;
  commission_hold_days: number;
  updated_at: string | null;
}

type AgencyTab =
  | 'overview'
  | 'applications'
  | 'webApplications'
  | 'agencies'
  | 'plans'
  | 'ledger'
  | 'payouts'
  | 'profiles'
  | 'fraud'
  | 'report'
  | 'audit'
  | 'settings';

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function toneMeta(map: Record<string, { label: string; tone: BadgeTone }>, value?: string | null) {
  if (!value) return { label: '—', tone: 'gray' as BadgeTone };
  return map[value] ?? { label: value, tone: 'gray' as BadgeTone };
}

const APP_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'gray' },
  submitted: { label: 'Gönderildi', tone: 'amber' },
  under_review: { label: 'İnceleniyor', tone: 'blue' },
  approved: { label: 'Onaylandı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  withdrawn: { label: 'Geri çekildi', tone: 'slate' },
};

const AGENCY_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  under_review: { label: 'İnceleniyor', tone: 'amber' },
  active: { label: 'Aktif', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  suspended: { label: 'Askıda', tone: 'red' },
  terminated: { label: 'Sonlandırıldı', tone: 'slate' },
};

const VERIFICATION: Record<string, { label: string; tone: BadgeTone }> = {
  unverified: { label: 'Doğrulanmadı', tone: 'gray' },
  pending: { label: 'Bekliyor', tone: 'amber' },
  verified: { label: 'Doğrulandı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  expired: { label: 'Süresi doldu', tone: 'slate' },
};

const DOC_KIND: Record<string, string> = {
  business_registration: 'Ticaret sicili / şirket kaydı',
  tax_document: 'Vergi belgesi',
  id_document: 'Kimlik belgesi',
  proof_of_address: 'Adres kanıtı',
  website_screenshot: 'Web sitesi ekran görüntüsü',
  contract: 'İmzalı sözleşme',
  other: 'Diğer belge',
};

const DOC_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  submitted: { label: 'İnceleme bekliyor', tone: 'amber' },
  accepted: { label: 'Kabul edildi', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  removed: { label: 'Geri alındı', tone: 'gray' },
};

const CHECKLIST_LABEL: Record<string, string> = {
  documents: 'Zorunlu belgeler yüklendi',
  payout_profile: 'Doğrulanmış ödeme hesabı',
  agreement: 'Ajans sözleşmesi onayı',
  contact: 'Ünvan ve iletişim bilgisi',
};

const PLAN_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'gray' },
  approved: { label: 'Onaylandı', tone: 'blue' },
  active: { label: 'Aktif', tone: 'green' },
  archived: { label: 'Arşiv', tone: 'slate' },
};

const LEDGER_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  approved: { label: 'Onaylandı', tone: 'blue' },
  available: { label: 'Kullanılabilir', tone: 'green' },
  on_hold: { label: 'Beklemede', tone: 'amber' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  reversed: { label: 'Ters kayıt', tone: 'violet' },
};

const PAYOUT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  requested: { label: 'Talep edildi', tone: 'amber' },
  under_review: { label: 'İnceleniyor', tone: 'blue' },
  approved: { label: 'Onaylandı', tone: 'blue' },
  processing: { label: 'İşleniyor', tone: 'blue' },
  paid: { label: 'Ödendi', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  failed: { label: 'Başarısız', tone: 'red' },
  cancelled: { label: 'İptal', tone: 'gray' },
};

const PROFILE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  verified: { label: 'Doğrulandı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  expired: { label: 'Süresi doldu', tone: 'slate' },
};

const FRAUD_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  clear: { label: 'Temiz', tone: 'green' },
  review: { label: 'İncelemede', tone: 'amber' },
  confirmed: { label: 'Doğrulandı', tone: 'red' },
  dismissed: { label: 'Kapatıldı', tone: 'gray' },
};

const PLAN_TYPE: Record<string, string> = {
  acquisition: 'Kullanıcı kazanımı',
  creator_revenue: 'Üretici geliri',
  representative: 'Temsilci',
  performance_bonus: 'Performans bonusu',
  campaign: 'Kampanya',
};

const CALC_METHOD: Record<string, string> = {
  percentage: 'Yüzde',
  fixed_amount: 'Sabit tutar',
  tiered: 'Kademeli',
  hybrid: 'Hibrit',
};

const REVENUE_BASIS: Record<string, string> = {
  gross: 'Brüt',
  net_after_refunds: 'İadeler sonrası net',
  net_after_processing: 'İşlem ücreti sonrası net',
  net_after_platform: 'Platform payı sonrası net',
};

const AGENCY_ROLE: Record<string, string> = {
  owner: 'Sahip',
  admin: 'Yönetici',
  manager: 'Müdür',
  representative: 'Temsilci',
  finance: 'Finans',
  viewer: 'İzleyici',
};

function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
) {
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [headers, ...rows].map((row) => row.map(escape).join(';')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Status({ map, value }: { map: Record<string, { label: string; tone: BadgeTone }>; value?: string | null }) {
  const meta = toneMeta(map, value);
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

function amount(minor: number | null | undefined, currency: string | null | undefined) {
  return formatMoneyMinor(minor, currency || 'USD');
}

function isoDateInput(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/* ------------------------------------------------------------------ */
/* Overview                                                           */
/* ------------------------------------------------------------------ */

function OverviewTab({ onOpenApplication }: { onOpenApplication: (id: string) => void }) {
  const { data, loading, error, reload } = useAsync<Overview>(
    () => rpc<Overview>('admin_agency_overview'),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="stack">
      <div className="stats-grid">
        <Stat label="Bekleyen başvuru" value={formatNumber(data.stats.pending_applications)} tone="warning" hint="İnceleme sırası" />
        <Stat label="Ajans" value={formatNumber(data.stats.agencies)} hint={`${formatNumber(data.stats.active_agencies)} aktif`} tone="accent" />
        <Stat label="Aktif üretici" value={formatNumber(data.stats.active_creators)} hint="Ajanslara bağlı" />
        <Stat label="Açık ödeme talebi" value={formatNumber(data.stats.pending_payouts)} tone="warning" />
        <Stat label="Sahtecilik incelemesi" value={formatNumber(data.stats.fraud_reviews)} tone={data.stats.fraud_reviews > 0 ? 'danger' : 'default'} />
      </div>

      <div className="detail-grid">
        <Card title="Komisyon defteri" subtitle="Para birimi bazında; kurlar karıştırılmaz.">
          {data.commissions.length === 0 ? (
            <Empty title="Kayıt yok" hint="Henüz komisyon kaydı oluşmadı." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Para birimi</th>
                    <th>Bekleyen</th>
                    <th>Kullanılabilir</th>
                    <th>Beklemede</th>
                    <th>Toplam</th>
                  </tr>
                </thead>
                <tbody>
                  {data.commissions.map((row) => (
                    <tr key={row.currency_code}>
                      <td><strong>{row.currency_code}</strong></td>
                      <td>{amount(row.pending_minor, row.currency_code)}</td>
                      <td>{amount(row.available_minor, row.currency_code)}</td>
                      <td>{amount(row.on_hold_minor, row.currency_code)}</td>
                      <td>{amount(row.lifetime_minor, row.currency_code)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Bekleyen ödemeler" subtitle="Aktif taleplerin para birimi bazında toplamı.">
          {data.pending_payout_amounts.length === 0 ? (
            <Empty title="Bekleyen ödeme yok" hint="Açık ödeme talebi bulunmuyor." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Para birimi</th>
                    <th>Talep</th>
                    <th>Toplam</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pending_payout_amounts.map((row) => (
                    <tr key={row.currency_code}>
                      <td><strong>{row.currency_code}</strong></td>
                      <td>{formatNumber(row.count)}</td>
                      <td>{amount(row.total_minor, row.currency_code)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="detail-grid">
        <Card title="Son 30 günün en iyi ajansları" padded={false}>
          {data.top_agencies_30d.length === 0 ? (
            <Empty title="Veri yok" hint="Son 30 günde komisyon oluşmadı." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ajans</th>
                    <th>Komisyon</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_agencies_30d.map((row) => (
                    <tr key={`${row.agency_id}-${row.currency_code}`}>
                      <td>{row.agency_name}</td>
                      <td>{amount(row.commission_minor, row.currency_code)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Bekleyen başvurular" padded={false}>
          {data.recent_applications.length === 0 ? (
            <Empty title="Başvuru yok" hint="İncelenecek başvuru bulunmuyor." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ajans</th>
                    <th>Ülke</th>
                    <th>Durum</th>
                    <th>Tarih</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_applications.map((row) => (
                    <tr key={row.application_id}>
                      <td>
                        <button className="link-btn" onClick={() => onOpenApplication(row.application_id)}>
                          {row.agency_name}
                        </button>
                      </td>
                      <td>{row.country_code}</td>
                      <td><Status map={APP_STATUS} value={row.status} /></td>
                      <td>{formatDateTime(row.submitted_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Applications                                                       */
/* ------------------------------------------------------------------ */

function ApplicationModal({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const canReview = hasPermission('agencies.applications.review');
  const { data, loading, error, reload } = useAsync<ApplicationDetail>(
    () => rpc<ApplicationDetail>('admin_agency_application_detail', { p_id: id }),
    [id],
  );
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pending = data?.status === 'submitted' || data?.status === 'under_review';
  const appDocuments = useMemo(() => flattenApplicationDocuments(data?.business_documents), [data]);
  const otherApplicationDocuments = useMemo(() => {
    // Elle doldurulmuş eski başvurular: yol taşımayan girdiler dökümanda kalsın.
    const raw = data?.business_documents as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return null;
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) if (key !== 'documents' && value) rest[key] = value;
    return Object.keys(rest).length ? JSON.stringify(rest) : null;
  }, [data]);

  async function review(action: 'approve' | 'reject' | 'request_info') {
    if (action === 'reject' && note.trim().length < 3) {
      setActionError('Reddetmek için en az 3 karakterlik bir gerekçe girin.');
      return;
    }
    setBusy(action);
    setActionError(null);
    try {
      await rpc('admin_review_application', {
        p_application_id: id,
        p_action: action,
        p_note: note.trim() || null,
      });
      setNotice(
        action === 'approve'
          ? 'Başvuru onaylandı ve ajans oluşturuldu.'
          : action === 'reject'
            ? 'Başvuru reddedildi; başvuru sahibine bildirim gönderildi.'
            : 'Bilgi talebi kaydedildi; başvuru sahibine bildirim gönderildi.',
      );
      setNote('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal open title="Ajans başvurusu" onClose={onClose} wide>
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Ajans adı', data.agency_name],
              ['Ticari unvan', data.legal_name || '—'],
              ['Durum', <Status map={APP_STATUS} value={data.status} />],
              ['Ülke', data.country_code],
              ['Faaliyet ülkeleri', data.operating_countries?.join(', ') || '—'],
              ['İşletme türü', data.business_type || '—'],
              ['Başvuran', <CopyText value={data.applicant?.username} />],
              ['Kullanıcı ID', <CopyText value={data.applicant?.user_id} />],
              ['Web sitesi', data.website_url || '—'],
              ['İletişim', data.contact_details ? JSON.stringify(data.contact_details) : '—'],
              ['Sosyal bağlantılar', data.social_links ? JSON.stringify(data.social_links) : '—'],
              ['Belgeler', appDocuments.length ? `${appDocuments.length} yüklü dosya` : otherApplicationDocuments ? 'Eski kayıt' : '—'],
              ['Şartlar kabul', formatDateTime(data.terms_accepted_at)],
              ['Gönderim', formatDateTime(data.submitted_at)],
              ['İnceleme notu', data.review_note || '—'],
              ['Ajans kaydı', data.agency_id ? <CopyText value={data.agency_id} /> : '—'],
            ]}
          />

          {(appDocuments.length > 0 || otherApplicationDocuments) && (
            <Card
              title="Başvuru belgeleri"
              subtitle="Dosyalar özel kovadadır; bağlantı 5 dakika geçerli imzalı olarak üretilir."
            >
              <DocumentList documents={appDocuments} emptyHint="Kayıtlı dosya yok." canReview={false} />
              {otherApplicationDocuments && (
                <p className="muted small">Ek alanlar: {otherApplicationDocuments}</p>
              )}
              {appDocuments.length > 0 && (
                <InfoBanner title="Belge kararları" tone="info">
                  Onay sonrası belgeler ajansa devrolur; kabul/ret kararı
                  <strong> Ajanslar → Doğrulama ve belgeler</strong> kartından verilir.
                </InfoBanner>
              )}
            </Card>
          )}

          {pending && (
            <Card title="Başvuru kararı" subtitle="Karar sunucuda yetki kontrolünden geçer ve denetim kaydına yazılır.">
              <Field label="Not / gerekçe" hint="Reddetme için zorunlu; onayda isteğe bağlı.">
                <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              {canReview ? (
                <div className="btn-row">
                  <button className="btn" disabled={busy !== null} onClick={() => review('request_info')}>
                    {busy === 'request_info' ? 'Kaydediliyor…' : 'Bilgi iste'}
                  </button>
                  <button className="btn danger" disabled={busy !== null} onClick={() => review('reject')}>
                    {busy === 'reject' ? 'Reddediliyor…' : 'Reddet'}
                  </button>
                  <button className="btn primary" disabled={busy !== null} onClick={() => review('approve')}>
                    {busy === 'approve' ? 'Onaylanıyor…' : 'Onayla ve ajans oluştur'}
                  </button>
                </div>
              ) : (
                <InfoBanner title="Salt okunur" tone="info">
                  Başvuru kararı için <code>agencies.applications.review</code> yetkisi gerekir.
                </InfoBanner>
              )}
            </Card>
          )}
        </div>
      )}
    </Modal>
  );
}

function ApplicationsTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const limit = 30;
  const { data, loading, error, reload } = useAsync<{ rows: ApplicationRow[]; total: number }>(
    () => rpc('admin_agency_applications', { p_status: status, p_limit: limit, p_offset: offset }),
    [status, offset],
  );

  return (
    <Card
      title="Ajans başvuruları"
      subtitle="Onaylandığında ajans, sahip üyeliği ve sözleşme sürümü otomatik oluşturulur."
      padded={false}
      actions={
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="open">Açık</option>
          <option value="all">Tümü</option>
          <option value="submitted">Gönderildi</option>
          <option value="under_review">İnceleniyor</option>
          <option value="approved">Onaylandı</option>
          <option value="rejected">Reddedildi</option>
          <option value="withdrawn">Geri çekildi</option>
        </select>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Başvuru yok" hint="Bu durumda başvuru bulunmuyor." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Başvuran</th>
                  <th>Ülke</th>
                  <th>Tür</th>
                  <th>Durum</th>
                  <th>Gönderim</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id} className="clickable" onClick={() => setOpenId(row.id)}>
                    <td><strong>{row.agency_name}</strong></td>
                    <td>{row.applicant_username ?? '—'}</td>
                    <td>{row.country_code}</td>
                    <td>{row.business_type ?? '—'}</td>
                    <td><Status map={APP_STATUS} value={row.status} /></td>
                    <td>{formatDateTime(row.submitted_at ?? row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
      {openId && (
        <ApplicationModal
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            reload();
            onChanged();
          }}
        />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Documents / verification                                             */
/* ------------------------------------------------------------------ */

const DOCUMENT_BUCKET = 'agency-documents';

function docKindLabel(kind: string) {
  return DOC_KIND[kind] ?? kind;
}

function documentSize(bytes: number | null | undefined) {
  if (!bytes) return '—';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

/**
 * Başvuru jsonb aynasındaki kayıtlar (yol + tür) ile ajans kayıt satırlarını
 * tek listede göstermek için düzleştirir. Elle doldurulmuş eski kayıtlar
 * yol taşımadığı için sessizce atlanır; ham değer zaten dökümanda korunur.
 */
function flattenApplicationDocuments(raw: unknown): FlatDocument[] {
  const list = (raw as { documents?: unknown } | null)?.documents;
  if (!Array.isArray(list)) return [];
  const out: FlatDocument[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const path = typeof row.path === 'string' ? row.path : typeof row.storage_path === 'string' ? row.storage_path : null;
    if (!path) continue;
    out.push({
      id: typeof row.document_id === 'string' ? row.document_id : null,
      kind: typeof row.kind === 'string' ? row.kind : 'other',
      path,
      mime_type: typeof row.mime_type === 'string' ? row.mime_type : null,
      size_bytes: typeof row.size_bytes === 'number' ? row.size_bytes : null,
      status: typeof row.document_status === 'string' ? row.document_status : null,
      note: typeof row.review_note === 'string' ? row.review_note : null,
      created_at: typeof row.created_at === 'string' ? row.created_at : null,
    });
  }
  return out;
}

function flattenAgencyDocuments(rows: AgencyDocumentRow[] | undefined): FlatDocument[] {
  return (rows ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    path: row.storage_path,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    status: row.document_status,
    note: row.review_note,
    created_at: row.created_at,
  }));
}

/**
 * Belgeler özel kovada durur; yönetici yalnızca kısa ömürlü imzalı bağlantıyla
 * görür. Bağlantı, depolama politikasının yönetici okuma dalından geçer.
 */
function DocumentList({
  documents,
  emptyHint,
  canReview,
  busyId,
  onReview,
}: {
  documents: FlatDocument[];
  emptyHint: string;
  canReview: boolean;
  busyId?: string | null;
  onReview?: (doc: FlatDocument, status: 'accepted' | 'rejected') => void;
}) {
  const [linkError, setLinkError] = useState<string | null>(null);

  async function open(path: string) {
    setLinkError(null);
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 300);
    if (error || !data) {
      setLinkError(error?.message ?? 'İmzalı bağlantı oluşturulamadı. Belge kaydı yönetici okuma yetkisine takılmış olabilir.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  if (documents.length === 0) return <p className="muted small">{emptyHint}</p>;

  return (
    <div className="stack">
      {linkError && <div className="alert error">{linkError}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Belge</th>
              <th>Tür</th>
              <th>Dosya</th>
              <th>Durum</th>
              <th>İnceleme notu</th>
              <th>Yükleme</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {documents.map((doc, index) => (
              <tr key={doc.id ?? `${doc.path}-${index}`}>
                <td>{docKindLabel(doc.kind)}</td>
                <td>{doc.mime_type ?? '—'}</td>
                <td>
                  <div>{documentSize(doc.size_bytes)}</div>
                  <div className="mono small muted">{doc.path}</div>
                </td>
                <td>{doc.status ? <Status map={DOC_STATUS} value={doc.status} /> : <span className="muted">—</span>}</td>
                <td className="small">{doc.note || '—'}</td>
                <td>{doc.created_at ? formatDateTime(doc.created_at) : '—'}</td>
                <td>
                  <div className="inline-actions">
                    <button className="btn small" onClick={() => void open(doc.path)}>Belgeyi aç</button>
                    {canReview && onReview && doc.id && doc.status !== 'accepted' && (
                      <button
                        className="btn small primary"
                        disabled={busyId === doc.id}
                        onClick={() => onReview(doc, 'accepted')}
                      >
                        Kabul
                      </button>
                    )}
                    {canReview && onReview && doc.id && doc.status !== 'rejected' && (
                      <button
                        className="btn small danger"
                        disabled={busyId === doc.id}
                        onClick={() => onReview(doc, 'rejected')}
                      >
                        Reddet
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Ajans doğrulama kartı: eksik belgeler, belge kararları ve ödeme hesabı
 * durumu. Veri, ajans paneliyle aynı RPC'den (agency_verification_overview)
 * gelir; kabul/ret kararı denetim kaydına ve ajans bildirimine yazılır.
 */
function VerificationCard({
  agencyId,
  canReview,
  onChanged,
}: {
  agencyId: string;
  canReview: boolean;
  onChanged: () => void;
}) {
  const { data, loading, error, reload } = useAsync<AgencyVerificationOverview>(
    () => rpc<AgencyVerificationOverview>('agency_verification_overview', { p_agency_id: agencyId }),
    [agencyId],
  );
  const [target, setTarget] = useState<{ doc: FlatDocument; status: 'accepted' | 'rejected' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function decide() {
    if (!target?.doc.id) return;
    if (target.status === 'rejected' && reason.trim().length < 3) {
      setActionError('Ret için en az 3 karakterlik gerekçe yazın.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_review_agency_document', {
        p_document_id: target.doc.id,
        p_status: target.status,
        p_note: reason.trim() || null,
      });
      setNotice(target.status === 'accepted' ? 'Belge kabul edildi, ajansa bildirildi.' : 'Belge reddedildi, gerekçe ajansa bildirildi.');
      setTarget(null);
      setReason('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Doğrulama ve belgeler"
      subtitle="Ajans paneliyle aynı kaynak: agency_verification_overview. Dosyalar özel kovadadır."
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {notice && <div className="alert success">{notice}</div>}
      {data && (
        <div className="stack">
          <div className="row gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <Status map={VERIFICATION} value={data.verification_status} />
            <Status map={AGENCY_STATUS} value={data.agency_status} />
            {(data.checklist ?? []).map((item) => (
              <Badge key={item.key} tone={item.done ? 'green' : 'amber'}>
                {item.done ? '✓' : '•'} {CHECKLIST_LABEL[item.key] ?? item.key}
              </Badge>
            ))}
          </div>

          {data.missing_kinds.length > 0 && (
            <InfoBanner title="Eksik belge" tone="warning">
              Ajans şu türleri henüz yüklememiş: {data.missing_kinds.map(docKindLabel).join(', ')}.
            </InfoBanner>
          )}

          <DocumentList
            documents={flattenAgencyDocuments(data.documents)}
            emptyHint="Bu ajans için kayıtlı belge yok."
            canReview={canReview}
            busyId={target?.doc.id ?? null}
            onReview={(doc, status) => { setActionError(null); setTarget({ doc, status }); setReason(''); }}
          />

          <div>
            <h3>Ödeme hesapları</h3>
            {data.payout_profiles.length === 0 ? (
              <p className="muted small">Ajans ödeme hesabı tanımlamamış; ödeme talebi oluşturamaz.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Yöntem</th>
                      <th>Hesap sahibi</th>
                      <th>Referans</th>
                      <th>Ülke / para birimi</th>
                      <th>Durum</th>
                      <th>Varsayılan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payout_profiles.map((profile) => (
                      <tr key={profile.id}>
                        <td>{profile.payout_method}</td>
                        <td>{profile.account_holder_name}</td>
                        <td className="mono small">{profile.provider_reference_masked ?? '—'}</td>
                        <td>{[profile.country_code, profile.currency_code].filter(Boolean).join(' / ') || '—'}</td>
                        <td>
                          <Status map={PROFILE_STATUS} value={profile.verification_status} />
                          {!profile.active && <span className="muted small"> · pasif</span>}
                        </td>
                        <td>{profile.is_default ? 'Varsayılan' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal
        open={target !== null}
        title={target?.status === 'accepted' ? 'Belgeyi kabul et' : 'Belgeyi reddet'}
        subtitle={target ? docKindLabel(target.doc.kind) : undefined}
        onClose={() => setTarget(null)}
      >
        <Field
          label="Gerekçe / not"
          required={target?.status === 'rejected'}
          hint="Kullanıcıya bildirilir ve denetim kaydına yazılır."
        >
          <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setTarget(null)}>Vazgeç</button>
          <button
            className={target?.status === 'rejected' ? 'btn danger' : 'btn primary'}
            disabled={busy}
            onClick={() => void decide()}
          >
            {busy ? 'Kaydediliyor…' : 'Onayla'}
          </button>
        </div>
      </Modal>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Agencies                                                           */
/* ------------------------------------------------------------------ */

function AgencyModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('agencies.manage');
  const { data, loading, error, reload } = useAsync<AgencyDetail>(
    () => rpc<AgencyDetail>('admin_agency_detail', { p_agency_id: id }),
    [id],
  );
  const { data: plans } = useAsync<{ rows: Plan[] }>(
    () => rpc('admin_commission_plans', { p_limit: 100, p_offset: 0 }),
    [],
  );
  const eligiblePlans = useMemo(
    () =>
      (plans?.rows ?? []).filter(
        (plan) => ['acquisition', 'representative'].includes(plan.plan_type) && ['approved', 'active'].includes(plan.status),
      ),
    [plans],
  );

  const [status, setStatus] = useState('');
  const [verification, setVerification] = useState('');
  const [level, setLevel] = useState('');
  const [planId, setPlanId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    if (!data) return;
    if (!status && !verification && !level && planId === '') {
      setActionError('Değiştirmek için en az bir alan seçin.');
      return;
    }
    if (status === 'suspended' && reason.trim().length < 3) {
      setActionError('Askiya almak için gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setActionError(null);
    const patch: Record<string, unknown> = {};
    if (status) patch.status = status;
    if (verification) patch.verification_status = verification;
    if (level) patch.agency_level = Number(level);
    if (planId !== '') patch.commission_plan_id = planId || null;
    if (reason.trim()) patch.reason = reason.trim();
    try {
      await rpc('admin_update_agency', { p_agency_id: id, p_patch: patch });
      setNotice('Ajans güncellendi.');
      setStatus('');
      setVerification('');
      setLevel('');
      setPlanId('');
      setReason('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const agency = data?.agency;
  const wallets = data?.wallets ?? [];

  return (
    <Modal open title={agency?.name ?? 'Ajans'} subtitle={agency ? `/${agency.slug}` : undefined} onClose={onClose} wide>
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && agency && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Durum', <Status map={AGENCY_STATUS} value={agency.status} />],
              ['Doğrulama', <Status map={VERIFICATION} value={agency.verification_status} />],
              ['Seviye', String(agency.agency_level)],
              ['Ülke', agency.country_code],
              ['Faaliyet ülkeleri', agency.operating_countries?.join(', ') || '—'],
              ['Sahip', <CopyText value={agency.owner_user_id} />],
              ['Ticari unvan', agency.legal_name || '—'],
              ['İletişim', [agency.contact_email, agency.contact_phone].filter(Boolean).join(' · ') || '—'],
              ['Web sitesi', agency.website_url || '—'],
              ['Komisyon planı', agency.commission_plan?.name ?? 'Atanmamış — varsayılan plan uygulanır'],
              ['Kuruluş', formatDateTime(agency.created_at)],
              ['Onay', formatDateTime(agency.approved_at)],
            ]}
          />

          <VerificationCard agencyId={id} canReview={canManage} onChanged={reload} />

          <Card title="Cüzdanlar" subtitle="Komisyon defterinden türetilir; doğrudan yazılamaz.">
            {wallets.length === 0 ? (
              <Empty title="Cüzdan yok" hint="Henüz komisyon kaydı bulunmuyor." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Para birimi</th>
                      <th>Kullanılabilir</th>
                      <th>Beklemede</th>
                      <th>Ödenen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallets.map((wallet) => (
                      <tr key={wallet.currency_code}>
                        <td><strong>{wallet.currency_code}</strong></td>
                        <td>{amount(wallet.available_balance_minor, wallet.currency_code)}</td>
                        <td>{amount(wallet.on_hold_balance_minor, wallet.currency_code)}</td>
                        <td>{amount(wallet.lifetime_paid_minor, wallet.currency_code)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Ekip" padded={false}>
            {data.members.length === 0 ? (
              <Empty title="Üye yok" />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kullanıcı</th>
                      <th>Rol</th>
                      <th>Durum</th>
                      <th>Katılım</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.members.map((member) => (
                      <tr key={member.member_id}>
                        <td>{member.username}</td>
                        <td>{AGENCY_ROLE[member.role] ?? member.role}</td>
                        <td>{member.status}</td>
                        <td>{formatDateTime(member.joined_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="detail-grid">
            <Card title="Son komisyonlar" padded={false}>
              {data.recent_ledger.length === 0 ? (
                <Empty title="Kayıt yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Tür</th>
                        <th>Tutar</th>
                        <th>Durum</th>
                        <th>Tarih</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent_ledger.map((row) => (
                        <tr key={row.id}>
                          <td>{row.commission_type}</td>
                          <td>{amount(row.commission_amount_minor, row.currency_code)}</td>
                          <td><Status map={LEDGER_STATUS} value={row.ledger_status} /></td>
                          <td>{formatDateTime(row.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Son ödemeler" padded={false}>
              {data.recent_payouts.length === 0 ? (
                <Empty title="Ödeme yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Tutar</th>
                        <th>Durum</th>
                        <th>Tarih</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent_payouts.map((row) => (
                        <tr key={row.id}>
                          <td>{amount(row.amount_minor, row.currency_code)}</td>
                          <td><Status map={PAYOUT_STATUS} value={row.payout_status} /></td>
                          <td>{formatDateTime(row.requested_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          {canManage ? (
            <Card title="Ajansı güncelle" subtitle="Yalnızca onaylı/aktif kazanım veya temsilci planı atanabilir.">
              <div className="form-grid two">
                <Field label="Durum">
                  <select value={status} onChange={(event) => setStatus(event.target.value)}>
                    <option value="">Değiştirme</option>
                    {Object.entries(AGENCY_STATUS).map(([value, meta]) => (
                      <option key={value} value={value}>{meta.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Doğrulama">
                  <select value={verification} onChange={(event) => setVerification(event.target.value)}>
                    <option value="">Değiştirme</option>
                    {Object.entries(VERIFICATION).map(([value, meta]) => (
                      <option key={value} value={value}>{meta.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Seviye" hint="1-10">
                  <input type="number" min="1" max="10" value={level} onChange={(event) => setLevel(event.target.value)} />
                </Field>
                <Field label="Komisyon planı">
                  <select value={planId} onChange={(event) => setPlanId(event.target.value)}>
                    <option value="">Değiştirme</option>
                    <option value="none">Planı kaldır</option>
                    {eligiblePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} · {PLAN_TYPE[plan.plan_type] ?? plan.plan_type}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Gerekçe" hint="Askıya alma ve önemli değişikliklerde zorunlu.">
                <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <button className="btn primary" disabled={busy} onClick={save}>
                {busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}
              </button>
            </Card>
          ) : (
            <InfoBanner title="Salt okunur" tone="info">
              Ajans durumunu değiştirmek için <code>agencies.manage</code> yetkisi gerekir.
            </InfoBanner>
          )}
        </div>
      )}
    </Modal>
  );
}

function AgenciesTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search);
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const limit = 30;
  const { data, loading, error, reload } = useAsync<{ rows: AgencyRow[]; total: number }>(
    () =>
      rpc('admin_agencies', {
        p_status: status,
        p_search: searchDebounced.trim() || null,
        p_limit: limit,
        p_offset: offset,
      }),
    [status, searchDebounced, offset],
  );

  return (
    <Card
      title="Ajanslar"
      subtitle="Ajans durumu, doğrulaması ve komisyon planı ataması buradan yönetilir."
      padded={false}
      actions={
        <div className="inline-filters">
          <input
            placeholder="Ad, slug veya unvan ara…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="all">Tüm durumlar</option>
            {Object.entries(AGENCY_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>{meta.label}</option>
            ))}
          </select>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Ajans yok" hint="Bu filtrelerle eşleşen ajans bulunmuyor." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Sahip</th>
                  <th>Ülke</th>
                  <th>Durum</th>
                  <th>Doğrulama</th>
                  <th>Ekip</th>
                  <th>Üretici</th>
                  <th>Komisyon</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id} className="clickable" onClick={() => setOpenId(row.id)}>
                    <td>
                      <strong>{row.name}</strong>
                      <div className="muted small">/{row.slug}</div>
                    </td>
                    <td>{row.owner_username}</td>
                    <td>{row.country_code}</td>
                    <td><Status map={AGENCY_STATUS} value={row.status} /></td>
                    <td><Status map={VERIFICATION} value={row.verification_status} /></td>
                    <td>{formatNumber(row.members)}</td>
                    <td>{formatNumber(row.creators)}</td>
                    <td>{amount(row.commission_minor, row.currency_code)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
      {openId && (
        <AgencyModal
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            reload();
            onChanged();
          }}
        />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Commission plans                                                   */
/* ------------------------------------------------------------------ */

const EMPTY_PLAN = {
  name: '',
  plan_type: 'acquisition',
  country_code: '',
  currency_code: 'USD',
  calculation_method: 'percentage',
  commission_rate_bps: '2000',
  fixed_amount_minor: '',
  minimum_threshold_minor: '0',
  maximum_amount_minor: '',
  revenue_basis: 'net_after_platform',
  qualification_events: 'first_purchase',
  tiers: '',
  effective_from: '',
  effective_until: '',
};

function PlanModal({
  plan,
  onClose,
  onSaved,
}: {
  plan: Plan | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_PLAN,
    ...(plan
      ? {
          name: plan.name,
          plan_type: plan.plan_type,
          country_code: plan.country_code ?? '',
          currency_code: plan.currency_code,
          calculation_method: plan.calculation_method,
          commission_rate_bps: plan.commission_rate_bps === null ? '' : String(plan.commission_rate_bps),
          fixed_amount_minor: plan.fixed_amount_minor === null ? '' : String(plan.fixed_amount_minor),
          minimum_threshold_minor:
            plan.minimum_threshold_minor === null ? '' : String(plan.minimum_threshold_minor),
          maximum_amount_minor:
            plan.maximum_amount_minor === null ? '' : String(plan.maximum_amount_minor),
          revenue_basis: plan.revenue_basis,
          qualification_events: (plan.qualification_events ?? []).join(','),
          tiers: plan.tiers ? JSON.stringify(plan.tiers, null, 2) : '',
          effective_from: plan.effective_from ? plan.effective_from.slice(0, 16) : '',
          effective_until: plan.effective_until ? plan.effective_until.slice(0, 16) : '',
        }
      : {}),
  }));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    let tiers: unknown = null;
    if (form.tiers.trim()) {
      try {
        tiers = JSON.parse(form.tiers);
      } catch {
        setActionError('Kademe tanımı geçerli JSON olmalıdır (örn. [{"min":0,"rate_bps":1000}]).');
        return;
      }
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_save_commission_plan', {
        p_id: plan?.id ?? null,
        p_data: {
          name: form.name.trim(),
          plan_type: form.plan_type,
          country_code: form.country_code.trim() || null,
          currency_code: form.currency_code.trim().toUpperCase(),
          calculation_method: form.calculation_method,
          commission_rate_bps: form.commission_rate_bps.trim() || null,
          fixed_amount_minor: form.fixed_amount_minor.trim() || null,
          minimum_threshold_minor: form.minimum_threshold_minor.trim() || '0',
          maximum_amount_minor: form.maximum_amount_minor.trim() || null,
          revenue_basis: form.revenue_basis,
          qualification_events: form.qualification_events
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          tiers: form.tiers.trim() ? tiers : null,
          effective_from: form.effective_from ? new Date(form.effective_from).toISOString() : null,
          effective_until: form.effective_until ? new Date(form.effective_until).toISOString() : null,
        },
      });
      onSaved();
      onClose();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={plan ? 'Komisyon planını düzenle' : 'Yeni komisyon planı'}
      subtitle="Taslak olarak kaydedilir; yürürlüğe girmesi için onaylanmalıdır."
      onClose={onClose}
      wide
    >
      <div className="form-grid two">
        <Field label="Plan adı" required>
          <input value={form.name} onChange={(event) => set('name', event.target.value)} />
        </Field>
        <Field label="Plan türü" required>
          <select value={form.plan_type} onChange={(event) => set('plan_type', event.target.value)}>
            {Object.entries(PLAN_TYPE).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Hesaplama yöntemi" required>
          <select
            value={form.calculation_method}
            onChange={(event) => set('calculation_method', event.target.value)}
          >
            {Object.entries(CALC_METHOD).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Gelir esası" required>
          <select value={form.revenue_basis} onChange={(event) => set('revenue_basis', event.target.value)}>
            {Object.entries(REVENUE_BASIS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Para birimi" required hint="ISO 4217, örn. USD">
          <input value={form.currency_code} maxLength={3} onChange={(event) => set('currency_code', event.target.value)} />
        </Field>
        <Field label="Ülke" hint="Boş bırakılırsa tüm ülkeler">
          <input value={form.country_code} maxLength={2} onChange={(event) => set('country_code', event.target.value)} />
        </Field>
        <Field label="Yüzde (bps)" hint="2000 = %20. Yüzde ve hibrit için zorunlu.">
          <input
            type="number"
            value={form.commission_rate_bps}
            onChange={(event) => set('commission_rate_bps', event.target.value)}
          />
        </Field>
        <Field label="Sabit tutar (minor)" hint="Cent/kuruş. Sabit ve hibrit için zorunlu.">
          <input
            type="number"
            value={form.fixed_amount_minor}
            onChange={(event) => set('fixed_amount_minor', event.target.value)}
          />
        </Field>
        <Field label="Minimum eşik (minor)">
          <input
            type="number"
            value={form.minimum_threshold_minor}
            onChange={(event) => set('minimum_threshold_minor', event.target.value)}
          />
        </Field>
        <Field label="Maksimum tutar (minor)" hint="Boş = sınırsız">
          <input
            type="number"
            value={form.maximum_amount_minor}
            onChange={(event) => set('maximum_amount_minor', event.target.value)}
          />
        </Field>
        <Field label="Niteliğe ulaşma olayları" hint="Virgülle ayırın, örn. first_purchase,verification">
          <input
            value={form.qualification_events}
            onChange={(event) => set('qualification_events', event.target.value)}
          />
        </Field>
        <Field label="Yürürlük başlangıcı" hint="Boşsa hemen">
          <input
            type="datetime-local"
            value={form.effective_from}
            onChange={(event) => set('effective_from', event.target.value)}
          />
        </Field>
        <Field label="Yürürlük bitişi">
          <input
            type="datetime-local"
            value={form.effective_until}
            onChange={(event) => set('effective_until', event.target.value)}
          />
        </Field>
        <Field label="Kademeler (JSON)" hint="Yalnızca kademeli yöntemde kullanılır.">
          <textarea rows={5} value={form.tiers} onChange={(event) => set('tiers', event.target.value)} />
        </Field>
      </div>
      {actionError && <div className="alert error">{actionError}</div>}
      <div className="btn-row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Vazgeç</button>
        <button className="btn primary" disabled={busy} onClick={save}>
          {busy ? 'Kaydediliyor…' : 'Taslak olarak kaydet'}
        </button>
      </div>
    </Modal>
  );
}

function PlansTab() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('agencies.plans.manage');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [editor, setEditor] = useState<{ open: boolean; plan: Plan | null }>({ open: false, plan: null });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const limit = 30;
  const { data, loading, error, reload } = useAsync<{ rows: Plan[]; total: number }>(
    () =>
      rpc('admin_commission_plans', {
        p_type: type || null,
        p_status: status || null,
        p_limit: limit,
        p_offset: offset,
      }),
    [type, status, offset],
  );

  async function setPlanStatus(plan: Plan, action: 'approve' | 'activate' | 'archive' | 'revert') {
    setBusyId(plan.id);
    setActionError(null);
    try {
      await rpc('admin_set_plan_status', { p_id: plan.id, p_action: action });
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function setDefaultPlan(plan: Plan) {
    setBusyId(plan.id);
    setActionError(null);
    try {
      await rpc('admin_set_default_commission_plan', { p_id: plan.id });
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card
      title="Komisyon planları"
      subtitle="Oranlar sunucuda saklanır; geçmiş komisyonlar geriye dönük hesaplanmaz."
      padded={false}
      actions={
        <div className="inline-filters">
          <select value={type} onChange={(event) => { setType(event.target.value); setOffset(0); }}>
            <option value="">Tüm türler</option>
            {Object.entries(PLAN_TYPE).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
            <option value="">Tüm durumlar</option>
            {Object.entries(PLAN_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>{meta.label}</option>
            ))}
          </select>
          {canManage && (
            <button className="btn primary small" onClick={() => setEditor({ open: true, plan: null })}>
              Yeni plan
            </button>
          )}
        </div>
      }
    >
      {actionError && <div className="alert error" style={{ margin: 16 }}>{actionError}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Plan yok" hint="Yeni bir komisyon planı oluşturun." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Tür</th>
                  <th>Yöntem</th>
                  <th>Oran / Tutar</th>
                  <th>Para birimi</th>
                  <th>Ülke</th>
                  <th>Yürürlük</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((plan) => (
                  <tr key={plan.id}>
                    <td><strong>{plan.name}</strong> {plan.is_default && <Badge tone="violet">Varsayılan</Badge>}<div className="muted small">v{plan.version} · {plan.agencies_using ?? 0} ajans</div></td>
                    <td>{PLAN_TYPE[plan.plan_type] ?? plan.plan_type}</td>
                    <td>{CALC_METHOD[plan.calculation_method] ?? plan.calculation_method}</td>
                    <td>
                      {plan.calculation_method === 'fixed_amount'
                        ? amount(plan.fixed_amount_minor, plan.currency_code)
                        : formatPercentBps(plan.commission_rate_bps)}
                      {plan.fixed_amount_minor !== null && plan.calculation_method === 'hybrid'
                        ? ` + ${amount(plan.fixed_amount_minor, plan.currency_code)}`
                        : ''}
                    </td>
                    <td>{plan.currency_code}</td>
                    <td>{plan.country_code || 'Global'}</td>
                    <td>{formatDateTime(plan.effective_from)}</td>
                    <td><Status map={PLAN_STATUS} value={plan.status} /></td>
                    <td>
                      {canManage && (
                        <div className="inline-actions">
                          {plan.status === 'draft' && (
                            <>
                              <button className="btn small" disabled={busyId !== null} onClick={() => setEditor({ open: true, plan })}>
                                Düzenle
                              </button>
                              <button className="btn small primary" disabled={busyId !== null} onClick={() => setPlanStatus(plan, 'approve')}>
                                Onayla
                              </button>
                            </>
                          )}
                          {plan.status === 'approved' && (
                            <>
                              <button className="btn small primary" disabled={busyId !== null} onClick={() => setPlanStatus(plan, 'activate')}>
                                Aktifleştir
                              </button>
                              <button className="btn small" disabled={busyId !== null} onClick={() => setPlanStatus(plan, 'revert')}>
                                Taslağa al
                              </button>
                            </>
                          )}
                          {plan.status === 'active' && (
                            <button className="btn small" disabled={busyId !== null} onClick={() => setPlanStatus(plan, 'archive')}>
                              Arşivle
                            </button>
                          )}
                          {!plan.is_default &&
                            ['approved', 'active'].includes(plan.status) &&
                            (plan.plan_type === 'acquisition' || plan.plan_type === 'creator_revenue') && (
                              <button className="btn small" disabled={busyId !== null} onClick={() => setDefaultPlan(plan)}>
                                Varsayılan yap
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
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
      {editor.open && (
        <PlanModal
          plan={editor.plan}
          onClose={() => setEditor({ open: false, plan: null })}
          onSaved={reload}
        />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Ledger                                                             */
/* ------------------------------------------------------------------ */

function LedgerTab() {
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: LedgerRow; kind: 'approve' | 'release' | 'hold' | 'reject' | 'reverse' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const limit = 50;
  const { data, loading, error, reload } = useAsync<{ rows: LedgerRow[]; total: number }>(
    () =>
      rpc('admin_agency_ledger', {
        p_agency_id: null,
        p_status: status || null,
        p_type: type || null,
        p_limit: limit,
        p_offset: offset,
      }),
    [status, type, offset],
  );

  async function apply() {
    if (!action) return;
    if ((action.kind === 'reverse' || action.kind === 'hold' || action.kind === 'reject') && reason.trim().length < 3) {
      setActionError('Bu işlem için gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_ledger_status', {
        p_id: action.row.id,
        p_action: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice(
        action.kind === 'reverse'
          ? 'Ters kayıt oluşturuldu; orijinal satır geçmişte korunuyor.'
          : 'Komisyon durumu güncellendi ve cüzdan yeniden hesaplandı.',
      );
      setAction(null);
      setReason('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Komisyon defteri"
      subtitle="Değiştirilemez kayıtlar; düzeltmeler yeni ters kayıtlarla yapılır."
      padded={false}
      actions={
        <div className="inline-filters">
          <select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
            <option value="">Tüm durumlar</option>
            {Object.entries(LEDGER_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>{meta.label}</option>
            ))}
          </select>
          <select value={type} onChange={(event) => { setType(event.target.value); setOffset(0); }}>
            <option value="">Tüm türler</option>
            <option value="acquisition">Kullanıcı kazanımı</option>
            <option value="creator_revenue">Üretici geliri</option>
            <option value="representative">Temsilci</option>
            <option value="performance_bonus">Performans bonusu</option>
            <option value="campaign">Kampanya</option>
            <option value="adjustment">Düzeltme</option>
          </select>
        </div>
      }
    >
      {notice && <div className="alert success" style={{ margin: 16 }}>{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Kayıt yok" hint="Bu filtrelerle eşleşen komisyon yok." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Tür</th>
                  <th>Kaynak</th>
                  <th>Matrah</th>
                  <th>Oran</th>
                  <th>Komisyon</th>
                  <th>Durum</th>
                  <th>Tarih</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.agency_name}</td>
                    <td>
                      {row.commission_type}
                      {row.plan_name ? <div className="muted small">{row.plan_name}</div> : null}
                    </td>
                    <td>
                      {row.source_type}
                      {row.creator_username ? <div className="muted small">Üretici: {row.creator_username}</div> : null}
                      {row.representative_username ? <div className="muted small">Temsilci: {row.representative_username}</div> : null}
                    </td>
                    <td>{amount(row.eligible_base_minor, row.currency_code)}</td>
                    <td>{formatPercentBps(row.commission_rate_bps)}</td>
                    <td><strong>{amount(row.commission_amount_minor, row.currency_code)}</strong></td>
                    <td><Status map={LEDGER_STATUS} value={row.ledger_status} /></td>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>
                      <div className="inline-actions">
                        {row.ledger_status === 'pending' && (
                          <button className="btn small" onClick={() => { setAction({ row, kind: 'approve' }); setReason(''); setActionError(null); }}>
                            Onayla
                          </button>
                        )}
                        {row.ledger_status === 'approved' && (
                          <button className="btn small primary" onClick={() => { setAction({ row, kind: 'release' }); setReason(''); setActionError(null); }}>
                            Serbest bırak
                          </button>
                        )}
                        {['pending', 'approved', 'available'].includes(row.ledger_status) && (
                          <button className="btn small" onClick={() => { setAction({ row, kind: 'hold' }); setReason(''); setActionError(null); }}>
                            Beklet
                          </button>
                        )}
                        {['pending', 'approved', 'on_hold'].includes(row.ledger_status) && (
                          <button className="btn small danger" onClick={() => { setAction({ row, kind: 'reject' }); setReason(''); setActionError(null); }}>
                            Reddet
                          </button>
                        )}
                        {['pending', 'approved', 'available', 'on_hold'].includes(row.ledger_status) && (
                          <button className="btn small" onClick={() => { setAction({ row, kind: 'reverse' }); setReason(''); setActionError(null); }}>
                            Ters kayıt
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}

      <Modal
        open={action !== null}
        title={
          action
            ? {
                approve: 'Komisyonu onayla',
                release: 'Komisyonu serbest bırak',
                hold: 'Komisyonu beklet',
                reject: 'Komisyonu reddet',
                reverse: 'Ters kayıt oluştur',
              }[action.kind]
            : ''
        }
        subtitle={action ? `${action.row.agency_name} · ${amount(action.row.commission_amount_minor, action.row.currency_code)}` : undefined}
        onClose={() => setAction(null)}
      >
        <p className="muted">
          {action?.kind === 'reverse'
            ? 'Orijinal kayıt silinmez; negatif tutarlı yeni bir kayıt oluşturulur ve cüzdan yeniden hesaplanır.'
            : 'Durum değişikliği denetim kaydına yazılır ve ajans cüzdanı yeniden hesaplanır. Eski kayıtlar değiştirilmez.'}
        </p>
        <Field label="Gerekçe" required={action?.kind !== 'approve' && action?.kind !== 'release'}>
          <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setAction(null)}>Vazgeç</button>
          <button className={`btn primary ${action?.kind === 'reject' || action?.kind === 'reverse' ? 'danger' : ''}`} disabled={busy} onClick={apply}>
            {busy ? 'Uygulanıyor…' : 'Onayla'}
          </button>
        </div>
      </Modal>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Payouts & profiles                                                 */
/* ------------------------------------------------------------------ */

function PayoutsTab() {
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: PayoutRow; kind: string } | null>(null);
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const limit = 50;
  const { data, loading, error, reload } = useAsync<{ rows: PayoutRow[]; total: number }>(
    () => rpc('admin_agency_payouts', { p_status: status, p_limit: limit, p_offset: offset }),
    [status, offset],
  );

  async function apply() {
    if (!action) return;
    if (action.kind === 'paid' && reference.trim().length < 3) {
      setActionError('Ödendi olarak işaretlemek için sağlayıcı/transfer referansı zorunludur.');
      return;
    }
    if (['reject', 'fail'].includes(action.kind) && reason.trim().length < 3) {
      setActionError('Reddetme ve başarısızlık için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_agency_payout_action', {
        p_payout_id: action.row.id,
        p_action: action.kind,
        p_reason: reason.trim() || null,
        p_reference: reference.trim() || null,
      });
      setNotice('Ödeme talebi güncellendi.');
      setAction(null);
      setReason('');
      setReference('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const actionsFor = (row: PayoutRow) => {
    const set = (kind: string) => () => {
      setAction({ row, kind });
      setReason('');
      setReference('');
      setActionError(null);
    };
    if (row.payout_status === 'requested') return <button className="btn small" onClick={set('review')}>İncelemeye al</button>;
    if (row.payout_status === 'under_review') return <button className="btn small primary" onClick={set('approve')}>Onayla</button>;
    if (row.payout_status === 'approved') return <button className="btn small primary" onClick={set('processing')}>İşleme al</button>;
    if (row.payout_status === 'processing') return <button className="btn small primary" onClick={set('paid')}>Ödendi işaretle</button>;
    return null;
  };

  return (
    <Card
      title="Ödeme talepleri"
      subtitle="Ödendi işaretlemek için sağlayıcı referansı zorunludur; butona basmak tek başına ödeme değildir."
      padded={false}
      actions={
        <select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
          <option value="open">Açık</option>
          <option value="all">Tümü</option>
          {Object.entries(PAYOUT_STATUS).map(([value, meta]) => (
            <option key={value} value={value}>{meta.label}</option>
          ))}
        </select>
      }
    >
      {notice && <div className="alert success" style={{ margin: 16 }}>{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Ödeme talebi yok" hint="Bu durumda açık talep bulunmuyor." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Tutar</th>
                  <th>Yöntem</th>
                  <th>Hesap</th>
                  <th>Durum</th>
                  <th>Talep</th>
                  <th>Referans</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.agency_name}<div className="muted small">{row.country_code}</div></td>
                    <td><strong>{amount(row.amount_minor, row.currency_code)}</strong></td>
                    <td>{row.payout_method}</td>
                    <td>{row.account_holder_name}</td>
                    <td><Status map={PAYOUT_STATUS} value={row.payout_status} /></td>
                    <td>{formatDateTime(row.requested_at)}</td>
                    <td>{row.payout_reference ?? '—'}</td>
                    <td>
                      <div className="inline-actions">
                        {actionsFor(row)}
                        {!['paid', 'rejected', 'failed', 'cancelled'].includes(row.payout_status) && (
                          <>
                            <button className="btn small danger" onClick={() => { setAction({ row, kind: 'reject' }); setReason(''); setReference(''); setActionError(null); }}>
                              Reddet
                            </button>
                            <button className="btn small" onClick={() => { setAction({ row, kind: 'fail' }); setReason(''); setReference(''); setActionError(null); }}>
                              Başarısız
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}

      <Modal
        open={action !== null}
        title={
          action
            ? {
                review: 'İncelemeye al',
                approve: 'Ödemeyi onayla',
                processing: 'İşleme al',
                paid: 'Ödendi olarak işaretle',
                reject: 'Ödemeyi reddet',
                fail: 'Ödemeyi başarısız işaretle',
              }[action.kind] ?? 'Ödeme işlemi'
            : ''
        }
        subtitle={action ? `${action.row.agency_name} · ${amount(action.row.amount_minor, action.row.currency_code)}` : undefined}
        onClose={() => setAction(null)}
      >
        {action?.kind === 'paid' && (
          <InfoBanner title="Doğrulama gerekli" tone="warning">
            Yalnızca sağlayıcı veya doğrulanmış manuel transfer referansı girdiğinizde kayıt ödendi olur.
            Referanssız işlem sunucu tarafından reddedilir.
          </InfoBanner>
        )}
        <Field label="Sağlayıcı / transfer referansı" required={action?.kind === 'paid'}>
          <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="örn. TRX-2026-000123" />
        </Field>
        <Field label="Gerekçe" required={action?.kind === 'reject' || action?.kind === 'fail'}>
          <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setAction(null)}>Vazgeç</button>
          <button className="btn primary" disabled={busy} onClick={apply}>
            {busy ? 'Uygulanıyor…' : 'Onayla'}
          </button>
        </div>
      </Modal>
    </Card>
  );
}

function ProfilesTab() {
  const [status, setStatus] = useState('pending');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: PayoutProfileRow; kind: 'verified' | 'rejected' | 'expired' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const limit = 50;
  const { data, loading, error, reload } = useAsync<{ rows: PayoutProfileRow[]; total: number }>(
    () => rpc('admin_agency_payout_profiles', { p_status: status, p_limit: limit, p_offset: offset }),
    [status, offset],
  );

  async function apply() {
    if (!action) return;
    if (action.kind === 'rejected' && reason.trim().length < 3) {
      setActionError('Reddetmek için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_verify_payout_profile', {
        p_id: action.row.id,
        p_status: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice('Ödeme profili güncellendi.');
      setAction(null);
      setReason('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Ödeme profilleri"
      subtitle="Yalnızca doğrulanmış hesaplara ödeme yapılabilir. Ham banka/kart bilgisi saklanmaz."
      padded={false}
      actions={
        <select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
          <option value="pending">Bekleyen</option>
          <option value="verified">Doğrulanmış</option>
          <option value="rejected">Reddedilmiş</option>
          <option value="expired">Süresi dolmuş</option>
          <option value="all">Tümü</option>
        </select>
      }
    >
      {notice && <div className="alert success" style={{ margin: 16 }}>{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Profil yok" hint="Bu durumda ödeme profili bulunmuyor." />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Ülke</th>
                  <th>Yöntem</th>
                  <th>Hesap sahibi</th>
                  <th>Banka</th>
                  <th>Referans</th>
                  <th>Para birimi</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.agency_name}</td>
                    <td>{row.country_code}</td>
                    <td>{row.payout_method}</td>
                    <td>{row.account_holder_name}</td>
                    <td>{row.bank_name ?? '—'}</td>
                    <td>{row.provider_reference ?? '—'}</td>
                    <td>{row.currency_code}</td>
                    <td><Status map={PROFILE_STATUS} value={row.verification_status} /></td>
                    <td>
                      <div className="inline-actions">
                        {row.verification_status !== 'verified' && (
                          <button className="btn small primary" onClick={() => { setAction({ row, kind: 'verified' }); setReason(''); setActionError(null); }}>
                            Doğrula
                          </button>
                        )}
                        {row.verification_status !== 'rejected' && (
                          <button className="btn small danger" onClick={() => { setAction({ row, kind: 'rejected' }); setReason(''); setActionError(null); }}>
                            Reddet
                          </button>
                        )}
                        {row.verification_status !== 'expired' && (
                          <button className="btn small" onClick={() => { setAction({ row, kind: 'expired' }); setReason(''); setActionError(null); }}>
                            Süresi doldu
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}

      <Modal
        open={action !== null}
        title={action?.kind === 'verified' ? 'Ödeme profilini doğrula' : action?.kind === 'rejected' ? 'Ödeme profilini reddet' : 'Profili süresi dolmuş işaretle'}
        subtitle={action ? `${action.row.agency_name} · ${action.row.account_holder_name}` : undefined}
        onClose={() => setAction(null)}
      >
        <Field label="Gerekçe" required={action?.kind === 'rejected'}>
          <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setAction(null)}>Vazgeç</button>
          <button className="btn primary" disabled={busy} onClick={apply}>
            {busy ? 'Kaydediliyor…' : 'Onayla'}
          </button>
        </div>
      </Modal>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Fraud                                                              */
/* ------------------------------------------------------------------ */

function FraudTab() {
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: FraudRow; kind: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const limit = 50;
  const { data, loading, error, reload } = useAsync<{ rows: FraudRow[] }>(
    () => rpc('admin_agency_fraud', { p_limit: limit, p_offset: offset }),
    [offset],
  );

  async function apply() {
    if (!action) return;
    if (action.kind === 'confirmed' && reason.trim().length < 3) {
      setActionError('Sahteciliği doğrulamak için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_flag_attribution', {
        p_attribution_id: action.row.attribution_id,
        p_fraud_status: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice(
        action.kind === 'confirmed'
          ? 'Atıf reddedildi ve ilgili komisyonlar beklemeye alındı.'
          : 'Atıf inceleme durumu güncellendi.',
      );
      setAction(null);
      setReason('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Sahtecilik sinyalleri"
      subtitle="Riskli atıflar; doğrulanan sahtecilik komisyonları beklemeye alır."
      padded={false}
    >
      {notice && <div className="alert success" style={{ margin: 16 }}>{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Sinyal yok" hint="İnceleme bekleyen atıf bulunmuyor." />}
      {data && data.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ajans</th>
                <th>Kullanıcı</th>
                <th>Ülke</th>
                <th>Risk</th>
                <th>Olay</th>
                <th>Niteliğe ulaştı</th>
                <th>Komisyon</th>
                <th>Durum</th>
                <th>Tarih</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.attribution_id}>
                  <td>{row.agency_name}</td>
                  <td>{row.username}</td>
                  <td>{row.country_code ?? '—'}</td>
                  <td><Badge tone={row.risk_score >= 70 ? 'red' : 'amber'}>{row.risk_score}</Badge></td>
                  <td>{row.event_count}</td>
                  <td>{row.qualified ? <Badge tone="green">Evet</Badge> : <Badge tone="gray">Hayır</Badge>}</td>
                  <td>{amount(row.commission_minor, row.currency_code)}</td>
                  <td><Status map={FRAUD_STATUS} value={row.fraud_status} /></td>
                  <td>{formatDateTime(row.attributed_at)}</td>
                  <td>
                    <div className="inline-actions">
                      <button className="btn small" onClick={() => { setAction({ row, kind: 'review' }); setReason(''); setActionError(null); }}>
                        İncele
                      </button>
                      <button className="btn small danger" onClick={() => { setAction({ row, kind: 'confirmed' }); setReason(''); setActionError(null); }}>
                        Doğrula
                      </button>
                      <button className="btn small" onClick={() => { setAction({ row, kind: 'dismissed' }); setReason(''); setActionError(null); }}>
                        Kapat
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={action !== null}
        title={action?.kind === 'confirmed' ? 'Sahteciliği doğrula' : action?.kind === 'review' ? 'İnceleme başlat' : 'Sinyali kapat'}
        subtitle={action ? `${action.row.agency_name} · ${action.row.username}` : undefined}
        onClose={() => setAction(null)}
      >
        <Field label="Gerekçe" required={action?.kind === 'confirmed'}>
          <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setAction(null)}>Vazgeç</button>
          <button className="btn primary" disabled={busy} onClick={apply}>
            {busy ? 'Kaydediliyor…' : 'Onayla'}
          </button>
        </div>
      </Modal>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Report                                                             */
/* ------------------------------------------------------------------ */

function ReportTab() {
  const [from, setFrom] = useState(isoDateInput(-30));
  const [to, setTo] = useState(isoDateInput(0));
  const { data, loading, error, reload } = useAsync<ReportData>(
    () => rpc('admin_agency_report', { p_from: from, p_to: to }),
    [from, to],
  );

  const totals = useMemo(() => {
    if (!data) return { referrals: 0, qualified: 0 };
    return data.daily.reduce(
      (acc, row) => ({ referrals: acc.referrals + row.referrals, qualified: acc.qualified + row.qualified }),
      { referrals: 0, qualified: 0 },
    );
  }, [data]);

  return (
    <div className="stack">
      <Card
        title="Rapor aralığı"
        subtitle="Tüm sonuçlar sunucu tarafında hesaplanır; para birimleri ayrı raporlanır."
        actions={
          <button
            className="btn"
            disabled={!data}
            onClick={() =>
              data &&
              downloadCsv(
                `ajans-raporu-${from}_${to}.csv`,
                ['Tarih', 'Atıf', 'Niteliğe ulaşan', 'Komisyon (USD minor)'],
                data.daily.map((row) => [row.date, row.referrals, row.qualified, row.commission_minor]),
              )
            }
          >
            Günlük CSV indir
          </button>
        }
      >
        <div className="form-grid two">
          <Field label="Başlangıç"><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
          <Field label="Bitiş"><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        </div>
        {from > to && <div className="alert error">Başlangıç tarihi bitişten sonra olamaz.</div>}
        <button className="btn primary" onClick={reload} disabled={from > to}>Raporu getir</button>
      </Card>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && (
        <>
          <div className="stats-grid">
            <Stat label="Atıf" value={formatNumber(totals.referrals)} hint="Aralıkta atfedilen" />
            <Stat label="Niteliğe ulaşan" value={formatNumber(totals.qualified)} tone="positive" hint="Komisyon doğuran olay" />
            <Stat label="Ülke" value={formatNumber(data.countries.length)} hint="Atıf olan ülke" />
          </div>

          <div className="detail-grid">
            <Card title="Ülke kırılımı" padded={false}>
              {data.countries.length === 0 ? <Empty /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Ülke</th><th>Ajans</th><th>Atıf</th><th>Niteliğe ulaşan</th></tr></thead>
                    <tbody>
                      {data.countries.map((row) => (
                        <tr key={row.country_code}>
                          <td>{row.country_code}</td>
                          <td>{formatNumber(row.agencies)}</td>
                          <td>{formatNumber(row.referrals)}</td>
                          <td>{formatNumber(row.qualified)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Para birimi bakiyeleri" padded={false}>
              {data.currencies.length === 0 ? <Empty /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Para birimi</th><th>Bekleyen</th><th>Kullanılabilir</th><th>Beklemede</th></tr></thead>
                    <tbody>
                      {data.currencies.map((row) => (
                        <tr key={row.currency_code}>
                          <td><strong>{row.currency_code}</strong></td>
                          <td>{amount(row.pending_minor, row.currency_code)}</td>
                          <td>{amount(row.available_minor, row.currency_code)}</td>
                          <td>{amount(row.on_hold_minor, row.currency_code)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div className="detail-grid">
            <Card title="En yüksek komisyonlu ajanslar" padded={false}>
              {data.top_agencies.length === 0 ? <Empty /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Ajans</th><th>Komisyon</th></tr></thead>
                    <tbody>
                      {data.top_agencies.map((row) => (
                        <tr key={`${row.agency_id}-${row.currency_code}`}>
                          <td>{row.agency_name}</td>
                          <td>{amount(row.commission_minor, row.currency_code)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Ödemeler" padded={false}>
              {data.payouts.length === 0 ? <Empty /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Para birimi</th><th>Talep</th><th>Toplam</th><th>Ödenen</th></tr></thead>
                    <tbody>
                      {data.payouts.map((row) => (
                        <tr key={row.currency_code}>
                          <td><strong>{row.currency_code}</strong></td>
                          <td>{formatNumber(row.count)}</td>
                          <td>{amount(row.total_minor, row.currency_code)}</td>
                          <td>{formatNumber(row.paid_count)} · {amount(row.paid_minor, row.currency_code)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card title="Günlük" padded={false}>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Tarih</th><th>Atıf</th><th>Niteliğe ulaşan</th><th>Komisyon (USD)</th></tr></thead>
                <tbody>
                  {data.daily.map((row) => (
                    <tr key={row.date}>
                      <td>{row.date}</td>
                      <td>{formatNumber(row.referrals)}</td>
                      <td>{formatNumber(row.qualified)}</td>
                      <td>{amount(row.commission_minor, row.currency_code)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audit                                                              */
/* ------------------------------------------------------------------ */

function AuditTab() {
  const [agencyId, setAgencyId] = useState('');
  const debounced = useDebouncedValue(agencyId);
  const [offset, setOffset] = useState(0);
  const limit = 100;
  const { data, loading, error, reload } = useAsync<{ rows: AuditRow[]; total: number }>(
    () =>
      rpc('admin_agency_audit', {
        p_agency_id: /^[0-9a-f-]{36}$/i.test(debounced.trim()) ? debounced.trim() : null,
        p_limit: limit,
        p_offset: offset,
      }),
    [debounced, offset],
  );

  return (
    <Card
      title="Denetim kaydı"
      subtitle="Tüm ajans işlemleri sunucuda kaydedilir. Filtrelemek için ajans UUID girin."
      padded={false}
      actions={
        <input
          placeholder="Ajans UUID (isteğe bağlı)"
          value={agencyId}
          onChange={(event) => { setAgencyId(event.target.value); setOffset(0); }}
        />
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && data.rows.length === 0 && <Empty title="Kayıt yok" />}
      {data && data.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tarih</th><th>Ajans</th><th>İşlem</th><th>Varlık</th><th>Aktör</th><th>Gerekçe</th><th>Detay</th></tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.agency_id ? short(row.agency_id) : '—'}</td>
                    <td>{row.action}</td>
                    <td>{row.entity}{row.entity_id ? ` · ${short(row.entity_id)}` : ''}</td>
                    <td>{row.actor_id ? short(row.actor_id) : 'sistem'}</td>
                    <td className="wrap-cell">{row.reason ?? '—'}</td>
                    <td>
                      {Boolean(row.before || row.after) && (
                        <details>
                          <summary className="muted small">Göster</summary>
                          <pre className="json small">{JSON.stringify({ before: row.before, after: row.after }, null, 2)}</pre>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
    </Card>
  );
}

function short(id: string) {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

function SettingsTab() {
  const { data, loading, error, reload } = useAsync<AgencySettings>(
    () => rpc<AgencySettings>('admin_agency_settings'),
    [],
  );
  const [form, setForm] = useState<{
    default_currency: string;
    min_payout: string;
    attribution_model: string;
    attribution_window_days: string;
    exclusivity_default: boolean;
    payout_provider: string;
    verification_countries: string;
    applications_open: boolean;
    commission_hold_days: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [rateBase, setRateBase] = useState('USD');
  const [rateQuote, setRateQuote] = useState('TRY');
  const [rateMicros, setRateMicros] = useState('');
  const [rateBusy, setRateBusy] = useState(false);
  const [rateNotice, setRateNotice] = useState<string | null>(null);

  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastNotice, setBroadcastNotice] = useState<string | null>(null);

  const current = data && !form
    ? {
        default_currency: data.default_currency,
        min_payout: String(data.min_payout_minor),
        attribution_model: data.attribution_model,
        attribution_window_days: String(data.attribution_window_days),
        exclusivity_default: data.exclusivity_default,
        payout_provider: data.payout_provider ?? '',
        verification_countries: (data.verification_required_countries ?? []).join(', '),
        applications_open: data.applications_open ?? true,
        commission_hold_days: String(data.commission_hold_days ?? 14),
      }
    : null;
  const model = form ?? current;

  async function save() {
    if (!model) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_agency_settings', {
        p_patch: {
          default_currency: model.default_currency.trim().toUpperCase(),
          min_payout_minor: model.min_payout.trim(),
          attribution_model: model.attribution_model,
          attribution_window_days: model.attribution_window_days.trim(),
          exclusivity_default: model.exclusivity_default,
          payout_provider: model.payout_provider.trim() || null,
          verification_required_countries: model.verification_countries
            .split(',')
            .map((value) => value.trim().toUpperCase())
            .filter(Boolean),
          applications_open: model.applications_open,
          commission_hold_days: model.commission_hold_days.trim(),
        },
      });
      setNotice('Global ajans ayarları kaydedildi.');
      setForm(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function setRate() {
    const micros = Number(rateMicros);
    if (!Number.isFinite(micros) || micros <= 0) {
      setRateNotice('Kur mikro değeri pozitif bir sayı olmalıdır.');
      return;
    }
    setRateBusy(true);
    setRateNotice(null);
    try {
      await rpc('admin_set_exchange_rate', {
        p_base: rateBase.trim().toUpperCase(),
        p_quote: rateQuote.trim().toUpperCase(),
        p_rate_micros: Math.round(micros),
        p_source: 'admin_manual',
      });
      setRateNotice(`1 ${rateBase.toUpperCase()} = ${(micros / 1_000_000).toFixed(6)} ${rateQuote.toUpperCase()} kaydedildi.`);
      setRateMicros('');
    } catch (caught) {
      setRateNotice(friendlyError(caught));
    } finally {
      setRateBusy(false);
    }
  }

  async function sendBroadcast() {
    const title = broadcastTitle.trim();
    const body = broadcastBody.trim();
    if (title.length < 2 || body.length < 2) {
      setBroadcastNotice('Başlık ve mesaj en az 2 karakter olmalıdır.');
      return;
    }
    if (!window.confirm('Bu duyuru tüm aktif ajans üyelerine gönderilecek. Devam edilsin mi?')) {
      return;
    }
    setBroadcastBusy(true);
    setBroadcastNotice(null);
    try {
      const result = await rpc<{ sent?: number; agencies?: number }>('admin_agency_broadcast', {
        p_title: title,
        p_body: body,
      });
      setBroadcastNotice(
        `Duyuru ${Number(result?.sent ?? 0)} üyeye (${Number(result?.agencies ?? 0)} ajans) gönderildi.`
      );
      setBroadcastTitle('');
      setBroadcastBody('');
    } catch (caught) {
      setBroadcastNotice(friendlyError(caught));
    } finally {
      setBroadcastBusy(false);
    }
  }

  return (
    <div className="stack">
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {model && (
        <Card title="Global ayarlar" subtitle="Tüm ajanslar için geçerlidir; yalnızca yetkili yöneticiler değiştirebilir.">
          {notice && <div className="alert success">{notice}</div>}
          <div className="form-grid two">
            <Field label="Varsayılan para birimi" hint="ISO 4217">
              <input
                value={model.default_currency}
                maxLength={3}
                onChange={(event) =>
                  setForm({ ...model, default_currency: event.target.value })
                }
              />
            </Field>
            <Field label="Minimum ödeme (minor)" hint="Örn. 5000 = 50.00">
              <input
                type="number"
                value={model.min_payout}
                onChange={(event) => setForm({ ...model, min_payout: event.target.value })}
              />
            </Field>
            <Field label="Atıf modeli">
              <select
                value={model.attribution_model}
                onChange={(event) => setForm({ ...model, attribution_model: event.target.value })}
              >
                <option value="first_touch">İlk temas</option>
                <option value="last_touch">Son temas</option>
              </select>
            </Field>
            <Field label="Atıf penceresi (gün)" hint="1-365">
              <input
                type="number"
                min="1"
                max="365"
                value={model.attribution_window_days}
                onChange={(event) => setForm({ ...model, attribution_window_days: event.target.value })}
              />
            </Field>
            <Field label="Varsayılan münhasırlık">
              <select
                value={model.exclusivity_default ? 'true' : 'false'}
                onChange={(event) => setForm({ ...model, exclusivity_default: event.target.value === 'true' })}
              >
                <option value="false">Kapalı</option>
                <option value="true">Açık</option>
              </select>
            </Field>
            <Field label="Ödeme sağlayıcısı" hint="Boş bırakılırsa yalnızca manuel doğrulanmış transfer.">
              <input
                value={model.payout_provider}
                onChange={(event) => setForm({ ...model, payout_provider: event.target.value })}
                placeholder="örn. manual"
              />
            </Field>
            <Field label="Doğrulama zorunlu ülkeler" hint="Virgülle ayrılmış ISO ülke kodları">
              <input
                value={model.verification_countries}
                onChange={(event) => setForm({ ...model, verification_countries: event.target.value })}
              />
            </Field>
            <Field label="Ajans başvuruları" hint="Kapalıyken yeni başvurular ve taslak gönderimi engellenir.">
              <select
                value={model.applications_open ? 'true' : 'false'}
                onChange={(event) => setForm({ ...model, applications_open: event.target.value === 'true' })}
              >
                <option value="true">Açık</option>
                <option value="false">Kapalı</option>
              </select>
            </Field>
            <Field label="Komisyon bekleme süresi (gün)" hint="Onaylanan komisyonlar bu süre sonunda kullanılabilir olur (0-180).">
              <input
                type="number"
                min="0"
                max="180"
                value={model.commission_hold_days}
                onChange={(event) => setForm({ ...model, commission_hold_days: event.target.value })}
              />
            </Field>
          </div>
          {actionError && <div className="alert error">{actionError}</div>}
          <button className="btn primary" disabled={busy} onClick={save}>
            {busy ? 'Kaydediliyor…' : 'Ayarları kaydet'}
          </button>
        </Card>
      )}

      <Card title="Döviz kuru kaydı" subtitle="Kur kayıtları geçmiş hesapları değiştirmez; yeni işlemler için kullanılır.">
        {rateNotice && <div className="alert success">{rateNotice}</div>}
        <div className="form-grid two">
          <Field label="Baz para birimi"><input value={rateBase} maxLength={3} onChange={(event) => setRateBase(event.target.value)} /></Field>
          <Field label="Karşıt para birimi"><input value={rateQuote} maxLength={3} onChange={(event) => setRateQuote(event.target.value)} /></Field>
          <Field label="Kur (mikro)" hint="1 baz = değer / 1.000.000 karşıt. Örn. 1 USD = 34.5 TRY için 34500000.">
            <input type="number" value={rateMicros} onChange={(event) => setRateMicros(event.target.value)} />
          </Field>
        </div>
        <button className="btn" disabled={rateBusy} onClick={setRate}>
          {rateBusy ? 'Kaydediliyor…' : 'Kuru kaydet'}
        </button>
      </Card>

      <Card title="Ajanslara duyuru" subtitle="Tüm aktif ajans üyelerine bildirim gönderir; her üye kendi dilinde görür.">
        {broadcastNotice && <div className="alert success">{broadcastNotice}</div>}
        <div className="form-grid">
          <Field label="Başlık" hint="En fazla 120 karakter">
            <input
              value={broadcastTitle}
              maxLength={120}
              onChange={(event) => setBroadcastTitle(event.target.value)}
              placeholder="Örn. Ödeme takvimi güncellendi"
            />
          </Field>
          <Field label="Mesaj" hint="En fazla 2000 karakter">
            <textarea
              value={broadcastBody}
              maxLength={2000}
              rows={4}
              onChange={(event) => setBroadcastBody(event.target.value)}
            />
          </Field>
        </div>
        <button
          className="btn primary"
          disabled={broadcastBusy || !broadcastTitle.trim() || !broadcastBody.trim()}
          onClick={sendBroadcast}
        >
          {broadcastBusy ? 'Gönderiliyor…' : 'Duyuruyu gönder'}
        </button>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export function Agencies() {
  const { hasPermission } = useAuth();
  const tabs = useMemo(() => {
    const list: { id: AgencyTab; label: string; allowed: boolean }[] = [
      { id: 'overview', label: 'Genel Bakış', allowed: hasPermission('agencies.view') },
      { id: 'applications', label: 'Başvurular', allowed: hasPermission('agencies.view') },
      { id: 'webApplications', label: 'Web Başvuruları', allowed: hasPermission('agencies.view') },
      { id: 'agencies', label: 'Ajanslar', allowed: hasPermission('agencies.view') },
      { id: 'plans', label: 'Komisyon Planları', allowed: hasPermission('agencies.view') },
      { id: 'ledger', label: 'Komisyon Defteri', allowed: hasPermission('agencies.finance') },
      { id: 'payouts', label: 'Ödemeler', allowed: hasPermission('agencies.payouts.manage') },
      { id: 'profiles', label: 'Ödeme Profilleri', allowed: hasPermission('agencies.payouts.manage') },
      { id: 'fraud', label: 'Sahtecilik', allowed: hasPermission('agencies.fraud') },
      { id: 'report', label: 'Raporlar', allowed: hasPermission('agencies.finance') },
      { id: 'audit', label: 'Denetim', allowed: hasPermission('agencies.audit.view') },
      { id: 'settings', label: 'Ayarlar', allowed: hasPermission('agencies.settings') },
    ];
    return list.filter((item) => item.allowed);
  }, [hasPermission]);
  const tabIds = useMemo(() => tabs.map((item) => item.id), [tabs]);
  const defaultTab: AgencyTab = tabs[0]?.id ?? 'overview';
  const [active, setTab] = useTabParam<AgencyTab>(tabIds, defaultTab);
  const [refreshKey, setRefreshKey] = useState(0);
  const [openApplication, setOpenApplication] = useState<string | null>(null);
  const changed = () => setRefreshKey((value) => value + 1);

  return (
    <>
      <PageHeader
        title="Ajans Programı"
        subtitle="Kullanıcı kazanımı ve içerik üreticisi yönetimi; komisyonlar sunucuda hesaplanır ve değiştirilemez deftere yazılır."
      />
      <Tabs
        tabs={tabs.map((item) => ({ id: item.id, label: item.label }))}
        active={active}
        onChange={(id) => setTab(id)}
      />
      <div key={`${active}-${refreshKey}`}>
        {active === 'overview' && <OverviewTab onOpenApplication={setOpenApplication} />}
        {active === 'applications' && <ApplicationsTab onChanged={changed} />}
        {active === 'webApplications' && <PartnerApplicationsTab />}
        {active === 'agencies' && <AgenciesTab onChanged={changed} />}
        {active === 'plans' && <PlansTab />}
        {active === 'ledger' && <LedgerTab />}
        {active === 'payouts' && <PayoutsTab />}
        {active === 'profiles' && <ProfilesTab />}
        {active === 'fraud' && <FraudTab />}
        {active === 'report' && <ReportTab />}
        {active === 'audit' && <AuditTab />}
        {active === 'settings' && <SettingsTab />}
      </div>
      {openApplication && (
        <ApplicationModal
          id={openApplication}
          onClose={() => setOpenApplication(null)}
          onChanged={changed}
        />
      )}
    </>
  );
}
