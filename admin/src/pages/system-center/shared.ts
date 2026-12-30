import catalogJson from '../../generated/contentCatalog.json';

export type ContentModule = 'wallet' | 'invite' | 'agency';
export type NoteSeverity = 'info' | 'warning' | 'critical';
export type NoteState = 'live' | 'scheduled' | 'expired' | 'inactive';

export interface NoteRow {
  id: string;
  module: ContentModule;
  severity: NoteSeverity;
  title: Record<string, string>;
  body: Record<string, string>;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  updated_at: string;
  updated_by: string | null;
  state: NoteState;
}

export interface OverrideRow {
  key: string;
  locale: string;
  module: ContentModule;
  override_text: string;
  active: boolean;
  updated_at: string;
  updated_by: string | null;
}

export interface CatalogEntry {
  key: string;
  module: ContentModule;
  defaults: Record<string, string>;
}

interface CatalogFile {
  generated_at: string;
  languages: { code: string; nativeName: string }[];
  modules: Record<ContentModule, string>;
  entries: CatalogEntry[];
}

const catalog = catalogJson as unknown as CatalogFile;

export const CONTENT_MODULES: ContentModule[] = ['wallet', 'invite', 'agency'];
export const CONTENT_LANGUAGES = catalog.languages;
export const CONTENT_CATALOG: CatalogEntry[] = catalog.entries;

export const MODULE_LABELS: Record<ContentModule, string> = {
  wallet: 'Cüzdan',
  invite: 'Davet',
  agency: 'Ajans',
};

export const MODULE_HINTS: Record<ContentModule, string> = {
  wallet:
    'Cüzdan notları cüzdan ekranının üstünde görünür. Sayısal ayarlar çekim limitlerini, kazanç bekleme süresini ve coin USD değerini kapsar.',
  invite:
    'Davet notları davet ekranının üstünde görünür. Sayısal ayarlar davet kampanyasının ödül tutarlarını ve koşullarını yönetir.',
  agency:
    'Ajans notları tüm ajans ekranlarının üstünde görünür. Sayısal ayarlar minimum ödeme, bekleme süresi, atıf penceresi ve canlı yayın hedeflerini kapsar.',
};

export const SEVERITY_LABELS: Record<NoteSeverity, string> = {
  info: 'Bilgi',
  warning: 'Uyarı',
  critical: 'Acil',
};

export const STATE_LABELS: Record<NoteState, string> = {
  live: 'Yayında',
  scheduled: 'Zamanlanmış',
  expired: 'Süresi dolmuş',
  inactive: 'Pasif',
};

export const STATE_TONES: Record<NoteState, 'green' | 'blue' | 'gray' | 'amber'> = {
  live: 'green',
  scheduled: 'blue',
  expired: 'gray',
  inactive: 'gray',
};

export const SEVERITY_TONES: Record<NoteSeverity, 'blue' | 'amber' | 'red'> = {
  info: 'blue',
  warning: 'amber',
  critical: 'red',
};

export function localeLabel(code: string): string {
  const language = CONTENT_LANGUAGES.find((item) => item.code === code);
  return language ? `${language.nativeName} (${code})` : code;
}

/** Katalogdan dilin varsayılan metni: seçili dil → en → tr → boş. */
export function defaultTextFor(entry: CatalogEntry, locale: string): string {
  const defaults = entry.defaults || {};
  return defaults[locale] || defaults.en || defaults.tr || '';
}

export function hasAnyDefault(entry: CatalogEntry, locale: string): boolean {
  return Boolean(defaultTextFor(entry, locale));
}

/** ISO zaman damgasını datetime-local girdi değerine çevirir. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** datetime-local girdisini ISO'ya çevirir; boşsa null. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function filledLanguages(map: Record<string, string> | null | undefined): string[] {
  if (!map) return [];
  return Object.keys(map).filter((code) => typeof map[code] === 'string' && map[code].trim().length > 0);
}
