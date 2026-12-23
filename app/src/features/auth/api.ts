import { supabase } from '@/services/supabase';
import { acquisitionSignupMetadata } from '@/features/attribution/capture';
import { markPresenceOffline } from '@/features/presence/api';
import type { AppLanguage } from '@/i18n/languages';
import type { Gender } from '@/features/profile/types';
import { toAuthError } from './errors';
import { authRedirectUrl } from './redirect';
import { rememberAccount } from './savedAccounts';

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  /** YYYY-MM-DD */
  birthDate: string;
  countryCode: string;
  gender?: Gender | null;
  language: AppLanguage;
}

export interface SignUpResult {
  needsEmailVerification: boolean;
}

/**
 * Kullanıcı adı benzersizliği sunucuda `is_username_available` RPC ile kontrol edilir.
 * Nihai garanti DB'deki unique index'tir (yarış durumunda kayıt reddedilir).
 */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_username_available', {
    p_username: username.trim().toLowerCase(),
  });
  if (error) throw toAuthError(error);
  return data === true;
}

export async function signUpWithEmail(input: SignUpInput): Promise<SignUpResult> {
  // Kayıt kaynağı metadata'sı: DB'deki on_insert_capture_acquisition tetikleyicisi
  // bu alanları okuyup public.user_acquisition satırını yazar.
  const attribution = await acquisitionSignupMetadata().catch(() => ({}) as Record<string, string>);
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      // Doğrulama e-postası bağlantı değil 6 haneli kod içerir; yönlendirme gerekmez.
      data: {
        username: input.username.trim().toLowerCase(),
        birth_date: input.birthDate,
        country_code: input.countryCode,
        gender: input.gender ?? undefined,
        language: input.language,
        ...attribution,
      },
    },
  });
  if (error) throw toAuthError(error);
  return { needsEmailVerification: !data.session };
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw toAuthError(error);
}

export async function signOutLocal(): Promise<void> {
  // Yerel çıkıştan önce hesap, giriş lobisindeki avatar listesine kaydedilir.
  const { data } = await supabase.auth.getSession();
  if (data.session) await rememberAccount(data.session, false);
  // JWT silinmeden önce kullanıcıyı anında çevrimdışı yap.
  await markPresenceOffline().catch(() => undefined);
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw toAuthError(error);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: authRedirectUrl('/reset-password'),
  });
  if (error) throw toAuthError(error);
}

export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw toAuthError(error);
}

export async function resendVerificationEmail(email: string): Promise<void> {
  // Yalnızca 6 haneli kod gönderilir; bağlantı yönlendirmesi kullanılmaz.
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
  });
  if (error) throw toAuthError(error);
}

/** E-postadaki 6 haneli kod ile doğrulama (şablon `{{ .Token }}` içermeli). */
export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    type: 'signup',
    email: email.trim().toLowerCase(),
    token: token.trim(),
  });
  if (error) throw toAuthError(error);
}

/** Şifre sıfırlama kodu ile oturum açma; ardından updatePassword çağrılır. */
export async function verifyRecoveryCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    type: 'recovery',
    email: email.trim().toLowerCase(),
    token: token.trim(),
  });
  if (error) throw toAuthError(error);
}

/** E-posta bağlantısından gelen token'larla oturum kurar. */
export async function createSessionFromTokens(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw toAuthError(error);
}

/**
 * Giriş ekranındaki üye sayacı. Sunucudaki `get_public_member_count` yalnızca
 * kayıtlı profil sayısını döndürür ve anonim çağrıya açıktır.
 */
export async function fetchPublicMemberCount(): Promise<number> {
  const { data, error } = await supabase.rpc('get_public_member_count');
  if (error) throw error;
  return Number(data ?? 0);
}
