import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/services/supabase';
import { publishMyAvatar, publishMyCharacter } from '@/features/profile/avatarStore';
import { patchMyProfileCache } from '@/features/profile/myProfileCache';
import { patchPublicProfileCache } from '@/features/profile/publicProfileCache';
import type { MyProfile } from '@/features/profile/types';
import { saveAvatarCharacter } from './api';
import {
  autoDressedCharacter,
  characterGenderFor,
  isCharacterPortraitKey,
  newAccountCharacter,
  parseAvatarCharacter,
} from './catalog';
import { storeCharacterPortraitIfEmpty } from './save';
import type { AvatarCharacterConfig } from './types';

/**
 * Bu tarihten sonra oluşturulan hesaplar (ve kayıt ekranından işaretlenenler)
 * "yeni hesap" sayılır: karakterleri atlet/şort temel görünümüyle başlar ve
 * profilde "Beni giydir" çağrısı görünür.
 */
const NEW_ACCOUNT_SINCE_MS = Date.UTC(2026, 11, 28, 0, 0, 0);
const PENDING_PREFIX = 'sigo.character.newAccount.v1.';

interface CharacterProfileRow {
  avatar_url: string | null;
  avatar_key: string | null;
  avatar_character: unknown;
  gender: string | null;
  identity_gender: string | null;
  created_at: string | null;
}

export interface AutoCharacterResult {
  character: AvatarCharacterConfig;
  avatarUrl: string | null;
  avatarKey: string | null;
}

const inFlight = new Map<string, Promise<AutoCharacterResult | null>>();

function pendingKey(userId: string): string {
  return `${PENDING_PREFIX}${userId}`;
}

/**
 * E-posta kaydı tamamlanırken çağrılır: ilk profil açılışında bu hesabın
 * yeni hesap temel görünümüyle (atlet/şort) başlaması kesinleşir. E-posta
 * doğrulaması bekleniyorsa işaret doğrulamadan sonra ilk açılışta tüketilir.
 */
export async function markPendingNewAccountCharacter(
  userId: string | null | undefined
): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.setItem(pendingKey(userId), '1');
  } catch {
    // Depolama yoksa oluşturulma tarihi eşiği yeni hesabı zaten yakalar.
  }
}

async function consumePendingNewAccount(userId: string): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(pendingKey(userId));
    if (!value) return false;
    await AsyncStorage.removeItem(pendingKey(userId));
    return true;
  } catch {
    return false;
  }
}

async function readRow(userId: string): Promise<CharacterProfileRow | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('avatar_url, avatar_key, avatar_character, gender, identity_gender, created_at')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as CharacterProfileRow;
}

function asPortraitCharacter(config: AvatarCharacterConfig): AvatarCharacterConfig {
  const next: AvatarCharacterConfig = { ...config, characterPortrait: true };
  delete next.keepPhoto;
  return next;
}

function asPhotoCharacter(config: AvatarCharacterConfig): AvatarCharacterConfig {
  const next: AvatarCharacterConfig = { ...config, keepPhoto: true };
  delete next.characterPortrait;
  return next;
}

function sameCharacterFlags(a: AvatarCharacterConfig, b: AvatarCharacterConfig): boolean {
  return a.keepPhoto === b.keepPhoto && a.characterPortrait === b.characterPortrait;
}

function publishCharacterResult(
  userId: string,
  result: AutoCharacterResult,
  treatMissingAvatarAsNoop: boolean
): void {
  publishMyCharacter(userId, result.character);
  if (!treatMissingAvatarAsNoop || result.avatarUrl) {
    publishMyAvatar(userId, result.avatarUrl);
  }
  const myPatch: Partial<MyProfile> = { avatarCharacter: result.character };
  if (result.avatarUrl) myPatch.avatarUrl = result.avatarUrl;
  if (result.avatarKey) myPatch.avatarKey = result.avatarKey;
  patchMyProfileCache(userId, myPatch);
  const publicPatch: Partial<MyProfile> = { avatarCharacter: result.character };
  if (result.avatarUrl) publicPatch.avatarUrl = result.avatarUrl;
  patchPublicProfileCache(userId, publicPatch);
}

async function runEnsureMyCharacterProfile(
  userId: string,
  options?: { newAccount?: boolean }
): Promise<AutoCharacterResult | null> {
  if (!userId) return null;
  let row = await readRow(userId);
  if (!row) return null;

  let character = parseAvatarCharacter(row.avatar_character);
  if (!character) {
    const pending = await consumePendingNewAccount(userId);
    const createdMs = row.created_at ? Date.parse(row.created_at) : NaN;
    const isNew =
      options?.newAccount === true ||
      pending ||
      (Number.isFinite(createdMs) && createdMs >= NEW_ACCOUNT_SINCE_MS);
    const gender = characterGenderFor(row.gender, row.identity_gender);
    const base = isNew ? newAccountCharacter(gender) : autoDressedCharacter(gender, userId);
    const hasAvatar = Boolean(row.avatar_url?.trim());
    const initial = hasAvatar ? asPhotoCharacter(base) : asPortraitCharacter(base);

    // Koşullu yazım: eşzamanlı başka bir istek karakteri oluşturduysa ezilmez.
    const { data: updated, error } = await supabase
      .from('profiles')
      .update({ avatar_character: initial })
      .eq('id', userId)
      .is('avatar_character', null)
      .select('avatar_character')
      .maybeSingle();
    if (error) return null;
    if (updated) {
      const parsed = parseAvatarCharacter(
        (updated as { avatar_character?: unknown }).avatar_character
      );
      character = parsed ?? initial;
    } else {
      const fresh = await readRow(userId);
      if (!fresh) return null;
      row = fresh;
      character = parseAvatarCharacter(row.avatar_character);
      if (!character) return null;
    }
  }

  let avatarUrl = row.avatar_url?.trim() ? row.avatar_url : null;
  let avatarKey = row.avatar_key;
  let dirty = false;
  const hasAvatar = Boolean(avatarUrl);
  const portraitKey = isCharacterPortraitKey(avatarKey);

  if (hasAvatar) {
    // Avatar dolu: uygulamanın ürettiği portre işareti taşımıyorsa kullanıcı
    // fotoğrafıdır ve her koşulda korunur. Eski kayıtlarda işaret yoksa da
    // güvenli taraf seçilir: fotoğraf kabul edilir, karakter avatarı ezmez.
    if (portraitKey) {
      if (character.keepPhoto === true || character.characterPortrait !== true) {
        character = asPortraitCharacter(character);
        dirty = true;
      }
    } else if (character.characterPortrait === true || character.keepPhoto !== true) {
      character = asPhotoCharacter(character);
      dirty = true;
    }
  } else {
    if (character.keepPhoto === true || character.characterPortrait !== true) {
      character = asPortraitCharacter(character);
      dirty = true;
    }
  }

  if (dirty) {
    try {
      await saveAvatarCharacter(userId, character);
    } catch {
      return null;
    }
  }

  if (!hasAvatar) {
    const stored = await storeCharacterPortraitIfEmpty(userId, character, avatarKey);
    if (stored) {
      avatarUrl = stored.url;
      avatarKey = stored.key;
    } else {
      // Koşullu yazım başarısız olabilir: bu sırada kullanıcı fotoğraf
      // yüklediyse satırı tazele ve fotoğrafı korumaya al.
      const fresh = await readRow(userId);
      if (fresh) {
        row = fresh;
        avatarUrl = row.avatar_url?.trim() ? row.avatar_url : null;
        avatarKey = row.avatar_key;
        if (avatarUrl && !isCharacterPortraitKey(avatarKey)) {
          const protectedCharacter = asPhotoCharacter(character);
          if (!sameCharacterFlags(character, protectedCharacter)) {
            character = protectedCharacter;
            try {
              await saveAvatarCharacter(userId, character);
            } catch {
              // Fotoğraf zaten yüklü ve portre işareti taşımıyor; korunur.
            }
          }
        }
      }
    }
  }

  const result: AutoCharacterResult = { character, avatarUrl, avatarKey };
  publishCharacterResult(userId, result, false);
  return result;
}

/**
 * Profil açıldığında çağrılır:
 * - Karakteri olmayan mevcut hesaplara cinsiyetine uygun otomatik kombin yazar.
 * - Yeni hesaplara atlet/şort temel görünümünü yazar ("Beni giydir").
 * - Profil resmi boşsa karakter portresini daire avatara yazar.
 * - Kullanıcı fotoğrafı varsa asla değiştirmez; karakteri fotoğraf korumalı
 *   olarak işaretler.
 * Aynı kullanıcı için eşzamanlı çağrılar tek istekte birleşir.
 */
export function ensureMyCharacterProfile(
  userId: string | null | undefined,
  options?: { newAccount?: boolean }
): Promise<AutoCharacterResult | null> {
  const id = userId?.trim();
  if (!id) return Promise.resolve(null);
  const existing = inFlight.get(id);
  if (existing) return existing;
  const request = runEnsureMyCharacterProfile(id, options)
    .catch(() => null)
    .finally(() => {
      if (inFlight.get(id) === request) inFlight.delete(id);
    });
  inFlight.set(id, request);
  return request;
}

/**
 * Kullanıcı kendi profil fotoğrafını yüklerken çağrılır: varsa karakter
 * kaydına `keepPhoto` işaretini önceden yazar, böylece fotoğraf hiçbir
 * karakter düzenlemesinde veya otomatik portre yenilemesinde kaldırılmaz.
 */
export async function keepCharacterPhoto(
  userId: string | null | undefined
): Promise<AvatarCharacterConfig | null> {
  const id = userId?.trim();
  if (!id) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('avatar_character')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return null;
  const existing = parseAvatarCharacter(
    (data as { avatar_character?: unknown }).avatar_character
  );
  if (!existing) return null;
  if (existing.keepPhoto === true && existing.characterPortrait !== true) return existing;
  const next = asPhotoCharacter(existing);
  try {
    await saveAvatarCharacter(id, next);
  } catch {
    return null;
  }
  publishMyCharacter(id, next);
  patchMyProfileCache(id, { avatarCharacter: next });
  patchPublicProfileCache(id, { avatarCharacter: next });
  return next;
}
