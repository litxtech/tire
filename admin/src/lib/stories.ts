import { rpc } from './rpc';

/**
 * Hikâye yönetim yüzeyinin sunucu sözleşmesi. `admin_list_stories` keyset
 * (created_at, id) ile sayfa açar; `story_client_settings` hem okuma hem
 * `admin_update_story_settings` sonrası dönüş kaynağıdır.
 */

export interface StoryMediaRow {
  kind: 'photo' | 'video';
  url: string;
  thumb_url: string | null;
  duration_ms: number | null;
}

export interface StoryRow {
  id: string;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  caption: string | null;
  status: 'draft' | 'visible' | 'under_review' | 'removed' | 'deleted';
  review_safe: boolean | null;
  report_count: number;
  created_at: string;
  expires_at: string;
  expired: boolean;
  removed_at: string | null;
  removal_reason: string | null;
  country_code: string | null;
  location_label: string | null;
  like_count: number;
  reply_count: number;
  view_count: number;
  media_count: number;
  media: StoryMediaRow[];
}

export interface StoryPage {
  items: StoryRow[];
  next_cursor: { created_at: string; id: string } | null;
}

export interface StorySettings {
  enabled: boolean;
  max_segments: number;
  image_ms: number;
  max_video_seconds: number;
  max_image_bytes: number;
  max_video_bytes: number;
  daily_limit: number;
  link_allowed: boolean;
  location_allowed: boolean;
  ttl_hours: number;
}

export const STORY_STATUSES = [
  'visible',
  'under_review',
  'removed',
  'expired',
  'deleted',
] as const;

export const STORY_STATUS_LABELS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' }> = {
  visible: { label: 'Yayında', tone: 'green' },
  under_review: { label: 'İncelemede', tone: 'amber' },
  removed: { label: 'Kaldırıldı', tone: 'red' },
  expired: { label: 'Süresi doldu', tone: 'gray' },
  deleted: { label: 'Silindi', tone: 'gray' },
  draft: { label: 'Taslak', tone: 'gray' },
};

export function listStories(params: {
  status?: string | null;
  search?: string | null;
  cursor?: { created_at: string; id: string } | null;
  limit?: number;
}): Promise<StoryPage> {
  return rpc<StoryPage>('admin_list_stories', {
    p_status: params.status || null,
    p_search: params.search || null,
    p_cursor: params.cursor?.created_at ?? null,
    p_cursor_id: params.cursor?.id ?? null,
    p_limit: params.limit ?? 30,
  });
}

export function removeStory(storyId: string, reason: string): Promise<{ id: string; status: string }> {
  return rpc<{ id: string; status: string }>('admin_remove_story', {
    p_story_id: storyId,
    p_reason: reason,
  });
}

export function fetchStorySettings(): Promise<StorySettings> {
  return rpc<StorySettings>('story_client_settings');
}

export function updateStorySettings(patch: Partial<StorySettings>): Promise<StorySettings> {
  return rpc<StorySettings>('admin_update_story_settings', { p_patch: patch });
}

/** Bayt değerini yöneticinin okuyabileceği kısa biçime çevirir. */
export function formatBytes(value: number | null | undefined): string {
  const bytes = Number(value ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${mb.toFixed(mb >= 10 ? 0 : 1)} MB` : `${Math.round(bytes / 1024)} KB`;
}
