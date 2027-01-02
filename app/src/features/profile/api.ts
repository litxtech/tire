import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { isAppLanguage } from '@/i18n/languages';
import { syncPreferredCountryFromProfile } from '@/features/localization/countryPreference';
import { supabase } from '@/services/supabase';
import { parseAvatarCharacter } from '@/features/avatarBuilder/catalog';
import { publishMyAvatar } from './avatarStore';
import type {
  AppLanguage,
  MyProfile,
  ProfileStats,
  ProfileViewer,
  PublicProfile,
  ProfileUpdateInput,
} from './types';

const PUBLIC_COLUMNS = 'id, public_id, username, first_name, last_name, bio, avatar_url, avatar_key, avatar_character, cover_companion_hidden, country_code, gender, identity_verified, identity_gender, price_per_minute, created_at, rich_badge_expires_at, rich_badge_hidden, is_publisher';

/**
 * Oturum bu ekranlarda yerel olarak doğrulanmış olur; RLS reddi (42501) yanlışlıkla
 * "giriş yapmalısın" olarak gösterilmesin diye gerçek hata anahtarına geri döner.
 */
function profileError(error: unknown, fallback: TranslationKey): DataError {
  const mapped = toDataError(error, fallback);
  if (mapped.messageKey === 'errors.sessionRequired') {
    return new DataError(fallback, mapped.code, error);
  }
  return mapped;
}

interface PublicProfileRow {
  id: string;
  public_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  avatar_key?: string | null;
  country_code: string | null;
  gender: MyProfile['gender'];
  identity_verified?: boolean | null;
  identity_gender?: string | null;
  price_per_minute: number;
  created_at: string;
  rich_badge_expires_at?: string | null;
  rich_badge_hidden?: boolean | null;
  is_publisher?: boolean | null;
  avatar_character?: unknown;
  cover_companion_hidden?: boolean | null;
}

export function isRichBadgeActive(
  expiresAt: string | null | undefined,
  hidden: boolean | null | undefined
): boolean {
  if (hidden || !expiresAt) return false;
  const expiry = new Date(expiresAt).getTime();
  return Number.isFinite(expiry) && expiry > Date.now();
}

interface PrivateProfileRow {
  user_id: string;
  birth_date: string;
  language: AppLanguage;
  role: MyProfile['role'];
  status: MyProfile['status'];
  show_last_seen: boolean;
  updated_at: string;
}

interface VerificationRow {
  status: MyProfile['verificationStatus'];
}

export function mapPublicProfile(row: PublicProfileRow): PublicProfile {
  return {
    id: row.id,
    publicId: row.public_id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    avatarKey: row.avatar_key ?? null,
    countryCode: row.country_code,
    gender: row.gender,
    identityVerified: row.identity_verified === true,
    identityGender:
      row.identity_gender === 'male' || row.identity_gender === 'female'
        ? row.identity_gender
        : null,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
    isRich: isRichBadgeActive(row.rich_badge_expires_at, row.rich_badge_hidden),
    isPublisher: row.is_publisher === true,
    avatarCharacter: parseAvatarCharacter(row.avatar_character),
    coverCompanionHidden: row.cover_companion_hidden === true,
  };
}

/**
 * `userId` verilirse oturum okuması atlanır; uygulama katmanında oturum açmış
 * kullanıcı zaten doğrulanmıştır. Bu, geçici `getSession` boş dönüşlerinin
 * yanlışlıkla "giriş yapmalısın" hatasına dönüşmesini engeller.
 */
export async function fetchMyProfile(userId?: string): Promise<MyProfile> {
  let id = userId?.trim() || null;
  if (!id) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    id = session?.user?.id ?? null;
  }
  if (!id) throw new DataError('errors.sessionRequired');

  const [profileRes, privateRes, verificationRes] = await Promise.all([
    supabase.from('profiles').select(`${PUBLIC_COLUMNS}, discoverable`).eq('id', id).single(),
    supabase
      .from('profiles_private')
      .select('user_id, birth_date, language, role, status, show_last_seen, updated_at')
      .eq('user_id', id)
      .single(),
    supabase.from('age_verifications').select('status').eq('user_id', id).maybeSingle(),
  ]);

  if (profileRes.error) throw profileError(profileRes.error, 'errors.loadFailed');
  if (privateRes.error) throw profileError(privateRes.error, 'errors.loadFailed');
  if (verificationRes.error) throw profileError(verificationRes.error, 'errors.loadFailed');

  const profile = profileRes.data as PublicProfileRow & { discoverable: boolean };
  const priv = privateRes.data as PrivateProfileRow;
  if (profile.country_code) {
    void syncPreferredCountryFromProfile(profile.country_code).catch(() => undefined);
  }

  return {
    ...mapPublicProfile(profile),
    avatarKey: profile.avatar_key ?? null,
    discoverable: profile.discoverable,
    richBadgeExpiresAt: profile.rich_badge_expires_at ?? null,
    richBadgeActive: isRichBadgeActive(profile.rich_badge_expires_at, false),
    richBadgeHidden: Boolean(profile.rich_badge_hidden),
    birthDate: priv.birth_date,
    language: priv.language,
    role: priv.role,
    status: priv.status,
    showLastSeen: priv.show_last_seen,
    verificationStatus: (verificationRes.data as VerificationRow | null)?.status ?? 'declared',
    updatedAt: priv.updated_at,
  };
}

export interface RichBadgeState {
  hidden: boolean;
  active: boolean;
  expiresAt: string | null;
}

/** Zengin etiketini kullanıcı için açar/kapatır; süre ve hak sunucuda korunur. */
export async function setRichBadgeHidden(hidden: boolean): Promise<RichBadgeState> {
  const { data, error } = await supabase.rpc('set_rich_badge_hidden', { p_hidden: hidden });
  if (error) throw profileError(error, 'errors.saveFailed');
  const raw = (data ?? {}) as { hidden?: boolean; active?: boolean; expires_at?: string | null };
  return {
    hidden: Boolean(raw.hidden),
    active: Boolean(raw.active),
    expiresAt: raw.expires_at ?? null,
  };
}

/** Kapakta yanında duran karakteri gizler/gösterir; ilişkiler ve dostluk değişmez. */
export async function setCoverCompanionHidden(hidden: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc('set_cover_companion_hidden', { p_hidden: hidden });
  if (error) throw profileError(error, 'errors.saveFailed');
  return data === true;
}

/** Oturumdaki kullanıcının Zengin etiketi süresi ve gizlilik durumunu getirir. */
export async function fetchRichBadgeState(): Promise<RichBadgeState | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const id = session?.user?.id ?? null;
  if (!id) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('rich_badge_expires_at, rich_badge_hidden')
    .eq('id', id)
    .single();
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = (data ?? {}) as { rich_badge_expires_at?: string | null; rich_badge_hidden?: boolean | null };
  return {
    hidden: Boolean(row.rich_badge_hidden),
    active: isRichBadgeActive(row.rich_badge_expires_at, false),
    expiresAt: row.rich_badge_expires_at ?? null,
  };
}

export async function fetchPublicProfile(username: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_COLUMNS)
    .eq('username', username.trim().toLowerCase())
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  return data ? mapPublicProfile(data as PublicProfileRow) : null;
}

export async function fetchPublicProfileById(id: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  return data ? mapPublicProfile(data as PublicProfileRow) : null;
}

/**
 * Kart ızgaraları için yazar bilgisi: ülke bayrağı ve dakika ücreti tek sorguda
 * gelir. RLS gizli/bloklu hesapları kendisi eler; eksik kalan yazarlar için
 * çağıran taraf gönderi ülkesine düşer.
 */
export async function fetchPublicProfilesByIds(ids: string[]): Promise<Map<string, PublicProfile>> {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
  const out = new Map<string, PublicProfile>();
  if (unique.length === 0) return out;
  const { data, error } = await supabase.from('profiles').select(PUBLIC_COLUMNS).in('id', unique);
  if (error) throw toDataError(error, 'errors.loadFailed');
  for (const row of (data ?? []) as PublicProfileRow[]) {
    out.set(row.id, mapPublicProfile(row));
  }
  return out;
}

export async function fetchProfileGender(userId: string): Promise<MyProfile['gender']> {
  const { data, error } = await supabase
    .from('profiles')
    .select('gender')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data as { gender: MyProfile['gender'] } | null)?.gender ?? null);
}

export async function fetchProfileStats(userId: string): Promise<ProfileStats> {  const { data, error } = await supabase.rpc('get_profile_stats', { p_user_id: userId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = (data ?? null) as { views?: number | string; calls?: number | string } | null;
  return {
    views: Number(row?.views ?? 0),
    calls: Number(row?.calls ?? 0),
  };
}

export async function fetchProfileViewers(limit = 50): Promise<ProfileViewer[]> {
  const { data, error } = await supabase.rpc('profile_viewers', { p_limit: limit });
  if (error) throw toDataError(error, 'friends.errors.load');
  const raw = (data ?? {}) as {
    items?: {
      user_id?: string;
      username?: string;
      avatar_url?: string | null;
      viewed_at?: string | null;
    }[];
  };
  if (!Array.isArray(raw.items)) return [];
  return raw.items
    .map((item) => ({
      userId: item.user_id ?? '',
      username: item.username ?? '',
      avatarUrl: item.avatar_url ?? null,
      viewedAt: item.viewed_at ?? null,
    }))
    .filter((item) => item.userId && item.username);
}

export async function updateMyProfile(userId: string, input: ProfileUpdateInput): Promise<void> {
  // Güncellenen satır geri okunur: RLS/kolon yetkisi ya da kayıt bulunamadığı
  // için 0 satır etkilenirse sessizce "kaydedildi" denmesin (ör. kullanıcı adı
  // değişmez ama ekran yeni adı gösteriyor sanılır).
  const { data, error } = await supabase
    .from('profiles')
    .update({
      username: input.username.trim().toLowerCase(),
      first_name: input.firstName?.trim() || null,
      last_name: input.lastName?.trim() || null,
      bio: input.bio?.trim() || null,
      country_code: input.countryCode.toUpperCase(),
      gender: input.gender,
      price_per_minute: input.pricePerMinute,
      discoverable: input.discoverable,
    })
    .eq('id', userId)
    .select('id');
  if (error) throw profileError(error, 'errors.saveFailed');
  if (!Array.isArray(data) || data.length === 0) {
    throw new DataError('errors.saveFailed');
  }
}

/** Yalnızca cinsiyet alanını günceller; cinsiyet kartındaki hızlı seçim için. */
export async function updateProfileGender(
  userId: string,
  gender: NonNullable<MyProfile['gender']>
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ gender })
    .eq('id', userId);
  if (error) throw profileError(error, 'errors.saveFailed');
}

export async function updateCountry(userId: string, countryCode: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ country_code: countryCode.toUpperCase() })
    .eq('id', userId);
  if (error) throw profileError(error, 'errors.saveFailed');
}

export async function updatePrivacy(userId: string, showLastSeen: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles_private')
    .update({ show_last_seen: showLastSeen })
    .eq('user_id', userId);
  if (error) throw profileError(error, 'errors.saveFailed');
}

/** Doğum tarihi yalnızca sunucudaki RPC üzerinden güncellenir (18+ kuralı sunucuda da denetlenir). */
export async function updateMyBirthDate(birthDate: string): Promise<void> {
  const { error } = await supabase.rpc('update_my_birth_date', { p_birth_date: birthDate });
  if (error) {
    const message = (error.message ?? '').toLowerCase();
    if (message.includes('underage')) {
      throw new DataError('validation.underage', error.code ?? undefined, error);
    }
    if (message.includes('birth_date')) {
      throw new DataError('validation.birthDate', error.code ?? undefined, error);
    }
    throw profileError(error, 'errors.saveFailed');
  }
}

export async function fetchAccountLanguage(userId: string): Promise<AppLanguage | null> {
  const { data, error } = await supabase
    .from('profiles_private')
    .select('language')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  const language = (data as { language?: string } | null)?.language;
  return isAppLanguage(language) ? language : null;
}

export async function updateLanguage(userId: string, language: AppLanguage): Promise<void> {
  const { error } = await supabase
    .from('profiles_private')
    .update({ language })
    .eq('user_id', userId);
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function updateAvatar(
  userId: string,
  avatarUrl: string | null,
  avatarKey: string | null
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, avatar_key: avatarKey })
    .eq('id', userId);
  if (error) throw profileError(error, 'errors.uploadFailed');
  publishMyAvatar(userId, avatarUrl);
}

/**
 * Avatarı yalnızca hâlâ `previousAvatarUrl` ise günceller. Kullanıcı bu sırada
 * kendi fotoğrafını yüklemişse koşul boş döner ve fotoğraf ezilmez.
 */
export async function updateAvatarIfUnchanged(
  userId: string,
  avatarUrl: string,
  avatarKey: string,
  previousAvatarUrl: string | null | undefined
): Promise<boolean> {
  const previous = previousAvatarUrl?.trim() ?? '';
  let query = supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, avatar_key: avatarKey })
    .eq('id', userId);
  if (previous && previousAvatarUrl) query = query.eq('avatar_url', previousAvatarUrl);
  else query = query.or('avatar_url.is.null,avatar_url.eq.');
  const { data, error } = await query.select('id').maybeSingle();
  if (error || !data) return false;
  publishMyAvatar(userId, avatarUrl);
  return true;
}

/** Avatar boşsa karakter portresini yazar; doluysa (kullanıcı fotoğrafı) dokunmaz. */
export function updateAvatarIfEmpty(
  userId: string,
  avatarUrl: string,
  avatarKey: string
): Promise<boolean> {
  return updateAvatarIfUnchanged(userId, avatarUrl, avatarKey, null);
}

/** R2'den eski avatarı siler (Worker yalnızca kullanıcının kendi klasörünü silmeye izin verir). */
export async function deleteAvatarObject(key: string): Promise<void> {
  await mediaApiFetch<{ deleted: string }>(`/file?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
}
