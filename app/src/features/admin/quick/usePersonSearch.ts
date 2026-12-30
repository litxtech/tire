import { useCallback } from 'react';
import { suggestUsers } from '@/features/admin/command/api';
import type { SuggestRow } from '@/features/admin/command/types';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';

/**
 * Yönetim panelinin geniş kullanıcı araması.
 *
 * Sunucu tarafı `admin_user_suggest` tek sorguda şu alanlara bakar: ad soyad,
 * kullanıcı adı, e-posta, hesap UUID'si (tam veya parça) ve hesap numarası
 * (`public_id`). Silinmiş hesap arşivleri de geldiği için yönetici "bu hesap
 * vardı" diyerek tekrar arayabilir.
 */

/** Tam hesap kimliği: yazılır yazılmaz beklemeden kişi dosyası açılabilir. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Uygulamada kullanıcıya gösterilen 10 haneli hesap numarası. */
const PUBLIC_ID_PATTERN = /^[0-9]{6,12}$/;

export interface PersonSearchResult {
  rows: SuggestRow[];
  loading: boolean;
  error: string | null;
  /** Boşlukları atılmış, en az bir karakterlik sorgu. */
  term: string;
  /** Sorgu tam bir UUID ise o kimlik; değilse null. */
  directUuid: string | null;
  /** Sorgu tamamen rakamsa hesap numarası adayı. */
  numericTerm: string | null;
  /** En az bir karakter girildi mi? (sonuç kutusunun görünürlüğü) */
  active: boolean;
}

export function usePersonSearch(
  rawQuery: string,
  options: { limit?: number; enabled?: boolean } = {}
): PersonSearchResult {
  const term = rawQuery.trim();
  const enabled = (options.enabled ?? true) && term.length >= 1;
  const limit = options.limit ?? 8;
  const debounced = useDebouncedValue(term, 220);
  const active = enabled && debounced.length >= 1;

  const loader = useCallback(() => {
    if (!active) return Promise.resolve({ rows: [] as SuggestRow[] });
    return suggestUsers(debounced, limit);
  }, [active, debounced, limit]);

  const { data, loading, error } = useAdminQuery(loader, active);

  return {
    rows: active ? data?.rows ?? [] : [],
    loading: active && loading,
    error: active ? error : null,
    term,
    directUuid: UUID_PATTERN.test(term) ? term.toLowerCase() : null,
    numericTerm: PUBLIC_ID_PATTERN.test(term) ? term : null,
    active,
  };
}

/** Kişi satırının alt bilgi satırı: kod gibi değil, okunur tek satır üretir. */
export function personSubtitle(row: SuggestRow): string {
  if (row.deleted) return 'Silinmiş hesap arşivi';
  return [
    row.username ? `@${row.username}` : null,
    row.public_id ? `No ${row.public_id}` : null,
    row.country,
    row.coins ? `${row.coins.toLocaleString('tr-TR')} coin` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
