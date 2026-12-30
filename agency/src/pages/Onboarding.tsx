import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { SimpleLayout } from '../components/Layouts';
import { Alert, Badge, Button, Card, Field, Loading, PageHeader, SelectInput, TextInput } from '../components/ui';
import {
  applyForAgency,
  requestAgencyPortalCredentials,
  respondAgencyMember,
  respondCreatorInvite,
  withdrawAgencyApplication,
} from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { dateTimeLabel } from '../lib/format';
import { APPLICATION_STATUS, BUSINESS_TYPE_LABELS, CREATOR_STATUS, lookup } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyApplication } from '../lib/types';

const BUSINESS_TYPES = ['individual', 'business', 'network', 'media'];

function countryName(code: string): string {
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? `${c.nameTr} (${code})` : code;
}

function ApplicationForm({
  initial,
  defaultEmail,
  onDone,
}: {
  initial: AgencyApplication | null;
  defaultEmail: string | null;
  onDone: (notice?: { kind: 'success' | 'error'; text: string } | null) => Promise<unknown>;
}) {
  const contact = (initial?.contact_details ?? {}) as { email?: string; phone?: string };
  const [agencyName, setAgencyName] = useState(initial?.requested_agency_name ?? '');
  const [legalName, setLegalName] = useState(initial?.legal_name ?? '');
  const [countryCode, setCountryCode] = useState(initial?.country_code ?? 'TR');
  const [operating, setOperating] = useState<string[]>(initial?.operating_countries ?? []);
  const [businessType, setBusinessType] = useState(initial?.business_type ?? 'business');
  const [website, setWebsite] = useState(initial?.website_url ?? '');
  const [contactEmail, setContactEmail] = useState(contact.email ?? defaultEmail ?? '');
  const [contactPhone, setContactPhone] = useState(contact.phone ?? '');
  const [terms, setTerms] = useState(Boolean(initial?.terms_accepted_at));
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const countryOptions = useMemo(
    () => COUNTRIES.filter((c) => c.active).slice().sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    []
  );

  const addOperating = (code: string) => {
    if (!code) return;
    setOperating((prev) => (prev.includes(code) ? prev : [...prev, code]));
  };

  const save = async (submit: boolean) => {
    setError(null);
    setInfo(null);
    const name = agencyName.trim();
    if (name.length < 2 || name.length > 120) {
      setError('Ajans adı 2-120 karakter olmalıdır.');
      return;
    }
    const cleanEmail = contactEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Ajans paneli girişi için iletişim e-postası zorunludur.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Geçerli bir iletişim e-postası girin.');
      return;
    }
    if (submit && !terms) {
      setError('Göndermeden önce ajans programı politikasını kabul etmelisiniz.');
      return;
    }
    if (website.trim() && !/^https?:\/\/.+/i.test(website.trim())) {
      setError('Web sitesi http:// veya https:// ile başlamalıdır.');
      return;
    }
    setBusy(submit ? 'submit' : 'draft');
    try {
      const opCountries = operating.length > 0 ? operating : [countryCode];
      const saved = await applyForAgency({
        requested_agency_name: name,
        legal_name: legalName.trim() || undefined,
        country_code: countryCode,
        operating_countries: opCountries,
        business_type: businessType,
        website_url: website.trim() || undefined,
        contact_details: {
          email: cleanEmail,
          phone: contactPhone.trim() || undefined,
        },
        terms_accepted: terms,
        submit,
      });

      // Portal kullanıcısı zaten kendi hesabıyla giriş yapmışsa yeni geçici şifre
      // gönderilmez; farklı bir ajans e-postası verildiyse o adrese giriş bilgileri yollanır.
      let inviteFailure: string | null = null;
      if (submit && cleanEmail !== (defaultEmail ?? '').trim().toLowerCase()) {
        try {
          await requestAgencyPortalCredentials(saved.id);
        } catch (inviteErr) {
          inviteFailure = friendlyError(inviteErr);
        }
      }
      await onDone(
        inviteFailure
          ? { kind: 'error', text: `Başvurunuz alındı ancak panel giriş bilgileri gönderilemedi: ${inviteFailure}` }
          : null
      );
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      title="Ajans başvurusu"
      subtitle="Başvurunuz Sigo ajans ekibi tarafından incelenir. Onaylandığında panelin tüm özellikleri açılır."
    >
      <form
        className="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save(true);
        }}
        noValidate
      >
        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {info && (
          <Alert kind="success" onClose={() => setInfo(null)}>
            {info}
          </Alert>
        )}
        <div className="form-grid-2">
          <Field label="Ajans adı" required hint="Panelde görünecek ad (2-120 karakter).">
            <TextInput value={agencyName} onChange={(e) => setAgencyName(e.target.value)} maxLength={120} required />
          </Field>
          <Field label="Yasal unvan" hint="Şirket veya bireysel ticari unvan (isteğe bağlı).">
            <TextInput value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={160} />
          </Field>
        </div>
        <div className="form-grid-2">
          <Field label="Merkez ülke" required>
            <SelectInput value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.nameTr} ({c.code})
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="İşletme türü" required>
            <SelectInput value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {BUSINESS_TYPE_LABELS[t]}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <Field label="Faaliyet ülkeleri" hint="Boş bırakırsanız merkez ülke kullanılır.">
          <div className="inline-add">
            <SelectInput value="" onChange={(e) => addOperating(e.target.value)} aria-label="Ülke ekle">
              <option value="">Ülke ekle…</option>
              {countryOptions
                .filter((c) => !operating.includes(c.code))
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.nameTr} ({c.code})
                  </option>
                ))}
            </SelectInput>
          </div>
          {operating.length > 0 && (
            <div className="tag-list">
              {operating.map((code) => (
                <span className="tag" key={code}>
                  {countryName(code)}
                  <button
                    type="button"
                    aria-label={`${code} kaldır`}
                    onClick={() => setOperating((prev) => prev.filter((x) => x !== code))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </Field>
        <div className="form-grid-2">
          <Field label="Web sitesi" hint="https:// ile başlayan adres (isteğe bağlı).">
            <TextInput
              type="url"
              placeholder="https://ajansiniz.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </Field>
          <Field label="İletişim telefonu" hint="Doğrulama ve ödeme bildirimleri için.">
            <TextInput
              type="tel"
              placeholder="+90 5xx xxx xx xx"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </Field>
        </div>
        <Field
          label="İletişim e-postası"
          required
          hint="Ajans paneli giriş şifreniz bu adrese e-posta ile gönderilir."
        >
          <TextInput
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="iletisim@ajansiniz.com"
            required
          />
        </Field>
        <label className="check-row">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>
            <a href="https://sigochat.com/legal/agency" target="_blank" rel="noreferrer">
              Ajans programı politikasını
            </a>{' '}
            ve komisyon kurallarını okudum, kabul ediyorum.
          </span>
        </label>
        <p className="form-note">
          Ajans doğrulaması için belge istenmez. Şifre, kart bilgisi veya gereksiz kimlik
          belgesi yüklemeyin.
        </p>
        <div className="form-actions">
          <Button variant="soft" icon="file" loading={busy === 'draft'} disabled={busy !== null} onClick={() => save(false)}>
            Taslak olarak kaydet
          </Button>
          <Button type="submit" icon="send" loading={busy === 'submit'} disabled={busy !== null}>
            Başvuruyu gönder
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ApplicationStatusCard({
  application,
  onRefresh,
  onNewApplication,
}: {
  application: AgencyApplication;
  onRefresh: () => Promise<unknown>;
  onNewApplication: () => void;
}) {
  const info = lookup(APPLICATION_STATUS, application.application_status, APPLICATION_STATUS.draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const canWithdraw = ['submitted', 'under_review'].includes(application.application_status);

  const withdraw = async () => {
    if (!window.confirm('Başvurunuz geri çekilecek. Devam etmek istiyor musunuz?')) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawAgencyApplication(application.id);
      await onRefresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Başvuru durumu"
      actions={<Badge tone={info.tone}>{info.label}</Badge>}
    >
      {error && (
        <Alert kind="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {infoMsg && (
        <Alert kind="success" onClose={() => setInfoMsg(null)}>
          {infoMsg}
        </Alert>
      )}
      <div className="kv-grid">
        <div className="kv">
          <span className="kv-label">Ajans adı</span>
          <span className="kv-value">{application.requested_agency_name}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Merkez ülke</span>
          <span className="kv-value">{countryName(application.country_code)}</span>
        </div>
        <div className="kv">
          <span className="kv-label">İşletme türü</span>
          <span className="kv-value">{BUSINESS_TYPE_LABELS[application.business_type] ?? application.business_type}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Gönderilme</span>
          <span className="kv-value">{dateTimeLabel(application.submitted_at)}</span>
        </div>
        <div className="kv">
          <span className="kv-label">İnceleme</span>
          <span className="kv-value">{dateTimeLabel(application.reviewed_at)}</span>
        </div>
        <div className="kv">
          <span className="kv-label">Son güncelleme</span>
          <span className="kv-value">{dateTimeLabel(application.created_at)}</span>
        </div>
      </div>
      {application.review_note && (
        <Alert kind="info">
          <strong>İnceleme notu:</strong> {application.review_note}
        </Alert>
      )}
      {application.portal_invited_at && application.portal_email && (
        <Alert kind="success">
          <strong>Şifreniz e-posta olarak gönderildi.</strong> Ajans paneli giriş bilgileriniz{' '}
          <strong>{application.portal_email}</strong> adresine iletildi. İlk girişte yeni şifrenizi iki kez yazmanız
          istenir; sonraki girişlerde şifre değiştirme kartı bir daha açılmaz.
        </Alert>
      )}
      <Alert kind={application.application_status === 'approved' ? 'success' : 'info'}>
        {application.application_status === 'draft' && 'Başvurunuz henüz gönderilmedi. Tamamlayıp gönderebilirsiniz.'}
        {application.application_status === 'submitted' && 'Başvurunuz alındı ve inceleme sırasına eklendi.'}
        {application.application_status === 'under_review' && 'Ekibimiz başvurunuzu inceliyor. Sonuç bu sayfada güncellenecek.'}
        {application.application_status === 'approved' && 'Tebrikler, başvurunuz onaylandı. Ajans kaydınız hazırlanıyor; sayfayı yenileyin.'}
        {application.application_status === 'rejected' && 'Başvurunuz onaylanmadı. Notları inceleyip yeniden başvurabilirsiniz.'}
        {application.application_status === 'withdrawn' && 'Başvurunuzu geri çektiniz. Yeni bir başvuru oluşturabilirsiniz.'}
      </Alert>
      <div className="form-actions">
        {['rejected', 'withdrawn'].includes(application.application_status) && (
          <Button icon="file" onClick={onNewApplication}>
            Yeni başvuru oluştur
          </Button>
        )}
        {canWithdraw && (
          <Button variant="danger" loading={busy} onClick={withdraw}>
            Başvuruyu geri çek
          </Button>
        )}
        <Button variant="soft" icon="refresh" onClick={() => { setInfoMsg('Durum güncellendi.'); void onRefresh(); }}>
          Durumu yenile
        </Button>
      </div>
    </Card>
  );
}

/**
 * Ajans üyeliği olmayan oturum açmış kullanıcıların giriş noktası:
 * bekleyen davetler, başvuru formu/durumu ve iletişim bağlantısı.
 */
export default function Onboarding() {
  const { me, meLoading, meError, refreshMe, email, activeMemberships } = useAuth();
  const [creatingNew, setCreatingNew] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const app = me?.application ?? null;
  const teamInvites = (me?.memberships ?? []).filter((m) => m.member_status === 'invited');
  const creatorInvites = (me?.creator_memberships ?? []).filter(
    (m) => m.creator_status === 'invited' || m.creator_status === 'pending_acceptance'
  );

  const respondTeam = async (memberId: string, accept: boolean) => {
    setBusyId(memberId);
    setError(null);
    try {
      await respondAgencyMember(memberId, accept);
      await refreshMe();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const respondCreator = async (membershipId: string, accept: boolean) => {
    setBusyId(membershipId);
    setError(null);
    try {
      await respondCreatorInvite(membershipId, accept);
      await refreshMe();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  // Taslak varsa formu doğrudan düzenlemeye aç; diğer durumlarda durum kartı
  // gösterilir. Reddedilen/geri çekilen başvuruda "Yeni başvuru" formu açılır.
  const isDraft = app?.application_status === 'draft';
  const showStatusCard = Boolean(app) && !creatingNew && !isDraft;
  const showForm = creatingNew || !app || isDraft;

  return (
    <SimpleLayout>
      <div className="stack">
        <PageHeader
          title="Ajans Merkezi"
          subtitle="Ajans başvurunuzu tamamlayın, davetlerinizi yönetin veya ekibimizle iletişime geçin."
          actions={
            <Link to="/contact" className="btn btn-soft">
              <span>Bize ulaşın</span>
            </Link>
          }
        />

        {meError && <Alert kind="error">{meError}</Alert>}
        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {notice && (
          <Alert kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Alert>
        )}

        {(meLoading || (!me && !meError)) && <Loading label="Ajans bilgileri yükleniyor…" />}

        {activeMemberships.length > 0 && (
          <Alert kind="success">
            Aktif ajans üyeliğiniz var.{' '}
            <Link to="/">Panele gitmek için tıklayın</Link>.
          </Alert>
        )}

        {teamInvites.length > 0 && (
          <Card title="Ekip davetleri" subtitle="Bir ajans ekibine katılmak için daveti yanıtlayın.">
            <div className="list">
              {teamInvites.map((m) => (
                <div className="list-row" key={m.member_id}>
                  <div className="list-main">
                    <strong>{m.agency_name}</strong>
                    <span className="muted-sm">Rol: {m.role}</span>
                  </div>
                  <div className="list-actions">
                    <Button
                      size="sm"
                      loading={busyId === m.member_id}
                      onClick={() => respondTeam(m.member_id, true)}
                    >
                      Kabul et
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      disabled={busyId === m.member_id}
                      onClick={() => respondTeam(m.member_id, false)}
                    >
                      Reddet
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {creatorInvites.length > 0 && (
          <Card title="İçerik üreticisi davetleri" subtitle="Ajansların size gönderdiği iş ortaklığı davetleri.">
            <div className="list">
              {creatorInvites.map((m) => (
                <div className="list-row" key={m.membership_id}>
                  <div className="list-main">
                    <strong>{m.agency_name}</strong>
                    <span className="muted-sm">
                      Durum: {lookup(CREATOR_STATUS, m.creator_status, CREATOR_STATUS.invited).label}
                      {m.exclusive ? ' · Münhasır' : ''}
                    </span>
                  </div>
                  <div className="list-actions">
                    <Button
                      size="sm"
                      loading={busyId === m.membership_id}
                      onClick={() => respondCreator(m.membership_id, true)}
                    >
                      Kabul et
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      disabled={busyId === m.membership_id}
                      onClick={() => respondCreator(m.membership_id, false)}
                    >
                      Reddet
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {showStatusCard && app && (
          <ApplicationStatusCard
            application={app}
            onRefresh={refreshMe}
            onNewApplication={() => setCreatingNew(true)}
          />
        )}

        {showForm && (
          <ApplicationForm
            key={app?.id ?? 'new'}
            initial={isDraft ? app : null}
            defaultEmail={email}
            onDone={async (formNotice) => {
              setCreatingNew(false);
              if (formNotice) setNotice(formNotice);
              await refreshMe();
            }}
          />
        )}

        {creatingNew && app && (
          <div>
            <Button variant="soft" onClick={() => setCreatingNew(false)}>
              Mevcut başvuruya dön
            </Button>
          </div>
        )}

        <Card title="Yardıma mı ihtiyacınız var?" subtitle="Banka bilgileri, ödeme, doğrulama veya teknik konularda ekibimize yazın.">
          <p className="muted">
            Talebinizi ilettiğinizde ekibimiz en kısa sürede sizinle iletişime geçer. Yanıtlar bildirimlerinize ve bu
            sayfadaki talep listenize düşer.
          </p>
          <div className="form-actions">
            <Link to="/contact" className="btn btn-primary">
              <span>İletişim talebi oluştur</span>
            </Link>
            <a href="https://sigochat.com/legal/agency" target="_blank" rel="noreferrer" className="btn btn-soft">
              <span>Ajans politikası</span>
            </a>
          </div>
        </Card>
      </div>
    </SimpleLayout>
  );
}
