import type { Tone } from './labels';

export type CharacterNoticeKind = 'news' | 'announcement' | 'request';
export type CharacterNoticeStatus = 'active' | 'dismissed' | 'cancelled' | 'expired';

/**
 * Yönetici tarafındaki karakter bildirimi satırı.
 * Sunucu sözleşmesi: supabase/migrations/20270303000000_character_banner_and_notices.sql
 */
export interface CharacterNoticeRow {
  id: string;
  user_id: string;
  username: string | null;
  kind: CharacterNoticeKind;
  title: string;
  body: string | null;
  target_route: string | null;
  status: CharacterNoticeStatus;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  dismissed_at: string | null;
  cancelled_at: string | null;
}

export const CHARACTER_NOTICE_KIND_META: Record<
  CharacterNoticeKind,
  { label: string; tone: Tone }
> = {
  news: { label: 'Haber', tone: 'accent' },
  announcement: { label: 'Duyuru', tone: 'success' },
  request: { label: 'İstek', tone: 'warning' },
};

export const CHARACTER_NOTICE_STATUS_META: Record<
  CharacterNoticeStatus,
  { label: string; tone: Tone }
> = {
  active: { label: 'Aktif (gösteriliyor)', tone: 'success' },
  dismissed: { label: 'Kullanıcı açtı', tone: 'accent' },
  cancelled: { label: 'İptal edildi', tone: 'neutral' },
  expired: { label: 'Süresi doldu', tone: 'warning' },
};

/** Uygulamadaki hazır sayfalar. “Özel sayfa yolu” seçilirse elle yazılır. */
export const CHARACTER_NOTICE_TARGET_PRESETS: readonly { route: string; label: string }[] = [
  { route: '/notifications', label: 'Bildirimler' },
  { route: '/tasks', label: 'Görevler' },
  { route: '/invite', label: 'Davet' },
  { route: '/wallet', label: 'Cüzdan' },
  { route: '/vip', label: 'VIP' },
  { route: '/profile/edit', label: 'Profili düzenle' },
  { route: '/profile/avatar-builder', label: 'Karakterini düzenle' },
  { route: '/profile/verification', label: 'Doğrulama' },
  { route: '/friends', label: 'Arkadaşlar' },
  { route: '/info-requests', label: 'Bilgi talepleri' },
  { route: '/earnings/dashboard', label: 'Kazançlar' },
  { route: '/help', label: 'Yardım' },
  { route: '/star', label: 'SIGO STAR' },
  { route: '/publisher', label: 'Yayıncı' },
  { route: '/wealth', label: 'Haftalık Zenginler' },
  { route: '/frames', label: 'Çerçeveler' },
  { route: '/settings', label: 'Ayarlar' },
  { route: '/notification-settings', label: 'Bildirim ayarları' },
];

export const CHARACTER_NOTICE_CUSTOM_ROUTE = '__custom__';
export const CHARACTER_NOTICE_ROUTE_PATTERN = /^\/[^\[\]\s]{0,199}$/;
