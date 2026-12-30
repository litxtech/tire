import { useCallback } from 'react';
import { adminRpc } from './api';
import { useAdminQuery } from './hooks';

/**
 * Destek "kişiler" görünümü: admin_support_users (20270331000000).
 *
 * Gelen kutusu satır bazlıdır; aynı kullanıcı birden fazla konuşmada ayrı satır
 * olur ve toplam sayfa sınırlı olduğu için "kaç farklı kullanıcı yazdı" burada
 * sayılamaz. Bu modül kullanıcı bazında toplanmış listeyi getirir: mesaj sayısı,
 * konuşma sayısı, okunmamış, yanıt bekleyen ve en yeni konuşmalarının örnekleri.
 */

export type SupportUserScope = 'writers' | 'waiting' | 'unread' | 'all';

export interface SupportUserSample {
  kind: 'official' | 'ticket';
  id: string;
  subject: string | null;
  preview: string | null;
  inbound: number;
  unread: number;
  waiting: boolean;
  at: string | null;
}

export interface SupportUserRow {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  is_vip: boolean;
  threads: number;
  write_threads: number;
  inbound: number;
  unread: number;
  waiting_threads: number;
  last_inbound_at: string | null;
  last_preview: string | null;
  thread_samples: SupportUserSample[] | null;
  total: number;
}

export const USERS_LIMIT = 25;

export const SUPPORT_USER_SCOPES: { value: SupportUserScope; label: string }[] = [
  { value: 'writers', label: 'Mesajı olanlar' },
  { value: 'waiting', label: 'Yanıt bekleyen' },
  { value: 'unread', label: 'Okunmamış' },
  { value: 'all', label: 'Tümü' },
];

/** Sunucu bigint'i metin olarak da döndürebilir; rozetlerde sayı bekleniyor. */
function toCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return 0;
}

function mapRow(row: SupportUserRow): SupportUserRow {
  return {
    ...row,
    threads: toCount(row.threads),
    write_threads: toCount(row.write_threads),
    inbound: toCount(row.inbound),
    unread: toCount(row.unread),
    waiting_threads: toCount(row.waiting_threads),
    total: toCount(row.total),
    thread_samples: Array.isArray(row.thread_samples) ? row.thread_samples : [],
  };
}

/** Görünen ad: ad + soyad, yoksa kullanıcı adı. */
export function supportUserName(
  row: Pick<SupportUserRow, 'first_name' | 'last_name' | 'username'>
): string {
  const full = [row.first_name, row.last_name]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(' ');
  return full || row.username || '—';
}

/** Migration uygulanmadıysa RPC yoktur; api.ts bunu tek bir cümleyle bildirir. */
export function isSupportUsersUnavailable(message: string | null): boolean {
  return Boolean(message && message.includes('henüz sunucuda hazır değil'));
}

export function useSupportUsers(params: {
  scope: SupportUserScope;
  search: string | null;
  offset: number;
  enabled: boolean;
}) {
  const { scope, search, offset, enabled } = params;
  const query = useAdminQuery(
    useCallback(
      async () => {
        const rows = await adminRpc<SupportUserRow[] | null>('admin_support_users', {
          p_scope: scope,
          p_search: search,
          p_limit: USERS_LIMIT,
          p_offset: offset,
        });
        return (rows ?? []).map(mapRow);
      },
      [scope, search, offset]
    ),
    enabled
  );
  return query;
}
