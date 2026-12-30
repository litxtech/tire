import { ApiError } from '@/services/errors';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';

/**
 * Sunucu hata kodları (Worker token'ları ve PL/pgSQL raise mesajları) çeviri
 * anahtarlarına eşlenir. Token'lar `20270228870001` göçündeki kararlarla birebir
 * aynı olmalı; yeni bir token buraya eklenmezse kullanıcı jenerik mesajı görür.
 */
const SWITCH_ERROR_KEYS: Record<string, TranslationKey> = {
  rate_limited: 'identitySwitch.errRateLimited',
  switch_rate_limited: 'identitySwitch.errRateLimited',
  switch_attempts_exceeded: 'identitySwitch.errAttempts',
  switch_expired: 'identitySwitch.errExpired',
  switch_not_found: 'identitySwitch.errExpired',
  switch_code_invalid: 'identitySwitch.errCode',
  switch_already_used: 'identitySwitch.errUsed',
  switch_not_pending: 'identitySwitch.errUsed',
  switch_requires_identity: 'identitySwitch.errDenied',
  switch_from_person_only: 'identitySwitch.errPersonOnly',
  switch_already_agency: 'identitySwitch.errAlreadyAgency',
  not_agency_member: 'identitySwitch.errDenied',
  switch_role_denied: 'identitySwitch.errDenied',
  switch_requester_mismatch: 'identitySwitch.errDenied',
  agency_not_found: 'identitySwitch.errDenied',
  identity_not_provisioned: 'identitySwitch.errUnavailable',
  switch_target_unavailable: 'identitySwitch.errTarget',
  switch_target_missing: 'identitySwitch.errTarget',
  switch_session_unavailable: 'identitySwitch.errSession',
  switch_session_identity_mismatch: 'identitySwitch.errSession',
  switch_email_queuing_failed: 'identitySwitch.errSend',
  switch_issue_failed: 'identitySwitch.errSend',
  switch_payload_invalid: 'identitySwitch.errGeneric',
  invalid_agency_id: 'identitySwitch.errGeneric',
  invalid_switch_id: 'identitySwitch.errGeneric',
  invalid_json: 'identitySwitch.errGeneric',
  service_key_missing: 'identitySwitch.errGeneric',
  rpc_failed: 'identitySwitch.errGeneric',
  rpc_bad_response: 'identitySwitch.errGeneric',
  database_unreachable: 'identitySwitch.errNetwork',
};

/** Hata nesnesini gösterilebilir bir çeviri anahtarına indirger. */
export function switchErrorKey(error: unknown): TranslationKey {
  if (error instanceof DataError) {
    const token = (error.code ?? '').trim();
    if (token && SWITCH_ERROR_KEYS[token]) return SWITCH_ERROR_KEYS[token];
    return error.messageKey;
  }
  if (error instanceof ApiError) {
    const token = (error.message ?? '').trim();
    return SWITCH_ERROR_KEYS[token] ?? 'identitySwitch.errGeneric';
  }
  return 'identitySwitch.errNetwork';
}
