import type { FeedPost } from '@/features/feed/types';
import { supabase } from '@/services/supabase';
import type { CardMediaItem } from './cardMedia';

/** Önizleme kartında gösterilen tek bir fotoğraf/video slaytı. */
export interface PreviewSlide {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  thumbUrl: string | null;
  durationMs: number | null;
  /** Slaytın doğal piksel ölçüsü. Kart medyası ve gönderi satırlarından gelir;
   * avatar gibi bilinmeyenlerde görsel yüklenince öğrenilir. Önizleme kartı
   * cover kırpmasının ne kadar yakınlaştıracağını bundan hesaplar. */
  width?: number | null;
  height?: number | null;
  /** Slaytın kaynağı: kart medyası mı, eski otomatik gönderi/avatar mı? */
  source?: 'avatar' | 'feed' | 'upload';
  /** Keşfet kartı resmi seçimi için bağlı feed_media kimliği (varsa). */
  feedMediaId?: string | null;
}

/**
 * Keşfet satırından veya gönderi yazarından önizleme kartını açmak için
 * gereken asgari bilgi. Keşfet satırında tüm alanlar hazır gelir; gönderi
 * yazarında yalnızca kimlik, kullanıcı adı ve avatar bulunur.
 */
export interface UserPreviewTarget {
  id: string;
  username: string;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  countryCode?: string | null;
  identityVerified?: boolean;
  identityGender?: 'male' | 'female' | null;
  pricePerMinute?: number;
  isVip?: boolean;
  isRich?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string | null;
  inCall?: boolean;
}

const AGE_CACHE_LIMIT = 200;
const ageCache = new Map<string, number>();
let ageRpcUnavailable = false;

function isMissingRpcError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null | undefined;
  const code = e?.code ?? '';
  const message = (e?.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    (message.includes('function') && message.includes('does not exist'))
  );
}

/**
 * Sunucudan yalnızca yaş (yıl) alır. RPC henüz dağıtılmadıysa veya hata
 * verirse null dönerek kartın geri kalanını etkilemez; bir kez "fonksiyon yok"
 * yanıtı alınınca oturum boyunca tekrar denenmez.
 */
export async function fetchProfileAge(userId: string): Promise<number | null> {
  if (ageCache.has(userId)) return ageCache.get(userId) ?? null;
  if (ageRpcUnavailable || !userId) return null;
  try {
    const { data, error } = await supabase.rpc('get_profile_age', { p_user_id: userId });
    if (error) {
      if (isMissingRpcError(error)) ageRpcUnavailable = true;
      return null;
    }
    const numeric =
      typeof data === 'number'
        ? data
        : typeof data === 'string' && data.trim() !== ''
          ? Number(data)
          : null;
    if (numeric === null || !Number.isFinite(numeric) || numeric <= 0) return null;
    const age = Math.round(numeric);
    ageCache.set(userId, age);
    while (ageCache.size > AGE_CACHE_LIMIT) {
      const oldest = ageCache.keys().next().value;
      if (!oldest) break;
      ageCache.delete(oldest);
    }
    return age;
  } catch {
    return null;
  }
}

const MEDIA_CACHE_TTL_MS = 45_000;
const MEDIA_CACHE_LIMIT = 30;
const PREVIEW_SLIDE_LIMIT = 30;

interface PreviewMediaCacheEntry {
  slides: PreviewSlide[];
  loadedAt: number;
}

const mediaCache = new Map<string, PreviewMediaCacheEntry>();

export function readPreviewMediaCache(userId: string): PreviewSlide[] | null {
  const entry = mediaCache.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.loadedAt > MEDIA_CACHE_TTL_MS) {
    mediaCache.delete(userId);
    return null;
  }
  mediaCache.delete(userId);
  mediaCache.set(userId, entry);
  return entry.slides;
}

export function writePreviewMediaCache(userId: string, slides: PreviewSlide[]): void {
  if (!userId) return;
  mediaCache.delete(userId);
  mediaCache.set(userId, { slides, loadedAt: Date.now() });
  while (mediaCache.size > MEDIA_CACHE_LIMIT) {
    const oldest = mediaCache.keys().next().value;
    if (!oldest) break;
    mediaCache.delete(oldest);
  }
}

/**
 * Profil avatarı + gönderi medyalarını sırayla tek bir slayt listesine çevirir.
 * Avatar ilk slayttır; aynı URL gönderide tekrar ediyorsa ikinci kez eklenmez.
 */
export function buildPreviewSlides(
  avatarUrl: string | null | undefined,
  posts: FeedPost[] | null | undefined
): PreviewSlide[] {
  const slides: PreviewSlide[] = [];
  const seen = new Set<string>();
  const add = (slide: PreviewSlide) => {
    if (slides.length >= PREVIEW_SLIDE_LIMIT) return;
    const url = slide.url.trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    slides.push({ ...slide, url });
  };

  const avatar = avatarUrl?.trim();
  if (avatar) {
    add({
      id: 'avatar',
      kind: 'photo',
      url: avatar,
      thumbUrl: avatar,
      durationMs: null,
      source: 'avatar',
      feedMediaId: null,
    });
  }
  for (const post of posts ?? []) {
    if (slides.length >= PREVIEW_SLIDE_LIMIT) break;
    for (const media of post.media ?? []) {
      if (slides.length >= PREVIEW_SLIDE_LIMIT) break;
      if (!media?.url) continue;
      add({
        id: media.id,
        kind: media.kind === 'video' ? 'video' : 'photo',
        url: media.url,
        thumbUrl: media.thumbUrl ?? null,
        durationMs: media.durationMs ?? null,
        width: media.width ?? null,
        height: media.height ?? null,
        source: 'feed',
        feedMediaId: media.id,
      });
    }
  }
  return slides;
}

/** Kullanıcının özel kart medyası satırlarını slayt listesine çevirir. */
export function buildPreviewSlidesFromCardMedia(
  items: CardMediaItem[] | null | undefined
): PreviewSlide[] {
  const slides: PreviewSlide[] = [];
  const seen = new Set<string>();
  for (const item of items ?? []) {
    if (slides.length >= PREVIEW_SLIDE_LIMIT) break;
    const url = item.url.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    slides.push({
      id: item.id,
      kind: item.kind === 'video' ? 'video' : 'photo',
      url,
      thumbUrl: item.thumbUrl ?? null,
      durationMs: item.durationMs ?? null,
      width: item.width ?? null,
      height: item.height ?? null,
      source: item.source,
      feedMediaId: item.feedMediaId,
    });
  }
  return slides;
}

/** Keşfet kartı resmi olarak seçilebilecek feed_media kimliğini döner. */
export function previewSlideCoverMediaId(
  slide: PreviewSlide | null | undefined
): string | null {
  if (!slide || slide.kind !== 'photo') return null;
  if (slide.source === 'avatar' || slide.id === 'avatar') return null;
  if (slide.source === 'upload') return null;
  if (slide.source === 'feed') return slide.feedMediaId ?? null;
  // Eski önbellek biçimi: avatar dışındaki slayt kimliği feed_media kimliğidir.
  return slide.feedMediaId ?? slide.id;
}
