import { env } from '@/config/env';
import { AdminApiError, adminErrorMessage } from '@/features/admin/api';
import { translateActive, type TranslationKey } from '@/i18n';
import { mediaApiFetch } from '@/services/apiClient';
import { ApiError } from '@/services/errors';

/**
 * Yönetici hesap takası API'si (Cloudflare Worker).
 *   POST /admin/impersonate/start -> hedef hesap için AYRI Supabase oturumu
 *   POST /admin/impersonate/end   -> kapanış denetim kaydı (en iyi çaba)
 * Yetki sunucuda users.impersonate ile yeniden doğrulanır.
 */
export interface ImpersonationStartResult {
  session: { access_token: string; refresh_token: string; user_id: string };
  target: { user_id: string; username: string | null };
}

const ERROR_MESSAGE_KEYS: Record<string, TranslationKey> = {
  forbidden: 'impersonation.error.forbidden',
  cannot_impersonate_self: 'impersonation.error.cannotSelf',
  target_not_found: 'impersonation.error.targetNotFound',
  target_is_admin: 'impersonation.error.targetIsAdmin',
  invalid_user_id: 'impersonation.error.invalidUserId',
  rate_limited: 'impersonation.error.rateLimited',
  impersonate_session_unavailable: 'impersonation.error.sessionUnavailable',
  impersonate_identity_mismatch: 'impersonation.error.identityMismatch',
  impersonate_payload_invalid: 'impersonation.error.payloadInvalid',
  service_key_missing: 'impersonation.error.serviceKeyMissing',
  database_unreachable: 'impersonation.error.databaseUnreachable',
  unauthorized: 'impersonation.error.unauthorized',
  'errors.sessionRequired': 'impersonation.error.unauthorized',
  timeout: 'impersonation.error.timeout',
  not_found: 'impersonation.error.notFound',
};

function toImpersonationError(token: string | null | undefined): AdminApiError {
  const key = (token ?? '').trim();
  const knownKey = ERROR_MESSAGE_KEYS[key];
  const message = knownKey
    ? translateActive(knownKey)
    : key
      ? adminErrorMessage(new Error(key))
      : translateActive('impersonation.error.default');
  return new AdminApiError(key || null, message);
}

export async function startImpersonation(userId: string): Promise<ImpersonationStartResult> {
  try {
    return await mediaApiFetch<ImpersonationStartResult>('/admin/impersonate/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user_id: userId }),
      timeoutMs: 20000,
    });
  } catch (caught) {
    if (caught instanceof ApiError) throw toImpersonationError(caught.message);
    throw caught;
  }
}

/** Takas oturumunu yalnızca bu cihazda kapatır (hedefin diğer oturumları etkilenmez). */
export async function revokeImpersonationSession(accessToken: string): Promise<void> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
  try {
    await fetch(`${env.supabaseUrl}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: {
        apikey: env.supabaseKey,
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      ...(controller ? { signal: controller.signal } : null),
    });
  } catch {
    // ağ hatası çıkışı engellemez; cihazdaki oturum değişimi yine yapılır
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Kapanışı denetim kaydına yazar; başarısızlık çıkışı engellemez. */
export async function notifyImpersonationEnd(params: {
  adminAccessToken: string;
  targetUserId: string;
  outcome: string;
}): Promise<void> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
  try {
    await fetch(`${env.mediaApiUrl}/admin/impersonate/end`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${params.adminAccessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ target_user_id: params.targetUserId, outcome: params.outcome }),
      ...(controller ? { signal: controller.signal } : null),
    });
  } catch {
    // en iyi çaba
  } finally {
    if (timer) clearTimeout(timer);
  }
}
