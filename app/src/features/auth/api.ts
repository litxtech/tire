import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import { acquisitionSignupMetadata } from '@/features/attribution/capture';
import { markPresenceOffline } from '@/features/presence/api';
import { loginLinkedPersonalSession } from '@/features/identitySwitch/personalAccount';
import {
  completeLinkedPasswordReset,
  LinkedAccountsError,
  loginWithLinkedEmail,
  requestLinkedPasswordReset,
  verifyLinkedResetCode,
} from '@/features/account/linkedAccounts';
import { notifyImpersonationEnd } from '@/features/impersonation/api';
import { clearImpersonationMark, readImpersonationMark } from '@/features/impersonation/store';
import type { AppLanguage } from '@/i18n/languages';
import type { Gender } from '@/features/profile/types';
import { AuthError, toAuthError } from './errors';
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
  /** Yeni oluşturulan hesabın kimliği (karakter işareti için); alınamazsa null. */
  userId: string | null;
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
  return { needsEmailVerification: !data.session, userId: data.user?.id ?? null };
}

function toLinkedAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  if (error instanceof LinkedAccountsError) {
    return new AuthError(error.messageKey, error.status, error);
  }
  return toAuthError(error);
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const tokens = await loginWithLinkedEmail(cleanEmail, password);
    await createSessionFromTokens(tokens.accessToken, tokens.refreshToken);
    return;
  } catch (linkedError) {
    const authError = toLinkedAuthError(linkedError);
    // Ajans hesabına bağlı bireysel hesap, ajans e-postası + bireysel şifreyle
    // giriş yapar; auth e-postası sentetik olduğu için ilk deneme reddedilir.
    if (linkedError instanceof LinkedAccountsError && linkedError.code === 'invalid_credentials') {
      try {
        const linked = await loginLinkedPersonalSession(cleanEmail, password);
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: linked.session.access_token,
          refresh_token: linked.session.refresh_token,
        });
        if (sessionError) throw toAuthError(sessionError);
        return;
      } catch (fallbackError) {
        if (fallbackError instanceof DataError) {
          if (fallbackError.messageKey === 'errors.invalidCredentials') throw authError;
          if (fallbackError.messageKey === 'errors.network') {
            throw new AuthError('errors.network', undefined, fallbackError);
          }
          if (fallbackError.messageKey === 'errors.rateLimit') {
            throw new AuthError('errors.rateLimit', undefined, fallbackError);
          }
          throw new AuthError('errors.unknown', undefined, fallbackError);
        }
        throw toAuthError(fallbackError);
      }
    }
    throw authError;
  }
}

export async function signOutLocal(): Promise<void> {
  // Yerel çıkıştan önce hesap, giriş lobisindeki avatar listesine kaydedilir.
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    const mark = await readImpersonationMark();
    if (mark && mark.targetUserId === data.session.user.id) {
      // Yönetici hesap takası oturumu: hedef hesap lobiye EKLENMEZ; kapanış
      // denetim kaydı bekleyen yönetici belirteciyle en iyi çabayla yazılır.
      await clearImpersonationMark();
      void notifyImpersonationEnd({
        adminAccessToken: mark.adminAccessToken,
        targetUserId: mark.targetUserId,
        outcome: 'signed_out',
      });
    } else {
      await rememberAccount(data.session, false);
    }
  }
  // JWT silinmeden önce kullanıcıyı anında çevrimdışı yap.
  await markPresenceOffline().catch(() => undefined);
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw toAuthError(error);
}

export async function sendPasswordReset(email: string, language = 'tr'): Promise<void> {
  // Bağlı e-posta adreslerinin tümü için 6 haneli sıfırlama kodu gönderilir.
  try {
    await requestLinkedPasswordReset(email, language);
  } catch (error) {
    throw toLinkedAuthError(error);
  }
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

/** Bağlı e-posta adresine gönderilen 6 haneli sıfırlama kodunu doğrular. */
export async function verifyLinkedRecoveryCode(email: string, token: string): Promise<void> {
  try {
    await verifyLinkedResetCode(email, token);
  } catch (error) {
    throw toLinkedAuthError(error);
  }
}

/** Kod doğrulamasından sonra yeni şifreyi belirler ve oturumu açar. */
export async function completePasswordResetWithCode(
  email: string,
  token: string,
  newPassword: string
): Promise<void> {
  try {
    const result = await completeLinkedPasswordReset(email, token, newPassword);
    if (result.accessToken && result.refreshToken) {
      await createSessionFromTokens(result.accessToken, result.refreshToken);
      return;
    }
    await signInWithEmail(email, newPassword);
  } catch (error) {
    throw toLinkedAuthError(error);
  }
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
