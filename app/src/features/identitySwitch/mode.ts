import { useAuth } from '@/contexts/AuthContext';
import { loadSavedAccounts, restoreSavedAccount } from '@/features/auth/savedAccounts';
import { supabase } from '@/services/supabase';
import type { User } from '@supabase/supabase-js';
import type { AgencySwitchTarget } from './api';
import {
  clearSwitchBackMark,
  readSwitchBackMark,
  setSwitchBackMark,
} from './switchBackStore';

/**
 * Oturumun hangi "dünyaya" ait olduğu: kişisel profil mi, ajans kimliği mi.
 *
 * Sunucu `agency_identity_create` ile `raw_user_meta_data.account_kind =
 * 'agency'` yazdığı için bu bilgi oturum token'ında gelir; ek sorgu gerekmez.
 * Alan olmayan her oturum kişisel sayılır (geriye dönük uyumlu varsayılan).
 */
export type AccountMode = 'person' | 'agency';

export function accountModeOf(user: User | null | undefined): AccountMode {
  const meta = user?.user_metadata as Record<string, unknown> | undefined;
  return meta?.account_kind === 'agency' ? 'agency' : 'person';
}

export function useAccountMode() {
  const { user, loading } = useAuth();
  return { user, mode: accountModeOf(user), ready: !loading };
}

/**
 * Kişisel kabuk ekranları (`(tabs)` grubu: akış, mesajlar, profil).
 * Ajans oturumu bu yüzeylerde tutulmaz; çağrı/yazı gibi kök modalları kişi
 * yüzeyi sayılmaz ve bölünmez.
 */
export function isPersonSurface(segments: string[]): boolean {
  return segments[0] === '(tabs)';
}

/**
 * Cihazda saklanan ajans oturumuyla tek dokunuş geçiş (kişi → ajans).
 * Oturum yoksa veya sunucu reddederse false döner; kod adımı gerekir.
 */
export async function oneTapToAgency(
  target: AgencySwitchTarget,
  person: { userId: string; email: string | null }
): Promise<boolean> {
  const agencyUserId = target.agency_user_id;
  if (!agencyUserId) return false;
  const accounts = await loadSavedAccounts();
  const account = accounts.find((item) => item.userId === agencyUserId);
  if (!account?.accessToken || !account.refreshToken) return false;
  const { error } = await supabase.auth.setSession({
    access_token: account.accessToken,
    refresh_token: account.refreshToken,
  });
  if (error) return false;
  await setSwitchBackMark({
    personUserId: person.userId,
    personLabel: person.email,
    agencyUserId,
    agencyName: target.agency_name ?? target.slug,
    at: new Date().toISOString(),
  });
  return true;
}

/**
 * Ajans modundan cihazda saklanan kişisel oturuma şifresiz dönüş.
 * Geçiş sırasında yazılan işaret yoksa ya da kişisel oturum düşmüşse false
 * döner; kullanıcı yönlendirilmez, lobi üzerinden kendisi dönebilir.
 */
export async function returnToPersonAccount(agencyUserId: string): Promise<boolean> {
  const mark = await readSwitchBackMark();
  if (!mark || mark.agencyUserId !== agencyUserId || !mark.personUserId) return false;
  const accounts = await loadSavedAccounts();
  const account = accounts.find((item) => item.userId === mark.personUserId);
  if (!account?.accessToken || !account.refreshToken) return false;
  const restored = await restoreSavedAccount(account);
  if (!restored) return false;
  await clearSwitchBackMark();
  return true;
}
