import type { FeedPost } from '@/features/feed/types';
import { supabase } from '@/services/supabase';
import type { CardMediaItem } from './cardMedia';
import type { Gender } from './types';

/** Önizleme kartında gösterilen tek bir fotoğraf/video slaytı. */
export interface PreviewSlide {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  thumbUrl: string | null;
  durationMs: number | null;
  /** Slaytın doğal piksel ölçüsü. Kart medyası ve gönderi satırlarından gelir. */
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
  /** Profil cinsiyeti; yalnızca aranabilirlik denetimi için taşınır. */
  gender?: Gender | null;
  pricePerMinute?: number;
  isVip?: boolean;
  isRich?: boolean;
  isPublisher?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string | null;
  inCall?: boolean;
}

const AGE_CACHE_LIMIT = 300;
/** Yaşı olmayan (gizli/boş) profillerde yeniden deneme aralığı. */
const AGE_NEGATIVE_TTL_MS = 5 * 60_000;
/** Yaş önbelleği: değer null ise "yaş yok" da önbellekte tutulur. */
const ageCache = new Map<string, { value: number | null; at: number }>();
/** Aynı kullanıcı için eşzamanlı yaş istekleri tek RPC'ye birleşir. */
const ageInflight = new Map<string, Promise<number | null>>();
let ageRpcUnavailable = false;

function rememberAge(userId: string, value: number | null): void {
  ageCache.delete(userId);
  ageCache.set(userId, { value, at: Date.now() });
  while (ageCache.size > AGE_CACHE_LIMIT) {
    const oldest = ageCache.keys().next().value;
    if (!oldest) break;
    ageCache.delete(oldest);
  }
}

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
 *
 * Kartlar aynı kişi için aynı anda yaş ister: uçuştaki istek paylaşılır ve
 * sonuç (yaş yoksa da) önbelleğe yazılır. Böylece listede kaydırırken aynı
 * kart yeniden bağlandığında RPC tekrarı yapılmaz.
 */
export function fetchProfileAge(userId: string): Promise<number | null> {
  if (!userId) return Promise.resolve(null);
  const cached = ageCache.get(userId);
  if (cached) {
    // Yaş bulunan kayıtlar oturum boyunca, null kayıtlar kısa süre geçerli.
    if (cached.value !== null || Date.now() - cached.at < AGE_NEGATIVE_TTL_MS) {
      return Promise.resolve(cached.value);
    }
  }
  const pending = ageInflight.get(userId);
  if (pending) return pending;
  if (ageRpcUnavailable) return Promise.resolve(null);
  const request = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_profile_age', { p_user_id: userId });
      if (error) {
        if (isMissingRpcError(error)) ageRpcUnavailable = true;
        else rememberAge(userId, null);
        return null;
      }
      const numeric =
        typeof data === 'number'
          ? data
          : typeof data === 'string' && data.trim() !== ''
            ? Number(data)
            : null;
      if (numeric === null || !Number.isFinite(numeric) || numeric <= 0) {
        rememberAge(userId, null);
        return null;
      }
      const age = Math.round(numeric);
      rememberAge(userId, age);
      return age;
    } catch {
      rememberAge(userId, null);
      return null;
    } finally {
      ageInflight.delete(userId);
    }
  })();
  ageInflight.set(userId, request);
  return request;
}

const VIEW_STATS_CACHE_LIMIT = 300;
/** Sayaç değeri önbelleği: kart yeniden açıldığında taze okunur, anlık değil. */
const VIEW_STATS_TTL_MS = 5 * 60_000;
const viewStatsCache = new Map<string, { value: number; at: number }>();
/** Aynı kullanıcı için eşzamanlı sayaç istekleri tek RPC'ye birleşir. */
const viewStatsInflight = new Map<string, Promise<number | null>>();
let viewStatsRpcUnavailable = false;

function rememberViewStats(userId: string, value: number): void {
  viewStatsCache.delete(userId);
  viewStatsCache.set(userId, { value, at: Date.now() });
  while (viewStatsCache.size > VIEW_STATS_CACHE_LIMIT) {
    const oldest = viewStatsCache.keys().next().value;
    if (!oldest) break;
    viewStatsCache.delete(oldest);
  }
}

/**
 * Profilin benzersiz görüntüleyen sayısını döner. RPC henüz dağıtılmadıysa
 * veya hata verirse null döner; sayaç satırı böylece çizilmez. Bir kez
 * "fonksiyon yok" yanıtı alınınca oturum boyunca tekrar denenmez. Değerler
 * kısa süre önbelleklenir: sayaç yeniden açılışta güncellenir.
 */
export function fetchProfileViewStats(userId: string): Promise<number | null> {
  if (!userId) return Promise.resolve(null);
  const cached = viewStatsCache.get(userId);
  if (cached && Date.now() - cached.at < VIEW_STATS_TTL_MS) {
    return Promise.resolve(cached.value);
  }
  const pending = viewStatsInflight.get(userId);
  if (pending) return pending;
  if (viewStatsRpcUnavailable) return Promise.resolve(null);
  const request = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_profile_view_stats', {
        p_user_id: userId,
      });
      if (error) {
        if (isMissingRpcError(error)) viewStatsRpcUnavailable = true;
        return null;
      }
      const raw = (data as { viewer_count?: unknown } | null)?.viewer_count;
      const numeric =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string' && raw.trim() !== ''
            ? Number(raw)
            : null;
      if (numeric === null || !Number.isFinite(numeric) || numeric < 0) return null;
      const value = Math.round(numeric);
      rememberViewStats(userId, value);
      return value;
    } catch {
      return null;
    } finally {
      viewStatsInflight.delete(userId);
    }
  })();
  viewStatsInflight.set(userId, request);
  return request;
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

/**
 * Profil kartı önizlemesindeki avatar slaytını güncel avatar adresine çeker.
 * Kart medyası (profile_card_media) avatarı oluşturulduğu andaki URL ile
 * saklar; kullanıcı fotoğrafını değiştirince eski nesne R2'den silinir ve bu
 * satır ölü bir adres gösterip "resim yok" simgesine düşerdi. Avatar
 * kaldırılmışsa (avatarUrl boş) avatar slaytı listeden çıkar; diğer slaytlara
 * dokunulmaz ve aynı adres iki kez listelenmez.
 */
export function reconcileAvatarSlides(
  slides: PreviewSlide[] | null | undefined,
  avatarUrl: string | null | undefined
): PreviewSlide[] {
  const current = avatarUrl?.trim() ?? '';
  const result: PreviewSlide[] = [];
  const seen = new Set<string>();
  const push = (slide: PreviewSlide) => {
    const url = slide.url.trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    result.push(url === slide.url ? slide : { ...slide, url });
  };
  for (const slide of slides ?? []) {
    if (slide.source === 'avatar' || slide.id === 'avatar') {
      if (!current) continue;
      push({ ...slide, url: current, thumbUrl: current });
      continue;
    }
    push(slide);
  }
  return result;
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
