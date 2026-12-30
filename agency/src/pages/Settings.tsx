import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorBlock,
  Field,
  Loading,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui';
import { fetchAgencySettings, updateAgencySettings } from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { useAsync } from '../lib/hooks';
import { AGENCY_STATUS, VERIFICATION_STATUS, lookup } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencySettings } from '../lib/types';

const LANGUAGE_NAMES: Record<string, string> = {
  tr: 'Türkçe',
  en: 'İngilizce',
  de: 'Almanca',
  fr: 'Fransızca',
  es: 'İspanyolca',
  ar: 'Arapça',
  ru: 'Rusça',
  pt: 'Portekizce',
  ja: 'Japonca',
  ko: 'Korece',
  zh: 'Çince',
  hi: 'Hintçe',
  id: 'Endonezce',
  fa: 'Farsça',
  fil: 'Filipince',
  ms: 'Malayca',
  th: 'Tayca',
};

const LANGUAGE_CODES = Object.keys(LANGUAGE_NAMES);

function countryName(code: string): string {
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? c.nameTr : code;
}

export default function Settings() {
  const { activeAgencyId, capabilities, refreshMe } = useAuth();
  const agencyId = activeAgencyId as string;
  const canEdit = capabilities.manageSettings;

  const query = useAsync(() => fetchAgencySettings(agencyId), [agencyId]);
  const agency = query.data?.agency;

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryLanguage, setPrimaryLanguage] = useState('tr');
  const [countries, setCountries] = useState<string[]>([]);
  const [addCountry, setAddCountry] = useState('');
  const [hydratedId, setHydratedId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!agency) return;
    if (hydratedId === agency.id) return;
    setName(agency.name ?? '');
    setLegalName(agency.legal_name ?? '');
    setDescription(agency.description ?? '');
    setWebsite(agency.website_url ?? '');
    setContactEmail(agency.contact_email ?? '');
    setContactPhone(agency.contact_phone ?? '');
    setLogoUrl(agency.logo_url ?? '');
    setPrimaryLanguage(agency.primary_language ?? 'tr');
    const base = agency.operating_countries && agency.operating_countries.length > 0
      ? agency.operating_countries
      : [agency.country_code];
    setCountries(base);
    setHydratedId(agency.id);
  }, [agency, hydratedId]);

  const countryOptions = useMemo(
    () => COUNTRIES.filter((c) => c.active).slice().sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    []
  );

  const addOperatingCountry = () => {
    if (!addCountry) return;
    setCountries((prev) => (prev.includes(addCountry) ? prev : [...prev, addCountry]));
    setAddCountry('');
  };

  const removeOperatingCountry = (code: string) => {
    setCountries((prev) => prev.filter((c) => c !== code));
  };

  const save = async () => {
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 120) {
      setFormError('Ajans adı 2-120 karakter olmalıdır.');
      return;
    }
    const cleanSite = website.trim();
    if (cleanSite && !/^https?:\/\//i.test(cleanSite)) {
      setFormError('Web sitesi adresi http:// veya https:// ile başlamalıdır.');
      return;
    }
    const cleanEmail = contactEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('İletişim e-postası geçerli görünmüyor.');
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    setError(null);
    try {
      const patch: Record<string, unknown> = {
        name: cleanName,
        legal_name: legalName.trim() || null,
        description: description.trim() || null,
        website_url: cleanSite || null,
        contact_email: cleanEmail || null,
        contact_phone: contactPhone.trim() || null,
        logo_url: logoUrl.trim() || null,
        operating_countries: countries,
        primary_language: primaryLanguage,
      };
      const saved = await updateAgencySettings(agencyId, patch);
      const ag = saved?.agency;
      if (ag) {
        setName(ag.name ?? '');
        setLegalName(ag.legal_name ?? '');
        setDescription(ag.description ?? '');
        setWebsite(ag.website_url ?? '');
        setContactEmail(ag.contact_email ?? '');
        setContactPhone(ag.contact_phone ?? '');
        setLogoUrl(ag.logo_url ?? '');
        setPrimaryLanguage(ag.primary_language ?? 'tr');
        if (ag.operating_countries && ag.operating_countries.length > 0) setCountries(ag.operating_countries);
      }
      setNotice('Ajans ayarları kaydedildi.');
      await refreshMe();
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const agStatus = lookup(AGENCY_STATUS, agency?.status, AGENCY_STATUS.pending);
  const verStatus = lookup(VERIFICATION_STATUS, agency?.verification_status, VERIFICATION_STATUS.unverified);

  return (
    <div className="stack">
      <PageHeader
        title="Ayarlar"
        subtitle="Ajans profili, iletişim bilgileri ve faaliyet ülkeleri."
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
      {error && (
        <Alert kind="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {agency && (
        <>
          {!canEdit && (
            <Alert kind="info">
              Ajans ayarlarını yalnızca ajans sahibi ve yönetici rolü değiştirebilir. Bu sayfayı görüntülüyorsunuz.
            </Alert>
          )}

          <Card title="Ajans kimliği">
            <div className="kv-grid">
              <div className="kv">
                <span className="kv-label">Ajans durumu</span>
                <span className="kv-value">
                  <Badge tone={agStatus.tone}>{agStatus.label}</Badge>
                </span>
              </div>
              <div className="kv">
                <span className="kv-label">Doğrulama durumu</span>
                <span className="kv-value">
                  <Badge tone={verStatus.tone}>{verStatus.label}</Badge>
                </span>
              </div>
              <div className="kv">
                <span className="kv-label">Merkez ülke</span>
                <span className="kv-value">{countryName(agency.country_code)} ({agency.country_code})</span>
              </div>
              <div className="kv">
                <span className="kv-label">Ajans kimliği / slug</span>
                <span className="kv-value mono">{agency.slug ?? agency.id.slice(0, 8)}</span>
              </div>
              <div className="kv">
                <span className="kv-label">Kayıt tarihi</span>
                <span className="kv-value">{new Date(agency.created_at).toLocaleDateString('tr-TR')}</span>
              </div>
            </div>
          </Card>

          <Card title="Profil bilgileri">
            <div className="form">
              {formError && (
                <Alert kind="error" onClose={() => setFormError(null)}>
                  {formError}
                </Alert>
              )}
              <div className="form-grid-2">
                <Field label="Ajans adı" required>
                  <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={120} disabled={!canEdit} />
                </Field>
                <Field label="Ünvan (tüzel ad)" hint="Resmi sözleşmelerde kullanılır.">
                  <TextInput value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={160} disabled={!canEdit} />
                </Field>
              </div>
              <Field label="Açıklama" hint="Ajansınızı kısaca tanıtın (en fazla 600 karakter).">
                <TextArea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={600}
                  disabled={!canEdit}
                />
              </Field>
              <div className="form-grid-2">
                <Field label="Web sitesi">
                  <TextInput
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    maxLength={200}
                    placeholder="https://ornek.com"
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="Logo adresi (URL)">
                  <TextInput
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    maxLength={300}
                    placeholder="https://…/logo.png"
                    disabled={!canEdit}
                  />
                </Field>
              </div>
              <div className="form-grid-2">
                <Field label="İletişim e-postası" hint="Doğrulama ve ödeme bildirimleri için kullanılır.">
                  <TextInput
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    maxLength={160}
                    placeholder="iletisim@ajansiniz.com"
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="İletişim telefonu">
                  <TextInput
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    maxLength={40}
                    placeholder="+90…"
                    disabled={!canEdit}
                  />
                </Field>
              </div>
              <div className="form-grid-2">
                <Field label="Ana dil" required>
                  <SelectInput value={primaryLanguage} onChange={(e) => setPrimaryLanguage(e.target.value)} disabled={!canEdit}>
                    {LANGUAGE_CODES.map((code) => (
                      <option key={code} value={code}>
                        {LANGUAGE_NAMES[code]} ({code})
                      </option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="Faaliyet ülkeleri" hint="En az bir ülke seçin; birden fazla ekleyebilirsiniz.">
                  <div className="inline-add">
                    <SelectInput value={addCountry} onChange={(e) => setAddCountry(e.target.value)} disabled={!canEdit}>
                      <option value="">Ülke ekle…</option>
                      {countryOptions
                        .filter((c) => !countries.includes(c.code))
                        .map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.nameTr} ({c.code})
                          </option>
                        ))}
                    </SelectInput>
                    <Button variant="soft" icon="plus" disabled={!canEdit || !addCountry} onClick={addOperatingCountry}>
                      Ekle
                    </Button>
                  </div>
                </Field>
              </div>
              <div className="tag-list">
                {countries.length === 0 && <span className="muted-sm">Henüz ülke eklenmedi.</span>}
                {countries.map((code) => (
                  <span key={code} className="tag tag-country">
                    {countryName(code)} ({code})
                    {canEdit && (
                      <button
                        type="button"
                        className="tag-remove"
                        aria-label={`${code} ülkesini kaldır`}
                        onClick={() => removeOperatingCountry(code)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="form-actions">
                <Button icon="check" loading={busy} disabled={!canEdit} onClick={save}>
                  Ayarları kaydet
                </Button>
              </div>
              <p className="form-note">
                Ajans adı, ülke ve faaliyet ülkelerindeki değişiklikler inceleme kapsamında olabilir; komisyon planı ve
                oranlar bu ekrandan değiştirilemez (Sigo ekibi tarafından yönetilir).
              </p>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
