import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  ReasonModal,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import {
  APP_LAUNCH_MODES,
  APP_LAUNCH_OPTIONS,
  appLaunchKeyOr,
  appLaunchLabel,
  appLaunchModeLabel,
  appLaunchModeOr,
  type AppLaunchKey,
  type AppLaunchMode,
} from '../lib/appLaunch';
import { formatDateTime, formatPercentBps } from '../lib/format';
import {
  APP_STORE_URL,
  MAX_UPDATE_NOTE,
  PLAY_STORE_URL,
  UPDATE_GATE_PLATFORMS,
  isValidVersion,
  noteOr,
  updateGatePlatformLabel,
  updateGatePlatformOr,
  versionOr,
  type UpdateGatePlatform,
} from '../lib/appUpdate';
import { PartnerBanksCard } from '../components/PartnerBanksCard';
import { MostLovedCard } from '../components/MostLovedCard';
import { DiscoverWindowSizeCard } from '../components/DiscoverWindowSizeCard';
import { CryptoPayoutCard } from '../components/CryptoPayoutCard';
import { WebLinkoutCard } from '../components/WebLinkoutCard';
import { WelcomeCallCard } from '../components/WelcomeCallCard';
import { PERMISSION_LABELS, ROLE_LABELS, type AdminRole } from '../lib/types';
import {
  getGateCode,
  hasGateCode,
  setGateCode as storeGateCode,
  resetAllVerifications,
} from '../lib/gateCode';

const LANGUAGE_OPTIONS = [
  ['en', 'English'],
  ['tr', 'Türkçe'],
  ['es', 'Español'],
  ['fil', 'Filipino'],
  ['ko', '한국어'],
  ['zh', '简体中文'],
  ['ar', 'العربية'],
  ['pt', 'Português (Brasil)'],
  ['hi', 'हिन्दी'],
  ['ja', '日本語'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['ru', 'Русский'],
  ['id', 'Bahasa Indonesia'],
  ['th', 'ไทย'],
  ['ms', 'Bahasa Melayu'],
  ['fa', 'فارسی'],
] as const;

const DEFAULT_DISCOVER_COUNTRY_ORDER = ['VE', 'CO', 'MA', 'EG', 'PH', 'TR'];

interface DiscoverCountryOption {
  code: string;
  name_en: string;
  name_tr: string;
}

interface DiscoverCountryOrderResponse {
  order: string[];
  countries: DiscoverCountryOption[];
  updated_at: string | null;
}

interface SupportChannelRow {
  channel: string;
  url: string;
  updated_at: string | null;
  updated_by: string | null;
}

interface SupportChannelsResponse {
  channels: SupportChannelRow[];
}

const TELEGRAM_URL_PATTERN =
  /^https:\/\/(t\.me|telegram\.me)\/(\+[A-Za-z0-9_-]{5,}|[A-Za-z0-9_]{3,})\/?$/;

function flagEmoji(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

interface PlatformSettings {
  platform: {
    default_language: string;
    min_call_price: number;
    max_call_price: number;
    support_email: string | null;
    maintenance_mode: boolean;
    app_launch_screen: string;
    app_launch_fallback_screen: string;
    app_launch_mode: string;
    /** Güncelleme kapısı (bkz. lib/appUpdate.ts). */
    min_supported_version: string;
    update_note_tr: string | null;
    update_note_en: string | null;
    update_gate_platform: string;
    updated_at: string;
  };
  finance: {
    commission_rate_bps: number | null;
    usd_per_coin_micros: number | null;
    bonus_spend_first: boolean;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    earnings_hold_hours: number | null;
    payout_provider: string | null;
    payout_cadence: 'weekly' | 'monthly';
    payout_weekday: number;
    payout_batch_day: number;
    distribution_ready: boolean;
  };
}

interface MemberRow {
  user_id: string;
  username: string;
  email: string;
  role: AdminRole;
  active: boolean;
  mfa_required: boolean;
  display_name: string | null;
  created_at: string;
  updated_at: string;
  permissions: string[];
}

interface Candidate {
  id: string;
  username: string;
  email: string;
  country_code: string | null;
}

type TabId = 'platform' | 'finance' | 'members' | 'security';

const ROLES: AdminRole[] = ['super_admin', 'admin', 'finance', 'moderator', 'support'];
const ALL_PERMISSIONS = Object.keys(PERMISSION_LABELS);

export function Settings() {
  const { hasPermission } = useAuth();
  const canManageAdmins = hasPermission('admins.manage');
  const allowedTabs: TabId[] = [
    'platform',
    'finance',
    ...(canManageAdmins ? (['members', 'security'] as const) : []),
  ];
  const [tab, setTab] = useTabParam<TabId>(allowedTabs, 'platform');
  const settings = useAsync<PlatformSettings>(() => rpc('admin_get_platform_settings'), []);

  return (
    <>
      <PageHeader
        title="Sistem Ayarları"
        subtitle="Merkezi platform ayarları. Finansal değişiklikler yetki, gerekçe ve denetim kaydı gerektirir."
      />

      <Tabs
        tabs={[
          { id: 'platform', label: 'Platform' },
          { id: 'finance', label: 'Finans Parametreleri' },
          ...(canManageAdmins ? [{ id: 'members' as const, label: 'Yöneticiler' }] : []),
          ...(canManageAdmins ? [{ id: 'security' as const, label: 'Güvenlik' }] : []),
        ]}
        active={tab}
        onChange={setTab}
      />

      {settings.loading && !settings.data && <Loading />}
      {settings.error && <ErrorBox error={settings.error} onRetry={settings.reload} />}

      {tab === 'platform' && settings.data && (
        <PlatformTab
          settings={settings.data}
          canManage={hasPermission('settings.manage')}
          onChanged={settings.reload}
        />
      )}
      {tab === 'finance' && settings.data && (
        <FinanceTab
          settings={settings.data}
          canManage={hasPermission('finance.settings')}
          onChanged={settings.reload}
        />
      )}
      {tab === 'members' && hasPermission('admins.manage') && <MembersTab canManage />}
      {tab === 'security' && hasPermission('admins.manage') && <SecurityTab />}
    </>
  );
}

function PlatformTab({
  settings,
  canManage,
  onChanged,
}: {
  settings: PlatformSettings;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [language, setLanguage] = useState(settings.platform.default_language);
  const [email, setEmail] = useState(settings.platform.support_email ?? '');
  const [maintenance, setMaintenance] = useState(settings.platform.maintenance_mode);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLanguage(settings.platform.default_language);
    setEmail(settings.platform.support_email ?? '');
    setMaintenance(settings.platform.maintenance_mode);
  }, [settings]);

  async function save() {
    if (reason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_update_platform_settings', {
        p_default_language: language,
        p_support_email: email.trim() || null,
        p_maintenance_mode: maintenance,
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice('Platform ayarları güncellendi.');
      onChanged();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="detail-grid">
      <Card title="Genel" subtitle={`Son güncelleme: ${formatDateTime(settings.platform.updated_at)}`}>
        <div className="form-grid">
          <Field label="Varsayılan dil" hint="Yeni hesaplar bu dille başlar. Mevcut tercihler korunur.">
            <select
              value={language}
              disabled={!canManage}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {LANGUAGE_OPTIONS.map(([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Destek e-postası" hint="Kullanıcı arayüzünde gösterilecek adres.">
            <input
              type="email"
              value={email}
              disabled={!canManage}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="destek@ornek.com"
            />
          </Field>
          <div className="field checks">
            <label className="check-row">
              <input
                type="checkbox"
                checked={maintenance}
                disabled={!canManage}
                onChange={(event) => setMaintenance(event.target.checked)}
              />
              <span>Bakım modu</span>
            </label>
            <small className="muted">
              Bakım modu bayrağı merkezi ayarlarda saklanır; mobil istemcinin bu bayrağı okuması ayrı
              bir sürümde ele alınmalıdır.
            </small>
          </div>
        </div>
        <InfoBanner tone="warning">
          Ayarlar sunucuda doğrulanır ve gerekçesiyle denetim kaydına yazılır. Para birimi ve ödeme
          sağlayıcısı kesinleşmeden varsayılan değerlerle aktif edilmez.
        </InfoBanner>
        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}
        {canManage ? (
          <>
            <Field label="Gerekçe" required>
              <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Ayarları kaydet'}
            </button>
          </>
        ) : (
          <p className="muted">Platform ayarlarını değiştirme yetkiniz yok.</p>
        )}
      </Card>

      <div style={{ gridColumn: '1 / -1' }}>
        <DiscoverCountryOrderCard canManage={canManage} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <MostLovedCard canManage={canManage} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <DiscoverWindowSizeCard canManage={canManage} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <AppLaunchCard platform={settings.platform} canManage={canManage} onChanged={onChanged} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <UpdateGateCard platform={settings.platform} canManage={canManage} onChanged={onChanged} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <SupportChannelsCard canManage={canManage} />
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <PartnerBanksCard canManage={canManage} />
      </div>

      <Card title="Fiyat ve dağıtım" subtitle="İlgili modüllerden yönetilir">
        <div className="mini-stats">
          <div>
            <span>Dakika ücreti aralığı</span>
            <strong>
              {settings.platform.min_call_price}–{settings.platform.max_call_price} coin/dk
            </strong>
          </div>
          <div>
            <span>Komisyon</span>
            <strong>{formatPercentBps(settings.finance.commission_rate_bps)}</strong>
          </div>
          <div>
            <span>USD/coin</span>
            <strong>
              {settings.finance.usd_per_coin_micros != null
                ? `$${(settings.finance.usd_per_coin_micros / 1_000_000).toFixed(6)}`
                : 'Tanımsız'}
            </strong>
          </div>
          <div>
            <span>Dağıtım</span>
            <strong>{settings.finance.distribution_ready ? 'Hazır' : 'Bekliyor'}</strong>
          </div>
        </div>
        <p className="muted small">
          Fiyat aralığı “Dakika Ücreti”, komisyon “Komisyon”, USD/coin ise Finans Parametreleri
          sekmesinden yönetilir.
        </p>
      </Card>
    </div>
  );
}

const WHATSAPP_NUMBER_PATTERN = /^[1-9]\d{7,14}$/;

/** Telefon girdisini wa.me rakamlarına çevirir; geçersizse null. */
function normalizeWhatsAppNumber(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = `90${digits.slice(1)}`;
  return WHATSAPP_NUMBER_PATTERN.test(digits) ? digits : null;
}

/** wa.me bağlantısından numarayı çıkarır. */
function whatsAppNumberFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const match = url.trim().match(/^https:\/\/wa\.me\/(\d{8,15})\/?$/i);
  return match ? match[1] : null;
}

function formatWhatsAppDisplay(number: string): string {
  if (number.startsWith('90') && number.length === 12) {
    return `+90 ${number.slice(2, 5)} ${number.slice(5, 8)} ${number.slice(8, 10)} ${number.slice(10, 12)}`;
  }
  return `+${number}`;
}

const DEFAULT_WHATSAPP_NUMBER = '905324494374';

function SupportChannelsCard({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<SupportChannelsResponse>(
    () => rpc<SupportChannelsResponse>('admin_get_support_channels'),
    []
  );
  const telegram = data?.channels.find((item) => item.channel === 'telegram');
  const whatsapp = data?.channels.find((item) => item.channel === 'whatsapp');
  const savedWhatsAppNumber = whatsAppNumberFromUrl(whatsapp?.url) ?? DEFAULT_WHATSAPP_NUMBER;
  const [url, setUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (telegram) setUrl(telegram.url);
  }, [telegram]);

  useEffect(() => {
    if (data) setWhatsappNumber(whatsAppNumberFromUrl(whatsapp?.url) ?? DEFAULT_WHATSAPP_NUMBER);
  }, [data, whatsapp?.url]);

  async function save() {
    if (!canManage || busy) return;
    const nextTelegram = url.trim();
    const nextWhatsApp = normalizeWhatsAppNumber(whatsappNumber);
    const telegramChanged = Boolean(telegram) ? nextTelegram !== telegram!.url : nextTelegram.length > 0;
    const whatsappChanged = nextWhatsApp !== null && nextWhatsApp !== savedWhatsAppNumber;

    if (!TELEGRAM_URL_PATTERN.test(nextTelegram)) {
      setActionError(
        'Bağlantı https://t.me/+davet veya https://t.me/kullanici biçiminde olmalıdır.',
      );
      return;
    }
    if (!nextWhatsApp) {
      setActionError(
        'WhatsApp numarası ülke koduyla birlikte 8-15 rakam olmalıdır. Örn. +90 532 449 43 74',
      );
      return;
    }
    if (!telegramChanged && !whatsappChanged) {
      setActionError('Kaydedilecek bir değişiklik yok.');
      return;
    }
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const saved: string[] = [];
      if (telegramChanged) {
        await rpc('admin_update_support_channel', {
          p_channel: 'telegram',
          p_url: nextTelegram,
          p_reason: reason.trim(),
        });
        saved.push('Telegram bağlantısı');
      }
      if (whatsappChanged) {
        await rpc('admin_update_support_channel', {
          p_channel: 'whatsapp',
          p_url: `https://wa.me/${nextWhatsApp}`,
          p_reason: reason.trim(),
        });
        saved.push('WhatsApp numarası');
      }
      setReason('');
      setNotice(`${saved.join(' ve ')} güncellendi. Uygulama yeni değeri otomatik alır.`);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Destek kanalları"
      subtitle="Uygulamadaki yardım merkezi, ayarlar ve giriş/kayıt ekranlarında görünen WhatsApp hattı ile Telegram bağlantısı. Değişiklik açık uygulamalara anında yansır."
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}
      {data && (
        <>
          <p className="muted small">
            WhatsApp düğmesi “Özellik Kontrolü” ekranındaki <code>support.whatsapp</code>{' '}
            anahtarıyla açılıp kapatılır. Telegram butonu <code>support.telegram</code> anahtarına
            bağlıdır.
            {telegram?.updated_at ? ` Telegram son güncelleme: ${formatDateTime(telegram.updated_at)}.` : ''}
            {whatsapp?.updated_at ? ` WhatsApp son güncelleme: ${formatDateTime(whatsapp.updated_at)}.` : ''}
          </p>
          <Field
            label="WhatsApp destek numarası"
            hint={`Ülke koduyla girin. Örn. +90 532 449 43 74 · Görünen biçim: ${formatWhatsAppDisplay(savedWhatsAppNumber)}`}
          >
            <input
              value={whatsappNumber}
              disabled={!canManage || busy}
              onChange={(event) => setWhatsappNumber(event.target.value)}
              placeholder="+90 5xx xxx xx xx"
              inputMode="tel"
            />
          </Field>
          <Field
            label="Telegram grup bağlantısı"
            hint="Örn. https://t.me/+xYwxJbFptYxkNzc0 veya https://t.me/kullaniciadi"
          >
            <input
              value={url}
              disabled={!canManage || busy}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://t.me/+..."
            />
          </Field>
          {canManage ? (
            <>
              {actionError && <div className="alert error">{actionError}</div>}
              {notice && <div className="alert success">{notice}</div>}
              <Field label="Gerekçe" required>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
              <button type="button" className="btn primary" onClick={save} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Destek kanallarını kaydet'}
              </button>
            </>
          ) : (
            <p className="muted small">Değiştirmek için ayarları yönetme yetkisi gerekir.</p>
          )}
        </>
      )}
    </Card>
  );
}

function AppLaunchCard({
  platform,
  canManage,
  onChanged,
}: {
  platform: {
    app_launch_screen: string;
    app_launch_fallback_screen: string;
    app_launch_mode: string;
    updated_at: string;
  };
  canManage: boolean;
  onChanged: () => void;
}) {
  const [screen, setScreen] = useState<AppLaunchKey>(appLaunchKeyOr(platform.app_launch_screen));
  const [fallback, setFallback] = useState<AppLaunchKey>(
    appLaunchKeyOr(platform.app_launch_fallback_screen)
  );
  const [mode, setMode] = useState<AppLaunchMode>(appLaunchModeOr(platform.app_launch_mode));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setScreen(appLaunchKeyOr(platform.app_launch_screen));
    setFallback(appLaunchKeyOr(platform.app_launch_fallback_screen));
    setMode(appLaunchModeOr(platform.app_launch_mode));
  }, [platform]);

  const activeMode = APP_LAUNCH_MODES.find((item) => item.key === mode);
  const unchanged =
    screen === appLaunchKeyOr(platform.app_launch_screen) &&
    fallback === appLaunchKeyOr(platform.app_launch_fallback_screen) &&
    mode === appLaunchModeOr(platform.app_launch_mode);

  function launchGroup(value: 'tab' | 'screen') {
    return APP_LAUNCH_OPTIONS.filter((option) => option.group === value);
  }

  async function save() {
    if (!canManage || busy) return;
    if (reason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await rpc<{
        screen?: string;
        fallback_screen?: string;
        mode?: string;
      }>('admin_set_app_launch', {
        p_screen: screen,
        p_fallback_screen: fallback,
        p_mode: mode,
        p_reason: reason.trim(),
      });
      setScreen(appLaunchKeyOr(saved?.screen, screen));
      setFallback(appLaunchKeyOr(saved?.fallback_screen, fallback));
      setMode(appLaunchModeOr(saved?.mode, mode));
      setReason('');
      setNotice(`Açılış ekranı güncellendi: ${appLaunchLabel(screen)}.`);
      onChanged();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Uygulama açılış ekranı"
      subtitle={`Kullanıcı uygulamanın hangi ekranda duracağını belirler. Son güncelleme: ${formatDateTime(
        platform.updated_at
      )}`}
      actions={
        canManage ? (
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => {
              setScreen('discover');
              setFallback('discover');
              setMode('every_open');
            }}
          >
            Varsayılana dön
          </button>
        ) : undefined
      }
    >
      <div className="form-grid">
        <Field
          label="Açılış ekranı"
          hint="Keşfet ve Akış aynı ekranın iki görünümüdür; alt menüdeki görünüme geçilir."
        >
          <select
            value={screen}
            disabled={!canManage}
            onChange={(event) => setScreen(appLaunchKeyOr(event.target.value, screen))}
          >
            <optgroup label="Alt menü sekmeleri">
              {launchGroup('tab').map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label} ({option.route})
                </option>
              ))}
            </optgroup>
            <optgroup label="Ekranlar">
              {launchGroup('screen').map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label} ({option.route})
                </option>
              ))}
            </optgroup>
          </select>
        </Field>
        <Field
          label="Yedek ekran"
          hint="Açılış ekranı Özellik Kontrolü ile kapatılmışsa bu ekran kullanılır."
        >
          <select
            value={fallback}
            disabled={!canManage}
            onChange={(event) => setFallback(appLaunchKeyOr(event.target.value, fallback))}
          >
            <optgroup label="Alt menü sekmeleri">
              {launchGroup('tab').map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Ekranlar">
              {launchGroup('screen').map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          </select>
        </Field>
        <div className="field checks">
          <span>Açılma biçimi</span>
          {APP_LAUNCH_MODES.map((option) => (
            <label key={option.key} className="check-row">
              <input
                type="radio"
                name="app-launch-mode"
                checked={mode === option.key}
                disabled={!canManage}
                onChange={() => setMode(option.key)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {activeMode ? <small className="muted">{activeMode.description}</small> : null}
        </div>
      </div>
      <div className="mini-stats">
        <div>
          <span>Şu anki açılış</span>
          <strong>{appLaunchLabel(platform.app_launch_screen)}</strong>
        </div>
        <div>
          <span>Yedek</span>
          <strong>{appLaunchLabel(platform.app_launch_fallback_screen)}</strong>
        </div>
        <div>
          <span>Biçim</span>
          <strong>{appLaunchModeLabel(platform.app_launch_mode)}</strong>
        </div>
      </div>
      <InfoBanner tone="warning">
        Değişiklik uygulamayı bir sonraki açılışta etkiler: istemci ayarı önbellekten okur, ardından
        sunucudan tazler. Bildirim veya bağlantıyla başka bir ekrana düşen açılışlar yönlendirilmez;
        hedef ekran kapalıysa yedek, o da kapalıysa normal akış kullanılır.
      </InfoBanner>
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}
      {canManage ? (
        <>
          <Field label="Gerekçe" required>
            <textarea
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Örn. kampanya boyunca açılış Keşfet olsun"
            />
          </Field>
          <button className="btn primary" onClick={save} disabled={busy || unchanged}>
            {busy ? 'Kaydediliyor…' : 'Açılış ekranını kaydet'}
          </button>
        </>
      ) : (
        <p className="muted">Açılış ekranını değiştirme yetkiniz yok.</p>
      )}
    </Card>
  );
}

/**
 * Güncelleme kapısı: eski sürümdeki kullanıcının göreceği en küçük sürüm ve
 * karşılama notu. Kaydedildiği an canlıdır; `get_app_launch_config()` zaten her
 * açılışta okunduğu için istemci ek istek atmaz.
 */
function UpdateGateCard({
  platform,
  canManage,
  onChanged,
}: {
  platform: {
    min_supported_version: string;
    update_note_tr: string | null;
    update_note_en: string | null;
    update_gate_platform: string;
    updated_at: string;
  };
  canManage: boolean;
  onChanged: () => void;
}) {
  const [min, setMin] = useState(versionOr(platform.min_supported_version));
  const [target, setTarget] = useState<UpdateGatePlatform>(
    updateGatePlatformOr(platform.update_gate_platform)
  );
  const [noteTr, setNoteTr] = useState(noteOr(platform.update_note_tr));
  const [noteEn, setNoteEn] = useState(noteOr(platform.update_note_en));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMin(versionOr(platform.min_supported_version));
    setTarget(updateGatePlatformOr(platform.update_gate_platform));
    setNoteTr(noteOr(platform.update_note_tr));
    setNoteEn(noteOr(platform.update_note_en));
  }, [platform]);

  const versionValid = isValidVersion(min);
  const unchanged =
    versionOr(min) === versionOr(platform.min_supported_version) &&
    target === updateGatePlatformOr(platform.update_gate_platform) &&
    noteTr.trim() === noteOr(platform.update_note_tr).trim() &&
    noteEn.trim() === noteOr(platform.update_note_en).trim();

  async function save() {
    if (!canManage || busy) return;
    if (!versionValid) {
      setError('Sürüm 1.3 ya da 1.3.0 biçiminde olmalıdır (rakam, en fazla üç bölüm).');
      return;
    }
    if (noteTr.trim().length > MAX_UPDATE_NOTE || noteEn.trim().length > MAX_UPDATE_NOTE) {
      setError(`Karşılama notu en fazla ${MAX_UPDATE_NOTE} karakter olabilir.`);
      return;
    }
    if (reason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await rpc<{
        min_supported_version?: string;
        update_note_tr?: string | null;
        update_note_en?: string | null;
        update_gate_platform?: string;
      }>('admin_set_app_update_gate', {
        p_min_version: min.trim(),
        p_note_tr: noteTr.trim() || null,
        p_note_en: noteEn.trim() || null,
        p_reason: reason.trim(),
        p_platform: target,
      });
      setMin(versionOr(saved?.min_supported_version, min.trim()));
      setTarget(updateGatePlatformOr(saved?.update_gate_platform ?? target));
      setNoteTr(noteOr(saved?.update_note_tr));
      setNoteEn(noteOr(saved?.update_note_en));
      setReason('');
      setNotice(
        `Güncelleme ekranı yayınlandı: ${updateGatePlatformLabel(saved?.update_gate_platform ?? target)} · en az ${versionOr(saved?.min_supported_version, min.trim())}. Kullanıcılar uygulamayı kapatıp yeniden açtığında görecek.`
      );
      onChanged();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Uygulama güncelleme ekranı"
      subtitle={`Seçilen işletim sistemindeki eski sürüm kullanıcılar uygulamayı kapatıp yeniden açtığında güncelleme ekranını görür. Son güncelleme: ${formatDateTime(
        platform.updated_at
      )}`}
    >
      <div className="form-grid">
        <div className="field checks">
          <span>Hedef işletim sistemi</span>
          {UPDATE_GATE_PLATFORMS.map((option) => (
            <label key={option.value} className="check-row">
              <input
                type="radio"
                name="update-gate-platform"
                checked={target === option.value}
                disabled={!canManage}
                onChange={() => setTarget(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          <small className="muted">
            Ekran yalnızca seçilen işletim sistemindeki eski yapılara gösterilir.
          </small>
        </div>
        <Field
          label="Gereken en eski sürüm"
          hint="Bu değerin altındaki yapımlar eski sayılır. Kapatmak için 1.0.0 yaz: hiçbir yapım bu değerin altında olmadığı için açılış ekranı gösterilmez."
        >
          <input
            value={min}
            disabled={!canManage}
            maxLength={16}
            placeholder="1.0.0"
            onChange={(event) => setMin(event.target.value)}
          />
          {!versionValid && (
            <small className="muted">Örnek geçerli değerler: 1.2, 1.3.0</small>
          )}
        </Field>
        <Field
          label="Karşılama notu · Türkçe"
          hint={`Boş bırakırsan uygulamanın yerleşik metni gösterilir. En fazla ${MAX_UPDATE_NOTE} karakter.`}
        >
          <textarea
            rows={3}
            value={noteTr}
            disabled={!canManage}
            maxLength={MAX_UPDATE_NOTE}
            placeholder="Bu özellik senin sürümünde yok, lütfen güncelle."
            onChange={(event) => setNoteTr(event.target.value)}
          />
          <small className="muted">{noteTr.trim().length}/{MAX_UPDATE_NOTE}</small>
        </Field>
        <Field label="Karşılama notu · İngilizce" hint="Hesabı İngilizce olmayan kullanıcı Türkçe notu görür; ikisini de doldurman önerilir.">
          <textarea
            rows={3}
            value={noteEn}
            disabled={!canManage}
            maxLength={MAX_UPDATE_NOTE}
            placeholder="This feature is not in your version, please update."
            onChange={(event) => setNoteEn(event.target.value)}
          />
          <small className="muted">{noteEn.trim().length}/{MAX_UPDATE_NOTE}</small>
        </Field>
      </div>
      <div className="mini-stats">
        <div>
          <span>Hedef</span>
          <strong>{updateGatePlatformLabel(platform.update_gate_platform)}</strong>
        </div>
        <div>
          <span>Gereken sürüm</span>
          <strong>{versionOr(platform.min_supported_version)}</strong>
        </div>
        <div>
          <span>Türkçe not</span>
          <strong>{platform.update_note_tr ? `${platform.update_note_tr.length} karakter` : 'Yerleşik metin'}</strong>
        </div>
        <div>
          <span>İngilizce not</span>
          <strong>{platform.update_note_en ? `${platform.update_note_en.length} karakter` : 'Yerleşik metin'}</strong>
        </div>
      </div>
      <InfoBanner tone="warning">
        Buraya yazacağın sürüm mağazadaki yayınlanan sürümden yüksek olmasın; o zaman güncel
        kullanıcılar da güncelleme ekranına takılır. Uygulamanın OTA (js) güncelleme kanalı yoktur;
        ekran yalnızca güncelleme ekranını içeren yeni yapılardan itibaren görünür. 1.0.0 yazarsan
        açılış ekranı kimseye gösterilmez.
      </InfoBanner>
      <InfoBanner tone="info">
        Kaydettiğinde seçilen işletim sistemindeki eski sürüm kullanıcılar uygulamayı tamamen
        kapatıp yeniden açtığında güncelleme ekranını görür. Görüşme, canlı yayın veya sohbet
        sırasında ekran açılmaz; uygulama arka plandan öne gelince de gösterilmez. Ek olarak
        bildirimin min_version alanı ve yapımda olmayan bağlantı kapısı çalışmaya devam eder.
        Uygulama içi yönetici panelindeki toplu duyuruda “Güncelleme ekranı” düğmesi de bağlantıyı
        kendiliğinden doldurur (/update-required?reason=version). Mağaza bağlantısı cihazda
        seçilir: Android → {PLAY_STORE_URL} · iOS → {APP_STORE_URL}
      </InfoBanner>
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}
      {canManage ? (
        <>
          <Field label="Gerekçe" required>
            <textarea
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Örn. 1.3.0 öncesi yapımlarda banka bilgi talebi ekranı yok"
            />
          </Field>
          <button className="btn primary" onClick={save} disabled={busy || unchanged || !versionValid}>
            {busy ? 'Kaydediliyor…' : 'Güncelleme ekranını yayınla'}
          </button>
        </>
      ) : (
        <p className="muted">Güncelleme kapısını değiştirme yetkiniz yok.</p>
      )}
    </Card>
  );
}

function DiscoverCountryOrderCard({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<DiscoverCountryOrderResponse>(
    () => rpc<DiscoverCountryOrderResponse>('admin_get_discover_country_order'),
    []
  );
  const [order, setOrder] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (data) setOrder(data.order);
  }, [data]);

  const countries = useMemo(
    () => new Map((data?.countries ?? []).map((country) => [country.code, country])),
    [data]
  );

  function countryLabel(code: string): string {
    const country = countries.get(code);
    return country ? country.name_tr : code;
  }

  const available = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('tr-TR');
    return (data?.countries ?? []).filter((country) => {
      if (order.includes(country.code)) return false;
      if (!needle) return true;
      return (
        country.code.toLocaleLowerCase('tr-TR').includes(needle) ||
        country.name_tr.toLocaleLowerCase('tr-TR').includes(needle) ||
        country.name_en.toLocaleLowerCase('tr-TR').includes(needle)
      );
    });
  }, [data, order, search]);

  function move(index: number, direction: -1 | 1) {
    if (busy) return;
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    setOrder((previous) => {
      const next = [...previous];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function remove(code: string) {
    if (busy) return;
    setOrder((previous) => previous.filter((item) => item !== code));
  }

  function add(code: string) {
    if (busy || order.includes(code) || order.length >= 60) return;
    setOrder((previous) => [...previous, code]);
  }

  async function save() {
    if (!canManage || busy) return;
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_set_discover_country_order', {
        p_country_codes: order,
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice('Keşfet ülke sırası güncellendi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Keşfet ülke sırası"
      subtitle="Ülke filtre çiplerinin görünme sırası. Kalan ülkeler kullanıcı sayısına göre arkadan eklenir."
      actions={
        canManage ? (
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => setOrder([...DEFAULT_DISCOVER_COUNTRY_ORDER])}
          >
            Varsayılana dön
          </button>
        ) : undefined
      }
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}
      {data && (
        <>
          <p className="muted small">
            İlk sıradaki ülkeler keşfet çiplerinde en başta görünür. Listede olmayan ülkeler mevcut
            kullanıcı sayısına göre sıralanır.
            {data.updated_at ? ` Son güncelleme: ${formatDateTime(data.updated_at)}` : ''}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {order.map((code, index) => (
              <div
                key={code}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 10px',
                  border: '1px solid var(--line)',
                  borderRadius: 10,
                  background: 'var(--surface-soft)',
                }}
              >
                <span className="badge gray">{index + 1}</span>
                <strong>
                  {flagEmoji(code)} {countryLabel(code)}
                </strong>
                <span className="muted small">{code}</span>
                {canManage && (
                  <div className="inline-actions" style={{ marginLeft: 'auto' }}>
                    <button
                      type="button"
                      className="btn tiny"
                      disabled={busy || index === 0}
                      onClick={() => move(index, -1)}
                      aria-label={`${countryLabel(code)} yukarı`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn tiny"
                      disabled={busy || index === order.length - 1}
                      onClick={() => move(index, 1)}
                      aria-label={`${countryLabel(code)} aşağı`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn tiny danger"
                      disabled={busy}
                      onClick={() => remove(code)}
                    >
                      Kaldır
                    </button>
                  </div>
                )}
              </div>
            ))}
            {order.length === 0 && (
              <p className="muted small">
                Sıra listesi boş; tüm ülkeler kullanıcı sayısına göre sıralanır.
              </p>
            )}
          </div>

          {canManage && (
            <>
              <Field label="Ülke ekle">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Ülke adı veya kodu ara… (örn. Nijerya, NG)"
                  disabled={busy || order.length >= 60}
                />
              </Field>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  maxHeight: 180,
                  overflowY: 'auto',
                  padding: '2px 0',
                }}
              >
                {available.map((country) => (
                  <button
                    type="button"
                    key={country.code}
                    className="btn tiny"
                    disabled={busy || order.length >= 60}
                    onClick={() => add(country.code)}
                  >
                    {flagEmoji(country.code)} {country.name_tr} ({country.code})
                  </button>
                ))}
                {available.length === 0 && (
                  <span className="muted small">
                    {order.length >= 60 ? 'En fazla 60 ülke eklenebilir.' : 'Eşleşen ülke yok.'}
                  </span>
                )}
              </div>

              {actionError && <div className="alert error">{actionError}</div>}
              {notice && <div className="alert success">{notice}</div>}
              <Field label="Gerekçe" required>
                <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              <button type="button" className="btn primary" onClick={save} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Ülke sırasını kaydet'}
              </button>
            </>
          )}
          {!canManage && <p className="muted small">Değiştirmek için ayarları yönetme yetkisi gerekir.</p>}
        </>
      )}
    </Card>
  );
}

const PAYOUT_WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: 'Pazartesi' },
  { value: 2, label: 'Salı' },
  { value: 3, label: 'Çarşamba' },
  { value: 4, label: 'Perşembe' },
  { value: 5, label: 'Cuma' },
  { value: 6, label: 'Cumartesi' },
  { value: 7, label: 'Pazar' },
];

function FinanceTab({
  settings,
  canManage,
  onChanged,
}: {
  settings: PlatformSettings;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [provider, setProvider] = useState(settings.finance.payout_provider ?? '');
  const [payoutWeekday, setPayoutWeekday] = useState(String(settings.finance.payout_weekday));
  const [holdHours, setHoldHours] = useState(
    settings.finance.earnings_hold_hours == null ? '' : String(settings.finance.earnings_hold_hours),
  );
  const [minWithdrawal, setMinWithdrawal] = useState(
    (settings.finance.min_withdrawal_minor / 100).toFixed(2),
  );
  const [maxWithdrawal, setMaxWithdrawal] = useState(
    settings.finance.max_withdrawal_minor == null ? '' : (settings.finance.max_withdrawal_minor / 100).toFixed(2),
  );
  const [payoutReason, setPayoutReason] = useState('');
  const [usdPerCoin, setUsdPerCoin] = useState(
    settings.finance.usd_per_coin_micros == null
      ? ''
      : (settings.finance.usd_per_coin_micros / 1_000_000).toFixed(6),
  );
  const [usdReason, setUsdReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [usdModal, setUsdModal] = useState(false);

  useEffect(() => {
    setProvider(settings.finance.payout_provider ?? '');
    setPayoutWeekday(String(settings.finance.payout_weekday));
    setHoldHours(
      settings.finance.earnings_hold_hours == null ? '' : String(settings.finance.earnings_hold_hours),
    );
    setMinWithdrawal((settings.finance.min_withdrawal_minor / 100).toFixed(2));
    setMaxWithdrawal(
      settings.finance.max_withdrawal_minor == null
        ? ''
        : (settings.finance.max_withdrawal_minor / 100).toFixed(2),
    );
  }, [settings]);

  async function savePayout() {
    if (payoutReason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    const minMinor = Math.round(Number(minWithdrawal) * 100);
    const maxMinor = maxWithdrawal.trim() === '' ? null : Math.round(Number(maxWithdrawal) * 100);
    if (!Number.isInteger(minMinor) || minMinor < 2000) {
      setError('Minimum çekim tutarı en az 20 USD olmalıdır (platform alt sınırı).');
      return;
    }
    if (maxMinor != null && maxMinor < minMinor) {
      setError('Maksimum tutar minimumdan küçük olamaz.');
      return;
    }
    const hold = holdHours.trim() === '' ? null : Number(holdHours);
    if (hold != null && (!Number.isInteger(hold) || hold < 0 || hold > 720)) {
      setError('Bekleme süresi 0-720 saat arasında olmalıdır.');
      return;
    }
    const weekday = Number(payoutWeekday);
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
      setError('Haftalık ödeme günü Pazartesi–Pazar arasında olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_update_payout_settings', {
        p_payout_provider: provider.trim() || null,
        p_earnings_hold_hours: hold,
        p_min_withdrawal_minor: minMinor,
        p_max_withdrawal_minor: maxMinor,
        p_reason: payoutReason.trim(),
      });
      if (weekday !== settings.finance.payout_weekday || settings.finance.payout_cadence !== 'weekly') {
        await rpc('admin_set_payout_weekday', {
          p_weekday: weekday,
          p_reason: payoutReason.trim(),
        });
      }
      setPayoutReason('');
      setNotice('Ödeme ayarları güncellendi. Sağlayıcı tanımlı değilse çekim tamamlanamaz.');
      onChanged();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveUsd(reason: string) {
    const value = Number(usdPerCoin.replace(',', '.'));
    if (!(value > 0)) {
      setError('Coin başına USD değeri sıfırdan büyük olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_set_usd_per_coin', {
        p_usd_per_coin_micros: Math.round(value * 1_000_000),
        p_reason: reason,
      });
      setUsdModal(false);
      setNotice('USD/coin değeri kaydedildi. Mevcut görüşmelerin kilitli değerleri değişmez.');
      onChanged();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      <InfoBanner title="Aktivasyon kuralı" tone="warning">
        Komisyon oranı ve USD/coin değeri tanımlanmadan kazanç dağıtımı aktif sayılmaz. Değerler ürün
        kararıyla kesinleşmeden tahmini rakam girmeyin.
      </InfoBanner>

      <div className="two-col">
        <Card
          title="Çekim parametreleri"
          subtitle="Minimum 20 USD korunur; üst limit boş bırakılırsa limit yoktur."
        >
          <div className="form-grid two">
            <Field label="Ödeme sağlayıcısı" hint="Kesinleşmeden boş bırakın.">
              <input
                value={provider}
                disabled={!canManage}
                onChange={(event) => setProvider(event.target.value)}
                placeholder="örn. stripe / payoneer (henüz kesin değil)"
              />
            </Field>
            <Field label="Haftalık ödeme günü" hint="Ödemeler her hafta bu gün tek seferde gönderilir (Europe/Istanbul).">
              <select
                value={payoutWeekday}
                disabled={!canManage}
                onChange={(event) => setPayoutWeekday(event.target.value)}
              >
                {PAYOUT_WEEKDAYS.map((day) => (
                  <option key={day.value} value={String(day.value)}>
                    Her {day.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kazanç bekleme süresi (saat)" hint="Boş = otomatik çevirim yok.">
              <input
                type="number"
                min={0}
                max={720}
                value={holdHours}
                disabled={!canManage}
                onChange={(event) => setHoldHours(event.target.value)}
              />
            </Field>
            <Field label="Minimum çekim (USD)" hint="Platform alt sınırı 20 USD; daha düşük değer kaydedilemez." required>
              <input
                type="number"
                min={20}
                step={0.01}
                value={minWithdrawal}
                disabled={!canManage}
                onChange={(event) => setMinWithdrawal(event.target.value)}
              />
            </Field>
            <Field label="Maksimum çekim (USD)" hint="Boş = üst limit yok.">
              <input
                type="number"
                min={0.01}
                step={0.01}
                value={maxWithdrawal}
                disabled={!canManage}
                onChange={(event) => setMaxWithdrawal(event.target.value)}
              />
            </Field>
          </div>
          {error && <div className="alert error">{error}</div>}
          {canManage && (
            <>
              <Field label="Gerekçe" required>
                <textarea
                  rows={2}
                  value={payoutReason}
                  onChange={(event) => setPayoutReason(event.target.value)}
                />
              </Field>
              <button className="btn primary" onClick={savePayout} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Çekim ayarlarını kaydet'}
              </button>
            </>
          )}
        </Card>

        <Card title="Kur ve komisyon" subtitle="Kilitli değerler geçmiş kayıtları etkilemez.">
          <div className="mini-stats">
            <div>
              <span>Aktif komisyon</span>
              <strong>{formatPercentBps(settings.finance.commission_rate_bps)}</strong>
            </div>
            <div>
              <span>USD/coin</span>
              <strong>
                {settings.finance.usd_per_coin_micros != null
                  ? `$${(settings.finance.usd_per_coin_micros / 1_000_000).toFixed(6)}`
                  : 'Tanımsız'}
              </strong>
            </div>
            <div>
              <span>Dağıtım</span>
              <strong>{settings.finance.distribution_ready ? 'Hazır' : 'Bekliyor'}</strong>
            </div>
            <div>
              <span>Bonus önce harcanır</span>
              <strong>{settings.finance.bonus_spend_first ? 'Evet' : 'Hayır'}</strong>
            </div>
          </div>
          <div className="sub-block">
            <Field label="Coin başına USD" hint="Örn. 0.010000. Mevcut kayıtlar değişmez.">
              <input
                type="number"
                min={0.000001}
                step="0.000001"
                value={usdPerCoin}
                disabled={!canManage}
                onChange={(event) => setUsdPerCoin(event.target.value)}
              />
            </Field>
            {canManage ? (
              <button className="btn" onClick={() => setUsdModal(true)}>
                USD/coin değerini kaydet
              </button>
            ) : (
              <p className="muted small">Bu değeri yalnızca finans ayarı yetkisi olanlar değiştirebilir.</p>
            )}
          </div>
          <p className="muted small">
            Komisyon oranı “Komisyon Yönetimi” ekranından zamanlanır. Burada yalnızca mevcut durum
            gösterilir.
          </p>
        </Card>
      </div>

      <CryptoPayoutCard canManage={canManage} />

      <WelcomeCallCard canManage={canManage} />

      <WebLinkoutCard canManage={canManage} />

      <ReasonModal
        open={usdModal}
        title="USD/coin değerini güncelle"
        description={`Yeni değer: $${usdPerCoin || '—'}. Değer, yalnızca bundan sonra hesaplanacak kazançlarda kullanılır.`}
        confirmLabel="Değeri kaydet"
        busy={busy}
        error={error}
        onCancel={() => setUsdModal(false)}
        onConfirm={saveUsd}
      />
    </div>
  );
}

function MembersTab({ canManage }: { canManage: boolean }) {
  const { me } = useAuth();
  const { data, loading, error, reload } = useAsync<{ rows: MemberRow[]; total: number }>(
    () => rpc('admin_list_members', { p_limit: 100 }),
    [],
  );
  const [form, setForm] = useState<{
    user_id: string | null;
    username: string;
    role: AdminRole;
    active: boolean;
    display_name: string;
    permissions: string[];
    reason: string;
  } | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<MemberRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [candidateSearch, setCandidateSearch] = useState('');
  const debounced = useDebouncedValue(candidateSearch);
  const candidates = useAsync<Candidate[]>(
    () =>
      rpc('admin_list_admin_candidates', {
        p_search: debounced || null,
        p_limit: 10,
      }),
    [debounced],
  );

  async function save() {
    if (!form) return;
    if (!form.user_id) {
      setActionError('Bir kullanıcı seçin.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_admin_member', {
        p_user_id: form.user_id,
        p_role: form.role,
        p_active: form.active,
        // MFA is the client-side 6-digit gate code, so no session ever carries aal2.
        // Sending false explicitly keeps a saved admin from being locked out of every
        // admin RPC (see migration 20270228560000).
        p_mfa_required: false,
        p_display_name: form.display_name.trim() || null,
        p_permissions: form.permissions,
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Yönetici kaydı güncellendi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(reason: string) {
    if (!deactivateTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_deactivate_admin_member', {
        p_user_id: deactivateTarget.user_id,
        p_reason: reason,
      });
      setDeactivateTarget(null);
      setNotice('Yönetici devre dışı bırakıldı.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <InfoBanner tone="info">
        Roller varsayılan izinlerle gelir; ek izinler kişi bazında tanımlanabilir. Son aktif Süper
        Admin kaldırılamaz. Tüm değişiklikler gerekçe ve denetim kaydı gerektirir.
      </InfoBanner>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <Card
          padded={false}
          title="Yönetici hesapları"
          actions={
            <button
              className="btn primary"
              onClick={() => {
                setActionError(null);
                setForm({
                  user_id: null,
                  username: '',
                  role: 'support',
                  active: true,
                  display_name: '',
                  permissions: [],
                  reason: '',
                });
              }}
            >
              Yönetici ekle
            </button>
          }
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th>Rol</th>
                  <th>Durum</th>
                  <th>Ek izinler</th>
                  <th>Atanma</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((member) => (
                  <tr key={member.user_id}>
                    <td>
                      <strong>@{member.username}</strong>
                      <small className="block muted">{member.email}</small>
                      {member.display_name && <small className="block">{member.display_name}</small>}
                    </td>
                    <td>
                      <Badge tone={member.role === 'super_admin' ? 'red' : 'blue'}>
                        {ROLE_LABELS[member.role]}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={member.active ? 'green' : 'gray'}>
                        {member.active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </td>
                    <td className="small">{member.permissions.length} izin</td>
                    <td>{formatDateTime(member.created_at)}</td>
                    <td className="right">
                      {canManage && (
                        <div className="row gap end">
                          <button
                            className="btn tiny"
                            onClick={() => {
                              setActionError(null);
                              setForm({
                                user_id: member.user_id,
                                username: member.username,
                                role: member.role,
                                active: member.active,
                                display_name: member.display_name ?? '',
                                permissions: member.permissions,
                                reason: '',
                              });
                            }}
                          >
                            Düzenle
                          </button>
                          {member.active && member.user_id !== me?.user_id && (
                            <button
                              className="btn tiny danger"
                              onClick={() => {
                                setActionError(null);
                                setDeactivateTarget(member);
                              }}
                            >
                              Devre dışı
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 && <Empty title="Yönetici kaydı yok" />}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(form)}
        wide
        title={form?.user_id ? `Yöneticiyi düzenle · @${form.username}` : 'Yönetici ekle'}
        subtitle="Sunucu, son Süper Admin korumasını ve izin kataloğunu ayrıca doğrular."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            {!form.user_id && (
              <div className="sub-block">
                <label className="search-box">
                  <input
                    placeholder="Kullanıcı adı veya e-posta ara…"
                    value={candidateSearch}
                    onChange={(event) => setCandidateSearch(event.target.value)}
                  />
                </label>
                <div className="candidate-list">
                  {(candidates.data ?? []).map((candidate) => (
                    <button
                      key={candidate.id}
                      className={`candidate ${form.user_id === candidate.id ? 'selected' : ''}`}
                      onClick={() => setForm({ ...form, user_id: candidate.id, username: candidate.username })}
                    >
                      <strong>@{candidate.username}</strong>
                      <span className="muted small">{candidate.email}</span>
                    </button>
                  ))}
                  {candidates.data?.length === 0 && <p className="muted">Aday bulunamadı.</p>}
                  {candidates.error && <div className="alert error">{friendlyError(candidates.error)}</div>}
                </div>
                <p className="muted small">
                  Aday listesi ilk 10 sonucu gösterir. Arama sunucuda yapılır.
                </p>
              </div>
            )}

            <div className="form-grid two">
              <Field label="Rol" required>
                <select
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value as AdminRole })}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Görünen ad">
                <input
                  value={form.display_name}
                  onChange={(event) => setForm({ ...form, display_name: event.target.value })}
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                  />
                  <span>Aktif</span>
                </label>
              </div>
            </div>

            <div className="sub-block">
              <h3>İzinler</h3>
              <p className="muted small">
                Rol varsayılanları otomatik uygulanır. İşaretlenen izinler kişiye ek olarak tanımlanır;
                kaydettiğinizde kişi izinleri bu liste ile değiştirilir.
              </p>
              <div className="permission-grid">
                {ALL_PERMISSIONS.map((permission) => (
                  <label key={permission} className="check-row small">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(permission)}
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...form.permissions, permission]
                          : form.permissions.filter((item) => item !== permission);
                        setForm({ ...form, permissions: next });
                      }}
                    />
                    <span title={permission}>
                      {PERMISSION_LABELS[permission]} <code>{permission}</code>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <Field label="Gerekçe" required>
              <textarea
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(deactivateTarget)}
        title="Yöneticiyi devre dışı bırak"
        description={
          deactivateTarget
            ? `@${deactivateTarget.username} (${ROLE_LABELS[deactivateTarget.role]}) yeniden giriş yapamayacak. Son Süper Admin korunur.`
            : undefined
        }
        danger
        confirmLabel="Devre dışı bırak"
        busy={busy}
        error={actionError}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={deactivate}
      />
    </>
  );
}

function SecurityTab() {
  const [currentCode, setCurrentCode] = useState(getGateCode());
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSetCode = () => {
    if (newCode.length !== 6) {
      setError('6 haneli kod girin.');
      return;
    }
    if (newCode !== confirmCode) {
      setError('Kodlar eşleşmiyor.');
      return;
    }
    setBusy(true);
    setError(null);
    storeGateCode(newCode);
    setCurrentCode(newCode);
    setNewCode('');
    setConfirmCode('');
    setNotice('Kapı kodu güncellendi. Tüm oturum doğrulamaları sıfırlandı.');
    setBusy(false);
  };

  const handleResetVerifications = () => {
    setBusy(true);
    resetAllVerifications();
    setNotice('Tüm oturum doğrulamaları sıfırlandı. Yöneticiler bir sonraki girişte tekrar kod girecek.');
    setBusy(false);
  };

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <InfoBanner tone="info">
        Kapı kodu, yönetim paneline her yeni oturum açıldığında istenen 6 haneli bir güvenlik kodudur.
        Oturum kapatılana kadar tekrar doğrulama gerekmez. Bu kod tarayıcıda saklanır.
      </InfoBanner>

      <Card title="Kapı kodu">
        <div className="field">
          <span className="label">Durum</span>
          <p>
            {hasGateCode() ? (
              <>
                Kapı kodu aktif. Mevcut kod: <code>{currentCode.slice(0, 2)}••••</code>
              </>
            ) : (
              'Kapı kodu henüz ayarlanmamış. İlk girişte ayarlanacaktır.'
            )}
          </p>
        </div>

        <div className="form-grid two">
          <Field label="Yeni kapı kodu (6 hane)">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={newCode}
              onChange={(e) => {
                setNewCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
                if (error) setError(null);
                if (notice) setNotice(null);
              }}
              placeholder="000000"
            />
          </Field>
          <Field label="Kapı kodu (tekrar)">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={confirmCode}
              onChange={(e) => {
                setConfirmCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
                if (error) setError(null);
                if (notice) setNotice(null);
              }}
              placeholder="000000"
            />
          </Field>
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="row gap" style={{ marginTop: 12 }}>
          <button
            className="btn primary"
            onClick={handleSetCode}
            disabled={busy || newCode.length !== 6 || confirmCode.length !== 6}
          >
            {busy ? 'Kaydediliyor…' : hasGateCode() ? 'Kodu değiştir' : 'Kodu ayarla'}
          </button>
          {hasGateCode() && (
            <button className="btn subtle" onClick={handleResetVerifications} disabled={busy}>
              Tüm doğrulamaları sıfırla
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
