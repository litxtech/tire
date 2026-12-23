import { supabase } from '@/services/supabase';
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
 * - Sunucunun reddettiği kodlar (geçersiz/paused/ülke uyuşmazlığı/kendi-kendine)
 *   kalıcı sayılır ve işaret temizlenir; sonsuz deneme döngüsü oluşmaz.
 * - Hata hiçbir koşulda çağıran akışı (kayıt, açılış, ekran) kesmez.
 */

const RETRY_COOLDOWN_MS = 6 * 60 * 60 * 1000;

/** Sunucunun "boşuna tekrar deneme" anlamına gelen hataları. Oturum hatası
 *  bilinçli olarak burada değil; giriş sonrası tekrar denenir. */
const TERMINAL_ERRORS = [
  'invalid_referral_code',
  'agency_not_active',
  'referral_country_mismatch',
  'self_referral_not_allowed',
];

export type AgencyBindOutcome = 'applied' | 'already' | 'invalid' | 'none' | 'retry';

export async function bindPendingAgencyCode(options: { force?: boolean } = {}): Promise<AgencyBindOutcome> {
  const pending = await readPendingAgencyCode();
  if (!pending) return 'none';
  if (!options.force) {
    const last = await readAgencyAttemptAt();
    if (last && Date.now() - last < RETRY_COOLDOWN_MS) return 'retry';
  }
  await writeAgencyAttemptAt();

  try {
    const { data, error } = await supabase.rpc('agency_apply_code', {
      p_code: pending.code,
      p_source: pending.source,
    });
    if (error) {
      const raw = (error.message ?? '').toLowerCase();
      if (TERMINAL_ERRORS.some((key) => raw.includes(key))) {
        await clearPendingAgencyCode();
        return 'invalid';
      }
      return 'retry';
    }
    await clearPendingAgencyCode();
    const already = Boolean((data as { already_attributed?: boolean } | null)?.already_attributed);
    return already ? 'already' : 'applied';
  } catch {
    return 'retry';
  }
}
