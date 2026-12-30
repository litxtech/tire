import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { getCalendars, getLocales } from 'expo-localization';
import Constants from 'expo-constants';
import { Dimensions, PixelRatio, Platform } from 'react-native';
import { supabase } from '@/services/supabase';

/**
 * Kayıt cihazı takibi.
 *
 * Amaç: aynı fiziksel cihazdan açılan hesapları admin panelinde "sorunlu
 * hesaplar" olarak görebilmek. Eski `register_device` akışındaki hash tamamen
 * rastgele üretildiği için (bkz. features/tasks/api.ts) uygulama yeniden
 * kurulduğunda veya veri temizlendiğinde kimlik kayboluyordu; 2026-12-27
 * Hindistan kayıt dalgası bu yüzden yakalanamadı.
 *
 * Burada iki ayrı imza üretilir:
 *   - `stable_hash`: donanım/yazılım sinyallerinden türetilir, uygulamayı
 *     silip kurmakla DEĞİŞMEZ. Aynı modele ait iki farklı telefon aynı imzayı
 *     üretebilir; bu yüzden imza tek başına yasak sebebi değildir, admin
 *     incelemesine düşer.
 *   - `install_hash`: kurulum başına rastgeledir; yeniden kurulum tespiti ve
 *     "temiz kurulum" analizinde kullanılır.
 *
 * Sunucu tarafı (`report_signup_device`) ek olarak gerçek istek IP'sini
 * `request_client_ip()` ile kendisi yazar; istemcinin bildirdiği hiçbir alan
 * tek başına kanıt sayılmaz. Modül hiçbir akışı kırmaz: hata sessizce yutulur.
 */

const STABLE_KEY = 'sigo.device.stable.v1';
const INSTALL_KEY = 'sigo.device.install.v1';
const SENT_KEY = 'sigo.device.signupReported.v1';
const RETRY_MS = 6 * 60 * 60 * 1000;
const HEX64 = /^[a-f0-9]{64}$/;

/** Emulatör/orchestrated cihazlarda görünen model ve üretici izleri. */
const EMULATOR_PATTERN =
  /(genymotion|vmware|virtualbox|qemu|ranchu|goldfish|vbox|bluestacks|ldplayer|mumu|noxplayer|appplayer|nikgo|cuttlefish|android sdk|sdk (gphone|b64)|google (sdk|atv)|emulator|testing|simulator|vbox86|arsc|droid4x|kingroot)/i;

export interface SignupDeviceIdentity {
  stableHash: string;
  installHash: string;
  platform: string;
  osName: string | null;
  osVersion: string | null;
  deviceModel: string | null;
  deviceBrand: string | null;
  deviceManufacturer: string | null;
  isEmulator: boolean;
  appVersion: string | null;
  captureChannel: 'app' | 'web';
  signals: Record<string, string | number | boolean>;
}

function text(value: string | null | undefined, max = 80): string {
  return (value ?? '').trim().slice(0, max);
}

async function sha256(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

/** Değeri kalıcı hale getirir: ilk üretimden sonra hiç değişmez. */
async function persisted(key: string, make: () => Promise<string>): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(key);
    if (stored && HEX64.test(stored)) return stored;
  } catch {
    // depolama okunamazsa bu oturum için yeniden üretilir
  }
  const value = await make();
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // yazılamazsa sorun değil; bir sonraki açılışta tekrar denenir
  }
  return value;
}

function localeSignals(): { locale: string; timezone: string } {
  let locale = '';
  let timezone = '';
  try {
    const loc = getLocales()[0];
    locale = [loc?.languageCode, loc?.regionCode].filter(Boolean).join('-');
    timezone = getCalendars()[0]?.timeZone ?? '';
  } catch {
    locale = '';
    timezone = '';
  }
  if (!locale || !timezone) {
    try {
      const resolved = Intl.DateTimeFormat().resolvedOptions();
      locale = locale || resolved.locale || '';
      timezone = timezone || resolved.timeZone || '';
    } catch {
      // Hermes/ICU yoksa boş kalır; imza kalan sinyallerle üretilir
    }
  }
  return { locale: text(locale, 40), timezone: text(timezone, 64) };
}

function screenSignals(): { width: number; height: number; scale: number; dp: number } {
  try {
    const { width, height } = Dimensions.get('screen');
    const scale = PixelRatio.get();
    return {
      width: Math.round(width),
      height: Math.round(height),
      scale: Math.round(scale * 100) / 100,
      dp: Math.round(PixelRatio.getFontScale() * 100) / 100,
    };
  } catch {
    return { width: 0, height: 0, scale: 0, dp: 0 };
  }
}

function webSignals(): { userAgent: string; languages: string; cores: number } {
  if (typeof navigator === 'undefined') return { userAgent: '', languages: '', cores: 0 };
  return {
    userAgent: text(navigator.userAgent, 240),
    languages: text((navigator.languages ?? []).join(',') || navigator.language, 60),
    cores: Number(navigator.hardwareConcurrency ?? 0) || 0,
  };
}

/** Donanım/yazılım sinyallerini deterministik sırayla düz metne çevirir. */
async function buildIdentity(): Promise<SignupDeviceIdentity> {
  const isWeb = Platform.OS === 'web';
  const screen = screenSignals();
  const { locale, timezone } = localeSignals();

  let osName: string | null = null;
  let osVersion: string | null = null;
  let deviceModel: string | null = null;
  let deviceBrand: string | null = null;
  let deviceManufacturer: string | null = null;
  let buildFingerprint = '';
  let buildId = '';
  let memoryMb = 0;
  let arches = '';
  let yearClass = 0;
  let deviceLabel = '';
  let isDevice = true;

  try {
    osName = text(Device.osName, 40) || null;
    osVersion = text(Device.osVersion ?? String(Platform.Version ?? ''), 40) || null;
    deviceModel = text(Device.modelName, 80) || null;
    deviceBrand = text(Device.brand, 60) || null;
    deviceManufacturer = text(Device.manufacturer, 60) || null;
    buildFingerprint = text(Device.osBuildFingerprint, 160);
    buildId = text(Device.osBuildId ?? Device.osInternalBuildId, 80);
    memoryMb = Number(Device.totalMemory ?? 0) || 0;
    arches = (Device.supportedCpuArchitectures ?? []).join(',').slice(0, 80);
    yearClass = Number(Device.deviceYearClass ?? 0) || 0;
    deviceLabel = text(Device.deviceName, 60);
    isDevice = Device.isDevice !== false;
  } catch {
    // expo-device Expo Go'da bazı alanları vermez; imza kalan sinyallerle üretilir
  }

  const constants = Platform.constants as
    | { Release?: string; brand?: string; model?: string; device?: string; product?: string }
    | undefined;

  if (isWeb) {
    osName = null;
    deviceModel = null;
  }

  const emulatorByModel =
    EMULATOR_PATTERN.test(`${deviceModel ?? ''} ${deviceBrand ?? ''} ${deviceManufacturer ?? ''} ${constants?.model ?? ''}`);
  const isEmulator = !isDevice || emulatorByModel;

  const installHash = await persisted(INSTALL_KEY, async () =>
    sha256(`install:${Crypto.randomUUID()}:${Date.now()}`)
  );

  const parts = [
    'v1',
    isWeb ? 'web' : Platform.OS,
    osName ?? '',
    osVersion ?? '',
    deviceModel ?? constants?.model ?? '',
    deviceBrand ?? constants?.brand ?? '',
    deviceManufacturer ?? '',
    buildFingerprint,
    buildId,
    String(memoryMb),
    arches,
    String(yearClass),
    deviceLabel,
    String(constants?.Release ?? ''),
    String(constants?.product ?? ''),
    locale,
    timezone,
    `${screen.width}x${screen.height}@${screen.scale}@${screen.dp}`,
    // Web'de tarayıcı parmak izi tek kalıcı sinyal olduğu için imzaya girer.
    isWeb ? webSignals().userAgent : '',
    isWeb ? String(webSignals().cores) : '',
  ];

  const stableHash = await persisted(STABLE_KEY, async () => sha256(parts.join('|')));

  return {
    stableHash,
    installHash,
    platform: isWeb ? 'web' : Platform.OS,
    osName: osName ?? (isWeb ? null : Platform.OS === 'ios' ? 'iOS' : 'Android'),
    osVersion,
    deviceModel,
    deviceBrand,
    deviceManufacturer,
    isEmulator,
    appVersion: text(Constants.expoConfig?.version ?? '', 20) || null,
    captureChannel: isWeb ? 'web' : 'app',
    signals: {
      locale,
      timezone,
      screen: `${screen.width}x${screen.height}`,
      pixel_ratio: screen.scale,
      memory_mb: Math.round(memoryMb / 1024 / 1024),
      cpu_architectures: arches,
      build_fingerprint: buildFingerprint,
      device_name: deviceLabel,
      real_device: isDevice,
      ...(isWeb ? { user_agent: webSignals().userAgent, cores: webSignals().cores } : {}),
    },
  };
}

let inFlight: Promise<boolean> | null = null;

/**
 * Kayıt/giriş cihazını sunucuya bildirir (`user_device_stable`).
 * Aynı oturum içinde tekrar tekrar çağrılmaz; kullanıcı başına 6 saatte bir
 * yeniden denenir. Dönüş: RPC başarıyla gittiyse true.
 */
export async function reportSignupDevice(userId?: string | null): Promise<boolean> {
  let uid = text(userId, 40);
  if (!uid) {
    try {
      const { data } = await supabase.auth.getSession();
      uid = data.session?.user.id ?? '';
    } catch {
      uid = '';
    }
  }
  if (!uid) return false;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const raw = await AsyncStorage.getItem(SENT_KEY);
      if (raw) {
        const seen = JSON.parse(raw) as Record<string, number>;
        if (seen && Date.now() - Number(seen[uid] ?? 0) < RETRY_MS) return false;
      }
    } catch {
      // sayaç okunamazsa bildirime devam
    }
    let identity: SignupDeviceIdentity;
    try {
      identity = await buildIdentity();
    } catch {
      return false;
    }
    const { error } = await supabase.rpc('report_signup_device', {
      p_stable_hash: identity.stableHash,
      p_install_hash: identity.installHash,
      p_platform: identity.platform,
      p_os_name: identity.osName,
      p_os_version: identity.osVersion,
      p_device_model: identity.deviceModel,
      p_device_brand: identity.deviceBrand,
      p_device_manufacturer: identity.deviceManufacturer,
      p_is_emulator: identity.isEmulator,
      p_app_version: identity.appVersion,
      p_capture_channel: identity.captureChannel,
      p_signals: identity.signals,
    });
    if (error) return false;
    try {
      const raw = await AsyncStorage.getItem(SENT_KEY);
      const seen = (raw ? JSON.parse(raw) : {}) as Record<string, number>;
      seen[uid] = Date.now();
      await AsyncStorage.setItem(SENT_KEY, JSON.stringify(seen));
    } catch {
      // yoksay
    }
    return true;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
