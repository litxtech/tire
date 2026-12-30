import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import {
  clearPendingAgencyCode,
  readAgencyAttemptAt,
  readPendingAgencyCode,
  writeAgencyAttemptAt,
} from '@/features/attribution/capture';

/**
 * Ajans referans kodunu sunucuya bağlama (attribution).
 *
 * Komisyon motoru `agency_referral_attributions` satırını okur; o satırı tek
 * üreten şey `agency_apply_code` RPC'sidir. Bağlantıyla gelen kullanıcı kodu
 * yalnızca ölçüm tablosuna düşüyordu, bu yüzden komisyon hiç doğmuyordu.
 * Buradaki çağrı o boşluğu kapatır ve hiçbir finansal kayıt üretmez —
 * yalnızca atıf + `registered` olayı yazılır.
 *
 * Kırılmazlık kuralları:
 * - Oturum yoksa veya ağ hatası olursa işaret silinmez, sonraki açılışta denenir.
 * - Oturum hazır değilken (giriş yapmadan `/agency?ag=` açmak gibi) yapılan
 *   denemeler soğuma süresine yazılmaz; aksi hâlde girişten sonraki ilk gerçek
 *   deneme 6 saat boyunca engelleniyor ve kod hiç uygulanmıyordu.
 * - Sunucunun reddettiği kodlar (geçersiz/paused/ülke uyuşmazlığı/kendi-kendine)
 *   kalıcı sayılır ve işaret temizlenir; sonsuz deneme döngüsü oluşmaz.
 * - Hata hiçbir koşulda çağıran akışı (kayıt, açılış, ekran) kesmez.
 */

// Geçici hata (ağ/zaman aşımı) sonrası kodun dakikalarca askıda kalmaması
// için kısa soğuma; her ön plana gelişte yeniden denenmeye devam eder.
const RETRY_COOLDOWN_MS = 2 * 60 * 1000;

/** Sunucunun "boşuna tekrar deneme" anlamına gelen hataları → kullanıcı mesajı. */
const TERMINAL_ERRORS: { key: string; messageKey: TranslationKey }[] = [
  // Format istemcide doğrulanır; sunucu aynı hatayı kod bulunamadı /
  // süresi dolmuş / duraklatılmış için de döndürür.
  { key: 'invalid_referral_code', messageKey: 'agency.hub.referralInvalid' },
  { key: 'agency_not_active', messageKey: 'agency.errors.agencyNotActive' },
  { key: 'referral_country_mismatch', messageKey: 'agency.errors.countryMismatch' },
  { key: 'self_referral_not_allowed', messageKey: 'agency.errors.selfReferral' },
];

/** Oturum henüz yokken / süresi dolmuşken gelen hatalar; soğumaya yazılmaz. */
const AUTH_ERRORS = [
  'not_authenticated',
  'permission denied',
  'jwt expired',
  'invalid jwt',
  'session',
];

export type AgencyBindOutcome = 'applied' | 'already' | 'invalid' | 'none' | 'retry';

export type AgencyBindResult = {
  outcome: AgencyBindOutcome;
  /** outcome === 'invalid' iken sunucunun ret gerekçesine karşılık gelen anahtar. */
  messageKey?: TranslationKey;
  /** outcome === 'already'/'applied' iken atıf yapılan ajansın adı. */
  agencyName?: string | null;
};

async function hasSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session);
  } catch {
    return false;
  }
}

export async function bindPendingAgencyCode(options: { force?: boolean } = {}): Promise<AgencyBindResult> {
  const pending = await readPendingAgencyCode();
  if (!pending) return { outcome: 'none' };

  // Oturum yokken yapılan çağrı deneme sayılmaz: bekleyen kod, giriş/kayıttan
  // sonraki ilk oturum açılışında hemen uygulanabilsin.
  if (!(await hasSession())) return { outcome: 'retry' };

  if (!options.force) {
    const last = await readAgencyAttemptAt();
    if (last && Date.now() - last < RETRY_COOLDOWN_MS) return { outcome: 'retry' };
  }

  try {
    const { data, error } = await supabase.rpc('agency_apply_code', {
      p_code: pending.code,
      p_source: pending.source,
    });
    if (error) {
      const raw = (error.message ?? '').toLowerCase();
      const terminal = TERMINAL_ERRORS.find((item) => raw.includes(item.key));
      if (terminal) {
        await clearPendingAgencyCode();
        await writeAgencyAttemptAt(0);
        return { outcome: 'invalid', messageKey: terminal.messageKey };
      }
      if (AUTH_ERRORS.some((key) => raw.includes(key))) {
        // Oturum hazır değil: bekleyen kod korunur, soğuma başlamaz.
        return { outcome: 'retry' };
      }
      await writeAgencyAttemptAt();
      return { outcome: 'retry' };
    }
    await clearPendingAgencyCode();
    await writeAgencyAttemptAt(0);
    const payload = (data ?? null) as
      | { already_attributed?: boolean; agency_name?: string | null }
      | null;
    if (payload?.already_attributed) {
      // İlk atıf korunur (first_touch): başka ajansa bağlı hesapta yeni kod işlenmez.
      return { outcome: 'already', agencyName: payload.agency_name ?? null };
    }
    return { outcome: 'applied', agencyName: payload?.agency_name ?? null };
  } catch {
    await writeAgencyAttemptAt();
    return { outcome: 'retry' };
  }
}
