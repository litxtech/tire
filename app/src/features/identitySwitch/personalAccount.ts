import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import type { User } from '@supabase/supabase-js';
import type { TranslationKey } from '@/i18n';
import type { Gender } from '@/features/profile/types';

/**
 * Ajans hesabına bağlı bireysel hesap sözleşmesi.
 *
 * Tüm işlemler `agency-personal-account` Edge Function'ı üzerinden yürür;
 * veritabanı fonksiyonları yalnızca service_role'a açıktır. Bireysel hesabın
 * sentetik auth e-postası istemciye gösterilmez; kullanıcı ajans e-postası ve
 * kendi belirlediği şifreyle giriş yapar.
 */
export interface PersonalAccountSummary {
  user_id: string | null;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
}

export interface PersonalAgencySummary {
  id: string | null;
  name: string | null;
  slug: string | null;
  logo_url: string | null;
  country_code?: string | null;
  agency_user_id: string | null;
}

export interface AgencyPersonalStatus {
  linked: boolean;
  viewer_role: 'agency' | 'personal';
  can_create: boolean;
  login_email: string | null;
  personal: PersonalAccountSummary | null;
  agency: PersonalAgencySummary | null;
}

export interface PersonalSession {
  access_token: string;
  refresh_token: string;
  user_id: string;
}

export interface CreatePersonalAccountInput {
  full_name: string;
  birth_date: string;
  gender: Gender;
  password: string;
  avatar_url?: string | null;
  avatar_key?: string | null;
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  personal_account_exists: 'agency.personal.errExists',
  agency_identity_required: 'agency.errors.forbidden',
  not_authenticated: 'errors.sessionRequired',
  agency_not_found: 'agency.errors.notFound',
  user_not_found: 'agency.errors.userNotFound',
  agency_email_required: 'agency.personal.errEmailRequired',
  invalid_agency_email: 'agency.personal.errEmailRequired',
  invalid_input: 'agency.personal.errInvalid',
  invalid_birth_date: 'validation.birthDate',
  invalid_avatar: 'agency.personal.errAvatar',
  invalid_personal_user: 'agency.personal.errInvalid',
  weak_password: 'validation.password',
  forbidden: 'agency.errors.forbidden',
  rate_limited: 'errors.rateLimit',
  not_linked: 'agency.personal.errNotLinked',
  switch_session_unavailable: 'agency.personal.errSession',
  invalid_credentials: 'errors.invalidCredentials',
  create_failed: 'agency.personal.errCreateFailed',
  internal_error: 'agency.personal.errCreateFailed',
};

const SYNTHETIC_EMAIL_RE = /^(personal\+[a-z0-9]{16,32}@agency\.sigochat\.com|unlinked\+[a-z0-9]{16,32}@id\.sigochat\.com)$/i;

/** Sentetik auth adresi istemcide asla gösterilmez; ajans giriş e-postası görünür. */
export function accountDisplayEmail(user: User | null | undefined): string | null {
  if (!user) return null;
  const meta = user.user_metadata as { login_email?: unknown } | undefined;
  const loginEmail = typeof meta?.login_email === 'string' ? meta.login_email.trim() : '';
  const rawEmail = (user.email ?? '').trim();
  if (rawEmail && SYNTHETIC_EMAIL_RE.test(rawEmail)) {
    return loginEmail || null;
  }
  return rawEmail || loginEmail || null;
}

function errorKeyFor(code: string): TranslationKey {
  return ERROR_KEYS[code.toLowerCase()] ?? 'agency.personal.errCreateFailed';
}

async function invokePersonal<T>(body: Record<string, unknown>): Promise<T> {
  let result: { data: T | null; error: unknown };
  try {
    result = await supabase.functions.invoke<T>('agency-personal-account', { body });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
    if (/network request failed|failed to fetch|networkerror/.test(message)) {
      throw new DataError('errors.network', undefined, error);
    }
    throw new DataError('agency.personal.errCreateFailed', 'internal_error', error);
  }
  const { data, error } = result;
  if (error) {
    let code = '';
    const context = (error as unknown as {
      context?: { json?: () => Promise<unknown>; body?: unknown };
      message?: string;
    }).context;
    if (context?.json) {
      try {
        const parsed = (await context.json()) as { error?: string } | null;
        if (parsed?.error) code = parsed.error;
      } catch {
        // gövde okunamazsa aşağıda mesaj kontrolüne düşülür
      }
    } else if (context?.body && typeof context.body === 'object' && 'error' in context.body) {
      code = String((context.body as { error?: unknown }).error ?? '');
    }
    if (!code) {
      const message = ((error as { message?: string }).message ?? '').toLowerCase();
      if (/network request failed|failed to fetch|networkerror/.test(message)) {
        throw new DataError('errors.network', undefined, error);
      }
      code = 'internal_error';
    }
    throw new DataError(errorKeyFor(code), code.toLowerCase(), error);
  }
  if (data && (data as { ok?: boolean }).ok === false) {
    const code = String((data as { error?: unknown }).error ?? 'internal_error').toLowerCase();
    throw new DataError(errorKeyFor(code), code, data);
  }
  return data as T;
}

export async function fetchAgencyPersonalStatus(): Promise<AgencyPersonalStatus> {
  const data = await invokePersonal<{ ok: true; status: AgencyPersonalStatus }>({ action: 'status' });
  return data.status;
}

export async function createAgencyPersonalAccount(
  input: CreatePersonalAccountInput
): Promise<{ status: AgencyPersonalStatus; session: PersonalSession | null }> {
  const data = await invokePersonal<{
    ok: true;
    mode: 'created';
    status: AgencyPersonalStatus;
    session: PersonalSession | null;
  }>({
    action: 'create',
    full_name: input.full_name,
    birth_date: input.birth_date,
    gender: input.gender,
    password: input.password,
    avatar_url: input.avatar_url ?? null,
    avatar_key: input.avatar_key ?? null,
  });
  return { status: data.status, session: data.session ?? null };
}

export async function switchAgencyPersonalAccount(
  target: 'personal' | 'agency'
): Promise<{ status: AgencyPersonalStatus; session: PersonalSession }> {
  const data = await invokePersonal<{
    ok: true;
    target: 'personal' | 'agency';
    status: AgencyPersonalStatus;
    session: PersonalSession;
  }>({ action: 'switch', target });
  if (!data.session?.access_token || !data.session?.refresh_token) {
    throw new DataError('agency.personal.errSession', 'switch_session_unavailable');
  }
  return { status: data.status, session: data.session };
}

/** Ajans e-postası + bireysel şifre ile bağlı bireysel hesabın oturumunu üretir. */
export async function loginLinkedPersonalSession(
  email: string,
  password: string
): Promise<{ status: AgencyPersonalStatus; session: PersonalSession }> {
  const data = await invokePersonal<{
    ok: true;
    status: AgencyPersonalStatus;
    session: PersonalSession;
  }>({
    action: 'login',
    email: email.trim().toLowerCase(),
    password,
  });
  if (!data.session?.access_token || !data.session?.refresh_token) {
    throw new DataError('agency.personal.errSession', 'switch_session_unavailable');
  }
  return { status: data.status, session: data.session };
}
