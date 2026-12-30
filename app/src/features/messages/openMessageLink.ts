import { router, type Href } from 'expo-router';
import { Linking } from 'react-native';

import { openCampaignWebSheet } from '@/features/campaigns';
import { sigoLegalAppRoute } from '@/features/legal/appLinkRoutes';
import { INVITE_SHARE_HOSTS, parseReferralLink } from '@/features/referrals/deepLink';
import { openStory, storyIdFromShareUrl } from '@/features/stories/routes';
import type { MessageLink } from './links';

/**
 * Sohbet balonundaki bağlantı HARİCİ TARAYICIDA değil, uygulama içinde açılır:
 * - Sigo'nun kendi ekranlarına giden adresler (davet, yasal politikalar)
 *   doğrudan ilgili uygulama rotasına yönlendirilir.
 * - Paylaşılmış hikâye adresi (`/sigo/story/<kimlik>`) web sayfasında değil,
 *   uygulamanın kendi hikâye oynatıcısında açılır.
 * - Diğer tüm web adresleri, kampanya bannerlarıyla aynı kök-ev sahibi
 *   `<CampaignWebHost />` içindeki yerleşik sayfada açılır; orada da yalnızca
 *   http(s) izinlidir, yani sayfa kullanıcıyı sistem tarayıcısına kaçıramaz.
 * - E-posta adresleri sistem posta uygulamasına gider (web sayfası değildir).
 *
 * Harici tarayıcı yalnızca kullanıcı uzun basma menüsünden kendisi isterse:
 * `openMessageLinkExternally`.
 */

const APP_HOSTS = new Set(
  INVITE_SHARE_HOSTS.map((host) => host.replace(/^www\./, '').toLowerCase())
);

/** Bu adres uygulama içinde bir ekrana karşılık geliyorsa rota, yoksa null. */
function sigoUrl(href: string): URL | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  return APP_HOSTS.has(url.hostname.replace(/^www\./, '').toLowerCase()) ? url : null;
}

export function appRouteForLink(href: string): string | null {
  const url = sigoUrl(href);
  if (!url) return null;

  const invite = parseReferralLink(href);
  if (invite) {
    return `/invite/${invite.code}${invite.token ? `?cid=${invite.token}` : ''}`;
  }
  // Pazarlama sayfaları (/en/, /tr/agency/…) uygulama içinde karşılığı olmayan
  // yollardır; onlar yerleşik web sayfasında açılır.
  return sigoLegalAppRoute(url.pathname);
}

/**
 * Balondaki dokunuş: uygulama içi hedef varsa ona, yoksa yerleşik sayfaya gider.
 */
export function openMessageLink(link: MessageLink | null | undefined): void {
  if (!link) return;

  if (link.kind === 'email') {
    void Linking.openURL(link.href).catch(() => undefined);
    return;
  }

  const route = appRouteForLink(link.href);
  if (route) {
    router.push(route as Href);
    return;
  }

  // Paylaşılmış hikâye bağlantısı web sayfası olarak açılamaz: adres, sitenin
  // uygulamaya çağırdığı tanıtım sayfasını gösterir ve kullanıcı hikâyeyi
  // göremez. Doğrudan oynatıcıya düşer; izleyici zaten üstteyse üstüne binmez,
  // içeriği yenisiyle değişir.
  const storyId = sigoUrl(link.href) ? storyIdFromShareUrl(link.href) : null;
  if (storyId) {
    openStory(storyId);
    return;
  }

  openCampaignWebSheet(link.href, link.host || null);
}

/** Kullanıcı bilinçli olarak "Tarayıcıda aç" derse sistem tarayıcısına gider. */
export function openMessageLinkExternally(link: MessageLink | null | undefined): void {
  if (!link) return;
  void Linking.openURL(link.href).catch(() => undefined);
}
