import { router, type Href } from 'expo-router';
import { trackAction } from '@/features/activity/tracker';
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
 * Banner dokunuşunu hedefe yöneltir. Web hedefinde ADRES UYGULAMA İÇİNDEki
 * alttan açılan sayfada açılır; harici tarayıcı sekmesi kullanılmaz.
 */
export function openCampaignTarget(row: CampaignBannerRow, slot: CampaignSlot): void {
  trackAction('campaign_tapped', {
    bannerCode: row.code,
    template: row.template,
    targetKey: row.target_key,
    slot,
  });
  if (row.target_kind === 'web' && row.web_url) {
    openCampaignWebSheet(row.web_url, row.title);
    return;
  }
  if (row.target_route) router.push(row.target_route as Href);
}
