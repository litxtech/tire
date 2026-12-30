import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { SimpleLayout } from '../components/Layouts';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Field,
  Loading,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui';
import { Icon } from '../components/icons';
import { fetchAgencyContactRequests, submitAgencyContactRequest } from '../lib/api';
import { dateTimeLabel, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import {
  CONTACT_CATEGORIES,
  CONTACT_CATEGORY_LABELS,
  CONTACT_STATUS,
  lookup,
} from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { ContactCategory } from '../lib/types';

export default function Contact({ standalone = false }: { standalone?: boolean }) {
  const { activeAgencyId, email } = useAuth();
  const agencyId = activeAgencyId ?? null;

  const query = useAsync(() => fetchAgencyContactRequests(agencyId), [agencyId]);
  const rows = useMemo(
    () => (query.data?.rows ? [...query.data.rows].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)) : []),
    [query.data]
  );

  const [category, setCategory] = useState<ContactCategory>('general');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Direct mail route next to the in-panel ticket. The draft carries the agency
  // number, the account and the category, so support can answer without asking
  // who is writing. It never replaces the tracked request above.
  const supportHref = useMemo(() => {
    const label = CONTACT_CATEGORY_LABELS[category] ?? category;
    const mailSubject = `Sigo Ajans Paneli - ${label}${subject.trim() ? `: ${subject.trim()}` : ''}`.slice(0, 150);
    const lines = [
      'Merhaba Sigo ajans ekibi,',
      '',
      `Ajans no: ${agencyId ?? '-'}`,
      `Giriş e-postası: ${email ?? '-'}`,
      `Konu kategorisi: ${label}`,
      '',
      message.trim() || 'Sorumu buraya yazıyorum.',
      '',
      'Not: Şifrenizi ve banka bilgilerinizi paylaşmayın; ekibimiz güvenli kanaldan ister.',
    ];
    return `mailto:support@litxtech.com?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  }, [agencyId, category, email, message, subject]);

  const submit = async () => {
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (cleanSubject.length < 3 || cleanSubject.length > 120) {
      setFormError('Konu 3-120 karakter arasında olmalıdır.');
      return;
    }
    if (cleanMessage.length < 10 || cleanMessage.length > 2000) {
      setFormError('Mesaj 10-2000 karakter arasında olmalıdır.');
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await submitAgencyContactRequest({
        agencyId,
        category,
        subject: cleanSubject,
        message: cleanMessage,
        source: 'web',
      });
      setSubject('');
      setMessage('');
      setNotice('Talebiniz alındı. Ekibimiz en kısa sürede sizinle iletişime geçecek.');
      query.reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <div className="stack">
      <PageHeader
        title="İletişim"
        subtitle="Banka bilgileri, ödeme, doğrulama veya teknik konularda bize yazın; ekibimiz sizinle iletişime geçecek."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {notice && (
        <Alert kind="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <div className="grid-2">
        <Card title="Yeni iletişim talebi" subtitle="Talebiniz ajans hesabınızla ilişkilendirilir ve e-posta adresinizden yanıtlanır.">
          <div className="form">
            {formError && (
              <Alert kind="error" onClose={() => setFormError(null)}>
                {formError}
              </Alert>
            )}
            <Field label="Konu kategorisi" required>
              <SelectInput value={category} onChange={(e) => setCategory(e.target.value as ContactCategory)}>
                {CONTACT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CONTACT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Konu" required hint="3-120 karakter. Örn. IBAN doğrulaması hakkında">
              <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder="Kısa başlık" />
            </Field>
            <Field label="Mesajınız" required hint="10-2000 karakter. Banka bilgilerinizi bu mesaja yazmayın; ekibimiz güvenli kanaldan bilgi ister.">
              <TextArea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={2000}
                placeholder="Nasıl yardımcı olabileceğimizi yazın…"
              />
            </Field>
            {email && <p className="form-note">Yanıt adresi: {email}</p>}
            <div className="form-actions">
              <Button icon="send" loading={busy} onClick={submit}>
                Talebi gönder
              </Button>
              <a className="btn btn-ghost" href={supportHref}>
                <Icon name="mail" size={16} />
                <span>E-posta ile gönder</span>
              </a>
            </div>
            <p className="form-note">
              24 saat içinde en fazla 10 talep gönderebilirsiniz. Acil güvenlik konularında hesabınızın şifresini paylaşmayın.
            </p>
          </div>
        </Card>

        <Card title="Nasıl yardımcı olabiliriz?">
          <div className="list">
            <div className="list-row">
              <div className="list-main">
                <div>
                  <div><strong>Banka bilgileri</strong></div>
                  <div className="muted-sm">
                    IBAN, hesap sahibi veya banka bilgisi eklemek/değiştirmek için Ödemeler sayfasındaki formu kullanın;
                    sorunuz varsa “Banka bilgileri” kategorisiyle yazın.
                  </div>
                </div>
              </div>
            </div>
            <div className="list-row">
              <div className="list-main">
                <div>
                  <div><strong>Ödeme ve doğrulama</strong></div>
                  <div className="muted-sm">
                    Ödeme talepleri etkin banka hesabınıza yapılır; ek doğrulama beklenmez. Ajans doğrulama
                    talebini Doğrulama sayfasından tek dokunuşla gönderebilirsiniz.
                  </div>
                </div>
              </div>
            </div>
            <div className="list-row">
              <div className="list-main">
                <div>
                  <div><strong>Yanıt süresi</strong></div>
                  <div className="muted-sm">
                    Talepler ekibimize bildirim olarak düşer; durum değişikliği Ajans Portalı’ndan görebilirsiniz.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          <div className="stats-grid">
            <StatLike label="Toplam talep" value={numberLabel(rows.length)} />
            <StatLike
              label="Açık talep"
              value={numberLabel(rows.filter((r) => r.status === 'new' || r.status === 'in_progress').length)}
            />
            <StatLike
              label="Çözülen talep"
              value={numberLabel(rows.filter((r) => r.status === 'resolved' || r.status === 'closed').length)}
            />
          </div>

          <Card title="Talepleriniz" subtitle={agencyId ? 'Ajansınızın gönderdiği tüm iletişim talepleri.' : 'Hesabınızla gönderdiğiniz iletişim talepleri.'} noPadding>
            {rows.length === 0 ? (
              <Empty
                icon="message"
                title="Henüz iletişim talebiniz yok."
                body="Yukarıdaki formu doldurarak ekibimize yazabilirsiniz."
              />
            ) : (
              <div className="list">
                {rows.map((r) => {
                  const st = lookup(CONTACT_STATUS, r.status, CONTACT_STATUS.new);
                  return (
                    <div key={r.id} className="list-row contact-row">
                      <div className="list-main">
                        <div>
                          <div className="cell-badges">
                            <strong>{r.subject}</strong>
                            <Badge tone={st.tone}>{st.label}</Badge>
                            <Badge tone="neutral">{CONTACT_CATEGORY_LABELS[r.category] ?? r.category}</Badge>
                            {r.agency_name && agencyId == null && <Badge tone="accent">{r.agency_name}</Badge>}
                          </div>
                          <div className="contact-message">{r.message}</div>
                          {r.admin_note && (
                            <Alert kind="info">
                              <strong>Ekip notu:</strong> {r.admin_note}
                            </Alert>
                          )}
                          <div className="muted-sm">
                            Oluşturma: {dateTimeLabel(r.created_at)}
                            {r.updated_at !== r.created_at ? ` · Güncelleme: ${dateTimeLabel(r.updated_at)}` : ''}
                            {r.resolved_at ? ` · Çözüm: ${dateTimeLabel(r.resolved_at)}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );

  return standalone ? <SimpleLayout>{body}</SimpleLayout> : body;
}

function StatLike({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
