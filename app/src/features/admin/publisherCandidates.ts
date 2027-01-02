import { adminRpc } from '@/features/admin/api';

/**
 * Sunucu tarafındaki `admin_publisher_suggestions` satırı: yayıncı olmayan,
 * askıda olmayan hesaplar arasından toplam kazancı en yüksekler (azalan sıra).
 */
export interface PublisherCandidateRow {
  user_id: string;
  username: string | null;
  name: string | null;
  avatar: string | null;
  avatar_url?: string | null;
  gender: string | null;
  country: string | null;
  country_code: string | null;
  public_id: string | null;
  coins: number | null;
  usd: number | null;
  entries: number | null;
  last_at: string | null;
  rank: number | null;
  is_publisher: boolean | null;
}

export function fetchPublisherCandidates(
  limit = 12
): Promise<{ rows: PublisherCandidateRow[] }> {
  return adminRpc<{ rows: PublisherCandidateRow[] }>('admin_publisher_suggestions', {
    p_limit: limit,
  });
}
