import { useCallback, useEffect, useState } from 'react';
import { Badge, Card, CopyText, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Pager } from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime } from '../lib/format';

interface PartnerApplication {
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

interface ApplicationDocument {
  path?: string;
  name?: string;
  mime_type?: string;
  size_bytes?: number;
  kind?: string;
}

interface PartnerApplicationDetail extends PartnerApplication {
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
  converted_user_id: string | null;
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

const PROGRAM_LABELS: Record<string, string> = {
  agency: 'Ajans',
  acquisition_agency: 'Kullanıcı Kazanım',
  creator_agency: 'İçerik Üretici Ajansı',
  creator: 'İçerik Üretici',
  country_manager: 'Ülke Müdürü',
  investor: 'Yatırımcı / Stratejik Ortak',
};

const STATUS_TONES: Record<string, BadgeTone> = {
  submitted: 'amber',
  under_review: 'blue',
  info_requested: 'gray',
  approved: 'green',
  rejected: 'red',
  withdrawn: 'slate',
};

const STATUS_LABELS: Record<string, string> = {
  submitted: 'Gönderildi',
  under_review: 'İnceleniyor',
  info_requested: 'Bilgi İstendi',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
  withdrawn: 'Geri Çekildi',
};

const DOCUMENT_BUCKET = 'partner-application-documents';
const PORTAL_URL = 'https://agency.sigochat.com/login';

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

// Bu programlar ajans paneli hesabı ile sonuçlanır; onay doğrudan hesap açar.
const AGENCY_PROGRAMS = new Set(['agency', 'acquisition_agency', 'creator_agency']);

function contactHref(value: string | null, kind: 'whatsapp' | 'telegram') {
  if (!value) return null;
  if (kind === 'whatsapp') return `https://wa.me/${value.replace(/[^0-9]/g, '')}`;
  const handle = value.replace(/^@/, '').trim();
  return handle ? `https://t.me/${handle}` : null;
}

export function PartnerApplicationsTab() {
  const [status, setStatus] = useState<string>('all');
  const [program, setProgram] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const limit = 20;

  const load = useCallback(
    () =>
      rpc<{ items: PartnerApplication[]; total: number }>('admin_partner_applications', {
        p_status: status === 'all' ? null : status,
        p_program: program === 'all' ? null : program,
        p_search: debouncedSearch || null,
        p_limit: limit,
        p_offset: offset,
      }),
    [status, program, debouncedSearch, offset],
  );

  const { data, loading, error, reload } = useAsync(load, [status, program, debouncedSearch, offset]);

  return (
    <>
      <Card>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <Field label="Durum">
            <select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}>
              <option value="all">Tümü</option>
              <option value="submitted">Gönderildi</option>
              <option value="under_review">İnceleniyor</option>
              <option value="info_requested">Bilgi İstendi</option>
              <option value="approved">Onaylandı</option>
              <option value="rejected">Reddedildi</option>
            </select>
          </Field>
          <Field label="Program">
            <select value={program} onChange={(e) => { setProgram(e.target.value); setOffset(0); }}>
              <option value="all">Tümü</option>
              <option value="agency">Ajans</option>
              <option value="acquisition_agency">Kullanıcı Kazanım</option>
              <option value="creator_agency">İçerik Üretici Ajansı</option>
              <option value="country_manager">Ülke Müdürü</option>
              <option value="investor">Yatırımcı / Stratejik Ortak</option>
              <option value="creator">İçerik Üretici</option>
            </select>
          </Field>
          <Field label="Ara">
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} placeholder="İsim, email, WhatsApp, referans…" />
          </Field>
        </div>
      </Card>

      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {data && data.items.length === 0 && <Empty title="Başvuru bulunamadı" />}

      {data && data.items.length > 0 && (
        <Card>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '8px 12px' }}>Referans</th>
                <th style={{ padding: '8px 12px' }}>Program</th>
                <th style={{ padding: '8px 12px' }}>Kişi / Ajans</th>
                <th style={{ padding: '8px 12px' }}>İletişim</th>
                <th style={{ padding: '8px 12px' }}>Foto</th>
                <th style={{ padding: '8px 12px' }}>Ülke</th>
                <th style={{ padding: '8px 12px' }}>Durum</th>
                <th style={{ padding: '8px 12px' }}>Tarih</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((app) => (
                <tr key={app.id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => setSelectedId(app.id)}>
                  <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontSize: 12 }}>{app.reference}</td>
                  <td style={{ padding: '8px 12px' }}>{PROGRAM_LABELS[app.program] || app.program}</td>
                  <td style={{ padding: '8px 12px' }}>
                    <div>{app.full_name}</div>
                    {app.agency_title && <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{app.agency_title}</div>}
                  </td>
                  <td style={{ padding: '8px 12px', fontSize: 12 }}>
                    {app.whatsapp && <div>WA {app.whatsapp}</div>}
                    {app.telegram && <div>TG {app.telegram}</div>}
                    {app.email && <div>{app.email}</div>}
                    {!app.whatsapp && !app.telegram && !app.email && <span className="muted">—</span>}
                  </td>
                  <td style={{ padding: '8px 12px' }}>{app.document_count ? `${app.document_count}` : '—'}</td>
                  <td style={{ padding: '8px 12px' }}>{app.country_code}</td>
                  <td style={{ padding: '8px 12px' }}>
                    <Badge tone={STATUS_TONES[app.status] || 'neutral'}>{STATUS_LABELS[app.status] || app.status}</Badge>
                    {app.credentials_issued_at && <Badge tone="blue">Hesap açık</Badge>}
                  </td>
                  <td style={{ padding: '8px 12px', fontSize: 12 }}>{formatDateTime(app.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager total={data.total} limit={limit} offset={offset} onChange={setOffset} />
        </Card>
      )}

      {selectedId && <PartnerApplicationModal id={selectedId} onClose={() => setSelectedId(null)} onChanged={reload} />}
    </>
  );
}

function ApplicationPhotos({ documents }: { documents: ApplicationDocument[] | null }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [signError, setSignError] = useState<string | null>(null);

  const paths = (documents || []).map((doc) => doc.path || '').filter(Boolean);

  async function sign(list: string[], open = false) {
    if (!list.length) return;
    setSignError(null);
    const next: Record<string, string> = {};
    for (const path of list) {
      const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 120);
      if (error || !data) {
        setSignError(error?.message ?? 'İmzalı bağlantı oluşturulamadı.');
        continue;
      }
      next[path] = data.signedUrl;
      // Pdf gibi önizlenmeyen dosyalar imzalı bağlantıda yeni sekmede açılır.
      if (open) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    }
    setUrls((prev) => ({ ...prev, ...next }));
  }

  // Bağlı ajans belgelerinde path yerine başka alanlar olabilir; yalnızca
  // kovadaki gerçek nesneleri göstermeye çalışıyoruz.
  useEffect(() => {
    void sign(paths);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.join('|')]);

  if (!documents || documents.length === 0) return null;

  return (
    <div style={{ marginBottom: 16 }}>
      <h4 style={{ marginBottom: 8 }}>Başvuru fotoğrafları</h4>
      {signError && <div style={{ fontSize: 12, color: 'var(--danger)', marginBottom: 8 }}>{signError}</div>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {documents.map((doc, index) => {
          const path = doc.path || '';
          const isImage = (doc.mime_type || '').startsWith('image/');
          const url = urls[path];
          return (
            <figure key={`${path}-${index}`} style={{ margin: 0, width: 132 }}>
              <figcaption style={{ fontSize: 11, marginBottom: 4, color: 'var(--text-secondary)' }}>
                {PHOTO_KIND_LABELS[doc.kind || ''] || doc.kind || 'Dosya'}
              </figcaption>
              {isImage && url ? (
                <a href={url} target="_blank" rel="noopener" title="Yeni sekmede aç">
                  <img
                    src={url}
                    alt={doc.kind || 'başvuru fotoğrafı'}
                    style={{ width: 132, height: 176, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)', display: 'block' }}
                  />
                </a>
              ) : (
                <button className="btn" style={{ width: 132, height: 176, fontSize: 12 }} onClick={() => void sign([path], true)}>
                  {isImage ? 'Yüklendi…' : 'Aç'}
                </button>
              )}
            </figure>
          );
        })}
      </div>
      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
        Bağlantılar 2 dakika geçerlidir. Fotoğraflar yalnızca başvuru incelemesi içindir.
      </p>
    </div>
  );
}

function PartnerApplicationModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const load = useCallback(() => rpc<PartnerApplicationDetail>('admin_partner_application_detail', { p_id: id }), [id]);
  const { data, loading, error, reload } = useAsync(load, [id]);
  const [note, setNote] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [credentials, setCredentials] = useState<ProvisionResult | null>(null);
  const [useSynthetic, setUseSynthetic] = useState(false);
  const [copiedHandoff, setCopiedHandoff] = useState(false);

  const action = async (actionType: string) => {
    if (actionType === 'reject' && note.trim().length < 3) {
      setMessage({ type: 'error', text: 'Ret kararı için kısa bir gerekçe yazın (en az 3 karakter).' });
      return;
    }
    setBusy(actionType);
    setMessage(null);
    try {
      await rpc('admin_partner_application_action', {
        p_id: id,
        p_action: actionType,
        p_note: note || null,
        p_email_subject: sendEmail && emailSubject ? emailSubject : null,
        p_email_body: sendEmail && emailBody ? emailBody : null,
      });
      setMessage({ type: 'success', text: 'İşlem başarılı.' });
      reload();
      onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: friendlyError(err) });
    } finally {
      setBusy(null);
    }
  };

  // Onay + hesap açma tek işlemdir: Edge Function prepare → createUser → commit
  // sırasını yürütür, başarısızlıkta açtığı hesabı geri siler.
  const provision = async () => {
    setBusy('provision');
    setMessage(null);
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke<ProvisionResult>('partner-agency-provision', {
        body: { application_id: id, use_synthetic_email: useSynthetic },
      });
      if (invokeError) {
        let raw = invokeError.message || 'provision_failed';
        const context = (invokeError as { context?: Response }).context;
        if (context && typeof context.json === 'function') {
          try {
            const body = (await context.json()) as { error?: string; hint?: string };
            if (body?.error) raw = body.error;
          } catch {
            /* gövde okunamadıysa ham mesajı kullan */
          }
        }
        throw new Error(raw);
      }
      if (!result || !result.ok) throw new Error(result?.error || 'provision_failed');
      setCredentials(result);
      setMessage({
        type: 'success',
        text: result.already_provisioned
          ? 'Bu başvuru için ajans hesabı zaten açık. Aşağıdaki giriş bilgilerini kullanabilirsiniz.'
          : 'Ajans hesabı açıldı. Şifreyi WhatsApp veya Telegram üzerinden iletin.',
      });
      reload();
      onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: friendlyError(err) });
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
    <Modal open title={data ? `Başvuru: ${data.reference}` : 'Başvuru'} onClose={onClose} wide>
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {message && (
        <div style={{ padding: 12, marginBottom: 12, borderRadius: 6, background: message.type === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)', color: message.type === 'success' ? 'var(--success)' : 'var(--danger)' }}>
          {message.text}
        </div>
      )}
      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            <div><strong>Program:</strong> {PROGRAM_LABELS[data.program]}</div>
            <div><strong>Durum:</strong> <Badge tone={STATUS_TONES[data.status]}>{STATUS_LABELS[data.status]}</Badge></div>
            <div><strong>Ad Soyad:</strong> {data.full_name}</div>
            <div><strong>Ajans Adı:</strong> {data.agency_title || '—'}</div>
            {(data.first_name || data.last_name) && (
              <div><strong>Ad / Soyad:</strong> {data.first_name || '—'} / {data.last_name || '—'}</div>
            )}
            <div>
              <strong>WhatsApp:</strong>{' '}
              {data.whatsapp ? (
                <a href={contactHref(data.whatsapp, 'whatsapp') || undefined} target="_blank" rel="noopener">
                  {data.whatsapp}
                </a>
              ) : (
                '—'
              )}
            </div>
            <div>
              <strong>Telegram:</strong>{' '}
              {data.telegram ? (
                <a href={contactHref(data.telegram, 'telegram') || undefined} target="_blank" rel="noopener">
                  {data.telegram}
                </a>
              ) : (
                '—'
              )}
            </div>
            <div><strong>Email:</strong> {data.email || '—'}</div>
            {data.phone && <div><strong>Telefon:</strong> {data.phone}</div>}
            <div><strong>Dil:</strong> {data.preferred_language}</div>
            <div><strong>Ülke:</strong> {data.country_code}</div>
            <div><strong>Şehir:</strong> {data.city}</div>
            {data.company_name && <div><strong>Şirket:</strong> {data.company_name}</div>}
            {data.legal_name && <div><strong>Ticari Unvan:</strong> {data.legal_name}</div>}
            {data.business_type && <div><strong>İş Tipi:</strong> {data.business_type}</div>}
            {data.website_url && <div><strong>Website:</strong> <a href={data.website_url} target="_blank" rel="noopener">{data.website_url}</a></div>}
            {data.agency_model && <div><strong>Ajans Modeli:</strong> {data.agency_model}</div>}
            {data.experience && <div style={{ gridColumn: '1 / -1' }}><strong>Deneyim:</strong> {data.experience}</div>}
            {data.motivation && <div style={{ gridColumn: '1 / -1' }}><strong>Motivasyon:</strong> {data.motivation}</div>}
          </div>

          {(data.qa_adult_chat || data.qa_hours_per_day || data.qa_previous_video_chat !== null) && (
            <div style={{ marginBottom: 16 }}>
              <h4 style={{ marginBottom: 8 }}>Başvuru soruları</h4>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Badge tone="blue">+18 sohbet: {QA_ADULT_LABELS[data.qa_adult_chat || ''] || '—'}</Badge>
                <Badge tone="blue">Günlük: {data.qa_hours_per_day ? `${data.qa_hours_per_day} saat` : '—'}</Badge>
                <Badge tone="blue">
                  Önceki görüntülü sohbet: {data.qa_previous_video_chat === null ? '—' : data.qa_previous_video_chat ? 'Var' : 'Yok'}
                </Badge>
              </div>
            </div>
          )}

          <ApplicationPhotos documents={data.documents} />

          {(data.agency || data.owner) && (
            <div style={{ marginBottom: 16, padding: 12, border: '1px solid var(--border)', borderRadius: 6 }}>
              <h4 style={{ marginBottom: 8 }}>Açılan ajans hesabı</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                <div><strong>Ajans:</strong> {data.agency?.name || '—'}</div>
                <div><strong>Slug:</strong> {data.agency?.slug || '—'}</div>
                <div><strong>Giriş e-postası:</strong> <CopyText value={data.owner?.email || null} /></div>
                <div><strong>Kullanıcı adı:</strong> <CopyText value={data.owner?.username || null} /></div>
                <div><strong>Hesap açılışı:</strong> {data.credentials_issued_at ? formatDateTime(data.credentials_issued_at) : '—'}</div>
                <div><strong>Doğrulama:</strong> {data.agency?.verification_status || '—'}</div>
              </div>
            </div>
          )}

          {credentials?.password && (
            <div style={{ marginBottom: 16, padding: 12, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)' }}>
              <h4 style={{ marginBottom: 8 }}>Tek seferlik giriş bilgileri</h4>
              <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                <div><strong>E-posta:</strong> <CopyText value={credentials.login_email} /></div>
                <div><strong>Şifre:</strong> <CopyText value={credentials.password} /></div>
                <div><strong>Panel:</strong> <a href={credentials.portal_url || PORTAL_URL} target="_blank" rel="noopener">{credentials.portal_url || PORTAL_URL}</a></div>
                <div>
                  <strong>E-posta gönderimi:</strong>{' '}
                  {credentials.synthetic_email
                    ? 'Sentetik adres — şifreyi WhatsApp/Telegram üzerinden iletin.'
                    : credentials.email_queued
                      ? 'Ajansın kendi adresine gönderilmek üzere kuyruğa alındı.'
                      : 'Gönderilemedi — şifreyi elle iletin.'}
                </div>
              </div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className="btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(handoffText).then(() => {
                      setCopiedHandoff(true);
                      window.setTimeout(() => setCopiedHandoff(false), 1500);
                    });
                  }}
                >
                  {copiedHandoff ? 'Kopyalandı' : 'WhatsApp/Telegram metnini kopyala'}
                </button>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Bu pencere kapanınca şifre tekrar gösterilmez.</span>
              </div>
            </div>
          )}

          {data.events.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h4 style={{ marginBottom: 8 }}>Olay Geçmişi</h4>
              {data.events.map((ev) => (
                <div key={ev.id} style={{ fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                  <strong>{ev.event_type}</strong> — {ev.actor_email || 'Sistem'} — {formatDateTime(ev.created_at)}
                  {ev.note && <div style={{ marginLeft: 12, color: 'var(--text-secondary)' }}>{ev.note}</div>}
                </div>
              ))}
            </div>
          )}

          {data.emails.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h4 style={{ marginBottom: 8 }}>Email Geçmişi</h4>
              {data.emails.map((em) => (
                <div key={em.id} style={{ fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                  <strong>{em.kind}</strong> — {em.recipient} — <Badge tone={em.status === 'sent' ? 'green' : em.status === 'failed' ? 'red' : 'gray'}>{em.status}</Badge> — {formatDateTime(em.created_at)}
                </div>
              ))}
            </div>
          )}

          {(data.status === 'submitted' || data.status === 'under_review' || data.status === 'info_requested') && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <h4 style={{ marginBottom: 8 }}>İşlem</h4>
              <Field label="Not">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="İç not veya başvuru sahibine mesaj… (ret için zorunlu)" />
              </Field>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
                Email gönder
              </label>
              {sendEmail && (
                <>
                  <Field label="Email Konu">
                    <input type="text" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Sigo başvurunuz hakkında" />
                  </Field>
                  <Field label="Email İçerik">
                    <textarea value={emailBody} onChange={(e) => setEmailBody(e.target.value)} rows={4} placeholder="Sayın…" />
                  </Field>
                </>
              )}
              {AGENCY_PROGRAMS.has(data.program) && !data.agency_id && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={useSynthetic} onChange={(e) => setUseSynthetic(e.target.checked)} />
                  Ajans için ayrı hesap adresi kullan (e-posta başka bir hesapta kayıtlıysa)
                </label>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => action('start_review')} disabled={busy !== null}>İncelemeye Al</button>
                <button className="btn" onClick={() => action('request_info')} disabled={busy !== null}>Bilgi İste</button>
                {AGENCY_PROGRAMS.has(data.program) ? (
                  <button className="btn primary" onClick={() => provision()} disabled={busy !== null}>
                    {busy === 'provision' ? 'Hesap açılıyor…' : 'Onayla ve Hesap Aç'}
                  </button>
                ) : (
                  <button className="btn primary" onClick={() => action('approve')} disabled={busy !== null}>Onayla</button>
                )}
                <button className="btn danger" onClick={() => action('reject')} disabled={busy !== null}>Reddet</button>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
