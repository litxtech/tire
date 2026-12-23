import { useCallback, useState } from 'react';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Pager } from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime } from '../lib/format';

interface PartnerApplication {
  id: string;
  reference: string;
  program: string;
  status: string;
  full_name: string;
  email: string;
  country_code: string;
  city: string;
  company_name: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface PartnerApplicationDetail extends PartnerApplication {
  agency_model: string | null;
  phone: string;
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
  documents: unknown[];
  consent_terms: boolean;
  terms_accepted_at: string | null;
  consent_privacy: boolean;
  privacy_accepted_at: string | null;
  consent_marketing: boolean;
  source_page: string | null;
  review_note: string | null;
  events: { id: string; event_type: string; actor_email: string | null; note: string | null; created_at: string }[];
  emails: { id: string; kind: string; recipient: string; subject: string; status: string; created_at: string }[];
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
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} placeholder="İsim, email, referans…" />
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
                <th style={{ padding: '8px 12px' }}>İsim</th>
                <th style={{ padding: '8px 12px' }}>Email</th>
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
                  <td style={{ padding: '8px 12px' }}>{app.full_name}</td>
                  <td style={{ padding: '8px 12px' }}>{app.email}</td>
                  <td style={{ padding: '8px 12px' }}>{app.country_code}</td>
                  <td style={{ padding: '8px 12px' }}>
                    <Badge tone={STATUS_TONES[app.status] || 'neutral'}>{STATUS_LABELS[app.status] || app.status}</Badge>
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

function PartnerApplicationModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const load = useCallback(() => rpc<PartnerApplicationDetail>('admin_partner_application_detail', { p_id: id }), [id]);
  const { data, loading, error, reload } = useAsync(load, [id]);
  const [note, setNote] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const action = async (actionType: string) => {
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
            <div><strong>İsim:</strong> {data.full_name}</div>
            <div><strong>Email:</strong> {data.email}</div>
            <div><strong>Telefon:</strong> {data.phone}</div>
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
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="İç not veya başvuru sahibine mesaj…" />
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
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => action('start_review')} disabled={busy !== null}>İncelemeye Al</button>
                <button className="btn" onClick={() => action('request_info')} disabled={busy !== null}>Bilgi İste</button>
                <button className="btn primary" onClick={() => action('approve')} disabled={busy !== null}>Onayla</button>
                <button className="btn danger" onClick={() => action('reject')} disabled={busy !== null}>Reddet</button>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
