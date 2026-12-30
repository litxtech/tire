import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

/** Yöneticinin seçebileceği hazır banner görünümleri. */
export type CampaignTemplateId = 'coin' | 'bonus' | 'vip' | 'gift' | 'event' | 'hot';

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface CampaignTemplate {
  id: CampaignTemplateId;
  /** Yönetim panelindeki Türkçe ad. */
  label: string;
  /** Hangi kampanya için uygun olduğu. */
  hint: string;
  /** LED pano gibi üç duraklı doygun gradyan: sol, orta, sağ. */
  colors: readonly [string, string, string];
  /** Ana metin rengi. */
  ink: string;
  /** İkincil metin rengi. */
  inkSoft: string;
  /** Sol taraftaki ikon diskinin zemini. */
  chip: string;
  /** Dış parıltı rengi (rgba). */
  glow: string;
  icon: IconName;
}

/**
 * Stadyum reklam panosu dili: doygun gradyan, üstte ince ışık çizgisi,
 * üzerinde sürekli kayan parıltı bandı. Renkler temadan bağımsızdır; pano
 * hangi temada olursa olsun kendini reklam olarak belli eder.
 */
export const CAMPAIGN_TEMPLATES: Record<CampaignTemplateId, CampaignTemplate> = {
  coin: {
    id: 'coin',
    label: 'Coin / para',
    hint: 'Coin yükleme ve paket kampanyaları',
    colors: ['#FFF1B8', '#FFD166', '#FFA94D'],
    ink: '#4A2A00',
    inkSoft: 'rgba(74,42,0,0.74)',
    chip: 'rgba(255,255,255,0.66)',
    glow: 'rgba(255,192,86,0.5)',
    icon: 'cash',
  },
  bonus: {
    id: 'bonus',
    label: 'Bonus / hediye coin',
    hint: 'Bonuslu yükleme ve teşvik kampanyaları',
    colors: ['#FFD1E6', '#FF8FC4', '#F25CA2'],
    ink: '#4A0F33',
    inkSoft: 'rgba(74,15,51,0.74)',
    chip: 'rgba(255,255,255,0.62)',
    glow: 'rgba(255,143,196,0.5)',
    icon: 'sparkles',
  },
  vip: {
    id: 'vip',
    label: 'VIP / ayrıcalık',
    hint: 'VIP aboneliği, öne çıkma ve ayrıcalıklar',
    colors: ['#EADFFF', '#C3A8FF', '#9B7BFF'],
    ink: '#2E145E',
    inkSoft: 'rgba(46,20,94,0.74)',
    chip: 'rgba(255,255,255,0.6)',
    glow: 'rgba(155,123,255,0.5)',
    icon: 'diamond',
  },
  gift: {
    id: 'gift',
    label: 'Hediye',
    hint: 'Hediye gönderme ve sohbet teşviki',
    colors: ['#D4FBF0', '#8FEBD7', '#4FD9BC'],
    ink: '#06453A',
    inkSoft: 'rgba(6,69,58,0.74)',
    chip: 'rgba(255,255,255,0.62)',
    glow: 'rgba(79,217,188,0.5)',
    icon: 'gift',
  },
  event: {
    id: 'event',
    label: 'Duyuru / etkinlik',
    hint: 'Yeni özellik, etkinlik ve genel duyurular',
    colors: ['#D6EEFF', '#93CFFF', '#5AA8FF'],
    ink: '#0B3157',
    inkSoft: 'rgba(11,49,87,0.74)',
    chip: 'rgba(255,255,255,0.62)',
    glow: 'rgba(90,168,255,0.5)',
    icon: 'megaphone',
  },
  hot: {
    id: 'hot',
    label: 'Sıcak / yarışma',
    hint: 'Yarışma, sıralama ve süreli çağrılar',
    colors: ['#FFE0CC', '#FFA98A', '#FF7799'],
    ink: '#521127',
    inkSoft: 'rgba(82,17,39,0.74)',
    chip: 'rgba(255,255,255,0.6)',
    glow: 'rgba(255,119,153,0.5)',
    icon: 'flame',
  },
};

export const CAMPAIGN_TEMPLATE_LIST = Object.values(CAMPAIGN_TEMPLATES);

export function campaignTemplate(id: string | null | undefined): CampaignTemplate {
  return CAMPAIGN_TEMPLATES[(id as CampaignTemplateId) ?? 'coin'] ?? CAMPAIGN_TEMPLATES.coin;
}

/** Yönetici panosundaki hazır kampanyalar: tek dokunuşla şablon + metin + hedef. */
export interface CampaignPreset {
  id: string;
  label: string;
  template: CampaignTemplateId;
  title: string;
  subtitle: string;
  ctaLabel: string;
  badge: string | null;
  titleEn: string;
  subtitleEn: string;
  ctaLabelEn: string;
  badgeEn: string | null;
  targetKey: string;
  days: number;
}

export const CAMPAIGN_PRESETS: CampaignPreset[] = [
  {
    id: 'coin-topup',
    label: 'Coin yükleme kampanyası',
    template: 'coin',
    title: 'Coin bakiyeni yükle',
    subtitle: 'Sohbet ve görüşmeler için',
    ctaLabel: 'Yükle',
    badge: null,
    titleEn: 'Top up your coins',
    subtitleEn: 'For chats and calls',
    ctaLabelEn: 'Top up',
    badgeEn: null,
    targetKey: 'profile.buy_coins',
    days: 30,
  },
  {
    id: 'coin-bonus',
    label: 'Bonuslu coin kampanyası',
    template: 'bonus',
    title: 'Bonuslu coin paketi',
    subtitle: 'Bu hafta yükleyene ek coin',
    ctaLabel: 'Paketleri gör',
    badge: 'YENİ',
    titleEn: 'Bonus coin package',
    subtitleEn: 'Extra coins on top-ups this week',
    ctaLabelEn: 'See packages',
    badgeEn: 'NEW',
    targetKey: 'profile.buy_coins',
    days: 7,
  },
  {
    id: 'vip-week',
    label: 'VIP haftası',
    template: 'vip',
    title: 'VIP ayrıcalıkları',
    subtitle: 'Öne çık, daha çok görün',
    ctaLabel: 'VIP ol',
    badge: 'SÜRELİ',
    titleEn: 'VIP privileges',
    subtitleEn: 'Stand out, get seen',
    ctaLabelEn: 'Go VIP',
    badgeEn: 'LIMITED',
    targetKey: 'vip.screen',
    days: 14,
  },
  {
    id: 'gift-send',
    label: 'Hediye kampanyası',
    template: 'gift',
    title: 'Hediye gönder',
    subtitle: 'Sesini duyur, dikkat çek',
    ctaLabel: 'Gönder',
    badge: null,
    titleEn: 'Send a gift',
    subtitleEn: 'Make yourself noticed',
    ctaLabelEn: 'Send',
    badgeEn: null,
    targetKey: 'discover.gifts',
    days: 14,
  },
  {
    id: 'star-race',
    label: 'Yarışma / sıralama',
    template: 'hot',
    title: 'Haftanın sıralaması',
    subtitle: 'Ligde yerini al',
    ctaLabel: 'Katıl',
    badge: 'CANLI',
    titleEn: 'Weekly ranking',
    subtitleEn: 'Take your place in the league',
    ctaLabelEn: 'Join',
    badgeEn: 'LIVE',
    targetKey: 'wealth.screen',
    days: 7,
  },
  {
    id: 'feature-news',
    label: 'Yeni özellik duyurusu',
    template: 'event',
    title: 'Yeni: Dünya saati',
    subtitle: 'Farklı ülkelerden insanlarla tanış',
    ctaLabel: 'Göz at',
    badge: 'DUYURU',
    titleEn: 'New: World clock',
    subtitleEn: 'Meet people from other countries',
    ctaLabelEn: 'Explore',
    badgeEn: 'NEWS',
    targetKey: 'discover.world_clock',
    days: 21,
  },
];
