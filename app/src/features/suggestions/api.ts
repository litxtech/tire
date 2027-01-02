import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

/**
 * "Sigo önerileri" kartı: sunucunun karşı cinsten seçtiği, son 7 günde etkin
 * ve henüz sohbeti olmayan kişi. Cinsiyet, yaş, engel ve dikkat edilen diğer
 * kurallar `get_friend_suggestions` içinde uygulanır; istemci yalnız gösterir.
 * Karttaki arama düğmesi `pricePerMinute` ile dakika ücretini gösterir.
 */
export interface FriendSuggestion {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  /**
   * Profildeki ham cinsiyet (profiles.gender). Arama düğmesinin aranabilirlik
   * kuralı (kadın/trans/gay ve aynı cinsiyet yasağı) bu değeri olduğu gibi
   * görür; rozet rengi `resolveBadgeGender` ile sıkıştırılır.
   */
  gender: string | null;
  identityVerified: boolean;
  /** Dakika başına coin ücreti (profiles.price_per_minute). */
  pricePerMinute: number;
  isOnline: boolean;
  lastSeenAt: string | null;
  /** Karşı taraf da bu kullanıcıyı son 14 günde görüp geçmediyse true. */
  mutual: boolean;
  /** Yalnız yönetici görünümünde dolar: bu yükleyen avatarı şeritten gizlendi mi? */
  isHidden: boolean;
}

interface RawFriendSuggestion {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: string | null;
  identity_verified: boolean | null;
  price_per_minute: number | null;
  is_online: boolean | null;
  last_seen_at: string | null;
  mutual: boolean | null;
  is_hidden?: boolean | null;
}

function parsePricePerMinute(value: unknown): number {
  const price = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(price) && price > 0 ? Math.round(price) : 0;
}

function parseSuggestion(raw: RawFriendSuggestion): FriendSuggestion {
  const gender =
    typeof raw.gender === 'string' && raw.gender.trim() !== ''
      ? raw.gender.trim().toLowerCase()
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
    pricePerMinute: parsePricePerMinute(raw.price_per_minute),
    isOnline: raw.is_online === true,
    lastSeenAt: raw.last_seen_at,
    mutual: raw.mutual === true,
    isHidden: raw.is_hidden === true,
  };
}

/**
 * Öneri listesi. Sunucu dönen adayları "sunuldu" olarak işaretler; sonraki
 * çağrıda sıra hiç gösterilmemiş / en eski gösterilen adaylara geçer.
 */
export async function fetchFriendSuggestions(limit = 5): Promise<FriendSuggestion[]> {
  const { data, error } = await supabase.rpc('get_friend_suggestions', { p_limit: limit });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawFriendSuggestion[]).map(parseSuggestion);
}

/**
 * "Sigo Yayıncılar" grubunun başındaki modern avatar şeridi: normalde yalnız
 * kadın yayıncılara döner. Oda yöneticisi / platform yöneticisi ise tüm erkek
 * yükleyen adaylarını (gizlenenler `isHidden` ile, listenin başında) görür ve
 * yönetir. Uygunluk ve yetki kuralları `publishers_room_suggestions` içindedir.
 */
export async function fetchPublisherRoomSuggestions(limit = 10): Promise<FriendSuggestion[]> {
  const { data, error } = await supabase.rpc('publishers_room_suggestions', { p_limit: limit });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawFriendSuggestion[]).map(parseSuggestion);
}

/**
 * Yönetici tek bir erkek yükleyen avatarını şeritten gizler / gizden çıkarır.
 * Sunucu güncel gizli kimlik listesini döner.
 */
export async function setPublisherSuggestionHidden(
  targetId: string,
  hidden: boolean
): Promise<string[]> {
  const { data, error } = await supabase.rpc('publishers_room_set_suggestion_hidden', {
    p_user_id: targetId,
    p_hidden: hidden,
  });
  if (error) throw toDataError(error, 'rooms.settingsFailed');
  const payload = (data ?? {}) as { hidden?: unknown };
  return Array.isArray(payload.hidden)
    ? payload.hidden.filter((value): value is string => typeof value === 'string')
    : [];
}

/** Yönetici tüm erkek yükleyen şeridini kapatır / yeniden açar. */
export async function setPublisherRoomSuggestionsEnabled(enabled: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc('publishers_room_set_suggestions_enabled', {
    p_enabled: enabled,
  });
  if (error) throw toDataError(error, 'rooms.settingsFailed');
  const payload = (data ?? {}) as { enabled?: unknown };
  return payload.enabled !== false;
}

/** "Geç": kişiyi 30 gün boyunca öneri listesinden çıkarır. */
export async function dismissFriendSuggestion(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('dismiss_friend_suggestion', { p_target: targetId });
  if (error) throw toDataError(error, 'errors.unknown');
}

/** Kart açıldığında / sohbet başlatıldığında tıklama işareti (analitik). */
export async function markFriendSuggestionClicked(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_friend_suggestion_clicked', { p_target: targetId });
  if (error) throw toDataError(error, 'errors.unknown');
}
