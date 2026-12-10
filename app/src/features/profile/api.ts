import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { isAppLanguage } from '@/i18n/languages';
import { supabase } from '@/services/supabase';
import type { AppLanguage, MyProfile, PublicProfile, ProfileUpdateInput } from './types';

const PUBLIC_COLUMNS = 'id, username, first_name, last_name, bio, avatar_url, country_code, price_per_minute, created_at';

interface PublicProfileRow {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  price_per_minute: number;
  created_at: string;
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
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    countryCode: row.country_code,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
  };
}

export async function fetchMyProfile(): Promise<MyProfile> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new DataError('errors.sessionRequired');

  const [profileRes, privateRes, verificationRes] = await Promise.all([
    supabase.from('profiles').select(`${PUBLIC_COLUMNS}, avatar_key, discoverable`).eq('id', user.id).single(),
    supabase.from('profiles_private').select('*').eq('user_id', user.id).single(),
    supabase.from('age_verifications').select('status').eq('user_id', user.id).maybeSingle(),
  ]);

  if (profileRes.error) throw toDataError(profileRes.error, 'errors.loadFailed');
  if (privateRes.error) throw toDataError(privateRes.error, 'errors.loadFailed');
  if (verificationRes.error) throw toDataError(verificationRes.error, 'errors.loadFailed');

  const profile = profileRes.data as PublicProfileRow & { avatar_key: string | null; discoverable: boolean };
  const priv = privateRes.data as PrivateProfileRow;

  return {
    ...mapPublicProfile(profile),
    avatarKey: profile.avatar_key,
    discoverable: profile.discoverable,
    birthDate: priv.birth_date,
    language: priv.language,
    role: priv.role,
    status: priv.status,
    showLastSeen: priv.show_last_seen,
    verificationStatus: (verificationRes.data as VerificationRow | null)?.status ?? 'declared',
    updatedAt: priv.updated_at,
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

export async function updateMyProfile(userId: string, input: ProfileUpdateInput): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      username: input.username.trim().toLowerCase(),
      first_name: input.firstName?.trim() || null,
      last_name: input.lastName?.trim() || null,
      bio: input.bio?.trim() || null,
      country_code: input.countryCode.toUpperCase(),
      price_per_minute: input.pricePerMinute,
      discoverable: input.discoverable,
    })
    .eq('id', userId);
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function updateCountry(userId: string, countryCode: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ country_code: countryCode.toUpperCase() })
    .eq('id', userId);
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function updatePrivacy(userId: string, showLastSeen: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles_private')
    .update({ show_last_seen: showLastSeen })
    .eq('user_id', userId);
  if (error) throw toDataError(error, 'errors.saveFailed');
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
  if (error) throw toDataError(error, 'errors.uploadFailed');
}

/** R2'den eski avatarı siler (Worker yalnızca kullanıcının kendi klasörünü silmeye izin verir). */
export async function deleteAvatarObject(key: string): Promise<void> {
  await mediaApiFetch<{ deleted: string }>(`/file?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
}
