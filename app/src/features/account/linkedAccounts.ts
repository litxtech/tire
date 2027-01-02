import type { TranslationKey } from '@/i18n';
import { supabase } from '@/services/supabase';

export type SocialProvider = 'google' | 'apple' | 'x' | 'twitch';

export interface LinkedEmail {
  id: string;
  email: string;
  verified: boolean;
  isPrimary: boolean;
  createdAt: string;
}

export interface LinkedIdentity {
  id: string;
  provider: string;
  email: string | null;
  username: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
}

export interface LinkedAccountsState {
  emails: LinkedEmail[];
  identities: LinkedIdentity[];
  methodCount: number;
  canRemoveAny: boolean;
}

export class LinkedAccountsError extends Error {
  constructor(
    public readonly code: string,
    public readonly messageKey: TranslationKey,
    public readonly status?: number,
    cause?: unknown
  ) {
    super(messageKey);
    this.name = 'LinkedAccountsError';
    if (cause) this.cause = cause;
  }
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  invalid_email: 'linkedAccounts.error.invalidEmail',
  email_already_linked: 'linkedAccounts.error.alreadyLinked',
  email_in_use: 'linkedAccounts.error.inUse',
  rate_limited: 'errors.rateLimit',
  email_send_failed: 'linkedAccounts.error.sendFailed',
  invalid_code: 'linkedAccounts.error.invalidCode',
  code_expired: 'linkedAccounts.error.codeExpired',
  too_many_attempts: 'linkedAccounts.error.tooManyAttempts',
  email_update_failed: 'linkedAccounts.error.updateFailed',
  email_not_found: 'linkedAccounts.error.emailNotFound',
  identity_not_found: 'linkedAccounts.error.identityNotFound',
  last_sign_in_method: 'linkedAccounts.error.lastMethod',
  not_removable: 'linkedAccounts.error.notRemovable',
  invalid_credentials: 'errors.invalidCredentials',
  email_not_confirmed: 'errors.emailNotConfirmed',
  account_banned: 'errors.accountBanned',
  weak_password: 'validation.password',
  password_update_failed: 'linkedAccounts.error.passwordUpdateFailed',
  unauthorized: 'errors.sessionRequired',
};

export function linkedAccountErrorKey(code: string): TranslationKey {
  return ERROR_KEYS[code.toLowerCase()] ?? 'errors.unknown';
}

interface EdgeErrorShape {
  context?: { json?: () => Promise<unknown>; body?: unknown };
  message?: string;
}

async function extractErrorCode(error: unknown): Promise<string> {
  const shape = error as EdgeErrorShape | undefined;
  const context = shape?.context;
  if (context?.json) {
    try {
      const parsed = (await context.json()) as { error?: unknown } | null;
      if (parsed && typeof parsed.error === 'string' && parsed.error) return parsed.error;
    } catch {
      // gövde okunamazsa aşağıdaki yedeklere düşülür
    }
  }
  const body = context?.body;
  if (body && typeof body === 'object' && 'error' in body) {
    const value = (body as { error?: unknown }).error;
    if (typeof value === 'string' && value) return value;
  }
  const message = String(shape?.message ?? '').toLowerCase();
  if (/network request failed|failed to fetch|networkerror/.test(message)) return 'network';
  return 'internal_error';
}

async function invokeAccountEmails<T>(body: Record<string, unknown>): Promise<T> {
  let result: { data: T | null; error: unknown };
  try {
    result = await supabase.functions.invoke<T>('account-emails', { body });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
    if (/network request failed|failed to fetch|networkerror/.test(message)) {
      throw new LinkedAccountsError('network', 'errors.network', undefined, error);
    }
    throw new LinkedAccountsError('internal_error', 'errors.unknown', undefined, error);
  }

  const { data, error } = result;
  if (error) {
    const code = await extractErrorCode(error);
    if (code === 'network') {
      throw new LinkedAccountsError('network', 'errors.network', undefined, error);
    }
    throw new LinkedAccountsError(code.toLowerCase(), linkedAccountErrorKey(code), undefined, error);
  }
  if (data && (data as { ok?: boolean }).ok === false) {
    const code = String((data as { error?: unknown }).error ?? 'internal_error');
    throw new LinkedAccountsError(code.toLowerCase(), linkedAccountErrorKey(code), undefined, data);
  }
  if (!data) {
    throw new LinkedAccountsError('internal_error', 'errors.unknown');
  }
  return data;
}

function parseState(data: unknown): LinkedAccountsState {
  const raw = data as Partial<LinkedAccountsState> | null;
  const emails = Array.isArray(raw?.emails)
    ? raw.emails.map((item) => ({
        id: String(item.id ?? ''),
        email: String(item.email ?? ''),
        verified: Boolean(item.verified),
        isPrimary: Boolean(item.isPrimary),
        createdAt: String(item.createdAt ?? ''),
      }))
    : [];
  const identities = Array.isArray(raw?.identities)
    ? raw.identities.map((item) => ({
        id: String(item.id ?? ''),
        provider: String(item.provider ?? ''),
        email: typeof item.email === 'string' ? item.email : null,
        username: typeof item.username === 'string' ? item.username : null,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : null,
        lastSignInAt: typeof item.lastSignInAt === 'string' ? item.lastSignInAt : null,
      }))
    : [];
  const computedCount = emails.length + identities.length;
  return {
    emails,
    identities,
    methodCount: typeof raw?.methodCount === 'number' ? raw.methodCount : computedCount,
    canRemoveAny: typeof raw?.canRemoveAny === 'boolean' ? raw.canRemoveAny : computedCount > 1,
  };
}

function normalizeLanguage(language: string): 'tr' | 'en' {
  return language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export async function fetchLinkedAccounts(): Promise<LinkedAccountsState> {
  const data = await invokeAccountEmails<LinkedAccountsState>({ action: 'list' });
  return parseState(data);
}

export async function requestEmailLink(
  email: string,
  language: string
): Promise<{ email: string; expiresIn: number }> {
  const data = await invokeAccountEmails<{ email?: string; expiresIn?: number }>({
    action: 'request-link',
    email: email.trim().toLowerCase(),
    language: normalizeLanguage(language),
  });
  return {
    email: String(data.email ?? email.trim().toLowerCase()),
    expiresIn: Number(data.expiresIn ?? 600),
  };
}

export async function verifyEmailLink(
  email: string,
  code: string
): Promise<LinkedAccountsState> {
  const data = await invokeAccountEmails<LinkedAccountsState>({
    action: 'verify-link',
    email: email.trim().toLowerCase(),
    code: code.trim(),
  });
  return parseState(data);
}

export async function removeLinkedEmail(email: string): Promise<LinkedAccountsState> {
  const data = await invokeAccountEmails<LinkedAccountsState>({
    action: 'remove-email',
    email: email.trim().toLowerCase(),
  });
  return parseState(data);
}

export async function unlinkSocialAccount(identityId: string): Promise<LinkedAccountsState> {
  const data = await invokeAccountEmails<LinkedAccountsState>({
    action: 'unlink-social',
    identityId,
  });
  return parseState(data);
}

export async function loginWithLinkedEmail(
  email: string,
  password: string
): Promise<{ accessToken: string; refreshToken: string }> {
  const data = await invokeAccountEmails<{ access_token?: string; refresh_token?: string }>({
    action: 'login',
    email: email.trim().toLowerCase(),
    password,
  });
  if (!data.access_token || !data.refresh_token) {
    throw new LinkedAccountsError('invalid_credentials', 'errors.invalidCredentials');
  }
  return { accessToken: data.access_token, refreshToken: data.refresh_token };
}

export async function requestLinkedPasswordReset(
  email: string,
  language: string
): Promise<void> {
  await invokeAccountEmails<{ ok: true }>({
    action: 'request-reset',
    email: email.trim().toLowerCase(),
    language: normalizeLanguage(language),
  });
}

export async function verifyLinkedResetCode(email: string, code: string): Promise<void> {
  await invokeAccountEmails<{ ok: true }>({
    action: 'verify-reset-code',
    email: email.trim().toLowerCase(),
    code: code.trim(),
  });
}

export async function completeLinkedPasswordReset(
  email: string,
  code: string,
  password: string
): Promise<{ accessToken: string | null; refreshToken: string | null }> {
  const data = await invokeAccountEmails<{
    ok: true;
    access_token?: string | null;
    refresh_token?: string | null;
  }>({
    action: 'complete-reset',
    email: email.trim().toLowerCase(),
    code: code.trim(),
    password,
  });
  return {
    accessToken: data.access_token ?? null,
    refreshToken: data.refresh_token ?? null,
  };
}
