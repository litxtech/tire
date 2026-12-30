import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from '@/services/supabase';

type ExpoApplicationModule = typeof import('expo-application');

/**
 * `expo-application` modülü bazı geliştirme yapılarında (Expo Go / eski dev build)
 * native tarafta yoktur; statik import açılışta çökerdi. Yalnızca gerekince
 * yüklenir; yoksa Install Referrer okuması sessizce atlanır.
 */
function loadInstallReferrer(): (() => Promise<string>) | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const app = require('expo-application') as Partial<ExpoApplicationModule>;
    return typeof app.getInstallReferrerAsync === 'function' ? app.getInstallReferrerAsync : null;
  } catch {
    return null;
  }
}

/**
 * Kayıt kaynağı (attribution) yakalama — web tarafındaki
 * `sigo-web/public/activity.js` + `client/src/lib/attribution.ts` ile aynı sözleşme.
 *
 * Mobilde `document.referrer` yoktur; kaynak olarak soğuk/sıcak açılışı tetikleyen
 * bağlantı (universal link / deep link) ve içindeki utm/agency/invite parametreleri
 * kullanılır. Android'de ayrıca Play Install Referrer API'si okunur
 * (`captureInstallReferrer` → `expo-application`), böylece mağazadan gelen kurulumun
 * `referrer=utm_…` değeri `user_acquisition.install_referrer`'a işlenir.
 *
 * Yakalanan ajans kodu iki yere gider: (1) ölçüm için `user_acquisition`
 * (reportAcquisition), (2) komisyon atfı için `agency_apply_code`
 * (features/agency/bindReferral). Komisyon motoru yalnızca ikincisini okur.
 */

const STORAGE_KEY = 'sigo.attr.v1';
const SENT_KEY = 'sigo.attr.sent.v1';
const INSTALL_SENT_KEY = 'sigo.attr.install-sent.v1';
const INSTALL_TRIES_KEY = 'sigo.attr.install-tries.v1';
const AGENCY_PENDING_KEY = 'sigo.agency.pending.v1';
const AGENCY_ATTEMPT_KEY = 'sigo.agency.attempt.v1';
const TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** Install referrer okuma denemeleri: Play servisi ilk açılışta hazır olmayabilir. */
const INSTALL_RETRY_MS = 12 * 60 * 60 * 1000;
const INSTALL_MAX_TRIES = 6;

/** Ajans kodu bağlama kaynakları — sunucu `agency_apply_code` bu kümenin dışını 'code' sayar. */
export type AgencyCodeSource = 'link' | 'deeplink' | 'code' | 'manual' | 'campaign' | 'store';

export type PendingAgencyCode = {
  code: string;
  source: AgencyCodeSource;
  ts: number;
};

export type AcquisitionSnapshot = {
  landing_path?: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  agency_code?: string;
  invite_code?: string;
  /** Play Install Referrer'ın ham metni; `FIELDS` dışında tutulur (1000 karakter). */
  install_referrer?: string;
  first_seen_at?: number;
  expires_at?: number;
};

const FIELDS = [
  'landing_path',
  'referrer',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'agency_code',
  'invite_code',
] as const;

type Field = (typeof FIELDS)[number];

const ALIASES: Record<Field, string[]> = {
  landing_path: [],
  referrer: ['referrer', 'ref_url'],
  utm_source: ['utm_source', 'src', 'source', 'via', 'channel', 'from'],
  utm_medium: ['utm_medium', 'medium', 'entry'],
  utm_campaign: ['utm_campaign', 'campaign', 'post'],
  utm_content: ['utm_content', 'content', 'link', 'creative', 'placement'],
  utm_term: ['utm_term', 'term'],
  agency_code: ['agency_code', 'agency', 'ag'],
  invite_code: ['invite_code', 'invite', 'refcode', 'ref', 'tg'],
};

function platformLabel(): string {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

function clean(value: string | null | undefined, max: number): string {
  const text = (value ?? '').trim();
  return text ? text.slice(0, max) : '';
}

export async function readAcquisition(): Promise<AcquisitionSnapshot> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AcquisitionSnapshot;
    if (!parsed || typeof parsed !== 'object') return {};
    if (parsed.expires_at && Date.now() > Number(parsed.expires_at)) {
      await AsyncStorage.removeItem(STORAGE_KEY);
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

async function writeAcquisition(snapshot: AcquisitionSnapshot): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Depolama hatası ölçümü düşürür, akışı kırmaz.
  }
}

/**
 * Uygulamayı açan bağlantıdan ilk temas bilgisini yazar.
 * Alan bazında first-touch: dolu bir alan sonraki açılışlarla ezilmez.
 */
export async function captureFromUrl(url: string | null | undefined): Promise<AcquisitionSnapshot> {
  const stored = await readAcquisition();
  const snapshot: AcquisitionSnapshot = {
    ...stored,
    first_seen_at: stored.first_seen_at ?? Date.now(),
    expires_at: stored.expires_at ?? Date.now() + TTL_MS,
  };
  let changed = false;

  const trimmed = clean(url, 1000);
  if (!trimmed) {
    if (!snapshot.landing_path) {
      snapshot.landing_path = 'app-launch';
      changed = true;
    }
    if (changed) await writeAcquisition(snapshot);
    return snapshot;
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed);
  } catch {
    parsed = null;
  }

  if (!snapshot.landing_path) {
    const path = parsed
      ? `${parsed.hostname}${parsed.pathname}${parsed.search?.slice(0, 120) ?? ''}`
      : trimmed.slice(0, 200);
    snapshot.landing_path = clean(path, 200);
    changed = true;
  }

  if (parsed) {
    for (const field of FIELDS) {
      if (field === 'landing_path') continue;
      if (snapshot[field]) continue;
      for (const alias of ALIASES[field]) {
        const value = clean(parsed.searchParams.get(alias), 200);
        if (!value) continue;
        snapshot[field] = field === 'utm_source' || field === 'utm_medium' || field === 'utm_campaign'
          || field === 'utm_content' || field === 'utm_term' || field === 'referrer'
          ? value
          : value.toUpperCase().slice(0, 24);
        changed = true;
        break;
      }
    }
  }

  if (changed) await writeAcquisition(snapshot);
  if (parsed) {
    // Bağlantıdaki ajans kodu her tıklamada bekleyen koda yazılır. Ölçüm
    // snapshot'ı ilk-teması korur; atıfta first-touch/last-touch kararını
    // sunucu verir. Eski bir başarısız kod snapshot'ta kaldı diye yeni
    // bağlantının kodu sessizce yok sayılmamalı.
    for (const alias of ALIASES.agency_code) {
      const raw = clean(parsed.searchParams.get(alias), 16).toUpperCase();
      if (/^[A-Z0-9]{6,16}$/.test(raw)) {
        await savePendingAgencyCode(raw, trimmed.includes('/sigo/') ? 'link' : 'deeplink');
        break;
      }
    }
  }
  return snapshot;
}

/** Install referrer metninden türeyen alanlar; `install_referrer` ham değeri tutar. */
type InstallSignals = {
  install_referrer: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  /** Mağaza bağlantısı `referrer=agency_code%3DKOD` taşıyorsa ajans kodu. */
  agency_code?: string;
  /** Davet bağlantısının mağaza yönlendirmesi `referrer=invite_code%3DKOD` taşıyorsa davet kodu. */
  invite_code?: string;
};

/** Deneme sayacı: Play servisi ilk anda hazır değilse sonsuz döngü olmasın. */
async function installTryAllowed(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(INSTALL_TRIES_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { n?: number; at?: number };
    const tries = Number(parsed?.n ?? 0);
    const last = Number(parsed?.at ?? 0);
    if (tries >= INSTALL_MAX_TRIES) return false;
    if (last && Date.now() - last < INSTALL_RETRY_MS) return false;
    return true;
  } catch {
    return true;
  }
}

async function recordInstallTry(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(INSTALL_TRIES_KEY);
    const parsed = JSON.parse(raw ?? '{}') as { n?: number };
    await AsyncStorage.setItem(
      INSTALL_TRIES_KEY,
      JSON.stringify({ n: Number(parsed?.n ?? 0) + 1, at: Date.now() })
    );
  } catch {
    // sayaç yazılamazsa en kötü ihtimalle bir sonraki açılışta tekrar denenir
  }
}

/**
 * `utm_source=google-play&utm_medium=organic` Play'in kendi dolgusudur, kampanya
 * işareti değildir. Bunu ham utm olarak yazmak raporlarda her kurulumu "campaign"
 * gösterir; bu yüzden organik kurulum `referrer=play.google.com` olarak
 * normalize edilir ve sunucu sınıflandırması bunu `app_store` sayar.
 */
function normalizeInstallReferrer(raw: string): InstallSignals {
  const text = clean(raw, 1000);
  const out: InstallSignals = { install_referrer: text };
  if (!text) return out;
  // Google bazen tam bir mağaza URL'i, bazen düz sorgu metni döndürür.
  const embedded = text.match(/[?&]referrer=([^&]+)/i);
  let query = embedded ? embedded[1] ?? '' : text.replace(/^[^?]*\?/, '');
  try {
    query = decodeURIComponent(query);
  } catch {
    // bozuk yüzde-kaçış: ham metinle devam
  }
  let params: URLSearchParams | null = null;
  try {
    params = new URL(`https://install-referrer.invalid/?${query}`).searchParams;
  } catch {
    params = null;
  }
  if (!params) return out;
  // Ajans davet bağlantısının mağaza yönlendirmesi `agency_code=KOD` taşır;
  // utm yoksa bile (organik kurulum) ajans kodu yakalanır.
  const agency = clean(params.get('agency_code') || params.get('ag'), 16).toUpperCase();
  if (/^[A-Z0-9]{6,16}$/.test(agency)) out.agency_code = agency;
  // Davet açılış sayfasının Play bağlantısı `invite_code=KOD` taşır; uygulama
  // yüklü değilken Play'den kurulum yapan davetli kodu böylece kaybolmaz.
  const invite = clean(params.get('invite_code') || params.get('invite'), 12).toUpperCase();
  if (/^[A-Z0-9]{6,12}$/.test(invite)) out.invite_code = invite;
  const source = clean(params.get('utm_source'), 60).toLowerCase();
  const medium = clean(params.get('utm_medium'), 60).toLowerCase();
  if (!source || source === 'google-play') {
    out.referrer = 'play.google.com';
    return out;
  }
  out.utm_source = source;
  if (medium && medium !== 'organic') out.utm_medium = medium;
  const campaign = clean(params.get('utm_campaign'), 120);
  const content = clean(params.get('utm_content'), 120);
  const term = clean(params.get('utm_term'), 120);
  if (campaign) out.utm_campaign = campaign;
  if (content) out.utm_content = content;
  if (term) out.utm_term = term;
  return out;
}

/**
 * Android'de Play Install Referrer'ı bir kez okur ve ilk-temas kurallarına uygun
 * şekilde snapshote yazar. Hata/uyumsuzluk akışı kırmaz, değer döndürmez.
 * `user_acquisition.install_referrer` sunucuda son yazanı korur; bu yüzden geç
 * gelmesi sorun değildir.
 */
export async function captureInstallReferrer(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  const stored = await readAcquisition();
  if (stored.install_referrer) {
    // Eski sürümde yakalanmış referrer'da ajans ya da davet kodu varsa yine de bağla.
    if (!stored.agency_code || !stored.invite_code) {
      const retro = normalizeInstallReferrer(stored.install_referrer);
      const patch: AcquisitionSnapshot = { ...stored };
      let changed = false;
      if (!stored.agency_code && retro.agency_code) {
        patch.agency_code = retro.agency_code;
        changed = true;
        await savePendingAgencyCode(retro.agency_code, 'store');
      }
      if (!stored.invite_code && retro.invite_code) {
        patch.invite_code = retro.invite_code;
        changed = true;
      }
      if (changed) await writeAcquisition(patch);
    }
    return stored.install_referrer;
  }
  if (!(await installTryAllowed())) return null;
  const getInstallReferrer = loadInstallReferrer();
  if (!getInstallReferrer) return null;
  let raw = '';
  try {
    raw = (await getInstallReferrer()) ?? '';
  } catch {
    // Sideload, Play servis yok, feature-not-supported: deneme sayacı yeter.
    await recordInstallTry();
    return null;
  }
  await recordInstallTry();
  const normalized = normalizeInstallReferrer(raw);
  if (!normalized.install_referrer) return null;
  const snapshot = await readAcquisition();
  const next: AcquisitionSnapshot = {
    ...snapshot,
    install_referrer: normalized.install_referrer,
    landing_path: snapshot.landing_path ?? 'play-install',
    first_seen_at: snapshot.first_seen_at ?? Date.now(),
    expires_at: snapshot.expires_at ?? Date.now() + TTL_MS,
  };
  for (const field of [
    'referrer',
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'agency_code',
    'invite_code',
  ] as const) {
    if (next[field]) continue;
    const value = normalized[field];
    if (value) next[field] = value;
  }
  await writeAcquisition(next);
  if (normalized.agency_code) {
    // Mağaza referrer'ından gelen ajans kodu, oturum açılınca bağlanmak üzere
    // işaretlenir; ölçüm snapshot'ı ilk-teması korur, atıf kararı sunucuda.
    await savePendingAgencyCode(normalized.agency_code, 'store');
  }
  return next.install_referrer ?? null;
}

/** signUp options.data'ya girecek düz alanlar (yalnızca dolu values). */
export async function acquisitionSignupMetadata(): Promise<Record<string, string>> {
  const snapshot = await readAcquisition();
  const out: Record<string, string> = { platform: platformLabel() };
  for (const field of FIELDS) {
    const value = clean(snapshot[field], 200);
    if (value) out[field] = value;
  }
  // Sunucu tetikleyicisi bu anahtarı okuyor (20270228390000 satır ~205).
  const install = clean(snapshot.install_referrer, 600);
  if (install) out.install_referrer = install;
  return out;
}

/**
 * Oturum açıldıktan sonra sunucuya bildirir. E-posta kaydında tetikleyici
 * metadata'yı zaten yakalar; sosyal girişte (Apple/Google/X) hiçbir şey
 * taşınamadığı için bu RPC tek yoldur. Sunucu first-touch korumalıdır.
 */
export async function reportAcquisition(userId: string): Promise<void> {
  const snapshot = await readAcquisition();
  const install = clean(snapshot.install_referrer, 600);
  try {
    const sentInstall = await AsyncStorage.getItem(INSTALL_SENT_KEY);
    if (sentInstall === userId) return;
    const sent = await AsyncStorage.getItem(SENT_KEY);
    // Install referrer kayıt sonrası gelir; o geldiyse tek seferlik tekrar serbest.
    if (sent === userId && !install) return;
  } catch {
    // gönderim denemesine devam
  }
  const payload: Record<string, string> = { p_platform: platformLabel() };
  let hasSignal = false;
  for (const field of FIELDS) {
    const value = clean(snapshot[field], 200);
    if (!value) continue;
    payload[`p_${field}`] = value;
    hasSignal = true;
  }
  if (install) {
    payload.p_install_referrer = install;
    hasSignal = true;
  }
  if (!hasSignal) return;
  const { error } = await supabase.rpc('record_user_acquisition', payload);
  if (error) return; // ölçüm kritik akışı kırmamalı
  try {
    await AsyncStorage.setItem(install ? INSTALL_SENT_KEY : SENT_KEY, userId);
  } catch {
    // yoksay
  }
}

/**
 * Ajans referans kodunu "bağlanacak" olarak işaretler. `agency_apply_code`
 * yalnızca oturum açıkken çağrılabilir; bu işaret soğuk açılışta yakalanan
 * kodun kayıt/giriş sonrasına taşınmasını sağlar.
 */
export async function savePendingAgencyCode(
  code: string,
  source: AgencyCodeSource = 'code'
): Promise<void> {
  const normalized = code.trim().toUpperCase().slice(0, 16);
  if (!/^[A-Z0-9]{6,16}$/.test(normalized)) return;
  const snapshot = await readAcquisition();
  if (!snapshot.agency_code) {
    await writeAcquisition({
      ...snapshot,
      agency_code: normalized,
      landing_path: snapshot.landing_path ?? 'agency-code',
      first_seen_at: snapshot.first_seen_at ?? Date.now(),
      expires_at: snapshot.expires_at ?? Date.now() + TTL_MS,
    });
  }
  try {
    await AsyncStorage.setItem(
      AGENCY_PENDING_KEY,
      JSON.stringify({ code: normalized, source, ts: Date.now() } satisfies PendingAgencyCode)
    );
  } catch {
    // Depolama hatası bağlamayı düşürür, akışı kırmaz.
  }
}

export async function readPendingAgencyCode(): Promise<PendingAgencyCode | null> {
  try {
    const raw = await AsyncStorage.getItem(AGENCY_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAgencyCode;
    if (!parsed || typeof parsed.code !== 'string' || !/^[A-Z0-9]{6,16}$/.test(parsed.code)) {
      return null;
    }
    if (Date.now() - Number(parsed.ts || 0) > TTL_MS) {
      await AsyncStorage.removeItem(AGENCY_PENDING_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingAgencyCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(AGENCY_PENDING_KEY);
  } catch {
    // yoksay
  }
}

/** Aynı koda karşı ardışık denemeleri sınırlamak için son deneme zamanı. */
export async function readAgencyAttemptAt(): Promise<number> {
  try {
    return Number((await AsyncStorage.getItem(AGENCY_ATTEMPT_KEY)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

export async function writeAgencyAttemptAt(value = Date.now()): Promise<void> {
  try {
    await AsyncStorage.setItem(AGENCY_ATTEMPT_KEY, String(value));
  } catch {
    // yoksay
  }
}
