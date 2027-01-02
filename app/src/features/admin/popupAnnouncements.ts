import { parseYouTubeId } from '@/features/featureIntros/youtube';
import {
  ANNOUNCEMENT_ACCENT_COLORS,
  isSafeAnnouncementLink,
  normalizeAnnouncementCards,
  type AdminPopupAnnouncement,
  type AnnouncementAccent,
  type AnnouncementCard,
  type AnnouncementMediaKind,
  type AnnouncementStatus,
} from '@/features/announcements/types';

export const ANNOUNCEMENT_ACCENT_META: Record<
  AnnouncementAccent,
  { label: string; color: string }
> = {
  pink: { label: 'Pembe', color: ANNOUNCEMENT_ACCENT_COLORS.pink },
  violet: { label: 'Mor', color: ANNOUNCEMENT_ACCENT_COLORS.violet },
  mint: { label: 'Yeşil', color: ANNOUNCEMENT_ACCENT_COLORS.mint },
  gold: { label: 'Altın', color: ANNOUNCEMENT_ACCENT_COLORS.gold },
  cyan: { label: 'Camgöbeği', color: ANNOUNCEMENT_ACCENT_COLORS.cyan },
};

export const ANNOUNCEMENT_STATUS_META: Record<
  AnnouncementStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' }
> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  published: { label: 'Yayında', tone: 'success' },
  hidden: { label: 'Gizli', tone: 'warning' },
};

export const ANNOUNCEMENT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Taslak' },
  { value: 'published', label: 'Yayında' },
  { value: 'hidden', label: 'Gizli' },
];

export const ANNOUNCEMENT_MEDIA_OPTIONS = [
  { value: 'none', label: 'Medyasız' },
  { value: 'image', label: 'Resim' },
  { value: 'video', label: 'Video' },
  { value: 'youtube', label: 'YouTube' },
];

let cardSeq = 0;

export interface DraftAnnouncementCard {
  key: string;
  accent: AnnouncementAccent;
  title: string;
  body: string;
  mediaKind: AnnouncementMediaKind;
  mediaInput: string;
  linkLabel: string;
  linkUrl: string;
}

export interface DraftAnnouncement {
  eyebrow: string;
  priority: string;
  status: AnnouncementStatus;
  cards: DraftAnnouncementCard[];
}

export function createDraftCard(accent: AnnouncementAccent = 'pink'): DraftAnnouncementCard {
  cardSeq += 1;
  return {
    key: `card-${cardSeq}`,
    accent,
    title: '',
    body: '',
    mediaKind: 'none',
    mediaInput: '',
    linkLabel: '',
    linkUrl: '',
  };
}

export function createEmptyAnnouncementDraft(): DraftAnnouncement {
  return {
    eyebrow: '',
    priority: '0',
    status: 'published',
    cards: [createDraftCard('pink')],
  };
}

export function draftFromAnnouncement(row: AdminPopupAnnouncement): DraftAnnouncement {
  return {
    eyebrow: row.eyebrow,
    priority: String(row.priority),
    status: row.status,
    cards:
      row.cards.length > 0
        ? row.cards.map((card) => {
            cardSeq += 1;
            return {
              key: `card-${cardSeq}`,
              accent: card.accent,
              title: card.title,
              body: card.body ?? '',
              mediaKind: card.mediaKind,
              mediaInput:
                card.mediaKind === 'youtube'
                  ? card.youtubeId ?? ''
                  : card.mediaUrl ?? '',
              linkLabel: card.linkLabel ?? '',
              linkUrl: card.linkUrl ?? '',
            };
          })
        : [createDraftCard('pink')],
  };
}

/** Yönetici form doğrulaması; hata mesajı kullanıcıya gösterilmek üzere Türkçedir. */
export function validateDraft(draft: DraftAnnouncement): void {
  const eyebrow = draft.eyebrow.trim();
  if (!eyebrow) throw new Error('Üst etiket boş olamaz.');
  if (eyebrow.length > 80) throw new Error('Üst etiket en fazla 80 karakter olabilir.');

  const priorityRaw = draft.priority.trim();
  const priority = priorityRaw === '' ? 0 : Number(priorityRaw);
  if (!Number.isInteger(priority) || priority < -1000 || priority > 1000) {
    throw new Error('Öncelik -1000 ile 1000 arasında tam sayı olmalı.');
  }
  if (draft.cards.length < 1) throw new Error('En az bir kart eklemelisiniz.');
  if (draft.cards.length > 12) throw new Error('En fazla 12 kart eklenebilir.');

  draft.cards.forEach((card, index) => {
    const prefix = `Kart ${index + 1}: `;
    const title = card.title.trim();
    if (!title) throw new Error(`${prefix}başlık boş olamaz.`);
    if (title.length > 120) throw new Error(`${prefix}başlık en fazla 120 karakter olabilir.`);
    if (card.body.trim().length > 2000) {
      throw new Error(`${prefix}metin en fazla 2000 karakter olabilir.`);
    }
    const mediaInput = card.mediaInput.trim();
    if (card.mediaKind === 'image' || card.mediaKind === 'video') {
      if (!mediaInput.startsWith('https://') || mediaInput.length > 1000) {
        throw new Error(
          `${prefix}${card.mediaKind === 'image' ? 'resim' : 'video'} bağlantısı https:// ile başlamalı.`
        );
      }
    } else if (card.mediaKind === 'youtube') {
      if (!parseYouTubeId(mediaInput)) {
        throw new Error(`${prefix}YouTube bağlantısı tanınamadı.`);
      }
    }
    const linkLabel = card.linkLabel.trim();
    const linkUrl = card.linkUrl.trim();
    if (Boolean(linkLabel) !== Boolean(linkUrl)) {
      throw new Error(`${prefix}bağlantı etiketi ve adresi birlikte girilmelidir.`);
    }
    if (linkLabel) {
      if (linkLabel.length > 60) {
        throw new Error(`${prefix}bağlantı etiketi en fazla 60 karakter olabilir.`);
      }
      if (!isSafeAnnouncementLink(linkUrl)) {
        throw new Error(
          `${prefix}bağlantı adresi https://... ya da /wallet gibi bir uygulama yolu olmalı.`
        );
      }
    }
  });
}

export interface AnnouncementSavePayload {
  eyebrow: string;
  priority: number;
  status: AnnouncementStatus;
  cards: Record<string, unknown>[];
}

export function buildAnnouncementPayload(draft: DraftAnnouncement): AnnouncementSavePayload {
  validateDraft(draft);
  const priorityRaw = draft.priority.trim();
  const priority = priorityRaw === '' ? 0 : Number(priorityRaw);
  const cards = draft.cards.map((card) => {
    const mediaInput = card.mediaInput.trim();
    const linkLabel = card.linkLabel.trim();
    const linkUrl = card.linkUrl.trim();
    return {
      accent: card.accent,
      title: card.title.trim(),
      body: card.body.trim() || null,
      media_kind: card.mediaKind,
      media_url:
        card.mediaKind === 'image' || card.mediaKind === 'video' ? mediaInput : null,
      youtube_id: card.mediaKind === 'youtube' ? parseYouTubeId(mediaInput) : null,
      link_label: linkLabel || null,
      link_url: linkUrl || null,
    };
  });
  return {
    eyebrow: draft.eyebrow.trim(),
    priority,
    status: draft.status,
    cards,
  };
}

/** Önizlemede kullanıcının göreceği kart modelini üretir (kayıtla aynı doğrulama). */
export function previewCardsFromDraft(draft: DraftAnnouncement): {
  eyebrow: string;
  cards: AnnouncementCard[];
} {
  const payload = buildAnnouncementPayload(draft);
  return {
    eyebrow: payload.eyebrow,
    cards: normalizeAnnouncementCards(payload.cards),
  };
}
