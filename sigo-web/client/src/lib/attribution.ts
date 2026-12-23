import { supabase } from './supabase';

/**
 * Kayıt kaynağı (attribution) yakalama.
 *
 * seo sayfasındaki /activity.js (public/activity.js) ilk temas bilgisini
 * `sigo_attr_v1` anahtarına yazar; burada aynı anahtarı okuyup
 *   1) e-posta kaydında Supabase signUp metadata'sına (auth tetikleyicisi yakalar)
 *   2) sosyal girişte ise kayıt sonrası record_user_acquisition RPC'sine
 * taşırız. Alan adları public/activity.js ile birebir aynıdır.
 */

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
  platform?: string;
  first_seen_at?: number;
  expires_at?: number;
};

export const ACQ_KEY = 'sigo_attr_v1';
const ACQ_COOKIE = 'sigo_attr';
const SENT_KEY = 'sigo_attr_sent_v1';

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

function readCookie(name: string): string {
  const parts = document.cookie ? document.cookie.split(';') : [];
  for (const part of parts) {
    const item = part.replace(/^\s+/, '');
    if (item.startsWith(`${name}=`)) {
      try {
        return decodeURIComponent(item.slice(name.length + 1));
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function readStoredAcquisition(): AcquisitionSnapshot {
  let raw = '';
  try {
    raw = window.localStorage.getItem(ACQ_KEY) || readCookie(ACQ_KEY) || '';
  } catch {
    raw = readCookie(ACQ_KEY) || '';
  }
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as AcquisitionSnapshot;
    if (!parsed || typeof parsed !== 'object') return {};
    if (parsed.expires_at && Date.now() > Number(parsed.expires_at)) return {};
    return parsed;
  } catch {
    return {};
  }
}

/** Boş alanları ataran, signUp options.data'ya girecek düz nesne. */
export function acquisitionSignupMetadata(): Record<string, string> {
  const stored = readStoredAcquisition();
  const out: Record<string, string> = { platform: 'web' };
  for (const field of FIELDS) {
    const value = (stored[field] || '').trim();
    if (value) out[field] = value;
  }
  if (!out.landing_path) out.landing_path = window.location.pathname.slice(0, 200);
  return out;
}

/**
 * Oturum kurulduktan sonra çağrılır: e-posta kaydında tetikleyici zaten yazmıştır,
 * ama sosyal girişte (Google/Apple/X) metadata taşınamaz; bu yüzden RPC ile
 * tamamlarız. RPC first-touch korumalı olduğu için mevcut kanalı bozmaz.
 */
export async function reportAcquisition(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (!force && window.sessionStorage.getItem(SENT_KEY) === '1') return;
  } catch {
    // sessionStorage kapalıysa her oturum açışında bir kez denemeye devam ederiz
  }
  const stored = readStoredAcquisition();
  const payload: Record<string, string> = { p_platform: 'web' };
  let hasSignal = false;
  for (const field of FIELDS) {
    const value = (stored[field] || '').trim();
    if (value) {
      payload[`p_${field}`] = value;
      hasSignal = true;
    }
  }
  if (!hasSignal && !force) {
    // Kaydedilmiş hiçbir sinyal yoksa gereksiz istek atmayız.
    return;
  }
  const { error } = await supabase.rpc('record_user_acquisition', payload);
  if (error) return; // ölçüm kritik akışı kırmamalı
  try {
    window.sessionStorage.setItem(SENT_KEY, '1');
  } catch {
    // yoksay
  }
}
