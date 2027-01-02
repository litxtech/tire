import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import { DataError } from '@/services/dataErrors';
import {
  addSticker,
  createStickerPack,
  deleteStickerFiles,
  fetchMyStickerPacks,
} from './api';
import { prepareStickerImage } from './compress';
import {
  STICKER_MAX_BYTES,
  STICKER_MAX_SIDE,
  type Sticker,
  type StickerPack,
  type StickerSnapshot,
} from './types';

/**
 * Gönderilen bir caps'i alıcının kendi kütüphanesine kaydeder.
 *
 * WhatsApp'taki "çıkartmayı kütüphaneye ekle" davranışı gibi: caps görseli
 * geçici olarak indirilip kullanıcının kendi depolama klasörüne yüklenir ve
 * kullanıcının kendi paketine yeni bir cap olarak eklenir. Böylece kaynak
 * üretici sonradan cap'i ya da paketini silsе bile alıcının kopyası kendi
 * kütüphanesinde çalışmaya devam eder.
 *
 * Varsayılan hedef paket "Kaydettiklerim"dir; yoksa ilk kayıtta otomatik
 * oluşturulur. Aynı kaynak cap aynı cihazda ikinci kez kaydedilmez; cihaz
 * üzerinde kaynak cap kimliği → kaydedilen cap kimliği eşlemesi tutulur.
 */

const SAVED_MAP_KEY = 'sigo.stickers.saved.v1';

type SavedMap = Record<string, string>;

function extensionFromUrl(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'png';
  if (clean.endsWith('.webp')) return 'webp';
  return 'jpg';
}

function extensionForType(contentType: string): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  return 'jpg';
}

async function loadSavedMap(): Promise<SavedMap> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: SavedMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string' && value) result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

async function rememberSaved(sourceKey: string, stickerId: string): Promise<void> {
  if (!sourceKey) return;
  try {
    const map = await loadSavedMap();
    map[sourceKey] = stickerId;
    await AsyncStorage.setItem(SAVED_MAP_KEY, JSON.stringify(map));
  } catch {
    // Eşleme kaydı yalnızca tekrar kaydetmeyi önler; başarısız olsa da cap kaydedildi.
  }
}

function findPackByTitle(packs: StickerPack[], title: string): StickerPack | undefined {
  const needle = title.trim().toLocaleLowerCase();
  return packs.find((pack) => pack.title.trim().toLocaleLowerCase() === needle);
}

interface StagedUpload {
  url: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

async function uploadStickerCopy(
  source: StickerSnapshot,
  onCleanupReady: (cleanup: () => void) => void
): Promise<StagedUpload> {
  if (Platform.OS === 'web') {
    const response = await fetch(source.url);
    if (!response.ok) throw new DataError('stickers.errors.stickerNotFound');
    const blob = await response.blob();
    if (blob.size <= 0) throw new DataError('stickers.errors.stickerNotFound');
    if (blob.size > STICKER_MAX_BYTES) throw new DataError('stickers.errors.tooLarge');
    const contentType =
      blob.type === 'image/png' || blob.type === 'image/webp' ? blob.type : 'image/jpeg';
    const uploaded = await uploadFileWithProgress(
      {
        uri: source.url,
        name: `caps.${extensionForType(contentType)}`,
        contentType,
        sizeBytes: blob.size,
        rawFile: blob,
      },
      'stickers'
    ).promise;
    return {
      url: uploaded.url,
      key: uploaded.key,
      contentType: uploaded.contentType || contentType,
      sizeBytes: uploaded.size || blob.size,
      width: STICKER_MAX_SIDE,
      height: STICKER_MAX_SIDE,
    };
  }

  const cleanupTargets: File[] = [];
  onCleanupReady(() => {
    for (const target of cleanupTargets) {
      try {
        if (target.exists) target.delete();
      } catch {
        // Önbellek dosyası silinemezse zamanla kendisi düşer.
      }
    }
  });

  const folder = new Directory(Paths.cache, 'sticker-saves');
  try {
    folder.create({ intermediates: true, idempotent: true });
  } catch {
    // Klasör zaten varsa sorun değil.
  }
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const downloaded = new File(folder, `caps-${suffix}.${extensionFromUrl(source.url)}`);
  await File.downloadFileAsync(source.url, downloaded, { idempotent: true });
  cleanupTargets.push(downloaded);
  if (!downloaded.exists || downloaded.size <= 0) {
    throw new DataError('stickers.errors.stickerNotFound');
  }

  // PNG/WebP kaynaklarda saydamlık korunur; JPEG kaynak JPEG kalır.
  const sourceExt = extensionFromUrl(source.url);
  const prepared = await prepareStickerImage(downloaded.uri, {
    preserveAlpha: sourceExt !== 'jpg',
  });
  if (prepared.uri !== downloaded.uri) {
    cleanupTargets.push(new File(prepared.uri));
  }

  const uploaded = await uploadFileWithProgress(
    {
      uri: prepared.uri,
      name: prepared.fileName,
      contentType: prepared.contentType,
      sizeBytes: prepared.sizeBytes,
    },
    'stickers'
  ).promise;

  return {
    url: uploaded.url,
    key: uploaded.key,
    contentType: uploaded.contentType || prepared.contentType,
    sizeBytes: uploaded.size || prepared.sizeBytes,
    width: prepared.width,
    height: prepared.height,
  };
}

export interface SaveStickerResult {
  sticker: Sticker;
  alreadySaved: boolean;
}

/**
 * Gönderilen caps'i alıcının kütüphanesine ekler. Kaynak cap zaten kullanıcının
 * kütüphanesindeyse yeniden yüklemeden mevcut kaydı döndürür.
 */
export async function saveStickerToLibrary(
  source: StickerSnapshot,
  savedPackTitle: string
): Promise<SaveStickerResult> {
  if (!source.url) throw new DataError('stickers.errors.stickerNotFound');
  const sourceKey = source.id || source.url;
  const packs = await fetchMyStickerPacks();
  const allStickers = packs.flatMap((pack) => pack.stickers);

  if (source.id) {
    const own = allStickers.find((sticker) => sticker.id === source.id);
    if (own) return { sticker: own, alreadySaved: true };
  }
  const savedMap = await loadSavedMap();
  const rememberedId = savedMap[sourceKey];
  if (rememberedId) {
    const remembered = allStickers.find((sticker) => sticker.id === rememberedId);
    if (remembered) return { sticker: remembered, alreadySaved: true };
  }

  const cleanupRef: { current: (() => void) | null } = { current: null };
  let uploadedKey = '';
  try {
    const uploaded = await uploadStickerCopy(source, (fn) => {
      cleanupRef.current = fn;
    });
    uploadedKey = uploaded.key;

    const title = savedPackTitle.trim().slice(0, 40);
    if (!title) throw new DataError('stickers.errors.invalidTitle');
    const targetPack =
      findPackByTitle(packs, title) ??
      (await createStickerPack(title));

    const name = source.name ? source.name.trim().slice(0, 40) || null : null;
    const created = await addSticker({
      packId: targetPack.id,
      name,
      url: uploaded.url,
      storageKey: uploaded.key,
      contentType: uploaded.contentType,
      sizeBytes: uploaded.sizeBytes,
      width: uploaded.width,
      height: uploaded.height,
    });
    // Satır yazıldı; artık yüklenen dosya kalıcı olarak kullanılıyor.
    uploadedKey = '';
    await rememberSaved(sourceKey, created.id);
    return { sticker: created, alreadySaved: false };
  } finally {
    cleanupRef.current?.();
    if (uploadedKey) {
      // Paket oluşturma / ekleme sırasında kopan yükleme R2'de yetim kalmasın.
      await deleteStickerFiles([uploadedKey]).catch(() => undefined);
    }
  }
}
