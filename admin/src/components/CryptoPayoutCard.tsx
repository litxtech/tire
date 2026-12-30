import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { friendlyError, rpc } from '../lib/rpc';
import { useAsync } from '../lib/hooks';
import { formatDateTime } from '../lib/format';
import {
  CRYPTO_ASSET_OPTIONS,
  CRYPTO_NETWORK_OPTIONS,
  CRYPTO_PLATFORM_OPTIONS,
} from '../lib/labels';
import { Badge, Card, ErrorBox, Field, InfoBanner, Loading } from './ui';

/**
 * Kripto ödeme adresleri (20270228860000_crypto_payout_rail.sql).
 *
 * Bu kart bir VARŞ ADRESİ rayını yönetir: kazanç USD minor olarak hesaplanmaya
 * devam eder, coin kripto'ya çevrilmez, burada kur veya bakiye gösterilmez.
 * Ödeme manuel yapılır, işlem kanıtı çekim talebindeki sağlayıcı referansına
 * yazılır. Varsayılan kapalıdır ve kapalı ülke listesi boşaltılamaz.
 *
 * Kart kendi verisini çeker; migration henüz uygulanmamışsa sunucu fonksiyonu
 * bulunamaz ve kart hata bannerı yerine tamamen gizlenir.
 */

interface CryptoPayoutSettings {
  enabled: boolean | null;
  assets: string[] | null;
  networks: string[] | null;
  blocked_countries: string[] | null;
  blocked_platforms: string[] | null;
  updated_at: string | null;
  allowed_asset_options: string[] | null;
  allowed_network_options: string[] | null;
  allowed_platform_options: string[] | null;
}

/** Sunucu kalıbıyla aynı: boş veya VIRGUL ile ayrılmış iki harfli büyük kodlar. */
const COUNTRY_LIST_PATTERN = /^([A-Z]{2}(,[A-Z]{2})*)?$/;

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values));
}

/** Sıra-duyarsız karşılaştırma: kapama/açama dokunmak "değişiklik" sayılmaz. */
function joined(values: string[]): string {
  return [...values].sort().join(',');
}

function normalizeAssets(values: (string | null | undefined)[] | null | undefined): string[] {
  return dedupe((values ?? []).map((value) => (value ?? '').trim().toLowerCase()).filter(Boolean));
}

/**
 * Ülke kodları ASCII iki harftir; `toLocaleUpperCase('tr-TR')` kullanmak 'i'
 * harfini 'İ' yapıp kalıbı bozduğu için düz toUpperCase tercih edilir.
 */
function normalizeCodes(raw: string): string[] {
  return dedupe(
    raw
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  );
}

/** Sunucu seçenek listesi yoksa (eski şema) panelin sabit seçenekleri kullanılır. */
function allows(allowed: string[] | null | undefined, value: string): boolean {
  if (!allowed || allowed.length === 0) return true;
  return allowed.some((item) => item.trim().toLowerCase() === value);
}

/**
 * Migration henüz uygulanmamışsa PostgREST PGRST202 döndürür. Bu ray canlı
 * veritabanında henüz yok; ekran kırmızı hata yerine hiç görünmemelidir.
 */
function isMissingRail(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.includes('Could not find the function') || raw.includes('schema cache');
}

/**
 * Okuma `finance.view`, yazma `finance.settings` ister. Yetkisi olmayan
 * operatöre gereksiz hata bannerı göstermemek için kart hiç çekim yapmaz.
 */
export function CryptoPayoutCard({ canManage }: { canManage: boolean }) {
  const { hasPermission } = useAuth();
  if (!hasPermission('finance.view')) return null;
  return <CryptoPayoutSettingsBody canManage={canManage} />;
}

function CryptoPayoutSettingsBody({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<CryptoPayoutSettings>(
    () => rpc<CryptoPayoutSettings>('admin_get_crypto_payout_settings'),
    [],
  );
  const [enabled, setEnabled] = useState(false);
  const [assets, setAssets] = useState<string[]>([]);
  const [networks, setNetworks] = useState<string[]>([]);
  const [blockedRaw, setBlockedRaw] = useState('');
  const [blockedPlatforms, setBlockedPlatforms] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const baseline = useMemo(
    () => ({
      enabled: Boolean(data?.enabled),
      assets: joined(normalizeAssets(data?.assets)),
      networks: joined(normalizeAssets(data?.networks)),
      blocked: joined(normalizeCodes((data?.blocked_countries ?? []).join(','))),
      platforms: joined(normalizeAssets(data?.blocked_platforms)),
    }),
    [data],
  );

  useEffect(() => {
    if (!data) return;
    setEnabled(Boolean(data.enabled));
    setAssets(normalizeAssets(data.assets));
    setNetworks(normalizeAssets(data.networks));
    setBlockedRaw(normalizeCodes((data.blocked_countries ?? []).join(',')).join(', '));
    setBlockedPlatforms(normalizeAssets(data.blocked_platforms));
    setReason('');
  }, [data]);

  const assetOptions = useMemo(
    () => CRYPTO_ASSET_OPTIONS.filter((option) => allows(data?.allowed_asset_options, option.value)),
    [data],
  );
  const networkOptions = useMemo(
    () => CRYPTO_NETWORK_OPTIONS.filter((option) => allows(data?.allowed_network_options, option.value)),
    [data],
  );

  const platformOptions = useMemo(
    () => CRYPTO_PLATFORM_OPTIONS.filter((option) => allows(data?.allowed_platform_options, option.value)),
    [data],
  );

  const pendingBlocked = normalizeCodes(blockedRaw);
  const blockedValid = COUNTRY_LIST_PATTERN.test(pendingBlocked.join(','));
  const unchanged =
    enabled === baseline.enabled &&
    joined(normalizeAssets(assets)) === baseline.assets &&
    joined(normalizeAssets(networks)) === baseline.networks &&
    joined(pendingBlocked) === baseline.blocked &&
    joined(normalizeAssets(blockedPlatforms)) === baseline.platforms;

  function toggle(list: string[], value: string, setter: (next: string[]) => void) {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  async function save() {
    if (!canManage || busy) return;
    if (!assets.length) {
      setFormError('En az bir varlık seçmelisin (USDT veya USDC).');
      return;
    }
    if (!networks.length) {
      setFormError('En az bir ağ seçmelisin (TRON, Ethereum veya Polygon).');
      return;
    }
    if (!COUNTRY_LIST_PATTERN.test(pendingBlocked.join(','))) {
      setFormError('Ülke kodları ikişer büyük harf olmalı ve virgülle ayrılmalıdır (ör. TR, NG).');
      return;
    }
    if (pendingBlocked.length > 250) {
      setFormError('En fazla 250 ülke kodu girilebilir.');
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
      await rpc('admin_set_crypto_payout_settings', {
        p_enabled: enabled,
        p_assets: assets,
        p_networks: networks,
        p_blocked_countries: pendingBlocked,
        p_blocked_platforms: blockedPlatforms,
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice('Kripto ödeme adresi ayarları güncellendi ve denetim kaydına yazıldı.');
      reload();
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!data && loading) {
    return (
      <Card title="Kripto ödeme adresleri" subtitle="USDT/USDC varış adresleri.">
        <Loading />
      </Card>
    );
  }
  if (!data && error) {
    // Ray sunucuda yoksa kartı gösterme; migration uygulanınca kendiliğinden gelir.
    if (isMissingRail(error)) return null;
    return (
      <Card title="Kripto ödeme adresleri" subtitle="USDT/USDC varış adresleri.">
        <ErrorBox error={friendlyError(error)} onRetry={reload} />
      </Card>
    );
  }
  if (!data) return null;

  return (
    <Card
      title="Kripto ödeme adresleri"
      subtitle={
        data.updated_at
          ? `Kullanıcı ve ajansların kaydedebildiği USDT/USDC varış adresleri. Son güncelleme: ${formatDateTime(
              data.updated_at,
            )}`
          : 'Kullanıcı ve ajansların kaydedebildiği USDT/USDC varış adresleri; henüz kaydetme yapılmadı.'
      }
      actions={<Badge tone={enabled ? 'green' : 'gray'}>{enabled ? 'açık' : 'kapalı'}</Badge>}
    >
      <InfoBanner tone="info">
        Kazanç USD olarak hesaplanmaya devam eder; kripto yalnızca ödemenin ulaşacağı <strong>varış
        adresidir</strong>. Kur, fiyat veya kripto bakiyesi gösterilmez ve ödeme elle tamamlanır. Bu
        seçenek Türkiye’de sunulmaz; TCMB ödemede kripto kullanımını yasakladığı için kapalı ülke
        listesinde <code>TR</code> sabit kalır.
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
          <span>Kripto varış adresi kaydına izin ver</span>
        </label>
        <small className="muted">
          Kapatırsan yeni kripto varışlı çekim talebi oluşturulamaz; mevcut açık talepler yine de
          ödenir. Kayıtlı adresler silinmez.
        </small>
      </div>

      <div className="form-grid two">
        <div className="field checks">
          <span>Varlıklar</span>
          {assetOptions.map((option) => (
            <label key={option.value} className="check-row">
              <input
                type="checkbox"
                checked={assets.includes(option.value)}
                disabled={!canManage || busy}
                onChange={() => toggle(assets, option.value, setAssets)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {assetOptions.length === 0 && <small className="muted">Sunucuda tanımlı varlık yok.</small>}
          <small className="muted">En az biri seçili kalmalı; stablecoin dışı varlık desteklenmez.</small>
        </div>
        <div className="field checks">
          <span>Ağlar</span>
          {networkOptions.map((option) => (
            <label key={option.value} className="check-row">
              <input
                type="checkbox"
                checked={networks.includes(option.value)}
                disabled={!canManage || busy}
                onChange={() => toggle(networks, option.value, setNetworks)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {networkOptions.length === 0 && <small className="muted">Sunucuda tanımlı ağ yok.</small>}
          <small className="muted">Kullanıcı adresi seçtiği ağın biçimine uymak zorundadır.</small>
        </div>
      </div>

      <div className="field checks">
        <span>Mağaza derlemesi acil kapısı</span>
        {platformOptions.map((option) => (
          <label key={option.value} className="check-row">
            <input
              type="checkbox"
              checked={blockedPlatforms.includes(option.value)}
              disabled={!canManage || busy}
              onChange={() => {
                toggle(blockedPlatforms, option.value, setBlockedPlatforms);
                setNotice(null);
              }}
            />
            <span>{option.label} kaydını engelle</span>
          </label>
        ))}
        <small className="muted">
          İşaretli derlemeden yeni kripto adresi eklenemez; mağaza incelemesinde tek tuşla geri
          alınır. Kayıtlı adresler ve onların ödemeleri etkilenmez, kazanç USD olarak yazılmaya
          devam eder.
        </small>
      </div>

      <Field
        label="Kapalı ülke kodları"
        hint="Virgülle ayrılmış iki harfli kodlar. Bu ülkedeki kullanıcı ve ajanslar kripto varış adresi kaydedemez; banka rayı çalışmaya devam eder."
      >
        <input
          value={blockedRaw}
          disabled={!canManage || busy}
          maxLength={800}
          placeholder="TR"
          onChange={(event) => {
            // Düz toUpperCase: Türkçe locale 'i' → 'İ' yapıp iki harfli kalıbı bozar.
            setBlockedRaw(event.target.value.toUpperCase());
            setNotice(null);
          }}
        />
        <small className="muted">
          {pendingBlocked.length
            ? `Seçili: ${pendingBlocked.join(', ')}`
            : 'Liste boş; hiçbir ülke kripto ödeme için kapatılmadı.'}
        </small>
      </Field>
      {!blockedValid && (
        <div className="alert error">
          Ülke kodları ikişer büyük harf olmalı ve virgülle ayrılmalıdır (ör. TR, NG).
        </div>
      )}

      {formError && <div className="alert error">{formError}</div>}
      {notice && <div className="alert success">{notice}</div>}

      {canManage ? (
        <>
          <Field label="Gerekçe" required>
            <textarea
              rows={2}
              value={reason}
              disabled={busy}
              placeholder="Örn. ödeme ortağı stablecoin rayını doğruladı, TR hariç açılıyor"
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <button
            className="btn primary"
            onClick={save}
            disabled={busy || unchanged || !blockedValid || !assets.length || !networks.length}
          >
            {busy ? 'Kaydediliyor…' : 'Kripto ödeme ayarlarını kaydet'}
          </button>
        </>
      ) : (
        <p className="muted small">
          Değiştirmek için <code>finance.settings</code> yetkisi gerekir; bu ayar gerekçeyle denetim
          kaydına yazılır.
        </p>
      )}
    </Card>
  );
}
