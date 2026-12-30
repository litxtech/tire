import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { friendlyError, rpc } from '../lib/rpc';
import { useAsync } from '../lib/hooks';
import { formatDateTime } from '../lib/format';
import { Badge, Card, ErrorBox, Field, InfoBanner, Loading } from './ui';

/**
 * Web mağazası bağlantısı (20270228890000_web_checkout_linkout_gate.sql).
 *
 * Kripto kartından ayrıldığı yer: burada liste bir İZİN listesidir. Boş ülke
 * listesi "herkes görür" değil, "hiç kimse görmez" demektir. Sebep: Google
 * Play External Content Links yalnızca ABD içindir ve kayıt + onay ister;
 * Apple'ın external purchase entitlement bölgesi AB + BR + JP'dir. Onaysız
 * açmak iki mağazada da steering ihlali sayılır, bu yüzden kartın uyarı
 * bandı bunu söylemek zorundadır.
 *
 * Kart kendi verisini çeker; migration uygulanmamışsa sunucu fonksiyonu
 * bulunamaz ve kart hata bannerı yerine tamamen gizlenir.
 */

interface WebLinkoutSettings {
  enabled: boolean | null;
  countries: string[] | null;
  platforms: string[] | null;
  url: string | null;
  updated_at: string | null;
  allowed_platform_options: string[] | null;
  program_notes?: Record<string, string> | null;
}

const COUNTRY_LIST_PATTERN = /^([A-Z]{2}(,[A-Z]{2})*)?$/;
const HTTPS_URL_PATTERN = /^https:\/\/[A-Za-z0-9._~-]+(:[0-9]{1,5})?(\/|\?|$)/;
const PLATFORM_OPTIONS = [
  { value: 'android', label: 'Android derlemesi' },
  { value: 'ios', label: 'iOS derlemesi' },
];

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values));
}

function joined(values: string[]): string {
  return [...values].sort().join(',');
}

/** Türkçe locale 'i' → 'İ' yapıp iki harfli kalıbı bozduğu için düz toUpperCase. */
function normalizeCodes(raw: string): string[] {
  return dedupe(
    raw
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  );
}

function normalizePlatforms(values: (string | null | undefined)[] | null | undefined): string[] {
  return dedupe(
    (values ?? []).map((value) => (value ?? '').trim().toLowerCase()).filter(Boolean),
  );
}

function isMissingRail(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.includes('Could not find the function') || raw.includes('schema cache');
}

export function WebLinkoutCard({ canManage }: { canManage: boolean }) {
  const { hasPermission } = useAuth();
  if (!hasPermission('finance.view')) return null;
  return <WebLinkoutSettingsBody canManage={canManage} />;
}

function WebLinkoutSettingsBody({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<WebLinkoutSettings>(
    () => rpc<WebLinkoutSettings>('admin_get_web_linkout_settings'),
    [],
  );
  const [enabled, setEnabled] = useState(false);
  const [countriesRaw, setCountriesRaw] = useState('US');
  const [platforms, setPlatforms] = useState<string[]>(['android']);
  const [url, setUrl] = useState('https://sigochat.com/app/coins');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const baseline = useMemo(
    () => ({
      enabled: Boolean(data?.enabled),
      countries: joined(normalizeCodes((data?.countries ?? []).join(','))),
      platforms: joined(normalizePlatforms(data?.platforms)),
      url: (data?.url ?? '').trim(),
    }),
    [data],
  );

  useEffect(() => {
    if (!data) return;
    setEnabled(Boolean(data.enabled));
    setCountriesRaw(normalizeCodes((data.countries ?? []).join(',')).join(', '));
    setPlatforms(normalizePlatforms(data.platforms));
    setUrl(data.url ?? '');
    setReason('');
  }, [data]);

  const pendingCountries = normalizeCodes(countriesRaw);
  const countriesValid = COUNTRY_LIST_PATTERN.test(pendingCountries.join(','));
  const urlValid = HTTPS_URL_PATTERN.test(url.trim()) && url.trim().length <= 300;
  const unchanged =
    enabled === baseline.enabled &&
    joined(pendingCountries) === baseline.countries &&
    joined(platforms) === baseline.platforms &&
    url.trim() === baseline.url;

  async function save() {
    if (!canManage || busy) return;
    if (!countriesValid) {
      setFormError('Ülke kodları ikişer büyük harf olmalı ve virgülle ayrılmalıdır (ör. US, DE).');
      return;
    }
    if (pendingCountries.length > 250) {
      setFormError('En fazla 250 ülke kodu girilebilir.');
      return;
    }
    if (!urlValid) {
      setFormError('Bağlantı https:// ile başlayan geçerli bir adres olmalıdır (en fazla 300 karakter).');
      return;
    }
    if (enabled && (!pendingCountries.length || !platforms.length)) {
      setFormError('Anahtar açıksa en az bir ülke ve bir mağaza derlemesi seçmelisin.');
      return;
    }
    if (reason.trim().length < 3) {
      setFormError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await rpc('admin_set_web_linkout_settings', {
        p_enabled: enabled,
        p_countries: pendingCountries,
        p_platforms: platforms,
        p_url: url.trim(),
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice('Web mağazası bağlantısı ayarları güncellendi ve denetim kaydına yazıldı.');
      reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!data && loading) {
    return (
      <Card title="Web mağazası bağlantısı" subtitle="Coin satın almayı web sitesine yönlendirme.">
        <Loading />
      </Card>
    );
  }
  if (!data && error) {
    if (isMissingRail(error)) return null;
    return (
      <Card title="Web mağazası bağlantısı" subtitle="Coin satın almayı web sitesine yönlendirme.">
        <ErrorBox error={friendlyError(error)} onRetry={reload} />
      </Card>
    );
  }
  if (!data) return null;

  return (
    <Card
      title="Web mağazası bağlantısı"
      subtitle={
        data.updated_at
          ? `Uygulama içindeki "web mağazasında daha ucuz" bağlantısı. Son güncelleme: ${formatDateTime(
              data.updated_at,
            )}`
          : 'Uygulama içindeki "web mağazasında daha ucuz" bağlantısı; henüz değiştirilmedi.'
      }
      actions={<Badge tone={enabled ? 'green' : 'gray'}>{enabled ? 'açık' : 'kapalı'}</Badge>}
    >
      <InfoBanner tone="warning">
        Bu bağlantı mağaza dışı ödemeye yönlendirir ve <strong>izin listesi</strong> ile çalışır:
        listeye yazılmayan hiçbir ülkede, hiçbir derlemede görünmez. Google Play External Content
        Links programı yalnızca ABD içindir, kayıt ve onay ister ve işlemler için servis ücreti
        alır; Apple’ın external purchase entitlement’ı AB ülkeleri + Brezilya + Japonya içindir ve
        ayrıca başvuru gerektirir. Onay gelmeden anahtarı açmak iki mağazada da ihlal anlamına
        gelir.
      </InfoBanner>

      <div className="field checks" style={{ marginTop: 12 }}>
        <label className="check-row">
          <input
            type="checkbox"
            checked={enabled}
            disabled={!canManage || busy}
            onChange={(event) => {
              setEnabled(event.target.checked);
              setNotice(null);
            }}
          />
          <span>Bağlantıyı göster (genel anahtar)</span>
        </label>
        <small className="muted">
          Kapatırsan izin listesi ne olursa olsun hiçbir kullanıcı bağlantıyı görmez. Cüzdan ve
          mağaza içi satın alma aynen devam eder; bu yalnızca bir bilgi bağlantısıdır.
        </small>
      </div>

      <div className="field checks">
        <span>Gösterileceği mağaza derlemeleri</span>
        {PLATFORM_OPTIONS.map((option) => (
          <label key={option.value} className="check-row">
            <input
              type="checkbox"
              checked={platforms.includes(option.value)}
              disabled={!canManage || busy}
              onChange={() => {
                setPlatforms((list) =>
                  list.includes(option.value)
                    ? list.filter((item) => item !== option.value)
                    : [...list, option.value],
                );
                setNotice(null);
              }}
            />
            <span>{option.label}</span>
          </label>
        ))}
        <small className="muted">
          Android = Google Play External Content Links (ABD), iOS = Apple external purchase
          entitlement (AB + BR + JP). Hiçbirini seçmezsen bağlantı hiçbir derlemede görünmez.
        </small>
      </div>

      <Field
        label="İzinli ülke kodları"
        hint="Virgülle ayrılmış iki harfli büyük kodlar. Bu liste bir blok listesi değil, İZİN listesidir; yazılmayan ülkede bağlantı görünmez."
      >
        <input
          value={countriesRaw}
          disabled={!canManage || busy}
          maxLength={800}
          placeholder="US"
          onChange={(event) => {
            setCountriesRaw(event.target.value.toUpperCase());
            setNotice(null);
          }}
        />
        <small className="muted">
          {pendingCountries.length
            ? `Seçili: ${pendingCountries.join(', ')}`
            : 'Liste boş; bağlantı hiçbir ülkede gösterilmez.'}
        </small>
      </Field>
      {!countriesValid && (
        <div className="alert error">
          Ülke kodları ikişer büyük harf olmalı ve virgülle ayrılmalıdır (ör. US, DE).
        </div>
      )}

      <Field
        label="Web mağazası adresi"
        hint="Yalnızca https kabul edilir. Coin sayfası: https://sigochat.com/app/coins"
      >
        <input
          value={url}
          disabled={!canManage || busy}
          maxLength={300}
          placeholder="https://sigochat.com/app/coins"
          onChange={(event) => {
            setUrl(event.target.value.trim());
            setNotice(null);
          }}
        />
      </Field>
      {!urlValid && <div className="alert error">Bağlantı https:// ile başlamalı ve en fazla 300 karakter olmalıdır.</div>}

      {formError && <div className="alert error">{formError}</div>}
      {notice && <div className="alert success">{notice}</div>}

      {canManage ? (
        <>
          <Field label="Gerekçe" required>
            <textarea
              rows={2}
              value={reason}
              disabled={busy}
              placeholder="Örn. Play External Content Links kaydı onaylandı, US/Android için açılıyor"
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <button
            className="btn primary"
            onClick={save}
            disabled={busy || unchanged || !countriesValid || !urlValid}
          >
            {busy ? 'Kaydediliyor…' : 'Web mağazası bağlantısını kaydet'}
          </button>
        </>
      ) : (
        <p className="muted small">
          Değiştirmek için <code>finance.settings</code> yetkisi gerekir; her değişiklik gerekçeyle
          denetim kaydına yazılır.
        </p>
      )}
    </Card>
  );
}
