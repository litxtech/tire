/**
 * Hikâye paylaşım adresinin saf çevirisi: uygulama rotalarından bağımsız tutulur
 * ki `scripts/test-message-links.cjs` Expo çalıştırmadan aynı kodu sınayabilsin.
 * Paylaşım bağlantısı markanın evrensel alan adından verilir:
 * `sigochat.com/sigo/*` yolları `app/sigo/[...path].tsx` tarafından uygulama
 * rotalarına çevrilir, yani hikâye bağlantısı için sunucuda ayrıca bir iş gerekmez.
 */

export const STORY_SHARE_BASE = 'https://sigochat.com/sigo/story';

export function storyShareUrl(storyId: string): string {
  return `${STORY_SHARE_BASE}/${encodeURIComponent(storyId)}`;
}

/**
 * Paylaşılmış bir web adresi bu uygulamanın hikâyesine mi işaret ediyor?
 * Yalnızca `sigo/story/<kimlik>` biçimi kabul edilir; kimlik karakterleri yol
 * güvenliği için dar tutulur (nokta ve ayraç kabul edilmez).
 */
export function storyIdFromShareUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length !== 3) return null;
  if (segments[0].toLowerCase() !== 'sigo' || segments[1].toLowerCase() !== 'story') return null;
  const id = segments[2];
  return /^[A-Za-z0-9_-]{6,64}$/.test(id) ? id : null;
}
