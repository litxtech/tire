export interface PasswordAccessInput {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  identities?: readonly { provider?: string | null }[] | null;
}

export interface PasswordAccess {
  /** Hesapta e-posta varsa şifre belirlenebilir veya değiştirilebilir. */
  canChangePassword: boolean;
  /** E-posta/şifre kimliği varsa mevcut şifre doğrulaması istenir. */
  requiresCurrentPassword: boolean;
  /** Yalnızca sosyal sağlayıcıyla (Apple/Google vb.) giren hesap. */
  isSocialLogin: boolean;
}

/**
 * Apple/Google gibi sosyal hesaplarda mevcut şifre bulunmaz; kullanıcı eski
 * şifre sorulmadan yeni şifre belirleyebilir ve sonrasında aynı e-posta ile
 * şifre girerek oturum açabilir.
 */
const HIDDEN_EMAIL_RE = /^unlinked\+[a-z0-9]{16,32}@id\.sigochat\.com$/i;

export function resolvePasswordAccess(user: PasswordAccessInput | null | undefined): PasswordAccess {
  const identityProviders = (user?.identities ?? [])
    .map((identity) => identity?.provider)
    .filter((provider): provider is string => Boolean(provider));
  const metadataProvider =
    typeof user?.app_metadata?.provider === 'string' ? user.app_metadata.provider : null;
  const providers =
    identityProviders.length > 0 ? identityProviders : metadataProvider ? [metadataProvider] : [];
  const rawEmail = user?.email?.trim() ?? '';
  const hasEmailAddress = rawEmail.length > 0 && !HIDDEN_EMAIL_RE.test(rawEmail);
  const hasPasswordIdentity = providers.includes('email') && hasEmailAddress;
  const hasProvider = providers.length > 0;
  return {
    canChangePassword: hasEmailAddress && hasProvider,
    requiresCurrentPassword: hasPasswordIdentity,
    isSocialLogin: hasProvider && !hasPasswordIdentity,
  };
}
