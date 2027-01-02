import { router, type Href } from 'expo-router';
import { trackAction } from '@/features/activity/tracker';
import { setCampaignAttribution } from './campaignAttribution';
import { openCampaignMedia } from './mediaViewer';
import { markCampaignImpression, type CampaignBannerRow } from './store';
import { openCampaignWebSheet } from './webSheet';

/** Bannerın çizildiği yer; ölçümde hangi konumun iş yaptığı buradan anlaşılır. */
export type CampaignSlot = 'discover_header' | 'discover_grid';

/** Gösterim ölçümü: oturum başına banner başına tek kayıt. */
export function trackCampaignShown(row: CampaignBannerRow, slot: CampaignSlot): void {
  if (!markCampaignImpression(row.id)) return;
  trackAction('campaign_shown', {
    bannerCode: row.code,
    template: row.template,
    targetKey: row.target_key,
    slot,
  });
}

/**
 * Banner dokunuşunu hedefe yöneltir:
 *   * web  — ADRES UYGULAMA İÇİNDEki alttan açılan sayfada açılır; harici
 *            tarayıcı sekmesi kullanılmaz.
 *   * route — uygulama içi ekran açılır.
 *   * none — bağlantı yoktur; yöneticinin koyduğu görsel ya da video uygulama
 *            içinde TAM EKRAN açılır (Sigo adına resmî paylaşım).
 */
export function openCampaignTarget(row: CampaignBannerRow, slot: CampaignSlot): void {
  trackAction('campaign_tapped', {
    bannerCode: row.code,
    template: row.template,
    targetKey: row.target_key,
    slot,
  });
  // Coin satın alma sayfasına giden kampanyalar satın alma atfı için hatırlanır.
  if (
    row.target_key === 'profile.buy_coins' ||
    (row.target_route ?? '').startsWith('/wallet')
  ) {
    setCampaignAttribution(row.code, slot);
  }
  if (row.target_kind === 'none') {
    const kind = row.media_kind === 'video' && row.video_url ? 'video' : 'image';
    openCampaignMedia({
      id: row.id,
      kind,
      title: row.title,
      subtitle: row.subtitle,
      imageUrl: row.image_url,
      videoUrl: row.video_url,
    });
    return;
  }
  if (row.target_kind === 'web' && row.web_url) {
    openCampaignWebSheet(row.web_url, row.title);
    return;
  }
  if (row.target_route) router.push(row.target_route as Href);
}
