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
    colors: ['#FFDE7A', '#F5A524', '#B4690E'],
    ink: '#3B2500',
    inkSoft: 'rgba(59,37,0,0.72)',
    chip: 'rgba(255,255,255,0.55)',
    glow: 'rgba(245,165,36,0.45)',
    icon: 'cash',
  },
  bonus: {
    id: 'bonus',
    label: 'Bonus / hediye coin',
    hint: 'Bonuslu yükleme ve teşvik kampanyaları',
    colors: ['#FF74B4', '#E11D74', '#8E0A47'],
    ink: '#FFFFFF',
    inkSoft: 'rgba(255,255,255,0.86)',
    chip: 'rgba(255,255,255,0.22)',
    glow: 'rgba(225,29,116,0.45)',
    icon: 'sparkles',
  },
  vip: {
    id: 'vip',
    label: 'VIP / ayrıcalık',
    hint: 'VIP aboneliği, öne çıkma ve ayrıcalıklar',
    colors: ['#33205C', '#6D33C4', '#1B0B36'],
    ink: '#FFE9A8',
    inkSoft: 'rgba(255,233,168,0.76)',
    chip: 'rgba(255,215,120,0.18)',
    glow: 'rgba(124,58,237,0.50)',
    icon: 'diamond',
  },
  gift: {
    id: 'gift',
    label: 'Hediye',
    hint: 'Hediye gönderme ve sohbet teşviki',
    colors: ['#3BEFCF', '#0FB6A0', '#067A75'],
    ink: '#04302E',
    inkSoft: 'rgba(4,48,46,0.74)',
    chip: 'rgba(255,255,255,0.50)',
    glow: 'rgba(15,182,160,0.45)',
    icon: 'gift',
  },
  event: {
    id: 'event',
    label: 'Duyuru / etkinlik',
    hint: 'Yeni özellik, etkinlik ve genel duyurular',
    colors: ['#5BD8FF', '#1E8FF5', '#0B3FA8'],
    ink: '#FFFFFF',
    inkSoft: 'rgba(255,255,255,0.86)',
    chip: 'rgba(255,255,255,0.20)',
    glow: 'rgba(30,143,245,0.45)',
    icon: 'megaphone',
  },
  hot: {
    id: 'hot',
    label: 'Sıcak / yarışma',
    hint: 'Yarışma, sıralama ve süreli çağrılar',
    colors: ['#FF8A45', '#F02D4A', '#8A0B33'],
    ink: '#FFFFFF',
    inkSoft: 'rgba(255,255,255,0.86)',
    chip: 'rgba(255,255,255,0.20)',
    glow: 'rgba(240,45,74,0.45)',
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
