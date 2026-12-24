import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

/** "Yeni mesaj" ekranındaki kişi satırı; sunucu yalnızca herkese açık alanları döner. */
export interface MessageContact {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  gender: 'female' | 'male' | 'other' | null;
  identityVerified: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  hasConversation: boolean;
}

interface RawContact {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: string | null;
  identity_verified: boolean | null;
  is_online: boolean | null;
  last_seen_at: string | null;
  has_conversation: boolean | null;
}

function parseContact(raw: RawContact): MessageContact {
  const gender =
    raw.gender === 'female' || raw.gender === 'male' || raw.gender === 'other'
      ? raw.gender
      : null;
  return {
    id: raw.id,
    username: raw.username,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url,
    countryCode: raw.country_code,
    gender,
    identityVerified: raw.identity_verified === true,
    isOnline: raw.is_online === true,
    lastSeenAt: raw.last_seen_at,
    hasConversation: raw.has_conversation === true,
  };
}

export interface ContactSearchOptions {
  search?: string;
  femaleOnly?: boolean;
  excludeExisting?: boolean;
  limit?: number;
  offset?: number;
  /**
   * Gezinme sayfasında cinsiyetleri karıştırır: her turda önce karşı cins,
   * sonra cinsiyetini belirtmemiş, sonra aynı cinsiyet gelir. Açık aramada
   * etkisi yoktur (orada eşleşme sırası geçerli).
   */
  mixed?: boolean;
}

/**
 * Kişi arama/öneri RPC'si. Yetki, engel ve yaş kuralları sunucuda uygulanır;
 * istemci yalnızca görünen sonuçları süzer.
 */
export async function searchMessageContacts(
  options: ContactSearchOptions = {}
): Promise<MessageContact[]> {
  const search = options.search?.trim() ?? '';
  const { data, error } = await supabase.rpc('message_contacts', {
    p_search: search || null,
    p_female_only: options.femaleOnly ?? false,
    p_exclude_existing: options.excludeExisting ?? false,
    p_limit: options.limit ?? 20,
    p_offset: options.offset ?? 0,
    p_mixed: options.mixed ?? false,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawContact[]).map(parseContact);
}
