/**
 * Duyuru Merkezi veri sözleşmesi (sunucu: 20270228720000…760000 göçleri).
 *
 * İstemci tabloları DOĞRUDAN okumaz; her alan bir security-definer RPC'nin
 * jsonb yüküdür. Tipi sunucu çıktısından ayırmak için burada tek tanım tutulur:
 * FAZ 2 kartı, FAZ 5 arşiv kartı AYNI şekildedir — tek render katmanı yeter.
 */

export type AnnouncementCategory =
  | 'general'
  | 'feature'
  | 'campaign'
  | 'important'
  | 'security'
  | 'maintenance'
  | 'event'
  | 'coin_vip';

export type AnnouncementUrgency = 'normal' | 'important' | 'urgent';

export type AnnouncementScope = 'all' | 'banner' | 'center';

/** Metin blokları; çip token'ları (⟦a1⟧) text alanlarının içinde yaşar. */
export type AnnouncementBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'image'; url: string; caption?: string | null; alt?: string | null }
  | { type: 'video'; url: string; poster_url?: string | null; caption?: string | null }
  | { type: 'list'; items: string[]; ordered?: boolean }
  | { type: 'cta'; token: string }
  | { type: 'divider'; style?: string | null };

export type AnnouncementChipKind = 'inline' | 'cta' | 'link';
export type AnnouncementTargetKind = 'route' | 'in_app_web' | 'external';
export type AnnouncementChipStyle = 'pill' | 'underline' | 'soft';

/** app_announcement_links satırı: çipin KİMLİĞİ burada, KONUMU metnin içinde. */
export interface AnnouncementChip {
  id: string;
  token: string;
  kind: AnnouncementChipKind;
  target_kind: AnnouncementTargetKind;
  target_key: string | null;
  target_route: string | null;
  url: string | null;
  /** Sunucu dil zincirini çözmüş gelir; boşsa istemci çipi düz metne çevirir. */
  label: string | null;
  label_locale: string | null;
  style: AnnouncementChipStyle;
  icon: string | null;
  position: number;
  /** Yönetici kapattı veya feature_controls hedefi kapalı: çip pasif çizilir. */
  clickable?: boolean;
  enabled?: boolean;
}

export interface AnnouncementMedia {
  id: string;
  kind: 'image' | 'video';
  url: string;
  poster_url: string | null;
  alt: string | null;
  position: number;
}

export interface AnnouncementCard {
  id: string;
  code: string;
  category: AnnouncementCategory;
  urgency: AnnouncementUrgency;
  weight: number;
  locale_used: string;
  fallback: boolean;
  title: string;
  excerpt: string;
  blocks: AnnouncementBlock[];
  show_in_banner: boolean;
  show_in_center: boolean;
  cover_url: string | null;
  cover_kind: string | null;
  video_url: string | null;
  /** FAZ 6: sunucu devralmayı çözmüş gönderir (duyuru → ayar → 'brand'). */
  banner_theme: string;
  banner_accent: string | null;
  banner_icon: string | null;
  starts_at: string | null;
  ends_at: string | null;
  published_at: string | null;
  media: AnnouncementMedia[];
  links: AnnouncementChip[];
  is_read: boolean;
  read_at: string | null;
}

/** Arşiv detayı, canlı karta üç alan ekler. */
export interface AnnouncementArchiveCard extends AnnouncementCard {
  archived: true;
  archived_reason: 'archived' | 'expired';
  ended_at: string | null;
}

export interface AnnouncementRelated {
  id: string;
  title: string;
  category: AnnouncementCategory;
  cover_url: string | null;
  starts_at: string | null;
}

export interface AnnouncementDetail extends AnnouncementCard {
  related: AnnouncementRelated[];
}

/** app_announcement_settings satırı — banner animasyonu SUNUCudan gelen değerlerle döner. */
export interface AnnouncementPresentation {
  center_enabled?: boolean;
  banner_enabled?: boolean;
  animation_style?: AnnouncementAnimationStyle;
  glow_intensity?: number;
  edge_glow?: number;
  rotate_seconds?: number;
  slide_ms?: number;
  fade_ms?: number;
  transition?: 'slide' | 'fade';
  unread_badge_enabled?: boolean;
  max_banner_items?: number;
  push_default_enabled?: boolean;
  fallback_to_source?: boolean;
  /** FAZ 6: küresel şerit varsayılanları (duyuru alanı boşsa bunlar kullanılır). */
  banner_theme?: string | null;
  banner_accent?: string | null;
  banner_icon?: string | null;
}

export type AnnouncementAnimationStyle =
  | 'soft_glow'
  | 'premium_shine'
  | 'neon_flow'
  | 'aurora'
  | 'elegant_pulse';

export interface AnnouncementListResult {
  locale: string;
  scope: AnnouncementScope;
  items: AnnouncementCard[];
  presentation: AnnouncementPresentation | null;
}

export interface AnnouncementUnread {
  unread: number;
  total: number;
}

/** mark_app_announcement_event'in kabul ettiği olay adları. */
export type AnnouncementEvent =
  | 'banner_shown'
  | 'center_opened'
  | 'detail_viewed'
  | 'link_tapped'
  | 'cta_tapped'
  | 'inline_tapped'
  | 'push_opened';

export type AnnouncementReadSource = 'banner' | 'center' | 'detail' | 'push';
