import { Asset } from 'expo-asset';
import type { ComponentRef, RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { deleteAvatarObject, updateAvatarIfEmpty, updateAvatarIfUnchanged } from '@/features/profile/api';
import { uploadDirect } from '@/features/media/uploadFile';
import { saveAvatarCharacter } from './api';
import { bundledCharacterPortrait, isCharacterPortraitKey } from './catalog';
import type { AvatarCharacterConfig } from './types';

type ViewRef = ComponentRef<typeof View> | null;

interface ViewShotModule {
  captureRef?: (
    ref: RefObject<ViewRef> | object,
    options?: { format?: 'jpg' | 'png'; quality?: number; result?: 'tmpfile' | 'base64' | 'data-uri' }
  ) => Promise<string>;
}

/**
 * view-shot isteğe bağlı yüklenir: eski bir derlemede yerel modül yoksa veya
 * web'de çalışıyorsak portre yakalanamaz; bu durumda paket içi hazır portre
 * görseli kullanılır.
 */
function loadViewShot(): ViewShotModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-view-shot') as
      | (ViewShotModule & { default?: ViewShotModule })
      | null;
    if (!mod) return null;
    if (typeof mod.captureRef === 'function') return mod;
    const fallback = mod.default ?? null;
    return fallback && typeof fallback.captureRef === 'function' ? fallback : null;
  } catch {
    return null;
  }
}

async function capturePortrait(ref: RefObject<ViewRef>): Promise<string | null> {
  const shot = loadViewShot();
  if (!shot?.captureRef) return null;
  if (!ref.current) return null;
  try {
    return await shot.captureRef(ref, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
  } catch {
    return null;
  }
}

/**
 * Paket içindeki hazır daire portresini yerel dosyaya çözer. Hazır kombinler
 * için birebir kombin portresi, özel kombinler için temel manken portresi
 * kullanılır; ekran yakalaması gerekmez, arka planda da çalışır.
 */
async function bundledPortraitUri(config: AvatarCharacterConfig): Promise<string | null> {
  const source = bundledCharacterPortrait(config.gender, config.preset, config.nation);
  if (typeof source !== 'number') return null;
  try {
    const loaded = Asset.fromModule(source);
    await loaded.downloadAsync();
    return loaded.localUri ?? loaded.uri ?? null;
  } catch {
    return null;
  }
}

/** Paket içi portre görselini yükleme girdisine çevirir. */
async function generateCharacterPortrait(
  config: AvatarCharacterConfig
): Promise<PortraitFile | null> {
  const uri = await bundledPortraitUri(config);
  return uri
    ? { uri, name: 'character-portrait.png', contentType: 'image/png' }
    : null;
}

interface PortraitFile {
  uri: string;
  name: string;
  contentType: string;
}

async function resolvePortrait(
  config: AvatarCharacterConfig,
  portraitRef: RefObject<ViewRef>
): Promise<PortraitFile | null> {
  const shot = await capturePortrait(portraitRef);
  if (shot) return { uri: shot, name: 'character-portrait.jpg', contentType: 'image/jpeg' };
  return generateCharacterPortrait(config);
}

export interface SaveCharacterInput {
  userId: string;
  config: AvatarCharacterConfig;
  /** Daire avatarlar (keşfet, sohbet, alt sekme) için yakalanacak kare portre görünümü. */
  portraitRef: RefObject<ViewRef>;
  previousAvatarKey?: string | null;
  /** Avatar güncellenmeden önceki adres; bu sırada fotoğraf değiştiyse yazılmaz. */
  previousAvatarUrl?: string | null;
  /**
   * Kullanıcının kendi yüklediği profil resmi korunur: karakter portresi hiç
   * yüklenmez, `avatar_url`/`avatar_key` değişmez ve eski nesne silinmez.
   */
  preservePhoto?: boolean;
}

export interface SaveCharacterResult {
  /** Portre yüklenebildiyse yeni avatar adresi; aksi halde null (eski avatar korunur). */
  avatarUrl: string | null;
}

export interface StoredPortrait {
  url: string;
  key: string;
}

async function uploadPortrait(
  userId: string,
  portrait: PortraitFile,
  previousAvatarKey: string | null | undefined,
  previousAvatarUrl: string | null | undefined,
  onlyIfEmpty: boolean
): Promise<StoredPortrait | null> {
  try {
    const handle = uploadDirect(portrait, `avatars/${userId}`);
    const uploaded = await handle.promise;
    if (!uploaded?.url || !uploaded?.key) return null;
    const applied = onlyIfEmpty
      ? await updateAvatarIfEmpty(userId, uploaded.url, uploaded.key)
      : await updateAvatarIfUnchanged(userId, uploaded.url, uploaded.key, previousAvatarUrl);
    if (!applied) {
      // Kullanıcı bu sırada kendi fotoğrafını eklemiş: yeni portre çöp kalmasın.
      deleteAvatarObject(uploaded.key).catch(() => undefined);
      return null;
    }
    // Eski nesne yalnızca uygulamanın ürettiği karakter portresi ise silinir;
    // kullanıcı fotoğrafı olabilecek anahtarlara hiç dokunulmaz.
    if (
      previousAvatarKey &&
      previousAvatarKey !== uploaded.key &&
      isCharacterPortraitKey(previousAvatarKey)
    ) {
      deleteAvatarObject(previousAvatarKey).catch(() => undefined);
    }
    return { url: uploaded.url, key: uploaded.key };
  } catch {
    // Portre yüklenemedi; karakter yine de kaydedilir.
    return null;
  }
}

/**
 * Karakteri kaydeder ve daire avatarlar için portreyi R2'ye yükler: önce
 * önizleme kutusu yakalanır, yakalanamazsa paket içi portre kullanılır.
 * Portre yükleme başarısız olsa bile karakter kaydı tamamlanır. Kullanıcının
 * kendi yüklediği profil resmi varsa (`preservePhoto`) portre hiç üretilmez;
 * karakter değişikliği profil resmine dokunmaz.
 */
export async function saveCharacterAndPortrait(
  input: SaveCharacterInput
): Promise<SaveCharacterResult> {
  const {
    userId,
    config,
    portraitRef,
    previousAvatarKey,
    previousAvatarUrl,
    preservePhoto = false,
  } = input;
  let avatarUrl: string | null = null;

  if (!preservePhoto) {
    const portrait = await resolvePortrait(config, portraitRef);
    if (portrait) {
      const stored = await uploadPortrait(
        userId,
        portrait,
        previousAvatarKey,
        previousAvatarUrl,
        false
      );
      if (stored) avatarUrl = stored.url;
    }
  }

  await saveAvatarCharacter(userId, config);
  return { avatarUrl };
}

/**
 * Profil resmi boş olan hesaba karakter portresini yazar. Koşullu güncelleme
 * sayesinde kullanıcı aynı anda fotoğraf yüklediyse fotoğrafı ezilmez.
 */
export async function storeCharacterPortraitIfEmpty(
  userId: string,
  config: AvatarCharacterConfig,
  previousAvatarKey?: string | null
): Promise<StoredPortrait | null> {
  const portrait = await generateCharacterPortrait(config);
  if (!portrait) return null;
  return uploadPortrait(
    userId,
    portrait,
    previousAvatarKey,
    null,
    true
  );
}

/**
 * Kullanıcının kendi yüklediği profil fotoğrafı kaldırıldığında karakterin
 * daire portresini paket içi görselden üretip yalnızca avatar boşsa yazar.
 * Karakter kaydının kendisini değiştirmez.
 */
export async function restoreCharacterPortrait(
  userId: string,
  config: AvatarCharacterConfig,
  previousAvatarKey?: string | null
): Promise<StoredPortrait | null> {
  return storeCharacterPortraitIfEmpty(userId, config, previousAvatarKey);
}
