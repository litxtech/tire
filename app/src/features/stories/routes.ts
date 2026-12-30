import { router, type Href } from 'expo-router';

export { STORY_SHARE_BASE, storyIdFromShareUrl, storyShareUrl } from './shareLink';

/**
 * Hikâye rotalarının tek kaynağı. Adres çevirisi `shareLink.ts` içinde durur;
 * burada yalnızca uygulama içi hedefler ve izleyicinin açılma biçimi bulunur.
 */

export const STORY_ROUTE = {
  viewer: '/story/[id]',
  composer: '/story/composer',
  viewers: '/story/viewers/[id]',
  /** Kuyruktaki hikâye yüklemelerinin durumu: ilerleme, vazgeç, tekrar dene. */
  upload: '/story/upload',
} as const;

/** Uygulama içi açılış hedefi. Kimlik boşsa şeride düşülür. */
export function storyHref(storyId: string, authorId?: string | null): Href {
  if (!storyId) return STORY_ROUTE.composer as Href;
  return {
    pathname: STORY_ROUTE.viewer as Href,
    params: authorId ? { id: storyId, author: authorId } : { id: storyId },
  } as Href;
}

/**
 * "Kim izledi" ekranı. `tab` verilmezse görüntüleyenler açılır; `repliers`
 * yanıt verenler sekmesiyle girilir.
 */
export function storyViewersHref(storyId: string, tab?: 'viewers' | 'repliers'): Href {
  return {
    pathname: STORY_ROUTE.viewers as Href,
    params: tab === 'repliers' ? { id: storyId, tab } : { id: storyId },
  } as Href;
}

/**
 * Şu anda ekranın en üstünde duran izleyici. İzleyici kendi rotasından bildirir:
 * örtüldüğünde veya yığından düştüğünde temizlenir, böylece bayrak başka bir
 * ekranın üstünde yanlışlıkla açık kalmaz.
 */
let viewerOnTop = false;

export function markStoryViewerOnTop(on: boolean): void {
  viewerOnTop = on;
}

/**
 * Hikâyeyi açmanın tek yolu. Yığın zaten bir izleyiciyle doluysa yenisi üstüne
 * itilmez, onunkiyle değiştirilir: üst üste binen iki saydam izleyicide kapanış
 * yalnızca en üsttekine işler, altta dokunuşları yutan ve hikâyeyi donmuş
 * gösteren bir katman kalırdı.
 */
export function openStory(storyId: string, authorId?: string | null): void {
  const href = storyHref(storyId, authorId);
  if (viewerOnTop) router.replace(href);
  else router.push(href);
}
