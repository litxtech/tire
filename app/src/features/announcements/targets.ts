import { router, type Href } from 'expo-router';
import { Linking } from 'react-native';

import { openCampaignWebSheet } from '@/features/campaigns';
import type { AnnouncementCard, AnnouncementChip, AnnouncementEvent } from './types';
import { noteAnnouncementEvent } from './store';

/**
 * Çip hedefini açar. Kampanya bannerıyla aynı söz: web adresi HARİCİ tarayıcıda
 * değil, kökte duran <CampaignWebHost /> alttan açılır. Harici/social hedefler
 * sistem tarayıcısına gider (yönetici bilinçli 'external' seçmiştir).
 */

export type AnnouncementChipOrigin = 'inline' | 'cta' | 'link';

const EVENT_BY_ORIGIN: Record<AnnouncementChipOrigin, AnnouncementEvent> = {
  inline: 'inline_tapped',
  cta: 'cta_tapped',
  link: 'link_tapped',
};

/** Veritabanındaki target_route kısıtıyla aynı sözdizimi: uygulama içi mutlak yol. */
export function isSafeAppRoute(route: string | null | undefined): route is string {
  if (!route || !route.startsWith('/') || route.includes('[') || route.includes(' ')) return false;
  return route.length <= 200;
}

export function announcementHref(id: string): Href {
  return `/announcements/${id}` as Href;
}

/** Çip çizilir mi? Etiketsiz veya hedefi bozuk çip düz metne düşürülür. */
export function chipIsActionable(chip: AnnouncementChip | null | undefined): boolean {
  if (!chip) return false;
  if (chip.clickable === false || chip.enabled === false) return false;
  if (!chip.label || !chip.label.trim()) return false;
  if (chip.target_kind === 'route') return isSafeAppRoute(chip.target_route);
  return typeof chip.url === 'string' && chip.url.startsWith('https://');
}

/** Pasif çip (yönetici/feature_controls kapattı) yine etiketiyle çizilir ama dokunmaz. */
export function chipIsVisible(chip: AnnouncementChip | null | undefined): boolean {
  return Boolean(chip && chip.label && chip.label.trim());
}

export function openAnnouncementChip(
  card: AnnouncementCard,
  chip: AnnouncementChip,
  origin: AnnouncementChipOrigin,
  locale?: string | null
): void {
  if (!chipIsActionable(chip)) return;

  noteAnnouncementEvent(card, EVENT_BY_ORIGIN[origin], {
    linkId: chip.id,
    targetKey: chip.target_key,
    locale: locale ?? null,
  });

  if (chip.target_kind === 'route' && isSafeAppRoute(chip.target_route)) {
    router.push(chip.target_route as Href);
    return;
  }
  if (chip.target_kind === 'in_app_web' && chip.url) {
    openCampaignWebSheet(chip.url, card.title);
    return;
  }
  if (chip.target_kind === 'external' && chip.url) {
    void Linking.openURL(chip.url).catch(() => undefined);
  }
}

/**
 * Kartın kendisine dokunmanın ölçümü detay ekranında yapılır (banner_shown →
 * center_opened/push_opened → detail_viewed). Bu yüzden burada ayrı bir
 * “kartı aç” yardımcısı YOK: iki yerden aynı sayaç yazmak riski vardır.
 */
