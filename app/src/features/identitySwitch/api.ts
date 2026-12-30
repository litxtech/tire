import { mediaApiFetch } from '@/services/apiClient';
import { supabase } from '@/services/supabase';

/**
 * Ajans kimliğine profil geçişi istemci sözleşmesi (Faz 2 §4).
 *
 * Yetki kararı sunucuda: `agency_switch_targets()` hangi ajanslara geçilebilir
 * olduğunu gösterir, kod üretimi ve doğrulama Worker üzerinden service_role
 * RPC'leriyle yapılır. İstemci kodun kendisini asla sunucudan almaz.
 */
export interface AgencySwitchTarget {
  agency_id: string;
  agency_name: string | null;
  slug: string | null;
  logo_url: string | null;
  identity_status: string | null;
  agency_user_id: string | null;
  username: string | null;
  member_role: string | null;
  can_switch: boolean;
  activated_at: string | null;
  /** Bağlı bireysel hesaptan ajans hesabına dönüş satırı. */
  linked_personal?: boolean;
}

export interface SwitchRequestResult {
  switch_id: string;
  expires_at: string | null;
  target_email: string | null;
}

export interface SwitchVerifyResult {
  session: { access_token: string; refresh_token: string; user_id: string };
  agency: { user_id: string };
}

/** Bu hesabın geçebileceği ajanslar (owner/admin üyelikleri). */
export async function fetchAgencySwitchTargets(): Promise<AgencySwitchTarget[]> {
  const { data, error } = await supabase.rpc('agency_switch_targets');
  if (error) throw error;
  const rows = (data as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) return [];
  return rows as AgencySwitchTarget[];
}

/** 6 haneli kodu ajansın hedef adresine gönderir; maskelenmiş adresi döner. */
export function requestAgencySwitchCode(agencyId: string, lang: string) {
  return mediaApiFetch<SwitchRequestResult>('/agency/session/request', {
    method: 'POST',
    body: JSON.stringify({ agency_id: agencyId, lang }),
  });
}

/** Kodu doğrular ve ajans oturumunu üretir. */
export function verifyAgencySwitchCode(switchId: string, code: string) {
  return mediaApiFetch<SwitchVerifyResult>('/agency/session/verify', {
    method: 'POST',
    body: JSON.stringify({ switch_id: switchId, code }),
  });
}

/** Kullanıcı vazgeçerse bekleyen kodu kapatır (audit; best-effort). */
export function revokeAgencySwitch(switchId: string) {
  return mediaApiFetch<{ ok: boolean }>('/agency/session/revoke', {
    method: 'POST',
    body: JSON.stringify({ switch_id: switchId }),
  }).catch(() => undefined);
}
