import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminRpc,
  type CommissionHistoryRow,
  type Paged,
  type PlatformSettings,
} from '@/features/admin/api';
import { fmtDateTime, fmtMoney, fmtNumber, fmtPercentBps, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { MostLovedAdminSection } from '@/features/discover/AdminMostLovedSection';
import { DiscoverWindowSizeAdminSection } from '@/features/discover/DiscoverWindowSizeAdminSection';
import { WalletPaymentMethodsAdminSection } from '@/features/sellers/AdminWalletPaymentMethodsSection';
import {
  PartnerBanksSheet,
  usePartnerBanks,
} from '@/features/partnerBanks/AdminPartnerBanksSheet';
import {
  APP_LAUNCH_MODES,
  APP_LAUNCH_OPTIONS,
  DEFAULT_APP_LAUNCH_CONFIG,
  appLaunchLabel,
  appLaunchOption,
  isAppLaunchKey,
  isAppLaunchMode,
  type AppLaunchConfig,
} from '@/features/appLaunch/catalog';
import {
  APP_STORE_URL,
  DEFAULT_MIN_SUPPORTED_VERSION,
  MAX_UPDATE_NOTE,
  PLAY_STORE_URL,
  UPDATE_GATE_PLATFORMS,
  normalizeUpdateGatePlatform,
  normalizeVersion,
  updateGatePlatformLabel,
  type UpdateGatePlatform,
} from '@/features/appUpdate/config';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';
import {
  DEFAULT_SUPPORT_WHATSAPP_NUMBER,
  formatWhatsAppDisplay,
  normalizeWhatsAppNumber,
  whatsAppNumberFromUrl,
} from '@/features/support/whatsapp';

const TABS = [
  { key: 'general', label: 'Platform' },
  { key: 'finance', label: 'Finans Ayarları' },
];

const LANGUAGES = [
  { value: 'tr', label: 'TR' },
  { value: 'en', label: 'EN' },
  { value: 'de', label: 'DE' },
  { value: 'fr', label: 'FR' },
  { value: 'es', label: 'ES' },
  { value: 'pt', label: 'PT' },
  { value: 'ru', label: 'RU' },
  { value: 'ar', label: 'AR' },
  { value: 'fa', label: 'FA' },
  { value: 'zh', label: 'ZH' },
  { value: 'ja', label: 'JA' },
  { value: 'ko', label: 'KO' },
  { value: 'hi', label: 'HI' },
  { value: 'id', label: 'ID' },
  { value: 'th', label: 'TH' },
  { value: 'ms', label: 'MS' },
  { value: 'fil', label: 'FIL' },
];

/** Haftalık ödeme günü: ISO 1=Pazartesi ... 7=Pazar. */
const PAYOUT_WEEKDAYS = [
  { value: '1', label: 'Pzt' },
  { value: '2', label: 'Sal' },
  { value: '3', label: 'Çar' },
  { value: '4', label: 'Per' },
  { value: '5', label: 'Cum' },
  { value: '6', label: 'Cmt' },
  { value: '7', label: 'Paz' },
];
const PAYOUT_WEEKDAY_NAMES: Record<number, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
};

/** Kripto varış rayının sunucu sözlükleri — migration yoksa panel kendini gizler. */
const CRYPTO_ASSET_OPTIONS = [
  { value: 'usdt', label: 'USDT' },
  { value: 'usdc', label: 'USDC' },
];
const CRYPTO_NETWORK_OPTIONS = [
  { value: 'tron', label: 'TRON · TRC-20' },
  { value: 'ethereum', label: 'Ethereum · ERC-20' },
  { value: 'polygon', label: 'Polygon · ERC-20' },
];
const CRYPTO_PLATFORM_OPTIONS = [
  { value: 'ios', label: 'iOS' },
  { value: 'android', label: 'Android' },
];
const CRYPTO_ASSET_LABELS: Record<string, string> = {
  usdt: 'USDT',
  usdc: 'USDC',
};
const CRYPTO_NETWORK_LABELS: Record<string, string> = {
  tron: 'TRC-20',
  ethereum: 'ERC-20',
  polygon: 'Polygon',
};
const CRYPTO_PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
};

type WebLinkoutSettings = {
  enabled: boolean;
  countries: string[] | null;
  platforms: string[] | null;
  url: string | null;
  updated_at: string | null;
};

const LINKOUT_PLATFORM_OPTIONS = [
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'iOS' },
];

const HTTPS_LINKOUT_PATTERN = /^https:\/\/[A-Za-z0-9._~-]+(:[0-9]{1,5})?(\/|\?|$)/;

type CryptoPayoutSettings = {
  enabled: boolean;
  assets: string[] | null;
  networks: string[] | null;
  blocked_countries: string[] | null;
  blocked_platforms?: string[] | null;
  updated_at: string | null;
  allowed_asset_options?: string[] | null;
  allowed_network_options?: string[] | null;
  allowed_platform_options?: string[] | null;
};

/** Virgül/boşlukla ayrılmış iki harfli ülke kodları → temiz büyük harf listesi. */
function cryptoCountryCodes(raw: string): string[] {
  return raw
    .split(/[^A-Za-z]/)
    .map((code) => code.toUpperCase())
    .filter(Boolean);
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));

const DEFAULT_COUNTRY_ORDER = ['VE', 'CO', 'MA', 'EG', 'PH', 'TR'];

const LAUNCH_SCREEN_CHIPS = APP_LAUNCH_OPTIONS.map((option) => ({
  value: option.key as string,
  label: option.group === 'tab' ? `${option.label} · sekme` : option.label,
}));
const LAUNCH_MODE_CHIPS = APP_LAUNCH_MODES.map((mode) => ({ value: mode.key as string, label: mode.label }));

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

function flagEmoji(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

type Editor =
  | 'platform'
  | 'commission'
  | 'usd'
  | 'payout'
  | 'countryOrder'
  | 'support'
  | 'appLaunch'
  | 'updateGate'
  | 'partnerBanks'
  | 'crypto'
  | 'linkout';

export default function AdminSettingsScreen() {
  const { has } = useAdmin();
  const [rawTab, setTab] = useState('general');
  const canTab = useAdminTabGate('admin_settings');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  const query = useAdminQuery(useCallback(() => adminRpc<PlatformSettings>('admin_get_platform_settings'), []));
  const data = query.data;
  const orderQuery = useAdminQuery(
    useCallback(() => adminRpc<DiscoverCountryOrderResponse>('admin_get_discover_country_order'), [])
  );
  const supportQuery = useAdminQuery(
    useCallback(() => adminRpc<SupportChannelsResponse>('admin_get_support_channels'), [])
  );
  const telegramChannel = supportQuery.data?.channels.find((item) => item.channel === 'telegram');
  const whatsappChannel = supportQuery.data?.channels.find((item) => item.channel === 'whatsapp');
  const whatsappNumber =
    whatsAppNumberFromUrl(whatsappChannel?.url) ?? DEFAULT_SUPPORT_WHATSAPP_NUMBER;
  const whatsappDisplay = formatWhatsAppDisplay(whatsappNumber);
  /** Öneri bankalar: özet satırları bu sorgudan gelir, editör kendi listesinde yeniden okur. */
  const partnerBanksQuery = usePartnerBanks(has('settings.view'));
  /** Ray canlı DB'de yoksa PGRST202 döner; kart sessizce düşer, hata bağırmaz. */
  const cryptoQuery = useAdminQuery(
    useCallback(() => adminRpc<CryptoPayoutSettings>('admin_get_crypto_payout_settings'), []),
    has('finance.view')
  );
  /** Web mağazası bağlantısı; ray canlı DB'de yoksa kart sessizce düşer. */
  const linkoutQuery = useAdminQuery(
    useCallback(() => adminRpc<WebLinkoutSettings>('admin_get_web_linkout_settings'), []),
    has('finance.view')
  );

  const [editor, setEditor] = useState<Editor | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [platformForm, setPlatformForm] = useState({ language: 'tr', supportEmail: '', minPrice: '', maxPrice: '', maintenance: false });
  const [commissionForm, setCommissionForm] = useState({ ratePercent: '', horizonDays: '1' });
  const [usdForm, setUsdForm] = useState('');
  const [payoutForm, setPayoutForm] = useState({ provider: '', holdHours: '', minMinor: '', maxMinor: '', weekday: '1' });
  const [cryptoForm, setCryptoForm] = useState({
    enabled: false,
    assets: ['usdt'] as string[],
    networks: ['tron'] as string[],
    blocked: 'TR',
    /** Engellenen mağaza derlemeleri: boş = her cihazdan kayıt serbest. */
    platforms: [] as string[],
  });
  const [linkoutForm, setLinkoutForm] = useState({
    enabled: false,
    /** İzin listesi: boş = hiçbir ülkede gösterme. */
    countries: 'US',
    platforms: ['android'] as string[],
    url: 'https://sigochat.com/app/coins',
  });
  const [countryOrderForm, setCountryOrderForm] = useState<string[]>([...DEFAULT_COUNTRY_ORDER]);
  const [countrySearch, setCountrySearch] = useState('');
  const [supportForm, setSupportForm] = useState({ telegramUrl: '', whatsappNumber: '' });
  const [launchForm, setLaunchForm] = useState<AppLaunchConfig>(DEFAULT_APP_LAUNCH_CONFIG);
  /** Güncelleme ekranı: hedef işletim sistemi + sürüm + iki dilli canlı not. */
  const [gateForm, setGateForm] = useState<{
    min: string;
    platform: UpdateGatePlatform;
    noteTr: string;
    noteEn: string;
  }>({
    min: DEFAULT_MIN_SUPPORTED_VERSION,
    platform: 'all',
    noteTr: '',
    noteEn: '',
  });

  const countryNames = useMemo(
    () => new Map((orderQuery.data?.countries ?? []).map((country) => [country.code, country.name_tr])),
    [orderQuery.data]
  );

  const availableCountries = useMemo(() => {
    const needle = countrySearch.trim().toLocaleLowerCase('tr-TR');
    return (orderQuery.data?.countries ?? []).filter((country) => {
      if (countryOrderForm.includes(country.code)) return false;
      if (!needle) return true;
      return (
        country.code.toLocaleLowerCase('tr-TR').includes(needle) ||
        country.name_tr.toLocaleLowerCase('tr-TR').includes(needle) ||
        country.name_en.toLocaleLowerCase('tr-TR').includes(needle)
      );
    });
  }, [countryOrderForm, countrySearch, orderQuery.data]);

  function moveCountry(index: number, direction: -1 | 1) {
    if (busy) return;
    const target = index + direction;
    if (target < 0 || target >= countryOrderForm.length) return;
    setCountryOrderForm((previous) => {
      const next = [...previous];
      const [item] = next.splice(index, 1);
      if (item) next.splice(target, 0, item);
      return next;
    });
  }

  function addCountry(code: string) {
    if (busy || countryOrderForm.includes(code) || countryOrderForm.length >= 60) return;
    setCountryOrderForm((previous) => [...previous, code]);
  }

  function removeCountry(code: string) {
    if (busy) return;
    setCountryOrderForm((previous) => previous.filter((item) => item !== code));
  }

  const open = (next: Editor) => {
    if (!data) return;
    setError(null);
    setReason('');
    if (next === 'countryOrder') {
      setCountryOrderForm(orderQuery.data?.order ?? [...DEFAULT_COUNTRY_ORDER]);
      setCountrySearch('');
      setEditor(next);
      return;
    }
    if (next === 'support') {
      setSupportForm({ telegramUrl: telegramChannel?.url ?? '', whatsappNumber });
      setEditor(next);
      return;
    }
    if (next === 'appLaunch') {
      // Sunucu satırı migration öncesi bu alanları hiç döndürmemiş olabilir.
      setLaunchForm({
        screen: isAppLaunchKey(data.platform.app_launch_screen)
          ? data.platform.app_launch_screen
          : DEFAULT_APP_LAUNCH_CONFIG.screen,
        fallback: isAppLaunchKey(data.platform.app_launch_fallback_screen)
          ? data.platform.app_launch_fallback_screen
          : DEFAULT_APP_LAUNCH_CONFIG.fallback,
        mode: isAppLaunchMode(data.platform.app_launch_mode)
          ? data.platform.app_launch_mode
          : DEFAULT_APP_LAUNCH_CONFIG.mode,
      });
      setEditor(next);
      return;
    }
    if (next === 'updateGate') {
      setGateForm({
        min: data.platform.min_supported_version ?? DEFAULT_MIN_SUPPORTED_VERSION,
        platform: normalizeUpdateGatePlatform(data.platform.update_gate_platform),
        noteTr: data.platform.update_note_tr ?? '',
        noteEn: data.platform.update_note_en ?? '',
      });
      setEditor(next);
      return;
    }
    if (next === 'platform') {
      setPlatformForm({
        language: data.platform.default_language,
        supportEmail: data.platform.support_email ?? '',
        minPrice: String(data.platform.min_call_price),
        maxPrice: String(data.platform.max_call_price),
        maintenance: data.platform.maintenance_mode,
      });
    }
    if (next === 'commission') {
      setCommissionForm({
        ratePercent: data.finance.commission_rate_bps === null ? '' : String(data.finance.commission_rate_bps / 100),
        horizonDays: '1',
      });
    }
    if (next === 'usd') {
      setUsdForm(data.finance.usd_per_coin_micros === null ? '' : String(data.finance.usd_per_coin_micros / 1_000_000));
    }
    if (next === 'payout') {
      setPayoutForm({
        provider: data.finance.payout_provider ?? '',
        holdHours: data.finance.earnings_hold_hours === null ? '' : String(data.finance.earnings_hold_hours),
        minMinor: String(data.finance.min_withdrawal_minor),
        maxMinor: data.finance.max_withdrawal_minor === null ? '' : String(data.finance.max_withdrawal_minor),
        weekday: String(data.finance.payout_weekday),
      });
    }
    if (next === 'linkout' && linkoutQuery.data) {
      setLinkoutForm({
        enabled: Boolean(linkoutQuery.data.enabled),
        countries: (linkoutQuery.data.countries ?? []).join(', '),
        platforms: (linkoutQuery.data.platforms ?? []).map((x) => x.toLowerCase()),
        url: linkoutQuery.data.url ?? 'https://sigochat.com/app/coins',
      });
    }
    if (next === 'crypto' && cryptoQuery.data) {
      setCryptoForm({
        enabled: Boolean(cryptoQuery.data.enabled),
        assets: (cryptoQuery.data.assets ?? ['usdt']).map((x) => x.toLowerCase()),
        networks: (cryptoQuery.data.networks ?? ['tron']).map((x) => x.toLowerCase()),
        blocked: (cryptoQuery.data.blocked_countries ?? []).join(', '),
        platforms: (cryptoQuery.data.blocked_platforms ?? []).map((x) => x.toLowerCase()),
      });
    }
    setEditor(next);
  };

  const close = () => {
    if (busy) return;
    setEditor(null);
    setReason('');
    setCountrySearch('');
    setError(null);
  };

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    setError(null);
    try {
      if (editor === 'support') {
        const nextTelegram = supportForm.telegramUrl.trim();
        const nextWhatsApp = normalizeWhatsAppNumber(supportForm.whatsappNumber);
        const telegramChanged = nextTelegram !== (telegramChannel?.url ?? '');
        const whatsappChanged = nextWhatsApp !== null && nextWhatsApp !== whatsappNumber;
        if (!nextWhatsApp) {
          throw new Error(
            'WhatsApp numarası ülke koduyla birlikte 8-15 rakam olmalıdır. Örn. +90 532 449 43 74'
          );
        }
        if (!telegramChanged && !whatsappChanged) {
          throw new Error('Kaydedilecek bir değişiklik yok.');
        }
        if (telegramChanged) {
          await adminRpc('admin_update_support_channel', {
            p_channel: 'telegram',
            p_url: nextTelegram,
            p_reason: reason.trim(),
          });
        }
        if (whatsappChanged) {
          await adminRpc('admin_update_support_channel', {
            p_channel: 'whatsapp',
            p_url: `https://wa.me/${nextWhatsApp}`,
            p_reason: reason.trim(),
          });
        }
      } else if (editor === 'appLaunch') {
        await adminRpc('admin_set_app_launch', {
          p_screen: launchForm.screen,
          p_fallback_screen: launchForm.fallback,
          p_mode: launchForm.mode,
          p_reason: reason.trim(),
        });
      } else if (editor === 'updateGate') {
        const min = gateForm.min.trim();
        if (!normalizeVersion(min)) {
          throw new Error('Sürüm 1.3 ya da 1.3.0 biçiminde olmalı (rakam, en fazla üç bölüm).');
        }
        if (
          gateForm.noteTr.trim().length > MAX_UPDATE_NOTE ||
          gateForm.noteEn.trim().length > MAX_UPDATE_NOTE
        ) {
          throw new Error(`Not en fazla ${MAX_UPDATE_NOTE} karakter olabilir.`);
        }
        await adminRpc('admin_set_app_update_gate', {
          p_min_version: min,
          p_note_tr: gateForm.noteTr.trim() || null,
          p_note_en: gateForm.noteEn.trim() || null,
          p_reason: reason.trim(),
          p_platform: gateForm.platform,
        });
      } else if (editor === 'countryOrder') {
        await adminRpc('admin_set_discover_country_order', {
          p_country_codes: countryOrderForm,
          p_reason: reason.trim(),
        });
      } else if (editor === 'platform') {
        const minPrice = Number.parseInt(platformForm.minPrice, 10);
        const maxPrice = Number.parseInt(platformForm.maxPrice, 10);
        if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) throw new Error('Fiyat alanları sayı olmalı.');
        await adminRpc('admin_update_platform_settings', {
          p_default_language: platformForm.language,
          p_support_email: platformForm.supportEmail.trim(),
          p_maintenance_mode: platformForm.maintenance,
          p_reason: reason.trim(),
        });
        await adminRpc('admin_set_price_limits', {
          p_min_call_price: minPrice,
          p_max_call_price: maxPrice,
          p_reason: reason.trim(),
        });
      } else if (editor === 'commission') {
        const percent = Number.parseFloat(commissionForm.ratePercent.replace(',', '.'));
        if (Number.isNaN(percent)) throw new Error('Komisyon oranı sayı olmalı.');
        const effective = new Date(Date.now() + Number(commissionForm.horizonDays) * 86_400_000 + 60_000);
        await adminRpc('admin_schedule_commission', {
          p_rate_bps: Math.round(percent * 100),
          p_effective_from: effective.toISOString(),
          p_reason: reason.trim(),
        });
      } else if (editor === 'usd') {
        const value = Number.parseFloat(usdForm.replace(',', '.'));
        if (Number.isNaN(value) || value <= 0) throw new Error('Coin değeri sıfırdan büyük bir sayı olmalı.');
        await adminRpc('admin_set_usd_per_coin', {
          p_usd_per_coin_micros: Math.round(value * 1_000_000),
          p_reason: reason.trim(),
        });
      } else if (editor === 'payout') {
        const hold = payoutForm.holdHours.trim() === '' ? null : Number.parseInt(payoutForm.holdHours, 10);
        const minMinor = Number.parseInt(payoutForm.minMinor, 10);
        const maxMinor = payoutForm.maxMinor.trim() === '' ? null : Number.parseInt(payoutForm.maxMinor, 10);
        if (Number.isNaN(minMinor) || (hold !== null && Number.isNaN(hold)) || (maxMinor !== null && Number.isNaN(maxMinor))) {
          throw new Error('Tüm sayı alanları geçerli olmalı.');
        }
        const weekday = Number.parseInt(payoutForm.weekday, 10);
        if (Number.isNaN(weekday) || weekday < 1 || weekday > 7) {
          throw new Error('Ödeme günü 1 ile 7 arasında olmalı.');
        }
        await adminRpc('admin_update_payout_settings', {
          p_payout_provider: payoutForm.provider.trim() || null,
          p_earnings_hold_hours: hold,
          p_min_withdrawal_minor: minMinor,
          p_max_withdrawal_minor: maxMinor,
          p_reason: reason.trim(),
        });
        if (weekday !== data?.finance.payout_weekday || data?.finance.payout_cadence !== 'weekly') {
          await adminRpc('admin_set_payout_weekday', {
            p_weekday: weekday,
            p_reason: reason.trim(),
          });
        }
      } else if (editor === 'linkout') {
        const allowed = cryptoCountryCodes(linkoutForm.countries);
        const target = linkoutForm.url.trim();
        if (allowed.some((code) => code.length !== 2)) {
          throw new Error('Ülke kodları iki harf olmalı ve virgülle ayrılmalı (örn. US, DE).');
        }
        if (allowed.length > 250) throw new Error('En fazla 250 ülke kodu girilebilir.');
        if (linkoutForm.platforms.some((pl) => pl !== 'ios' && pl !== 'android')) {
          throw new Error('Yalnızca iOS veya Android derlemesi seçilebilir.');
        }
        if (!HTTPS_LINKOUT_PATTERN.test(target) || target.length > 300) {
          throw new Error('Adres https:// ile başlamalı ve en fazla 300 karakter olmalı.');
        }
        if (linkoutForm.enabled && (!allowed.length || !linkoutForm.platforms.length)) {
          throw new Error('Anahtar açıksa en az bir ülke ve bir derleme seç.');
        }
        await adminRpc('admin_set_web_linkout_settings', {
          p_enabled: linkoutForm.enabled,
          p_countries: allowed,
          p_platforms: linkoutForm.platforms,
          p_url: target,
          p_reason: reason.trim(),
        });
      } else if (editor === 'crypto') {
        const blocked = cryptoCountryCodes(cryptoForm.blocked);
        if (!cryptoForm.assets.length) throw new Error('En az bir varlık seç (USDT veya USDC).');
        if (!cryptoForm.networks.length) throw new Error('En az bir ağ seç (TRC-20, ERC-20, Polygon).');
        if (blocked.some((code) => code.length !== 2)) {
          throw new Error('Ülke kodları iki harf olmalı ve virgülle ayrılmalı (örn. TR, NG).');
        }
        if (blocked.length > 250) throw new Error('En fazla 250 ülke kodu girilebilir.');
        if (cryptoForm.platforms.some((pl) => pl !== 'ios' && pl !== 'android')) {
          throw new Error('Yalnızca iOS veya Android engellenebilir.');
        }
        await adminRpc('admin_set_crypto_payout_settings', {
          p_enabled: cryptoForm.enabled,
          p_assets: cryptoForm.assets,
          p_networks: cryptoForm.networks,
          p_blocked_countries: blocked,
          p_blocked_platforms: cryptoForm.platforms,
          p_reason: reason.trim(),
        });
      }
      setBusy(false);
      setEditor(null);
      setReason('');
      setCountrySearch('');
      query.reload();
      orderQuery.reload();
      supportQuery.reload();
      cryptoQuery.reload();
      linkoutQuery.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('settings.view')) return <InfoBanner>Platform ayarları için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Sistem Ayarları" subtitle="Platform, fiyat, komisyon ve çekim" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

        {data && tab === 'general' ? (
          <>
            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('platform')} /> : null}>
              Platform
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Varsayılan dil', value: data.platform.default_language.toUpperCase() },
                  { label: 'Arama fiyatı', value: `${fmtNumber(data.platform.min_call_price)} – ${fmtNumber(data.platform.max_call_price)} coin/dk` },
                  { label: 'Destek e-postası', value: data.platform.support_email ?? '—' },
                  {
                    label: 'Bakım modu',
                    value: <StatusBadge label={data.platform.maintenance_mode ? 'Açık' : 'Kapalı'} tone={data.platform.maintenance_mode ? 'danger' : 'success'} />,
                  },
                  { label: 'Son güncelleme', value: fmtRelative(data.platform.updated_at) },
                ]}
              />
            </SectionCard>
            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('appLaunch')} /> : null}>
              Uygulama açılış ekranı
            </SectionTitle>
            <SectionCard
              title="Açılış hedefi"
              subtitle="Kullanıcı uygulamanın hangi ekranla açılacağını belirler. Hedef kapalıysa yedek ekran kullanılır."
            >
              <KeyValueList
                rows={[
                  { label: 'Açılış ekranı', value: appLaunchLabel(data.platform.app_launch_screen) },
                  { label: 'Yedek ekran', value: appLaunchLabel(data.platform.app_launch_fallback_screen) },
                  {
                    label: 'Açılma biçimi',
                    value: APP_LAUNCH_MODES.find((item) => item.key === data.platform.app_launch_mode)?.label ?? '—',
                  },
                  { label: 'Son güncelleme', value: fmtRelative(data.platform.updated_at) },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('updateGate')} /> : null}>
              Güncelleme ekranı
            </SectionTitle>
            <SectionCard
              title="Eski sürüm uyarısı"
              subtitle="Seçilen işletim sistemindeki eski sürüm kullanıcılar uygulamayı kapatıp yeniden açtığında modern güncelleme ekranını görür; buton işletim sistemine göre Play Store veya App Store açar. Görüşme/sohbet sırasında ekran açılmaz."
            >
              <KeyValueList
                rows={[
                  {
                    label: 'Hedef işletim sistemi',
                    value: (
                      <StatusBadge
                        label={updateGatePlatformLabel(data.platform.update_gate_platform)}
                        tone={normalizeUpdateGatePlatform(data.platform.update_gate_platform) === 'all' ? 'neutral' : 'accent'}
                      />
                    ),
                  },
                  { label: 'Gereken en eski sürüm', value: data.platform.min_supported_version ?? DEFAULT_MIN_SUPPORTED_VERSION },
                  {
                    label: 'Türkçe karşılama notu',
                    value: (
                      <StatusBadge
                        label={data.platform.update_note_tr ? `${data.platform.update_note_tr.length} karakter` : 'Yerleşik metin'}
                        tone={data.platform.update_note_tr ? 'accent' : 'neutral'}
                      />
                    ),
                  },
                  {
                    label: 'İngilizce karşılama notu',
                    value: (
                      <StatusBadge
                        label={data.platform.update_note_en ? `${data.platform.update_note_en.length} karakter` : 'Yerleşik metin'}
                        tone={data.platform.update_note_en ? 'accent' : 'neutral'}
                      />
                    ),
                  },
                  { label: 'Son güncelleme', value: fmtRelative(data.platform.updated_at) },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('countryOrder')} /> : null}>
              Keşfet ülke sırası
            </SectionTitle>
            <SectionCard
              title="Ülke filtre çipleri"
              subtitle="Önce bu sırayla görünür; listede olmayan ülkeler kullanıcı sayısına göre arkadan eklenir."
            >
              {orderQuery.loading && !orderQuery.data ? <LoadingBlock /> : null}
              {orderQuery.error && !orderQuery.data ? (
                <ErrorBlock message={orderQuery.error} onRetry={orderQuery.reload} />
              ) : null}
              {orderQuery.data ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {orderQuery.data.order.map((code) => (
                    <View
                      key={code}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.xs,
                        borderRadius: radius.full,
                        backgroundColor: colors.surfaceStrong,
                      }}
                    >
                      <AppText variant="small">
                        {flagEmoji(code)} {countryNames.get(code) ?? code}
                      </AppText>
                    </View>
                  ))}
                  {orderQuery.data.order.length === 0 ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Sıra listesi boş; tüm ülkeler kullanıcı sayısına göre sıralanır.
                    </AppText>
                  ) : null}
                </View>
              ) : null}
            </SectionCard>

            <MostLovedAdminSection />

            <DiscoverWindowSizeAdminSection />

            <WalletPaymentMethodsAdminSection />

            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('support')} /> : null}>
              Destek kanalları
            </SectionTitle>
            <SectionCard
              title="Telegram ve WhatsApp"
              subtitle="Yardım merkezi, ayarlar ve giriş/kayıt ekranlarındaki destek kanalları. Değiştirilince uygulama yeni değeri otomatik alır."
            >
              {supportQuery.loading && !supportQuery.data ? <LoadingBlock /> : null}
              {supportQuery.error && !supportQuery.data ? (
                <ErrorBlock message={supportQuery.error} onRetry={supportQuery.reload} />
              ) : null}
              {supportQuery.data ? (
                <KeyValueList
                  rows={[
                    { label: 'WhatsApp numarası', value: whatsappDisplay },
                    { label: 'WhatsApp son güncelleme', value: whatsappChannel?.updated_at ? fmtDateTime(whatsappChannel.updated_at) : '—' },
                    { label: 'Telegram bağlantısı', value: telegramChannel?.url ?? 'Tanımsız' },
                    { label: 'Telegram son güncelleme', value: telegramChannel?.updated_at ? fmtDateTime(telegramChannel.updated_at) : '—' },
                  ]}
                />
              ) : null}
            </SectionCard>

            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('partnerBanks')} /> : null}>
              Sigo’nun çalıştığı bankalar
            </SectionTitle>
            <SectionCard
              title="Öneri banka listesi"
              subtitle="Kullanıcı hesabını bu bankalarda Sigo koduyla ve davet mesajınla açar; mobil öneri kartı bu listeyi anında okur. Eklemek de mesajı gizlemek de sürüm gerektirmez."
            >
              {partnerBanksQuery.loading && !partnerBanksQuery.data ? <LoadingBlock /> : null}
              {partnerBanksQuery.error && !partnerBanksQuery.data ? (
                <ErrorBlock message={partnerBanksQuery.error} onRetry={partnerBanksQuery.reload} />
              ) : null}
              {partnerBanksQuery.data ? (
                <>
                  <KeyValueList
                    rows={[
                      {
                        label: 'Aktif banka',
                        value: `${partnerBanksQuery.data.active_count} / ${partnerBanksQuery.data.total_count}`,
                      },
                      {
                        label: 'İlk öneri',
                        value: partnerBanksQuery.data.rows[0]?.name ?? 'Kayıt yok',
                      },
                      {
                        label: 'Sigo kodu',
                        value:
                          partnerBanksQuery.data.rows.find((row) => row.campaign_code)?.campaign_code ??
                          'Kullanıcının davet kodu önerilir',
                      },
                      {
                        label: 'Açık davet mesajı',
                        value: `${partnerBanksQuery.data.referral_count} banka`,
                      },
                    ]}
                  />
                  {!partnerBanksQuery.data.rows.length ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Henüz banka yok. Bir banka eklediğinde kullanıcının bilgi talebi formunda kayıt
                      bağlantısı, kapağı, logosu, Sigo kodu ve davet mesajı tek dokunuşla görünür.
                    </AppText>
                  ) : null}
                </>
              ) : null}
            </SectionCard>

            <InfoBanner tone={data.platform.maintenance_mode ? 'warning' : 'info'}>
              {data.platform.maintenance_mode
                ? 'Bakım modu açık: istemciler yeni işlem başlatamaz.'
                : 'Bakım modu kapalı. Fiyat sınırları 20–70 coin arasında olmalı.'}
            </InfoBanner>
            {!has('settings.manage') ? <InfoBanner>Düzenleme için settings.manage yetkisi gerekir.</InfoBanner> : null}
          </>
        ) : null}

        {data && tab === 'finance' ? (
          <>
            <SectionTitle
              right={has('commission.manage') ? <ActionPill label="Planla" icon="calendar" onPress={() => open('commission')} /> : null}
            >
              Komisyon
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Aktif oran', value: data.finance.commission_rate_bps === null ? 'Tanımsız' : fmtPercentBps(data.finance.commission_rate_bps) },
                  {
                    label: 'Dağıtım',
                    value: <StatusBadge label={data.finance.distribution_ready ? 'Hazır' : 'Eksik ayar'} tone={data.finance.distribution_ready ? 'success' : 'danger'} />,
                  },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('finance.settings') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('usd')} /> : null}>
              Coin değeri
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  {
                    label: 'USD / coin',
                    value:
                      data.finance.usd_per_coin_micros === null
                        ? 'Tanımsız'
                        : `$${(data.finance.usd_per_coin_micros / 1_000_000).toFixed(6)}`,
                  },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('finance.settings') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('payout')} /> : null}>
              Çekim ve ödeme
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Ödeme sağlayıcı', value: data.finance.payout_provider ?? 'Tanımsız' },
                  {
                    label: 'Haftalık ödeme günü',
                    value:
                      data.finance.payout_cadence === 'weekly'
                        ? `Her hafta ${PAYOUT_WEEKDAY_NAMES[data.finance.payout_weekday] ?? data.finance.payout_weekday}`
                        : `Aylık: ayın ${data.finance.payout_batch_day}. günü`,
                  },
                  { label: 'Bekleme süresi', value: data.finance.earnings_hold_hours === null ? 'Tanımsız' : `${fmtNumber(data.finance.earnings_hold_hours)} saat` },
                  { label: 'Min. çekim', value: fmtMoney(data.finance.min_withdrawal_minor) },
                  { label: 'Maks. çekim', value: data.finance.max_withdrawal_minor === null ? 'Sınırsız' : fmtMoney(data.finance.max_withdrawal_minor) },
                ]}
              />
            </SectionCard>

            {cryptoQuery.data ? (
              <>
                <SectionTitle
                  right={
                    has('finance.settings') ? (
                      <ActionPill label="Düzenle" icon="create" onPress={() => open('crypto')} />
                    ) : null
                  }
                >
                  Kripto varış adresleri
                </SectionTitle>
                <SectionCard>
                  <KeyValueList
                    rows={[
                      {
                        label: 'Kanal',
                        value: (
                          <StatusBadge
                            label={cryptoQuery.data.enabled ? 'Açık' : 'Kapalı'}
                            tone={cryptoQuery.data.enabled ? 'success' : 'neutral'}
                          />
                        ),
                      },
                      {
                        label: 'Varlıklar',
                        value:
                          (cryptoQuery.data.assets ?? [])
                            .map((asset) => CRYPTO_ASSET_LABELS[asset.toLowerCase()] ?? asset)
                            .join(', ') || 'Tanımsız',
                      },
                      {
                        label: 'Ağlar',
                        value:
                          (cryptoQuery.data.networks ?? [])
                            .map((net) => CRYPTO_NETWORK_LABELS[net.toLowerCase()] ?? net)
                            .join(', ') || 'Tanımsız',
                      },
                      {
                        label: 'Ödeme yapılmayan ülkeler',
                        value: (cryptoQuery.data.blocked_countries ?? []).join(', ') || 'Yok',
                      },
                      {
                        label: 'Kapalı cihazlar',
                        value:
                          (cryptoQuery.data.blocked_platforms ?? [])
                            .map((pl) => CRYPTO_PLATFORM_LABELS[pl.toLowerCase()] ?? pl)
                            .join(', ') || 'Yok',
                      },
                      {
                        label: 'Son güncelleme',
                        value: cryptoQuery.data.updated_at ? fmtDateTime(cryptoQuery.data.updated_at) : '—',
                      },
                    ]}
                  />
                </SectionCard>
                <InfoBanner tone={cryptoQuery.data.enabled ? 'warning' : 'info'}>
                  Kripto burada yalnızca ödemenin ulaşacağı adrestir; kazanç ve çekim tutarları dolar
                  üzerinden yazılmaya devam eder. Mağaza kuralları gereği kullanıcıya coin bakiyesi,
                  fiyat veya bozdurma gösterilmez; adresi kullanıcı kendisi beyan eder.
                </InfoBanner>
              </>
            ) : null}

            {linkoutQuery.data ? (
              <>
                <SectionTitle
                  right={
                    has('finance.settings') ? (
                      <ActionPill label="Düzenle" icon="create" onPress={() => open('linkout')} />
                    ) : null
                  }
                >
                  Web mağazası bağlantısı
                </SectionTitle>
                <SectionCard>
                  <KeyValueList
                    rows={[
                      {
                        label: 'Bağlantı',
                        value: (
                          <StatusBadge
                            label={linkoutQuery.data.enabled ? 'Açık' : 'Kapalı'}
                            tone={linkoutQuery.data.enabled ? 'success' : 'neutral'}
                          />
                        ),
                      },
                      {
                        label: 'İzinli ülkeler',
                        value: (linkoutQuery.data.countries ?? []).join(', ') || 'Yok (hiçbir ülke görmez)',
                      },
                      {
                        label: 'Göründüğü derlemeler',
                        value:
                          (linkoutQuery.data.platforms ?? [])
                            .map((pl) => CRYPTO_PLATFORM_LABELS[pl.toLowerCase()] ?? pl)
                            .join(', ') || 'Yok',
                      },
                      { label: 'Adres', value: linkoutQuery.data.url ?? '—' },
                      {
                        label: 'Son güncelleme',
                        value: linkoutQuery.data.updated_at
                          ? fmtDateTime(linkoutQuery.data.updated_at)
                          : '—',
                      },
                    ]}
                  />
                </SectionCard>
                <InfoBanner tone="warning">
                  Bu bağlantı mağaza dışı ödemeye yönlendirir ve izin listesiyle çalışır: listeye
                  yazılmayan ülkede veya derlemede hiçbir kullanıcı göremez. Google Play External
                  Content Links yalnızca ABD içindir, kayıt + onay + servis ücreti gerektirir; Apple
                  external purchase entitlement AB ülkeleri + Brezilya + Japonya içindir ve ayrı
                  başvuru ister. Onay gelmeden açmak iki mağazada da ihlal sayılır.
                </InfoBanner>
              </>
            ) : null}

            {has('finance.view') || has('commission.manage') ? <CommissionHistory /> : null}
          </>
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={editor === 'appLaunch'}
        title="Uygulama açılış ekranı"
        description="Kullanıcı uygulamanın hangi ekranla açılacağını seçer. Değişiklik bir sonraki açılışta etkili olur."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Açılış ekranı
        </AppText>
        <ChipBar
          options={LAUNCH_SCREEN_CHIPS}
          value={launchForm.screen}
          onChange={(value) =>
            setLaunchForm((current) => ({ ...current, screen: appLaunchOption(value)?.key ?? current.screen }))
          }
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Yedek ekran (açılış hedefi Özellik Kontrolü ile kapalıysa)
        </AppText>
        <ChipBar
          options={LAUNCH_SCREEN_CHIPS}
          value={launchForm.fallback}
          onChange={(value) =>
            setLaunchForm((current) => ({ ...current, fallback: appLaunchOption(value)?.key ?? current.fallback }))
          }
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Açılma biçimi
        </AppText>
        <ChipBar
          options={LAUNCH_MODE_CHIPS}
          value={launchForm.mode}
          onChange={(value) =>
            setLaunchForm((current) => ({
              ...current,
              mode: isAppLaunchMode(value) ? value : current.mode,
            }))
          }
        />
        <AppText variant="small" color={colors.textSecondary}>
          {APP_LAUNCH_MODES.find((item) => item.key === launchForm.mode)?.description}
        </AppText>
        <InfoBanner tone="info">
          Keşfet ve Akış aynı ekranın iki görünümüdür; seçim alt menüdeki görünüme geçer. Bildirim ya
          da bağlantıyla başka bir ekrana düşen açılışlar yönlendirilmez.
        </InfoBanner>
        <ActionPill
          label="Varsayılana dön"
          tone="neutral"
          disabled={busy}
          onPress={() => setLaunchForm({ ...DEFAULT_APP_LAUNCH_CONFIG })}
        />
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'updateGate'}
        title="Güncelleme ekranı"
        description="Hedef işletim sistemini, gereken en küçük sürümü ve karşılama notunu belirler. Kaydettiğin an canlıya yansır; kullanıcılar uygulamayı kapatıp yeniden açtığında ekranı görür. Görüşme, canlı yayın veya sohbet sırasında gösterilmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Yayınla"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !normalizeVersion(gateForm.min)}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Hedef işletim sistemi
        </AppText>
        <ChipBar
          options={UPDATE_GATE_PLATFORMS}
          value={gateForm.platform}
          onChange={(value) =>
            setGateForm((current) => ({
              ...current,
              platform: normalizeUpdateGatePlatform(value),
            }))
          }
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Gereken en eski sürüm (ör. 1.3.0; kapatmak için 1.0.0)
        </AppText>
        <TextInput
          value={gateForm.min}
          onChangeText={(value) => setGateForm((current) => ({ ...current, min: value }))}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={16}
          placeholder="1.0.0"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Karşılama notu · Türkçe (boş bırakılırsa uygulamanın kendi metni gösterilir)
        </AppText>
        <TextInput
          value={gateForm.noteTr}
          onChangeText={(value) => setGateForm((current) => ({ ...current, noteTr: value }))}
          multiline
          maxLength={MAX_UPDATE_NOTE}
          placeholder="Bu özellik senin sürümünde yok, lütfen güncelle."
          placeholderTextColor={colors.muted}
          style={[styles.field, { height: 88, paddingTop: 10, textAlignVertical: 'top' }]}
        />
        <AppText variant="small" color={colors.muted}>
          {gateForm.noteTr.trim().length}/{MAX_UPDATE_NOTE}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          Karşılama notu · İngilizce
        </AppText>
        <TextInput
          value={gateForm.noteEn}
          onChangeText={(value) => setGateForm((current) => ({ ...current, noteEn: value }))}
          multiline
          maxLength={MAX_UPDATE_NOTE}
          placeholder="This feature is not in your version, please update."
          placeholderTextColor={colors.muted}
          style={[styles.field, { height: 88, paddingTop: 10, textAlignVertical: 'top' }]}
        />
        <AppText variant="small" color={colors.muted}>
          {gateForm.noteEn.trim().length}/{MAX_UPDATE_NOTE}
        </AppText>
        <InfoBanner tone="danger">
          Buraya yazacağın sürüm, mağazadaki yayınlanan sürümden yüksek olmasın: o zaman
          güncel kullanıcılar da güncelleme ekranına takılır. Uygulamanın OTA kanalı olmadığı
          için ekran yalnızca güncelleme ekranını içeren yeni yapılardan itibaren görünür.
          1.0.0 yazarsan açılış ekranı kimseye gösterilmez.
        </InfoBanner>
        <AppText variant="small" color={colors.textSecondary}>
          Seçilen işletim sistemindeki eski sürüm kullanıcılar uygulamayı tamamen kapatıp
          yeniden açtığında bu ekranı görür. Görüşme, canlı yayın veya sohbet sırasında ekran
          açılmaz; uygulama arka plandan öne gelince de gösterilmez. Ek olarak bildirimin
          `data.min_version` alanı ve yapımda olmayan rotaya giden bağlantı kapısı çalışmaya
          devam eder; toplu duyurudaki “Güncelleme ekranı” düğmesi bağlantıyı kendiliğinden
          doldurur.
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          Mağaza bağlantısı işletim sistemine göre seçilir: Android {"→"} {PLAY_STORE_URL} · iOS
          {"→"} {APP_STORE_URL}
        </AppText>
        <ActionPill
          label="Varsayılana dön"
          tone="neutral"
          disabled={busy}
          onPress={() =>
            setGateForm({
              min: DEFAULT_MIN_SUPPORTED_VERSION,
              platform: 'all',
              noteTr: '',
              noteEn: '',
            })
          }
        />
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'countryOrder'}
        title="Keşfet ülke sırasını düzenle"
        description="Önce gösterilecek ülkeleri sıralayın; listede olmayanlar kullanıcı sayısına göre arkadan eklenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Sıralı ülkeler ({countryOrderForm.length}/60)
        </AppText>
        <View style={{ gap: spacing.xs }}>
          {countryOrderForm.map((code, index) => (
            <View
              key={code}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: 4,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <AppText variant="caption" color={colors.textSecondary} style={{ width: 22 }}>
                {index + 1}.
              </AppText>
              <AppText variant="small" style={{ flex: 1 }}>
                {flagEmoji(code)} {countryNames.get(code) ?? code}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${countryNames.get(code) ?? code} yukarı`}
                disabled={busy || index === 0}
                onPress={() => moveCountry(index, -1)}
                style={{ padding: 6, opacity: busy || index === 0 ? 0.3 : 1 }}
              >
                <Ionicons name="chevron-up" size={18} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${countryNames.get(code) ?? code} aşağı`}
                disabled={busy || index === countryOrderForm.length - 1}
                onPress={() => moveCountry(index, 1)}
                style={{ padding: 6, opacity: busy || index === countryOrderForm.length - 1 ? 0.3 : 1 }}
              >
                <Ionicons name="chevron-down" size={18} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${countryNames.get(code) ?? code} kaldır`}
                disabled={busy}
                onPress={() => removeCountry(code)}
                style={{ padding: 6, opacity: busy ? 0.3 : 1 }}
              >
                <Ionicons name="close" size={18} color={colors.danger} />
              </Pressable>
            </View>
          ))}
          {countryOrderForm.length === 0 ? (
            <AppText variant="small" color={colors.textSecondary}>
              Sıra listesi boş; tüm ülkeler kullanıcı sayısına göre sıralanır.
            </AppText>
          ) : null}
        </View>
        <ActionPill
          label="Varsayılana dön"
          tone="neutral"
          disabled={busy}
          onPress={() => setCountryOrderForm([...DEFAULT_COUNTRY_ORDER])}
        />
        <AppText variant="caption" color={colors.textSecondary}>Ülke ekle</AppText>
        <TextInput
          value={countrySearch}
          onChangeText={setCountrySearch}
          placeholder="Ülke adı veya kodu ara… (örn. Nijerya, NG)"
          placeholderTextColor={colors.muted}
          editable={!busy && countryOrderForm.length < 60}
          style={styles.field}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {availableCountries.slice(0, 40).map((country) => (
            <Pressable
              key={country.code}
              accessibilityRole="button"
              disabled={busy || countryOrderForm.length >= 60}
              onPress={() => addCountry(country.code)}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: 6,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
                opacity: busy || countryOrderForm.length >= 60 ? 0.4 : 1,
              }}
            >
              <AppText variant="caption">
                {flagEmoji(country.code)} {country.name_tr}
              </AppText>
            </Pressable>
          ))}
          {availableCountries.length === 0 ? (
            <AppText variant="small" color={colors.textSecondary}>
              {countryOrderForm.length >= 60 ? 'En fazla 60 ülke eklenebilir.' : 'Eşleşen ülke yok.'}
            </AppText>
          ) : null}
          {availableCountries.length > 40 ? (
            <AppText variant="small" color={colors.textSecondary}>
              {availableCountries.length - 40} ülke daha; aramayla daraltın.
            </AppText>
          ) : null}
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'platform'}
        title="Platform ayarlarını güncelle"
        description="Dil, destek e-postası, fiyat sınırları ve bakım modu birlikte kaydedilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        danger={platformForm.maintenance}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Varsayılan dil</AppText>
        <ChipBar options={LANGUAGES} value={platformForm.language} onChange={(value) => setPlatformForm({ ...platformForm, language: value })} />
        <AppText variant="caption" color={colors.textSecondary}>Destek e-postası</AppText>
        <TextInput
          value={platformForm.supportEmail}
          onChangeText={(value) => setPlatformForm({ ...platformForm, supportEmail: value })}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="destek@sigo.app"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Min. fiyat (coin)</AppText>
            <TextInput
              value={platformForm.minPrice}
              onChangeText={(value) => setPlatformForm({ ...platformForm, minPrice: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Maks. fiyat (coin)</AppText>
            <TextInput
              value={platformForm.maxPrice}
              onChangeText={(value) => setPlatformForm({ ...platformForm, maxPrice: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <ActionPill
            label={platformForm.maintenance ? 'Bakım açık ✓' : 'Bakım modunu aç'}
            tone="danger"
            onPress={() => setPlatformForm({ ...platformForm, maintenance: true })}
          />
          <ActionPill
            label={platformForm.maintenance ? 'Bakımı kapat' : 'Normal mod ✓'}
            tone="neutral"
            onPress={() => setPlatformForm({ ...platformForm, maintenance: false })}
          />
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'commission'}
        title="Komisyon oranı planla"
        description="Oran ileri bir tarihte yürürlüğe girer; geçmiş işlemler etkilenmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Planla"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Oran (%)</AppText>
        <TextInput
          value={commissionForm.ratePercent}
          onChangeText={(value) => setCommissionForm({ ...commissionForm, ratePercent: value })}
          keyboardType="decimal-pad"
          placeholder="örn. 25"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>Yürürlük</AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {[
            ['1', '24 saat sonra'],
            ['7', '7 gün sonra'],
            ['30', '30 gün sonra'],
          ].map(([days, label]) => (
            <ActionPill
              key={days}
              label={label}
              tone={commissionForm.horizonDays === days ? 'accent' : 'neutral'}
              onPress={() => setCommissionForm({ ...commissionForm, horizonDays: days })}
            />
          ))}
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'usd'}
        title="Coin değerini ayarla"
        description="1 coin’in USD karşılığı. Kazanç hesaplarında kullanılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>USD / coin</AppText>
        <TextInput
          value={usdForm}
          onChangeText={setUsdForm}
          keyboardType="decimal-pad"
          placeholder="örn. 0.005"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'payout'}
        title="Çekim ayarları"
        description="Ödeme sağlayıcı, kazanç bekleme süresi ve çekim limitleri (sent cinsinden)."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Ödeme sağlayıcı</AppText>
        <TextInput
          value={payoutForm.provider}
          onChangeText={(value) => setPayoutForm({ ...payoutForm, provider: value })}
          autoCapitalize="none"
          placeholder="örn. stripe"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>Haftalık ödeme günü (Europe/Istanbul)</AppText>
        <ChipBar
          options={PAYOUT_WEEKDAYS}
          value={payoutForm.weekday}
          onChange={(value) => setPayoutForm({ ...payoutForm, weekday: value })}
        />
        <AppText variant="caption" color={colors.textSecondary}>Kazanç bekleme süresi (saat)</AppText>
        <TextInput
          value={payoutForm.holdHours}
          onChangeText={(value) => setPayoutForm({ ...payoutForm, holdHours: value })}
          keyboardType="number-pad"
          placeholder="0–720"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Min. çekim (sent)</AppText>
            <TextInput
              value={payoutForm.minMinor}
              onChangeText={(value) => setPayoutForm({ ...payoutForm, minMinor: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Maks. çekim (sent)</AppText>
            <TextInput
              value={payoutForm.maxMinor}
              onChangeText={(value) => setPayoutForm({ ...payoutForm, maxMinor: value })}
              keyboardType="number-pad"
              placeholder="Sınırsız"
              placeholderTextColor={colors.muted}
              style={styles.field}
            />
          </View>
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'crypto'}
        title="Kripto varış adresleri"
        description="Kapalıyken uygulamada kripto seçeneği hiç görünmez; açıkken bile kapalı ülke kodlarında veya engelli mağaza derlemesinde teklif edilmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <ActionPill
            label={cryptoForm.enabled ? 'Kanal açık ✓' : 'Kanalı aç'}
            tone="accent"
            onPress={() => setCryptoForm({ ...cryptoForm, enabled: true })}
          />
          <ActionPill
            label={cryptoForm.enabled ? 'Kanalı kapat' : 'Kanal kapalı ✓'}
            tone="neutral"
            onPress={() => setCryptoForm({ ...cryptoForm, enabled: false })}
          />
        </View>
        <AppText variant="caption" color={colors.textSecondary}>İzin verilen varlıklar</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CRYPTO_ASSET_OPTIONS.map((option) => (
            <ActionPill
              key={option.value}
              label={
                cryptoForm.assets.includes(option.value) ? `${option.label} ✓` : option.label
              }
              tone={cryptoForm.assets.includes(option.value) ? 'accent' : 'neutral'}
              onPress={() =>
                setCryptoForm({
                  ...cryptoForm,
                  assets: cryptoForm.assets.includes(option.value)
                    ? cryptoForm.assets.filter((value) => value !== option.value)
                    : [...cryptoForm.assets, option.value],
                })
              }
            />
          ))}
        </View>
        <AppText variant="caption" color={colors.textSecondary}>İzin verilen ağlar</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CRYPTO_NETWORK_OPTIONS.map((option) => (
            <ActionPill
              key={option.value}
              label={
                cryptoForm.networks.includes(option.value) ? `${option.label} ✓` : option.label
              }
              tone={cryptoForm.networks.includes(option.value) ? 'accent' : 'neutral'}
              onPress={() =>
                setCryptoForm({
                  ...cryptoForm,
                  networks: cryptoForm.networks.includes(option.value)
                    ? cryptoForm.networks.filter((value) => value !== option.value)
                    : [...cryptoForm.networks, option.value],
                })
              }
            />
          ))}
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          Mağaza derlemesi acil kapısı
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CRYPTO_PLATFORM_OPTIONS.map((option) => {
            const off = cryptoForm.platforms.includes(option.value);
            return (
              <ActionPill
                key={option.value}
                label={off ? `${option.label} kaydı kapalı ✓` : `${option.label} kaydı açık`}
                tone={off ? 'danger' : 'neutral'}
                onPress={() =>
                  setCryptoForm({
                    ...cryptoForm,
                    platforms: off
                      ? cryptoForm.platforms.filter((value) => value !== option.value)
                      : [...cryptoForm.platforms, option.value],
                  })
                }
              />
            );
          })}
        </View>
        <AppText variant="small" color={colors.muted}>
          Kapalı derleme yalnızca yeni kripto adresi eklemeyi durdurur; eklenmiş adresin ödemesi
          engellenmez. Mağaza incelemesinde tek tuşla geri alınabilir.
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          Ödeme yapılmayan ülke kodları (virgülle)
        </AppText>
        <TextInput
          value={cryptoForm.blocked}
          onChangeText={(value) => setCryptoForm({ ...cryptoForm, blocked: value })}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="TR"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="small" color={colors.muted}>
          TCMB yönetmeliği nedeniyle Türkiye varsayılan olarak kapalıdır; kaldırmadan önce hukuki
          değerlendirmeni yap.
        </AppText>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'linkout'}
        title="Web mağazası bağlantısı"
        description="Kapalıyken bağlantı hiçbir yerde görünmez. Açıkken bile yalnızca seçili ülkelerdeki ve seçili derlemelerdeki kullanıcı görür; liste izin listesidir, blok listesi değil."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <ActionPill
            label={linkoutForm.enabled ? 'Bağlantı açık ✓' : 'Bağlantıyı aç'}
            tone="accent"
            onPress={() => setLinkoutForm({ ...linkoutForm, enabled: true })}
          />
          <ActionPill
            label={linkoutForm.enabled ? 'Bağlantıyı kapat' : 'Bağlantı kapalı ✓'}
            tone="neutral"
            onPress={() => setLinkoutForm({ ...linkoutForm, enabled: false })}
          />
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          Göründüğü mağaza derlemeleri
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {LINKOUT_PLATFORM_OPTIONS.map((option) => {
            const on = linkoutForm.platforms.includes(option.value);
            return (
              <ActionPill
                key={option.value}
                label={on ? `${option.label} ✓` : option.label}
                tone={on ? 'accent' : 'neutral'}
                onPress={() =>
                  setLinkoutForm({
                    ...linkoutForm,
                    platforms: on
                      ? linkoutForm.platforms.filter((value) => value !== option.value)
                      : [...linkoutForm.platforms, option.value],
                  })
                }
              />
            );
          })}
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          İzinli ülke kodları (virgülle)
        </AppText>
        <TextInput
          value={linkoutForm.countries}
          onChangeText={(value) => setLinkoutForm({ ...linkoutForm, countries: value })}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="US"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Web mağazası adresi
        </AppText>
        <TextInput
          value={linkoutForm.url}
          onChangeText={(value) => setLinkoutForm({ ...linkoutForm, url: value })}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://sigochat.com/app/coins"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="small" color={colors.muted}>
          Play onayı gelmeden yalnızca US + Android hedefi önerilir; Apple için AB + BR + JP
          başvurusu onaylanmadan iOS derlemesinde açma.
        </AppText>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'support'}
        title="Destek kanallarını güncelle"
        description="WhatsApp hattı ve Telegram bağlantısı yardım merkezi, ayarlar, giriş/kayıt ve keşfet başlığında kullanılır; değişiklik açık uygulamalara anında yansır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={
          reason.trim().length < 3 ||
          supportForm.telegramUrl.trim().length < 10 ||
          normalizeWhatsAppNumber(supportForm.whatsappNumber) === null
        }
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>WhatsApp destek numarası</AppText>
        <TextInput
          value={supportForm.whatsappNumber}
          onChangeText={(value) => setSupportForm({ ...supportForm, whatsappNumber: value })}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="phone-pad"
          placeholder="+90 532 449 43 74"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.muted}>
          Ülke koduyla girin; uygulamada +90 532 449 43 74 biçiminde gösterilir.
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>Telegram grup bağlantısı</AppText>
        <TextInput
          value={supportForm.telegramUrl}
          onChangeText={(value) => setSupportForm({ ...supportForm, telegramUrl: value })}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://t.me/+..."
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.muted}>
          Örn. https://t.me/+xYwxJbFptYxkNzc0 veya https://t.me/kullaniciadi
        </AppText>
      </ReasonSheet>

      <PartnerBanksSheet
        visible={editor === 'partnerBanks'}
        onClose={close}
        onChanged={partnerBanksQuery.reload}
      />
    </AdminPage>
  );
}

function CommissionHistory() {
  const [offset, setOffset] = useState(0);
  const query = useAdminQuery(
    useCallback(() => adminRpc<Paged<CommissionHistoryRow>>('admin_list_commission_history', { p_limit: 10, p_offset: offset }), [offset])
  );

  return (
    <>
      <SectionTitle>Komisyon geçmişi</SectionTitle>
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Komisyon kaydı yok" /> : null}
      {query.data?.rows.map((row) => (
        <SectionCard
          key={row.id}
          title={fmtPercentBps(row.rate_bps)}
          subtitle={`${fmtDateTime(row.effective_from)} · ${row.created_by_username ? `@${row.created_by_username}` : 'Sistem'}`}
        >
          {row.reason ? <AppText variant="small" color={colors.textSecondary}>{row.reason}</AppText> : null}
        </SectionCard>
      ))}
      {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
    </>
  );
}
