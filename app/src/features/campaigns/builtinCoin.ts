import { trackAction } from '@/features/activity/tracker';
import { setCampaignAttribution } from './campaignAttribution';
import type { TranslationKey } from '@/i18n';
import type { CampaignBannerRow } from './store';
import type { CampaignSlot } from './targets';

type Translate = (key: TranslationKey) => string;

/** Başlık panosundaki yerleşik coin kampanyası satır kimliği. */
export const BUILTIN_COIN_CAMPAIGN_HEADER_ID = 'builtin-coin-cheapest-header';
/** Akış başlığındaki coin kampanya düğmesi satır kimliği. */
export const BUILTIN_COIN_CAMPAIGN_FEED_ID = 'builtin-coin-cheapest-feed';
/** Kişiler ve Akış ızgarasındaki coin kampanya penceresi satır kimliği. */
export const BUILTIN_COIN_CAMPAIGN_GRID_ID = 'builtin-coin-cheapest-grid';

/**
 * Sunucudaki `campaign_banners` tablosuna dokunmadan, istemcide hazır duran
 * coin paketi kampanyası. Mevcut paket fiyatlarını/coin miktarlarını
 * değiştirmez; yalnızca katalogdaki en düşük birim fiyatlı paketlere giden
 * satın alma sayfasını açar. Böylece gelir marjına dokunulmaz.
 */
export function builtinCoinCampaignRow(
  id: string,
  placement: 'discover_header' | 'discover_grid',
  t: Translate
): CampaignBannerRow {
  const title = t('coins.campaign.title');
  const subtitle = t('coins.campaign.subtitle');
  const cta = t('coins.campaign.cta');
  const badge = t('coins.campaign.badge');
  return {
    id,
    code: 'coin_cheapest',
    placement,
    layout: placement === 'discover_grid' ? 'window' : 'strip',
    slot: placement === 'discover_grid' ? 1 : null,
    template: 'coin',
    title,
    subtitle,
    cta_label: cta,
    badge,
    note: null,
    note_en: null,
    image_url: null,
    media_kind: 'image',
    video_url: null,
    title_en: title,
    subtitle_en: subtitle,
    cta_label_en: cta,
    badge_en: badge,
    target_kind: 'route',
    target_key: 'profile.buy_coins',
    target_route: '/wallet?tab=packages',
    web_url: null,
    ends_at: null,
    priority: 1000,
  };
}

export function isBuiltinCoinCampaignRow(row: Pick<CampaignBannerRow, 'id'>): boolean {
  return row.id.startsWith('builtin-coin-cheapest');
}

/** Yerleşik coin kampanyası dokunuşu; hedef her zaman coin satın alma sayfasıdır. */
export function trackBuiltinCoinCampaignTap(row: CampaignBannerRow, slot: CampaignSlot): void {
  setCampaignAttribution(row.code, slot);
  trackAction('campaign_tapped', {
    bannerCode: row.code,
    template: row.template,
    targetKey: row.target_key,
    slot,
  });
}
