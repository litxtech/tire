import type { AuthError as SupabaseAuthError } from '@supabase/supabase-js';
import type { TranslationKey } from '@/i18n';

export class AuthError extends Error {
  constructor(
    public readonly messageKey: TranslationKey,
    public readonly status?: number,
    cause?: unknown
  ) {
    super(messageKey);
    this.name = 'AuthError';
    if (cause) this.cause = cause;
  }
}

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /network request failed|failed to fetch|networkerror/i.test(message);
}

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  if (isNetworkFailure(error)) return new AuthError('errors.network', undefined, error);

  const e = error as Partial<SupabaseAuthError> | undefined;
  const raw = (e?.message ?? (error instanceof Error ? error.message : '')).toLowerCase();
  const code = (e as { code?: string } | undefined)?.code?.toLowerCase() ?? '';

  let key: TranslationKey = 'errors.unknown';
  if (raw.includes('invalid login credentials') || code === 'invalid_credentials') {
    key = 'errors.invalidCredentials';
  } else if (raw.includes('email not confirmed') || code === 'email_not_confirmed') {
    key = 'errors.emailNotConfirmed';
  } else if (code === 'user_banned' || raw.includes('user is banned') || raw.includes('user_banned')) {
    // Kalıcı/süreli yasak ve silinen hesap kabuğu (auth ban 100 yıl) aynı hatayı döndürür;
    // süre ve gerekçe cihazda saklanan bildirimden lobide gösterilir.
    key = 'errors.accountBanned';
  } else if (raw.includes('user already registered') || code === 'user_already_exists') {
    key = 'errors.emailExists';
  } else if (raw.includes('rate limit') || raw.includes('security purposes') || code.includes('rate_limit')) {
    key = 'errors.rateLimit';
  } else if (raw.includes('password should be at least')) {
    key = 'validation.password';
  } else if (raw.includes('token has expired') || raw.includes('invalid token')) {
    key = 'auth.verify.invalidCode';
  } else if (raw.includes('database error saving new user')) {
    key = 'errors.signupFailed';
  } else if (raw.includes('auth session missing')) {
    key = 'errors.sessionRequired';
  } else if (raw.includes('duplicate key') || raw.includes('profiles_username')) {
    key = 'errors.usernameTaken';
  } else if (raw.includes('manual linking') || code === 'manual_linking_disabled') {
    key = 'linkedAccounts.error.manualLinkingDisabled';
  } else if (raw.includes('identity_already_exists') || raw.includes('already linked')) {
    key = 'linkedAccounts.error.socialAlreadyLinked';
  } else if (raw.includes('provider is not enabled') || raw.includes('provider_disabled')) {
    key = 'linkedAccounts.error.providerUnavailable';
  }

  return new AuthError(key, e?.status, error);
}
