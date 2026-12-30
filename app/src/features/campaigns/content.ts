import type { CampaignBannerRow } from './store';

/** Kampanya medyasının türü: yüklenen görsel ya da tam ekran oynatılan video. */
export type CampaignMediaKind = 'image' | 'video';

/**
 * Bir banner satırının çizime hazır içeriği. Aynı biçim hem Keşfet panosunda,
 * hem ızgara karosunda hem de yönetim panelindeki önizlemede kullanılır.
 */
export interface CampaignBannerContent {
  id: string;
  template: string;
  title: string;
  subtitle?: string | null;
  ctaLabel?: string | null;
  badge?: string | null;
  /** Kampanya ayrıntısı; ızgara karosunda gösterilir. */
  note?: string | null;
  /** Yöneticinin yüklediği görsel; yoksa şablon gradyanı kullanılır. */
  image?: string | null;
  /** Medya türü; video satırında karo oynat simgesi gösterir. */
  mediaKind?: CampaignMediaKind;
  /** Video medyasının adresi; doluysa karo video olarak işaretlenir. */
  videoUrl?: string | null;
  /**
   * Bağlantısız (target_kind='none') resmî paylaşım: dokununca medya tam ekran
   * açılır ve karo "SIGO" rozetiyle Sigo adına paylaşıldığını belli eder.
   */
  linkless?: boolean;
}

/** Kayıt satırını, cihaz diline göre banner içeriğine çevirir. */
export function campaignContentOf(row: CampaignBannerRow, turkish: boolean): CampaignBannerContent {
  const videoUrl =
    row.media_kind === 'video' && typeof row.video_url === 'string' && row.video_url
      ? row.video_url
      : null;
  return {
    id: row.id,
    template: row.template,
    title: turkish ? row.title : row.title_en || row.title,
    subtitle: turkish ? row.subtitle : row.subtitle_en || row.subtitle,
    ctaLabel: turkish ? row.cta_label : row.cta_label_en || row.cta_label,
    badge: turkish ? row.badge : row.badge_en || row.badge,
    note: turkish ? row.note : row.note_en || row.note,
    image: row.image_url,
    mediaKind: videoUrl ? 'video' : 'image',
    videoUrl,
    linkless: row.target_kind === 'none',
  };
}
