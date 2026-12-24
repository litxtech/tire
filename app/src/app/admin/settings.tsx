import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type CommissionHistoryRow,
  type Paged,
  type PlatformSettings,
} from '@/features/admin/api';
import { fmtDateTime, fmtMoney, fmtNumber, fmtPercentBps, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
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
  normalizeVersion,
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
  | 'partnerBanks';

export default function AdminSettingsScreen() {
  const { has } = useAdmin();
  const [tab, setTab] = useState('general');
  const query = useAdminQuery(useCallback(() => adminRpc<PlatformSettings>('admin_get_platform_settings'), []));
  const data = query.data;
  const orderQuery = useAdminQuery(
    useCallback(() => adminRpc<DiscoverCountryOrderResponse>('admin_get_discover_country_order'), [])
  );
  const supportQuery = useAdminQuery(
    useCallback(() => adminRpc<SupportChannelsResponse>('admin_get_support_channels'), [])
  );
  const telegramChannel = supportQuery.data?.channels.find((item) => item.channel === 'telegram');
  /** Öneri bankalar: özet satırları bu sorgudan gelir, editör kendi listesinde yeniden okur. */
  const partnerBanksQuery = usePartnerBanks(has('settings.view'));

  const [editor, setEditor] = useState<Editor | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [platformForm, setPlatformForm] = useState({ language: 'tr', supportEmail: '', minPrice: '', maxPrice: '', maintenance: false });
  const [commissionForm, setCommissionForm] = useState({ ratePercent: '', horizonDays: '1' });
  const [usdForm, setUsdForm] = useState('');
  const [payoutForm, setPayoutForm] = useState({ provider: '', holdHours: '', minMinor: '', maxMinor: '', batchDay: '5' });
  const [countryOrderForm, setCountryOrderForm] = useState<string[]>([...DEFAULT_COUNTRY_ORDER]);
  const [countrySearch, setCountrySearch] = useState('');
  const [supportForm, setSupportForm] = useState({ telegramUrl: '' });
  const [launchForm, setLaunchForm] = useState<AppLaunchConfig>(DEFAULT_APP_LAUNCH_CONFIG);
  /** Güncelleme kapısı: sürüm + iki dilli canlı not (20270228800000). */
  const [gateForm, setGateForm] = useState({ min: DEFAULT_MIN_SUPPORTED_VERSION, noteTr: '', noteEn: '' });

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
      setSupportForm({ telegramUrl: telegramChannel?.url ?? '' });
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
        batchDay: String(data.finance.payout_batch_day),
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
        await adminRpc('admin_update_support_channel', {
          p_channel: 'telegram',
          p_url: supportForm.telegramUrl.trim(),
          p_reason: reason.trim(),
        });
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
        const batchDay = Number.parseInt(payoutForm.batchDay, 10);
        if (Number.isNaN(batchDay) || batchDay < 1 || batchDay > 28) {
          throw new Error('Ödeme günü 1 ile 28 arasında olmalı.');
        }
        await adminRpc('admin_update_payout_settings', {
          p_payout_provider: payoutForm.provider.trim() || null,
          p_earnings_hold_hours: hold,
          p_min_withdrawal_minor: minMinor,
          p_max_withdrawal_minor: maxMinor,
          p_reason: reason.trim(),
        });
        if (batchDay !== data?.finance.payout_batch_day) {
          await adminRpc('admin_set_payout_batch_day', {
            p_day: batchDay,
            p_reason: reason.trim(),
          });
        }
      }
      setBusy(false);
      setEditor(null);
      setReason('');
      setCountrySearch('');
      query.reload();
      orderQuery.reload();
      supportQuery.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('settings.view')) return <InfoBanner>Platform ayarları için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Sistem Ayarları" subtitle="Platform, fiyat, komisyon ve çekim" />
      <TabsBar tabs={TABS} value={tab} onChange={setTab} />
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
              Güncelleme kapısı
            </SectionTitle>
            <SectionCard
              title="Eski sürüm uyarısı"
              subtitle="Bu sürümün altındaki yapılarda yeni özellik bağlantıları açılınca kullanıcı modern bir güncelleme ekranı görür; buton işletim sistemine göre Play Store veya App Store açar."
            >
              <KeyValueList
                rows={[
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

            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('support')} /> : null}>
              Destek kanalları
            </SectionTitle>
            <SectionCard
              title="Telegram grubu"
              subtitle="Yardım merkezi ve ayarlardaki Telegram butonunun bağlantısı. Değiştirilince uygulama yeni adresi otomatik alır."
            >
              {supportQuery.loading && !supportQuery.data ? <LoadingBlock /> : null}
              {supportQuery.error && !supportQuery.data ? (
                <ErrorBlock message={supportQuery.error} onRetry={supportQuery.reload} />
              ) : null}
              {supportQuery.data ? (
                <KeyValueList
                  rows={[
                    { label: 'Telegram bağlantısı', value: telegramChannel?.url ?? 'Tanımsız' },
                    { label: 'Son güncelleme', value: telegramChannel?.updated_at ? fmtDateTime(telegramChannel.updated_at) : '—' },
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
                  { label: 'Aylık ödeme günü', value: `Her ayın ${data.finance.payout_batch_day}. günü` },
                  { label: 'Bekleme süresi', value: data.finance.earnings_hold_hours === null ? 'Tanımsız' : `${fmtNumber(data.finance.earnings_hold_hours)} saat` },
                  { label: 'Min. çekim', value: fmtMoney(data.finance.min_withdrawal_minor) },
                  { label: 'Maks. çekim', value: data.finance.max_withdrawal_minor === null ? 'Sınırsız' : fmtMoney(data.finance.max_withdrawal_minor) },
                ]}
              />
            </SectionCard>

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
        title="Güncelleme kapısı"
        description="Eski sürümdeki kullanıcıya gösterilecek en küçük sürümü ve karşılama notunu belirler. Kaydettiğin an canlıya yansır, sürüm yayınlamak gerekmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || !normalizeVersion(gateForm.min)}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Gereken en eski sürüm (ör. 1.3.0)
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
          Buraya yazacağın sürüm, mağazadaki yayınlayacağın sürümden yüksek olmasın: o zaman
          güncel kullanıcılar da kapıya takılır. Uygulamanın OTA kanalı olmadığı için ekran
          yalnızca bu özelliği içeren yapılardan itibaren görünür; daha eski yapılardaki
          kullanıcı bildirimin kendi metnini okur.
        </InfoBanner>
        <AppText variant="small" color={colors.textSecondary}>
          Kapı iki yerde çalışır: bildirimin `data.min_version` alanı kullanıcının yapımla
          çelişirse bağlantı hiç açılmaz, ve yapımda olmayan bir rotaya giden bağlantı aynı
          ekranı karşılar. Toplu duyuruda bağlantı alanına /update-required?reason=version
          yazarak herkesi tek dokunuşla bu ekrana da gönderebilirsin.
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
            setGateForm({ min: DEFAULT_MIN_SUPPORTED_VERSION, noteTr: '', noteEn: '' })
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
        <AppText variant="caption" color={colors.textSecondary}>Aylık ödeme günü (1–28)</AppText>
        <TextInput
          value={payoutForm.batchDay}
          onChangeText={(value) => setPayoutForm({ ...payoutForm, batchDay: value })}
          keyboardType="number-pad"
          placeholder="5"
          placeholderTextColor={colors.muted}
          style={styles.field}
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
        visible={editor === 'support'}
        title="Telegram bağlantısını güncelle"
        description="Yardım merkezi ve ayarlardaki Telegram butonu bu bağlantıyı açar; değişiklik açık uygulamalara anında yansır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || supportForm.telegramUrl.trim().length < 10}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Telegram grup bağlantısı</AppText>
        <TextInput
          value={supportForm.telegramUrl}
          onChangeText={(value) => setSupportForm({ telegramUrl: value })}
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
