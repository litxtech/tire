import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminFunctionInvoke, adminErrorMessage } from '../api';
import { adminInfoDocUrls } from '../infoRequests';
import { fmtDateTime } from '../format';
import type { Tone } from '../labels';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  Pager,
  SectionCard,
  Sheet,
  StatusBadge,
} from '../ui';
import { RowCard, TextBox } from './common';

const LIMIT = 20;

const PROGRAM_LABELS: Record<string, string> = {
  agency: 'Ajans',
  acquisition_agency: 'Kullanıcı Kazanım',
  creator_agency: 'İçerik Üretici Ajansı',
  creator: 'İçerik Üretici',
  country_manager: 'Ülke Müdürü',
  investor: 'Yatırımcı / Stratejik Ortak',
};

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tümü' },
  { value: 'submitted', label: 'Gönderildi' },
  { value: 'under_review', label: 'İnceleniyor' },
  { value: 'info_requested', label: 'Bilgi İstendi' },
  { value: 'approved', label: 'Onaylandı' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'withdrawn', label: 'Geri Çekildi' },
];

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  submitted: { label: 'Gönderildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'accent' },
  info_requested: { label: 'Bilgi İstendi', tone: 'neutral' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  withdrawn: { label: 'Geri Çekildi', tone: 'neutral' },
};

function statusMeta(value: string) {
  return STATUS_META[value] ?? { label: value, tone: 'neutral' as Tone };
}

interface ApplicationDocument {
  path?: string;
  name?: string;
  mime_type?: string;
  size_bytes?: number;
  kind?: string;
}

interface PartnerApplicationRow {
  id: string;
  reference: string;
  program: string;
  status: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  agency_title: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  telegram: string | null;
  country_code: string;
  city: string;
  company_name: string | null;
  qa_adult_chat: string | null;
  qa_hours_per_day: number | string | null;
  qa_previous_video_chat: boolean | null;
  agency_id: string | null;
  owner_user_id: string | null;
  credentials_issued_at: string | null;
  document_count?: number;
  created_at: string;
  reviewed_at: string | null;
}

interface PartnerApplicationDetail extends PartnerApplicationRow {
  agency_model: string | null;
  preferred_language: string;
  address_line: string | null;
  legal_name: string | null;
  business_type: string | null;
  registration_number: string | null;
  tax_id: string | null;
  website_url: string | null;
  social_links: Record<string, unknown> | null;
  experience: string | null;
  creator_count: number | null;
  audience_size: string | null;
  operating_countries: string[] | null;
  payout_method: string | null;
  payout_country: string | null;
  bank_name: string | null;
  motivation: string | null;
  documents: ApplicationDocument[] | null;
  consent_terms: boolean;
  terms_accepted_at: string | null;
  consent_privacy: boolean;
  privacy_accepted_at: string | null;
  consent_marketing: boolean;
  source_page: string | null;
  review_note: string | null;
  owner: {
    user_id: string;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    country_code: string | null;
    email: string | null;
  } | null;
  agency: {
    id: string;
    name: string;
    slug: string | null;
    status: string | null;
    verification_status: string | null;
    country_code: string | null;
    agency_user_id: string | null;
  } | null;
  events: { id: string; event_type: string; actor_email: string | null; note: string | null; created_at: string }[];
  emails: { id: string; kind: string; recipient: string; subject: string; status: string; created_at: string }[];
}

interface ProvisionResult {
  ok: boolean;
  mode?: string;
  error?: string;
  username?: string | null;
  login_email?: string | null;
  password?: string | null;
  synthetic_email?: boolean;
  email_queued?: boolean;
  portal_url?: string | null;
  already_provisioned?: boolean;
}

const DOCUMENT_BUCKET = 'partner-application-documents';
const PORTAL_URL = 'https://agency.sigochat.com/login';

// Ajans ailesi başvuruları onaylandığında panel hesabı da açılır.
const AGENCY_PROGRAMS = new Set(['agency', 'acquisition_agency', 'creator_agency']);

const PHOTO_KIND_LABELS: Record<string, string> = {
  selfie: 'Selfie',
  full_body: 'Boydan',
  other: 'Ek fotoğraf',
  document: 'Belge',
};

const QA_ADULT_LABELS: Record<string, string> = {
  yes: 'Evet, +18 sohbet ederim',
  no: 'Hayır',
  partial: 'Kısmen',
};

interface Paged<T> {
  items: T[];
  total: number;
}

export function PartnerApplicationsTab({
  onOpenApplication,
}: {
  onOpenApplication: (id: string) => void;
}) {
  const [status, setStatus] = useState('all');
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () =>
      adminRpc<Paged<PartnerApplicationRow>>('admin_partner_applications', {
        // The RPC filters on status::text, so the "Tümü" chip must be sent as null.
        p_status: status === 'all' ? null : status,
        p_program: null,
        p_search: null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      <ChipBar
        options={STATUS_OPTIONS}
        value={status}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.items.length === 0 ? (
        <EmptyBlock title="Başvuru yok" hint="Bu filtrelerle eşleşen web başvurusu bulunmuyor." />
      ) : null}
      {query.data?.items.map((row) => {
        const meta = statusMeta(row.status);
        return (
          <RowCard
            key={row.id}
            title={row.agency_title ? `${row.full_name} — ${row.agency_title}` : row.full_name}
            subtitle={`${PROGRAM_LABELS[row.program] || row.program} · ${row.country_code} · ${fmtDateTime(row.created_at)}`}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
            footer={
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {row.reference} · {row.whatsapp ? `WA ${row.whatsapp}` : row.telegram ? `TG ${row.telegram}` : row.email || '—'}
                  {row.document_count ? ` · ${row.document_count} fotoğraf` : ''}
                </AppText>
                {row.credentials_issued_at ? <StatusBadge label="Hesap açık" tone="accent" /> : null}
              </View>
            }
            onPress={() => onOpenApplication(row.id)}
          />
        );
      })}
      {query.data ? (
        <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
      ) : null}
      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
    </ScrollView>
  );
}

export function PartnerApplicationSheet({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const canReview = has('agencies.applications.review');
  const load = useCallback(
    () => adminRpc<PartnerApplicationDetail>('admin_partner_application_detail', { p_id: id }),
    [id]
  );
  const query = useAdminQuery(load);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [credentials, setCredentials] = useState<ProvisionResult | null>(null);
  const [useSynthetic, setUseSynthetic] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const data = query.data;
  const pending =
    data?.status === 'submitted' || data?.status === 'under_review' || data?.status === 'info_requested';
  const isAgencyApplication = Boolean(data && AGENCY_PROGRAMS.has(data.program));

  // Başvuru fotoğrafları kovadan imzalı bağlantıyla okunur (600 sn, önbellekli).
  const photoPaths = (data?.documents || []).map((doc) => doc.path || '').filter(Boolean).join('|');
  useEffect(() => {
    let alive = true;
    const paths = photoPaths ? photoPaths.split('|') : [];
    if (!paths.length) {
      setPhotoUrls({});
      return;
    }
    void adminInfoDocUrls(paths, DOCUMENT_BUCKET).then((urls) => {
      if (alive) setPhotoUrls(urls);
    });
    return () => {
      alive = false;
    };
  }, [photoPaths]);

  const copy = async (key: string, value: string | null | undefined) => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setCopied(key);
    setTimeout(() => setCopied((current) => (current === key ? null : current)), 1500);
  };

  const doAction = async (actionType: string) => {
    if (actionType === 'reject' && note.trim().length < 3) {
      setError('Ret kararı için kısa bir gerekçe yaz (en az 3 karakter).');
      return;
    }
    setBusy(actionType);
    setError(null);
    try {
      await adminRpc('admin_partner_application_action', {
        p_id: id,
        p_action: actionType,
        p_note: note.trim() || null,
        p_email_subject: null,
        p_email_body: null,
      });
      setNotice(
        actionType === 'approve'
          ? 'Başvuru onaylandı.'
          : actionType === 'reject'
            ? 'Başvuru reddedildi.'
            : actionType === 'request_info'
              ? 'Bilgi talebi gönderildi.'
              : 'İşlem kaydedildi.'
      );
      setNote('');
      query.reload();
      onChanged();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  // Onay + hesap açma tek işlem: prepare → createUser → commit.
  const provision = async () => {
    setBusy('provision');
    setError(null);
    try {
      const result = await adminFunctionInvoke<ProvisionResult>('partner-agency-provision', {
        application_id: id,
        use_synthetic_email: useSynthetic,
      });
      if (!result?.ok) throw new Error(result?.error || 'provision_failed');
      setCredentials(result);
      setNotice(
        result.already_provisioned
          ? 'Ajans hesabı zaten açık; giriş bilgilerini aşağıdan kopyalayabilirsin.'
          : 'Ajans hesabı açıldı. Şifreyi WhatsApp veya Telegram üzerinden ilet.'
      );
      query.reload();
      onChanged();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const handoffText = credentials
    ? [
        `Merhaba ${data?.agency_title || data?.full_name || ''}! Sigo ajans başvurun onaylandı.`,
        '',
        `Ajans paneli: ${credentials.portal_url || PORTAL_URL}`,
        `E-posta: ${credentials.login_email || ''}`,
        credentials.password ? `Geçici şifre: ${credentials.password}` : '',
        '',
        'İlk girişte yeni şifreni belirlemen istenecek.',
        '',
        'Sigo Ekibi',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return (
    <Sheet
      visible
      title="Web başvurusu"
      subtitle={data ? `${data.reference} · ${data.full_name}` : undefined}
      onClose={onClose}
    >
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {notice ? (
        <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="small" color={colors.success}>
            {notice}
          </AppText>
        </View>
      ) : null}
      {data ? (
        <>
          <SectionCard title="Başvuru bilgileri">
            <KeyValueList
              rows={[
                { label: 'Referans', value: data.reference },
                {
                  label: 'Program',
                  value: PROGRAM_LABELS[data.program] || data.program,
                },
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={statusMeta(data.status).label}
                      tone={statusMeta(data.status).tone}
                    />
                  ),
                },
                { label: 'İsim', value: data.full_name },
                { label: 'Ajans adı', value: data.agency_title || '—' },
                { label: 'WhatsApp', value: data.whatsapp || '—' },
                { label: 'Telegram', value: data.telegram || '—' },
                { label: 'Email', value: data.email || '—' },
                { label: 'Telefon', value: data.phone || '—' },
                { label: 'Dil', value: data.preferred_language },
                { label: 'Ülke', value: data.country_code },
                { label: 'Şehir', value: data.city },
                { label: 'Şirket', value: data.company_name || '—' },
                { label: 'Ticari unvan', value: data.legal_name || '—' },
                { label: 'İş tipi', value: data.business_type || '—' },
                { label: 'Website', value: data.website_url || '—' },
                { label: 'Ajans modeli', value: data.agency_model || '—' },
                { label: 'Deneyim', value: data.experience || '—' },
                { label: 'Motivasyon', value: data.motivation || '—' },
                {
                  label: 'Faaliyet ülkeleri',
                  value: data.operating_countries?.join(', ') || '—',
                },
                { label: 'Ödeme yöntemi', value: data.payout_method || '—' },
                { label: 'Kaynak sayfa', value: data.source_page || '—' },
                { label: 'Gönderim', value: fmtDateTime(data.created_at) },
                { label: 'İnceleme notu', value: data.review_note || '—' },
              ]}
            />
          </SectionCard>

          {isAgencyApplication && (data.qa_adult_chat || data.qa_hours_per_day || data.qa_previous_video_chat !== null) ? (
            <SectionCard title="Başvuru soruları">
              <KeyValueList
                rows={[
                  {
                    label: '+18 sohbet',
                    value: QA_ADULT_LABELS[data.qa_adult_chat || ''] || '—',
                  },
                  {
                    label: 'Günlük vakit',
                    value: data.qa_hours_per_day ? `${data.qa_hours_per_day} saat` : '—',
                  },
                  {
                    label: 'Önceki görüntülü sohbet',
                    value:
                      data.qa_previous_video_chat === null || data.qa_previous_video_chat === undefined
                        ? '—'
                        : data.qa_previous_video_chat
                          ? 'Var'
                          : 'Yok',
                  },
                ]}
              />
            </SectionCard>
          ) : null}

          {data.documents && data.documents.length > 0 ? (
            <SectionCard title="Başvuru fotoğrafları" subtitle="İmzalı bağlantılar 10 dakika geçerlidir.">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {data.documents.map((doc, index) => {
                  const url = doc.path ? photoUrls[doc.path] : undefined;
                  const isImage = (doc.mime_type || '').startsWith('image/');
                  return (
                    <Pressable
                      key={`${doc.path || 'doc'}-${index}`}
                      onPress={() => {
                        if (url) void Linking.openURL(url);
                      }}
                      style={{
                        width: 104,
                        height: 140,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        overflow: 'hidden',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isImage && url ? (
                        <Image
                          source={{ uri: url }}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      ) : (
                        <AppText variant="caption" color={colors.textSecondary}>
                          {url ? 'Aç' : 'Yükleniyor…'}
                        </AppText>
                      )}
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs }}>
                {data.documents.map((doc, index) => (
                  <AppText key={`kind-${index}`} variant="caption" color={colors.textSecondary}>
                    {PHOTO_KIND_LABELS[doc.kind || ''] || doc.kind || 'dosya'}
                  </AppText>
                ))}
              </View>
            </SectionCard>
          ) : null}

          {data.agency || data.owner || credentials ? (
            <SectionCard title="Ajans paneli hesabı" subtitle="Şifre yalnızca bu ekranda gösterilir.">
              <View style={{ gap: spacing.xs }}>
                {(credentials?.login_email || data.owner?.email) && (
                  <ContactRow
                    label="Giriş e-postası"
                    value={credentials?.login_email || data.owner?.email || null}
                    copied={copied === 'email'}
                    onCopy={() => void copy('email', credentials?.login_email || data.owner?.email)}
                  />
                )}
                {(credentials?.password || data.credentials_issued_at) && credentials?.password ? (
                  <ContactRow
                    label="Geçici şifre"
                    value={credentials.password}
                    copied={copied === 'password'}
                    onCopy={() => void copy('password', credentials.password)}
                  />
                ) : null}
                {(credentials?.username || data.owner?.username) && (
                  <ContactRow
                    label="Kullanıcı adı"
                    value={credentials?.username || data.owner?.username || null}
                    copied={copied === 'username'}
                    onCopy={() => void copy('username', credentials?.username || data.owner?.username)}
                  />
                )}
                <AppText variant="caption" color={colors.textSecondary}>
                  Panel: {credentials?.portal_url || PORTAL_URL}
                </AppText>
                {credentials?.synthetic_email ? (
                  <AppText variant="caption" color={colors.warning}>
                    Sentetik adres kullanıldı; e-posta gönderilmez — şifreyi WhatsApp/Telegram’dan ilet.
                  </AppText>
                ) : credentials && credentials.email_queued === false ? (
                  <AppText variant="caption" color={colors.warning}>
                    E-posta kuyruğa alınamadı; şifreyi elle ilet.
                  </AppText>
                ) : credentials ? (
                  <AppText variant="caption" color={colors.success}>
                    Giriş bilgileri ajansın e-posta adresine gönderilmek üzere kuyruğa alındı.
                  </AppText>
                ) : data.credentials_issued_at ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    Hesap {fmtDateTime(data.credentials_issued_at)} tarihinde açılmış. Şifre sıfırlamak için ajans panelini kullan.
                  </AppText>
                ) : null}
                {credentials ? (
                  <ActionPill
                    label={copied === 'handoff' ? 'Metin kopyalandı' : 'WhatsApp/Telegram metnini kopyala'}
                    icon="copy-outline"
                    tone="neutral"
                    onPress={() => void copy('handoff', handoffText)}
                  />
                ) : null}
              </View>
            </SectionCard>
          ) : null}

          {data.events.length > 0 ? (
            <SectionCard title="Olay geçmişi">
              {data.events.map((ev) => (
                <View key={ev.id} style={{ marginBottom: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {ev.event_type} — {ev.actor_email || 'Sistem'} — {fmtDateTime(ev.created_at)}
                  </AppText>
                  {ev.note ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {'  '}{ev.note}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </SectionCard>
          ) : null}

          {data.emails.length > 0 ? (
            <SectionCard title="Email geçmişi">
              {data.emails.map((em) => (
                <View key={em.id} style={{ marginBottom: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {em.kind} — {em.recipient} — {em.status} — {fmtDateTime(em.created_at)}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Konu: {em.subject}
                  </AppText>
                </View>
              ))}
            </SectionCard>
          ) : null}

          {pending && canReview ? (
            <SectionCard
              title="Başvuru kararı"
              subtitle="Karar denetim kaydına yazılır."
            >
              <AppText variant="caption" color={colors.textSecondary}>
                Not / gerekçe
              </AppText>
              <TextBox
                value={note}
                onChangeText={setNote}
                placeholder="Başvuru sahibine iletilecek not…"
                multiline
                maxLength={500}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {data.whatsapp ? (
                  <ActionPill
                    label="WhatsApp"
                    icon="logo-whatsapp"
                    tone="neutral"
                    onPress={() => void Linking.openURL(`https://wa.me/${(data.whatsapp || '').replace(/[^0-9]/g, '')}`)}
                  />
                ) : null}
                {data.telegram ? (
                  <ActionPill
                    label="Telegram"
                    icon="paper-plane-outline"
                    tone="neutral"
                    onPress={() => void Linking.openURL(`https://t.me/${(data.telegram || '').replace(/^@/, '')}`)}
                  />
                ) : null}
              </View>
              {isAgencyApplication && !data.agency_id ? (
                <Pressable
                  onPress={() => setUseSynthetic((value) => !value)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 4,
                      borderWidth: 1,
                      borderColor: useSynthetic ? colors.accent : colors.border,
                      backgroundColor: useSynthetic ? colors.accent : 'transparent',
                    }}
                  />
                  <AppText variant="caption" color={colors.textSecondary}>
                    Ajans için ayrı hesap adresi kullan (e-posta başka hesapta kayıtlıysa)
                  </AppText>
                </Pressable>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="İncelemeye al"
                  icon="eye-outline"
                  tone="neutral"
                  disabled={busy !== null}
                  onPress={() => void doAction('start_review')}
                />
                <ActionPill
                  label="Bilgi iste"
                  icon="help-circle-outline"
                  tone="neutral"
                  disabled={busy !== null}
                  onPress={() => void doAction('request_info')}
                />
                <ActionPill
                  label="Reddet"
                  icon="close-circle"
                  tone="danger"
                  disabled={busy !== null}
                  onPress={() => void doAction('reject')}
                />
                {isAgencyApplication ? (
                  <ActionPill
                    label={busy === 'provision' ? 'Hesap açılıyor…' : 'Onayla ve Hesap Aç'}
                    icon="person-add-outline"
                    disabled={busy !== null}
                    onPress={() => void provision()}
                  />
                ) : (
                  <ActionPill
                    label="Onayla"
                    icon="checkmark-circle"
                    disabled={busy !== null}
                    onPress={() => void doAction('approve')}
                  />
                )}
              </View>
              {error ? (
                <AppText variant="caption" color={colors.danger}>
                  {error}
                </AppText>
              ) : null}
            </SectionCard>
          ) : pending ? (
            <SectionCard title="Başvuru kararı">
              <AppText variant="caption" color={colors.textSecondary}>
                Başvuru kararı için agencies.applications.review yetkisi gerekir.
              </AppText>
            </SectionCard>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

/** Kopyalanabilir tek satırlık bilgi (e-posta, şifre, kullanıcı adı). */
function ContactRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string | null;
  copied: boolean;
  onCopy: () => void;
}) {
  if (!value) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}:
      </AppText>
      <AppText variant="small" selectable>
        {value}
      </AppText>
      <ActionPill label={copied ? 'Kopyalandı' : 'Kopyala'} icon="copy-outline" tone="neutral" onPress={onCopy} />
    </View>
  );
}
