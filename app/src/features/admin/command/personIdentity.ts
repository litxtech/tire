import { adminRpc } from '@/features/admin/api';

/**
 * Satın alma, harcama ve benzeri şeritlerin detay pencerelerinde gösterilecek
 * minimum kimlik bilgisi.
 *
 * Şerit satırları (finance_coin_purchases) avatar ve kullanıcı adını taşır ama
 * ad soyad taşımaz; bu yüzden tek bir kişi için `admin_get_user` çağrılır ve
 * sonuç bellekte tutulur. `users.view` yetkisi olmayan yöneticide çağrı sessizce
 * başarısız olur ve pencere yalnızca kullanıcı adıyla çizilir.
 */

export interface PersonIdentity {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
}

const cache = new Map<string, PersonIdentity>();

/** Önbellekte hazır kimlik varsa onu, yoksa null döner (ağ çağrısı yapmaz). */
export function peekPersonIdentity(userId: string): PersonIdentity | null {
  return cache.get(userId) ?? null;
}

export async function loadPersonIdentity(userId: string): Promise<PersonIdentity | null> {
  if (!userId) return null;
  const hit = cache.get(userId);
  if (hit) return hit;
  try {
    const raw = await adminRpc<Partial<PersonIdentity>>('admin_get_user', { p_user_id: userId });
    if (!raw || typeof raw !== 'object') return null;
    const identity: PersonIdentity = {
      user_id: String(raw.user_id ?? userId),
      username: raw.username ?? null,
      first_name: raw.first_name ?? null,
      last_name: raw.last_name ?? null,
      avatar_url: raw.avatar_url ?? null,
    };
    cache.set(userId, identity);
    return identity;
  } catch {
    return null;
  }
}

/** "Ad Soyad"; boşsa boş dizi döner ki çağıran kullanıcı adına düşebilsin. */
export function fullNameOf(identity: PersonIdentity | null | undefined): string {
  if (!identity) return '';
  return [identity.first_name, identity.last_name].filter(Boolean).join(' ').trim();
}
