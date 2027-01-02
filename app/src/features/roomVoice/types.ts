import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';

/**
 * Grup sesli sohbeti (oda sesli salonu) veri tipleri.
 *
 * Tek doğruluk kaynağı `public.room_voice_participants` tablosu ve
 * `room_voice_*` RPC'leridir; istemci yalnızca okur ve RPC çağırır.
 */

export interface RoomVoiceParticipant {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  /** Profil karakteri (koltukta oturan figür); yoksa avatar fotoğrafı kullanılır. */
  avatar_character: AvatarCharacterConfig | null;
  muted: boolean;
  /** Yönetici bu kişiyi susturdu mu? (kullanıcı mikrofonu açamaz) */
  muted_by_admin: boolean;
  /** Örnek (demo) katılımcı: gerçek ses bağlantısı yoktur, süresi dolmaz. */
  is_sample: boolean;
  is_me: boolean;
  joined_at: string;
  /** Kişi o an gerçekten konuşuyor mu (LiveKit ses algılama → sunucu bayrağı). */
  speaking: boolean;
  /** Koltukta oturuyor mu? (on_floor = seat_index dolu) */
  on_floor: boolean;
  /** Oturduğu konuşma koltuğu (0..15); dinleyiciyse null. */
  seat_index: number | null;
  /** Sıraya girdiği an (ISO); koltukta veya sırada değilse null. */
  queued_at: string | null;
}

/** Sesli odada izin verilen koltuk sayısı aralığı ve varsayılanı. */
export const ROOM_VOICE_MIN_SEAT_COUNT = 1;
export const ROOM_VOICE_MAX_SEAT_COUNT = 16;
export const ROOM_VOICE_DEFAULT_SEAT_COUNT = 16;

/** Payload içindeki çağıranın kendi profil özeti (katılmadan önce de avatar). */
export interface RoomVoiceViewer {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  avatar_character: AvatarCharacterConfig | null;
}

export interface RoomVoicePayload {
  conversation_id: string;
  /** Odanın o anki koltuk sayısı (yönetici azaltıp artırabilir). */
  seat_count: number;
  participants: RoomVoiceParticipant[];
  viewer: RoomVoiceViewer | null;
}

/** Worker'dan (`POST /rooms/voice-token`) dönen LiveKit oturum bilgisi. */
export interface RoomVoiceToken {
  token: string;
  url: string;
  identity: string;
  room: string;
}

/** Katılımcının görünen adı: "Ad Soyad", yoksa "@kullanıcıadı". */
export function roomVoiceDisplayName(
  participant: Pick<RoomVoiceParticipant, 'first_name' | 'last_name' | 'username'>
): string {
  const full = [participant.first_name, participant.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (full) return full;
  return participant.username ? `@${participant.username}` : 'Kullanıcı';
}

/** Katılımcı adının baş harfleri (avatar yoksa). */
export function roomVoiceInitials(
  participant: Pick<RoomVoiceParticipant, 'first_name' | 'last_name' | 'username'>
): string {
  const full = [participant.first_name, participant.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (full) {
    const parts = full.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return (participant.username ?? '').slice(0, 2).toUpperCase() || '?';
}
