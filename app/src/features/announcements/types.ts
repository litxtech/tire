export type AnnouncementAccent = 'pink' | 'violet' | 'mint' | 'gold' | 'cyan';
export type AnnouncementMediaKind = 'none' | 'image' | 'video' | 'youtube';
export type AnnouncementStatus = 'draft' | 'published' | 'hidden';

export interface AnnouncementCard {
  accent: AnnouncementAccent;
  title: string;
  body: string | null;
  mediaKind: AnnouncementMediaKind;
  mediaUrl: string | null;
  youtubeId: string | null;
  linkLabel: string | null;
  linkUrl: string | null;
}

export interface PopupAnnouncement {
  id: string;
  eyebrow: string;
  revision: number;
  priority: number;
  publishedAt: string | null;
  cards: AnnouncementCard[];
}

export interface AdminPopupAnnouncement extends PopupAnnouncement {
  status: AnnouncementStatus;
  createdAt: string | null;
  updatedAt: string | null;
  dismissedCount: number;
}

export const ANNOUNCEMENT_ACCENTS: AnnouncementAccent[] = [
  'pink',
  'violet',
  'mint',
  'gold',
  'cyan',
];

export const ANNOUNCEMENT_ACCENT_COLORS: Record<AnnouncementAccent, string> = {
  pink: '#FF4D8D',
  violet: '#A78BFA',
  mint: '#3DDC97',
  gold: '#FFD166',
  cyan: '#22D3EE',
};

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asAccent(value: unknown): AnnouncementAccent {
  return ANNOUNCEMENT_ACCENTS.includes(value as AnnouncementAccent)
    ? (value as AnnouncementAccent)
    : 'pink';
}

function asMediaKind(value: unknown): AnnouncementMediaKind {
  return value === 'image' || value === 'video' || value === 'youtube' ? value : 'none';
}

function normalizeCard(raw: unknown): AnnouncementCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const title = (asString(record.title) ?? '').trim();
  if (!title) return null;
  const mediaKind = asMediaKind(record.media_kind ?? record.mediaKind);
  const mediaUrl = asString(record.media_url ?? record.mediaUrl);
  const youtubeId = asString(record.youtube_id ?? record.youtubeId);
  const linkLabel = asString(record.link_label ?? record.linkLabel);
  const linkUrl = asString(record.link_url ?? record.linkUrl);
  return {
    accent: asAccent(record.accent),
    title,
    body: asString(record.body),
    mediaKind,
    mediaUrl: mediaKind === 'image' || mediaKind === 'video' ? mediaUrl : null,
    youtubeId: mediaKind === 'youtube' ? youtubeId : null,
    linkLabel: linkLabel && linkUrl ? linkLabel : null,
    linkUrl: linkLabel && linkUrl ? linkUrl : null,
  };
}

export function normalizeAnnouncementCards(raw: unknown): AnnouncementCard[] {
  if (!Array.isArray(raw)) return [];
  const cards: AnnouncementCard[] = [];
  for (const item of raw) {
    const card = normalizeCard(item);
    if (card) cards.push(card);
  }
  return cards;
}

export function normalizePopupAnnouncement(raw: unknown): PopupAnnouncement | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = asString(record.id);
  const eyebrow = (asString(record.eyebrow) ?? '').trim();
  if (!id || !eyebrow) return null;
  const cards = normalizeAnnouncementCards(record.cards);
  if (cards.length === 0) return null;
  const revision = typeof record.revision === 'number' ? record.revision : 0;
  const priority = typeof record.priority === 'number' ? record.priority : 0;
  return {
    id,
    eyebrow,
    revision: Number.isFinite(revision) ? Math.max(0, Math.trunc(revision)) : 0,
    priority: Number.isFinite(priority) ? Math.trunc(priority) : 0,
    publishedAt: asString(record.published_at ?? record.publishedAt),
    cards,
  };
}

export function normalizePopupAnnouncements(raw: unknown): PopupAnnouncement[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? ((raw as { items: unknown[] }).items)
      : [];
  const items: PopupAnnouncement[] = [];
  for (const entry of list) {
    const parsed = normalizePopupAnnouncement(entry);
    if (parsed) items.push(parsed);
  }
  return items;
}

export function normalizeAdminPopupAnnouncements(raw: unknown): AdminPopupAnnouncement[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? ((raw as { items: unknown[] }).items)
      : [];
  const items: AdminPopupAnnouncement[] = [];
  for (const entry of list) {
    const base = normalizePopupAnnouncement(entry);
    if (!base) continue;
    const record = entry as Record<string, unknown>;
    const status = record.status;
    const dismissed = record.dismissed_count ?? record.dismissedCount;
    items.push({
      ...base,
      status: status === 'published' || status === 'hidden' ? status : 'draft',
      createdAt: asString(record.created_at ?? record.createdAt),
      updatedAt: asString(record.updated_at ?? record.updatedAt),
      dismissedCount:
        typeof dismissed === 'number' && Number.isFinite(dismissed) ? Math.max(0, dismissed) : 0,
    });
  }
  return items;
}

/** Uygulama içi güvenli rota ya da https bağlantısı mı? */
export function isSafeAnnouncementLink(url: string | null | undefined): url is string {
  const value = (url ?? '').trim();
  if (!value || value.length > 400) return false;
  if (value.startsWith('https://')) return true;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  return !/\s/.test(value) && !value.includes('[');
}
