import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from '@/services/supabase';

/**
 * Kayıt kaynağı (attribution) yakalama — web tarafındaki
 * `sigo-web/public/activity.js` + `client/src/lib/attribution.ts` ile aynı sözleşme.
 *
 * Mobilde `document.referrer` yoktur; kaynak olarak soğuk/sıcak açılışı tetikleyen
 * bağlantı (universal link / deep link) ve içindeki utm/agency/invite parametreleri
 * kullanılır. Play Install Referrer API'si şu an bağlı değil; Android sideload/otel
 * yapıldığında `install_referrer` alanı boş kalır (bilinen boşluk).
 *
 * Yakalanan ajans kodu iki yere gider: (1) ölçüm için `user_acquisition`
 * (reportAcquisition), (2) komisyon atfı için `agency_apply_code`
 * (features/agency/bindReferral). Komisyon motoru yalnızca ikincisini okur.
 */

const STORAGE_KEY = 'sigo.attr.v1';
const SENT_KEY = 'sigo.attr.sent.v1';
const AGENCY_PENDING_KEY = 'sigo.agency.pending.v1';
const AGENCY_ATTEMPT_KEY = 'sigo.agency.attempt.v1';
const TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Ajans kodu bağlama kaynakları — sunucu `agency_apply_code` bu kümenin dışını 'code' sayar. */
export type AgencyCodeSource = 'link' | 'deeplink' | 'code' | 'manual' | 'campaign';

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
  if (!stored.agency_code && snapshot.agency_code) {
    // Ajans kodu yakalandı: bağlama işi oturuma bırakılır (sunucu first-touch).
    await savePendingAgencyCode(
      snapshot.agency_code,
      trimmed.includes('/sigo/') ? 'link' : 'deeplink'
    );
  }
  return snapshot;
}

/** signUp options.data'ya girecek düz alanlar (yalnızca dolu values). */
export async function acquisitionSignupMetadata(): Promise<Record<string, string>> {
  const snapshot = await readAcquisition();
  const out: Record<string, string> = { platform: platformLabel() };
  for (const field of FIELDS) {
    const value = clean(snapshot[field], 200);
    if (value) out[field] = value;
  }
  return out;
}

/**
 * Oturum açıldıktan sonra sunucuya bildirir. E-posta kaydında tetikleyici
 * metadata'yı zaten yakalar; sosyal girişte (Apple/Google/X) hiçbir şey
 * taşınamadığı için bu RPC tek yoldur. Sunucu first-touch korumalıdır.
 */
export async function reportAcquisition(userId: string): Promise<void> {
  try {
    const sent = await AsyncStorage.getItem(SENT_KEY);
    if (sent === userId) return;
  } catch {
    // gönderim denemesine devam
  }
  const snapshot = await readAcquisition();
  const payload: Record<string, string> = { p_platform: platformLabel() };
  let hasSignal = false;
  for (const field of FIELDS) {
    const value = clean(snapshot[field], 200);
    if (!value) continue;
    payload[`p_${field}`] = value;
    hasSignal = true;
  }
  if (!hasSignal) return;
  const { error } = await supabase.rpc('record_user_acquisition', payload);
  if (error) return; // ölçüm kritik akışı kırmamalı
  try {
    await AsyncStorage.setItem(SENT_KEY, userId);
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
