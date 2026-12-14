import { supabase } from '@/services/supabase';

export type IdentityGender = 'male' | 'female';

export interface IdentityBadge {
  verified: boolean;
  gender: IdentityGender | null;
}

interface IdentityRow {
  id: string;
  identity_verified: boolean | null;
  identity_gender: string | null;
  gender: string | null;
}

function toGender(...values: (string | null)[]): IdentityGender | null {
  for (const value of values) {
    if (value === 'male' || value === 'female') return value;
  }
  return null;
}

/**
 * Verilen kullanıcıların kimlik doğrulama durumunu tek sorguda getirir.
 * Tik yalnızca sunucudaki `identity_verified` alanından türetilir; istemci
 * hiçbir zaman kullanıcıyı doğrulanmış olarak işaretlemez.
 */
export async function fetchIdentityBadges(userIds: string[]): Promise<Map<string, IdentityBadge>> {
  const ids = [...new Set(userIds.filter(Boolean))].slice(0, 200);
  const result = new Map<string, IdentityBadge>();
  if (ids.length === 0) return result;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, identity_verified, identity_gender, gender')
    .in('id', ids);
  if (error || !data) return result;

  for (const row of data as IdentityRow[]) {
    result.set(row.id, {
      verified: row.identity_verified === true,
      gender: toGender(row.identity_gender, row.gender),
    });
  }
  return result;
}
