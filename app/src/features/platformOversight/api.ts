import { supabase } from '@/services/supabase';

/**
 * "Platform sahibi denetimde" modu istemcisi.
 *
 * Sunucu sözleşmesi `supabase/migrations/20270230770000_platform_owner_oversight.sql`:
 *   platform_oversight_state  → herkese açık durum (sahip + oda + üyelik)
 *   platform_oversight_join   → dokunan kullanıcıyı soru odasına katar
 * Yönetim tarafı (`admin_get/set_platform_owner_oversight`) admin ekranlarındadır.
 */

export interface OversightOwner {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  identityVerified: boolean;
  identityGender: string | null;
}

export interface OversightState {
  enabled: boolean;
  owner: OversightOwner | null;
  conversationId: string | null;
  /** Çağıran kişi soru odasının etkin üyesi mi? */
  joined: boolean;
  memberCount: number;
  startedAt: string | null;
}

export const EMPTY_OVERSIGHT_STATE: OversightState = {
  enabled: false,
  owner: null,
  conversationId: null,
  joined: false,
  memberCount: 0,
  startedAt: null,
};

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean ? clean : null;
}

export function oversightOwnerName(owner: Pick<OversightOwner, 'firstName' | 'lastName' | 'username'>): string {
  const full = [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  return owner.username ? `@${owner.username}` : '';
}

export function normalizeOversightState(raw: unknown): OversightState {
  if (!raw || typeof raw !== 'object') return EMPTY_OVERSIGHT_STATE;
  const row = raw as Record<string, unknown>;
  if (row.enabled !== true) return EMPTY_OVERSIGHT_STATE;
  const ownerRaw =
    row.owner && typeof row.owner === 'object' ? (row.owner as Record<string, unknown>) : null;
  const ownerId = text(ownerRaw?.id);
  if (!ownerRaw || !ownerId) return EMPTY_OVERSIGHT_STATE;
  const memberCount = Number(row.member_count);
  return {
    enabled: true,
    owner: {
      id: ownerId,
      username: text(ownerRaw.username) ?? '',
      firstName: text(ownerRaw.first_name),
      lastName: text(ownerRaw.last_name),
      avatarUrl: text(ownerRaw.avatar_url),
      identityVerified: ownerRaw.identity_verified === true,
      identityGender: text(ownerRaw.identity_gender),
    },
    conversationId: text(row.conversation_id),
    joined: row.joined === true,
    memberCount: Number.isFinite(memberCount) && memberCount > 0 ? Math.floor(memberCount) : 0,
    startedAt: text(row.started_at),
  };
}

export async function fetchOversightState(): Promise<OversightState> {
  const { data, error } = await supabase.rpc('platform_oversight_state');
  if (error) throw new Error(error.message);
  return normalizeOversightState(data);
}

/** Odaya katılır (idempotent) ve oda kimliğini döner. */
export async function joinOversightRoom(): Promise<string> {
  const { data, error } = await supabase.rpc('platform_oversight_join');
  if (error) throw new Error(error.message);
  const row = (data ?? {}) as Record<string, unknown>;
  const conversationId = text(row.conversation_id);
  if (!conversationId) throw new Error('oversight_disabled');
  return conversationId;
}
