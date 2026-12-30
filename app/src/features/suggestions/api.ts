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
  gender: 'female' | 'male' | 'other' | null;
  identityVerified: boolean;
  /** Dakika başına coin ücreti (profiles.price_per_minute). */
  pricePerMinute: number;
  isOnline: boolean;
  lastSeenAt: string | null;
  /** Karşı taraf da bu kullanıcıyı son 14 günde görüp geçmediyse true. */
  mutual: boolean;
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
}

function parsePricePerMinute(value: unknown): number {
  const price = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(price) && price > 0 ? Math.round(price) : 0;
}

function parseSuggestion(raw: RawFriendSuggestion): FriendSuggestion {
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
    pricePerMinute: parsePricePerMinute(raw.price_per_minute),
    isOnline: raw.is_online === true,
    lastSeenAt: raw.last_seen_at,
    mutual: raw.mutual === true,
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
 * "Sigo Yayıncılar" grubunun başındaki öneri şeridi: yalnız kadın yayıncılara
 * döner. Sunucu son 30 günde coin yükleyen, gönderi veya story yükleyen
 * erkekleri önce yükleyenlere göre sıralar; uygunluk ve yetki kuralları
 * `publishers_room_suggestions` içindedir. Öneriler burada "sunuldu"
 * işaretlenmez, her açılışta aynı sırayla gelir.
 */
export async function fetchPublisherRoomSuggestions(limit = 8): Promise<FriendSuggestion[]> {
  const { data, error } = await supabase.rpc('publishers_room_suggestions', { p_limit: limit });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawFriendSuggestion[]).map(parseSuggestion);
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
