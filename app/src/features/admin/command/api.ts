import { adminRpc } from '@/features/admin/api';
import type {
  CommandRails,
  CountryUsers,
  DeviceSiblings,
  PersonView,
  ProblemAccountsPage,
  SignupRiskCaseRow,
  SuggestRow,
} from './types';

/**
 * Komuta Merkezi'nin sunucu çağrıları.
 *
 * Tüm okuma ve işlemler `security definer` RPC'leriyle yapılır; istemci hiçbir
 * tabloya doğrudan yazmaz. Sunucu tarafı:
 * supabase/migrations/20270230980000_admin_command_center.sql
 */

export function loadCommandRails(activeMinutes = 30): Promise<CommandRails> {
  return adminRpc<CommandRails>('admin_command_rails', { p_active_minutes: activeMinutes });
}

export function loadPersonView(userId: string): Promise<PersonView> {
  return adminRpc<PersonView>('admin_person_view', { p_user_id: userId });
}

/** Karakter başına çalışan kullanıcı önerisi (silinmiş arşivler de gelir). */
export function suggestUsers(query: string, limit = 12): Promise<{ rows: SuggestRow[] }> {
  return adminRpc<{ rows: SuggestRow[] }>('admin_user_suggest', { p_query: query, p_limit: limit });
}

export function loadCountryUsers(code: string, limit = 60, offset = 0): Promise<CountryUsers> {
  return adminRpc<CountryUsers>('admin_country_users', { p_code: code, p_limit: limit, p_offset: offset });
}

export function loadProblemAccounts(input: {
  scope?: string;
  search?: string;
  minScore?: number;
  limit?: number;
  offset?: number;
} = {}): Promise<ProblemAccountsPage> {
  return adminRpc<ProblemAccountsPage>('admin_list_problem_accounts', {
    p_scope: input.scope ?? 'open',
    p_search: input.search?.trim() ? input.search.trim() : null,
    p_min_score: input.minScore ?? 0,
    p_limit: input.limit ?? 60,
    p_offset: input.offset ?? 0,
  });
}

/**
 * Aynı cihaz imzasını paylaşan hesaplar ve her birinin aktivite özeti.
 * Sunucu tarafı: 20270612000000_admin_device_siblings.sql
 */
export function loadDeviceSiblings(userId: string, limit = 60): Promise<DeviceSiblings> {
  return adminRpc<DeviceSiblings>('admin_list_device_siblings', {
    p_user_id: userId,
    p_limit: limit,
  });
}

export function loadRiskCases(input: {
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
} = {}): Promise<{ total: number; rows: SignupRiskCaseRow[] }> {
  return adminRpc<{ total: number; rows: SignupRiskCaseRow[] }>('admin_list_signup_risk_cases', {
    p_status: input.status ?? 'open',
    p_search: input.search?.trim() ? input.search.trim() : null,
    p_limit: input.limit ?? 30,
    p_offset: input.offset ?? 0,
  });
}

/**
 * Sorunlu hesap kararı: yalnızca izleme/temizleme.
 * Yasaklama ayrı işlemde ve ayrı yetkide (`admin_ban_user`).
 */
export function reviewProblemAccount(userId: string, action: 'clear' | 'watch', note?: string) {
  return adminRpc<unknown>('admin_review_signup_account', {
    p_user_id: userId,
    p_action: action,
    p_note: note ?? null,
  });
}

export function dismissRiskCase(caseId: string, reason: string) {
  return adminRpc<unknown>('admin_dismiss_signup_risk_case', { p_case_id: caseId, p_reason: reason });
}

export function banAccount(userId: string, hours: number | null, reason: string) {
  return adminRpc<unknown>('admin_ban_user', {
    p_user_id: userId,
    p_duration_hours: hours,
    p_reason: reason,
  });
}

export function setAccountStatus(userId: string, status: string, reason: string) {
  return adminRpc<unknown>('admin_set_user_status', { p_user_id: userId, p_status: status, p_reason: reason });
}

export function terminateSessions(userId: string, reason: string) {
  return adminRpc<unknown>('admin_terminate_user_sessions', { p_user_id: userId, p_reason: reason });
}

/**
 * Elle yayıncılık atama/geri alma (başvuru şartı yok). Sunucu tek çağrıda
 * unvanı, "Yayıncı" rozetini ve "Sigo Yayıncılar" grubunu senkronlar;
 * geri almada onaylı başvuru gerekçesiyle reddedilir.
 */
export function setPublisherStatus(userId: string, enabled: boolean, note: string | null) {
  return adminRpc<{ is_publisher?: boolean; room?: string }>('admin_set_publisher', {
    p_user_id: userId,
    p_enabled: enabled,
    p_note: note,
  });
}

/** Yönetici coin düzenlemesi; sunucu ledger'a idempotent kayıt yazar. */
export function sendCoins(input: {
  userId: string;
  bonus: number;
  purchased?: number;
  reason: string;
}): Promise<void> {
  return adminRpc<void>('admin_adjust_coin_wallet', {
    p_user_id: input.userId,
    p_bonus_delta: input.bonus,
    p_purchased_delta: input.purchased ?? 0,
    p_reason: input.reason,
    p_idempotency_key: `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  });
}

export interface SupportAttachment {
  kind: 'image' | 'video';
  url: string;
  file_name: string | null;
  width: number | null;
  height: number | null;
}

/**
 * Destek konuşmasına yönetici cevabı yazar; kullanıcı tarafı gibi resim/video
 * ek gönderebilir (en fazla 4 ek).
 */
export function sendSupportMessage(input: {
  ticketId: string;
  body: string;
  status?: 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
  assignToMe?: boolean;
  attachments?: SupportAttachment[];
  reason?: string;
}): Promise<unknown> {
  return adminRpc<unknown>('admin_support_send_message', {
    p_ticket_id: input.ticketId,
    p_body: input.body,
    p_new_status: input.status ?? 'in_progress',
    p_assign_to_me: input.assignToMe ?? true,
    p_attachments: input.attachments ?? [],
    p_reason: input.reason ?? null,
  });
}

/**
 * Desekteki resmi R2'ye kaldırır ve RPC'nin kabul ettiği ek biçimine çevirir.
 * `chat` klasörü Worker'ın izin listesinde olduğu için ayrı yapılandırma
 * gerekmez; kullanıcı tarafındaki destek ekleriyle aynı yol kullanılır.
 */
export async function uploadSupportImage(file: {
  uri: string;
  name: string;
  contentType: string;
  width?: number | null;
  height?: number | null;
}): Promise<SupportAttachment> {
  const { uploadMedia } = await import('@/features/media/upload');
  const uploaded = await uploadMedia(
    { uri: file.uri, name: file.name, contentType: file.contentType },
    'chat'
  );
  return {
    kind: file.contentType.startsWith('video') ? 'video' : 'image',
    url: uploaded.url,
    file_name: file.name,
    width: file.width ?? null,
    height: file.height ?? null,
  };
}

/** Cihaz hash'leri gibi ham değerler ekrana yazılmaz; kısa ve okunur etiket üretir. */
export function deviceLabel(hash: string | null | undefined): string {
  const raw = (hash ?? '').trim();
  if (!raw) return 'Bilinmeyen cihaz';
  return `Cihaz ${raw.slice(0, 6).toUpperCase()}`;
}
