import type { MessageContact } from '@/features/messages/contacts';
import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

/**
 * Kayıt sonrası "sohbete başla" teşviği. Sunucu tek turda hesap yaşını,
 * kullanıcının kendi gönderdiği mesaj olup olmadığını ve çevrimiçi öncelikli
 * önerilen kişileri döner; istemci hiçbir eleme yapmaz.
 */
export interface StartChatNudge {
  accountAgeDays: number;
  hasSent: boolean;
  candidates: MessageContact[];
}

interface RawCandidate {
  id: string;
  username: string;
  first_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  identity_verified: boolean | null;
  is_online: boolean | null;
  last_seen_at: string | null;
}

interface RawNudge {
  account_age_days?: number | null;
  has_sent?: boolean | null;
  candidates?: RawCandidate[] | null;
}

function parseCandidate(raw: RawCandidate): MessageContact {
  return {
    id: raw.id,
    username: raw.username,
    firstName: raw.first_name,
    lastName: null,
    avatarUrl: raw.avatar_url,
    countryCode: raw.country_code,
    gender: null,
    identityVerified: raw.identity_verified === true,
    isOnline: raw.is_online === true,
    lastSeenAt: raw.last_seen_at,
    hasConversation: false,
  };
}

export async function fetchStartChatNudge(limit = 4): Promise<StartChatNudge> {
  const { data, error } = await supabase.rpc('onboarding_start_chat_nudge', {
    p_limit: Math.min(Math.max(limit, 1), 10),
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = (data ?? null) as RawNudge | null;
  return {
    accountAgeDays: typeof raw?.account_age_days === 'number' ? raw.account_age_days : 0,
    hasSent: raw?.has_sent === true,
    candidates: (raw?.candidates ?? []).map(parseCandidate),
  };
}
