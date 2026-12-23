// Web duyuruları (sigo-web /duyurular/ bölümü) için ortak sabitler ve yardımcılar.
// Dil sırası ve URL slug'ları sigo-web/src/seo/announcements.mjs ile birebir aynıdır.

export type AnnouncementCategory = 'announcement' | 'news' | 'update' | 'guide';
export type AnnouncementStatus = 'draft' | 'ready' | 'published';
export type TranslationStatus = 'pending' | 'source' | 'ai' | 'edited';

export type AnnouncementBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'image'; url: string; alt: string; caption?: string; width?: number; height?: number }
  | { type: 'video'; url: string; title?: string; caption?: string; poster?: string; autoplay?: boolean }
  | { type: 'list'; ordered?: boolean; items: string[] }
  | { type: 'quote'; text: string; cite?: string }
  | { type: 'cta'; title?: string; text?: string; button_label?: string; button_url?: string }
  | { type: 'divider' };

export type BlockType = AnnouncementBlock['type'];

export interface AnnouncementLang {
  code: string;
  label: string;
  short: string;
  slug: string;
}

export const ANNOUNCEMENT_LANGS: AnnouncementLang[] = [
  { code: 'en', label: 'English', short: 'EN', slug: 'announcements' },
  { code: 'tr', label: 'Türkçe', short: 'TR', slug: 'duyurular' },
  { code: 'es', label: 'Español', short: 'ES', slug: 'anuncios' },
  { code: 'ar', label: 'العربية', short: 'AR', slug: 'elanat' },
  { code: 'fil', label: 'Filipino', short: 'FIL', slug: 'mga-anunsyo' },
  { code: 'pt', label: 'Português', short: 'PT', slug: 'anuncios' },
  { code: 'fr', label: 'Français', short: 'FR', slug: 'annonces' },
  { code: 'de', label: 'Deutsch', short: 'DE', slug: 'ankuendigungen' },
  { code: 'ru', label: 'Русский', short: 'RU', slug: 'obyavleniya' },
  { code: 'hi', label: 'हिन्दी', short: 'HI', slug: 'ghoshna' },
  { code: 'id', label: 'Bahasa Indonesia', short: 'ID', slug: 'pengumuman' },
  { code: 'th', label: 'ไทย', short: 'TH', slug: 'prakat' },
  { code: 'ja', label: '日本語', short: 'JA', slug: 'oshirase' },
  { code: 'ko', label: '한국어', short: 'KO', slug: 'gongji' },
  { code: 'zh', label: '中文', short: 'ZH', slug: 'gonggao' },
  { code: 'ms', label: 'Bahasa Melayu', short: 'MS', slug: 'pengumuman' },
  { code: 'fa', label: 'فارسی', short: 'FA', slug: 'etelaat' },
];

export const ANNOUNCEMENT_LANG_MAP = new Map(ANNOUNCEMENT_LANGS.map((lang) => [lang.code, lang]));

export const ANNOUNCEMENT_CATEGORIES: { id: AnnouncementCategory; label: string }[] = [
  { id: 'announcement', label: 'Duyuru' },
  { id: 'news', label: 'Haber' },
  { id: 'update', label: 'Güncelleme' },
  { id: 'guide', label: 'Rehber' },
];

export const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  announcement: 'Duyuru',
  news: 'Haber',
  update: 'Güncelleme',
  guide: 'Rehber',
};

export const STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: 'Taslak',
  ready: 'Hazır (yayında değil)',
  published: 'Yayında',
};

export const TRANSLATION_STATUS_LABELS: Record<TranslationStatus, string> = {
  pending: 'Çevrilmedi',
  source: 'Kaynak dil',
  ai: 'AI çevirisi',
  edited: 'Elle düzenlendi',
};

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  paragraph: 'Paragraf',
  heading: 'Başlık',
  image: 'Resim',
  video: 'Video',
  list: 'Liste',
  quote: 'Alıntı',
  cta: 'Buton / CTA',
  divider: 'Ayırıcı',
};

export const ANNOUNCEMENT_SITE = 'https://sigochat.com';

export function announcementIndexUrl(locale: string): string {
  const lang = ANNOUNCEMENT_LANG_MAP.get(locale);
  return lang ? `${ANNOUNCEMENT_SITE}/${locale}/${lang.slug}/` : ANNOUNCEMENT_SITE;
}

export function announcementPostUrl(locale: string, slug: string): string {
  const lang = ANNOUNCEMENT_LANG_MAP.get(locale);
  if (!lang || !slug) return announcementIndexUrl(locale);
  return `${ANNOUNCEMENT_SITE}/${locale}/${lang.slug}/${slug}/`;
}

/** Başlıktan SEO uyumlu slug üretir (Türkçe karakterler dahil). */
export function slugifyAnnouncement(value: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
    â: 'a',
    î: 'i',
    û: 'u',
  };
  const replaced = value
    .split('')
    .map((char) => map[char] ?? char)
    .join('');
  return replaced
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,79}$/;

export function emptyDraft() {
  return {
    title: '',
    excerpt: '',
    meta_title: '',
    meta_description: '',
    blocks: [] as AnnouncementBlock[],
    translation_status: 'pending' as TranslationStatus,
    exists: false,
    dirty: false,
  };
}

export function defaultSourceBlocks(): AnnouncementBlock[] {
  return [{ type: 'paragraph', text: '' }];
}

export interface AnnouncementListRow {
  id: string;
  slug: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  source_lang: string;
  cover_image_url: string | null;
  seo_score: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  title: string;
  translation_count: number;
  translations: {
    locale: string;
    title: string;
    translation_status: TranslationStatus;
    updated_at: string;
  }[];
}

export interface AnnouncementTranslationRow {
  locale: string;
  title: string;
  excerpt: string | null;
  meta_title: string | null;
  meta_description: string | null;
  blocks: AnnouncementBlock[];
  translation_status: TranslationStatus;
  translated_at: string | null;
  updated_at: string;
}

export interface AnnouncementDetail {
  id: string;
  slug: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  source_lang: string;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  seo_score: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  translations: AnnouncementTranslationRow[];
}
